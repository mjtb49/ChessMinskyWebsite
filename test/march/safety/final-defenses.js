import assert from "node:assert/strict";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {blackArrivals} from "../../../tools/march/probes/probe-march-final-defenses.js";

test("reverse Black arrivals agree with all physical origins for captures, pawn pushes and interpositions", async () => {
  const store = new PositionStore({
    bounds:{minX:-9, maxX:9, minY:-9, maxY:9}, chunks:{}, chunkSize:64,
    maxComponentWidth:1, maxComponentHeight:1, lines:[],
  }, [], "", {});
  const board = new SparseGame(store);
  const pieces = [
    [-8,-8,"bishopsB"], [-4,-4,"pawnsW"], [8,0,"rooksB"], [2,0,"rooksB"],
    [-5,4,"queensB"], [6,-4,"kingsB"], [0,1,"pawnsB"], [1,1,"pawnsB"],
    [0,0,"rooksW"], [-2,1,"knightsB"], [-1,-2,"knightsB"], [3,4,"knightsB"],
  ];
  for (const [x,y,piece] of pieces) board.dynamic.set([x,y].join(),piece);
  const oracle = new SparseGame(store);
  oracle.dynamic = new Map(board.dynamic);
  for (let x=-8; x<=8; x++) for (let y=-8; y<=8; y++) {
    const to = [x,y], target = await oracle.pieceAt(x,y), expected = [];
    if (!target?.endsWith("B")) for (const [fx,fy,piece] of pieces) {
      if (piece.endsWith("B") && await oracle.validatePattern(piece,[fx,fy],to,target)) expected.push([fx,fy].join());
    }
    const moves = await blackArrivals(board,to);
    assert.deepEqual(moves.map(move=>move.from.join()).sort(),expected.sort(), "arrivals at "+to);
  }
});
