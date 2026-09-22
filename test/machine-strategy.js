import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {MachineStrategy,ReviewedBlackOpponent} from "../dist/machine-strategy.js";
import {createCustomPosition} from "../dist/custom-position.js";
import {PositionStore} from "../dist/position-store.js";
import {SparseGame} from "../dist/game.js";
import {MachinePlayback,clockPawnPosition} from "../dist/machine-line.js";
import {machineSnapshot} from "../dist/abstract-machine.js";
import {configurationKey,reviewFingerprint} from "../dist/review-configurations.js";
import {classifyQueenCaptures} from "../dist/capture-review.js";
import {CapturePreview} from "../dist/capture-preview.js";
import {captureOverlayKey,CAPTURE_OVERLAY_FORMAT,compactCaptureClasses} from "../dist/capture-overlay-cache.js";
import {leakSquares,bishopThreatRules,mainLineDefenseRules} from "../dist/main-line-defense.js";
import {registerWaitCandidates} from "../dist/register-wait.js";
import {blackInputReservedOffsets,blackInputBlockedOffsets} from "../dist/instruction-lines.js";
const raw=await readFile(new URL("../dist/data/reviews/component-reviews.json",import.meta.url),"utf8");
const pieces=JSON.parse(await readFile(new URL("../dist/data/builder-pieces.json",import.meta.url)));
async function fixture(name="Simple INC",fiftyMoveRule=true,withHalt=false,registerValue=0) {
  const definition=JSON.parse(await readFile(new URL(`../data/machines/${name}.json`,import.meta.url)));
  definition.registers[0][1]=registerValue;
  if(withHalt)definition.states.push({name:"halt-test",instruction:["halt"]});
  const p=await createCustomPosition({...definition,fiftyMoveRule},"test",pieces);
  const game=new SparseGame(new PositionStore(p.manifest,p.templates,"",p.chunks));
  const playback=await MachinePlayback.attach(game);
  const strategy=new MachineStrategy(game.store,raw),opponent=new ReviewedBlackOpponent(strategy);
  return {game,playback,strategy,opponent};
}
const around=p=>({minX:p[0]-22,maxX:p[0]+22,minY:p[1]-22,maxY:p[1]+22});

test("without HALT, close the lock then shuttle R1 between valid same-value residues, including Undo",async()=>{
  const {game,playback,opponent}=await fixture("Simple INC",true,false,17);
  const initial=machineSnapshot(game.store.manifest,game.history),destinations=[];
  assert.equal(game.store.manifest.kings.black.length,0);
  for(let n=0;n<5;n++) {
    const from=clockPawnPosition(game.store.manifest,game.history);
    assert.equal((await game.move(from,[from[0],from[1]+1])).ok,true);
    const before=game.snapshot(),reply=await opponent.propose(game,playback);
    assert.equal(reply.ok,true,reply.reason);assert.deepEqual(game.snapshot(),before);
    assert.match(reply.reason,n===0?/bishop lock/:/No HALT king: wait with R1/);
    if(n) {
      assert.deepEqual(reply.from,machineSnapshot(game.store.manifest,game.history).positions[1]);
      assert.ok(!blackInputReservedOffsets(game.store.manifest).includes(reply.toResidue));
      destinations.push(reply.to);
    }
    assert.equal((await opponent.play(game,reply)).ok,true);
    const after=machineSnapshot(game.store.manifest,game.history);
    assert.deepEqual(after.registers,initial.registers);assert.deepEqual(after.positions.slice(2),initial.positions.slice(2));
    if(n) {
      game.undo();
      assert.equal((await opponent.play(game,reply)).ok,false,"Stale proposals remain rejected");
      const again=await opponent.propose(game,playback);assert.equal(again.ok,true,again.reason);assert.deepEqual(again.to,reply.to);
      assert.equal((await opponent.play(game,again)).ok,true);
    }
  }
  assert.deepEqual(destinations[0],destinations[2]);assert.deepEqual(destinations[1],destinations[3]);
  assert.deepEqual(destinations[1],initial.positions[1]);
});

test("R1 waits stay on each prescribed guarding diagonal without using reserved/JB-blocked residues",async()=>{
  const seen=new Set();
  for(const [name,value] of [["Simple INC",2],["Simple JZDEC",0],["Simple JZDEC",2],["Simple BLACK_IO",0]]) {
    const {game,playback,opponent}=await fixture(name,false,false,value);
    for(let n=0;n<90;n++) {
      const result=await playback.next(null,playback.needsInput?3:null);assert.equal(result.ok,true,result.message);
      if(game.history.at(-1).piece!=="queensB")continue;
      const candidates=registerWaitCandidates(game.store.manifest,game.history);
      if(!candidates.length)continue; // X is a fixed defense square, not a waiting residue.
      const {diagonal}=candidates[0];seen.add(diagonal);
      const forbidden=[...blackInputReservedOffsets(game.store.manifest),...blackInputBlockedOffsets(game.store.manifest)];
      assert.ok(candidates.every(c=>!forbidden.includes(c.toResidue)));
      // Isolate the wait from whose turn it is on the authored line.
      const probe=new SparseGame(game.store);probe.restore(structuredClone(game.snapshot()));probe.history=[...game.history];probe.turn="B";
      const reply=await opponent.waitWithRegister(probe);assert.equal(reply.ok,true,`${name} ${diagonal}: ${reply.reason}`);
      const before=machineSnapshot(probe.store.manifest,probe.history),offset=candidates.find(c=>c.to.join()===reply.to.join());
      assert.ok(offset);assert.equal((await probe.move(reply.from,reply.to)).ok,true);
      assert.deepEqual(machineSnapshot(probe.store.manifest,probe.history).registers,before.registers);
      const reverse=registerWaitCandidates(probe.store.manifest,probe.history);
      assert.ok(reverse.some(c=>c.to.join()===reply.from.join()),"The same-value shuttle is reversible");
    }
  }
  for(const ray of ["R1","C1","A","B","JA","JB","S"])assert.ok(seen.has(ray),ray);
});

test("R1 waiting does not override an existing king or a required defense",async()=>{
  const {game,playback,opponent}=await fixture("Simple INC",true,true);
  for(let n=0;n<2;n++) {
    const from=clockPawnPosition(game.store.manifest,game.history);await game.move(from,[from[0],from[1]+1]);
    const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
    assert.match(reply.reason,n===0?/bishop lock/:/black king/);assert.equal((await opponent.play(game,reply)).ok,true);
  }
  const bare=await fixture();bare.game.turn="B";
  bare.opponent.guarded=async()=>false;
  const refused=await bare.opponent.waitWithRegister(bare.game);
  assert.equal(refused.ok,false);assert.match(refused.reason,/preserves its required defenses/);
});

test("R1 residue waits do not capture blockers and later external-guard moves track the queen through Undo",async()=>{
  const {game,opponent}=await fixture();game.turn="B";
  const from=machineSnapshot(game.store.manifest,game.history).positions[1];
  const candidate=registerWaitCandidates(game.store.manifest,game.history)[0];
  game.dynamic.set(candidate.to.join(),"pawnsB");
  assert.equal((await opponent.waitWithRegister(game)).ok,false,"A waiting move must neither capture nor jump over the blocker");
  game.dynamic.delete(candidate.to.join());game.invalidateRays(from,candidate.to);
  const context={world:p=>p,historyLength:game.history.length,guards:[{name:"test",actualFrom:from}]};
  const node={move:{piece:"queensB",externalGuard:"test",from:[0,0],to:[1,1]}};
  const wait=await opponent.waitWithRegister(game);assert.equal(wait.ok,true,wait.reason);
  assert.equal((await game.move(wait.from,wait.to)).ok,true);
  assert.deepEqual((await opponent.concreteMove(game,node,context,null)).from,wait.to);
  game.undo();assert.deepEqual((await opponent.concreteMove(game,node,context,null)).from,from);
});

test("the real clock pawn is a White pass: close the lock, then wait; Undo preserves the policy",async()=>{
  const {game,playback,opponent}=await fixture("Four state machine",true);
  for(let n=0;n<3;n++) {
    const from=clockPawnPosition(game.store.manifest,game.history),to=[from[0],from[1]+1];
    assert.equal((await game.move(from,to)).ok,true);
    const before=game.snapshot(),reply=await opponent.propose(game,playback);
    assert.equal(reply.ok,true,reply.reason);assert.deepEqual(game.snapshot(),before);
    assert.match(reply.reason,n===0?/Close.*bishop lock/:/wait with the black king/);
    assert.equal((await opponent.play(game,reply)).ok,true);
    game.undo();
    const again=await opponent.propose(game,playback);assert.equal(again.ok,true,again.reason);
    assert.deepEqual(again.to,reply.to);assert.equal((await opponent.play(game,again)).ok,true);
  }
});

test("a completed real queen-sacrifice refutation keeps replying to clock and king passes",async()=>{
  const {game,playback,opponent}=await fixture("Four state machine",true);
  assert.equal((await game.move([506,83],[506,104])).ok,true);
  const capture=await opponent.propose(game,playback);assert.equal(capture.ok,true,capture.reason);
  assert.equal((await opponent.play(game,capture)).ok,true);
  assert.equal(game.history.at(-1).captured,"queensW");
  assert.deepEqual(opponent.certificates.at(-1).preview.nodes[1].children,[]);
  for(let n=0;n<4;n++) {
    let from,to;
    if(n%2===0) {from=clockPawnPosition(game.store.manifest,game.history);to=[from[0],from[1]+1];}
    else {
      from=game.store.manifest.kings.white[0];
      for(const move of game.history)if(move.piece==="kingsW" && move.from.join()===from.join())from=move.to;
      const start=game.store.manifest.kings.white[0];
      to=from.join()===start.join()?[start[0],start[1]+1]:start;
    }
    assert.equal((await game.move(from,to)).ok,true);
    const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
    assert.match(reply.reason,/refutation is complete/);
    assert.match(reply.reason,n===0?/Close.*bishop lock/:/wait with the black king/);
    assert.equal((await opponent.play(game,reply)).ok,true);
    game.undo();
    const again=await opponent.propose(game,playback);assert.equal(again.ok,true,again.reason);
    assert.equal((await opponent.play(game,again)).ok,true);
  }
});

test("a quiet enclosed White king move is a pass while the state queen is still alive",async()=>{
  const {game,playback,opponent}=await fixture("Four state machine",true);
  const start=game.store.manifest.kings.white[0];
  assert.equal((await game.move(start,[start[0],start[1]+1])).ok,true);
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.match(reply.reason,/Close.*bishop lock/);assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal((await game.move([start[0],start[1]+1],[start[0],start[1]+2])).ok,true);
  assert.equal(await opponent.harmlessWhiteMove(game),false,"Leaving the two-square waiting cell is not an automatic pass");
});

test("clock, king and tracked ignorable-pawn passes preserve a live pawn certificate across Undo",async()=>{
  const bounds={minX:0,minY:0,maxX:9,maxY:9};
  const pieces=[[0,0,"queensW"],[2,2,"pawnsB"],[2,1,"pawnsW"],[3,3,"pawnsB"],
    [4,0,"pawnsW"],[5,0,"pawnsW"],[6,0,"kingsW"],[8,6,"kingsB"],[9,0,"pawnsW"]];
  const manifest={bounds,chunkSize:100,maxComponentWidth:10,maxComponentHeight:10,chunks:{"0,0":{file:"in-memory"}},
    lines:[],registerRays:{},markers:{whiteQueenStart:[0,0],registerQueens:[],clockPawnStart:[5,0]},states:[],kings:{white:[[6,0]],black:[[8,6]]}};
  const game=new SparseGame(new PositionStore(manifest,[{source:"test",width:10,height:10,pieces}],"",{"0,0":[[0,0,0,0]]}));
  assert.equal((await game.move([0,0],[1,1])).ok,true);
  const current=game.store.visiblePieces(bounds,game.removed,game.dynamic).pieces;
  // The remote test clock/king are deliberately outside this local review.
  const local=current.filter(p=>p[0]<5);
  const ignored=new Set(["4,0"]);
  const capture=classifyQueenCaptures(local,bounds,[1,1],undefined,ignored,{allowWaiting:false}).get("1,1").captures.find(c=>c.safe);
  assert.ok(capture?.chain);
  const context={world:p=>p.slice(0,2),pieces:local,ignored,guards:[]};
  const preview=new CapturePreview(local,bounds,[1,1],[1,1],capture),opponent=new ReviewedBlackOpponent({});
  const playback={paused:true,deviation:{move:{piece:"queensW"}},sync(){}};
  opponent.wait=async g=>{
    const from=await g.pieceAt(8,6)==="kingsB"?[8,6]:[8,7];
    return {ok:true,from,to:[8,13-from[1]],reason:"Test king wait."};
  };
  assert.equal((await opponent.play(game,{ok:true,version:game.positionVersion,from:capture.from,to:[1,1],startCertificate:{preview,context}})).ok,true);
  const certificate=opponent.certificates.at(-1);
  for(const [from,to] of [[[5,0],[5,1]],[[6,0],[6,1]],[[4,0],[4,1]],[[4,1],[4,2]]]) {
    assert.equal((await game.move(from,to)).ok,true);
    const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
    assert.equal(reply.passCertificate,certificate);assert.equal((await opponent.play(game,reply)).ok,true);
    game.undo();
    const again=await opponent.propose(game,playback);assert.equal(again.ok,true,again.reason);
    assert.equal(again.passCertificate,certificate);assert.equal((await opponent.play(game,again)).ok,true);
  }
  // A different, unapproved pawn cannot inherit the pass exemption.
  assert.equal((await game.move([9,0],[9,1])).ok,true);
  const rejected=await opponent.propose(game,playback);assert.equal(rejected.ok,false);assert.match(rejected.reason,/certified pawn-refutation tree/);
  game.undo();
  // The suspended local sequence resumes at precisely the original White move.
  assert.equal((await game.move([2,1],[2,2])).ok,true);
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);assert.deepEqual(reply.from,[3,3]);
  assert.equal((await opponent.play(game,reply)).ok,true);assert.equal(game.history.at(-1).captured,"pawnsW");
  assert.equal((await game.move([5,1],[5,2])).ok,true);
  const finished=await opponent.propose(game,playback);assert.equal(finished.ok,true,finished.reason);assert.match(finished.reason,/refutation is complete/);
});

test("ignorable identity survives departure and captures, but never transfers to a replacement pawn",async()=>{
  const history=[{piece:"pawnsW",from:[10,10],to:[10,11]},
    {piece:"kingsB",from:[90,90],to:[90,91]},
    {piece:"pawnsW",from:[10,11],to:[10,12]}];
  const game={history,pieceAt:async(x,y)=>x===10 && y===12?"pawnsW":null};
  const cat={annotationFingerprint:"original",geometry:{pieces:[[10,42,"pawnsW"],[9,42,"pawnsW"]]}},queries=[];
  const strategy={
    store:{staticPieceAt:async(x,y)=>[9,10].includes(x) && y===10?"pawnsW":null},
    placements:async bounds=>{queries.push(bounds);return [{source:"test",origin:[0,0]}];},
    entriesFor:()=>["test"],catalogue:async()=>cat,
    reviews:new Map([["original",{ignoredPawns:new Set(["10,10"])}]]),
    context:()=>assert.fail("Permanent annotations must not depend on matching a live layout"),
  };
  const ignored=()=>MachineStrategy.prototype.isIgnorablePawn.call(strategy,game,[10,12]);
  assert.equal(await ignored(),true);
  assert.deepEqual(queries[0],{minX:10,maxX:10,minY:10,maxY:10},"Lookup stays at the original component");
  game.history=[history[0],{piece:"pawnsB",from:[9,12],to:[10,11],captured:"pawnsW"},
    {piece:"pawnsW",from:[9,10],to:[10,11],captured:"pawnsB"},history[1],history[2]];
  assert.equal(await ignored(),false,"The replacement pawn keeps its own unmarked origin");
  game.history=history;assert.equal(await ignored(),true,"Undo/branching restores the original identity");
  cat.annotationFingerprint="changed";assert.equal(await ignored(),false,"A marking does not migrate onto different template geometry");
});

test("INC 151,145 to 151,146 remains ignorable after the queen captures its blocker and moves away",async()=>{
  const {game,playback,opponent,strategy}=await fixture();
  for(const [from,to] of [[[154,104],[154,146]],[[154,146],[151,146]],[[151,146],[154,146]]]) {
    assert.equal((await game.move(from,to)).ok,true);
    const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
    assert.equal((await opponent.play(game,reply)).ok,true);
  }
  assert.equal(await game.pieceAt(151,146),null);
  const placement=(await strategy.placements({minX:151,maxX:151,minY:145,maxY:145}))[0];
  assert.equal(await strategy.context(game,placement),null,"Removing the blocker changes the capture-review arrangement");
  assert.equal(await strategy.isIgnorablePawn(game,[151,145]),true,"The individual pawn still has its permanent annotation");
  assert.equal((await game.move([151,145],[151,146])).ok,true);
  assert.equal(await opponent.harmlessWhiteMove(game),true);
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);assert.match(reply.reason,/wait with R1/);
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal(await strategy.isIgnorablePawn(game,[151,146]),true);
  game.undo();game.undo();playback.sync();
  assert.equal(await strategy.isIgnorablePawn(game,[151,145]),true);
  assert.equal((await game.move([151,145],[151,146])).ok,true);
  const again=await opponent.propose(game,playback);assert.equal(again.ok,true,again.reason);assert.deepEqual(again.to,reply.to);
});

test("INC pairing survives an earlier harmless capture, a different queen approach, and Undo",async()=>{
  const {game,playback,opponent,strategy}=await fixture();
  for(const [from,to,blackFrom,blackTo] of [
    [[154,104],[154,146],[155,124],[154,123]],
    [[154,146],[151,146],[-141,-1028],[-144,-1031]],
  ]) {
    assert.equal((await game.move(from,to)).ok,true);
    const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
    assert.deepEqual(reply.from,blackFrom);assert.deepEqual(reply.to,blackTo);
    assert.equal((await opponent.play(game,reply)).ok,true);
  }
  assert.equal((await game.move([151,146],[153,146])).ok,true);
  const before=game.snapshot(),reply=await opponent.propose(game,playback);
  const placement=(await strategy.placements({minX:151,maxX:151,minY:144,maxY:144}))[0];
  assert.equal(await strategy.context(game,placement),null,"The full sacrifice snapshot no longer matches");
  assert.ok(await strategy.at(game,[151,144]),"The approved policy is reusable despite the changed snapshot");
  assert.equal(await opponent.pawnGuarded(game,[151,144]),true,"Its designated bishop nevertheless still guards it");
  assert.equal(reply.ok,true,reply.reason);assert.match(reply.reason,/wait with R1/);
  assert.deepEqual(reply.from,[-144,-1031]);assert.deepEqual(reply.to,[-141,-1028]);
  assert.deepEqual(game.snapshot(),before);assert.equal((await opponent.play(game,reply)).ok,true);
  game.undo();const again=await opponent.propose(game,playback);
  assert.equal(again.ok,true,again.reason);assert.deepEqual(again.to,reply.to);
  // Binding caches describe the construction, not live guard availability.
  game.dynamic.set("150,145","pawnsW");game.invalidateRays([150,145],[150,145]);
  assert.equal(await opponent.pawnGuarded(game,[151,144]),false,"A blocked designated bishop is not a defense");
  game.dynamic.delete("150,145");game.invalidateRays([150,145],[150,145]);
  game.removed.add("148,147");game.invalidateRays([148,147],[148,147]);
  assert.equal(await opponent.pawnGuarded(game,[151,144]),false,"A missing bishop is not a defense");
  assert.ok((await opponent.criticalThreats(game,[153,146])).some(p=>p.join()==="151,144"));
  assert.equal((await opponent.propose(game,playback)).ok,false);
});

for(const pawnSteps of [0,1,2])test(`INC accepts the approved 153,142 sacrifice after an earlier capture and ${pawnSteps} ignorable-pawn advances`,async()=>{
  const {game,playback,opponent,strategy}=await fixture();
  const moves=[[[154,104],[154,130]],[[154,130],[154,146]],[[154,146],[151,146]],[[151,146],[153,146]],
    ...Array.from({length:pawnSteps},(_,n)=>[[151,145+n],[151,146+n]])];
  for(const [from,to] of moves) {
    assert.equal((await game.move(from,to)).ok,true);
    const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
    assert.match(reply.reason,game.history.length===1?/Close the next bishop lock/:/wait with R1/);
    assert.equal((await opponent.play(game,reply)).ok,true);
  }
  assert.equal((await game.move([153,146],[153,142])).ok,true);
  const square=await strategy.at(game,[153,142]);assert.ok(square?.context.policy);
  assert.ok(square.captures.some(c=>c.worldFrom.join()==="152,143"));
  const before=game.snapshot(),reply=await opponent.propose(game,playback);
  assert.equal(reply.ok,true,reply.reason);assert.match(reply.reason,/Accept the queen sacrifice/);
  assert.deepEqual(reply.from,[152,143]);assert.deepEqual(reply.to,[153,142]);assert.deepEqual(game.snapshot(),before);
  assert.equal((await opponent.play(game,reply)).ok,true);assert.equal(game.history.at(-1).captured,"queensW");
  game.undo();
  const again=await opponent.propose(game,playback);assert.equal(again.ok,true,again.reason);assert.deepEqual(again.to,reply.to);
  // Policy reuse is not permission to execute an illegal recorded move.
  game.dynamic.set("152,143","pawnsW");game.invalidateRays([152,143],[152,143]);
  assert.equal(await opponent.verifyCertificate(game,reply.startCertificate.preview,reply.startCertificate.context,playback,()=>true),false);
  assert.match(opponent.verificationIssue,/recorded pieces/);
  game.dynamic.delete("152,143");game.invalidateRays([152,143],[152,143]);
  const review=square.context.review,id=configurationKey(square.context.item),signature=review.phaseReviews[id];
  delete review.phaseReviews[id];
  assert.equal(Boolean(await strategy.at(game,[153,142])),false,"An unsigned policy still cannot be used");
  review.phaseReviews[id]=signature;
  review.marks.set(square.target.join(),"unsafe");
  assert.equal(Boolean(await strategy.at(game,[153,142])),false,"An explicitly forbidden capture remains forbidden");
});

for(const advancePawn of [false,true])test(`clock-gate bishop sacrifice keeps its approved policy after an earlier pawn capture (pawn advanced: ${advancePawn})`,async()=>{
  const {game,playback,opponent,strategy}=await fixture();
  const moves=[[[154,104],[172,104]],[[172,104],[165,104]],[[165,104],[165,103]],[[165,103],[166,104]],
    ...(advancePawn?[[[165,102],[165,103]]]:[])];
  for(const [from,to] of moves) {
    assert.equal((await game.move(from,to)).ok,true);
    const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
    if(game.history.length===1){assert.deepEqual(reply.from,[158,100]);assert.deepEqual(reply.to,[162,104]);}
    else if(game.history.length===3){assert.deepEqual(reply.from,[155,68]);assert.deepEqual(reply.to,[154,67]);}
    else assert.match(reply.reason,/wait with R1/);
    assert.equal((await opponent.play(game,reply)).ok,true);
  }
  assert.equal((await game.move([166,104],[162,104])).ok,true);
  assert.equal(game.history.at(-1).captured,"bishopsB");
  const before=game.snapshot(),square=await strategy.at(game,[162,104]);
  assert.ok(square?.context.policy,"Use the signed pre-sacrifice bishop configuration despite earlier harmless changes");
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.match(reply.reason,/Accept the queen sacrifice/);
  assert.deepEqual(reply.from,[163,105]);assert.deepEqual(reply.to,[162,104]);
  assert.deepEqual(game.snapshot(),before);
  assert.equal((await opponent.play(game,reply)).ok,true);assert.equal(game.history.at(-1).captured,"queensW");
  game.undo();
  const again=await opponent.propose(game,playback);assert.equal(again.ok,true,again.reason);assert.deepEqual(again.to,reply.to);
  // Only the bishop captured by THIS sacrifice is exempt from matching.
  assert.equal(await game.pieceAt(180,96),"bishopsB");
  game.removed.add("180,96");game.invalidateRays([180,96],[180,96]);
  assert.equal(Boolean(await strategy.at(game,[162,104])),false,"A different missing bishop does not inherit the exception");
  game.removed.delete("180,96");game.invalidateRays([180,96],[180,96]);
  const restored=await opponent.propose(game,playback);assert.equal(restored.ok,true,restored.reason);
  assert.equal((await opponent.play(game,restored)).ok,true);
  const pawnFrom=[165,advancePawn?103:102],pawnTo=[165,pawnFrom[1]+1];
  assert.equal((await game.move(pawnFrom,pawnTo)).ok,true);
  const wait=await opponent.propose(game,playback);assert.equal(wait.ok,true,wait.reason);
  assert.match(wait.reason,/refutation is complete/);assert.match(wait.reason,/wait with R1/);
});

test("an ignorable pawn's discovered queen attack gets the paired defense, not a wait",async()=>{
  const bounds={minX:0,minY:0,maxX:8,maxY:8};
  const pieces=[[0,2,"queensW"],[2,2,"pawnsW"],[4,2,"pawnsB"],[6,2,"bishopsB"]];
  const manifest={bounds,chunkSize:100,maxComponentWidth:9,maxComponentHeight:9,chunks:{"0,0":{file:"in-memory"}},
    lines:[],registerRays:{},markers:{whiteQueenStart:[0,2],registerQueens:[]},states:[],kings:{white:[],black:[]},fiftyMoveRule:false};
  const game=new SparseGame(new PositionStore(manifest,[{source:"test",width:9,height:9,pieces}],"",{"0,0":[[0,0,0,0]]}));
  const square=name=>({cue:[4,4],start:[6,2],guard:[5,3]})[name];
  const instance={square,line:{actors:{bishop:{piece:"bishopsB",start:"start"}},nodes:{
    white:{edges:[{actor:"stateQueen",to:"cue",next:"black"}]},
    black:{edges:[{actor:"bishop",to:"guard",text:"Guard the paired pawn."}]},
  }}};
  const playback={active:{instance},paused:true,deviation:{move:{piece:"pawnsW"}},sync(){}};
  const strategy={at:async()=>null,placements:async()=>[],isIgnorablePawn:async(g,p)=>p.join()==="2,3"};
  const opponent=new ReviewedBlackOpponent(strategy);
  opponent.safeWait=()=>assert.fail("An ignorable pawn must not bypass discovered-attack defense");
  opponent.defenseRules=mainLineDefenseRules(playback);
  assert.deepEqual(await opponent.criticalThreats(game,[0,2]),[]);
  assert.equal((await game.move([2,2],[2,3])).ok,true);
  assert.equal(await opponent.harmlessWhiteMove(game),true);
  assert.deepEqual(await opponent.criticalThreats(game,[0,2]),[[4,2]]);
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,[6,2]);assert.deepEqual(reply.to,[5,3]);
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal(await opponent.pawnGuarded(game,[4,2]),true);
  // A live blocker on the historical White cue does not erase a pairing.
  game.dynamic.set("4,3","pawnsW");game.invalidateRays([4,3],[4,3]);
  assert.equal((await bishopThreatRules(game,opponent.defenseRules,[0,2],[[4,2]])).length,1);
  assert.equal(await opponent.pawnGuarded(game,[4,2]),true);
});

for(const fifty of [false,true])test(`four-state 488,-706 to 489,-707 keeps its guard and closes the lock (50-move rule ${fifty})`,async()=>{
  const {game,playback,opponent,strategy}=await fixture("Four state machine",fifty);
  for(let n=0;n<400;n++) {
    if(game.turn==="W" && machineSnapshot(game.store.manifest,game.history).positions[0]?.join()==="488,-706")break;
    const r=await playback.next(null,playback.needsInput?3:null);assert.equal(r.ok,true,r.message);
  }
  assert.deepEqual(machineSnapshot(game.store.manifest,game.history).positions[0],[488,-706]);
  assert.equal((await game.move([488,-706],[489,-707])).ok,true);
  assert.equal(await game.pieceAt(498,-706),"bishopsB");
  const originalAt=strategy.at.bind(strategy);
  strategy.at=(g,p,options)=>{
    assert.notEqual(p.join(),"495,-707","Do not require a new defense for a pawn absent from the main line");
    return originalAt(g,p,options);
  };
  const before=game.snapshot();
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.match(reply.reason,/Close.*bishop lock/);assert.deepEqual(game.snapshot(),before);
  const critical=await opponent.criticalThreats(game,[489,-707]);
  assert.ok(critical.some(p=>p.join()==="493,-711"));assert.ok(!critical.some(p=>p.join()==="495,-707"));
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal(await game.pieceAt(498,-706),"bishopsB","Leave the important pawn's bishop in place");
  assert.equal((await game.move([489,-707],[488,-706])).ok,true);
  const wait=await opponent.propose(game,playback);assert.equal(wait.ok,true,wait.reason);assert.match(wait.reason,/wait with the black king/);
  game.undo();game.undo();
  const again=await opponent.propose(game,playback);assert.equal(again.ok,true,again.reason);assert.deepEqual(again.to,reply.to);
  game.dynamic.delete("498,-706");game.removed.add("498,-706");game.invalidateRays([498,-706],[498,-706]);
  assert.ok((await opponent.criticalThreats(game,[489,-707])).some(p=>p.join()==="493,-711"),"A missing defender cannot make its critical pawn disappear from the rule");
  assert.equal(await opponent.guarded(game),false);
  assert.equal((await opponent.propose(game,playback)).ok,false,"Do not wait with the actual critical pawn undefended");
});

test("single-square capture checks stay single-square when an external register guard is added",()=>{
  const pieces=[[2,2,"queensW"]],bounds={minX:0,minY:0,maxX:4,maxY:4};
  const guard={name:"test",from:[-1,2],direction:[1,0]},options={externalGuards:[guard]};
  const full=classifyQueenCaptures(pieces,bounds,[2,2],new Map(),new Set(),options);
  const single=classifyQueenCaptures(pieces,bounds,[2,2],new Map(),new Set(),options,{target:"2,2"});
  assert.ok(full.size>1);assert.equal(single.size,1);assert.deepEqual(single.get("2,2"),full.get("2,2"));
});

test("INC deviation up the return pipe still receives the required critical-pawn defense after lock closure",async()=>{
  const {game,playback,opponent}=await fixture("Simple INC",true);
  opponent.strategy.bishopDestinations=()=>assert.fail("Do not enumerate reviewed bishop destinations to find a defense");
  assert.equal(game.store.manifest.kings.black.length,0,"A bishop defense must not require a waiting king");
  for(let n=0;n<200;n++) {
    if(game.turn==="W" && machineSnapshot(game.store.manifest,game.history).positions[0]?.join()==="96,-986")break;
    const result=await playback.next();assert.equal(result.ok,true,result.message);
  }
  assert.equal((await game.move([96,-986],[96,-935])).ok,true);
  const lock=await opponent.propose(game,playback);assert.equal(lock.ok,true,lock.reason);
  assert.deepEqual(lock.from,[23,98]);assert.deepEqual(lock.to,[22,97]);
  assert.equal((await opponent.play(game,lock)).ok,true);
  assert.equal((await game.move([96,-935],[96,-402])).ok,true);
  const before=game.snapshot(),originalPlacements=opponent.strategy.placements.bind(opponent.strategy),queries=[];
  opponent.strategy.placements=async bounds=>{queries.push(bounds);return originalPlacements(bounds);};
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(game.snapshot(),before,"Choosing a defense does not mutate the live position");
  assert.deepEqual(reply.from,[104,-402]);assert.deepEqual(reply.to,[100,-406]);
  assert.ok(queries.every(b=>b.maxX-b.minX<=4 && b.maxY-b.minY<=4),"Query only the queen/threat squares, not an area full of wall quanta");
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal(await opponent.guarded(game),true);
  assert.equal(await game.pieceAt(99,-405),"pawnsB");
  const square=await opponent.strategy.at(game,[99,-405]);
  assert.ok(square?.captures.some(c=>c.worldFrom.join()==="100,-406"),"The threatened pawn has its approved bishop recapture");
  game.undo();
  const again=await opponent.propose(game,playback);assert.equal(again.ok,true,again.reason);
  assert.deepEqual(again.from,reply.from);assert.deepEqual(again.to,reply.to);
  for(const entry of opponent.strategy.entriesFor("Misc/INC State Middle.txt")) {
    const cat=await opponent.strategy.catalogue(entry),review=opponent.strategy.reviews.get(await reviewFingerprint(cat));
    for(const config of cat.configurations)if(config.bishops.includes("100,17"))delete review.phaseReviews[config.id];
  }
  const independent=await opponent.propose(game,playback);
  assert.equal(independent.ok,true,"The authored guard pairing is independent of sacrifice-tree sign-off");
  assert.deepEqual(independent.from,reply.from);assert.deepEqual(independent.to,reply.to);
  assert.equal(await opponent.strategy.at(game,[99,-405]),null,"This does not grant an unsigned sacrifice approval");
  assert.deepEqual(game.snapshot(),before);
});

test("an opened ordinary gate is closed before using a lock/king waiting tempo",async()=>{
  const {game,playback,opponent}=await fixture("Simple INC",true);
  for(let n=0;n<200;n++) {
    if(game.turn==="W" && machineSnapshot(game.store.manifest,game.history).positions[0]?.join()==="96,-986")break;
    assert.equal((await playback.next()).ok,true);
  }
  await game.move([96,-986],[96,-935]);await opponent.play(game,await opponent.propose(game,playback));
  await game.move([96,-935],[96,-402]);await opponent.play(game,await opponent.propose(game,playback));
  // This square attacks the harmless bishop-confining pawn (99,-403),
  // not the critical pawn (99,-405): draft pp.16-17.
  assert.equal((await game.move([96,-402],[96,-403])).ok,true);
  const reply=await opponent.propose(game,playback);
  assert.equal(reply.ok,true,reply.reason);assert.match(reply.reason,/ordinary bishop gate/);
  assert.deepEqual(reply.from,[100,-406]);assert.deepEqual(reply.to,[104,-402]);
});

test("authored register tempos dispatch directly, including JZDEC's preparatory guards and BLACK's input prompt",async()=>{
  const checked=new Set();
  for(const [name,value] of [["Simple INC",0],["Simple JZDEC",0],["Simple JZDEC",1],["Simple BLACK_IO",0]]) {
    const {game,playback,opponent}=await fixture(name,false,false,value);
    for(let n=0;n<95;n++) {
      const choice=playback.choices[0];
      if(choice?.piece==="queensB") {
        const queen=machineSnapshot(game.store.manifest,game.history).positions[0];
        const reply=await opponent.prescribedDefense(game,playback,queen,()=>true);
        const tag=choice.edge.to?.ray??choice.edge.to?.input??choice.edge.to;checked.add(tag);
        assert.ok(reply,`${name}: no direct rule for ${tag}`);
        if(choice.edge.to?.input){assert.equal(reply.ok,false);assert.match(reply.reason,/numerical input/);}
        else {
          assert.equal(reply.ok,true,`${name} ${tag}: ${reply.reason}`);
          assert.deepEqual(reply.from,choice.from,`${name} ${tag}`);assert.deepEqual(reply.to,choice.to,`${name} ${tag}`);
        }
      }
      const result=await playback.next(null,playback.needsInput?3:null);assert.equal(result.ok,true,result.message);
    }
  }
  for(const tag of ["A","B","C","R","JA","JB","S","X","black"])assert.ok(checked.has(tag),tag);
});

test("BLACK still prepares S then X after an earlier quiet deviation and lock closure",async()=>{
  const {game,playback,opponent}=await fixture("Simple BLACK_IO",false);
  for(let n=0;n<100;n++) {
    if(playback.choices[0]?.edge.to==="S-entry")break;
    assert.equal((await playback.next()).ok,true);
  }
  const instance=playback.active.instance,entry=instance.square("S-entry"),fork=instance.square("4");
  const beforeQueen=machineSnapshot(game.store.manifest,game.history).positions[0];
  assert.equal((await game.move(beforeQueen,[entry[0],entry[1]+2])).ok,true);
  const wait=await opponent.propose(game,playback);assert.equal(wait.ok,true,wait.reason);
  assert.match(wait.reason,/bishop lock/);assert.equal((await opponent.play(game,wait)).ok,true);
  const offCue=entry;
  assert.equal((await game.move([entry[0],entry[1]+2],offCue)).ok,true);
  assert.equal(await game.pieceAt(...instance.defenseTargets.registerPawn),"pawnsB");
  assert.equal(await game.validatePattern("queensW",offCue,instance.defenseTargets.registerPawn,"pawnsB"),false);
  assert.equal(await game.validatePattern("queensW",offCue,fork,null),true);
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.match(reply.reason,/main-line defense/);assert.equal(await game.pieceAt(...reply.from),"queensB");
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal((await game.move(offCue,fork)).ok,true);
  const enter=await opponent.propose(game,playback);assert.equal(enter.ok,true,enter.reason);
  assert.deepEqual(enter.to,instance.square("X"));assert.equal((await opponent.play(game,enter)).ok,true);
});

for(const value of [0,1])test(`JZDEC's dual-gate defense follows the recorded ${value?"nonzero":"zero"} branch, not the other legal bishop`,async()=>{
  const {game,playback,opponent}=await fixture("Simple JZDEC",false,false,value);
  for(let n=0;n<100;n++) {
    const choice=playback.choices[0];
    if(choice?.edge.actor==="dual" && choice.edge.to==="dual-alpha")break;
    if(choice?.edge.actor==="entry-upper") {
      const reply=await opponent.prescribedDefense(game,playback,machineSnapshot(game.store.manifest,game.history).positions[0],()=>true);
      assert.equal(reply?.ok,true,reply?.reason);assert.deepEqual(reply.to,choice.to,"Shared entry gates remain indexed on both branches");
    }
    assert.equal((await playback.next()).ok,true);
  }
  const choice=playback.choices[0];assert.equal(choice.edge.actor,"dual");
  const reply=await opponent.prescribedDefense(game,playback,machineSnapshot(game.store.manifest,game.history).positions[0],()=>true);
  assert.equal(reply?.ok,true,reply?.reason);assert.deepEqual(reply.from,choice.from);assert.deepEqual(reply.to,choice.to);
});

for(const side of ["L","R"])test(`guarding register queen accepts a sacrifice at the Pipe-${side} leak, with a real preview and no new review`,async()=>{
  const {game,playback,strategy,opponent}=await fixture("Simple INC",false);
  const leaks=leakSquares(game.store).filter(l=>l.source.includes(`Pipe-${side}`));
  let chosen=null,guard=null;
  for(let n=0;n<150 && !chosen;n++) {
    const {positions}=machineSnapshot(game.store.manifest,game.history);
    if(game.turn==="W")for(const leak of leaks) {
      if(!await game.validatePattern("queensW",positions[0],leak.point,await game.pieceAt(...leak.point)))continue;
      for(const q of positions.slice(1).filter(Boolean)) {
        if(await game.validatePattern("queensB",q,leak.point,"queensW")){chosen=leak;guard=q;break;}
      }
      if(chosen)break;
    }
    if(!chosen)assert.equal((await playback.next()).ok,true);
  }
  assert.ok(chosen,"Reach a guarded leak along the real main line");
  const queen=machineSnapshot(game.store.manifest,game.history).positions[0];
  assert.equal((await game.move(queen,chosen.point)).ok,true);
  const square=await strategy.at(game,chosen.point);assert.ok(square,"The guarded centre is green");
  const capture=square.captures.find(c=>c.externalGuard==="guarded-leak");assert.ok(capture);
  assert.deepEqual(capture.worldFrom,guard);
  const preview=strategy.preview(square,capture);preview.next();assert.equal(preview.current.move.piece,"queensB");
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,guard);assert.deepEqual(reply.to,chosen.point);
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal(game.history.at(-1).captured,"queensW");assert.equal(game.outcome,null,"A queen capture is not itself a win/draw");
  game.undo();
  game.dynamic.delete(guard.join());game.removed.add(guard.join());game.invalidateRays(guard,guard);
  const absent=await strategy.at(game,chosen.point);
  assert.ok(!absent?.captures.some(c=>c.externalGuard==="guarded-leak"),"No fictitious remote queen");
});

test("compiled overlay equals full classification, survives quiet queen moves, and never starts a search worker",async()=>{
  const {game,strategy}=await fixture(),q=game.store.manifest.markers.whiteQueenStart;
  const placement=(await strategy.placements(around(q))).find(p=>p.source.includes("50-Move-Rule Gate-START"));
  const full=await strategy.analyze(game,placement),key=await captureOverlayKey(full);
  const classes=new Map([...full.green.values()].map(square=>[square.target.join(),square]));
  const cache={format:CAPTURE_OVERLAY_FORMAT,entries:{[key]:compactCaptureClasses(classes,new Map())}};
  const cached=new MachineStrategy(game.store,raw,cache),Worker=globalThis.Worker;
  globalThis.Worker=class {constructor(){assert.fail("The green overlay must not rerun pawn-chain search");}};
  try {
    const fast=await cached.analyze(game,placement,{overlay:true});
    assert.deepEqual([...fast.green.keys()].sort(),[...full.green.keys()].sort());
    assert.ok([...fast.green.values()].every(s=>s.summaryOnly));
    assert.throws(()=>cached.preview(fast.green.values().next().value),/detailed certificate/);
    assert.equal((await game.move(q,[q[0],q[1]+1])).ok,true);
    const moved=await cached.analyze(game,placement,{overlay:true});
    assert.equal(await captureOverlayKey(moved),key,"The queen is a hypothetical probe, not a cache invalidation");
    assert.deepEqual([...moved.green.keys()].sort(),[...fast.green.keys()].sort());
    const pawn=moved.pieces.find(p=>p[2]==="pawnsB");game.removed.add(moved.world(pawn).join());
    const reusable=await cached.analyze(game,placement,{overlay:true});
    assert.ok(reusable?.policy,"An unrelated missing pawn does not erase the signed policy");
    assert.ok([...reusable.green.values()].every(s=>s.captures.every(c=>c.worldFrom.join()!==moved.world(pawn).join())),
      "The reused overlay must still exclude captures by a missing piece");
  } finally {if(Worker===undefined)delete globalThis.Worker;else globalThis.Worker=Worker;}
  const base=full,changed={...full,ignored:new Set()};
  assert.notEqual(await captureOverlayKey(changed),key,"Ignored-pawn assumptions are part of the key");
  assert.notEqual(await captureOverlayKey({...base,options:{...base.options,externalGuards:[{name:"S",from:[0,0],direction:[1,-1]}]}}),key);
});

test("packaged overlay covers real clock-gate, JZDEC and BLACK-input arrangements without online searches",async()=>{
  const cache=JSON.parse(await readFile(new URL("../dist/data/reviews/capture-overlay.json",import.meta.url),"utf8"));
  assert.equal(cache.format,CAPTURE_OVERLAY_FORMAT);assert.ok(Object.keys(cache.entries).length>=130);
  const Worker=globalThis.Worker,checked=new Set();
  globalThis.Worker=class {constructor(){assert.fail("A packaged, unchanged arrangement must not start a search worker");}};
  try {
    for(const [name,fifty,value,source] of [
      ["Simple INC",true,0,"Transitions/50-Move-Rule Gate-START.txt"],
      ["Simple JZDEC",false,0,"State Blocks/JZ.txt"],
      ["Simple JZDEC",false,1,"State Blocks/JZ.txt"],
      ["Simple BLACK_IO",false,0,"State Blocks/Black input gate.txt"],
    ]) {
      const {game,playback,strategy}=await fixture(name,fifty,false,value);strategy.useOverlay(cache);
      const p=game.store.manifest.overview.components.find(p=>game.store.templates[p[0]].source===source);
      const placement={source,origin:p.slice(1,3),part:[0,...p.slice(0,3)]};
      for(let i=0;i<80;i++) {
        const context=await strategy.context(game,placement);
        if(context) {
          const key=await captureOverlayKey(context);
          assert.ok(Object.hasOwn(cache.entries,key),`${name} step ${i}: missing ${key}`);
          if(!checked.has(key)){checked.add(key);assert.ok(await strategy.analyze(game,placement,{overlay:true}));}
        }
        const result=await playback.next(null,playback.needsInput?3:null);assert.equal(result.ok,true,result.message);
      }
    }
    assert.ok(checked.size>=15,"Exercise bishop arrangements and both real guard availability variants");
  } finally {if(Worker===undefined)delete globalThis.Worker;else globalThis.Worker=Worker;}
});

test("four-state BLACK input quiet deviation 756,-72 to 756,-86 closes the next lock, then waits",async()=>{
  const {game,playback,opponent}=await fixture("Four state machine",false);
  for(let n=0;n<400;n++) {
    if(game.turn==="W" && machineSnapshot(game.store.manifest,game.history).positions[0]?.join()==="756,-72")break;
    const result=await playback.next(null,playback.needsInput?3:null);assert.equal(result.ok,true,result.message);
  }
  const entry=game.snapshot(),prefix=[...game.history];
  assert.equal((await game.move([756,-72],[756,-86])).ok,true);await playback.prepare();assert.ok(playback.paused);
  const before=game.snapshot(),registers=machineSnapshot(game.store.manifest,game.history).positions.slice(1);
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(game.snapshot(),before,"Looking past input must not execute any hypothetical moves");
  assert.match(reply.reason,/Close.*bishop lock/);
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal(await game.pieceAt(...reply.to),"bishopsB");
  assert.equal((await game.move([756,-86],[756,-85])).ok,true);
  const wait=await opponent.propose(game,playback);assert.equal(wait.ok,true,wait.reason);assert.match(wait.reason,/wait with the black king/);
  assert.equal((await opponent.play(game,wait)).ok,true);
  assert.deepEqual(machineSnapshot(game.store.manifest,game.history).positions.slice(1),registers,"No Black input value was chosen");
  game.undo();game.undo();game.undo();
  const replay=await opponent.propose(game,playback);assert.equal(replay.ok,true,replay.reason);
  assert.deepEqual(replay.from,reply.from);assert.deepEqual(replay.to,reply.to);
  // Independent checked main-line runs confirm the first physical lock is the
  // same for different numerical choices, rather than sampling one for lookup.
  for(const value of [0,17,1_000_000]) {
    const control=new SparseGame(game.store);control.restore(structuredClone(entry));control.history=[...prefix];
    const line=await MachinePlayback.attach(control);
    let first=null;
    for(let n=0;n<200 && !first;n++) {
      const result=await line.next(null,line.needsInput?value:null);assert.equal(result.ok,true,result.message);
      const move=control.history.at(-1);
      if(move.piece!=="queensW" || move.from[0]!==move.to[0])continue;
      first=game.store.manifest.overview.components.filter(p=>game.store.templates[p[0]].source==="Transitions/Bishop Lock.txt"
        && p[1]+4===move.from[0] && (p[2]+8-move.from[1])*Math.sign(move.to[1]-move.from[1])>0
        && (move.to[1]-p[2]-8)*Math.sign(move.to[1]-move.from[1])>=0)
        .sort((a,b)=>Math.abs(a[2]+8-move.from[1])-Math.abs(b[2]+8-move.from[1]))[0];
    }
    assert.ok(first);assert.deepEqual(reply.from,[first[1]+5,first[2]+9]);assert.deepEqual(reply.to,[first[1]+4,first[2]+8]);
  }
});

async function pipeFixture(dx,length=1_000_000_000,crossing=false) {
  const original=(await fixture()).game.store;
  const id=original.templates.findIndex(t=>t.source==="Transitions/Diagonal Pipe Quantum.txt");
  const x=crossing && dx<0?244:0,start=[x-dx,-1],crossingId=original.templates.findIndex(t=>t.source==="Transitions/Crossing.txt");
  const chunks=crossing?{"0,0":[[0,crossingId,100,100]]}:{};
  const manifest={...original.manifest,lines:[[id,x,0,dx,1,length,0,0],...(crossing?[[id,dx<0?0:244,0,-dx,1,length,0,0]]:[])],
    chunks:crossing?{"0,0":{file:"in-memory"}}:{},states:[],stateEntries:[],
    overview:{components:crossing?[[crossingId,100,100]]:[],walls:[]},fiftyMoveRule:false,kings:{white:[],black:[[999,999]]},
    markers:{whiteQueenStart:start,registerQueens:[]},registerRays:{}};
  const game=new SparseGame(new PositionStore(manifest,original.templates,"",chunks));game.dynamic.set(start.join(),"queensW");
  game.dynamic.set("999,999","kingsB");
  assert.equal((await game.move(start,[x+dx*10,10])).ok,true);
  const playback={paused:true,deviation:{index:0,move:game.history[0]},sync(){}};
  const strategy=new MachineStrategy(game.store,raw),opponent=new ReviewedBlackOpponent(strategy);
  return {game,playback,strategy,opponent};
}

for(const dx of [-1,1])test(`lazy ${dx<0?"NW":"NE"} pipe continuation is bounded, legal, undoable and rejects a changed collar`,async()=>{
  const {game,playback,opponent}=await pipeFixture(dx);
  const visible=game.store.visiblePieces.bind(game.store),queries=[];
  game.store.visiblePieces=(bounds,...args)=>{queries.push(bounds);return visible(bounds,...args);};
  let proposal=await opponent.propose(game,playback);assert.equal(proposal.ok,true,proposal.reason);
  assert.equal((await opponent.play(game,proposal)).ok,true);
  let cert=opponent.certificates.at(-1),node=cert.preview.nodes[1],macros=0;
  for(let i=0;i<70;i++) {
    const child=node.children.map(id=>cert.preview.nodes[id]).find(n=>n.move.piece==="pawnsW");
    const move=child?.move??node.handoff;assert.ok(move);
    assert.equal((await game.move(cert.context.world(move.from),cert.context.world(move.to))).ok,true);
    proposal=await opponent.propose(game,playback);assert.equal(proposal.ok,true,proposal.reason);
    if(node.handoff)macros++;
    assert.equal((await opponent.play(game,proposal)).ok,true);
    cert=opponent.certificates.at(-1);node=cert.preview.nodes[proposal.node??1];
  }
  assert.ok(macros>30);assert.ok(queries.every(b=>b.maxX-b.minX<100 && b.maxY-b.minY<100));
  assert.equal(game.store.chunkCache.size,0,"No expansion of the billion-quantum pipe");
  game.undo();
  assert.equal((await opponent.play(game,proposal)).ok,false,"The old proposal is stale after Undo");
  const replay=await opponent.propose(game,playback);assert.equal(replay.ok,true,replay.reason);
  assert.deepEqual(replay.from,proposal.from);assert.deepEqual(replay.to,proposal.to);
  assert.equal((await opponent.play(game,replay)).ok,true);
  cert=opponent.certificates.at(-1);node=cert.preview.nodes[1];
  assert.equal((await game.move(node.handoff.from,node.handoff.to)).ok,true);
  const broken=node.handoff.required.at(-1).slice(0,2);
  game.removed.add(broken.join());game.dynamic.delete(broken.join());
  const blocked=await opponent.propose(game,playback);assert.equal(blocked.ok,false);assert.match(blocked.reason,/collar has changed/);
});

for(const dx of [-1,1])test(`incoming ${dx<0?"NW":"NE"} pawn chain uses the reviewed transition crossing`,async()=>{
  const {game,playback,opponent}=await pipeFixture(dx,1_000_000_000,true);
  game.store.manifest.fiftyMoveRule=true;
  game.store.manifest.markers.clockPawnStart=[999,900];game.dynamic.set("999,900","pawnsW");
  // Isolate the receiving strategy from route discovery: the fixture has a
  // concrete remote waiting king, but no program or bishop-lock route.
  opponent.wait=async probe=>await probe.pieceAt(999,999)==="kingsB"
    ? {ok:true,from:[999,999],to:[999,1000]} : {ok:true,from:[999,1000],to:[999,999]};
  let reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.equal((await opponent.play(game,reply)).ok,true);
  let cert=opponent.certificates.at(-1),node=cert.preview.nodes[1],entered=false,passedHandoff=false;
  for(let i=0;i<150;i++) {
    if(i===0 || (node.handoff && !passedHandoff)) {
      const from=clockPawnPosition(game.store.manifest,game.history);
      assert.equal((await game.move(from,[from[0],from[1]+1])).ok,true);
      const wait=await opponent.propose(game,playback);assert.equal(wait.ok,true,wait.reason);
      assert.equal(wait.passCertificate,cert,"A clock pass must not consume the pending pipe advance");
      assert.equal((await opponent.play(game,wait)).ok,true);
      game.undo();
      const again=await opponent.propose(game,playback);assert.equal(again.ok,true,again.reason);
      assert.equal((await opponent.play(game,again)).ok,true);
      if(node.handoff)passedHandoff=true;
    }
    const child=node.children.map(id=>cert.preview.nodes[id]).find(n=>n.move.piece==="pawnsW");
    const move=child?.move??node.handoff;if(!move)break;
    assert.equal((await game.move(cert.context.world(move.from),cert.context.world(move.to))).ok,true);
    if(child && !child.children.length && !child.handoff)break;
    reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,`${game.history.at(-1).to}: ${reply.reason}`);
    if(reply.reason.includes("through Transitions/Crossing.txt"))entered=true;
    assert.equal((await opponent.play(game,reply)).ok,true);
    cert=opponent.certificates.at(-1);node=cert.preview.nodes[reply.node??1];
  }
  assert.ok(entered);
});

test("a genuinely changed outgoing collar names the failed approved assumption, not a missing pawn defense",async()=>{
  const {game,playback,strategy,opponent}=await pipeFixture(1);
  const square=await strategy.at(game,[10,10]);assert.ok(square);
  const preview=strategy.preview(square),leaf=preview.nodes.find(n=>n.handoff);assert.ok(leaf);
  const missing=square.context.world(leaf.handoff.required.at(-1));game.removed.add(missing.join());
  const before=game.snapshot();
  opponent.guarded=async()=>assert.fail("Never replace an approved capture diagnostic with a generic defense failure");
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,false);
  assert.match(reply.reason,/Approved queen capture.*outgoing pipe collar/);
  assert.equal(reply.blockedCaptures[0].kind,"live-verification");assert.deepEqual(game.snapshot(),before);
});

test("full-machine start and changed bishops match signed reviews without modifying the game",async()=>{
  const {game,playback,strategy}=await fixture();
  for(let n=0;n<4;n++) {
    const before=game.snapshot(),history=[...game.history],q=machineSnapshot(game.store.manifest,game.history).positions[0];
    const p=(await strategy.placements(around(q))).find(p=>p.source.includes("50-Move-Rule Gate-START"));
    const analysis=await strategy.analyze(game,p);assert.ok(analysis);assert.ok(analysis.green.size>0);
    for(const square of analysis.green.values()) {
      assert.notEqual(analysis.review.marks.get(square.target.join()),"unsafe");
      const preview=strategy.preview(square);preview.next();
      assert.equal(preview.current.move.captured,"queensW");
      break;
    }
    assert.deepEqual(game.snapshot(),before);assert.deepEqual(game.history,history);
    assert.equal((await playback.next()).ok,true);
  }
});

test("unapproved, changed and pending-redesign components fail closed; cancelled analysis yields nothing",async()=>{
  const {game,strategy}=await fixture(),q=game.store.manifest.markers.whiteQueenStart;
  const p=(await strategy.placements(around(q))).find(p=>p.source.includes("50-Move-Rule Gate-START"));
  const c=await strategy.context(game,p);assert.ok(c);
  assert.equal(await strategy.analyze(game,p,{isCurrent:()=>false}),null);
  const review=c.review,id=configurationKey(c.item),signature=review.phaseReviews[id];
  delete review.phaseReviews[id];assert.equal(await strategy.context(game,p),null);
  review.phaseReviews[id]=signature;
  const pawn=c.pieces.find(p=>p[2]==="pawnsB");game.removed.add(c.world(pawn).join());
  assert.equal(await strategy.context(game,p),null);
  const departure=game.store.manifest.overview.components.find(p=>game.store.templates[p[0]].source.includes("Transition Entrance"));
  if(departure) assert.equal(await strategy.context(game,{part:[0,...departure.slice(0,3)],origin:departure.slice(1,3),source:game.store.templates[departure[0]].source}),null);
});

test("a real White deviation is captured legally; stale proposals and Undo never reuse a reply",async()=>{
  const {game,playback,strategy,opponent}=await fixture();
  const q=game.store.manifest.markers.whiteQueenStart;
  let target=null;
  for(const p of await strategy.placements(around(q))) {
    const analysis=await strategy.analyze(game,p);
    for(const [k,square] of analysis?.green??[]) {
      const to=k.split(",").map(Number);
      if(k!==q.join() && square.captures.some(c=>!c.chain) && await game.validatePattern("queensW",q,to,await game.pieceAt(...to))) {target=to;break;}
    }
    if(target)break;
  }
  assert.ok(target);assert.equal((await game.move(q,target)).ok,true);await playback.prepare();assert.ok(playback.paused);
  const proposal=await opponent.propose(game,playback);assert.equal(proposal.ok,true,proposal.reason);
  const version=game.positionVersion;assert.equal((await opponent.play(game,{...proposal,version:version-1})).ok,false);
  assert.equal((await opponent.play(game,proposal)).ok,true);assert.equal(game.history.at(-1).captured,"queensW");
  assert.equal((await opponent.play(game,proposal)).ok,false);
  game.undo();game.undo();playback.sync();assert.equal(playback.paused,null);
  assert.equal((await opponent.propose(game,playback)).ok,false);
});

test("four-state 330,95 to 360,125 executes the approved capture, lazy pipe and receiving component",async()=>{
  const {game,playback,strategy,opponent}=await fixture("Four state machine",false);
  for(let n=0;n<150;n++) {
    if(game.turn==="W" && machineSnapshot(game.store.manifest,game.history).positions[0].join()==="330,95")break;
    const result=await playback.next();assert.equal(result.ok,true,result.message);
  }
  assert.equal((await game.move([330,95],[360,125])).ok,true);await playback.prepare();assert.ok(playback.paused);
  const before=game.snapshot(),history=[...game.history];
  const square=await strategy.at(game,[360,125]);
  const capture=square?.captures.find(c=>c.worldFrom.join()==="359,126");
  assert.ok(capture,"The author's existing pipe policy already approves the pawn capture");
  assert.equal(capture.chain.status,"pipe-handoff");
  const guarded=opponent.guarded;
  opponent.guarded=async()=>{assert.fail("An approved capture must not fall through to unrelated pawn-defense checks");};
  const response=await opponent.propose(game,playback);
  assert.equal(response.ok,true,response.reason);
  opponent.guarded=guarded;
  assert.deepEqual(response.from,[359,126]);assert.deepEqual(response.to,[360,125]);
  assert.deepEqual(game.snapshot(),before);assert.deepEqual(game.history,history);
  assert.equal((await opponent.play(game,response)).ok,true);
  let certificate=opponent.certificates.at(-1),node=certificate.preview.nodes[1],plies=0,receivers=0,contained=false;
  for(;plies<800;plies++) {
    const child=node.children.map(id=>certificate.preview.nodes[id]).find(n=>n.move.piece==="pawnsW");
    const move=child?.move ?? node.handoff;
    if(!move){contained=true;break;}
    const result=await game.move(certificate.context.world(move.from),certificate.context.world(move.to));
    assert.equal(result.ok,true,result.message);
    if(child && !child.children.length && !child.handoff){contained=true;break;}
    const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,`${game.history.at(-1).to}: ${reply.reason}`);
    if(reply.reason.includes("through Transitions/"))receivers++;
    assert.equal((await opponent.play(game,reply)).ok,true);
    certificate=opponent.certificates.at(-1);node=certificate.preview.nodes[reply.node??1];
  }
  assert.ok(plies>33,"The chain continues beyond the finite review window");
  assert.ok(receivers>0,"The chain enters a real receiving component");
  assert.ok(contained,"The complete chain terminates, rather than stopping at another handoff");
});

test("saved S assumption is not a fictitious external queen in the real initial BLACK input block",async()=>{
  const {game,strategy}=await fixture("Simple BLACK_IO");
  const part=game.store.manifest.overview.components.find(p=>game.store.templates[p[0]].source==="State Blocks/Black input gate.txt");
  const placement={part:[0,...part.slice(0,3)],origin:part.slice(1,3),source:game.store.templates[part[0]].source};
  const c=await strategy.context(game,placement);assert.ok(c);
  assert.equal(c.review.configurationGuards[c.item.configurationId],"S");
  assert.equal(c.guards.length,0,"R1 is not yet in position to provide the approved S recapture");
});

test("a real S guard appears at the recorded tempo and disappears if its external approach is blocked",async()=>{
  const {game,strategy,playback}=await fixture("Simple BLACK_IO");
  const part=game.store.manifest.overview.components.find(p=>game.store.templates[p[0]].source==="State Blocks/Black input gate.txt");
  const placement={part:[0,...part.slice(0,3)],origin:part.slice(1,3),source:game.store.templates[part[0]].source};
  let context;
  for(let i=0;i<65;i++) {
    context=await strategy.context(game,placement);
    if(context?.guards.length)break;
    assert.equal((await playback.next()).ok,true);
  }
  assert.ok(context?.guards.length,"The real main line brings the queen onto S");
  const guard=context.guards[0],boundary=context.world(guard.from);
  const block=guard.actualFrom.map((v,i)=>v+Math.sign(boundary[i]-v));
  assert.notDeepEqual(block,boundary);assert.equal(await game.pieceAt(...block),null);
  game.dynamic.set(block.join(),"pawnsW");game.invalidateRays(block,block);
  assert.equal((await strategy.context(game,placement)).guards.length,0);
});

test("a quiet White deviation closes the actual next lock, then uses a real king wait",async()=>{
  const {game,playback,opponent}=await fixture("Simple INC",true,true),q=game.store.manifest.markers.whiteQueenStart;
  assert.equal((await game.move(q,[q[0],q[1]+1])).ok,true);await playback.prepare();
  const closure=await opponent.propose(game,playback);assert.equal(closure.ok,true,closure.reason);assert.match(closure.reason,/Close.*lock/);
  assert.equal((await opponent.play(game,closure)).ok,true);assert.equal(await game.pieceAt(...closure.to),"bishopsB");
  assert.equal((await game.move([q[0],q[1]+1],[q[0],q[1]+2])).ok,true);playback.sync();
  const wait=await opponent.propose(game,playback);assert.equal(wait.ok,true,wait.reason);assert.match(wait.reason,/king/);
  assert.equal(await game.pieceAt(...wait.from),"kingsB");assert.equal((await opponent.play(game,wait)).ok,true);
});

test("Black replies to recorded White moves as well as deviations, without advancing White",async()=>{
  const {game,playback,opponent}=await fixture();
  for(let i=0;i<4;i++) {
    assert.equal((await playback.next()).ok,true);assert.equal(game.turn,"B");
    const expected=playback.choices[0],length=game.history.length;
    const response=await opponent.propose(game,playback);assert.equal(response.ok,true,response.reason);
    assert.deepEqual(response.from,expected.from);assert.deepEqual(response.to,expected.to);
    assert.equal(game.history.length,length);
    assert.equal((await opponent.play(game,response)).ok,true);assert.equal(game.turn,"W");
    assert.equal(game.history.length,length+1);
  }
});

test("INC 154,104 to 172,104 identifies the upper enclosing lock, not the later lower lock",async()=>{
  const {game,playback,opponent}=await fixture();
  assert.equal((await game.move([154,104],[172,104])).ok,true);await playback.prepare();
  assert.deepEqual(await opponent.nextLock(game,playback),{from:[155,124],to:[154,123]});
});

test("50-move gate defenses react to repeated backtracking until the actual draw counter expires",async()=>{
  const {game,playback,strategy,opponent}=await fixture("Simple INC",true,true);
  const instance=playback.active.instance;
  for(let n=0;n<6;n++)assert.equal((await playback.next()).ok,true);
  // Leave the lower bishop at epsilon, then retreat into the right-hand gate.
  // Gamma + epsilon is not a prefix of the authored main line.
  for(let n=0;n<100 && !game.outcome;n++) {
    const label=n%2 ? "2" : "3";
    const q=machineSnapshot(game.store.manifest,game.history).positions[0],to=instance.square(label);
    const result=await game.move(q,to);assert.equal(result.ok,true,`${n}: ${result.message}`);
    await playback.prepare();
    if(game.outcome)break;
    const response=await opponent.propose(game,playback);assert.equal(response.ok,true,`${n}: ${response.reason}`);
    if(n>0)assert.match(response.reason,/50-move gate pawn/);
    assert.equal((await opponent.play(game,response)).ok,true);
    assert.equal(game.halfmoves,game.history.length,"bishop and queen shuffles never reset the draw clock");
  }
  assert.ok(game.outcome);assert.equal(game.outcome.result,"draw");assert.equal(game.halfmoves,100);
  // The reactive defense matcher must not turn off-board edits into permission.
  game.outcome=null;
  const p=(await strategy.placements(around(instance.square("1")))).find(p=>p.source.includes("Gate-START"));
  assert.ok(await strategy.context(game,p,()=>true,{reactiveFifty:true}));
  const pawn=[p.origin[0]+7,p.origin[1]+24];game.removed.add(pawn.join());
  assert.equal(await strategy.context(game,p,()=>true,{reactiveFifty:true}),null);
});

test("JZDEC lock discovery passes equivalent defense orders on both register branches",async()=>{
  for(const value of [0,1]) for(const bishopFirst of [false,true]) {
    const {game,playback,opponent}=await fixture("Simple JZDEC",true,false,value);
    // Test both before the optional defense order and after actually taking
    // the bishop-first alternative, so history reattachment is covered too.
    for(let n=0;n<100;n++) {
      if(!bishopFirst && playback.active.instance.line.branch && playback.active.steps>=2 && game.turn==="W")break;
      if(bishopFirst && playback.choices.some(m=>m.edge.id.endsWith("bishop-first"))) {
        assert.equal((await playback.next(playback.choices.find(m=>m.edge.id.endsWith("bishop-first")).edge.id)).ok,true);break;
      }
      assert.equal((await playback.next()).ok,true);
    }
    const instruction=playback.active.instance;
    assert.equal(instruction.line.branch,value===0?"zero":"nonzero");
    const q=machineSnapshot(game.store.manifest,game.history).positions[0];
    let to;
    for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0],[1,1],[-1,-1],[1,-1],[-1,1]]) {
      const target=[q[0]+dx,q[1]+dy];
      if(!await game.pieceAt(...target) && !playback.choices.some(m=>m.to.join()===target.join()) && await game.validatePattern("queensW",q,target,null)){to=target;break;}
    }
    assert.ok(to);assert.equal((await game.move(q,to)).ok,true);await playback.prepare();assert.ok(playback.paused);
    const before=game.snapshot(),history=[...game.history];
    const lock=await opponent.nextLock(game,playback);
    assert.ok(lock,`value ${value}, bishop-first ${bishopFirst}`);
    const exit=instruction.square("exit-upper-2");
    const expected=game.store.manifest.overview.components.find(p=>game.store.templates[p[0]].source==="Transitions/Bishop Lock.txt" && p[1]+4===exit[0] && p[2]>exit[1]);
    assert.deepEqual(lock,{from:[expected[1]+5,expected[2]+9],to:[expected[1]+4,expected[2]+8]});
    assert.equal((await opponent.wait(game,playback)).ok,true);
    assert.deepEqual(game.snapshot(),before);assert.deepEqual(game.history,history);
  }
});

test("four-state 506,95 to 506,22 advances beyond the crossed incoming lock immediately",async()=>{
  const {game,playback,opponent}=await fixture("Four state machine",false);
  assert.deepEqual(game.store.manifest.markers.whiteQueenStart,[506,95]);
  assert.equal((await game.move([506,95],[506,22])).ok,true);
  const snapshot=game.snapshot(),reply=await opponent.propose(game,playback);
  assert.equal(reply.ok,true,reply.reason);assert.deepEqual(game.snapshot(),snapshot);
  assert.deepEqual(reply.from,[331,55]);assert.deepEqual(reply.to,[330,54]);
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal(await game.pieceAt(507,81),"bishopsB","Do not close the already-passed incoming lock");
  // The queen can reverse through that still-open lock. This time it IS the
  // closure target, including when first crossed only after the deviation.
  assert.equal((await game.move([506,22],[506,95])).ok,true);
  const retreat=await opponent.propose(game,playback);assert.equal(retreat.ok,true,retreat.reason);
  assert.deepEqual(retreat.from,[507,81]);assert.deepEqual(retreat.to,[506,80]);
  assert.equal((await opponent.play(game,retreat)).ok,true);
  game.undo();game.undo();playback.sync();
  assert.deepEqual(await opponent.nextLock(game,playback),{from:[331,55],to:[330,54]});
  game.undo();
  const again=await opponent.propose(game,playback);assert.equal(again.ok,true,again.reason);assert.deepEqual(again.to,reply.to);
});

test("lock routing updates at the first guarded pipe cell, before the closure square, and invalidates cached progress",async()=>{
  const {game,playback,opponent}=await fixture("Four state machine",false);
  const incoming={from:[507,81],to:[506,80]},outgoing={from:[331,55],to:[330,54]};
  // (506,84) is guarded by the pawn at (507,85), well before y=80.
  assert.equal(await game.pieceAt(507,85),"pawnsB");
  assert.equal((await game.move([506,95],[506,85])).ok,true);await playback.prepare();
  const deviation=game.history[0];
  assert.deepEqual(await opponent.nextLock(game,playback),incoming);
  // Exercise the route tracker with legal remote waiting moves; this is not
  // a claim that waiting is the opponent's preferred reply at the first step.
  const king=game.store.manifest.kings.black[0],lower=[king[0],king[1]-1];
  assert.equal((await game.move(king,lower)).ok,true);
  assert.equal((await game.move([506,85],[506,84])).ok,true);playback.sync();
  assert.equal(playback.deviation.move,deviation,"The first deviation/cache anchor has not changed");
  assert.deepEqual(await opponent.nextLock(game,playback),outgoing);
  assert.equal((await game.move(lower,king)).ok,true);
  assert.equal((await game.move([506,84],[506,85])).ok,true);playback.sync();
  assert.deepEqual(await opponent.nextLock(game,playback),incoming,"Reversing off the guarded cell updates immediately too");
  game.undo();game.undo();playback.sync();assert.deepEqual(await opponent.nextLock(game,playback),outgoing);
  game.undo();game.undo();playback.sync();assert.deepEqual(await opponent.nextLock(game,playback),incoming);
});

test("reversing out of the initial clock gate targets the crossed lock without a prior forward traversal",async()=>{
  const {game,playback,opponent}=await fixture("Four state machine",true);
  assert.equal((await game.move([506,83],[506,110])).ok,true);
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,[507,103]);assert.deepEqual(reply.to,[506,102]);
  assert.equal((await opponent.play(game,reply)).ok,true);
  game.undo();const again=await opponent.propose(game,playback);assert.deepEqual(again.to,reply.to);
});

test("retreating through a lock overrides the forward route, including after a cached deviation and Undo",async()=>{
  for(const delayed of [false,true]) {
    const {game,playback,opponent}=await fixture("Simple JZDEC",true,true);
    for(let n=0;n<100;n++) {
      if(playback.active.instance.line.branch && playback.active.steps===2)break;
      assert.equal((await playback.next()).ok,true);
    }
    assert.equal(playback.active.steps,2);
    const entry=game.history.findLast(m=>m.piece==="queensW"),q=entry.to;
    const incoming=game.store.manifest.overview.components.find(p=>game.store.templates[p[0]].source==="Transitions/Bishop Lock.txt" && p[1]+4===q[0] && p[2]+8>q[1] && p[2]+8<entry.from[1]);
    assert.ok(incoming);
    const expected={from:[incoming[1]+5,incoming[2]+9],to:[incoming[1]+4,incoming[2]+8]};
    let from=q,forward;
    if(delayed) {
      from=[q[0],q[1]+1];
      assert.equal((await game.move(q,from)).ok,true);await playback.prepare();
      forward=await opponent.nextLock(game,playback);assert.ok(forward);assert.notDeepEqual(forward,expected);
      const response=await opponent.wait(game,playback);
      assert.equal((await opponent.play(game,{...response,version:game.positionVersion})).ok,true);
    }
    assert.equal((await game.move(from,entry.from)).ok,true);await playback.prepare();assert.ok(playback.paused);
    assert.deepEqual(await opponent.nextLock(game,playback),expected);
    const response=await opponent.wait(game,playback);assert.equal(response.ok,true,response.reason);
    assert.equal((await opponent.play(game,{...response,version:game.positionVersion})).ok,true);
    assert.equal(await game.pieceAt(...expected.to),"bishopsB");
    game.undo();game.undo();playback.sync();
    if(delayed) {
      game.undo();playback.sync();
      assert.deepEqual(await opponent.nextLock(game,playback),forward,"Undo removes the retreat override without reusing its lock");
    } else assert.equal(await opponent.nextLock(game,playback),null);
  }
});

test("a downward retreat through a previously upward-crossed exit lock targets that same lock",async()=>{
  const {game,playback,opponent}=await fixture("Simple JZDEC",true,true);
  const locks=game.store.manifest.overview.components.filter(p=>game.store.templates[p[0]].source==="Transitions/Bishop Lock.txt");
  let crossing,lock;
  for(let n=0;n<180;n++) {
    assert.equal((await playback.next()).ok,true);
    if(game.turn!=="W")continue;
    const m=game.history.findLast(m=>m.piece==="queensW");
    lock=locks.find(p=>m.from[0]===m.to[0] && p[1]+4===m.from[0] && m.from[1]<p[2]+8 && p[2]+8<m.to[1]);
    if(lock){crossing=m;break;}
  }
  assert.ok(crossing);
  assert.equal((await game.move(crossing.to,crossing.from)).ok,true);await playback.prepare();assert.ok(playback.paused);
  assert.deepEqual(await opponent.nextLock(game,playback),{from:[lock[1]+5,lock[2]+9],to:[lock[1]+4,lock[2]+8]});
  const response=await opponent.wait(game,playback);assert.equal(response.ok,true,response.reason);
  assert.equal((await opponent.play(game,{...response,version:game.positionVersion})).ok,true);
});

test("a genuine unresolved WHITE repeat choice still stops lock lookahead",async()=>{
  const {game,playback,opponent}=await fixture("Simple WHITE_IO");
  for(let n=0;n<150 && playback.choices.length!==2;n++)assert.equal((await playback.next()).ok,true);
  assert.ok(playback.choices.some(m=>m.edge.id==="white-repeat"));
  const q=machineSnapshot(game.store.manifest,game.history).positions[0];
  let to;
  for(const [dx,dy] of [[-1,0],[1,0],[0,1],[0,-1],[-1,-1],[1,1],[-1,1],[1,-1]]) {
    const target=[q[0]+dx,q[1]+dy];
    if(!await game.pieceAt(...target) && !playback.choices.some(m=>m.to.join()===target.join()) && await game.validatePattern("queensW",q,target,null)){to=target;break;}
  }
  assert.ok(to);assert.equal((await game.move(q,to)).ok,true);await playback.prepare();assert.ok(playback.paused);
  assert.equal(await opponent.nextLock(game,playback),null);
});

test("certified pawn continuation follows actual White moves and rejects an omitted live alternative",async()=>{
  const bounds={minX:0,minY:0,maxX:7,maxY:7};
  const pieces=[[0,0,"queensW"],[2,2,"pawnsB"],[2,1,"pawnsW"],[3,3,"pawnsB"]];
  const template={source:"test",width:8,height:8,pieces};
  const manifest={bounds,chunkSize:100,maxComponentWidth:8,maxComponentHeight:8,chunks:{"0,0":{file:"in-memory"}},lines:[],registerRays:{},markers:{whiteQueenStart:[0,0],registerQueens:[]},states:[],kings:{black:[]}};
  const game=new SparseGame(new PositionStore(manifest,[template],"",{"0,0":[[0,0,0,0]]}));
  assert.equal((await game.move([0,0],[1,1])).ok,true);
  const current=game.store.visiblePieces(bounds,game.removed,game.dynamic).pieces;
  const capture=classifyQueenCaptures(current,bounds,[1,1],undefined,new Set(),{allowWaiting:false}).get("1,1").captures.find(c=>c.safe);
  assert.ok(capture?.chain);const context={world:p=>p.slice(0,2),pieces:current,ignored:new Set(),guards:[]};
  const preview=new CapturePreview(current,bounds,[1,1],[1,1],capture),opponent=new ReviewedBlackOpponent({});
  assert.equal(await opponent.verifyCertificate(game,preview,context,null,()=>true),true);
  // A Black piece outside the reviewed board can give White an extra capture.
  game.dynamic.set("1,2","rooksB");
  assert.equal(await opponent.verifyCertificate(game,preview,context,null,()=>true),false);
  assert.equal(await opponent.verifyCertificate(game,preview,{...context,approvedPolicy:true},null,()=>true),true,
    "A signed policy asserts coverage; do not re-prove it from an exact snapshot");
  game.removed.add("3,3");
  assert.equal(await opponent.verifyCertificate(game,preview,{...context,approvedPolicy:true},null,()=>true),false,
    "The full prescribed sequence must still be executable, not just its initial capture");
  game.removed.delete("3,3");
  game.dynamic.delete("1,2");
  assert.equal((await opponent.play(game,{ok:true,version:game.positionVersion,from:capture.from,to:[1,1],startCertificate:{preview,context}})).ok,true);
  assert.equal((await game.move([2,1],[2,2])).ok,true);
  const playback={paused:true,deviation:{move:{piece:"queensW"}},sync(){}};
  const response=await opponent.propose(game,playback);assert.equal(response.ok,true,response.reason);assert.deepEqual(response.from,[3,3]);
  assert.equal((await opponent.play(game,response)).ok,true);assert.equal(game.history.at(-1).captured,"pawnsW");
});

test("long pipe discovery uses bounded 33-quantum windows, not all pipe pieces",async()=>{
  const {game,strategy}=await fixture();
  const line=game.store.manifest.lines.find(l=>game.store.templates[l[0]].source==="Misc/Pipe Quantum.txt" && l[5]>=32);
  assert.ok(line);
  const n=Math.floor(line[5]/2),at=[line[1]+n*line[3],line[2]+n*line[4]];
  const windows=(await strategy.placements(around(at))).filter(p=>p.repeat);
  assert.ok(windows.length);assert.ok(windows.every(p=>p.repeat[1]===1));
  let matched=false;
  for(const p of windows) {const c=await strategy.context(game,p);if(c){assert.ok(c.pieces.length<300);matched=true;}}
  assert.ok(matched,"An intact pipe interior matches its reviewed window");
});

test("viewer strategy controls have matching elements and do not replace playback legality",async()=>{
  const ui=await readFile(new URL("../dist/machine-strategy-ui.js",import.meta.url),"utf8"),html=await readFile(new URL("../dist/index.html",import.meta.url),"utf8");
  for(const [,id] of ui.matchAll(/\$\("([^"]+)"\)/g))assert.ok(html.includes(`id="${id}"`),id);
});

test("an ignorable pawn can uncover capture priority without moving the state queen",async()=>{
  const bounds={minX:0,minY:0,maxX:6,maxY:6},pieces=[[0,0,"queensW"],[1,1,"pawnsW"],[2,2,"bishopsB"]];
  const manifest={bounds,chunkSize:100,maxComponentWidth:7,maxComponentHeight:7,chunks:{"0,0":{file:"memory"}},lines:[],registerRays:{},
    markers:{whiteQueenStart:[0,0],registerQueens:[]},states:[],kings:{black:[]},fiftyMoveRule:false};
  const game=new SparseGame(new PositionStore(manifest,[{source:"test",width:7,height:7,pieces}],"",{"0,0":[[0,0,0,0]]}));
  assert.equal((await game.move([1,1],[1,2])).ok,true);
  const live=game.store.visiblePieces(bounds,game.removed,game.dynamic).pieces;
  const context={world:p=>p.slice(0,2),pieces:live,ignored:new Set(["1,2"]),guards:[],approvedPolicy:true};
  const capture=classifyQueenCaptures(live,bounds,[0,0],undefined,context.ignored).get("0,0").captures.find(c=>c.safe);
  assert.ok(capture);
  const strategy={at:async(g,p)=>{assert.deepEqual(p,[0,0]);return {captures:[{...capture,worldFrom:capture.from}],context};},
    preview:()=>new CapturePreview(live,bounds,[0,0],[0,0],capture)};
  const opponent=new ReviewedBlackOpponent(strategy),playback={paused:true,deviation:{move:{piece:"pawnsW"}},sync(){}};
  opponent.safeWait=()=>assert.fail("Do not wait when the ignorable pawn uncovers an approved queen capture");
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,[2,2]);assert.deepEqual(reply.to,[0,0]);
  assert.equal((await opponent.play(game,reply)).ok,true);assert.equal(game.history.at(-1).captured,"queensW");
});

test("impossible approved White branches warn without pruning, but bishop/queen resources only deactivate a policy",async()=>{
  const bounds={minX:0,minY:0,maxX:6,maxY:6},pieces=[[0,0,"queensW"],[0,3,"queensB"],[2,1,"pawnsW"],[3,3,"pawnsB"],[4,0,"pawnsW"]];
  const manifest={bounds,chunkSize:100,maxComponentWidth:7,maxComponentHeight:7,chunks:{"0,0":{file:"memory"}},lines:[],registerRays:{},
    markers:{whiteQueenStart:[0,0],registerQueens:[]},states:[],kings:{black:[]},fiftyMoveRule:false};
  const game=new SparseGame(new PositionStore(manifest,[{source:"test",width:7,height:7,pieces}],"",{"0,0":[[0,0,0,0]]}));
  assert.equal((await game.move([4,0],[4,1])).ok,true);
  const preview={nodes:[{id:0,children:[1]},{id:1,move:{from:[0,3],to:[0,0],piece:"queensB",captured:"queensW"},children:[2]},
    {id:2,move:{from:[2,1],to:[2,2],piece:"pawnsW",captured:null},children:[3]},
    {id:3,move:{from:[3,3],to:[2,2],piece:"pawnsB",captured:"pawnsW"},children:[],endpoint:"contained"}]};
  const context={world:p=>p.slice(0,2),pieces,ignored:new Set(["4,1"]),guards:[],approvedPolicy:true};
  const strategy={placements:async()=>[],isIgnorablePawn:async()=>true,
    at:async()=>({captures:[{worldFrom:[0,3]}],context}),preview:()=>structuredClone(preview)};
  const opponent=new ReviewedBlackOpponent(strategy),playback={paused:true,deviation:{move:{piece:"pawnsW"}},sync(){}};
  opponent.safeWait=async()=>({ok:true,from:[5,5],to:[5,6],reason:"normal waiting priority"});
  game.removed.add("2,1");
  const before=JSON.stringify(preview),reply=await opponent.propose(game,playback);
  assert.equal(reply.ok,false);assert.equal(reply.approvalWarning,true);
  assert.match(reply.reason,/Approved strategy inconsistency.*\(2,1\).*\(2,2\)/);
  assert.equal(JSON.stringify(preview),before,"No recorded branches are changed");
  game.removed.delete("2,1");
  for(const blocker of ["bishopsB","queensB"]) {
    game.dynamic.set("2,2",blocker);game.invalidateRays([2,2],[2,2]);
    const inactive=await opponent.propose(game,playback);
    assert.equal(inactive.ok,true,inactive.reason);assert.equal(inactive.reason,"normal waiting priority");
    assert.equal(opponent.verificationKind,"inactive-resource");
  }
  game.dynamic.delete("2,2");game.removed.add("0,3");
  assert.equal(await opponent.verifyCertificate(game,structuredClone(preview),context,playback,()=>true),false);
  assert.equal(opponent.verificationKind,"inactive-resource","Queen absent from her required square (including X) is not an approval contradiction");
});

test("clock-defense pairings survive unrelated pawn changes but require their own tracked bishop",async()=>{
  const {game,opponent,strategy}=await fixture();
  const pawn=[157,101],guard=[158,100];
  strategy.context=()=>assert.fail("A named defense must not require a whole-component capture snapshot");
  strategy.at=async()=>null;
  game.removed.add("165,103");
  assert.equal(await opponent.pawnGuarded(game,pawn),true);
  game.history.push({piece:"queensW",from:[1,1],to:guard,captured:"bishopsB"});
  assert.equal(await opponent.pawnGuarded(game,pawn),false,"A replacement bishop cannot inherit the original actor's identity");
});
