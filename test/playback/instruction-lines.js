import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {PositionStore} from "../../src/chess/position-store.js";
import {createInstructionDemo} from "../../src/playback/component-demo.js";
import {machineSnapshot} from "../../src/playback/abstract-machine.js";
import {instructionIndex,instructionLines} from "../../src/playback/instruction-lines.js";
import {blackInputDestination,blackInputReservedOffsets,blackInputBlockedOffsets,isBlackInputSquare} from "../../src/playback/instruction-lines.js";
import {registerGuidesFor} from "../../src/playback/abstract-machine.js";
import {registerDestination} from "../../src/playback/inc-line.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {SparseGame} from "../../src/chess/game.js";
const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
async function source(t,id){
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  const root=new URL(`../../src/data/positions/${id}/`,import.meta.url);
  return new PositionStore(JSON.parse(await readFile(new URL("manifest.json",root))),templates,root.href.replace(/\/$/,""));
}

test("translated instructions share their graph and retain each state's own guard and gate coordinates",async t=>{
  for(const id of ["universal","game-simulator"]){
    const {manifest}=await source(t,id);
    const index=instructionIndex(manifest,templates),seen=new Set(),compared=new Set();
    for(const lines of index.values())for(const instance of lines){
      if(!seen.has(instance.line)){seen.add(instance.line);continue;}
      if(compared.has(instance.line))continue;
      const state=instance.state[0];
      // Build this state first in an independent index, at its own origin.
      const isolated=instructionIndex({...manifest,states:[instance.state]},templates).get(state)
        .find(candidate=>candidate.line.id===instance.line.id);
      assert.deepEqual(instance.line,isolated.line);
      assert.equal(instance.key,isolated.key);
      assert.deepEqual(instance.defenseTargets,isolated.defenseTargets);
      for(const name of Object.keys(instance.line.squares))assert.deepEqual(instance.square(name),isolated.square(name));
      compared.add(instance.line);
    }
    assert.ok(compared.size>=6,"Every repeatedly instantiated register and JZ branch uses translated coordinates");
    assert.ok(seen.size<manifest.states.length/10,"Instructions share graphs across the large preset");
  }
});

test("HALT matches the authored queen entry, pawn capture, checking move, and king capture with or without clock gates",async t=>{
  for(const id of ["collatz","collatz-false","game-simulator","universal","four-state-machine"]){
    const store=await source(t,id);
    const candidate=instructionLines(store.manifest,templates).find(instance=>instance.line.id==="halt-traversal");
    assert.ok(candidate,`${id} must expose its HALT instruction`);
    const d=await createInstructionDemo(store,candidate.state[0],[117623871,2,3]);
    const {game,playback}=d,before=game.snapshot(),moves=[];
    while(!playback.complete){
      const result=await playback.next();assert.equal(result.ok,true,`${id}: ${result.message}`);
      assert.equal(playback.paused,null);moves.push(result.move);
    }
    assert.equal(playback.steps,7);
    assert.deepEqual(moves.map(move=>move.to.map((n,i)=>n-playback.instance.origin[i])),
      [[22,16],[25,18],[24,16],[25,19],[25,15],[25,18],[25,18]]);
    assert.deepEqual(game.history.map(move=>move.captured),[null,null,"pawnsB",null,null,null,"kingsB"]);
    assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
    assert.deepEqual(machineSnapshot(d.store.manifest,game.history).registers,[117623871,2,3]);
    while(playback.steps)assert.equal(playback.previous(),true);
    assert.deepEqual(game.snapshot(),before);
    assert.equal(await game.pieceAt(...playback.instance.square("lowest-pawn")),"pawnsB");
    assert.equal(await game.pieceAt(...playback.instance.square("king-upper")),"kingsB");
    assert.ok(store.chunkCache.size<=store.maxCachedChunks);
  }
});

test("HALT accepts manual recorded captures but refuses an unrecorded king reply or a missing capture target",async t=>{
  const store=await source(t,"four-state-machine");
  const candidate=instructionLines(store.manifest,templates).find(instance=>instance.line.id==="halt-traversal");
  const {game,playback}=await createInstructionDemo(store,candidate.state[0]);
  for(let i=0;i<3;i++){
    const {from,to}=playback.choices[0];assert.equal((await game.move(from,to)).ok,true);playback.sync();
    assert.equal(playback.paused,null);
  }
  const king=playback.actors.blackKing;
  assert.equal((await game.move(king,[king[0],king[1]-1])).ok,true);
  playback.sync();assert.match(playback.paused,/outside the recorded/);
  assert.equal((await playback.next()).ok,false);
  game.undo();playback.sync();assert.equal(playback.paused,null);
  while(playback.steps)assert.equal(playback.previous(),true);
  for(let i=0;i<2;i++)assert.equal((await playback.next()).ok,true);
  game.removed.add(playback.instance.square("lowest-pawn").join(","));
  const before=game.snapshot(),length=game.history.length;
  assert.equal((await playback.next()).ok,false);
  assert.equal(game.history.length,length);assert.deepEqual(game.snapshot(),before);
});
test("recorded JZDEC follows both real branches and restores all bishops",async t=>{
  const store=await source(t,"small-dec");
  for(const value of [0,1,117623871]){
    const demo=await createInstructionDemo(store,0,[value,2,3]);
    assert.equal(demo.playback.instance.line.branch,value===0?"zero":"nonzero");
    while(!demo.playback.complete){
      const choice=demo.playback.choices[0], result=await demo.playback.next();
      assert.equal(result.ok,true,`${value}, ${demo.playback.steps}: ${result.message}; ${JSON.stringify(choice)}`);
      if(choice.edge.actor==="dual" && choice.edge.to==="dual-alpha")
        assert.match(result.message,value===0?/right bishop: R1 is zero.*JB but not JA/:/left bishop: R1 is positive.*JA but not JB/);
    }
    assert.equal(demo.playback.steps,store.manifest.fiftyMoveRule?76:value===0?60:68);
    assert.deepEqual(machineSnapshot(demo.store.manifest,demo.game.history).registers,[Math.max(0,value-1),2,3]);
    for(const actor of Object.values(demo.playback.instance.line.actors)) if(!actor.external)
      assert.equal(await demo.game.pieceAt(...demo.playback.instance.square(actor.start)),actor.piece);
  }
});

test("redesigned register defense targets are the actual threatened pawns protected by JA, JB, or X",async t=>{
  for(const [id,value,expected] of [
    ["small-dec",0,[76,51]],
    ["small-dec",7,[26,51]],
    ["small-black-io",7,[35,80]],
  ]) {
    const store=await source(t,id),{game,playback}=await createInstructionDemo(store,0,[value,2,3]);
    const instance=playback.instance,core=store.manifest.overview.components.find(([index])=>
      templates[index].source===(id==="small-dec"?"state_blocks/jz.txt":"state_blocks/black_input_gate.txt"));
    const target=instance.defenseTargets.registerPawn;
    assert.deepEqual(target.map((v,i)=>v-core[i+1]),expected);
    let verified=false;
    while(!playback.complete) {
      const choice=playback.choices[0];
      const guarding=choice.edge.actor==="registerQueen" &&
        (["JA","JB"].includes(choice.edge.to?.ray) || choice.edge.to==="X");
      if(guarding) {
        assert.equal(await game.pieceAt(...target),"pawnsB","The named target must still be a black pawn");
        assert.equal(await game.validatePattern("queensW",playback.actors.stateQueen,target,"pawnsB"),true,
          "White is attacking this exact pawn at the prescribed register defense tempo");
      }
      const result=await playback.next(null,playback.needsInput?"7":null);
      assert.equal(result.ok,true,result.message);
      if(guarding) {
        assert.equal(await game.validatePattern("queensB",playback.actors.registerQueen,target,"queensW"),true,
          "The prescribed register destination must permit recapturing on the critical pawn square");
        verified=true;break;
      }
    }
    assert.equal(verified,true);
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

test("BLACK can select unreserved S squares labelled n, including interval endpoints",async t=>{
  const store=await source(t,"small-black-io"),d=await createInstructionDemo(store,0,[7,2,3]);
  const guide=registerGuidesFor(store.manifest)[0],ray=store.manifest.registerRays.S[0],base=store.manifest.markers.inputSquares[0];
  const instance=d.playback.instance;
  assert.deepEqual(blackInputDestination(instance,0),blackInputDestination(instance,{value:"0"}));
  assert.deepEqual(blackInputDestination(instance,0),blackInputDestination(instance,{value:0,squareOffset:null}));
  for(const value of [null,true,false,{},[],1.2," ",Infinity,-1])assert.throws(()=>blackInputDestination(instance,{value}),/nonnegative exact integer/);
  for(const squareOffset of ["",true,false,{},[],1.2,"0.0"])assert.throws(()=>blackInputDestination(instance,{value:0,squareOffset}),/offset/);
  for(const value of [0,117623871])for(let offset=0;offset<guide.spacing;offset++){
    if(blackInputReservedOffsets(store.manifest).includes(offset)){
      assert.throws(()=>blackInputDestination(d.playback.instance,{value,squareOffset:offset}),/reserved/);continue;
    }
    const to=blackInputDestination(d.playback.instance,{value,squareOffset:offset});
    assert.deepEqual(to,base.map((n,i)=>n+(value*guide.spacing+offset)*ray[i+2]));
  }
  while(!d.playback.needsInput)assert.equal((await d.playback.next()).ok,true);
  assert.equal((await d.playback.next(null,{value:117623871,squareOffset:39})).ok,true);
  while(!d.playback.complete)assert.equal((await d.playback.next()).ok,true);
  assert.equal(machineSnapshot(d.store.manifest,d.game.history).registers[0],117623871);
  for(const offset of [-1,40,1.5])assert.throws(()=>blackInputDestination(d.playback.instance,{value:0,squareOffset:offset}));
});

test("S reservations come from the R2/R3 value-zero rows without loading pieces",async t=>{
  for(const id of ["small-black-io","four-state-machine","collatz","collatz-false","universal","game-simulator"]){
    const store=await source(t,id);
    assert.deepEqual(blackInputReservedOffsets(store.manifest),[1,2],id);
    const blocked = id==="small-black-io" ? [] : [38,39];
    assert.deepEqual(blackInputBlockedOffsets(store.manifest),blocked,id);
    assert.equal(store.chunkCache.size,0);
    const instance=instructionLines(store.manifest,templates).find(instance=>instance.line.id==="black-input-traversal");
    if(!instance){assert.equal(id,"universal");continue;}
    const ray=store.manifest.registerRays.S[0],base=store.manifest.markers.inputSquares[0];
    for(const value of [0,117623871])for(const offset of [0,1,2,3,37,38,39]){
      const point=base.map((n,i)=>n+(value*40+offset)*ray[i+2]);
      assert.equal(isBlackInputSquare(instance,point),![1,2,...blocked].includes(offset),`${id}, ${value}, ${offset}`);
    }
    // At the outer end of S, a still-exact rank and distance can hide a
    // file outside the playable range. Manual and recorded inputs agree.
    for(let x=Number.MAX_SAFE_INTEGER-1;x<=Number.MAX_SAFE_INTEGER;x++){
      const d=x-base[0],value=Math.floor(d/40),squareOffset=d%40,point=[x,base[1]-d];
      const valid=![1,2,...blocked].includes(squareOffset);
      assert.equal(isBlackInputSquare(instance,point),valid);
      if(valid)assert.deepEqual(blackInputDestination(instance,{value,squareOffset}),point);
    }
    const distance=Number.MAX_SAFE_INTEGER+1-base[0];
    assert.equal(isBlackInputSquare(instance,[Number.MAX_SAFE_INTEGER+1,base[1]-distance]),false);
    assert.throws(()=>blackInputDestination(instance,{value:Math.floor(distance/40),squareOffset:distance%40}));
    // Alter the value-zero row families to ensure the policy is not hardcoded
    // to a particular board origin, initial register value, or numeric residue.
    const guides=registerGuidesFor(store.manifest);
    const custom={...store.manifest,markers:{...store.manifest.markers,registerSquaresByRegister:
      store.manifest.markers.registerSquaresByRegister.map((group,index)=>group.map(point=>
        point.map((n,axis)=>n+(index?4*guides[index].ray[axis+2]:0))))}};
    assert.deepEqual(blackInputReservedOffsets(custom),[5,6]);
    const altered={...instance,manifest:custom};
    assert.throws(()=>blackInputDestination(altered,{value:0,squareOffset:5}),/reserved/);
    assert.doesNotThrow(()=>blackInputDestination(altered,{value:0,squareOffset:1}));
  }
});

test("checked and trusted BLACK playback reject reserved choices, manual inputs, and reattachment without changing the game",async t=>{
  for(const validateMoves of [true,false]){
    const store=await source(t,"small-black-io"),game=new SparseGame(store);
    const p=await MachinePlayback.attach(game,{validateMoves});
    while(!p.needsInput)assert.equal((await p.next()).ok,true,p.explanation);
    const before=game.snapshot(),length=game.history.length;
    for(const value of [0,117623871])for(const offset of [1,2]){
      await assert.rejects(p.next(null,{value,squareOffset:offset}),/reserved/);
      assert.deepEqual(game.snapshot(),before);assert.equal(game.history.length,length);
    }
    const base=store.manifest.markers.inputSquares[0],ray=store.manifest.registerRays.S[0];
    for(const offset of [1,2]){
      const point=base.map((n,i)=>n+offset*ray[i+2]);
      assert.equal((await game.move(p.choices[0].from,point)).ok,true,"This is a construction/main-line constraint, not a new chess rule");
      p.sync();assert.match(p.paused,/outside the recorded/);
      assert.equal((await p.next()).ok,false);
      await assert.rejects(MachinePlayback.attach(game,{validateMoves}),/deviates/);
      assert.equal(p.previous(),true);assert.deepEqual(game.snapshot(),before);
    }
    assert.equal((await p.next(null,{value:117623871,squareOffset:3})).ok,true);
    assert.equal((await MachinePlayback.attach(game,{validateMoves})).paused,null);
  }
});

test("JB barrier offsets reject checked, trusted, and manual BLACK inputs only in machines with JZDEC",async t=>{
  for(const validateMoves of [true,false]) {
    const store=await source(t,"four-state-machine");
    const state=instructionLines(store.manifest,templates).find(instance=>instance.line.id==="black-input-traversal").state[0];
    const demo=await createInstructionDemo(store,state,[0,2,3]);
    demo.store.manifest.tutorial=false;
    const {game}=demo,playback=await MachinePlayback.attach(game,{validateMoves});
    while(!playback.needsInput)assert.equal((await playback.next()).ok,true);
    const before=game.snapshot(),length=game.history.length;
    for(const value of [0,117623871])for(const squareOffset of [38,39]) {
      await assert.rejects(playback.next(null,{value,squareOffset}),/blocked by the JB barrier pawns/);
      assert.deepEqual(game.snapshot(),before);assert.equal(game.history.length,length);
      const instance=playback.active.instance;
      const noJz={...instance,manifest:{...instance.manifest,states:instance.manifest.states.filter(state=>state[6]?.[0]!=="jump if zero & decrement")}};
      assert.deepEqual(blackInputBlockedOffsets(noJz.manifest),[]);
      const point=blackInputDestination(noJz,{value,squareOffset});
      assert.equal(isBlackInputSquare(noJz,point),true);
      assert.equal(isBlackInputSquare(instance,point),false);
      assert.equal((await game.move(playback.choices[0].from,point)).ok,true);
      playback.sync();assert.match(playback.paused,/outside the recorded/);
      await assert.rejects(MachinePlayback.attach(game,{validateMoves}),/deviates/);
      assert.equal(playback.previous(),true);assert.deepEqual(game.snapshot(),before);
    }
    assert.equal((await playback.next(null,{value:117623871,squareOffset:37})).ok,true);
    assert.equal((await MachinePlayback.attach(game,{validateMoves})).paused,null);
  }
});

test("instruction discovery is cached and requires no chunk or occupancy queries",async t=>{
  const store=await source(t,"game-simulator");
  t.mock.method(globalThis,"fetch",()=>{throw Error("Discovery must not fetch chunks");});
  const lines=instructionLines(store.manifest,templates);
  assert.equal(instructionLines(store.manifest,templates),lines);
  assert.ok(lines.some(c=>c.line.branch));assert.ok(lines.some(c=>c.state[6][0]==="readwhite"));assert.ok(lines.some(c=>c.state[6][0]==="readblack"));
  assert.equal(store.chunkCache.size,0);
});

test("opening a machine defers unvisited instructions and the defense catalogue can still enumerate them",async t=>{
  const store=await source(t,"game-simulator");
  const manifest=store.manifest;
  const later=manifest.states.find(s=>s[0]!==manifest.startState && s[6][0]==="halt");
  const instruction=later[6];
  let reads=0;
  Object.defineProperty(later,6,{get(){reads++;return instruction;}});
  const playback=await MachinePlayback.attach(new SparseGame(store),{validateMoves:false});
  assert.equal(reads,0);
  const [halt]=playback.instructions.get(later[0]);
  assert.equal(halt.line.id,"halt-traversal");
  assert.ok(reads>0);
  assert.equal(playback.instructions.get(later[0])[0],halt);
  assert.ok(instructionLines(manifest,templates).includes(halt));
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
  const demo=await createInstructionDemo(store,0,[7,2,3]),before=demo.game.snapshot();
  assert.deepEqual(demo.playback.instance.square("X"),store.manifest.registerRays.S[0].slice(0,2));
  while(!demo.playback.complete){
    const choice=demo.playback.choices[0], result=await demo.playback.next(null,demo.playback.needsInput?117623871:null);
    assert.equal(result.ok,true,`${demo.playback.steps}: ${result.message}; ${JSON.stringify(choice)}`);
  }
  assert.equal(demo.playback.steps,store.manifest.fiftyMoveRule?76:68);
  assert.deepEqual(machineSnapshot(demo.store.manifest,demo.game.history).registers,[117623871,2,3]);
  for(const [name,actor] of Object.entries(demo.playback.instance.line.actors))if(!actor.external){
    const start=demo.playback.instance.square(actor.start);
    assert.deepEqual(demo.playback.actors[name],start);
    assert.equal(await demo.game.pieceAt(...start),actor.piece);
  }
  while(demo.playback.steps)assert.equal(demo.playback.previous(),true);
  assert.deepEqual(demo.game.snapshot(),before);
});


test("both JZ branches defend the same dual-gate critical pawn",async t=>{
  const store=await source(t,"small-dec"),defenses=[];
  for(const value of [0,1]){
    const {game,playback}=await createInstructionDemo(store,0,[value,2,3]);
    while(playback.choices[0].edge.to!=="dual-alpha")assert.equal((await playback.next()).ok,true);
    const move=playback.choices[0],q=playback.actors.stateQueen,defended=[];
    for(const dx of [-1,1])for(const dy of [-1,1])for(let distance=1;distance<=14;distance++){
      const pawn=[q[0]+dx*distance,q[1]+dy*distance];
      if(await game.pieceAt(...pawn)==="pawnsB"
        && await game.validatePattern("queensW",q,pawn,"pawnsB")
        && !await game.validatePattern("bishopsB",move.from,pawn,"pawnsB")
        && await game.validatePattern("bishopsB",move.to,pawn,"pawnsB"))defended.push(pawn.join(","));
    }
    defenses.push(defended);
  }
  assert.ok(defenses[0].some(pawn=>defenses[1].includes(pawn)),"Both bishop choices must defend the common branch-decision pawn");
});

test("BLACK blocked S offsets match the actual JB barrier pawn rows",async t=>{
  for(const id of ["small-dec","four-state-machine","collatz-false","universal"]){
    const store=await source(t,id),guide=registerGuidesFor(store.manifest)[0];
    const ray=store.manifest.registerRays.JB[0];
    const top=[ray[0]+ray[2]*ray[4],ray[1]+ray[3]*ray[4]];
    assert.equal(await store.staticPieceAt(...top),"pawnsB",id);
    assert.equal(await store.staticPieceAt(top[0],top[1]-1),"pawnsW",id);
    const offsets=[top[1],top[1]-1].map(y=>(y-guide.base[1])/guide.ray[3])
      .map(offset=>((offset%guide.spacing)+guide.spacing)%guide.spacing).sort((a,b)=>a-b);
    assert.deepEqual(blackInputBlockedOffsets(store.manifest),offsets,id);
  }
});


test("instruction labels track the revised JZ and BLACK core squares",async t=>{
  for(const [id,sourceName,branch,expected] of [
    ["small-dec","jz.txt","zero",{"1":[48,55],"3\u2032":[74,49],"5\u2032":[56,34]}],
    ["small-dec","jz.txt","nonzero",{"1":[48,55],"3":[28,49],"5":[38,34]}],
    ["small-black-io","black_input_gate.txt",null,{"1":[9,90],"3":[19,80],"4":[27,72],"9":[31,44],X:[35,48]}],
  ]){
    const store=await source(t,id),instance=instructionLines(store.manifest,templates).find(candidate=>candidate.line.branch===branch);
    const core=store.manifest.overview.components.find(([index,,,states])=>templates[index].source==="state_blocks/"+sourceName && states.includes(instance.state[0]));
    for(const [label,local] of Object.entries(expected)){
      const name=Object.entries(instance.line.labels).find(([,text])=>text===label)?.[0] ?? label;
      assert.deepEqual(instance.square(name),local.map((n,i)=>n+core[i+1]),id+" "+branch+": "+label);
      assert.equal(await store.staticPieceAt(...instance.square(name)),null,"Label "+label+" must mark an open traversal square");
    }
  }
});
