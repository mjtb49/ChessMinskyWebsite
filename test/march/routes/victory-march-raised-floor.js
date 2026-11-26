import assert from "node:assert/strict";
import test from "node:test";
import { SparseGame } from "../../../src/chess/game.js";
import { PositionStore } from "../../../src/chess/position-store.js";
import { chooseVictoryMarchRoute } from "../../../src/march/routes/victory-march-route.js";
import { victoryMarchState } from "../../../src/march/victory-march-state.js";

test("a low vacancy reaches a higher exterior floor without a receiving divider", async () => {
  const template = { source: "test/stepped-wall", width: 8, height: 7, pieces: [
    [1, 2, "queensW"], [2, 3, "queensW"],
    ...[3, 4, 5].flatMap(x => [[x, 3, "pawnsW"], [x, 4, "queensW"], [x, 5, "queensW"]]),
  ] };
  const manifest = { bounds: { minX: 0, minY: 0, maxX: 7, maxY: 6 },
    states: [], markers: { whiteQueenStart: [7, 6], registerQueens: [] }, lines: [],
    overview: { components: [[0, 0, 0]], walls: [] }, chunkSize: 16,
    maxComponentWidth: 8, maxComponentHeight: 7, chunks: { "0,0": { file: "memory" } } };
  const store = new PositionStore(manifest, [template], "", { "0,0": [[0, 0, 0, 0]] });
  const game = new SparseGame(store);
  assert.ok((await game.move([1, 2], [0, 2])).ok);
  const march = await victoryMarchState(game);
  for (let n = 0; n < 5; n++) {
    game.turn = "W"; // Black acts outside the fixture.
    const plan = await chooseVictoryMarchRoute(game, march, { accept: () => true });
    assert.ok(plan.ok, plan.reason);
    assert.ok((await game.move(plan.move.from, plan.move.to)).ok);
    if (plan.stage === "open-wall") {
      assert.equal(plan.move.from[1], 3);
      return;
    }
    assert.equal(plan.stage, "shift-vacancy");
  }
  assert.fail("The native gap should reach the higher floor and let its pawn advance.");
});
