import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {cachedExposedSquares, originalExposureForPlay} from "../../../src/strategy/white/exposed-squares.js";
import {WhiteExposureCache} from "../../../src/strategy/white/white-exposure-cache.js";
import {exposureDigest, exposureGeometry, readPublishedExposure} from "../../../src/strategy/white/exposure-asset.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {WhiteWorldInvariants} from "../../../src/strategy/white/white-world-invariants.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";

const template={source:"test/exposure-worker",width:10,height:10,pieces:[[3,3,"queensW"],[4,4,"pawnsW"],[9,5,"queensB"]]};

test("published classifications require matching geometry, content and ordered defender squares", async t => {
  const bytes = text => new TextEncoder().encode(text);
  const rows = "[[13,0,6,13,-1],[0,2,5]]";
  const geometry = await exposureDigest(bytes(exposureGeometry(template)));
  const digest = await exposureDigest(bytes(rows));
  const assets = {[geometry]: digest};
  let response = new Response(rows);
  const fetch = t.mock.method(globalThis, "fetch", async () => response);
  const read = await readPublishedExposure(template, assets);
  assert.deepEqual(read.defenses.get("0,0"), {classification:"defended", requiredDefenders:6, defenders:[{from:[1,1]},{from:[-1,0]}]});
  assert.equal(read.defenses.get("-1,-1").classification,"unsafe");
  assert.equal(await readPublishedExposure({...template, pieces:template.pieces.slice(1)}, assets), null);
  assert.equal(fetch.mock.callCount(), 1);
  response = new Response("[]");
  assert.equal(await readPublishedExposure(template, assets), null);
  response = new Response(null, {status:404});
  assert.equal(await readPublishedExposure(template, assets), null);
});
function fixture(local){
  const manifest={bounds:{minX:0,minY:0,maxX:9,maxY:9},chunkSize:64,maxComponentWidth:10,maxComponentHeight:10,
    chunks:{"0,0":{file:"memory"}},lines:[],states:[],kings:{white:[],black:[]},markers:{registerQueens:[[9,5]]}};
  return new PositionStore(manifest,[local],"",{"0,0":[[0,0,0,0]]});
}
function installWorker(t,WorkerClass){
  const previous=globalThis.Worker;
  globalThis.Worker=WorkerClass;
  t.after(()=>{if(previous===undefined)delete globalThis.Worker;else globalThis.Worker=previous;});
}
function workers() {
  let notify;
  const posted=new Promise(resolve=>{notify=resolve;});
  const all=[];
  class TestWorker {
    constructor(){all.push(this);}
    postMessage(data){this.data=structuredClone(data);notify(this);}
    respond(){this.onmessage({data:originalExposureForPlay(this.data)});}
    terminate(){this.terminated=true;}
  }
  return {TestWorker,posted,all};
}

test("the compact worker result preserves all BLACK-input exposure classifications and designated squares in order",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const block=templates.find(t=>t.source==="state_blocks/black_input_gate.txt");
  const full=cachedExposedSquares(block),live=originalExposureForPlay(block);
  assert.deepEqual(live.bounds,full.bounds);assert.equal(live.defenses.size,full.defenses.size);
  for(const [square,{classification,requiredDefenders,defenders}] of full.defenses)
    assert.deepEqual(live.defenses.get(square),{classification,requiredDefenders,defenders:defenders.map(({from})=>({from}))},square);
  assert.equal(live.defenses.get("43,90").requiredDefenders,7);
  assert.equal(live.defenses.get("35,78").requiredDefenders,6);
  assert.equal(live.defenses.get("38,41").requiredDefenders,5);
  assert.equal(live.defenses.get("39,42").classification,"unsafe");
  assert.equal(live.defenses.get("38,41").classification,"defended");
  assert.equal(live.defenses.get("35,49").classification,"vulnerable");
});

test("a failed exposure worker settles shared callers using the original classifier on current requests",async()=>{
  const {TestWorker,all}=workers(),cache=new WhiteExposureCache(TestWorker);
  let current=true;
  const stale=cache.get(template,()=>current),live=cache.get(template,()=>true);
  assert.equal(all.length,1);current=false;all[0].onmessageerror();
  assert.equal(await stale,null);
  assert.equal(await live,cachedExposedSquares(template));
  assert.equal(await cache.get(template,()=>true),await live);
  assert.ok(all[0].terminated);assert.equal(all.length,1);
});

test("a newly controlled register square checks live defenders without computing original exposure chains",async()=>{
  const local={...template,pieces:[[2,1,"rooksW"],[9,5,"queensB"]]};
  const store=fixture(local),game=new SparseGame(store);
  assert.ok((await game.move([2,1],[2,5])).ok);
  assert.ok((await game.move([9,5],[5,5])).ok);
  const world=new WhiteWorldInvariants(store,{});
  world.exposureCache={get(){assert.fail("The original rook could not control this square");}};
  const [live]=await world.queenTargetDefenses(game,[5,5],{includeDefenderChain:false});
  assert.equal(live.originallyExposed,false);
  assert.deepEqual(live.defense.safeCapturers.map(c=>c.from),[[2,5]]);
  const [complete]=await world.queenTargetDefenses(game,[5,5]);
  assert.deepEqual(complete.defense.safeCapturers,live.defense.safeCapturers);
  assert.equal(complete.defense.originalClassification,live.defense.originalClassification);
});

test("cancelling and disposing exposure requests settles every caller and rejects late worker events",async()=>{
  const {TestWorker,all}=workers(),cache=new WhiteExposureCache(TestWorker),other={...template};
  const first=cache.get(template,()=>true),second=cache.get(other,()=>true);
  const late=all[0].onmessage;
  cache.cancel();
  assert.deepEqual(await Promise.all([first,second]),[null,null]);
  assert.ok(all.every(w=>w.terminated));
  const retry=cache.get(template,()=>true);
  late({data:{bounds:{},defenses:new Map()}});
  const shared=cache.get(template,()=>true);
  assert.equal(all.length,3);
  all[2].respond();assert.equal(await retry,await shared);
  const pending=cache.get(other,()=>true);
  cache.dispose();assert.equal(await pending,null);
  assert.equal(await cache.get(template,()=>true),null);
  assert.ok(all.every(w=>w.terminated));assert.equal(all.length,4);
});

test("a worker that never replies is terminated and a still-current board gets its classifications",async()=>{
  const {TestWorker,all}=workers(),cache=new WhiteExposureCache(TestWorker,5);
  assert.equal(await cache.get(template,()=>true),cachedExposedSquares(template));
  assert.ok(all[0].terminated);
  cache.dispose();
});

test("Undo discards an in-flight exposure reply and another board chooses its actual surviving defender",async t=>{
  const {TestWorker,posted,all}=workers();
  installWorker(t,TestWorker);
  const store=fixture(template);
  const setup=async removedPawn=>{
    const game=new SparseGame(store);
    if(removedPawn)game.removed.add("4,4");
    game.turn="B";assert.ok((await game.move([9,5],[5,5])).ok);return game;
  };
  const policy=new WhiteStrategy(store,null,{useExposureWorker:true});
  t.after(()=>policy.dispose());
  const a=await setup(false),b=await setup(true),before=new WhiteStrategy(store);
  const expected=await before.propose(b);
  assert.ok(expected.ok,expected.reason);assert.deepEqual(expected.from,[3,3]);
  const stale=policy.propose(a),worker=await posted;
  const fresh=policy.propose(b);
  assert.ok(a.undo());worker.respond();
  assert.equal((await stale).ok,false);
  const result=await fresh;
  assert.ok(result.ok,result.reason);assert.deepEqual([result.from,result.to,result.piece,result.captured],
    [expected.from,expected.to,expected.piece,expected.captured]);
  assert.ok((await policy.play(b,result)).ok);assert.equal(await b.pieceAt(5,5),"queensW");
  assert.equal(all.length,1);
});

test("disposing during replay of a recorded register capture returns a cancelled response",async t=>{
  const {TestWorker,posted}=workers();
  installWorker(t,TestWorker);
  const store=fixture({...template,pieces:[...template.pieces,[7,7,"pawnsB"]]});
  const game=new SparseGame(store);game.turn="B";
  for(const [from,to] of [[[9,5],[5,5]],[[4,4],[5,5]],[[7,7],[7,6]]])
    assert.ok((await game.move(from,to)).ok);
  const policy=new WhiteStrategy(store,null,{useExposureWorker:true}),pending=policy.propose(game);
  const worker=await posted;policy.dispose();
  const cancelled=await pending;
  assert.ok(worker.terminated);assert.equal(cancelled.ok,false);assert.equal(cancelled.cancelled,true);
  assert.equal(game.history.length,3);
});
