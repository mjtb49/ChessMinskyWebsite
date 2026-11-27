import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { SparseGame } from "../../../src/chess/game.js";
import { MachinePlayback } from "../../../src/playback/machine-line.js";
import { ProgrammedPlay } from "../../../src/playback/programmed-play.js";
import { clockReplayActivations } from "../../../src/review/march/games/march-clock-branches.js";
import { expandFourStateMarch } from "../../../src/review/march/games/march-four-interiors.js";
import { WhiteStrategy } from "../../../src/strategy/white/white-strategy.js";
import { publishedFourStateBoard } from "./probe-four-state-interiors.js";

// Three physical moves of the original entrance bishop. All other moves,
// including Black's waits, come from the same controller used by the viewer.
const root = new URL("../../../", import.meta.url);
const library = expandFourStateMarch(JSON.parse(await readFile(new URL("src/data/march-four-interiors.json", root))));
const seed = library.games.find(record => record.id === "four-state-machine-ply-69");
const fixture = await publishedFourStateBoard(false);
const [x, y] = seed.activations[0].componentOrigin;
const square = ([u, v]) => [x + u, y + v];
const challenge = new Map([
  [0, [[22, 15], [21, 14]]],
  [6, [[21, 14], [20, 13]]],
  [14, [[20, 13], [23, 10]]]
]);
const game = new SparseGame(fixture.store);
const playback = await MachinePlayback.attach(game);
const policy = new WhiteStrategy(fixture.store);
const player = new ProgrammedPlay({getGame: () => game, getPlayback: () => playback, whiteFor: () => policy});
const moves = [];
try {
  playback.whiteIterations = 2;
  for (const expected of library.positions[seed.position].mainline.slice(0, seed.prefix)) {
    const step = await playback.next(null, playback.needsInput ? 7 : null);
    assert.ok(step.ok, step.message);
    const {from, to} = game.history.at(-1);
    assert.deepEqual([from, to], [expected.from, expected.to]);
  }
  while (!game.outcome && moves.length < 560) {
    const manual = challenge.get(moves.length)?.map(square);
    const action = await player.refresh();
    const result = manual ? await player.move(...manual) : await player.move();
    assert.ok(result.ok, result.message);
    const {from, to, piece, captured} = game.history.at(-1);
    if (manual) assert.equal(piece, "bishopsB");
    const role = manual ? "Gate bishop" : piece.endsWith("W") ? action.role :
      piece === "kingsB" ? "HALT king shuttle" : "Black waiting move";
    moves.push({from, to, piece, ...(captured ? {captured} : {}), role, halfmoveClock: game.halfmoves,
      ...(action.marchStage ? {stage: action.marchStage} : {})});
  }
  assert.deepEqual(game.outcome, {result: "win", winner: "W", reason: "king-capture"});
  const critical = {...seed.critical};
  const capture = moves[critical.ply - seed.prefix - 1];
  assert.deepEqual([capture.to, capture.captured], [critical.square, "pawnsB"]);
  const challengePly = seed.prefix + Math.max(...challenge.keys()) + 1;
  assert.equal(moves[challengePly - seed.prefix].role, "gate-bishop-capture");
  const activations = await clockReplayActivations(game);
  const record = {
    id: "four-state-entrance-bishop", position: fixture.id, title: "Gate bishop threatens the entrance after release",
    prefix: seed.prefix, critical, activationPly: activations[0].ply, activations, challengePly,
    detail: `The gate bishop threatens the entrance on ply ${challengePly}. The state queen takes it on ply ${challengePly + 1} and the native queens continue to HALT.`,
    moves, outcome: "White captured the king", fourStateEvidenceSha256: library.runtime.fullEvidenceSha256
  };
  const dest = new URL("src/data/march-bishop-defense.json", root);
  const bytes = JSON.stringify(record) + "\n";
  if (process.argv.includes("--publish")) {
    const archive = new URL("audit-results/victory-march/entrance-bishop/", root);
    await mkdir(archive, {recursive: true});
    const prior = await readFile(dest);
    const sha = createHash("sha256").update(prior).digest("hex");
    await writeFile(new URL(sha + ".json", archive), prior);
    await writeFile(dest, bytes);
  } else {
    assert.deepEqual(JSON.parse(await readFile(dest)), record);
  }
  console.log(`Bishop intercepted at ply ${challengePly + 1}. White captured the king at ply ${game.history.length}.`);
} finally {
  policy.dispose();
}
