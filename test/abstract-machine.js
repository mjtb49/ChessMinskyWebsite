import assert from "node:assert/strict";
import test from "node:test";

import { instructionText, machineSnapshot, programStates, programWindow, stateAtPosition } from "../dist/abstract-machine.js";

const manifest = {
  markers: {
    whiteQueenStart: [105, 10],
    registerQueens: [[0, 0], [0, -1], [0, -2]],
    registerSquaresByRegister: [
      [[0, 0], [-40, -40]], [[0, -1], [-40, -41]], [[0, -2], [-40, -42]],
    ],
  },
  registerRays: { R: [[0, -2, -1, -1, -1, null], [0, -1, -1, -1, -1, null], [0, 0, -1, -1, -1, null]] },
  states: [
    [0, 1, 100, 109, 0, 20, ["increment", 0, [1]]],
    [1, 0, 200, 209, 0, 20, ["jump if zero & decrement", 1, [0], [1]]],
  ],
};

test("state positions use the board state's horizontal extent", () => {
  assert.equal(stateAtPosition(manifest.states, [104, 999]), 0);
  assert.equal(stateAtPosition(manifest.states, [150, 10]), null);
});

test("distinguished queen moves update only marked machine values", () => {
  const snapshot = machineSnapshot(manifest, [
    { from: [0, 0], to: [-79, -79] },
    { from: [0, -1], to: [-40, -41] },
    { from: [-40, -41], to: [-41, -42] },
    { from: [105, 10], to: [150, 30] },
    { from: [150, 30], to: [205, 30] },
  ]);
  assert.deepEqual(snapshot.registers, [1, 1, 0]);
  assert.equal(snapshot.stateIndex, 1);
});

test("program text uses displayed state and register numbering", () => {
  assert.equal(instructionText(manifest, manifest.states[0][6]), "R1 ← R1 + 1 · goto q0");
  assert.equal(instructionText(manifest, manifest.states[1][6]),
    "if R2 = 0, goto q1 · otherwise R2 ← R2 - 1; goto q0");
  assert.deepEqual(programWindow(manifest, 1, 1).map((state) => state[1]), [0, 1]);
  assert.deepEqual(programStates(manifest).map((state) => state[1]), [0, 1]);
});
