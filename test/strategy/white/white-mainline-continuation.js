import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {ComponentPlayback} from "../../../src/playback/component-lines.js";
import {whiteMainLineContinuation,whiteQueenAttackedAfter} from "../../../src/strategy/white/white-mainline-continuation.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";

function fixture(extra=[]) {
  const templates=[{source:"Test/route",width:12,height:12,pieces:[[1,1,"queensW"],[10,10,"rooksB"],...extra]}];
  const manifest={bounds:{minX:0,minY:0,maxX:11,maxY:11},chunkSize:64,maxComponentWidth:12,maxComponentHeight:12,
    chunks:{"0,0":{file:"memory"}},lines:[],registerRays:{},states:[],fiftyMoveRule:false,
    markers:{whiteQueenStart:[1,1],registerQueens:[]}};
  const game=new SparseGame(new PositionStore(manifest,templates,"",{"0,0":[[0,0,0,0]]}));
  const squares={one:[2,2],two:[3,3],black:[10,9]};
  const line={start:"enter",actors:{stateQueen:{piece:"queensW"},black:{piece:"rooksB"}},nodes:{
    enter:{edges:[{id:"enter",actor:"stateQueen",to:"one",next:"reply"}]},
    reply:{edges:[{id:"reply",actor:"black",to:"black",next:"continue"}]},
    continue:{edges:[{id:"continue",actor:"stateQueen",to:"two",next:"end"}]},end:{edges:[]}}};
  const playback=new ComponentPlayback(game,{line,square:name=>squares[name]},{stateQueen:[1,1],black:[10,10]});
  return {game,playback};
}

test("White fallback follows recorded destinations without replacing the actual Black deviation",async()=>{
  const {game,playback}=fixture();await playback.next();
  assert.equal((await game.move([10,10],[9,10])).ok,true);playback.sync();
  const snapshot=game.snapshot(),history=[...game.history],node=playback.node,actors=structuredClone(playback.actors);
  const move=await whiteMainLineContinuation(game,playback);
  assert.equal(move.ok,true,move.reason);assert.deepEqual(move.from,[2,2]);assert.deepEqual(move.to,[3,3]);
  assert.equal(move.role,"main-line-continuation");assert.deepEqual(game.snapshot(),snapshot);
  assert.deepEqual(game.history,history);assert.equal(playback.node,node);assert.ok(playback.paused);
  assert.deepEqual(playback.actors,actors);
  assert.equal(await game.pieceAt(9,10),"rooksB");assert.equal(await game.pieceAt(10,9),null);
});

test("White fallback refuses an actual blocker, including after Undo and a new Black branch",async()=>{
  const {game,playback}=fixture();await playback.next();await game.move([10,10],[9,10]);
  assert.equal((await whiteMainLineContinuation(game,playback)).ok,true);
  game.undo();assert.equal((await game.move([10,10],[3,10])).ok,true);
  const reply=await whiteMainLineContinuation(game,playback);
  assert.equal(reply.ok,false);assert.match(reply.reason,/capture the state queen/);
});

test("White fallback does not manufacture a route after a White deviation or cancellation",async()=>{
  const {game,playback}=fixture();await game.move([1,1],[1,2]);await game.move([10,10],[9,10]);
  assert.equal((await whiteMainLineContinuation(game,playback)).ok,false);
  game.undo();game.undo();await playback.next();await game.move([10,10],[9,10]);
  const result=await whiteMainLineContinuation(game,playback,{isCurrent:()=>false});
  assert.equal(result.ok,false);assert.match(result.reason,/Position changed/);
});

test("sparse queen-safety check includes pawn and knight attacks, and removes the moving queen blocker",async()=>{
  for(const [extra,move] of [
    [[[4,4,"pawnsB"]],{from:[1,1],to:[3,3],piece:"queensW"}],
    [[[4,5,"knightsB"]],{from:[1,1],to:[3,3],piece:"queensW"}],
    [[[0,0,"bishopsB"]],{from:[1,1],to:[3,3],piece:"queensW"}],
  ]) {
    const {game}=fixture(extra),before=game.snapshot();
    assert.equal(await whiteQueenAttackedAfter(game,move),true);assert.deepEqual(game.snapshot(),before);
  }
});

test("the assembled INC U-turn exit reaches its critical crossing and first released queen after a remote guard push",async t=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  const root=new URL("../../../src/data/positions/small-inc/",import.meta.url),manifest=JSON.parse(await readFile(new URL("manifest.json",root)));
  const store=new PositionStore(manifest,templates,root.href.replace(/\/$/,"")),game=new SparseGame(store),playback=await MachinePlayback.attach(game);
  const top=manifest.overview.components.find(part=>templates[part[0]].source==="state_caps/inc_state_top.txt"),world=p=>p.map((n,i)=>n+top[i+1]);
  let reached=false;
  for(let i=0;i<150;i++){
    const result=await playback.next();assert.equal(result.ok,true,result.message);
    if(result.move.piece==="queensW"&&result.move.to.join()===world([66,14]).join()){reached=true;break;}
  }
  assert.equal(reached,true,"the test reaches the actual top-U-turn departure through authored legal play");
  assert.equal((await game.move(world([17,41]),world([17,40]))).ok,true);
  const strategy=new WhiteStrategy(store),first=await strategy.propose(game,{playback});
  assert.equal(first.ok,true,first.reason);assert.equal(first.release.opening.kind,"critical-pipe-crossing");
  assert.notEqual(first.component[1],top[0],"the continuation uses the adjoining critical crossing, not an isolated cap fixture");
  assert.equal((await strategy.play(game,first)).ok,true);
  let bishop=[16,40],endpoint=false,whiteMoves=1;
  for(let i=0;i<12;i++){
    // This existing remote gate bishop supplies real legal Black turns. No
    // extra pieces, abstract waits, or counterfactual register moves are added.
    const destination=bishop[0]===16?[12,36]:[16,40];
    assert.equal((await game.move(world(bishop),world(destination))).ok,true);bishop=destination;
    const reply=await strategy.propose(game,{playback});assert.equal(reply.ok,true,reply.reason);
    assert.equal((await strategy.play(game,reply)).ok,true);whiteMoves++;
    if(reply.endpoint){endpoint=true;break;}
  }
  assert.equal(endpoint,true);assert.equal(whiteMoves,7,"the manuscript crossing route ends at its first non-state queen move");
  assert.match((await strategy.propose(game,{playback})).reason,/White must be to move/);
});
