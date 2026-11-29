import {createHash} from "node:crypto";
import {mkdir, writeFile} from "node:fs/promises";
import {cpus} from "node:os";
import {SparseGame} from "../../../src/chess/game.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {captureBranchBoard} from "../../../src/review/march/captures/march-capture-branch.js";
import {queenBends} from "../../../src/strategy/black/queen-bends.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {checkRoot, loadGames, replayGame} from "./probe-march-counterplay.js";

const roots = {
  "reported-jzdec": 147, "reported-four-state-clock": 193, "two-halts-left": 137,
  "clock-gate": 133, "kingless-crossing": 119, "collatz-13-exterior": 145,
  "black-input-bypass": 135, "nice-5-logic": 147, "three-register-lower": 149,
};
const settings = {depth: 20, tail: 240, localOnly: true, offers: "travellers"};
const hash = value => createHash("sha256").update(value).digest("hex");
const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
const distance = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const value = {kingsW: 100, queensW: 9, rooksW: 5, bishopsW: 3, knightsW: 3, pawnsW: 1};
const registers = game => machineSnapshot(game.store.manifest, game.history).positions.slice(1);

async function captures(game) {
  const moves = [];
  for (const [register, from] of registers(game).entries()) {
    if (!from) continue;
    for (const ray of await game.slidingRayLimits(from, "queensB")) {
      if (!ray.capture) continue;
      const to = ray.blockerSquare, captured = await game.pieceAt(...to);
      moves.push({from, to, register, piece: "queensB", captured, families: ["register"]});
    }
  }
  return moves;
}

// The first register quietly lines up on a White victim which a different
// register can already take. Moving the helper can cut the attacker's ray or
// uncover a new support ray. Check both on the board after the helper moves.
async function preparations(game) {
  const plans = [], copy = new SparseGame(game.store);
  for (const attack of await captures(game)) {
    for (const [register, from] of registers(game).entries()) {
      if (!from || register === attack.register) continue;
      for (const to of queenBends(from, attack.to)) {
        if (await game.pieceAt(...to) || !await game.validatePattern("queensB", from, to, null)) continue;
        copy.restore(game);
        copy.applySparseMove(from, to, "queensB", null);
        if (!await copy.validatePattern("queensB", attack.from, attack.to, attack.captured)
          || !await copy.validatePattern("queensB", to, attack.to, attack.captured)) continue;
        plans.push({helper: {from, to, register, piece: "queensB", families: ["register"]}, attack});
      }
    }
  }
  return plans.sort((a, b) => value[b.attack.captured] - value[a.attack.captured]
    || distance(a.helper.to, a.attack.to) - distance(b.helper.to, b.attack.to)
    || distance(a.helper.from, a.helper.to) - distance(b.helper.from, b.helper.to));
}

function playPlan(plan, observations) {
  return async (game, _reference, _settings, _leg, wait, trace) => {
    if (!trace.length) return {eligible: [plan.helper], selected: [plan.helper]};
    const direct = await captures(game);
    const last = game.history.at(-1);
    const score = move => {
      if (move.captured === "kingsW") return 1000;
      if (last.captured === "queensB" && same(move.to, last.to)) return 200 + value[move.captured];
      if (trace.length === 2 && move.register === plan.attack.register && same(move.to, plan.attack.to)) return 100;
      return value[move.captured];
    };
    const moves = direct.sort((a, b) => score(b) - score(a) || distance(a.to, last.to) - distance(b.to, last.to));
    observations.push({ply: game.history.length + 1, captures: moves});
    if (moves.length) return {eligible: moves, selected: [moves[0]]};
    const physical = wait?.from ? [{...wait, piece: await game.pieceAt(...wait.from), families: ["wait"]}] : [];
    return {eligible: physical, selected: physical};
  };
}

const args = process.argv.slice(2);
const all = args.includes("--all");
const selection = args.find(arg => /^--plan=\d+$/.test(arg));
const index = selection ? Number(selection.slice(7)) : undefined;
const ids = args.filter(arg => arg !== "--all" && arg !== selection);
if (!ids.length) ids.push(...Object.keys(roots));
if (ids.some(id => !Object.hasOwn(roots, id))) throw Error("Unknown register battery game");
const runtime = await physicalProbeFingerprint(import.meta.url);
const dir = new URL("../../../audit-results/victory-march/register-batteries/" + runtime + "/", import.meta.url);
await mkdir(dir, {recursive: true});
const {library, inputs} = await loadGames();
for (const id of ids) {
  const {game, moves, seedSha256} = await replayGame(id, library), start = roots[id];
  const board = captureBranchBoard(game, start);
  const plans = await preparations(board), groups = new Set(), lines = [];
  if (index !== undefined && !plans[index]) throw Error(id + " has no preparation " + index);
  const strategy = new WhiteStrategy(game.store);
  const before = performance.now();
  try {
    for (const [number, plan] of plans.entries()) {
      const pair = [plan.helper.register, plan.attack.register].join("/");
      if (index !== undefined ? number !== index : !all && groups.has(pair)) continue;
      groups.add(pair);
      const observations = [];
      const report = await checkRoot(game, moves, start, settings, strategy, playPlan(plan, observations));
      lines.push({plan, observations, report});
      console.log(id, pair, report.outcomes, report.actualBlackPlies);
      if (report.leaves.some(l => !["White king capture", "Bishop-lock pawn capture"].includes(l.outcome))) process.exitCode = 1;
    }
  } finally { strategy.dispose(); }
  const finalRuntime = await physicalProbeFingerprint(import.meta.url);
  const bytes = JSON.stringify({id, start, all, index, seedSha256, inputs, settings, runtime, finalRuntime,
    node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch,
    processor: cpus()[0]?.model, clock: board.halfmoves, plans, lines});
  const digest = hash(bytes);
  await writeFile(new URL(id + "-" + digest + ".json", dir), bytes, {flag: "wx"})
    .catch(e => { if (e.code !== "EEXIST") throw e; });
  console.log(id, plans.length, "plans,", lines.length, "lines,", Math.round(performance.now() - before), "ms,", digest);
  if (finalRuntime !== runtime) throw Error("Strategy or probe changed during this run");
}
