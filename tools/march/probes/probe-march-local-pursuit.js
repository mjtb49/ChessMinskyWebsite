import {createHash} from "node:crypto";
import {mkdir, writeFile} from "node:fs/promises";
import {findBlackKingCapture} from "../../../src/chess/king-squares.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {choicesAfterWhite, localCandidates} from "../fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {checkRoot, loadGames, replayGame} from "./probe-march-counterplay.js";

const [id, rawRoots, rawDepth, rawTail, rawSeeds] = process.argv.slice(2);
const integer = (value, minimum) => {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < minimum) throw Error("Expected an integer of at least " + minimum);
  return n;
};
if (!id || !rawRoots || !rawSeeds || process.argv.length !== 7)
  throw Error("Pass GAME PLIES CHALLENGE_TURNS WAIT_TURNS SEEDS (plies and seeds are comma-separated).");
const roots = rawRoots.split(",").map(value => integer(value, 1));
const seeds = rawSeeds.split(",").map(value => integer(value, 0));
const settings = {depth:integer(rawDepth, 1), tail:integer(rawTail, 0), width:1,
  scope:"contact", localOnly:true, offers:"travellers", checkBlackKingCapture:true};
const squareKey = move => move.from + ">" + move.to;
const pocket = move => [move.component, move.placement, move.interior].join("/");
const actor = move => [pocket(move), move.origin].join("/");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");

// Keep following the last local Black actor when White moves away. If that
// actor is captured, give another surviving actor in its pocket the next try.
// On quiet turns choose a fresh destination before returning to an old one.
function pursue(id, start, seed) {
  const placements = new Map();
  return async (board, _reference, settings, _leg, wait, trace) => {
    // checkRoot checks later nonterminal White replies across the whole board.
    if (!trace.length) {
      const win = await findBlackKingCapture(board);
      if (win) {
        const selected = [{...win, families:["king capture"]}];
        return {eligible:selected, selected};
      }
    }
    const {eligible} = await choicesAfterWhite(board, null, settings);
    const black = trace.filter(m => m.families?.includes("local"));
    const last = black.at(-1);
    if (last && !eligible.some(m => m.component === last.component && String(m.placement) === String(last.placement))) {
      const key = [last.component, last.placement].join("/");
      if (!placements.has(key)) {
        const [x,y] = last.origin.map((n,i) => n + last.placement[i]);
        const parts = await board.store.componentsFor({minX:x, maxX:x, minY:y, maxY:y});
        const owner = parts.find(p => p[2] === last.placement[0] && p[3] === last.placement[1] &&
          board.store.templates[p[1]].source === last.component);
        if (!owner) throw Error("Missing original local actor placement " + key);
        placements.set(key,owner);
      }
      const part = placements.get(key);
      for (const m of await localCandidates(board, [part])) {
        eligible.push({...m, families:["local"]});
      }
    }
    if (!eligible.length) {
      const selected = wait?.from ? [{...wait, families:["wait"]}] : [];
      return {eligible:selected, selected};
    }
    const visits = new Set(black.map(m => [actor(m), m.to].join("/")));
    function score(move) {
      const capture = move.captured;
      const urgent = capture === "kingsW" ? 16 : capture === "queensW" ? 8 : 0;
      const repeat = last && actor(move) === actor(last) ? 4 : last && pocket(move) === pocket(last) ? 2 : 0;
      const fresh = visits.has([actor(move), move.to].join("/")) ? 0 : 1;
      const preferQuiet = seed % 2 === 0;
      const favoured = preferQuiet ? !capture : Boolean(capture);
      const tie = createHash("sha256").update([id,start,seed,trace.length,squareKey(move)].join("|")).digest().readUInt32BE() / 2**32;
      return 8 * (urgent + repeat) + 2 * fresh + Number(favoured) + tie;
    }
    const ranked = eligible.map(move => ({move, score:score(move)})).sort((a,b) => b.score - a.score);
    return {eligible, selected:[ranked[0].move]};
  };
}

const {library, inputs} = await loadGames(), {game, moves, seedSha256} = await replayGame(id, library);
const runtime = await physicalProbeFingerprint(import.meta.url);
const directory = new URL("../../../audit-results/victory-march/local-pursuit/" + runtime + "/", import.meta.url);
await mkdir(directory, {recursive:true});
const strategy = new WhiteStrategy(game.store);
try {
  for (const start of roots) for (const seed of seeds) {
    const report = await checkRoot(game, moves, start, settings, strategy, pursue(id, start, seed));
    const body = JSON.stringify({id, start, seed, inputs, seedSha256, settings, runtime, node:process.version, report});
    const digest = sha(body);
    await writeFile(new URL(digest + ".json", directory), body, {flag:"wx"}).catch(error => {
      if (error.code !== "EEXIST") throw error;
    });
    const outcome = report.leaves[0].outcome;
    console.log(id, start, seed, outcome, report.actualBlackPlies, digest);
    if (!["White king capture","Bishop-lock pawn capture"].includes(outcome)) process.exitCode = 1;
  }
} finally {
  strategy.dispose();
}
if (await physicalProbeFingerprint(import.meta.url) !== runtime) throw Error("The probe runtime changed during this run.");
