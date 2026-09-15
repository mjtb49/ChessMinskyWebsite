import assert from "node:assert/strict";
import test from "node:test";

import { SparseGame } from "../dist/game.js";

function gameWith(entries) {
  const pieces = new Map(entries);
  return new SparseGame({
    manifest: {
      bounds: { minX: -20, maxX: 20, minY: -20, maxY: 20 },
      kings: { white: [], black: [] },
    },
    staticPieceAt: async (x, y) => pieces.get(`${x},${y}`) ?? null,
  });
}

test("an unmoved pawn may advance two clear squares only once", async () => {
  const game = gameWith([["0,0", "pawnsW"], ["8,8", "pawnsB"]]);
  assert.equal((await game.move([0, 0], [0, 2])).ok, true);
  assert.equal((await game.move([8, 8], [8, 7])).ok, true);
  assert.equal((await game.move([0, 2], [0, 4])).ok, false);
});

test("a sliding piece cannot pass through an occupied square", async () => {
  const game = gameWith([["0,0", "rooksW"], ["0,2", "pawnsB"]]);
  assert.equal((await game.move([0, 0], [0, 3])).ok, false);
  const capture = await game.move([0, 0], [0, 2]);
  assert.equal(capture.ok, true);
  assert.equal(capture.message, "Piece captured.");
  assert.equal(await game.pieceAt(0, 2), "rooksW");
});

test("undo restores the sparse base-position overrides", async () => {
  const game = gameWith([["1,1", "knightsW"]]);
  assert.equal((await game.move([1, 1], [2, 3])).ok, true);
  assert.equal(await game.pieceAt(1, 1), null);
  assert.equal(game.undo(), true);
  assert.equal(await game.pieceAt(1, 1), "knightsW");
  assert.equal(await game.pieceAt(2, 3), null);
});

test("legal move highlighting stops sliding rays at the first blocker", async () => {
  const game = gameWith([["0,0", "queensW"], ["0,2", "pawnsB"], ["2,0", "pawnsW"]]);
  const moves = await game.legalMovesInBounds([0, 0], { minX: -3, maxX: 3, minY: -3, maxY: 3 });
  const bySquare = new Map(moves.map((move) => [`${move.x},${move.y}`, move]));
  assert.equal(bySquare.has("0,1"), true);
  assert.equal(bySquare.get("0,2").capture, true);
  assert.equal(bySquare.has("0,3"), false);
  assert.equal(bySquare.has("1,0"), true);
  assert.equal(bySquare.has("2,0"), false);
});

test("analysis highlighting can inspect the side that is not on move", async () => {
  const game = gameWith([["0,0", "rooksB"]]);
  assert.equal((await game.legalMovesInBounds([0, 0], { minX: -1, maxX: 1, minY: -1, maxY: 1 })).length, 0);
  assert.equal((await game.legalMovesInBounds(
    [0, 0], { minX: -1, maxX: 1, minY: -1, maxY: 1 }, { analysis: true },
  )).length, 4);
});
