import assert from "node:assert/strict";
import test from "node:test";
import {clipBoardRay} from "../../src/chess/board-geometry.js";
import {SparseGame} from "../../src/chess/game.js";
import {PositionStore, rayRange} from "../../src/chess/position-store.js";
import {guardedSandboxSquare,legalSandboxMove,visibleSandboxMoves} from "../../src/review/deviations/black-deviation-session.js";
import {nearestReleaseRayPieces} from "../../src/strategy/release/release-ray-index.js";
import {whiteCaptureCandidates} from "../../src/strategy/white/white-strategy.js";

const limit=Number.MAX_SAFE_INTEGER;
for(const direction of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
  test("distant ray clips to whole visible squares along " + direction, async () => {
    const from = direction.map(step => step * (10 - limit));
    const low = direction.map(step => step < 0 ? 0.1 : step > 0 ? -2.8 : -0.8);
    const high = direction.map(step => step < 0 ? 2.8 : step > 0 ? -0.1 : 0.8);
    const bounds = {minX: low[0], minY: low[1], maxX: high[0], maxY: high[1]};
    const first = direction.map(step => step ? -2 * step : 0);
    assert.deepEqual(clipBoardRay(from, direction, bounds), [...first, 1]);
    const line = [0, ...from, ...direction, limit, 0, 0];
    assert.deepEqual(rayRange(line, bounds), [limit - 12, limit - 11]);
    assert.equal(clipBoardRay(from, direction, {...bounds, minX: 0.1, maxX: 0.9}), null);
    const game = new SparseGame(new PositionStore({bounds, chunkSize: 16, chunks: {}, lines: []}, [], ""));
    game.dynamic.set(from.join(), "queensW");
    const expected = [first, direction.map(step => -step || 0)];
    assert.deepEqual((await game.legalMovesInBounds(from, bounds)).map(m => [m.x, m.y]), expected);
    assert.deepEqual(visibleSandboxMoves(game.dynamic, from, bounds), expected);
  });
  test("viewer, sandbox and capture policies agree on remote blockers along "+direction,async()=>{
    const along=n=>direction.map(step=>step*n || 0);
    const from=along(-limit),near=along(1),far=along(2),beyond=along(3);
    const bounds={minX:-3,maxX:3,minY:-3,maxY:3};
    const store=new PositionStore({bounds,chunkSize:16,maxComponentWidth:1,maxComponentHeight:1,chunks:{},lines:[]},[],"");
    const game=new SparseGame(store);
    // The true distances to 1 and 2 round to the same Number. Insert the
    // further queen first so a distance tie would hide the blocking pawn.
    const board=new Map([[far.join(),"queensW"],[near.join(),"pawnsB"],[from.join(),"queensB"]]);
    game.dynamic=new Map(board);
    game.turn="B";
    assert.equal(guardedSandboxSquare(board,from),false);
    assert.deepEqual(nearestReleaseRayPieces(board,from).get(direction.join()).from,near);
    const policy={actors:[{origin:far,piece:"queensW",enabled:true}],bounds};
    assert.deepEqual(whiteCaptureCandidates(policy,from,{board}),[]);
    assert.equal(legalSandboxMove(board,from,far),false);
    assert.equal((await game.move(from,far)).ok,false);
    board.delete(near.join());
    game.restore({...game.snapshot(),dynamic:board});
    assert.equal(guardedSandboxSquare(board,from),true);
    assert.deepEqual(whiteCaptureCandidates(policy,from,{board}),[0]);
    assert.equal(legalSandboxMove(board,from,far),true);
    assert.equal(legalSandboxMove(board,from,beyond),false);
    const visible=await game.legalMovesInBounds(from,bounds);
    assert.deepEqual(visibleSandboxMoves(board,from,bounds),visible.map(m=>[m.x,m.y]));
    assert.equal(visible.find(m=>m.x===far[0]&&m.y===far[1])?.capture,true);
    assert.equal((await game.move(from,far)).ok,true);

    if(direction.every(Boolean)){
      const off=[far[0],far[1]-direction[1]];
      assert.equal(legalSandboxMove(board,from,off),false);
      board.delete(far.join());board.set(off.join(),"queensW");
      assert.equal(guardedSandboxSquare(board,from),false);
      assert.deepEqual(whiteCaptureCandidates({...policy,actors:[{origin:off,piece:"queensW",enabled:true}]},from,{board}),[]);
      assert.equal(nearestReleaseRayPieces(board,from).size,0);
    }
  });
}
