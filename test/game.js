import assert from "node:assert/strict";
import test from "node:test";

import { SparseGame } from "../dist/game.js";

function gameWith(entries, { fiftyMoveRule = false } = {}) {
  const pieces = new Map(entries);
  const kings = { white: [], black: [] };
  for (const [key, piece] of entries) {
    if (piece === "kingsW") kings.white.push(key.split(",").map(Number));
    if (piece === "kingsB") kings.black.push(key.split(",").map(Number));
  }
  return new SparseGame({
    manifest: {
      bounds: { minX: -20, maxX: 20, minY: -20, maxY: 20 },
      kings,
      fiftyMoveRule,
    },
    staticPieceAt: async (x, y) => pieces.get(`${x},${y}`) ?? null,
  });
}

async function playKnightClock(game, count) {
  const positions = { W: [0, 0], B: [10, 10] };
  for (let index = 0; index < count; index += 1) {
    const color = game.turn;
    const from = positions[color];
    const to = from[0] % 2 === 0 ? [from[0] + 1, from[1] + 2] : [from[0] - 1, from[1] - 2];
    const result = await game.move(from, to);
    assert.equal(result.ok, true);
    positions[color] = to;
  }
  return positions;
}

test("recorded playback still enforces single-square pawns, exact coordinates, turn, and game termination",async()=>{
  const game=gameWith([["0,0","pawnsW"],["1,1","queensW"],["10,0","kingsB"]]);
  const before=game.snapshot();
  assert.equal(game.recordedMove([0,0],[0,2],"pawnsW").ok,false);
  assert.equal(game.recordedMove([0,0],[0,1.5],"pawnsW").ok,false);
  assert.equal(game.recordedMove([10,0],[10,1],"kingsB").ok,false);
  assert.deepEqual(game.snapshot(),before);
  assert.equal(game.recordedMove([0,0],[0,1],"pawnsW").ok,true);
  assert.equal(game.halfmoves,0);
  assert.equal(game.recordedMove([10,0],[10,1],"kingsB").ok,true);
  assert.equal(game.recordedMove([1,1],[10,1],"queensW","kingsB").ok,true);
  assert.equal(game.outcome.reason,"king-capture");
  assert.equal(game.recordedMove([0,0],[1,0],"queensB").ok,false);
  while(game.history.length)game.undo();assert.deepEqual(game.snapshot(),before);
});

test("trusted playback preserves the optional 50-move draw counter",()=>{
  for(const fiftyMoveRule of [false,true]){
    const game=gameWith([],{fiftyMoveRule});game.halfmoves=99;
    assert.equal(game.recordedMove([0,0],[0,1],"queensW").ok,true);
    assert.equal(game.outcome?.reason ?? null,fiftyMoveRule?"fifty-move":null);
    game.undo();assert.equal(game.halfmoves,99);assert.equal(game.outcome,null);
  }
});

test("both colors of pawn advance only one square, including on their first move", async () => {
  const game = gameWith([["0,0", "pawnsW"], ["8,8", "pawnsB"]]);
  assert.equal((await game.move([0, 0], [0, 2])).ok, false);
  assert.equal(game.history.length, 0);
  assert.equal((await game.move([0, 0], [0, 1])).ok, true);
  assert.equal((await game.move([8, 8], [8, 6])).ok, false);
  assert.equal((await game.move([8, 8], [8, 7])).ok, true);
  assert.equal((await game.move([0, 1], [0, 3])).ok, false);
  assert.equal((await game.move([0, 1], [0, 2])).ok, true);
});

test("pawn highlighting excludes double steps and retains diagonal captures", async () => {
  const game = gameWith([["0,0", "pawnsW"], ["1,1", "pawnsB"], ["8,8", "pawnsB"], ["7,7", "pawnsW"]]);
  const bounds = game.store.manifest.bounds;
  for (const [from, expected] of [[[0, 0], ["0,1", "1,1"]], [[8, 8], ["7,7", "8,7"]]]) {
    const moves = await game.legalMovesInBounds(from, bounds, { analysis: true });
    assert.deepEqual(moves.map(({ x, y }) => `${x},${y}`).sort(), expected);
    assert.equal(moves.find((move) => move.x !== from[0]).capture, true);
  }
  assert.equal((await game.move([0, 0], [1, 1])).ok, true);
  assert.equal((await game.move([8, 8], [7, 7])).ok, true);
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

test("capturing the opposing king wins and undo restores play", async () => {
  const game = gameWith([["0,0", "rooksW"], ["0,3", "kingsB"]]);
  const result = await game.move([0, 0], [0, 3]);
  assert.deepEqual(game.outcome, { result: "win", winner: "W", reason: "king-capture" });
  assert.equal(result.ok, true);
  assert.equal(result.win, true);
  assert.equal(result.gameOver, true);
  assert.equal(result.message, "White wins by king capture.");
  assert.equal((await game.move([0, 3], [0, 2])).ok, false);
  assert.equal(game.undo(), true);
  assert.equal(game.outcome, null);
  assert.equal(await game.pieceAt(0, 3), "kingsB");
});

test("capture-the-king play permits moving into check", async () => {
  const game = gameWith([["0,0", "kingsW"], ["0,4", "rooksB"]]);
  const result = await game.move([0, 0], [0, 1]);
  assert.equal(result.ok, true);
  assert.equal(await game.pieceAt(0, 1), "kingsW");
});

test("resolved sliding rays are reused for long move validation", async () => {
  let segmentQueries = 0;
  const game = new SparseGame({
    manifest: { bounds: { minX: -1000, maxX: 1000, minY: -1000, maxY: 1000 }, kings: { white: [], black: [] } },
    staticPieceAt: async (x, y) => x === 0 && y === 0 ? "rooksW" : null,
    firstOccupiedOnSegment: async () => { segmentQueries += 1; return null; },
  });
  await game.slidingRayLimits([0, 0], "rooksW");
  assert.equal(segmentQueries, 4);
  assert.equal(await game.validatePattern("rooksW", [0, 0], [900, 0], null), true);
  assert.equal(segmentQueries, 4);
});

test("the 50-move rule draws enabled machines after 100 quiet halfmoves", async () => {
  const game = gameWith([["0,0", "knightsW"], ["10,10", "knightsB"]], { fiftyMoveRule: true });
  const positions = await playKnightClock(game, 100);
  assert.deepEqual(game.outcome, { result: "draw", reason: "fifty-move" });
  assert.equal(game.halfmoves, 100);
  assert.equal((await game.move(positions.W, [1, 2])).ok, false);
  assert.equal(game.undo(), true);
  assert.equal(game.outcome, null);
  assert.equal(game.halfmoves, 99);
});

test("the 50-move clock has no effect when the machine omits its components", async () => {
  const game = gameWith([["0,0", "knightsW"], ["10,10", "knightsB"]]);
  await playKnightClock(game, 102);
  assert.equal(game.outcome, null);
  assert.equal(game.halfmoves, 102);
});

test("pawn moves reset an enabled 50-move clock", async () => {
  const game = gameWith([["0,0", "pawnsW"]], { fiftyMoveRule: true });
  game.halfmoves = 99;
  assert.equal((await game.move([0, 0], [0, 1])).ok, true);
  assert.equal(game.halfmoves, 0);
  assert.equal(game.outcome, null);
});
