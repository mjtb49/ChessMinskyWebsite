import {createHash} from "node:crypto";
import {mkdir, writeFile} from "node:fs/promises";
import {findWhiteKingCapture} from "../../../src/chess/king-squares.js";
import {forkMarchGame} from "../../../src/march/victory-march-history.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {localCandidates, registerCandidates} from "../fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {checkRoot, loadGames, replayGame} from "./probe-march-counterplay.js";

// Fork all register captures again after White has had time to move away
// from the first sacrifice. The second schedule also gives the receiving
// chamber and its lock real Black moves during the approach.
const roots = {
  "unclocked-entrance": 81, "unclocked-exit": 97,
  "clock-gate": 135, "two-halts-right": 155,
  "black-input-bypass": 179, "three-register-lower": 159,
  "kingless-crossing": 179, "collatz-20-jz-branch": 207,
};
const schedules = {wait: [0, 5, 15], guard: [0, 13, 39], shelter: [0, 13, 39]};
const win = new Set(["White king capture", "Bishop-lock pawn capture"]);
const distance = (a,b) => Math.max(Math.abs(a[0]-b[0]), Math.abs(a[1]-b[1]));
const rank = {kingsW: 100, queensW: 9, rooksW: 5, bishopsW: 3, knightsW: 3, pawnsW: 1};
const digest = value => createHash("sha256").update(value).digest("hex");

function blackPolicy(schedule, turns) {
  return async (board, _reference, _settings, _leg, wait, trace) => {
    const round = trace.length / 2, last = board.history.at(-1), attack = turns.indexOf(round);
    if (attack >= 0) {
      const moves = (await registerCandidates(board, [], 0, null, [])).map(move => ({...move, families:["register"]}));
      if (moves.length) return {eligible:moves, selected:moves};
    }
    const waiting = wait?.from ? [{...wait,piece:await board.pieceAt(...wait.from),families:["wait"]}] : [];
    if (schedule !== "wait" && round % 2 === 1) {
      const components = board.store.manifest.overview.components;
      const chambers = components.filter(([id]) => board.store.templates[id].source.endsWith("halt_state_top.txt"));
      // The clock and bishop lock share a file with the chamber below.
      // On kingless boards only actual bishop locks are eligible.
      const relevant = components.filter(([id,x]) => {
        const source = board.store.templates[id].source;
        if (source.endsWith("halt_state_top.txt")) return true;
        if (!/bishop_lock|fifty_move_rule_gate/.test(source)) return false;
        return chambers.length ? chambers.some(([haltId,hx]) =>
          x < hx + board.store.templates[haltId].width && hx < x + board.store.templates[id].width) : source.endsWith("bishop_lock.txt");
      }).map(part => [null, ...part]);
      const eligible = (await localCandidates(board, relevant)).map(move => ({...move, families:["local"]}));
      if (eligible.length) {
        // Prefer a capture, then a different actor from the preceding local
        // move, then a pawn or bishop near the last White landing.
        const previous = trace.findLast(move => move.families?.includes("local"));
        const score = move => (rank[move.captured] ?? 0)*100
          + (String(move.from) !== String(previous?.to) ? 10 : 0)
          + (move.piece === "pawnsB" ? 3 : move.piece === "bishopsB" ? 2 : 0)
          + 1/(1+distance(move.to,last.to));
        const ordered = eligible.map(move => ({move,score:score(move)}))
          .sort((a,b) => b.score-a.score).map(row => row.move);
        if (schedule === "shelter") {
          for (const move of waiting) {
            if (!eligible.some(other => String(other.from)===String(move.from) && String(other.to)===String(move.to))) {
              eligible.push(move);
              ordered.push(move);
            }
          }
          for (const move of ordered) {
            const after = forkMarchGame(board);
            const played = await after.move(move.from,move.to);
            if (!played.ok) throw Error("Illegal chamber candidate: "+played.message);
            if (after.outcome || !await findWhiteKingCapture(after)) return {eligible,selected:[move]};
          }
        }
        return {eligible, selected:[ordered[0]]};
      }
    }
    return {eligible:waiting, selected:waiting};
  };
}

const args = process.argv.slice(2), ids = args.filter(arg => !arg.startsWith("--"));
const filters = args.filter(arg => arg.startsWith("--"));
if (filters.length > 1 || filters.some(arg => !/^--schedule=(wait|guard|shelter)$/.test(arg))) throw Error("Unknown schedule");
if (!ids.length) ids.push(...Object.keys(roots));
if (ids.some(id => !Object.hasOwn(roots,id))) throw Error("Unknown march game");
const {library,inputs} = await loadGames();
const runtime = await physicalProbeFingerprint(import.meta.url);
const directory = new URL("../../../audit-results/victory-march/delayed-raids/"+runtime+"/", import.meta.url);
await mkdir(directory, {recursive:true});
for (const id of ids) {
  const {game,moves,seedSha256} = await replayGame(id,library);
  const strategy = new WhiteStrategy(game.store);
  try {
    for (const [schedule,turns] of Object.entries(schedules)) {
      if (filters.length && filters[0] !== "--schedule="+schedule) continue;
      const settings = {depth:turns.at(-1)+1, tail:320, localOnly:true, offers:"travellers", checkBlackKingCapture:true};
      const start = roots[id];
      const report = await checkRoot(game,moves,start,settings,strategy,blackPolicy(schedule,turns));
      const body = JSON.stringify({id,start,schedule,turns,settings,node:process.version,runtime,inputs,seedSha256,report});
      const sha = digest(body);
      await writeFile(new URL(id+"-"+schedule+"-"+sha+".json",directory),body);
      console.log(id,schedule,JSON.stringify(report.outcomes),report.actualBlackPlies,sha);
      if (report.leaves.some(leaf => !win.has(leaf.outcome))) process.exitCode = 1;
    }
  } finally { strategy.dispose(); }
}
if (await physicalProbeFingerprint(import.meta.url)!==runtime) throw Error("Runtime changed during these games");
