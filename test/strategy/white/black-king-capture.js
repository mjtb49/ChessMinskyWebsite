import test from "node:test";
import assert from "node:assert/strict";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame,lockPlaybackMove} from "../../../src/chess/game.js";
import {findWhiteKingCapture,trackedKingSquare} from "../../../src/chess/king-squares.js";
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

test("original king tracking follows capture, Undo and a different king moving across the same checkpoint", async () => {
  const {game,opponent} = fixture([[5,0,"kingsW"],[1,9,"rooksB"],[18,18,"knightsW"],[28,28,"knightsB"]]);
  game.store.manifest.kings.white.push([5,0]);
  game.turn = "W";
  async function play(from,to) {
    const result = await game.move(from,to);
    assert.ok(result.ok,result.message);
  }
  for (let turn = 0; turn < 63; turn++) {
    for (const n of [18,28]) {
      const a = [n,n], b = [n+1,n+2];
      await play(turn % 2 ? b : a,turn % 2 ? a : b);
    }
  }
  await play([0,0],[1,0]);
  const capture = await opponent.captureKing(game);
  assert.deepEqual(capture.to,[1,0]);
  await play(capture.from,capture.to);
  assert.equal(game.history.length,128);
  assert.equal(trackedKingSquare([0,0],"kingsW",game.history),null);
  assert.deepEqual(trackedKingSquare([5,0],"kingsW",game.history),[5,0]);
  assert.deepEqual(trackedKingSquare([0,0],"kingsW",game.history,127),[1,0]);
  assert.ok(game.undo());
  assert.ok(game.undo());
  await play([5,0],[5,1]);
  await play([1,9],[5,9]);
  assert.deepEqual(trackedKingSquare([0,0],"kingsW",game.history),[0,0]);
  assert.deepEqual(trackedKingSquare([5,0],"kingsW",game.history),[5,1]);
  await play([19,20],[18,18]);
  assert.deepEqual((await opponent.captureKing(game)).to,[5,1]);
});

test("an earlier edit or replacement can change which king crossed a later checkpoint",()=>{
  const move=(from,to,piece="kingsW")=>({from,to,piece});
  const history=Array.from({length:384},(_,i)=>move([20,i%2],[20,1-i%2],"queensB"));
  history[5]=move([0,0],[1,0]);
  const king=()=>trackedKingSquare([0,0],"kingsW",history);
  assert.deepEqual(king(),[1,0]);
  history[5]=move([2,0],[1,0]);
  assert.deepEqual(king(),[0,0]);
  history[5].from[0]=0;
  assert.deepEqual(king(),[1,0]);
  history[19]={...move([1,50],[1,0],"rooksB"),captured:"kingsW"};
  assert.equal(king(),null);
  history[19].captured=null;
  assert.deepEqual(king(),[1,0]);
});

test("shared recorded openings keep king identity on different branches and shorter histories",()=>{
  const game=new SparseGame({manifest:{}});
  game.compactUndo=true;
  const record=(a,b,piece)=>{
    assert.ok(game.recordedMove(a,b,piece).ok);
    lockPlaybackMove(game.history.at(-1));
  };
  for(let i=0;i<130;i++){
    const d=i%2;
    if(i===90)record([0,0],[1,0],"kingsW");
    else record([20,d],[20,1-d],"queensW");
    record([25,d],[25,1-d],"queensB");
  }
  const king=(h,end)=>trackedKingSquare([0,0],"kingsW",h,end);
  const original=game.history,fork=original.slice();
  fork[180]=original[184];
  const result=king(original);
  assert.deepEqual(result,[1,0]);
  result[1]=7;
  assert.deepEqual(king(original),[1,0]);
  assert.deepEqual(king(fork),[0,0]);
  assert.deepEqual(king(original,180),[0,0]);
  assert.deepEqual(king(original),[1,0]);
  const next={from:[1,0],to:[2,0],piece:"kingsW"};
  original.push(next);
  assert.deepEqual(king(original),[2,0]);
  next.to[1]=1;
  assert.deepEqual(king(original),[2,1]);
});

test("checking a stationary king never replays unrelated moves",async()=>{
  const {game,opponent}=fixture([[15,0,"rooksB"]]);
  game.history=Array.from({length:4096},()=>({get from(){assert.fail("the king never left its seat");}}));
  assert.deepEqual((await opponent.captureKing(game)).to,[0,0]);
});

test("an editor king still has original priority after moving off an initially empty square",async()=>{
  const {game,opponent}=fixture([[15,1,"rooksB"],[15,2,"rooksB"]]);
  game.store.manifest.kings.white=[[4,1],[4,2]];
  game.dynamic.set("4,1","kingsW");
  game.dynamic.set("4,2","kingsW");
  game.turn="W";
  assert.ok((await game.move([4,1],[5,1])).ok);
  assert.equal(game.removed.has("4,1"),false);
  assert.deepEqual((await opponent.captureKing(game)).to,[5,1]);
});

test("a Black king-capture proposal belongs to the history on which it was selected",async()=>{
  const {game,opponent}=fixture([[10,0,"rooksB"]]);
  const fork=new SparseGame(game.store);
  game.turn="W";
  assert.ok((await game.move([0,0],[1,0])).ok);
  assert.ok((await fork.move([0,0],[0,1])).ok);
  assert.equal(game.positionVersion,fork.positionVersion);
  const proposal=await opponent.propose(game,null);
  assert.deepEqual(proposal.to,[1,0]);
  assert.equal((await opponent.play(fork,proposal)).ok,false);
  assert.equal(fork.history.length,1);
  assert.ok((await opponent.play(game,proposal)).win);
});

test("Black can capture an unindexed or newly placed White king on its actual square",async()=>{
  const limit=Number.MAX_SAFE_INTEGER;
  const {game,opponent}=fixture([[0,3,"rooksB"]]);
  delete game.store.manifest.kings;
  assert.deepEqual((await opponent.captureKing(game)).to,[0,0]);
  game.removed.add("0,0");
  const king=[-limit,7],attacker=[limit-3,7];
  game.dynamic.set(king.join(),"kingsW");
  game.dynamic.set(attacker.join(),"rooksB");
  const capture=await opponent.propose(game,null);
  assert.deepEqual(capture.from,attacker);
  assert.deepEqual(capture.to,king);
  assert.equal((await opponent.play(game,capture)).win,true);
});

test("both sides can capture a placed king without a king index or drawing bounds",async()=>{
  const {game,opponent}=fixture([[4,0,"rooksB"],[128,2,"kingsB"],[132,2,"rooksW"]]);
  delete game.store.manifest.kings;
  delete game.store.manifest.bounds;
  const black=await opponent.propose(game,null);
  assert.deepEqual([black.from,black.to],[[4,0],[0,0]]);
  assert.equal((await opponent.play(game,black)).win,true);
  assert.ok(game.undo());
  game.turn="W";
  const white=await findWhiteKingCapture(game);
  assert.deepEqual([white.from,white.to],[[132,2],[128,2]]);
  assert.equal((await game.move(white.from,white.to)).win,true);
});
