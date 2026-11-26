import test from "node:test";
import assert from "node:assert/strict";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";

function fixture(pieces) {
  const all=[[0,0,"kingsW"],...pieces],templates=all.map(([,,p])=>({width:1,height:1,pieces:[[0,0,p]]}));
  const chunks={},metadata={};
  all.forEach(([x,y],i)=>{const k=`${Math.floor(x/64)},${Math.floor(y/64)}`;(chunks[k]??=[]).push([i,i,x,y]);metadata[k]={};});
  const manifest={chunkSize:64,maxComponentWidth:1,maxComponentHeight:1,chunks:metadata,lines:[],fiftyMoveRule:false,
    kings:{white:[[0,0]],black:[]},bounds:{minX:-1000001,maxX:1000001,minY:-1000001,maxY:1000001}};
  const game=new SparseGame(new PositionStore(manifest,templates,"",chunks));game.turn="B";
  return {game,opponent:new ReviewedBlackOpponent({store:game.store})};
}

for(const [piece,from] of [["pawnsB",[1,1]],["knightsB",[1,2]],["bishopsB",[30,30]],
  ["rooksB",[1000000,0]],["queensB",[0,-30]],["kingsB",[-1,-1]]]) {
  test(`${piece} captures White's king ahead of any main-line or review policy`,async()=>{
    const {game,opponent}=fixture([[...from,piece]]);
    const proposal=await opponent.propose(game,{prepare(){throw new Error("A winning capture must take priority");}});
    assert.equal(proposal.ok,true,proposal.reason);assert.deepEqual(proposal.from,from);assert.deepEqual(proposal.to,[0,0]);
    assert.equal((await opponent.play(game,proposal)).ok,true);
    assert.deepEqual(game.outcome,{result:"win",winner:"B",reason:"king-capture"});
    game.undo();assert.equal(game.outcome,null);
    assert.equal((await opponent.play(game,proposal)).ok,false,"Undo invalidates the proposal");
  });
}

test("king-capture detection respects blockers, piece movement, and pawn direction",async()=>{
  for(const pieces of [
    [[30,30,"bishopsB"],[20,20,"pawnsW"]],
    [[0,30,"queensB"],[0,10,"bishopsB"]],
    [[1,-1,"pawnsB"]],[[0,1,"pawnsB"]],
  ]) {
    const {game,opponent}=fixture(pieces);assert.equal(await opponent.captureKing(game),null);
  }
  const {game,opponent}=fixture([[30,30,"bishopsB"],[20,20,"pawnsW"]]);
  game.turn="W";assert.equal(game.recordedMove([20,20],[20,21],"pawnsW").ok,true);
  assert.deepEqual((await opponent.captureKing(game)).from,[30,30],"Discovered attacks invalidate king rays");
});

test("the actual moved king is targeted; cancellation and terminal games do not make proposals",async()=>{
  const {game,opponent}=fixture([[30,0,"rooksB"]]);
  game.turn="W";assert.equal(game.recordedMove([0,0],[1,0],"kingsW").ok,true);
  assert.equal(await opponent.captureKing(game,()=>false),null);
  const proposal=await opponent.propose(game,null);assert.deepEqual(proposal.to,[1,0]);
  assert.equal((await opponent.play(game,proposal)).ok,true);
  assert.equal((await opponent.propose(game,null)).ok,false);
});
