import {componentDisplayName} from "../../src/ui/component-names.js";
import assert from "node:assert/strict";
import test from "node:test";

import { componentVisibleInOverview, coordinateForValue, diagonalDisplayName, guideCrossesMove, guideIsRelevant, powerOfTenStride, registerNumber, repeatsValueAcrossSquares, structuralLineIsActive, valueAtCoordinate } from "../../src/ui/guide-math.js";

test("register ray numbering reverses three construction diagonals", () => {
  assert.deepEqual([0, 1, 2].map((index) => registerNumber(index, 3)), [3, 2, 1]);
  assert.deepEqual(["C1", "C2", "C3"].map(diagonalDisplayName), ["R'1", "R'2", "R'3"]);
  assert.deepEqual(["R1", "R2", "R3", "JA2", "S"].map(diagonalDisplayName), ["R1", "R2", "R3", "JA2", "S"]);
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

test("component labels use the construction names", () => {
  assert.equal(componentDisplayName("transitions/transition_entrance_r.txt"), "Transition Entrance-R");
  assert.equal(componentDisplayName("transitions/transition_exit_l_with_white_input.txt"), "Transition Exit-L with White Input");
  assert.equal(componentDisplayName("state_blocks/jz.txt"), "JZ block");
  assert.equal(componentDisplayName("state_blocks/black_input_gate.txt"), "Black input block");
  assert.equal(componentDisplayName("transitions/diagonal_merger_r.txt"), "Merger-R");
});

test("plain transition and wall crossings are omitted only from the abstract overview", () => {
  assert.equal(componentVisibleInOverview("transitions/crossing.txt"), false);
  assert.equal(componentVisibleInOverview("misc/wall_hole_l.txt"), false);
  assert.equal(componentVisibleInOverview("misc/wall_hole_r.txt"), false);
  assert.equal(componentVisibleInOverview("Pipes/Pipe-L (leak).txt"), true);
  assert.equal(componentVisibleInOverview("transitions/diagonal_turn_l.txt"), true);
});

test("structural routes identify the current state's pipes and outgoing transitions", () => {
  assert.equal(structuralLineIsActive([0, 0, 0, 0, 1, 5, 0, 0, "pipe", 7, null], 7), true);
  assert.equal(structuralLineIsActive([0, 0, 0, 1, 1, 5, 0, 0, "transition", null, [[7, 2]]], 7), true);
  assert.equal(structuralLineIsActive([0, 0, 0, 1, 1, 5, 0, 0, "transition", null, [[2, 7]]], 7), false);
});

test("shared guides stay prominent while state-specific guides follow the active instruction", () => {
  const unbound = [0, 0, -1, -1, -1, null];
  const stateSeven = [0, 0, -1, -1, -1, 7];
  assert.equal(guideIsRelevant("R", 2, unbound, 3, 7, ["increment", 0, [2]]), true);
  assert.equal(guideIsRelevant("R", 0, unbound, 3, 7, ["increment", 0, [2]]), true);
  assert.equal(guideIsRelevant("C", 2, unbound, 3, 7, ["increment", 0, [2]]), true);
  assert.equal(guideIsRelevant("A", 0, unbound, 1, 7, ["jump if zero & decrement", 0, [2], [3]]), true);
  assert.equal(guideIsRelevant("B", 0, unbound, 1, 7, ["jump if zero & decrement", 0, [2], [3]]), true);
  assert.equal(guideIsRelevant("JA", 0, stateSeven, 1, 7,
    ["jump if zero & decrement", 0, [2], [3]]), true);
  assert.equal(guideIsRelevant("JA", 0, [...stateSeven.slice(0, 5), 8], 1, 7,
    ["jump if zero & decrement", 0, [2], [3]]), false);
  assert.equal(guideIsRelevant("S", 0, stateSeven, 1, 7, ["readblack", [2]]), true);
});

test("special guide markers appear only where a guide crosses the queen's move ray", () => {
  assert.equal(guideCrossesMove([0, 0], [8, 8], [1, 1]), false);
  assert.equal(guideCrossesMove([0, 0], [8, 8], [-1, -1]), false);
  assert.equal(guideCrossesMove([0, 0], [8, 8], [1, -1]), true);
  assert.equal(guideCrossesMove([0, 0], [0, 8], [1, 0]), true);
});
