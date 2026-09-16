import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {PositionStore} from "../dist/position-store.js";
import {createInstructionDemo} from "../dist/component-demo.js";
import {machineSnapshot} from "../dist/abstract-machine.js";
import {instructionLines} from "../dist/instruction-lines.js";
import {blackInputDestination} from "../dist/instruction-lines.js";
import {registerGuidesFor} from "../dist/abstract-machine.js";
import {registerDestination} from "../dist/inc-line.js";
const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
async function source(t,id){
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  const root=new URL(`../dist/data/positions/${id}/`,import.meta.url);
  return new PositionStore(JSON.parse(await readFile(new URL("manifest.json",root))),templates,root.href.replace(/\/$/,""));
}
test("recorded JZDEC follows both real branches and restores all bishops",async t=>{
  const store=await source(t,"small-dec");
  for(const value of [0,1,117623871]){
    const demo=await createInstructionDemo(store,0,[value,2,3]);
    assert.equal(demo.playback.instance.line.branch,value===0?"zero":"nonzero");
    while(!demo.playback.complete){
      const choice=demo.playback.choices[0], result=await demo.playback.next();
      assert.equal(result.ok,true,`${value}, ${demo.playback.steps}: ${result.message}; ${JSON.stringify(choice)}`);
    }
    assert.equal(demo.playback.steps,76);
    assert.deepEqual(machineSnapshot(demo.store.manifest,demo.game.history).registers,[Math.max(0,value-1),2,3]);
    for(const actor of Object.values(demo.playback.instance.line.actors)) if(!actor.external)
      assert.equal(await demo.game.pieceAt(...demo.playback.instance.square(actor.start)),actor.piece);
  }
});
test("JZDEC supports every register, delay-free variants, and preserves R1 residues",async t=>{
  for(const id of ["universal","collatz-false"]){
    const store=await source(t,id),candidates=instructionLines(store.manifest,templates);
    for(const index of [0,1,2]){
      const c=candidates.find(c=>c.line.branch && c.line.registerIndex===index);
      if(!c){assert.equal(id,"collatz-false");continue;}
      for(const value of [0,1,117623871]){
        const values=[2,3,4];values[index]=value;
        const d=await createInstructionDemo(store,c.state[0],values);
        const before=d.game.snapshot();
        while(!d.playback.complete){const result=await d.playback.next();assert.equal(result.ok,true,`${id} R${index+1}, ${value}, ${d.playback.steps}: ${result.message}`);}
        const expected=[...values];expected[index]=Math.max(0,value-1);
        assert.deepEqual(machineSnapshot(d.store.manifest,d.game.history).registers,expected);
        assert.equal(d.playback.steps,store.manifest.fiftyMoveRule?76:value===0?60:68);
        assert.equal(d.game.outcome,null);
        while(d.playback.steps)assert.equal(d.playback.previous(),true);
        assert.deepEqual(d.game.snapshot(),before);
      }
    }
    assert.ok(store.chunkCache.size<store.maxCachedChunks);
  }
  const store=await source(t,"small-dec"),guide=registerGuidesFor(store.manifest)[0];
  for(const c of instructionLines(store.manifest,templates))for(let residue=0;residue<guide.spacing;residue++){
    const value=c.line.branch==="zero"?0:117623871;
    const from=guide.base.map((n,i)=>n+(value*guide.spacing+residue)*guide.ray[i+2]);
    let to=from;
    for(const ray of value===0?["JB","R"]:["JA","C","B","R"])to=registerDestination(c,to,ray,["JB","B","R"].includes(ray));
    assert.deepEqual(to,from.map((n,i)=>n-(value===0?0:guide.spacing*guide.ray[i+2])));
  }
});

test("BLACK input validates choices without modifying history and Undo permits a different value",async t=>{
  const store=await source(t,"small-black-io"),d=await createInstructionDemo(store,0,[7,2,3]);
  while(!d.playback.needsInput)assert.equal((await d.playback.next()).ok,true);
  const before=d.game.snapshot();
  assert.equal((await d.playback.next()).ok,false);
  for(const value of ["","-1","1.5","9007199254740992",String(Number.MAX_SAFE_INTEGER)]){
    await assert.rejects(d.playback.next(null,value));assert.deepEqual(d.game.snapshot(),before);
  }
  assert.equal((await d.playback.next(null,"117623871")).ok,true);
  assert.equal(d.playback.previous(),true);assert.deepEqual(d.game.snapshot(),before);
  assert.equal((await d.playback.next(null,"0")).ok,true);
  while(!d.playback.complete)assert.equal((await d.playback.next()).ok,true);
  assert.deepEqual(machineSnapshot(d.store.manifest,d.game.history).registers,[0,2,3]);
});

test("BLACK can select every S square labelled n, including interval endpoints",async t=>{
  const store=await source(t,"small-black-io"),d=await createInstructionDemo(store,0,[7,2,3]);
  const guide=registerGuidesFor(store.manifest)[0],ray=store.manifest.registerRays.S[0],base=store.manifest.markers.inputSquares[0];
  for(const value of [0,117623871])for(let offset=0;offset<guide.spacing;offset++){
    const to=blackInputDestination(d.playback.instance,{value,squareOffset:offset});
    assert.deepEqual(to,base.map((n,i)=>n+(value*guide.spacing+offset)*ray[i+2]));
  }
  while(!d.playback.needsInput)assert.equal((await d.playback.next()).ok,true);
  assert.equal((await d.playback.next(null,{value:117623871,squareOffset:39})).ok,true);
  while(!d.playback.complete)assert.equal((await d.playback.next()).ok,true);
  assert.equal(machineSnapshot(d.store.manifest,d.game.history).registers[0],117623871);
  for(const offset of [-1,40,1.5])assert.throws(()=>blackInputDestination(d.playback.instance,{value:0,squareOffset:offset}));
});

test("instruction discovery is cached and requires no chunk or occupancy queries",async t=>{
  const store=await source(t,"game-simulator");
  t.mock.method(globalThis,"fetch",()=>{throw Error("Discovery must not fetch chunks");});
  const lines=instructionLines(store.manifest,templates);
  assert.equal(instructionLines(store.manifest,templates),lines);
  assert.ok(lines.some(c=>c.line.branch));assert.ok(lines.some(c=>c.state[6][0]==="readwhite"));assert.ok(lines.some(c=>c.state[6][0]==="readblack"));
  assert.equal(store.chunkCache.size,0);
});

test("JZDEC and BLACK bishop replies answer a new critical-pawn threat, not just a legal bishop move",async t=>{
  for(const [id,value] of [["small-dec",0],["small-dec",1],["small-black-io",7]]){
    const store=await source(t,id),d=await createInstructionDemo(store,0,[value,2,3]);
    while(!d.playback.complete){
      const move=d.playback.choices[0];
      if(move.piece==="bishopsB"){
        let defended=false;
        const q=d.playback.actors.stateQueen;
        for(const dx of [-1,1])for(const dy of [-1,1])for(let t=1;t<=14;t++){
          const pawn=[q[0]+dx*t,q[1]+dy*t];
          if(await d.game.pieceAt(...pawn)!=="pawnsB")continue;
          if(await d.game.validatePattern("queensW",q,pawn,"pawnsB")
            && !await d.game.validatePattern("bishopsB",move.from,pawn,"pawnsB")
            && await d.game.validatePattern("bishopsB",move.to,pawn,"pawnsB"))defended=true;
        }
        assert.equal(defended,true,`${id}, ${value}: ${move.edge.to}`);
      }
      assert.equal((await d.playback.next(null,d.playback.needsInput?3:null)).ok,true);
    }
  }
});
test("BLACK input performs its real queen route and lazily chooses a large value",async t=>{
  const store=await source(t,"small-black-io");
  const demo=await createInstructionDemo(store,0,[7,2,3]);
  while(!demo.playback.complete){
    const choice=demo.playback.choices[0], result=await demo.playback.next(null,demo.playback.needsInput?117623871:null);
    assert.equal(result.ok,true,`${demo.playback.steps}: ${result.message}; ${JSON.stringify(choice)}`);
  }
  assert.equal(demo.playback.steps,76);
  assert.deepEqual(machineSnapshot(demo.store.manifest,demo.game.history).registers,[117623871,2,3]);
});
