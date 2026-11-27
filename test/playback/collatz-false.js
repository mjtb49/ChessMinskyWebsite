import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { SparseGame } from "../../src/chess/game.js";
import { PositionStore } from "../../src/chess/position-store.js";
import { machineSnapshot, stateEntryAtPosition } from "../../src/playback/abstract-machine.js";
import { MachinePlayback } from "../../src/playback/machine-line.js";

const data = new URL("../../src/data/", import.meta.url);
const position = new URL("positions/collatz-false/", data);
const json = async url => JSON.parse(await readFile(url, "utf8"));

async function collatzStore(t) {
  t.mock.method(globalThis, "fetch", async url => ({ok: true, json: () => json(new URL(url))}));
  const manifest = await json(new URL("manifest.json", position));
  const {templates} = await json(new URL("templates.json", data));
  return new PositionStore(manifest, templates, position.href);
}

test("the Collatz False preset preserves White's two R1 increments when Black enters a zero budget", async t => {
  const store = await collatzStore(t), {manifest} = store;
  const board = new SparseGame(store);
  const playback = await MachinePlayback.attach(board, {requireWhiteInput: true});
  assert.equal(playback.needsWhiteInput, true);
  assert.ok(playback.confirmWhiteInput(2).ok);

  const registerQueens = manifest.markers.registerQueens.map(p => [...p]);
  const changes = [];
  let values = [0, 0, 0];
  while (!playback.needsInput) {
    assert.ok(board.history.length < 1_000, "Black should receive the budget prompt");
    const moved = await playback.next();
    assert.ok(moved.ok, moved.message);
    const {piece, from, to} = board.history.at(-1);
    if (piece !== "queensB") continue;
    const index = registerQueens.findIndex(at => at[0] === from[0] && at[1] === from[1]);
    assert.ok(index >= 0);
    registerQueens[index] = to;
    const {registers, stateIndex} = machineSnapshot(manifest, board.history);
    if (registers.some((n, i) => n !== values[i])) {
      const instruction = manifest.states.find(state => state[0] === stateIndex)[6][0];
      changes.push([instruction, index + 1, registers]);
      values = registers;
    }
  }
  assert.deepEqual(changes, [
    ["readwhite", 1, [1, 0, 0]], ["readwhite", 1, [2, 0, 0]],
    ["jump if zero & decrement", 1, [1, 0, 0]], ["increment", 3, [1, 0, 1]],
    ["jump if zero & decrement", 1, [0, 0, 1]], ["increment", 3, [0, 0, 2]],
  ]);
  assert.deepEqual(machineSnapshot(manifest, board.history).registers, [0, 0, 2]);
  assert.ok((await playback.next(null, 0)).ok);
  assert.deepEqual(board.history.at(-1).from, registerQueens[0]);
  while (!playback.complete) {
    assert.ok(board.history.length < 1_100, "The zero-budget game should halt");
    const moved = await playback.next();
    assert.ok(moved.ok, moved.message);
  }
  assert.equal(board.outcome?.reason, "king-capture");
  assert.equal(board.outcome.winner, "W");
  assert.deepEqual(machineSnapshot(manifest, board.history).registers, [0, 0, 3]);
});

test("physical Collatz playback halts with budget five and returns to the loop with budget six", async t => {
  const store = await collatzStore(t), {manifest} = store;
  const loop = manifest.states.find(state => {
    const [operation, , zero, nonzero] = state[6];
    return operation === "jump if zero & decrement" && zero[0] === state[0] && nonzero[0] === state[0];
  });
  assert.ok(loop);
  const entry = square => stateEntryAtPosition(manifest.stateEntries, square);
  for (const budget of [5, 6]) {
    const board = new SparseGame(store);
    const playback = await MachinePlayback.attach(board, {requireWhiteInput: true});
    assert.ok(playback.confirmWhiteInput(2).ok);
    let stateQueen = manifest.markers.whiteQueenStart, loopVisits = 0;
    while (!playback.complete && loopVisits < 2) {
      assert.ok(board.history.length < 8_000, "Expected HALT or two entries to the self-loop");
      const moved = await playback.next(null, playback.needsInput ? budget : null);
      assert.ok(moved.ok, moved.message);
      const {from, to, piece} = board.history.at(-1);
      if (piece === "queensW" && stateQueen[0] === from[0] && stateQueen[1] === from[1]) {
        stateQueen = to;
        if (entry(to) === loop[0] && entry(from) !== loop[0]) loopVisits++;
      }
    }
    const snapshot = machineSnapshot(manifest, board.history);
    if (budget === 5) {
      assert.equal(board.outcome?.reason, "king-capture");
      assert.equal(board.outcome.winner, "W");
      assert.deepEqual(snapshot.registers, [0, 0, 1]);
      assert.equal(loopVisits, 0);
    } else {
      assert.equal(loopVisits, 2);
      assert.equal(board.outcome, null);
      assert.deepEqual(snapshot.registers, [0, 0, 0]);
      assert.equal(snapshot.stateIndex, loop[0]);
    }
  }
});
