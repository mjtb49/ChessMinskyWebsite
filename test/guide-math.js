import assert from "node:assert/strict";
import test from "node:test";

import { componentDisplayName, coordinateForValue, powerOfTenStride, registerNumber, repeatsValueAcrossSquares, valueAtCoordinate } from "../dist/guide-math.js";

test("register ray numbering reverses three construction diagonals", () => {
  assert.deepEqual([0, 1, 2].map((index) => registerNumber(index, 3)), [3, 2, 1]);
});

test("discrete and continuous register values are derived without finite marker lists", () => {
  const base = [10, -5]; const direction = [-1, -1];
  assert.deepEqual(coordinateForValue(base, direction, 40, 117623871), [-4704954830, -4704954845]);
  assert.equal(valueAtCoordinate(base, direction, 40, -70, -85), 2);
  assert.equal(valueAtCoordinate(base, direction, 40, -71, -86), null);
  assert.equal(valueAtCoordinate(base, direction, 40, -71, -86, true), 2);
});

test("R1 and S repeat each value across a full interval", () => {
  assert.equal(repeatsValueAcrossSquares("R1"), true);
  assert.equal(repeatsValueAcrossSquares("S"), true);
  assert.equal(repeatsValueAcrossSquares("R2"), false);
  assert.equal(repeatsValueAcrossSquares("R3"), false);
});

test("overview value labels thin by powers of ten", () => {
  assert.equal(powerOfTenStride(2, 40), 1);
  assert.equal(powerOfTenStride(.2, 40), 10);
  assert.equal(powerOfTenStride(.02, 40), 100);
});

test("transition component labels describe the white queen's state flow", () => {
  assert.equal(componentDisplayName("Transitions/Transition Entrance-R.txt"), "state exit");
  assert.equal(componentDisplayName("Transitions/Transition Exit-L with White Input.txt"), "state entry");
  assert.equal(componentDisplayName("Transitions/Diagonal Merger-R.txt"), "merge-R");
});
