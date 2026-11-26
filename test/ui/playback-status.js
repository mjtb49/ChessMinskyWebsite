import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {createGateDemo,createInstructionDemo} from "../../src/playback/component-demo.js";
import {componentLineBindings} from "../../src/playback/component-lines.js";
import {PositionStore} from "../../src/chess/position-store.js";
import {SparseGame} from "../../src/chess/game.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {instructionLines} from "../../src/playback/instruction-lines.js";
import {instructionText,machineSnapshot} from "../../src/playback/abstract-machine.js";
import {playbackStatus} from "../../src/playback/playback-status.js";
const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
async function source(t,id) {
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  const root=new URL(`../../src/data/positions/${id}/`,import.meta.url);
  return new PositionStore(JSON.parse(await readFile(new URL("manifest.json",root))),templates,root.href.replace(/\/$/,""));
}

test("status describes the next actor while its header names the component containing the queen",async t=>{
  const {playback,game}=await createGateDemo(templates);
  while(!playback.complete) {
    assert.ok(playbackStatus(playback).text.startsWith(`Next — ${game.turn==="W"?"White":"Black"}:`));
    assert.equal((await playback.next()).ok,true);
  }
  assert.equal(playbackStatus(playback).kind,"complete");
  assert.equal(playbackStatus(playback).title,`Component line · Downward one-way gate · ${playback.steps} half-moves`);
  assert.doesNotMatch(playbackStatus(playback).text,/not recorded yet/);
  const full=await MachinePlayback.attach(new SparseGame(await source(t,"small-inc")));
  assert.equal(playbackStatus(full).title,"Machine main line · 50-move-rule component · 0 half-moves");
  assert.equal((await full.next()).ok,true);
  assert.doesNotMatch(playbackStatus(full).title,/initial position/);
  assert.equal(full.previous(),true);
  assert.doesNotMatch(playbackStatus(full).title,/initial position/);
  const first=full.active;
  while(full.active===first) {
    assert.equal((await full.next()).ok,true);
    assert.doesNotMatch(playbackStatus(full).title,/initial position/);
  }
  assert.equal(full.active.steps,0);
  assert.equal(playbackStatus(full).title,`Machine main line · 50-move-rule component · ${full.steps} half-moves`);
  assert.ok(playbackStatus(full).text.includes(full.choices[0].edge.text));
  assert.equal((await full.next()).ok,true);
  assert.equal(playbackStatus(full).title,`Machine main line · Tempo-losing downward one-way gate set · ${full.steps} half-moves`);
  const prompt={title:"Waiting for White input",message:"Choose an iteration count."};
  const status=playbackStatus(full,{prompt,notice:"A temporary notice"});
  assert.equal(status.title,playbackStatus(full).title);
  assert.match(status.text,/Choose an iteration count.*A temporary notice/);
});

test("deviations name the first player, hide obsolete choices, and recover through Undo",async()=>{
  for(const color of ["White","Black"]) {
    const {playback,game}=await createGateDemo(templates);
    if(color==="Black")assert.equal((await playback.next()).ok,true);
    const from=color==="White"?playback.actors.stateQueen:playback.actors.bishop;
    const to=color==="White"?[from[0],from[1]-1]:[from[0]+1,from[1]-1];
    assert.equal((await game.move(from,to)).ok,true);
    playback.sync();
    const status=playbackStatus(playback,{notice:"Old confirmation"});
    assert.equal(status.text,`${color} deviated from the main line at half-move ${game.history.length}, moving outside the recorded continuation. Undo to before the deviation to resume the main line, or continue manually.`);
    assert.doesNotMatch(status.text,/Old confirmation|Next —/);
    assert.deepEqual(playback.choices,[]);
    const nextFrom=color==="White"?playback.actors.bishop:playback.actors.stateQueen;
    const nextTo=color==="White"?[nextFrom[0]+1,nextFrom[1]-1]:[nextFrom[0],nextFrom[1]+1];
    assert.equal((await game.move(nextFrom,nextTo)).ok,true);
    playback.sync();
    assert.equal(playbackStatus(playback).text,status.text);
    assert.equal(playback.previous(),true);assert.equal(playback.previous(),true);
    assert.equal(playback.paused,null);assert.equal(playbackStatus(playback).kind,"ready");
  }
});

test("the former alternate 50-move gate square leaves the line and Undo restores playback",async()=>{
  for(const binding of componentLineBindings.filter(b=>["fifty-gate","fifty-start"].includes(b.id))) {
    assert.equal(Object.hasOwn(binding.line.squares,"4′"),false);
    const {game,playback}=await createGateDemo(templates,binding);
    while(playback.choices[0].edge.to!=="4")assert.equal((await playback.next()).ok,true);
    const destination=[12,14].map((value,axis)=>value+playback.instance.origin[axis]);
    assert.equal((await game.move(playback.choices[0].from,destination)).ok,true,binding.id);
    playback.sync();assert.match(playback.paused,/White deviated/);
    assert.deepEqual(playback.choices,[]);
    assert.equal((await playback.next()).ok,false);
    assert.equal(playback.previous(),true);
    assert.equal(playback.paused,null);
    while(!playback.complete)assert.equal((await playback.next()).ok,true);
    for(const [name,actor] of Object.entries(playback.instance.line.actors))if(!actor.external)
      assert.deepEqual(playback.actors[name],playback.instance.square(playback.instance.line.restoredActors?.[name] ?? actor.start));
  }
});

test("WHITE return moves to unauthored entry squares stop recorded playback",async()=>{
  for(const binding of componentLineBindings.filter(b=>b.id.startsWith("transition-arrive-white-repeat-"))) {
    for(const local of [[8,14],[10,14]]) {
      const {game,playback}=await createGateDemo(templates,binding);
      const destination=local.map((value,axis)=>value+playback.instance.origin[axis]);
      assert.equal((await game.move(playback.choices[0].from,destination)).ok,true);
      playback.sync();
      assert.ok(playback.paused,"These moves must not be accepted as recorded WHITE returns");
      assert.equal((await playback.next()).ok,false);
      assert.equal(playback.previous(),true);
      while(!playback.complete)assert.equal((await playback.next()).ok,true);
    }
  }
});

test("JZDEC requires the register queen before the lower gate bishop in checked and trusted playback",async t=>{
  const store=await source(t,"small-dec");
  for(const validateMoves of [true,false])for(const value of [0,2]) {
    const {game,playback}=await createInstructionDemo(store,0,[value,0,0]);
    playback.validateMoves=validateMoves;
    while(playback.lastEdge?.to!=="branch-tempo")assert.equal((await playback.next()).ok,true);
    assert.match(playback.lastEdge.text,/must guard the critical branch pawn with the register queen/);
    assert.equal(playback.choices.length,1);
    assert.equal(playback.choices[0].edge.actor,"registerQueen");
    assert.equal(playback.choices[0].edge.to.ray,value===0?"JB":"JA");
    const before=game.snapshot(),history=[...game.history];
    assert.equal((await playback.next(`${playback.instance.line.id}-bishop-first`)).ok,false);
    assert.deepEqual(game.snapshot(),before);assert.deepEqual(game.history,history);
    const from=playback.instance.square("jz-lower-beta"),to=playback.instance.square("jz-lower-alpha");
    assert.equal((await game.move(from,to)).ok,true);playback.sync();
    assert.match(playbackStatus(playback).text,/Black deviated from the main line/);
    assert.deepEqual(playback.choices,[]);
    assert.equal((await playback.next()).ok,false);
    assert.equal(playback.previous(),true);
    assert.equal(playback.paused,null);assert.deepEqual(game.snapshot(),before);
    for(const [actor,destination] of [["registerQueen",null],["stateQueen","jz-lower-1"],["jz-lower","jz-lower-alpha"]]){
      assert.equal(playback.choices.length,1);
      assert.equal(playback.choices[0].edge.actor,actor);
      if(destination)assert.equal(playback.choices[0].edge.to,destination);
      assert.equal((await playback.next()).ok,true);
    }
    assert.match(playback.lastEdge.text,/must now guard the lower gate pawn with the bishop/);
    while(!playback.complete)assert.equal((await playback.next()).ok,true);
    assert.equal(machineSnapshot(game.store.manifest,game.history).registers[0],Math.max(0,value-1));
  }
});

test("machine history cannot reattach after a bishop-first JZ deviation until Undo",async t=>{
  const store=await source(t,"small-dec");
  for(const validateMoves of [true,false])for(const value of [0,2]){
    const demo=await createInstructionDemo(store,0,[value,0,0]);
    demo.store.manifest={...demo.store.manifest,tutorial:false};
    const game=demo.game,machine=await MachinePlayback.attach(game,{validateMoves});
    while(machine.active.lastEdge?.to!=="branch-tempo")assert.equal((await machine.next()).ok,true);
    const instance=machine.active.instance,before=game.snapshot();
    assert.equal((await game.move(instance.square("jz-lower-beta"),instance.square("jz-lower-alpha"))).ok,true);
    machine.sync();
    assert.match(machine.paused,/Black deviated/);
    await assert.rejects(MachinePlayback.attach(game,{validateMoves}),/History deviates/);
    assert.equal(machine.previous(),true);assert.deepEqual(game.snapshot(),before);
    for(let i=0;i<3;i++)assert.equal((await machine.next()).ok,true);
    const reattached=await MachinePlayback.attach(game,{validateMoves});
    assert.equal(reattached.paused,null);
    assert.equal(reattached.steps,game.history.length);
    assert.equal(reattached.choices[0].edge.to,"jz-lower-2");
  }
});

test("WHITE branch completion and program text distinguish adding, assigning, and a future increment",async()=>{
  for(const branch of ["repeat","continue"]) {
    const binding=componentLineBindings.find(b=>b.id==="transition-depart-white-right");
    const {playback}=await createGateDemo(templates,binding);
    while(!playback.complete) {
      const move=playback.choices.find(move=>move.edge.branch===branch) ?? playback.choices[0];
      assert.equal((await playback.next(move.edge.id)).ok,true);
    }
    const {title,text}=playbackStatus(playback);
    assert.equal(title,`Component line · Transition Entrance · ${playback.steps} half-moves`);
    assert.doesNotMatch(text,/non-WHITE|no repeat-state choice/);
    assert.match(text,branch==="repeat"?/same state.*has not happened yet/:/next state/);
  }
  const manifest={states:[[0,1]],stateNames:{0:"Again"}};
  assert.equal(instructionText(manifest,["readwhite",0,[0]]),"WHITE(Again)");
  assert.equal(instructionText(manifest,["readblack",[0]]),"BLACK(Again)");
});

test("the concise clock-reset deviation gives way to the actual draw and recovers through Undo",async()=>{
  const {game,playback}=await createGateDemo(templates,componentLineBindings.find(b=>b.id==="fifty-gate"));
  game.halfmoves=96;
  for(let i=0;i<2;i++)assert.equal((await playback.next()).ok,true);
  assert.equal(game.halfmoves,98);
  assert.equal((await game.move(playback.actors.stateQueen,playback.instance.square("2"))).ok,true);
  playback.sync();assert.equal(playbackStatus(playback).text,"White deviated from the main line at half-move 3, moving outside the recorded continuation. Undo to before the deviation to resume the main line, or continue manually.");
  assert.equal((await game.move(playback.actors.rightBishop,playback.instance.square("gamma"))).ok,true);
  playback.sync();assert.match(playbackStatus(playback,{notice:"Old notice"}).text,/^Draw:/);
  assert.equal(playbackStatus(playback).title,"Game over");
  assert.equal(playback.previous(),true);assert.match(playbackStatus(playback).text,/White deviated/);
  assert.equal(playback.previous(),true);assert.equal(playbackStatus(playback).kind,"ready");
});

test("HALT outcome takes precedence and Undo restores the next capture",async t=>{
  const store=await source(t,"four-state-machine");
  const state=instructionLines(store.manifest,templates).find(line=>line.line.id==="halt-traversal").state[0];
  const {playback}=await createInstructionDemo(store,state);
  assert.match(playbackStatus(playback).text,/manuscript.*viewer.*king-capture/);
  while(!playback.complete)assert.equal((await playback.next()).ok,true);
  assert.equal(playbackStatus(playback).title,"Game over");
  assert.equal(playbackStatus(playback,{notice:"Old notice"}).text,"White wins: the opposing king was captured.");
  assert.equal(playback.previous(),true);
  assert.match(playbackStatus(playback).text,/Next — White: Capture the black king/);
});

test("either king capture ends narration even without a main line, and Undo restores it",async()=>{
  for(const winner of ["W","B"]) {
    const victim=winner==="W"?"B":"W";
    const pieces=new Map([["0,0",`rooks${winner}`],["0,1",`kings${victim}`]]);
    const game=new SparseGame({manifest:{},staticPieceAt:async(x,y)=>pieces.get(`${x},${y}`)??null});
    game.turn=winner;
    assert.equal((await game.move([0,0],[0,1])).ok,true);
    for(const playback of [null,{game,paused:"Outside the main line"},{game,paused:null}]) {
      const status=playbackStatus(playback,{game,notice:"Old notice",prompt:{message:"Choose input"}});
      assert.equal(status.title,"Game over");
      assert.equal(status.text,`${winner==="W"?"White":"Black"} wins: the opposing king was captured.`);
      assert.equal(status.kind,"complete");
    }
    assert.equal(game.undo(),true);
    assert.equal(playbackStatus(null,{game}).kind,"detached");
  }
});
