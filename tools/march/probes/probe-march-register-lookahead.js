import {createHash} from "node:crypto";
import {mkdir, writeFile} from "node:fs/promises";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {choicesAfterWhite} from "../fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {checkRoot, loadGames, replayGame} from "./probe-march-counterplay.js";

// Black tests each sampled move against the real White responder before
// choosing one continuation. Each discarded sibling is checked on both plies.
const roots = {
  "reported-four-state-clock": 227, "reported-jzdec": 147,
  "number-9-register": 225, "collatz-20-jz-branch": 235,
  "three-register-lower": 149, "two-halts-left": 137,
  "black-input-bypass": 135, "jz-bypass": 145, "pair-exchange": 147,
  "kingless-crossing": 119, "register-raid": 171, "repeated-raids": 181,
};
const hash = value => createHash("sha256").update(value).digest("hex");
const key = move => move.from + ">" + move.to;
const value = piece => ({queensW: 9, queensB: 9, rooksW: 5, rooksB: 5,
  bishopsW: 3, bishopsB: 3, knightsW: 3, knightsB: 3, pawnsW: 1, pawnsB: 1})[piece] ?? 0;

function score(leaf, leg) {
  if (["White king capture", "Bishop-lock pawn capture"].includes(leaf.outcome)) return -1000;
  if (leaf.outcome !== "Continuation bound") return 1000;
  const [black, white] = leaf.moves;
  const material = value(black.captured) - value(white.captured);
  const diverted = leg && key(leg) !== key(white);
  // At equal material, divert the planned queen, then prefer an attack
  // which removes a White piece. Use remaining clock as the final tie-break.
  return material * 10 + (diverted ? 3 : 0) + (black.captured ? 2 : 0) + white.clock / 100;
}

function previewPolicy(strategy, id, previews) {
  return async (board, reference, options, leg, wait) => {
    const {eligible, selected} = await choicesAfterWhite(board, reference, options, leg, wait);
    if (!selected.length) return {eligible, selected};
    // Additional off-centre moves vary the defender, the pocket and the
    // attacked square independently of the canonical nearest-attack order.
    for (const family of ["register", "local"]) {
      const alternatives = eligible.filter(m => m.families.includes(family) && !selected.includes(m));
      if (alternatives.length) {
        const slot = parseInt(hash([id, board.history.length, family].join("/")).slice(0, 8), 16) % alternatives.length;
        selected.push(alternatives[slot]);
      }
    }
    const shallow = {...options, depth: 1, tail: 0, localOnly: true};
    const preview = await checkRoot(board, board.history, board.history.length, shallow, strategy,
      () => ({eligible: selected, selected}));
    const results = preview.leaves.map(leaf => ({...leaf, score: score(leaf, leg)}));
    const chosen = results.reduce((best, row) => row.score > best.score ? row : best);
    previews.push({ply: board.history.length, outcomes: preview.outcomes,
      blackPlies: preview.actualBlackPlies, whitePlies: preview.actualWhitePlies, results});
    const move = chosen.moves[0];
    if (!move) throw Error("Cannot rank a position before a Black move: " + chosen.outcome);
    return {eligible, selected: selected.filter(m => key(m) === key(move))};
  };
}

const args = process.argv.slice(2), ids = args.filter(arg => !arg.startsWith("--"));
const options = args.filter(arg => arg.startsWith("--"));
if (options.length > 1 || options.some(arg => !/^--turns=[1-9]\d*$/.test(arg))) throw Error("Use --turns=<positive integer>");
const depth = options.length ? Number(options[0].slice("--turns=".length)) : 12;
if (!Number.isSafeInteger(depth)) throw Error("Invalid turn count");
const settings = {depth, tail: 260, width: 1, radius: 4, scope: "contact", offers: "travellers"};
if (!ids.length) ids.push(...Object.keys(roots));
if (ids.some(id => !Object.hasOwn(roots, id))) throw Error("Unknown register lookahead game");
const {library, inputs} = await loadGames();
const runtime = await physicalProbeFingerprint(import.meta.url);
const dir = new URL("../../../audit-results/victory-march/register-lookahead/", import.meta.url);
await mkdir(dir, {recursive: true});
for (const id of ids) {
  const {game, moves, seedSha256} = await replayGame(id, library);
  const strategy = new WhiteStrategy(game.store);
  try {
    const previews = [], start = roots[id];
    const report = await checkRoot(game, moves, start, settings, strategy, previewPolicy(strategy, id, previews));
    const finalRuntime = await physicalProbeFingerprint(import.meta.url);
    const bytes = JSON.stringify({id, start, settings, node: process.version, inputs,
      seedSha256, runtime, finalRuntime, previews, report});
    const digest = hash(bytes);
    await writeFile(new URL(id + "-" + digest + ".json", dir), bytes, {flag: "wx"})
      .catch(error => { if (error.code !== "EEXIST") throw error; });
    console.log(id, start, JSON.stringify(report.outcomes), previews.reduce((n, p) => n + p.results.length, 0), digest);
    if (finalRuntime !== runtime) throw Error("Strategy or probe changed during this run");
    if (report.leaves.some(l => !["White king capture", "Bishop-lock pawn capture"].includes(l.outcome))) process.exitCode = 1;
  } finally { strategy.dispose(); }
}
