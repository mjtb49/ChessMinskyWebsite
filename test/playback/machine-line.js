import { bundledMachineUrl } from "../../tools/construction/node-machine-data.js";
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {createGateDemo,createIncrementDemo,createInstructionDemo,demoQueenPosition} from "../../src/playback/component-demo.js";
import {componentLineBindings,bindComponentLine,ComponentPlayback} from "../../src/playback/component-lines.js";
import {instructionLines} from "../../src/playback/instruction-lines.js";
import {MachinePlayback,clockPawnPosition} from "../../src/playback/machine-line.js";
import {PositionStore} from "../../src/chess/position-store.js";
import {SparseGame} from "../../src/chess/game.js";
import {machineSnapshot} from "../../src/playback/abstract-machine.js";
import {PlaybackControls} from "../../src/playback/playback-controls.js";
import {forkPlayback} from "../../src/playback/playback-fork.js";
import {createCustomPosition} from "../../src/viewer/custom-position.js";

const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
async function fullGame(t,id) {
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  const root=new URL(`../../src/data/positions/${id}/`,import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",root)));
  return new SparseGame(new PositionStore(manifest,templates,root.href.replace(/\/$/,"")));
}

test("the viewer can lock a recorded prefix and still undo it or replace its tail",async t=>{
  const game=await fullGame(t,"universal");
  for(const validateMoves of [true,false]){
    game.reset();
    const playback=await MachinePlayback.attach(game,{validateMoves,lockHistory:true});
    for(let i=0;i<32;i++)assert.equal((await playback.next()).ok,true);
    assert.ok(Object.isFrozen(game.history[0]));
    const last=game.history.at(-1),snapshot=structuredClone(last);
    assert.ok(Object.isFrozen(last)&&Object.isFrozen(last.from)&&Object.isFrozen(last.to));
    assert.equal(playback.previous(),true);
    assert.deepEqual(game.snapshot(),snapshot.before);
    assert.equal((await playback.next()).ok,true);
    assert.notEqual(game.history.at(-1),last);
    assert.deepEqual(structuredClone(game.history.at(-1)),snapshot);
  }
});

async function builtGame(file,fiftyMoveRule=true,initialValues) {
  const definition=JSON.parse(await readFile(bundledMachineUrl(file)));
  if(initialValues) {
    assert.equal(initialValues.length,definition.registers.length);
    definition.registers=definition.registers.map(([key],i)=>[key,initialValues[i]]);
  }
  const pieces=JSON.parse(await readFile(new URL("../../src/data/builder-pieces.json",import.meta.url)));
  const position=await createCustomPosition({...definition,fiftyMoveRule},"custom-test",pieces);
  return new SparseGame(new PositionStore(position.manifest,position.templates,"./",position.chunks));
}

test("50-move gate demos use the actual START setup and a one-square outside pawn reset",async()=>{
  for (const id of ["fifty-start","fifty-gate"]) {
    const binding=componentLineBindings.find(binding=>binding.id===id);
    const {game,playback}=await createGateDemo(templates,binding,[117623871,-117623871]);
    const before=game.snapshot();
    assert.equal(Object.hasOwn(playback.instance.line.squares,"entrance"),false);
    assert.throws(()=>playback.instance.square("entrance"),/Unknown component square/);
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

test("re-entering a component checks its edges without rescanning distant sparse edits",async()=>{
  const binding=componentLineBindings.find(b=>b.id==="fifty-gate");
  const {game,playback}=await createGateDemo(templates,binding,[-5000,8000]);
  const {instance,initialActors}=playback;
  const enter=()=>ComponentPlayback.attach(game,instance,initialActors);
  for(let i=0;i<2000;i++){
    game.removed.add(i+",1000");
    game.dynamic.set(i+",1001","pawnsB");
  }
  await enter();
  game.removed[Symbol.iterator]=game.dynamic.keys=()=>assert.fail("scanned unrelated edits");
  await enter();
  const {minX,minY,maxX,maxY}=instance.line.bounds;
  for(const x of [minX,maxX])for(const y of [minY,maxY]){
    const at=[x+instance.origin[0],y+instance.origin[1]],key=at.join();
    const piece=await game.pieceAt(...at);
    if(piece)game.removed.add(key);
    else game.dynamic.set(key,"pawnsW");
    await assert.rejects(enter(),/gate has changed/);
    game.dynamic.delete(key);
    game.removed.delete(key);
    await enter();
  }
});

test("START is exactly the ordinary clock gate partway through its line and plays the identical suffix",async()=>{
  const ordinary=await createGateDemo(templates,componentLineBindings.find(b=>b.id==="fifty-gate"));
  const start=await createGateDemo(templates,componentLineBindings.find(b=>b.id==="fifty-start"));
  for(let i=0;i<4;i++)assert.equal((await ordinary.playback.next()).ok,true);
  const bounds=start.playback.instance.line.bounds;
  async function board(game) {
    await game.store.ensureBounds(bounds);
    return game.store.visiblePieces(bounds,game.removed,game.dynamic,30000).pieces.map(p=>p.join()).sort();
  }
  assert.deepEqual(await board(start.game),await board(ordinary.game));
  while(!start.playback.complete) {
    const a=start.playback.choices[0],b=ordinary.playback.choices[0];
    assert.deepEqual([a.piece,a.from,a.to],[b.piece,b.from,b.to]);
    assert.equal((await start.playback.next()).ok,true);
    assert.equal((await ordinary.playback.next()).ok,true);
    assert.deepEqual(await board(start.game),await board(ordinary.game));
  }
  assert.equal(ordinary.playback.complete,true);
});

test("clock-enabled INC starts inside its 50 gate, joins transitions, revisits START normally, and keeps playing",async()=>{
  const game=await builtGame("inc_state"), before=game.snapshot();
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
      assert.equal(game.history.length,100*pawnMoves-1,"The first reset is White's 50th move; every later reset is exactly 50 moves apart");
      assert.equal(game.history.at(-1).before.halfmoves,pawnMoves===1?98:99,"The pawn must move before Black can claim the next 50-move draw");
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

for(const fiftyMoveRule of [false,true]) test(`the four-state machine follows both JZDEC branches, BLACK, repeated WHITE and HALT with clock ${fiftyMoveRule}`,async()=>{
  const game=await builtGame("four_state_machine",fiftyMoveRule),before=game.snapshot();
  const playback=await MachinePlayback.attach(game);
  playback.whiteIterations=2;
  const instructions=[],branches=[],pawnPlies=[];
  let whiteInputRegisterMoves=0;
  let previousInstruction=null;
  for(let i=0;i<650 && !playback.complete;i++) {
    const choice=playback.choices[0];
    const clockBefore=game.halfmoves;
    const result=await playback.next(null,playback.needsInput?7:null);
    assert.equal(result.ok,true,`${i}: ${result.message}; ${playback.explanation}`);
    const instance=result.move.edge.instance;
    if(instance.line.id==="white-increment-traversal" && result.move.edge.actor==="registerQueen") {
      const prior=machineSnapshot(game.store.manifest,game.history.slice(0,-1));
      assert.deepEqual(result.move.from,prior.positions[1],"WHITE must move the original R1 register queen");
      whiteInputRegisterMoves++;
    }
    if(instance.state && instance!==previousInstruction) {
      instructions.push(instance.line.id);previousInstruction=instance;
    } else if(!instance.state) previousInstruction=null;
    if(result.move.edge.branch)branches.push(result.move.edge.branch);
    if(result.move.piece==="pawnsW") {
      assert.equal(clockBefore,pawnPlies.length?99:98,"The pawn moves on White's 50th turn, before Black can claim a draw");
      assert.equal(game.halfmoves,0);
      pawnPlies.push(game.history.length);
    }
    if(instance.binding.id.startsWith("fifty-") && choice.edge.actor==="stateQueen" && choice.edge.to==="1")
      assert.equal(game.halfmoves,pawnPlies.length?98:97,"White reaches every ordinary clock gate on her 49th move");
    if(!result.move.edge.capture)assert.equal(game.outcome,null);
  }
  assert.deepEqual(instructions,["jzdec-nonzero-traversal","black-input-traversal","white-increment-traversal","white-increment-traversal","jzdec-zero-traversal","halt-traversal"]);
  assert.deepEqual(branches,["repeat","continue"]);
  assert.ok(whiteInputRegisterMoves>=2,"Both WHITE iterations include physical register moves");
  assert.deepEqual(pawnPlies,fiftyMoveRule?[99,199,299,399,499]:[]);
  const boundaries=playback.stateBoundaries;
  assert.deepEqual(boundaries.slice(1).map((ply,index)=>(ply-boundaries[index])/2),
    fiftyMoveRule?[48,50,50,50,50]:[40,40,32,32,36],
    "Instruction and transition tempi match the manuscript; START omits the initial entry and pawn-push pair");
  assert.deepEqual(machineSnapshot(game.store.manifest,game.history).registers,[9,0,0]);
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
  while(playback.steps)assert.equal(playback.previous(),true);
  assert.deepEqual(game.snapshot(),before,"Undo restores the exact generated starting position, including START bishops and clock pawn");
});

for(const [initialValues,expected,blackReads] of [
  [undefined,[1,0,0],0],
  [[0,2,1],[8,0,0],1],
]) test(`Example Machine 3 plays its two countdowns to HALT from ${initialValues??"the supplied position"}`,async()=>{
  const game=await builtGame("example_machine_3",false,initialValues);
  const playback=await MachinePlayback.attach(game);
  let reads=0;
  for(let ply=0;ply<1000 && !playback.complete;ply++) {
    const input=playback.needsInput?7:null;
    if(input!==null) reads++;
    const result=await playback.next(null,input);
    assert.ok(result.ok,result.message);
  }
  assert.equal(reads,blackReads);
  assert.deepEqual(machineSnapshot(game.store.manifest,game.history).registers,expected);
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

test("all bundled machines can follow their real initial position without relocating pieces",async(t)=>{
  const {positions}=JSON.parse(await readFile(new URL("../../src/data/positions.json",import.meta.url)));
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
    } else assert.equal(clockPawnPosition(game.store.manifest),null);
    if(id==="universal" || id==="game-simulator") assert.ok(game.store.chunkCache.size<10,"Only local chunks are loaded");
  }
});

test("a transition into HALT continues through pawn and king capture, audits history, and supports Undo",async(t)=>{
  const source=await fullGame(t,"four-state-machine");
  const {game,store}=await createInstructionDemo(source.store,2,[0,0,0]);
  store.manifest={...store.manifest,id:"four-state-machine",tutorial:false,markers:{...store.manifest.markers,clockPawnStart:clockPawnPosition(source.store.manifest)}};
  const playback=await MachinePlayback.attach(game);
  for(let i=0;i<250 && !playback.complete;i++) assert.equal((await playback.next()).ok,true,playback.explanation);
  assert.equal(playback.complete,true);
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
  assert.equal(playback.active.instance.line.id,"halt-traversal");
  assert.equal(playback.active.steps,7);
  assert.equal(game.history.at(-1).captured,"kingsB");
  const finished=game.snapshot(),history=[...game.history];
  const attached=await MachinePlayback.attach(game);
  assert.equal(attached.complete,true);assert.equal(attached.paused,null);
  assert.deepEqual(game.snapshot(),finished);assert.deepEqual(game.history,history);
  assert.equal(playback.previous(),true);
  assert.equal(playback.complete,false);
  assert.equal((await playback.next()).ok,true);
  assert.equal(playback.complete,true);
  assert.deepEqual(game.snapshot(),finished);
});

test("HALT joins its normal 50-move gate and ends in king capture without expanding large machines",async t=>{
  for(const id of ["collatz","universal","game-simulator"]){
    const source=await fullGame(t,id),halt=instructionLines(source.store.manifest,templates).find(instance=>instance.line.id==="halt-traversal");
    const binding=componentLineBindings.find(binding=>binding.id==="fifty-gate");
    const part=source.store.manifest.overview.components.find(part=>part[3]?.includes(halt.state[0]) && templates[part[0]].source===binding.source);
    const gate=bindComponentLine([0,...part.slice(0,3)],templates,binding);
    // Test-only starting position on the incoming pipe, before the gate's first
    // recorded square. The pipe boundary is not a named main-line destination.
    const queenStart=demoQueenPosition(gate);
    const entry={...halt,line:{...halt.line,demoQueenStart:queenStart.map((n,i)=>n-halt.origin[i])}};
    // Initialization must not attach HALT before its blocking clock gate is
    // traversed. Restore the real attachment before exercising any playback.
    const setup=t.mock.method(ComponentPlayback,"attach",async()=>null);
    let demo;
    try {demo=await createInstructionDemo(source.store,halt.state[0],[0,0,0],[entry]);}
    finally {setup.mock.restore();}
    const {game,store}=demo;
    store.manifest={...store.manifest,id,tutorial:false,markers:{...store.manifest.markers,clockPawnStart:clockPawnPosition(source.store.manifest)}};
    const before=game.snapshot(),p=await MachinePlayback.attach(game),lines=new Set();
    assert.equal(p.instance.line.id,"fifty-gate");
    while(!p.complete){const result=await p.next();assert.equal(result.ok,true,p.explanation);lines.add(result.move.edge.instance.line.id);}
    assert.deepEqual([...lines],["fifty-gate","halt-traversal"]);
    assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
    assert.equal(p.steps,19);
    assert.equal((await MachinePlayback.attach(game)).paused,null);
    while(p.steps)assert.equal(p.previous(),true);
    assert.deepEqual(game.snapshot(),before);
    assert.ok(store.chunkCache.size<=store.maxCachedChunks);
  }
});

for(const fiftyMoveRule of [false,true]) test(`WHITE repeats through its horizontal corridor and ordinary transition with 50-move rule ${fiftyMoveRule}`,async t=>{
  const game=fiftyMoveRule?await fullGame(t,"small-white-io"):await builtGame("white_state",false),before=game.snapshot();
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
  assert.ok(branches>=2);assert.equal(repeatEntrances,4);
  if(fiftyMoveRule)assert.ok(pawnMoves>=3);else assert.equal(pawnMoves,0);
  assert.ok(machineSnapshot(game.store.manifest,game.history).registers[0]>=3);
  while(playback.steps) assert.equal(playback.previous(),true);
  assert.deepEqual(game.snapshot(),before);
});

test("WHITE corridor alternatives survive checked and trusted history reattachment, repetition and Undo",async()=>{
  for(const fiftyMoveRule of [false,true])for(const validateMoves of [false,true])for(const x of [12,14]) {
    const game=await builtGame("white_state",fiftyMoveRule),before=game.snapshot();
    let playback=await MachinePlayback.attach(game,{validateMoves});
    for(let i=0;i<160 && playback.active.instance.line.id!=="transition-white-repeat-arrival";i++) {
      const repeat=playback.choices.find(move=>move.edge.id==="white-repeat");
      assert.equal((await playback.next(repeat?.edge.id)).ok,true,playback.explanation);
    }
    assert.equal(playback.active.instance.line.id,"transition-white-repeat-arrival");
    const value=machineSnapshot(game.store.manifest,game.history).registers[0];
    const destination=[x,14].map((v,i)=>v+playback.active.instance.origin[i]);
    const move=await game.move(playback.choices[0].from,destination);
    assert.equal(move.ok,true,move.message);
    await playback.prepare();
    assert.equal(playback.paused,null);
    playback=await MachinePlayback.attach(game,{validateMoves});
    assert.deepEqual(playback.active.actors.stateQueen,destination);
    assert.equal(playback.choices[0].edge.to,"alpha");
    for(let i=0;i<160 && machineSnapshot(game.store.manifest,game.history).registers[0]===value;i++) {
      assert.equal((await playback.next()).ok,true,playback.explanation);
    }
    assert.equal(machineSnapshot(game.store.manifest,game.history).registers[0],value+1);
    while(playback.steps)assert.equal(playback.previous(),true);
    assert.deepEqual(game.snapshot(),before);
  }
});

test("BLACK input runs continuously from the real starting position and accepts each new visit independently",async t=>{
  const game=await fullGame(t,"small-black-io"),playback=await MachinePlayback.attach(game),before=game.snapshot();
  let inputs=0;
  const values=[0,117623871,4];
  for(let i=0;i<400 && playback.visit<3;i++){
    const input=playback.needsInput?values[inputs++]:null;
    const result=await playback.next(null,input);
    assert.equal(result.ok,true,`${i}: ${result.message}; ${playback.explanation}`);
    assert.equal(game.outcome,null);
  }
  assert.equal(playback.visit,3);
  assert.equal(inputs,3);
  assert.equal(machineSnapshot(game.store.manifest,game.history).registers[0],4);
  while(playback.steps) assert.equal(playback.previous(),true);
  assert.deepEqual(game.snapshot(),before);
});

test("the Halting Game Simulator, Universal Minsky Machine, and both Collatz variants join their first two instructions lazily",async t=>{
  for(const id of ["game-simulator","universal","collatz","collatz-false"]){
    const game=await fullGame(t,id),before=game.snapshot(),playback=await MachinePlayback.attach(game);
    const instructions=new Set();let departures=0;
    for(let i=0;i<230 && !playback.complete;i++){
      const result=await playback.next(playback.choices.some(move=>move.edge.id==="white-continue")?"white-continue":null,playback.needsInput?3:null);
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
  const expectedEntry=p.chapters.find(c=>c.context.whiteInputKey===p.whiteInputKey &&
    ["gate","instruction"].includes(c.context.phase)).playback;
  const chapters=p.chapters;
  let visits=0;
  p.chapters=new Proxy(chapters,{get(rows,key){
    if(typeof key==="string" && /^\d+$/.test(key))visits++;
    return Reflect.get(rows,key);
  }});
  assert.equal(p.whiteInputEntry,expectedEntry);
  assert.equal(visits,2,"read the current chapter and the original prompt");
  p.chapters=chapters;
  const target=boundaries.at(-2);
  while(game.history.length>target)assert.equal(game.undo(),true);
  assert.equal(p.visit,2,"A direct rewind is visible before preparing the chapter again");
  await p.prepare();
  assert.deepEqual(p.stateBoundaries,boundaries.slice(0,-1));
  assert.equal(p.visit,2);assert.equal(p.whiteIteration,3);
  while(p.visit<3)assert.equal((await p.next()).ok,true);
  assert.equal(p.whiteIteration,1);
});

test("a forward preview from an earlier WHITE choice retains its original confirmation", async t=>{
  const game=await fullGame(t,"small-white-io");
  const live=await MachinePlayback.attach(game,{validateMoves:false,requireWhiteInput:true});
  assert.ok(live.confirmWhiteInput(5).ok);
  while(live.whiteIteration<5||live.active.steps===0){
    assert.ok(game.history.length<800);
    assert.ok((await live.next()).ok);
  }
  const rewind=live.chapters.findLast(c=>c.playback.selectedBranch==="repeat").playback.baseLength;
  const before=game.snapshot(),entry=live.whiteInputEntry,shadow=new SparseGame(game.store);
  shadow.restore(game.history[rewind].before);shadow.history=game.history.slice(0,rewind);
  const route=forkPlayback(live,shadow,{forwardOnly:true});
  assert.equal(route.chapters.length,2);
  assert.notEqual(route.whiteInputEntry,entry);
  assert.equal(route.whiteInputEntry.baseLength,entry.baseLength);
  assert.equal(route.whiteInputCount,5);
  assert.equal(route.active.baseLength,rewind);
  assert.equal(route.whiteIteration,4);
  while(!route.automaticWhiteChoice()){
    assert.ok(shadow.history.length<game.history.length);
    assert.ok((await route.next()).ok);
  }
  assert.equal(route.automaticWhiteChoice(),"white-repeat");
  assert.ok((await route.next("white-continue")).ok);
  assert.equal(live.whiteIteration,5);
  assert.equal(live.whiteInputEntry,entry);
  assert.deepEqual(game.snapshot(),before);
});

test("interactive WHITE asks at the initial state and once per fresh visit, never between chosen repeats",async t=>{
  for(const validateMoves of [true,false]) {
    const game=await fullGame(t,"small-white-io"),p=await MachinePlayback.attach(game,{validateMoves,requireWhiteInput:true});
    assert.equal(p.needsWhiteInput,true,"The initial START gate must request input");
    const before=game.snapshot();
    assert.equal((await p.next()).ok,false);
    for(const value of ["",0,-1,"1.5","9007199254740992"])assert.equal(p.confirmWhiteInput(value).ok,false);
    assert.deepEqual(game.snapshot(),before);
    const key=p.whiteInputKey;
    assert.equal(p.confirmWhiteInput("3").ok,true);
    assert.equal(p.whiteInputCount,3);
    p.whiteIterations=1; // An unrelated/default field value cannot replace a confirmed choice.
    const branches=[];
    for(let i=0;p.visit<3 && i<400;i++) {
      assert.equal(p.needsWhiteInput,false,"No additional confirmation during either repeat");
      const result=await p.next();assert.equal(result.ok,true,p.explanation);
      if(result.move.edge.branch)branches.push(result.move.edge.branch);
      if(!branches.includes("continue"))assert.equal(p.whiteInputKey,key);
    }
    assert.equal(p.visit,3);
    assert.deepEqual(branches,["repeat","repeat","continue"]);
    assert.equal(machineSnapshot(game.store.manifest,game.history).registers[0],3);
    assert.equal(p.needsWhiteInput,true,"Ordinary re-entry is a fresh input, unlike a repeat");
    assert.notEqual(p.whiteInputKey,key);
    const waiting=game.snapshot();assert.equal((await p.next()).ok,false);assert.deepEqual(game.snapshot(),waiting);
    // Rewind a later input all the way into its arrival, then replay the entry.
    assert.equal(p.confirmWhiteInput("1").advance,true);
    assert.equal((await p.next()).ok,true);
    assert.equal(p.previous(),true);
    assert.equal(p.needsWhiteInput,true);
    assert.equal(p.whiteInputMovePending,true);
    const entryMove=game.history.at(-1);
    assert.equal(p.previous(),true);
    assert.equal(p.whiteInputEntry,undefined);
    assert.equal((await game.move(entryMove.from,entryMove.to)).ok,true);
    await p.prepare();
    assert.equal(p.needsWhiteInput,true);
    assert.equal(p.whiteInputMovePending,true,"Replayed entry has a new history identity");
    while(p.steps)assert.equal(p.previous(),true);
    assert.equal(p.whiteInputKey,key);assert.equal(p.needsWhiteInput,true,"Undoing the prompted move requests the choice again");
    assert.equal(p.whiteInputCount,null);
    assert.equal(p.whiteInputMovePending,true);
    assert.equal(p.confirmWhiteInput("2").ok,true);
    assert.equal(p.whiteInputCount,2);
    assert.deepEqual(game.snapshot(),before);
  }
});

for (const clock of [true, false]) test("unconfirmed WHITE input follows manual repeats and Undo, clock " + clock, async () => {
  const game = await builtGame("white_state", clock);
  const playback = await MachinePlayback.attach(game, {requireWhiteInput:true});
  playback.whiteIterations = 1;
  async function manual(choice) {
    assert.ok((await game.move(choice.from, choice.to)).ok);
    await playback.prepare();
  }
  for (let iteration = 1; iteration <= 2; iteration++) {
    while (!playback.choices.some(move => move.edge.id === "white-repeat")) {
      assert.equal(playback.needsWhiteInput, true);
      await manual(playback.choices[0]);
    }
    const root = game.snapshot();
    assert.equal(playback.automaticWhiteChoice(), null);
    assert.equal((await playback.next()).ok, false);
    await manual(playback.choices.find(move => move.edge.id === "white-repeat"));
    for (const route of [playback, await MachinePlayback.attach(game, {requireWhiteInput:true})]) {
      assert.equal(route.needsWhiteInput, true);
      assert.equal(route.confirmWhiteInput(iteration).ok, false);
      assert.equal(route.whiteInputCount, null);
    }
    assert.ok(playback.previous());
    assert.deepEqual(game.snapshot(), root);
    if (iteration === 1) {
      await manual(playback.choices.find(move => move.edge.id === "white-repeat"));
    } else {
      assert.equal(playback.confirmWhiteInput(1).ok, false);
      assert.deepEqual(playback.confirmWhiteInput(iteration), {ok:true, advance:false});
      assert.equal(playback.automaticWhiteChoice(), "white-continue");
      assert.ok((await playback.next()).ok);
      assert.equal(playback.active.selectedBranch, "continue");
      assert.equal(machineSnapshot(game.store.manifest, game.history).registers[0], iteration);
    }
  }
});

test("WHITE without a clock gate reprompts when its first instruction move is undone",async()=>{
  const game=await builtGame("white_state",false),p=await MachinePlayback.attach(game,{requireWhiteInput:true});
  assert.equal(p.needsWhiteInput,true);
  assert.equal(p.whiteInputMovePending,true);
  assert.equal(p.confirmWhiteInput("2").advance,true);
  assert.equal((await p.next()).ok,true);
  assert.equal(p.previous(),true);
  assert.equal(p.needsWhiteInput,true);
  assert.equal(p.confirmWhiteInput("3").advance,true);
  assert.equal((await p.next()).ok,true);
  assert.equal(p.whiteInputCount,3);
});

test("Next state completes one WHITE iteration, including when started mid-iteration",async t=>{
  for(const validateMoves of [true,false]) {
    const game=await fullGame(t,"small-white-io"),p=await MachinePlayback.attach(game,{validateMoves,requireWhiteInput:true});
    const c=new PlaybackControls({step:()=>p.next(),previous:()=>p.previous(),
      canAdvance:()=>!p.paused&&!p.complete&&!p.needsInput&&!p.needsWhiteInput,visit:()=>p.visit});
    await c.nextState();assert.equal(p.steps,0,"Unconfirmed initial input remains a stop");
    assert.equal(p.confirmWhiteInput(3).ok,true);
    const endpoints=[];
    for(let iteration=1;iteration<=3;iteration++) {
      assert.equal((await c.nextState()).ok,true);
      assert.equal(p.visit,iteration);
      assert.equal(machineSnapshot(game.store.manifest,game.history).registers[0],iteration);
      assert.equal(p.needsWhiteInput,iteration===3,"Only a fresh WHITE visit requests input again");
      endpoints.push(game.snapshot());
    }
    const middle=p.stateBoundaries[1];
    while(game.history.length>middle)assert.equal(p.previous(),true);
    assert.equal(p.visit,1);assert.equal(p.whiteIteration,2);
    assert.equal((await p.next()).ok,true);
    assert.equal(p.visit,1,"Start the next state step partway through iteration 2");
    assert.equal((await c.nextState()).ok,true);
    assert.equal(p.visit,2);
    assert.equal(p.needsWhiteInput,false);
    assert.deepEqual(game.snapshot(),endpoints[1],"One click finishes only the current iteration");
  }
});

test("Next state still stops at the next entrance for non-WHITE instructions",async t=>{
  const game=await fullGame(t,"small-inc"),p=await MachinePlayback.attach(game,{validateMoves:false});
  const c=new PlaybackControls({step:()=>p.next(),previous:()=>p.previous(),canAdvance:()=>!p.paused&&!p.complete,visit:()=>p.visit});
  assert.equal((await c.nextState()).ok,true);
  assert.equal(p.visit,1);
  assert.equal(machineSnapshot(game.store.manifest,game.history).registers[0],1);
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
