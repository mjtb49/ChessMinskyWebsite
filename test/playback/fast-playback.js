import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {PositionStore} from "../../src/chess/position-store.js";
import {SparseGame} from "../../src/chess/game.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {createInstructionDemo} from "../../src/playback/component-demo.js";
import {instructionLines} from "../../src/playback/instruction-lines.js";

const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
function mockFetch(t){t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));}
async function fullGame(id){
  const root=new URL(`../../src/data/positions/${id}/`,import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",root)));
  return new SparseGame(new PositionStore(manifest,templates,root.href.replace(/\/$/,"")));
}

test("trusted playback matches checked moves and Undo across instructions, inputs, transitions, and clock gates without occupancy queries",async t=>{
  mockFetch(t);
  for(const id of ["small-inc","small-dec","small-white-io","small-black-io","universal","game-simulator"]){
    const checked=await fullGame(id),fast=await fullGame(id),before=fast.snapshot();
    const occupancy=t.mock.method(fast,"pieceAt",()=>{throw new Error("Fast playback must not query occupancy");});
    const paths=t.mock.method(fast,"validatePattern",()=>{throw new Error("Fast playback must not validate move paths");});
    const p=await MachinePlayback.attach(checked),q=await MachinePlayback.attach(fast,{validateMoves:false});
    p.whiteIterations=q.whiteIterations=2;
    const count=["universal","game-simulator"].includes(id)?100:220;
    let checkedMs=0,fastMs=0;
    for(let i=0;i<count;i++){
      const input=p.needsInput?{value:117623871,squareOffset:39}:null;
      let start=performance.now();const a=await p.next(null,input);checkedMs+=performance.now()-start;
      start=performance.now();const b=await q.next(null,input);fastMs+=performance.now()-start;
      assert.equal(a.ok,true,`${id} move ${i}: ${a.message}`);assert.equal(b.ok,true,b.message);
      assert.deepEqual(fast.snapshot(),checked.snapshot());
      assert.deepEqual(fast.history.at(-1),checked.history.at(-1));
    }
    assert.equal(occupancy.mock.callCount(),0);assert.equal(paths.mock.callCount(),0);
    assert.equal(fast.store.chunkCache.size,0,"Only the final camera view should need chunks");
    const reattached=await MachinePlayback.attach(fast,{validateMoves:false});
    assert.equal(reattached.steps,count);assert.equal(reattached.paused,null);
    while(q.steps)assert.equal(q.previous(),true);
    assert.deepEqual(fast.snapshot(),before);
    t.diagnostic(`${id}: ${count} moves, checked ${checkedMs.toFixed(1)} ms, trusted ${fastMs.toFixed(1)} ms`);
  }
});

test("trusted HALT preserves captures, victory, history auditing, and Undo",async t=>{
  mockFetch(t);
  const source=await fullGame("four-state-machine"),halt=instructionLines(source.store.manifest,templates).find(instance=>instance.line.id==="halt-traversal");
  const {game,store}=await createInstructionDemo(source.store,halt.state[0]);
  store.manifest={...store.manifest,tutorial:false};
  const before=game.snapshot(),p=await MachinePlayback.attach(game,{validateMoves:false});
  t.mock.method(game,"pieceAt",()=>{throw new Error("No occupancy queries for trusted captures");});
  while(!p.complete)assert.equal((await p.next()).ok,true,p.explanation);
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
  assert.equal(game.history[2].captured,"pawnsB");assert.equal(game.history.at(-1).captured,"kingsB");
  assert.equal((await MachinePlayback.attach(game,{validateMoves:false})).complete,true);
  while(p.steps)assert.equal(p.previous(),true);
  assert.deepEqual(game.snapshot(),before);
});

test("trusted playback stops at deviations and can switch legality checking back on",async t=>{
  mockFetch(t);
  const game=await fullGame("small-inc"),p=await MachinePlayback.attach(game,{validateMoves:false});
  assert.equal((await p.next()).ok,true);
  const paths=t.mock.method(game,"validatePattern");
  p.validateMoves=true;
  assert.equal((await p.next()).ok,true);assert.ok(paths.mock.callCount()>0);
  for(let i=2;i<20;i++)assert.equal((await p.next()).ok,true);
  const from=p.choices[0].from;
  assert.equal((await game.move(from,[from[0],from[1]-1])).ok,true);
  p.validateMoves=false;p.sync();assert.match(p.paused,/outside the recorded/);
  const before=game.snapshot(),length=game.history.length;
  assert.equal((await p.next()).ok,false);assert.equal(game.history.length,length);assert.deepEqual(game.snapshot(),before);
  await assert.rejects(MachinePlayback.attach(game,{validateMoves:false}),/deviates/);
  assert.equal(p.previous(),true);assert.equal((await p.next()).ok,true);
});
