import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {createGateDemo,createIncrementDemo,createInstructionDemo} from "../dist/component-demo.js";
import {componentLineBindings} from "../dist/component-lines.js";
import {MachinePlayback,clockPawnPosition} from "../dist/machine-line.js";
import {PositionStore} from "../dist/position-store.js";
import {SparseGame} from "../dist/game.js";
import {machineSnapshot} from "../dist/abstract-machine.js";

const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
async function fullGame(t,id) {
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  const root=new URL(`../dist/data/positions/${id}/`,import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",root)));
  return new SparseGame(new PositionStore(manifest,templates,root.href.replace(/\/$/,"")));
}

test("50-move gate demos use the actual START setup and a one-square outside pawn reset",async()=>{
  for (const id of ["fifty-start","fifty-gate"]) {
    const binding=componentLineBindings.find(binding=>binding.id===id);
    const {game,playback}=await createGateDemo(templates,binding,[117623871,-117623871]);
    const before=game.snapshot();
    assert.equal(await game.pieceAt(...game.store.manifest.markers.whiteQueenStart),"queensW");
    if(id==="fifty-start") assert.deepEqual(playback.actors.stateQueen,playback.instance.square("1"));
    else game.halfmoves=97;
    while(!playback.complete) {
      const choice=playback.choices[0];
      assert.equal((await playback.next()).ok,true);
      if(choice.piece==="pawnsW") {
        assert.deepEqual(choice.to,[choice.from[0],choice.from[1]+1]);
        assert.equal(game.halfmoves,0);
      }
      assert.equal(game.outcome,null);
    }
    assert.equal(playback.steps,id==="fifty-start"?8:12);
    assert.equal(game.halfmoves,id==="fifty-start"?8:9);
    for(const name of ["beta","delta","zeta"]) assert.equal(await game.pieceAt(...playback.instance.square(name)),"bishopsB");
    while(playback.steps) assert.equal(playback.previous(),true);
    if(id==="fifty-gate") game.halfmoves=0;
    assert.deepEqual(game.snapshot(),before);
  }
});

test("full small INC starts inside its 50 gate, joins transitions, revisits START normally, and keeps playing",async(t)=>{
  const game=await fullGame(t,"small-inc"), before=game.snapshot();
  const playback=await MachinePlayback.attach(game);
  assert.equal(playback.instance.line.id,"fifty-start");
  const pawn=clockPawnPosition(game.store.manifest);
  let pawnMoves=0; const seen=new Set();
  for(let i=0;i<300;i++) {
    const result=await playback.next();
    assert.equal(result.ok,true,`half-move ${i+1}: ${result.message}; ${playback.explanation}`);
    seen.add(result.move.edge.instance.line.id);
    if(result.move.piece==="pawnsW") {
      pawnMoves++;
      assert.equal(game.halfmoves,0);
      assert.deepEqual(result.move.to,[pawn[0],pawn[1]+pawnMoves]);
    }
    assert.equal(playback.paused,null);
    assert.equal(game.outcome,null);
  }
  assert.equal(pawnMoves,3);
  assert.ok(seen.has("fifty-revisit"));
  assert.ok(seen.has("transition-departure-right"));
  assert.ok(seen.has("transition-turn-right"));
  assert.ok(seen.has("transition-arrival-left"));
  assert.equal(machineSnapshot(game.store.manifest,game.history).registers[0],3);
  while(playback.steps) assert.equal(playback.previous(),true);
  assert.deepEqual(game.snapshot(),before);
  for(let i=0;i<110;i++) assert.equal((await playback.next()).ok,true,`replay ${i}: ${playback.explanation}`);
});

test("all bundled machines can follow their real initial position without relocating pieces",async(t)=>{
  const {positions}=JSON.parse(await readFile(new URL("../dist/data/positions.json",import.meta.url)));
  for(const {id} of positions) {
    const game=await fullGame(t,id), before=game.snapshot();
    const playback=await MachinePlayback.attach(game);
    assert.deepEqual(game.snapshot(),before,"Attaching must not modify the position or clock");
    for(let i=0;i<8 && !playback.complete;i++) {
      const result=await playback.next();
      assert.equal(result.ok,true,`${id}: ${result.message}`);
    }
    if(game.store.manifest.fiftyMoveRule) {
      assert.equal(playback.steps,8);
      assert.equal(await game.pieceAt(...clockPawnPosition(game.store.manifest)),"pawnsW");
    }
    if(id==="universal" || id==="game-simulator") assert.ok(game.store.chunkCache.size<10,"Only local chunks are loaded");
  }
});

test("HALT stops explicitly and allows Undo into the previous chapter",async(t)=>{
  const source=await fullGame(t,"nice-small");
  const {game,store}=await createInstructionDemo(source.store,2,[0,0,0]);
  store.manifest={...store.manifest,id:"nice-small",tutorial:false,markers:{...store.manifest.markers,clockPawnStart:clockPawnPosition(source.store.manifest)}};
  const playback=await MachinePlayback.attach(game);
  for(let i=0;i<250 && !playback.complete;i++) assert.equal((await playback.next()).ok,true,playback.explanation);
  assert.equal(playback.complete,true);
  assert.match(playback.explanation,/HALT reached.*winning continuation is not recorded/);
  assert.equal(playback.previous(),true);
  assert.equal(playback.complete,false);
  assert.equal((await playback.next()).ok,true);
  assert.equal(playback.complete,true);
});

test("WHITE repeats through its horizontal corridor, reuses START, and then exits on the ordinary transition",async t=>{
  const game=await fullGame(t,"small-white-io"),before=game.snapshot();
  const playback=await MachinePlayback.attach(game);
  let branches=0,repeatEntrances=0,pawnMoves=0;
  for(let i=0;i<310;i++){
    if(playback.choices.length>1){
      const unchanged=game.snapshot();
      assert.equal((await playback.next()).ok,false,"White must explicitly choose its branch");
      assert.deepEqual(game.snapshot(),unchanged);
    }
    const result=await playback.next(playback.choices.length>1?(branches++===0?"white-repeat":"white-continue"):null);
    assert.equal(result.ok,true,`${i}: ${result.message}; ${playback.explanation}`);
    if(result.move.edge.instance.line.id==="transition-white-repeat-arrival") repeatEntrances++;
    if(result.move.piece==="pawnsW") pawnMoves++;
    assert.equal(game.outcome,null);
  }
  assert.ok(branches>=2);assert.equal(repeatEntrances,4);assert.ok(pawnMoves>=3);
  assert.ok(machineSnapshot(game.store.manifest,game.history).registers[0]>=3);
  while(playback.steps) assert.equal(playback.previous(),true);
  assert.deepEqual(game.snapshot(),before);
});

test("BLACK input runs continuously from the real starting position and accepts each new visit independently",async t=>{
  const game=await fullGame(t,"small-black-io"),playback=await MachinePlayback.attach(game),before=game.snapshot();
  let inputs=0;
  const values=[0,117623871,4];
  for(let i=0;i<305;i++){
    const input=playback.needsInput?values[inputs++]:null;
    const result=await playback.next(null,input);
    assert.equal(result.ok,true,`${i}: ${result.message}; ${playback.explanation}`);
    assert.equal(game.outcome,null);
  }
  assert.equal(inputs,3);
  assert.equal(machineSnapshot(game.store.manifest,game.history).registers[0],4);
  while(playback.steps) assert.equal(playback.previous(),true);
  assert.deepEqual(game.snapshot(),before);
});

test("the game simulator, universal machine, and both Collatz variants join their first two instructions lazily",async t=>{
  for(const id of ["game-simulator","universal","collatz","collatz-false"]){
    const game=await fullGame(t,id),before=game.snapshot(),playback=await MachinePlayback.attach(game);
    const instructions=new Set();let departures=0;
    for(let i=0;i<230 && !playback.complete;i++){
      const result=await playback.next(playback.choices.length>1?"white-continue":null,playback.needsInput?3:null);
      assert.equal(result.ok,true,`${id}, ${i}: ${result.message}; ${playback.explanation}`);
      if(result.move.edge.instance.state) instructions.add(result.move.edge.instance.state[0]);
      if(result.move.edge.id==="white-continue") departures++;
      assert.equal(game.outcome,null);
    }
    assert.ok(instructions.size>=2,`${id} must join at least two distinct instruction states`);
    if(id==="game-simulator")assert.ok(departures>=1);
    if(id==="universal" || id==="game-simulator")assert.ok(game.store.chunkCache.size<Object.keys(game.store.manifest.chunks).length/2,id);
    else assert.ok(game.store.chunkCache.size<=game.store.maxCachedChunks,id);
    while(playback.steps)assert.equal(playback.previous(),true);
    assert.deepEqual(game.snapshot(),before);
  }
});

test("WHITE configured iterations and state checkpoints survive Undo and restart on a fresh visit",async t=>{
  const game=await fullGame(t,"small-white-io"),p=await MachinePlayback.attach(game);
  p.whiteIterations=3;
  let branches=[];
  while(p.visit<3){
    const r=await p.next();assert.equal(r.ok,true,p.explanation);
    if(r.move.edge.branch)branches.push(r.move.edge.branch);
  }
  assert.deepEqual(branches,["repeat","repeat","continue"]);
  assert.equal(p.whiteIteration,1);
  const boundaries=p.stateBoundaries;assert.equal(boundaries.length,4);
  const target=boundaries.at(-2);
  while(game.history.length>target)assert.equal(p.previous(),true);
  assert.equal(p.visit,2);assert.equal(p.whiteIteration,3);
  while(p.visit<3)assert.equal((await p.next()).ok,true);
  assert.equal(p.whiteIteration,1);
});

test("reattaching audits all history and cannot bypass a legal main-line deviation",async t=>{
  const game=await fullGame(t,"small-inc"),p=await MachinePlayback.attach(game);
  for(let i=0;i<20;i++)assert.equal((await p.next()).ok,true);
  const before=game.snapshot(),history=[...game.history];
  const attached=await MachinePlayback.attach(game);
  assert.deepEqual(game.snapshot(),before);assert.deepEqual(game.history,history);
  assert.equal(attached.steps,20);assert.equal((await attached.next()).ok,true);
  // It is Black's turn here; restore a White-to-move main-line prefix.
  assert.equal(attached.previous(),true);
  const from=machineSnapshot(game.store.manifest,game.history).positions[0];
  assert.equal((await game.move(from,[from[0],from[1]-1])).ok,true);
  attached.sync();assert.match(attached.paused,/outside the recorded/);
  assert.equal((await attached.next()).ok,false);
  const deviated=game.snapshot();
  await assert.rejects(MachinePlayback.attach(game),/deviates/);
  assert.deepEqual(game.snapshot(),deviated);
  game.undo();await MachinePlayback.attach(game);
});

test("real multi-state INC chains join mirrored transitions and normal clock gates lazily",async(t)=>{
  for(const [id,start] of [["collatz",3],["collatz",1],["universal",1],["collatz-false",null]]) {
    const source=await fullGame(t,id);
    const {store,game}=await createIncrementDemo(source.store,start);
    // Test-only initialization at an INC entrance. Production playback never
    // relocates a queen or substitutes a missing instruction.
    store.manifest={...store.manifest,id,tutorial:false,markers:{...store.manifest.markers,
      clockPawnStart:clockPawnPosition(source.store.manifest)}};
    const before=game.snapshot(), playback=await MachinePlayback.attach(game);
    let count=0; const lines=new Set();
    while(!playback.complete && count<350) {
      const result=await playback.next();
      assert.equal(result.ok,true,`${id}, Z${start+1}, ${count}: ${result.message}; ${playback.explanation}`);
      lines.add(result.move.edge.instance.line.id);count++;
    }
    assert.ok(count>=64,"The instruction and its following transition must both be played");
    assert.ok([...lines].some(id=>id.startsWith("transition-arrival-")));
    if(store.manifest.fiftyMoveRule) assert.ok(lines.has("fifty-gate"));
    assert.equal(game.outcome,null);
    if(id==="collatz" && start===3) assert.ok(count>=3*76,"Three successive INC states must be traversed");
    while(playback.steps) assert.equal(playback.previous(),true);
    assert.deepEqual(game.snapshot(),before);
  }
});
