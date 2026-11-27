import assert from "node:assert/strict";
import test from "node:test";
import { SparseGame } from "../../../src/chess/game.js";
import { MachinePlayback } from "../../../src/playback/machine-line.js";
import { fourStateBoard, fourStateInteriors, runFourStateDeviation } from "../../../tools/march/probes/probe-four-state-interiors.js";

const cases = [
  { clocked: false, prefix: 195, style: "register", whiteInputPly: 170,
    component: "state_caps/inc_state_bottom.txt", kingCapturePly: 245 },
  { clocked: true, prefix: 285, style: "king", whiteInputPly: 218,
    component: "transitions/transition_entrance_r_with_white_input.txt", kingCapturePly: 403 },
];

for (const {clocked, prefix, style, whiteInputPly, component, kingCapturePly} of cases) {
  test(`White wins the four-state R1 march after a ${style} deviation at ply ${prefix + 1}`, async () => {
    const fixture = await fourStateBoard(clocked);
    const board = new SparseGame(fixture.store);
    const playback = await MachinePlayback.attach(board);
    playback.whiteIterations = 2;
    while (board.history.length < prefix) {
      const step = await playback.next(null, playback.needsInput ? 7 : null);
      assert.ok(step.ok, step.message);
    }
    const increment = board.history[whiteInputPly - 1];
    assert.deepEqual([increment.piece, increment.from, increment.to],
      ["queensB", [-374, -2565], [2424, -2565]]);
    const result = await runFourStateDeviation(board, playback, fourStateInteriors(fixture), {prefix, style});
    assert.equal(result.critical?.ply, prefix + 2);
    assert.equal(result.activations[0]?.source, component);
    assert.equal(result.moves.some(m => m.role === "Register roof capture"), style === "register");
    assert.equal(result.invariantFailure, undefined);
    assert.equal(result.outcome, "White captured the king", result.detail);
    assert.equal(prefix + result.moves.length, kingCapturePly);
    assert.equal(result.moves.at(-1).captured, "kingsB");
  });
}
