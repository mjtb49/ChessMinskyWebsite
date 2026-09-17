import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {createGateDemo,createInstructionDemo} from "../dist/component-demo.js";
import {componentLineBindings} from "../dist/component-lines.js";
import {PositionStore} from "../dist/position-store.js";
import {SparseGame} from "../dist/game.js";
import {MachinePlayback} from "../dist/machine-line.js";
import {instructionLines} from "../dist/instruction-lines.js";
import {instructionText,machineSnapshot} from "../dist/abstract-machine.js";
import {playbackStatus} from "../dist/playback-status.js";
const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
async function source(t,id) {
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  const root=new URL(`../dist/data/positions/${id}/`,import.meta.url);
  return new PositionStore(JSON.parse(await readFile(new URL("manifest.json",root))),templates,root.href.replace(/\/$/,""));
}

test("status describes the next actor at each half-move and the active successor at a chapter boundary",async t=>{
  const {playback,game}=await createGateDemo(templates);
  while(!playback.complete) {
    assert.ok(playbackStatus(playback).text.startsWith(`Next — ${game.turn==="W"?"White":"Black"}:`));
    assert.equal((await playback.next()).ok,true);
  }
  assert.equal(playbackStatus(playback).kind,"complete");
  assert.doesNotMatch(playbackStatus(playback).text,/not recorded yet/);
  const full=await MachinePlayback.attach(new SparseGame(await source(t,"small-inc")));
  assert.match(playbackStatus(full).title,/initial position/);
  assert.equal((await full.next()).ok,true);
  assert.doesNotMatch(playbackStatus(full).title,/initial position/);
  assert.equal(full.previous(),true);
  assert.match(playbackStatus(full).title,/initial position/);
  const first=full.active;
  while(full.active===first) {
    assert.equal((await full.next()).ok,true);
    assert.doesNotMatch(playbackStatus(full).title,/initial position/);
  }
  assert.equal(full.active.steps,0);
  assert.ok(playbackStatus(full).title.includes(full.active.instance.line.title));
  assert.ok(playbackStatus(full).text.includes(full.choices[0].edge.text));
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

test("both 50-move gate squares and all horizontal WHITE entry alternatives remain on the line",async()=>{
  const cases=[...componentLineBindings.filter(b=>["fifty-gate","fifty-start"].includes(b.id)).map(b=>[b,"4′"]),
    ...componentLineBindings.filter(b=>b.id.startsWith("transition-arrive-white-repeat-")).flatMap(b=>[[b,"i23"],[b,"k23"]])];
  for(const [binding,square] of cases) {
    const {game,playback}=await createGateDemo(templates,binding);
    while(!playback.choices[0].edge.alternatives?.includes(square))assert.equal((await playback.next()).ok,true);
    assert.equal((await game.move(playback.choices[0].from,playback.instance.square(square))).ok,true,`${binding.id}: ${square}`);
    playback.sync();assert.equal(playback.paused,null);
    while(!playback.complete)assert.equal((await playback.next()).ok,true);
    for(const [name,actor] of Object.entries(playback.instance.line.actors))if(!actor.external)
      assert.deepEqual(playback.actors[name],playback.instance.square(playback.instance.line.restoredActors?.[name] ?? actor.start));
  }
});

test("JZDEC accepts either defense order and still performs the correct zero/decrement result",async t=>{
  const store=await source(t,"small-dec");
  for(const value of [0,2]) {
    const {game,playback}=await createInstructionDemo(store,0,[value,0,0]);
    while(playback.choices.length!==2)assert.equal((await playback.next()).ok,true);
    const alternative=playback.choices.find(move=>move.edge.id.endsWith("bishop-first"));
    assert.equal((await game.move(alternative.from,alternative.to)).ok,true);playback.sync();
    assert.equal(playback.paused,null);
    while(!playback.complete)assert.equal((await playback.next()).ok,true);
    assert.equal(machineSnapshot(game.store.manifest,game.history).registers[0],Math.max(0,value-1));
  }
  const game=new SparseGame(store),machine=await MachinePlayback.attach(game);
  while(!machine.choices.some(move=>move.edge.id.endsWith("bishop-first")))assert.equal((await machine.next()).ok,true);
  assert.equal((await machine.next(machine.choices.find(move=>move.edge.id.endsWith("bishop-first")).edge.id)).ok,true);
  for(let i=0;i<3;i++)assert.equal((await machine.next()).ok,true);
  const reattached=await MachinePlayback.attach(game);
  assert.equal(reattached.paused,null);
  assert.equal(reattached.steps,game.history.length);
});

test("WHITE branch completion and program text distinguish adding, assigning, and a future increment",async()=>{
  for(const branch of ["repeat","continue"]) {
    const binding=componentLineBindings.find(b=>b.id==="transition-depart-white-right");
    const {playback}=await createGateDemo(templates,binding);
    while(!playback.complete) {
      const move=playback.choices.find(move=>move.edge.branch===branch) ?? playback.choices[0];
      assert.equal((await playback.next(move.edge.id)).ok,true);
    }
    const text=playbackStatus(playback).text;
    assert.doesNotMatch(text,/non-WHITE|no repeat-state choice/);
    assert.match(text,branch==="repeat"?/same state.*has not happened yet/:/next state/);
  }
  const manifest={states:[[0,1]],stateNames:{0:"Again"}};
  assert.equal(instructionText(manifest,["readwhite",0,[0]]),"R1 ← R1 + White input (> 0) · goto Again");
  assert.equal(instructionText(manifest,["readblack",[0]]),"R1 ← Black input (≥ 0) · goto Again");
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
  assert.equal(playback.previous(),true);assert.match(playbackStatus(playback).text,/White deviated/);
  assert.equal(playback.previous(),true);assert.equal(playbackStatus(playback).kind,"ready");
});

test("HALT outcome takes precedence and Undo restores the next capture",async t=>{
  const store=await source(t,"nice-small");
  const state=instructionLines(store.manifest,templates).find(line=>line.line.id==="halt-traversal").state[0];
  const {playback}=await createInstructionDemo(store,state);
  assert.match(playbackStatus(playback).text,/manuscript.*viewer.*king-capture/);
  while(!playback.complete)assert.equal((await playback.next()).ok,true);
  assert.equal(playbackStatus(playback,{notice:"Old notice"}).text,"White wins: the opposing king was captured.");
  assert.equal(playback.previous(),true);
  assert.match(playbackStatus(playback).text,/Next — White: Capture the black king/);
});
