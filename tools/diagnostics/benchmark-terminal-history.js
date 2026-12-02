import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {SparseGame} from "../../src/chess/game.js";
import {PositionStore} from "../../src/chess/position-store.js";
import {findBlackKingCapture} from "../../src/chess/king-squares.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {createCustomPosition} from "../../src/viewer/custom-position.js";

// Use a saved generated-machine definition to reproduce its construction.
// Measure only the terminal check, after playing to each Black turn.
const input = process.argv[2];
if (!input) throw Error("Pass a generated-machine trace for a machine with a long running main line.");
const {definition} = JSON.parse(await readFile(input, "utf8"));
const pieces = JSON.parse(await readFile(new URL("../../src/data/builder-pieces.json", import.meta.url)));
const {manifest,templates,chunks} = await createCustomPosition(definition, "terminal-benchmark", pieces);
const game = new SparseGame(new PositionStore(manifest, templates, "", chunks));
const playback = await MachinePlayback.attach(game, {validateMoves:false, requireWhiteInput:true});
for (const ply of [499,4499,24999]) {
  while (game.history.length < ply) {
    if (playback.needsWhiteInput) assert.ok(playback.confirmWhiteInput(2).ok);
    const result = await playback.next(null, playback.needsInput ? {value:5,squareOffset:3} : null);
    assert.ok(result.ok, result.message);
  }
  assert.equal(game.turn, "B");
  const batches = [];
  for (let trial = 0; trial < 7; trial++) {
    const start = performance.now();
    for (let i = 0; i < 200; i++) assert.equal(await findBlackKingCapture(game), null);
    batches.push((performance.now() - start) / 200);
  }
  batches.sort((a,b) => a - b);
  console.log(`Ply ${ply}, median ${batches[3].toFixed(4)} ms per check`);
}
