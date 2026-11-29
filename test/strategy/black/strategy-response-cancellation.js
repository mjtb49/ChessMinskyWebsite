import test from "node:test";
import assert from "node:assert/strict";
import {ProgrammedPlay} from "../../../src/playback/programmed-play.js";
import {SparseGame} from "../../../src/chess/game.js";
import {ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";

const deferred=()=>{let resolve;return {promise:new Promise(done=>{resolve=done;}),resolve:value=>resolve(value)};};

test("retiring a Black decision during playback preparation skips the obsolete policy",async()=>{
  const game=blackGame(),opponent=new ReviewedBlackOpponent({}),started=deferred(),finished=deferred();
  let current=true;
  const line={async prepare(){started.resolve();await finished.promise;},sync(){assert.fail("A retired input decision must not select a defense");}};
  const pending=opponent.propose(game,line,{isCurrent:()=>current});
  await started.promise;
  current=false;finished.resolve();
  const result=await pending;
  assert.equal(result.cancelled,true);assert.equal(result.ok,false);assert.equal(game.history.length,0);
});
function blackGame() {
  const game=new SparseGame({manifest:{bounds:{minX:0,minY:0,maxX:10,maxY:10},kings:{white:[],black:[]}},
    staticPieceAt:async(x,y)=>x===0 && y===0?"queensB":null});
  game.turn="B";return game;
}
test("Black opponent propagates cancellation through real asynchronous move legality",async()=>{
  const game=blackGame(),before=game.snapshot(),entered=deferred(),release=deferred();let current=true;
  game.store.firstOccupiedOnSegment=async()=>{entered.resolve();await release.promise;return null;};
  const opponent=new ReviewedBlackOpponent({store:game.store});
  const pending=opponent.play(game,{ok:true,version:game.positionVersion,from:[0,0],to:[0,3],reason:"Test reply"},{isCurrent:()=>current});
  await entered.promise;current=false;release.resolve();const result=await pending;
  assert.equal(result.ok,false);assert.equal(result.cancelled,true);assert.deepEqual(game.snapshot(),before);
  assert.equal(game.history.length,0);assert.equal(opponent.certificates.length,0);
});

test("starting a position load cancels the response before it mutates the still-visible old game",async()=>{
  const game=blackGame(),before=game.snapshot(),entered=deferred(),release=deferred();
  const opponent={propose:async()=>({ok:true,from:[0,0],to:[0,1]}),
    async play(active,proposal,options){entered.resolve();await release.promise;return active.move(proposal.from,proposal.to,options);}};
  const c=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>null,blackFor:()=>opponent});
  const pending=c.move();await entered.promise;c.invalidate();
  release.resolve();const result=await pending;
  assert.equal(result.ok,false);assert.equal(result.cancelled,true);assert.deepEqual(game.snapshot(),before);assert.equal(game.history.length,0);
});

test("an obsolete response cannot clear a new position's pending decision",async()=>{
  let game=blackGame();const entered=deferred(),release=deferred(),newEntered=deferred(),newRelease=deferred();
  const old=game,oldOpponent={propose:async()=>({ok:true,from:[0,0],to:[0,1]}),async play(){entered.resolve();await release.promise;return {ok:false,cancelled:true};}};
  const newOpponent={async propose(){newEntered.resolve();await newRelease.promise;return {ok:false,reason:"Uncovered"};}};
  const c=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>null,blackFor:g=>g===old?oldOpponent:newOpponent});
  const pending=c.move();await entered.promise;game=blackGame();c.invalidate();const next=c.refresh();await newEntered.promise;
  const active=c.pending;release.resolve();assert.equal((await pending).cancelled,true);assert.equal(c.pending,active);
  newRelease.resolve();await next;assert.equal(c.action.game,game);
});

test("a rejected manual move still cancels an older automatic proposal",async()=>{
  const game=blackGame(),before=game.snapshot(),proposalEntered=deferred(),proposalRelease=deferred(),manualEntered=deferred(),manualRelease=deferred();
  let played=0;
  game.store.firstOccupiedOnSegment=async()=>{manualEntered.resolve();await manualRelease.promise;return {x:0,y:2,piece:"pawnsW"};};
  const opponent={async propose(){proposalEntered.resolve();await proposalRelease.promise;return {ok:true,from:[0,0],to:[0,1]};},
    async play(){played++;return {ok:true};}};
  const c=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>null,blackFor:()=>opponent});
  const automatic=c.move();await proposalEntered.promise;
  const manual=c.move([0,0],[0,3]);await manualEntered.promise;
  manualRelease.resolve();assert.equal((await manual).ok,false);
  proposalRelease.resolve();assert.equal((await automatic).cancelled,true);
  assert.deepEqual(game.snapshot(),before);assert.equal(game.history.length,0);assert.equal(played,0);
});
