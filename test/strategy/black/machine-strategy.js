import { bundledMachineUrl } from "../../../tools/construction/node-machine-data.js";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {MachineStrategy,ReviewedBlackOpponent,fiftyDefenses} from "../../../src/strategy/black/machine-strategy.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {findWhiteKingCapture} from "../../../src/chess/king-squares.js";
import {MachinePlayback,clockPawnPosition} from "../../../src/playback/machine-line.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {configurationKey} from "../../../src/review/components/review-configurations.js";
import {classifyQueenCaptures} from "../../../src/review/components/capture-review.js";
import {CapturePreview} from "../../../src/review/components/capture-preview.js";
import {captureOverlayKey,CAPTURE_OVERLAY_FORMAT,compactCaptureClasses} from "../../../src/viewer/capture-overlay-cache.js";
import {applicableDefenseRules,leakSquares,bishopThreatRules,mainLineDefenseRules} from "../../../src/strategy/black/main-line-defense.js";
import {registerWaitCandidates} from "../../../src/strategy/black/register-wait.js";
import {blackInputReservedOffsets,blackInputBlockedOffsets,blackInputDestination,isBlackInputSquare,instructionLines} from "../../../src/playback/instruction-lines.js";
const raw=await readFile(new URL("../../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
const pieces=JSON.parse(await readFile(new URL("../../../src/data/builder-pieces.json",import.meta.url)));
async function fixture(name="inc_state",fiftyMoveRule=true,withHalt=false,registerValue=0) {
  const definition=JSON.parse(await readFile(bundledMachineUrl(name)));
  definition.registers[0][1]=registerValue;
  if(withHalt)definition.states.push({name:"halt-test",instruction:["halt"]});
  const p=await createCustomPosition({...definition,fiftyMoveRule},"test",pieces);
  const game=new SparseGame(new PositionStore(p.manifest,p.templates,"",p.chunks));
  const playback=await MachinePlayback.attach(game);
  const strategy=new MachineStrategy(game.store,raw),opponent=new ReviewedBlackOpponent(strategy);
  return {game,playback,strategy,opponent};
}
const around=p=>({minX:p[0]-22,maxX:p[0]+22,minY:p[1]-22,maxY:p[1]+22});

test("without HALT, an immediate 50-move draw uses a legal same-value R1 wait before lock or guard policy",async()=>{
  const {game,opponent}=await fixture("inc_state",true,false,17);
  game.turn="B";game.halfmoves=99;
  const initial=machineSnapshot(game.store.manifest,game.history);
  opponent.guarded=async()=>{throw Error("A terminal draw needs no later defense");};
  opponent.nextLock=async()=>{throw Error("A terminal draw needs no lock selection");};
  const reply=await opponent.propose(game,{prepare(){throw Error("A terminal draw precedes playback");}});
  assert.equal(reply.ok,true,reply.reason);assert.deepEqual(reply.from,initial.positions[1]);
  assert.match(reply.reason,/draw immediately/);
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.deepEqual(game.outcome,{result:"draw",reason:"fifty-move"});
  assert.deepEqual(machineSnapshot(game.store.manifest,game.history).registers,initial.registers);
});

test("without HALT, close the lock then shuttle R1 between valid same-value residues, including Undo",async()=>{
  const {game,playback,opponent}=await fixture("inc_state",true,false,17);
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
  for(const [name,value] of [["inc_state",2],["jzdec_state",0],["jzdec_state",2],["black_state",0]]) {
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
  const {game,playback,opponent}=await fixture("inc_state",true,true);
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

test("a Black wait tries the next HALT chamber when a knight attacks the first king's landing",async()=>{
  const {game,playback,opponent}=await fixture("four_state_machine",true,true);
  const clockStep=async()=>{
    const from=clockPawnPosition(game.store.manifest,game.history);
    assert.ok((await game.move(from,[from[0],from[1]+1])).ok);
  };
  await clockStep();
  const lock=await opponent.propose(game,playback);
  assert.match(lock.reason,/bishop lock/);
  assert.ok((await opponent.play(game,lock)).ok);
  await clockStep();
  const [first,second]=game.store.manifest.kings.black;
  const guardLanding=async king=>{
    const square=[king[0]+2,king[1]];
    assert.equal(await game.pieceAt(...square),null);
    game.dynamic.set(square.join(),"knightsW");
  };
  await guardLanding(first);
  const next=await opponent.propose(game,playback);
  assert.deepEqual(next.from,second,next.reason);
  assert.ok((await opponent.play(game,next)).ok);
  assert.equal(await findWhiteKingCapture(game),null);
  assert.ok(game.undo());
  await guardLanding(second);
  assert.equal((await opponent.propose(game,playback)).ok,false);
  // The actual 100th quiet halfmove ends the game before White could capture.
  game.halfmoves=99;
  const draw=await opponent.propose(game,playback);
  assert.deepEqual(draw.from,first);
  assert.ok((await opponent.play(game,draw)).ok);
  assert.equal(game.outcome.reason,"fifty-move");
});

test("the forward lock closure needs a position where White cannot immediately take a king",async()=>{
  const {game,playback,opponent}=await fixture("inc_state",true,true);
  const [x,y]=game.store.manifest.kings.black[0];
  game.dynamic.set([x+2,y-1].join(),"knightsW");
  const from=clockPawnPosition(game.store.manifest,game.history);
  assert.ok((await game.move(from,[from[0],from[1]+1])).ok);
  const reply=await opponent.propose(game,playback);
  assert.equal(reply.ok,false);assert.match(reply.reason,/capture a Black king/);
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
  const {game,playback,opponent}=await fixture("four_state_machine",true);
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

test("a quiet enclosed White king move is a pass while the state queen is still alive",async()=>{
  const {game,playback,opponent}=await fixture("four_state_machine",true);
  const start=game.store.manifest.kings.white[0];
  assert.equal((await game.move(start,[start[0],start[1]+1])).ok,true);
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.match(reply.reason,/Close.*bishop lock/);assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal((await game.move([start[0],start[1]+1],[start[0],start[1]+2])).ok,true);
  assert.equal(await opponent.harmlessWhiteMove(game),false,"Leaving the two-square waiting cell is not an automatic pass");
});

test("another White queen in an edited machine has no prescribed reply outside a certificate",async()=>{
  const {game,playback,opponent}=await fixture("inc_state");
  const before=game.snapshot(),from=[-4000,3000],to=[-3999,3000];
  const edited=game.snapshot();edited.dynamic.set(from.join(),"queensW");game.restore(edited);
  assert.ok((await game.move(from,to)).ok);
  assert.deepEqual(machineSnapshot(game.store.manifest,game.history).positions[0],game.store.manifest.markers.whiteQueenStart);
  const reply=await opponent.propose(game,playback);
  assert.equal(reply.ok,false);assert.match(reply.reason,/not covered/);
  game.undo();game.restore(before);
  const queen=game.store.manifest.markers.whiteQueenStart;
  assert.ok((await game.move(queen,[queen[0],queen[1]+1])).ok);
  assert.ok((await opponent.propose(game,playback)).ok);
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

test("a signed intervening pawn capture can remove the Black defender of a later certified branch",async()=>{
  const bounds={minX:0,minY:0,maxX:9,maxY:9};
  const pieces=[[0,0,"queensW"],[2,2,"pawnsB"],[2,1,"pawnsW"],[3,3,"pawnsB"],[4,2,"pawnsW"],[8,6,"kingsB"]];
  const manifest={bounds,chunkSize:100,maxComponentWidth:10,maxComponentHeight:10,chunks:{"0,0":{file:"memory"}},
    lines:[],registerRays:{},markers:{whiteQueenStart:[0,0],registerQueens:[[20,1]]},states:[],kings:{white:[],black:[[8,6]]}};
  const game=new SparseGame(new PositionStore(manifest,[{source:"test",width:10,height:10,pieces}],"",{"0,0":[[0,0,0,0]]}));
  game.dynamic.set("20,1","queensB");
  assert.ok((await game.move([0,0],[1,1])).ok);
  const local=game.store.visiblePieces(bounds,game.removed,game.dynamic).pieces;
  const context={world:p=>p.slice(0,2),pieces:local,ignored:new Set(["4,2"]),guards:[],approvedPolicy:true};
  const capture=classifyQueenCaptures(local,bounds,[1,1],undefined,context.ignored,{allowWaiting:false})
    .get("1,1").captures.find(c=>c.safe);
  assert.ok(capture);
  const preview=new CapturePreview(local,bounds,[1,1],[1,1],capture);
  const opponent=new ReviewedBlackOpponent({}),playback={paused:true,deviation:{move:{piece:"queensW"}},sync(){}};
  opponent.wait=async()=>({ok:true,from:[8,6],to:[8,7],reason:"Enclosed king wait."});
  opponent.waitWithRegister=()=>assert.fail("A failed wait by the original Black king gives no permission to move R1");
  assert.ok(await opponent.verifyCertificate(game,preview,context,playback,()=>true));
  assert.ok((await opponent.play(game,{ok:true,version:game.positionVersion,from:capture.from,to:[1,1],startCertificate:{preview,context}})).ok);
  assert.ok((await game.move([4,2],[3,3])).ok);
  const stopped=await opponent.propose(game,playback);
  assert.equal(stopped.ok,false,"The signed branch's prospective Black pawn has already been captured");
  assert.match(stopped.reason,/certified|refutation/i);
  game.undo();
  assert.ok((await game.move([2,1],[2,2])).ok);
  const restored=await opponent.propose(game,playback);
  assert.ok((await opponent.play(game,restored)).ok,restored.reason);
  assert.equal(game.history.at(-1).captured,"pawnsW");
});

test("the four-state pawn refutation reserves the lock bishop through an intervening White king shuttle",async()=>{
  const {game,playback,opponent}=await fixture("four_state_machine",false);
  for(let n=0;n<80;n++)assert.ok((await playback.next()).ok);
  const playWhite=async(from,to)=>assert.ok((await game.move(from,to)).ok,`${from} → ${to}`);
  const playBlack=async()=>{
    const reply=await opponent.propose(game,playback);
    assert.ok((await opponent.play(game,reply)).ok,reply.reason);
    return game.history.at(-1);
  };
  await playWhite([770,96],[770,75]);
  assert.equal((await playBlack()).captured,"queensW");
  await playWhite([25,13],[25,14]);
  // An inspection superseded while checking the usual lock must not select
  // or commit a spare king resource on the abandoned request.
  const before=game.snapshot(),guarded=opponent.guarded;
  let current=true;
  opponent.guarded=async()=>{current=false;return true;};
  const cancelled=await opponent.propose(game,playback,{isCurrent:()=>current});
  assert.equal(cancelled.cancelled,true);assert.deepEqual(game.snapshot(),before);
  opponent.guarded=guarded;
  assert.equal((await playBlack()).piece,"kingsB");
  for(const [from,to,blackFrom,blackTo] of [
    [[771,74],[770,75],[771,73],[770,72]],
    [[770,75],[770,76],[771,77],[770,76]],
    [[771,76],[771,77],[772,78],[771,77]],
    [[772,77],[772,78],[773,79],[772,78]],
  ]) {
    await playWhite(from,to);
    const black=await playBlack();
    assert.deepEqual(black.from,blackFrom);assert.deepEqual(black.to,blackTo);
  }
  await playWhite([773,78],[773,79]);
  const complete=await opponent.propose(game,playback);
  assert.ok(complete.ok,complete.reason);assert.match(complete.reason,/refutation is complete/);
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

test("single-square capture checks stay single-square when an external register guard is added",()=>{
  const pieces=[[2,2,"queensW"]],bounds={minX:0,minY:0,maxX:4,maxY:4};
  const guard={name:"test",from:[-1,2],direction:[1,0]},options={externalGuards:[guard]};
  const full=classifyQueenCaptures(pieces,bounds,[2,2],new Map(),new Set(),options);
  const single=classifyQueenCaptures(pieces,bounds,[2,2],new Map(),new Set(),options,{target:"2,2"});
  assert.ok(full.size>1);assert.equal(single.size,1);assert.deepEqual(single.get("2,2"),full.get("2,2"));
});

test("authored register tempos dispatch directly, including JZDEC's preparatory guards and BLACK's input prompt",async()=>{
  const checked=new Set();
  for(const [name,value] of [["inc_state",0],["jzdec_state",0],["jzdec_state",1],["black_state",0]]) {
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
  const {game,playback,opponent}=await fixture("black_state",false);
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

test("a paused BLACK instruction accepts a chosen or manually matched S square exactly once",async()=>{
  const {game,playback,opponent}=await fixture("black_state",true);
  for(let n=0;n<100 && playback.choices[0]?.edge.to!=="9";n++)assert.ok((await playback.next()).ok);
  const forcing=playback.choices[0];assert.equal(forcing.edge.to,"9");
  const intermediate=forcing.from.map((n,i)=>n+Math.sign(forcing.to[i]-n));
  assert.ok((await game.move(forcing.from,intermediate)).ok);
  const lock=await opponent.propose(game,playback);assert.match(lock.reason,/bishop lock/);
  assert.ok((await opponent.play(game,lock)).ok);
  assert.ok((await game.move(intermediate,forcing.to)).ok);
  const before=game.snapshot(),request=await opponent.propose(game,playback);
  assert.ok(playback.paused);assert.equal(request.input,true);assert.equal(request.ok,false);
  for(const input of [null,{value:""},{value:"-1"},{value:1.5},{value:"9007199254740991"},
    {value:1,squareOffset:blackInputReservedOffsets(game.store.manifest)[0]}, {to:request.blackInput.from}])
    assert.equal((await opponent.resolveInput(game,request,input)).ok,false,JSON.stringify(input));
  const selected=await opponent.resolveInput(game,request,{value:"13",squareOffset:3});
  assert.equal(selected.ok,true,selected.reason);
  assert.deepEqual(await opponent.resolveInput(game,request,{to:selected.to}),selected);
  assert.deepEqual(game.snapshot(),before);
  assert.equal((await opponent.resolveInput(game,request,{to:selected.to},{isCurrent:()=>false})).cancelled,true);
  const blocked=game.snapshot();blocked.dynamic.set(selected.to.join(),"pawnsB");game.restore(blocked);
  assert.equal((await opponent.resolveInput(game,request,{to:selected.to})).cancelled,true);
  const afterEdit=await opponent.propose(game,playback);
  assert.match((await opponent.resolveInput(game,afterEdit,{to:selected.to})).reason,/empty destination/);
  game.restore(before);
  const fresh=await opponent.propose(game,playback),move=await opponent.resolveInput(game,fresh,{to:selected.to});
  assert.ok((await opponent.play(game,move)).ok);
  const pawn=clockPawnPosition(game.store.manifest,game.history);
  assert.ok((await game.move(pawn,[pawn[0],pawn[1]+1])).ok);
  const later=await opponent.propose(game,playback);
  assert.equal(later.input,undefined,"Staying on the cue cannot request Black's input twice");
  assert.ok(later.ok,later.reason);assert.ok((await opponent.play(game,later)).ok);
  game.undo();game.undo();game.undo();
  assert.deepEqual((await opponent.propose(game,playback)).blackInput.from,request.blackInput.from);
});

test("two BLACK instructions take input, guard X and return to R1 on each state's own S diagonal",async()=>{
  const definition={name:"Two BLACK inputs",registers:[["0",0],["1",0],["2",0]],start:"first",fiftyMoveRule:false,
    states:[{name:"first",instruction:["readblack",["second"]]},{name:"second",instruction:["readblack",["first"]]}]};
  const p=await createCustomPosition(definition,"two-inputs",pieces),store=new PositionStore(p.manifest,p.templates,"",p.chunks);
  const instances=instructionLines(p.manifest,p.templates).filter(i=>i.line.id==="black-input-traversal");
  const strategy=new MachineStrategy(store,raw);
  const values=[13,7];
  for(const instance of instances) {
    const state=instance.state[0],other=instances.find(i=>i!==instance),xSquare=instance.square("X");
    const ownRay=p.manifest.registerRays.S.find(ray=>ray[5]===state);
    assert.deepEqual(ownRay.slice(0,2),xSquare);
    const base=blackInputDestination(instance,0),selected={value:values[state],squareOffset:3};
    const landing=blackInputDestination(instance,selected);
    assert.ok(p.manifest.markers.inputSquares.some(mark=>mark.join()===base.join()));
    assert.deepEqual(landing,base.map((n,i)=>n+(40*values[state]+3)*ownRay[2+i]));
    assert.ok(isBlackInputSquare(instance,landing));assert.equal(isBlackInputSquare(other,landing),false);
    const game=new SparseGame(store),line=await MachinePlayback.attach(game),opponent=new ReviewedBlackOpponent(strategy);
    for(let ply=0;ply<180;ply++) {
      const edge=line.choices[0]?.edge;
      if(line.active.instance===instance && edge?.to==="9")break;
      const move=await line.next(null,line.needsInput?{value:13,squareOffset:3}:null);assert.ok(move.ok,move.message);
      if(edge?.to?.ray==="R")assert.equal(machineSnapshot(p.manifest,game.history).registers[0],13);
    }
    const forcing=line.choices[0];assert.equal(line.active.instance,instance);assert.equal(forcing.edge.to,"9");
    const intermediate=forcing.from.map((n,i)=>n+Math.sign(forcing.to[i]-n));
    assert.ok((await game.move(forcing.from,intermediate)).ok);
    const lock=await opponent.propose(game,line);assert.ok(lock.ok,lock.reason);assert.ok((await opponent.play(game,lock)).ok);
    assert.ok((await game.move(intermediate,forcing.to)).ok);
    const request=await opponent.propose(game,line);assert.ok(request.blackInput,request.reason);
    assert.deepEqual(request.blackInput.from,xSquare);
    const foreign=blackInputDestination(other,selected);
    assert.equal((await opponent.resolveInput(game,request,{to:foreign})).ok,false);
    const response=await opponent.resolveInput(game,request,selected);assert.equal(response.ok,true,response.reason);
    const fork=new SparseGame(store);
    for(const move of game.history)assert.ok(fork.recordedMove(move.from,move.to,move.piece,move.captured).ok);
    assert.equal(fork.positionVersion,game.positionVersion);
    assert.equal((await opponent.play(fork,{...response})).ok,false,"A resolved numerical reply belongs to its own board");
    assert.deepEqual(response.to,landing);assert.ok((await opponent.play(game,response)).ok);
  }
});

for(const value of [0,1])test(`JZDEC's dual-gate defense follows the recorded ${value?"nonzero":"zero"} branch, not the other legal bishop`,async()=>{
  const {game,playback,opponent}=await fixture("jzdec_state",false,false,value);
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

test("the Black defense keeps the physical JZDEC entry value through decrement, re-entry and Undo",async()=>{
  const {game,playback}=await fixture("jzdec_state",true,true,1);
  // Examine the same physical track with and without the recorded chapter.
  // The public responder integration exercises an actual earlier deviation.
  const paused={instructions:playback.instructions,paused:true,deviation:{index:0},chapters:[]};
  const branches=p=>new Set(applicableDefenseRules(p,game).map(r=>r.instance.line.branch).filter(Boolean));
  let decremented=0,revisited=false;
  for(let n=0;n<250&&!revisited;n++){
    const choice=playback.choices[0],line=playback.active.instance.line;
    const result=await playback.next();assert.ok(result.ok,result.message);
    if(line.branch==="nonzero"&&choice.edge.to?.ray==="R"){
      decremented=game.history.length;
      assert.equal(machineSnapshot(game.store.manifest,game.history).registers[0],0);
      assert.deepEqual(branches(paused),new Set(["nonzero"]));
      assert.deepEqual(branches(playback),branches(paused));
      // With no observed entry and no recorded chapter only the live value is known.
      assert.deepEqual(branches({...paused,deviation:{index:decremented-1}}),new Set(["zero"]));
    }
    if(decremented&&line.branch==="zero"&&choice.edge.to===line.firstSquare){
      assert.deepEqual(branches(paused),new Set(["zero"]));
      // Disturb the register while the queen is inside. A local return onto
      // the first marked square must not be mistaken for a fresh visit.
      const manifest=game.store.manifest,q=choice.to,inside=[q[0],q[1]+1],king=manifest.kings.black[0];
      const r1=machineSnapshot(manifest,game.history).positions[1],one=manifest.markers.registerSquaresByRegister[0][1];
      for(const [from,to] of [[r1,one],[q,inside],[king,[king[0],king[1]-1]],[inside,q]]){
        const moved=await game.move(from,to);assert.ok(moved.ok,moved.message);
      }
      assert.equal(machineSnapshot(manifest,game.history).registers[0],1);
      assert.deepEqual(branches(paused),new Set(["zero"]));
      revisited=true;
    }
  }
  assert.ok(decremented&&revisited,"The physical line revisits the same JZDEC with its new value.");
  while(game.history.length>decremented)game.undo();
  assert.deepEqual(branches(paused),new Set(["nonzero"]));
});

for(const side of ["L","R"])test(`guarding register queen accepts a sacrifice at the Pipe-${side} leak, with a real preview and no new review`,async()=>{
  const {game,playback,strategy,opponent}=await fixture("inc_state",false);
  const leaks=leakSquares(game.store).filter(l=>l.source.includes(`pipe_${side.toLowerCase()}`));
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
  game.dynamic.set(chosen.point.join(),"pawnsW");
  assert.equal(await strategy.at(game,chosen.point),null,"A guarded leak cannot receive the queen on a White pawn");
  game.dynamic.delete(chosen.point.join());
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

test("capture queries reuse a completed worker and retire failed or cancelled searches",async t=>{
  const {game,strategy}=await fixture(),q=game.store.manifest.markers.whiteQueenStart;
  const placement=(await strategy.placements(around(q))).find(p=>p.source.includes("fifty_move_rule_gate_start"));
  const expected=await strategy.analyze(game,placement);
  const target=[...expected.green.keys()][0];
  const previous=globalThis.Worker,workers=[];
  t.after(()=>{if(previous===undefined)delete globalThis.Worker;else globalThis.Worker=previous;});
  let mode="normal",current=true;
  globalThis.Worker=class {
    constructor(){workers.push(this);}
    postMessage(data){
      if(mode==="fail")throw Error("Cannot send");
      queueMicrotask(()=>{
        if(mode==="cancel")current=false;
        if(mode==="unreadable")this.onmessageerror();
        else this.onmessage({data:{classes:classifyQueenCaptures(...data)}});
      });
    }
    terminate(){this.terminated=true;}
  };
  const query=kind=>{
    strategy.detailCache.clear();mode=kind;current=true;
    return strategy.analyze(game,placement,{target:target.split(",").map(Number),isCurrent:()=>current});
  };
  for(let i=0;i<2;i++)assert.ok((await query("normal")).green.has(target));
  assert.equal(workers.length,1);
  assert.equal(workers[0].onmessage,null);
  assert.equal(await query("cancel"),null);
  assert.ok(workers[0].terminated);
  await assert.rejects(query("fail"),/Cannot send/);
  assert.ok(workers[1].terminated);
  await assert.rejects(query("unreadable"),/capture/i);
  assert.ok(workers[2].terminated);
});

test("compiled overlay equals full classification, survives quiet queen moves, and never starts a search worker",async()=>{
  const {game,strategy}=await fixture(),q=game.store.manifest.markers.whiteQueenStart;
  const placement=(await strategy.placements(around(q))).find(p=>p.source.includes("fifty_move_rule_gate_start"));
  const full=await strategy.analyze(game,placement),key=await captureOverlayKey(full);
  const classes=new Map([...full.green.values()].map(square=>[square.target.join(),square]));
  const cache={format:"minsky-capture-overlay/v1",entries:{[key]:compactCaptureClasses(classes,new Map())}};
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

test("revisiting a signed component after a move and Undo reuses its geometry while checking the live board",async()=>{
  const {game,strategy}=await fixture(),queen=game.store.manifest.markers.whiteQueenStart;
  const placement=(await strategy.placements(around(queen))).find(p=>p.source.includes("fifty_move_rule_gate_start"));
  const cat=await strategy.catalogue(strategy.entriesFor(placement.source)[0]);
  const piece=cat.geometry.pieces[0];
  let geometryReads=0;
  Object.defineProperty(cat.geometry.pieces,0,{get(){geometryReads++;return piece;}});
  const original=await strategy.context(game,placement);
  assert.equal(original.cat,cat);
  const initialReads=geometryReads;
  assert.ok(initialReads>0);
  const destination=[queen[0],queen[1]+1];
  assert.ok((await game.move(queen,destination)).ok);
  assert.deepEqual((await strategy.context(game,placement)).probe,original.local(destination));
  assert.ok(game.undo());
  const restored=await strategy.context(game,placement);
  assert.deepEqual(restored.probe,original.probe);
  assert.equal(restored.item.id,original.item.id);
  assert.equal(geometryReads,initialReads,"Only the live position and the signed arrangement need checking again");
});

test("packaged overlay covers real clock-gate, JZDEC and BLACK-input arrangements without online searches",async()=>{
  const cache=JSON.parse(await readFile(new URL("../../../src/data/reviews/capture-redesign-overlay.json",import.meta.url),"utf8"));
  assert.equal(cache.format,CAPTURE_OVERLAY_FORMAT);assert.ok(Object.keys(cache.entries).length>=130);
  const Worker=globalThis.Worker,checked=new Set();
  globalThis.Worker=class {constructor(){assert.fail("A packaged, unchanged arrangement must not start a search worker");}};
  try {
    for(const [name,fifty,value,source] of [
      ["inc_state",true,0,"transitions/fifty_move_rule_gate_start.txt"],
      ["jzdec_state",false,0,"state_blocks/jz.txt"],
      ["jzdec_state",false,1,"state_blocks/jz.txt"],
      ["black_state",false,0,"state_blocks/black_input_gate.txt"],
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

async function pipeFixture(dx,length=1_000_000_000,crossing=false) {
  const original=(await fixture()).game.store;
  const id=original.templates.findIndex(t=>t.source==="transitions/diagonal_pipe_quantum.txt");
  const x=crossing && dx<0?244:0,start=[x-dx,-1],crossingId=original.templates.findIndex(t=>t.source==="transitions/crossing.txt");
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

async function fourStateEntrance() {
  const position=await fixture("four_state_machine",false),{playback}=position;
  playback.whiteIterations=1;
  for(let i=0;i<216;i++)assert.ok((await playback.next(null,playback.needsInput?0:null)).ok);
  return position;
}

test("the entrance takes the state queen on the first pipe square and answers the freed pawn",async()=>{
  const {game,playback,strategy,opponent}=await fourStateEntrance();
  const target=[132,111],from=[131,112];
  assert.ok((await game.move([110,89],target)).ok);
  const before=game.snapshot(),proposal=await opponent.propose(game,playback);
  assert.deepEqual(game.snapshot(),before);
  assert.deepEqual(proposal.from,from,proposal.reason);
  assert.deepEqual(proposal.to,target);
  assert.ok(proposal.startCertificate.preview.nodes[1].handoff);
  assert.ok((await opponent.play(game,proposal)).ok);
  assert.equal(game.history.at(-1).captured,"queensW");
  assert.ok((await game.move([131,111],from)).ok);
  const reply=await opponent.propose(game,playback);
  assert.deepEqual(reply.from,[132,113],reply.reason);
  assert.deepEqual(reply.to,from);
  assert.ok((await opponent.play(game,reply)).ok);
  for(let i=0;i<3;i++)game.undo();
  assert.deepEqual(game.snapshot(),before);
  assert.equal((await opponent.play(game,proposal)).ok,false);
  assert.deepEqual((await opponent.propose(game,playback)).from,from);
  game.removed.add("133,114");
  const blocked=await opponent.propose(game,playback);
  assert.equal(blocked.ok,false);
  assert.match(blocked.reason,/outgoing pipe collar/);
  game.removed.delete("133,114");
  const {review}=proposal.startCertificate.context;
  review.phaseReviews={};
  assert.equal(await strategy.at(game,target),null,"A pipe review cannot replace the unsigned entrance");
});

test("the final pipe advance into a turn can be one file outside its review board",async()=>{
  const {game,playback,opponent}=await fourStateEntrance();
  assert.ok((await game.move([110,89],[284,263])).ok);
  for(const [from,to] of [[[283,264],[284,263]],[[284,265],[283,264]],[[285,266],[284,265]]]) {
    const reply=await opponent.propose(game,playback);
    assert.deepEqual(reply.from,from,reply.reason);
    assert.deepEqual(reply.to,to);
    assert.ok((await opponent.play(game,reply)).ok);
    if(from[0]<285)assert.ok((await game.move([from[0],from[1]-1],from)).ok);
    else {
      const {preview,context}=reply.startCertificate;
      assert.equal(context.placement.source,"transitions/diagonal_turn_r.txt");
      assert.equal(context.local(to)[0],-1);
      for(const node of preview.nodes)preview.goTo(node.id);
    }
  }
});

test("a missing receiver pawn cannot silently shorten a signed capture sequence",async()=>{
  const {game,playback,opponent}=await fourStateEntrance();
  assert.ok((await game.move([110,89],[285,264])).ok);
  game.removed.add("285,265");
  const reply=await opponent.propose(game,playback);
  assert.equal(reply.ok,false);
  assert.match(reply.reason,/285,265/);
});

test("an excluded crossing sacrifice at four-state step 157 closes the bishop lock",async()=>{
  const {game,playback,strategy,opponent}=await fixture("four_state_machine",false);
  for(let i=0;i<156;i++) {
    const result=await playback.next(null,playback.needsInput?0:null);
    assert.equal(result.ok,true,result.message);
  }
  const from=machineSnapshot(game.store.manifest,game.history).positions[0],target=[416,261];
  assert.deepEqual(from,[456,301]);
  assert.equal((await game.move(from,target)).ok,true);
  assert.equal(game.history.length,157);
  assert.ok(await strategy.at(game,target)===null,"An excluded crossing square cannot inherit a pipe approval");
  const before=game.snapshot(),reply=await opponent.propose(game,playback);
  assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,[243,73]);assert.deepEqual(reply.to,[242,72]);
  assert.match(reply.reason,/Close the next bishop lock/);
  assert.deepEqual(game.snapshot(),before,"Choosing the response must not modify the game");
  assert.equal((await opponent.play(game,reply)).ok,true);
  game.undo();
  assert.equal((await opponent.play(game,reply)).ok,false,"Undo invalidates the earlier response");
  const again=await opponent.propose(game,playback);
  assert.equal(again.ok,true,again.reason);assert.deepEqual(again.to,reply.to);
});

for(const dx of [-1,1])test(`${dx<0?"NW":"NE"} pipe overlays exclude crossing squares while keeping adjacent pipe captures`,async()=>{
  const {game,strategy}=await pipeFixture(dx,1_000_000_000,true);
  strategy.useOverlay(JSON.parse(await readFile(new URL("../../../src/data/reviews/capture-redesign-overlay.json",import.meta.url))));
  // Discover from outside the crossing. The cached 33-quantum window still
  // extends into it, so masking only the discovery viewport is insufficient.
  const point=dx<0?[145,99]:[99,99],bounds={minX:point[0],maxX:point[0],minY:point[1],maxY:point[1]};
  const placement=(await strategy.placements(bounds)).find(p=>p.repeat?.[0]===dx);
  assert.ok(placement);
  const first=await strategy.analyze(game,placement,{overlay:true});
  assert.ok(first?.green.size,"Keep captures on the adjacent real pipe");
  const crossing=game.store.templates.find(t=>t.source==="transitions/crossing.txt");
  for(const [key,square] of first.green) {
    const [x,y]=key.split(",").map(Number);
    assert.ok(x<100 || x>=100+crossing.width || y<100 || y>=100+crossing.height,
      `Generic pipe policy leaked into the crossing at (${key})`);
    for(const capture of square.captures) {
      const [cx,cy]=capture.worldFrom;
      assert.ok(cx<100 || cx>=100+crossing.width || cy<100 || cy>=100+crossing.height,
        `Generic pipe policy borrowed a crossing pawn at (${capture.worldFrom})`);
    }
  }
  const cached=await strategy.analyze(game,placement,{overlay:true});
  assert.deepEqual([...cached.green.keys()],[...first.green.keys()],"Cached classes retain the component mask");
});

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
    if(reply.startCertificate?.context.placement?.source==="transitions/crossing.txt")entered=true;
    assert.equal((await opponent.play(game,reply)).ok,true);
    cert=opponent.certificates.at(-1);node=cert.preview.nodes[reply.node??1];
  }
  assert.ok(entered);
});

for(const dx of [-1,1])test(`${dx<0?"NW":"NE"} capture beside a crossing hands off before using any component pawn`,async()=>{
  const {game,playback,strategy,opponent}=await pipeFixture(dx,1_000_000_000,true);
  game.undo();
  const target=dx<0?[145,99]:[99,99];
  assert.equal((await game.move(game.store.manifest.markers.whiteQueenStart,target)).ok,true);
  playback.deviation.move=game.history[0];
  opponent.wait=async probe=>await probe.pieceAt(999,999)==="kingsB"
    ? {ok:true,from:[999,999],to:[999,1000]} : {ok:true,from:[999,1000],to:[999,999]};
  const component=[0,game.store.templates.findIndex(t=>t.source==="transitions/crossing.txt"),100,100];
  const owned=p=>game.store.componentContainsPoint([component],...p);
  // This target is outside, but its only pipe capturer belongs to the crossing.
  assert.equal(await strategy.at(game,dx<0?[144,102]:[99,101]),null);
  const square=await strategy.at(game,target);assert.ok(square);
  const preview=strategy.preview(square);
  assert.ok(preview.nodes.some(n=>n.handoff));
  for(const node of preview.nodes)if(node.move) {
    assert.ok(!owned(square.context.world(node.move.from)) && !owned(square.context.world(node.move.to)),
      "Even the finite preview must stop before borrowing a component pawn");
    preview.goTo(node.id);
  }
  let reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.equal((await opponent.play(game,reply)).ok,true);
  let entered=false;
  for(let i=0;i<5;i++) {
    const cert=opponent.certificates.at(-1),node=cert.preview.nodes[reply.node??1];
    const move=node.handoff??node.children.map(id=>cert.preview.nodes[id].move).find(m=>m.piece==="pawnsW");
    assert.ok(move);
    assert.equal((await game.move(cert.context.world(move.from),cert.context.world(move.to))).ok,true);
    reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
    if(owned(reply.from) || owned(reply.to)) {
      assert.equal(reply.startCertificate?.context.placement.source,"transitions/crossing.txt");
      entered=true;
    }
    assert.equal((await opponent.play(game,reply)).ok,true);
    if(entered)break;
  }
  assert.ok(entered,"The nearby approved sacrifice still reaches the reviewed component continuation");
});

for(const dx of [-1,1])test(`the crossing's approved ${dx<0?"NW":"NE"} exit continues onto its outgoing pipe`,async()=>{
  const {game,playback,opponent}=await pipeFixture(dx,1_000_000_000,true);
  game.undo();
  assert.equal((await game.move(game.store.manifest.markers.whiteQueenStart,dx<0?[102,142]:[142,142])).ok,true);
  playback.deviation.move=game.history[0];
  let reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.equal(reply.startCertificate.context.placement.source,"transitions/crossing.txt");
  assert.equal((await opponent.play(game,reply)).ok,true);
  let exited=false,continued=0;
  for(let i=0;i<7;i++) {
    const cert=opponent.certificates.at(-1),node=cert.preview.nodes[reply.node??1];
    const move=node.handoff??node.children.map(id=>cert.preview.nodes[id].move).find(m=>m.piece==="pawnsW");
    assert.ok(move);
    assert.equal((await game.move(cert.context.world(move.from),cert.context.world(move.to))).ok,true);
    const before=game.snapshot();reply=await opponent.propose(game,playback);
    assert.equal(reply.ok,true,reply.reason);assert.deepEqual(game.snapshot(),before);
    if(node.handoff) {
      assert.match(reply.reason,/Recapture with the next pipe pawn/);
      if(cert.context.placement?.source==="transitions/crossing.txt")exited=true;
      else continued++;
    }
    assert.equal((await opponent.play(game,reply)).ok,true);
  }
  assert.ok(exited && continued>=2,"The authored exit hands off to the unbounded real pipe");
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
    const p=(await strategy.placements(around(q))).find(p=>p.source.includes("fifty_move_rule_gate_start"));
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

test("missing approvals and changed exact layouts fail closed; current entrances are approved",async()=>{
  const {game,strategy}=await fixture(),q=game.store.manifest.markers.whiteQueenStart;
  const p=(await strategy.placements(around(q))).find(p=>p.source.includes("fifty_move_rule_gate_start"));
  const c=await strategy.context(game,p);assert.ok(c);
  assert.equal(await strategy.analyze(game,p,{isCurrent:()=>false}),null);
  const review=c.review,id=configurationKey(c.item),signature=review.phaseReviews[id];
  delete review.phaseReviews[id];
  const equivalent=await strategy.context(game,p);assert.ok(equivalent,"The equivalent ordinary gate has its own signed approval");
  const otherId=configurationKey(equivalent.item),otherSignature=equivalent.review.phaseReviews[otherId];
  delete equivalent.review.phaseReviews[otherId];assert.ok(!await strategy.context(game,p),"Without either signature the policy remains unapproved");
  review.phaseReviews[id]=signature;equivalent.review.phaseReviews[otherId]=otherSignature;
  const pawn=c.pieces.find(p=>p[2]==="pawnsB");game.removed.add(c.world(pawn).join());
  assert.equal(await strategy.context(game,p),null);
  const departure=game.store.manifest.overview.components.find(p=>game.store.templates[p[0]].source.includes("transition_entrance"));
  assert.ok(departure);
  const entrance={part:[0,...departure.slice(0,3)],origin:departure.slice(1,3),source:game.store.templates[departure[0]].source};
  const approved=await strategy.context(game,entrance);assert.ok(approved,"The redesigned entrance now has a signed review");
  delete approved.review.phaseReviews[configurationKey(approved.item)];
  assert.equal(await strategy.context(game,entrance),null,"Revoking the entrance's signature still rejects it");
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

test("START reuses an ordinary gate's signed arrangement missing from its initial playback tail",async()=>{
  const {game,playback,strategy}=await fixture(),instance=playback.active.instance;
  const p=(await strategy.placements(around(instance.square("1")))).find(p=>p.source.endsWith("gate_start.txt"));
  const initial=await strategy.context(game,p);assert.equal(initial.cat.bindingId,"fifty-start");
  const q=instance.square("1");assert.equal((await game.move(q,[q[0],q[1]+1])).ok,true);
  assert.equal((await game.move(instance.square("gamma"),instance.square("delta"))).ok,true);
  // Alpha + delta + zeta occurs on the ordinary line before the pawn reset,
  // but never in START's shortened first-traversal catalogue.
  const context=await strategy.context(game,p);assert.ok(context);assert.equal(context.cat.bindingId,"fifty-gate");
  assert.equal(context.approvedPolicy,true);
  const analysis=await strategy.analyze(game,p);assert.ok(analysis?.green.size>0,"Existing signed captures remain available in START");
  const id=configurationKey(context.item),signature=context.review.phaseReviews[id];
  delete context.review.phaseReviews[id];assert.ok(!await strategy.context(game,p),"Equivalence cannot invent a missing approval");
  context.review.phaseReviews[id]=signature;
  game.undo();assert.equal((await strategy.context(game,p)).cat.bindingId,"fifty-start","Undo prefers START's own signed arrangement again");
});

test("clock-template approval sharing requires exact geometry equivalence",async()=>{
  const {game,strategy}=await fixture();assert.equal(strategy.equivalentFifty,true);
  const templates=game.store.templates.map(t=>t.source.endsWith("gate_start.txt")
    ? {...t,pieces:t.pieces.filter(([x,y])=>x!==7 || y!==23)} : t);
  const changed=new MachineStrategy({...game.store,templates},raw);
  assert.equal(changed.equivalentFifty,false);
  assert.ok(changed.entriesFor("transitions/fifty_move_rule_gate_start.txt").every(e=>e.binding?.id==="fifty-start"));
});

test("saved S assumption is not a fictitious external queen in the real initial BLACK input block",async()=>{
  const {game,strategy}=await fixture("black_state");
  const part=game.store.manifest.overview.components.find(p=>game.store.templates[p[0]].source==="state_blocks/black_input_gate.txt");
  const placement={part:[0,...part.slice(0,3)],origin:part.slice(1,3),source:game.store.templates[part[0]].source};
  const c=await strategy.context(game,placement);assert.ok(c);
  assert.equal(c.review.configurationGuards[c.item.configurationId],"S");
  assert.equal(c.guards.length,0,"R1 is not yet in position to provide the approved S recapture");
});

test("a real S guard appears at the recorded tempo and disappears if its external approach is blocked",async()=>{
  const {game,strategy,playback}=await fixture("black_state");
  const part=game.store.manifest.overview.components.find(p=>game.store.templates[p[0]].source==="state_blocks/black_input_gate.txt");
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

test("an entrance-pipe wait leaves the clock gate open, closes the actual next lock, then uses a real king wait",async()=>{
  const {game,playback,opponent}=await fixture("inc_state",true,true),q=game.store.manifest.markers.whiteQueenStart;
  const gate=playback.active.instance;
  assert.equal((await game.move(q,[q[0],q[1]+1])).ok,true);await playback.prepare();
  const closure=await opponent.propose(game,playback);assert.equal(closure.ok,true,closure.reason);assert.match(closure.reason,/Close.*lock/);
  const instruction=[...playback.instructions.values()].flat().find(p=>p.line.id==="increment-traversal");
  const exit=instruction.square("exit-upper-2");
  const next=game.store.manifest.overview.components.find(p=>game.store.templates[p[0]].source==="transitions/bishop_lock.txt"
    && p[1]+4===exit[0] && p[2]>exit[1]);
  assert.deepEqual(closure.to,[next[1]+4,next[2]+8],"Close the upcoming entrance, not the reachable exit lock above this clock gate");
  assert.equal((await opponent.play(game,closure)).ok,true);assert.equal(await game.pieceAt(...closure.to),"bishopsB");
  assert.equal(await game.pieceAt(...gate.square("alpha")),"bishopsB","An unpassed clock gate must not consume the free tempo");
  assert.equal((await game.move([q[0],q[1]+1],[q[0],q[1]+2])).ok,true);playback.sync();
  const wait=await opponent.propose(game,playback);assert.equal(wait.ok,true,wait.reason);assert.match(wait.reason,/king/);
  assert.equal(await game.pieceAt(...wait.from),"kingsB");assert.equal((await opponent.play(game,wait)).ok,true);
});

test("a signed INC wall pawn advancing into a vacancy gives Black time to close the next lock",async()=>{
  const {game,playback,strategy,opponent}=await fixture("inc_state",true,true);
  const [index,ox,oy]=game.store.manifest.overview.components.find(([i])=>game.store.templates[i].source==="state_caps/inc_state_top.txt");
  const from=[ox+108,oy+35],to=[from[0],from[1]+1];
  assert.equal(game.store.templates[index].pieceMap.get("108,35"),"pawnsW");
  assert.equal(await game.pieceAt(...to),"pawnsB");
  // Start with the square ahead of this original, signed pawn already empty.
  const setup=game.snapshot();
  setup.removed.add(to.join());
  game.restore(setup);
  assert.equal((await game.move(from,to)).ok,true);
  assert.equal(await strategy.isIgnorablePawn(game,to),true);
  const before=game.snapshot(),reply=await opponent.propose(game,playback);
  assert.deepEqual(game.snapshot(),before);
  assert.equal(reply.ok,true,reply.reason);
  assert.match(reply.reason,/Close the next bishop lock/);
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal(await game.pieceAt(...reply.to),"bishopsB");
  assert.equal(await game.pieceAt(...to),"pawnsW");
});

for(const [name,value] of [["inc_state",0],["jzdec_state",0],["jzdec_state",1],["black_state",0],["white_state",0]])
test(`${name} value ${value}: a deviation below the clock gate closes the next transition entrance`,async()=>{
  const {game,playback,opponent}=await fixture(name,true,true,value),gate=playback.active.instance;
  // Complete the initial clock gate. Its lower exit leads directly into the
  // state, with no separate bishop lock below this component.
  for(let n=0;n<8;n++)assert.equal((await playback.next()).ok,true);
  const queen=gate.square("5"),to=[queen[0],queen[1]-1];
  assert.equal((await game.move(queen,to)).ok,true);await playback.prepare();
  const instruction=[...playback.instructions.values()].flat().find(p=>
    p.line.squares["exit-upper-2"] && (!p.line.branch || p.line.branch===(value?"nonzero":"zero")));
  const exit=instruction.square("exit-upper-2");
  const lock=game.store.manifest.overview.components.find(p=>
    game.store.templates[p[0]].source==="transitions/bishop_lock.txt" && p[1]+4===exit[0] && p[2]>exit[1]);
  assert.ok(lock,"The state's upcoming transition entrance has a real lock");
  const expected={from:[lock[1]+5,lock[2]+9],to:[lock[1]+4,lock[2]+8]};
  assert.deepEqual(await opponent.nextLock(game,playback),expected);
  const response=await opponent.propose(game,playback);
  assert.equal(response.ok,true,response.reason);assert.match(response.reason,/Close the next bishop lock/);
  assert.deepEqual(response.from,expected.from);assert.deepEqual(response.to,expected.to);
  assert.equal((await opponent.play(game,response)).ok,true);
  game.undo();
  const again=await opponent.propose(game,playback);
  assert.deepEqual(again.from,expected.from);assert.deepEqual(again.to,expected.to);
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

for(const [gate,steps,local,open,closed] of [
  ["upper",0,[18,26],"alpha","beta"],
  ["lower",6,[6,14],"epsilon","zeta"],
])test(`50-move component restores its ${gate} gate after a quiet deviation, including Undo`,async()=>{
  const {game,playback,opponent}=await fixture("inc_state",true,true);
  const instance=playback.active.instance;
  for(let n=0;n<steps;n++)assert.equal((await playback.next()).ok,true);
  const queen=machineSnapshot(game.store.manifest,game.history).positions[0];
  const to=local.map((v,i)=>v+instance.origin[i]);
  assert.equal((await game.move(queen,to)).ok,true);
  const response=await opponent.propose(game,playback);
  assert.equal(response.ok,true,response.reason);assert.match(response.reason,/Close the 50-move component/);
  assert.deepEqual(response.from,instance.square(open));assert.deepEqual(response.to,instance.square(closed));
  assert.equal((await opponent.play(game,response)).ok,true);
  game.undo();assert.equal((await opponent.play(game,response)).ok,false);
  const again=await opponent.propose(game,playback);assert.deepEqual(again.to,response.to);
});

test("50-move gate restoration retains a required pawn guard and never tidies the fork bishop",async()=>{
  const {game,playback,opponent}=await fixture("inc_state",true,true);
  game.turn="B";
  assert.equal(await opponent.closeFiftyGate(game),null,"Upper bishop must still guard the entry pawn");
  game.turn="W";
  for(let n=0;n<2;n++)assert.equal((await playback.next()).ok,true);
  game.turn="B";
  assert.equal(await opponent.closeFiftyGate(game),null,"The fork bishop at gamma is not a gate");
  game.turn="W";
  for(let n=0;n<4;n++)assert.equal((await playback.next()).ok,true);
  game.turn="B";
  assert.equal(await opponent.closeFiftyGate(game),null,"Lower bishop must still guard the entry pawn");
});

test("skipping the compulsory pawn push in a real clock cycle permits Black's immediate draw",async()=>{
  const {game,playback,opponent}=await fixture("inc_state",true,true);
  for(let n=0;n<100 && !playback.choices.some(m=>m.edge.actor==="clockPawn");n++)
    assert.equal((await playback.next()).ok,true);
  assert.equal(playback.choices[0].edge.actor,"clockPawn");
  assert.equal(game.halfmoves,98,"The entry and its bishop reply finish White's 49th move");
  const gate=playback.active.instance;
  assert.equal((await game.move(gate.square("1"),gate.square("2"))).ok,true);
  assert.equal(game.halfmoves,99);
  opponent.defendFifty=async()=>assert.fail("A terminal draw needs no defense against the two-pawn fork");
  const reply=await opponent.propose(game,playback);
  assert.equal(reply.ok,true,reply.reason);assert.match(reply.reason,/draw immediately/);
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.deepEqual(game.outcome,{result:"draw",reason:"fifty-move"});
});

test("50-move gate defenses react to repeated backtracking until the actual draw counter expires",async()=>{
  const {game,playback,strategy,opponent}=await fixture("inc_state",true,true);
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
    if(game.halfmoves===99)assert.match(response.reason,/draw immediately by the 50-move rule/);
    else if(n>0)assert.match(response.reason,/50-move gate pawn/);
    assert.equal((await opponent.play(game,response)).ok,true);
    assert.equal(game.halfmoves,game.history.length,"bishop and queen shuffles never reset the draw clock");
  }
  assert.ok(game.outcome);assert.equal(game.outcome.result,"draw");assert.equal(game.halfmoves,100);
  // The reactive defense matcher must not turn off-board edits into permission.
  game.outcome=null;
  const p=(await strategy.placements(around(instance.square("1")))).find(p=>p.source.includes("gate_start"));
  assert.ok(await strategy.context(game,p,()=>true,{reactiveFifty:true}));
  const pawn=fiftyDefenses[0].pawn.map((v,i)=>v+p.origin[i]);
  assert.equal(await game.pieceAt(...pawn),"pawnsB","Remove a real critical pawn, not an obsolete coordinate");
  game.removed.add(pawn.join());
  assert.equal(await strategy.context(game,p,()=>true,{reactiveFifty:true}),null);
});

test("JZDEC lock discovery works before and after the dual-gate defense on both register branches",async()=>{
  for(const value of [0,1]) for(const afterDefense of [false,true]) {
    const {game,playback,opponent}=await fixture("jzdec_state",true,false,value);
    // The redesigned line has a prescribed order, not a bishop-first choice.
    // Identify the named gate rather than relying on old chapter step counts.
    for(let n=0;n<100;n++) {
      if(playback.choices.some(m=>m.edge.actor==="stateQueen" && m.edge.to==="dual-1"))break;
      assert.equal((await playback.next()).ok,true);
    }
    assert.ok(playback.choices.some(m=>m.edge.to==="dual-1"),"Reach the dual gate");
    if(afterDefense) {
      assert.equal((await playback.next()).ok,true);
      assert.equal(playback.choices[0].edge.actor,"dual");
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
    assert.ok(lock,`value ${value}, after defense ${afterDefense}: ${opponent.lockIssue}`);
    const exit=instruction.square("exit-upper-2");
    const expected=game.store.manifest.overview.components.find(p=>game.store.templates[p[0]].source==="transitions/bishop_lock.txt" && p[1]+4===exit[0] && p[2]>exit[1]);
    assert.deepEqual(lock,{from:[expected[1]+5,expected[2]+9],to:[expected[1]+4,expected[2]+8]});
    assert.equal((await opponent.wait(game,playback)).ok,true);
    assert.deepEqual(game.snapshot(),before);assert.deepEqual(game.history,history);
  }
});

test("retreating through a lock overrides the forward route, including after a cached deviation and Undo",async()=>{
  for(const delayed of [false,true]) {
    // Without a clock gate, entering the state crosses the real lock below
    // the transition exit. Clock components themselves have no lower lock.
    const {game,playback,opponent}=await fixture("jzdec_state",false,true);
    for(let n=0;n<100;n++) {
      if(playback.active.instance.line.branch && playback.active.steps===2)break;
      assert.equal((await playback.next()).ok,true);
    }
    assert.equal(playback.active.steps,2);
    const entry=game.history.findLast(m=>m.piece==="queensW"),q=entry.to;
    const incoming=game.store.manifest.overview.components.find(p=>game.store.templates[p[0]].source==="transitions/bishop_lock.txt" && p[1]+4===q[0] && p[2]+8>q[1] && p[2]+8<entry.from[1]);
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
  const {game,playback,opponent}=await fixture("jzdec_state",true,true);
  const locks=game.store.manifest.overview.components.filter(p=>game.store.templates[p[0]].source==="transitions/bishop_lock.txt");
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

test("unresolved WHITE repeat routes with the same next lock no longer stop lookahead",async()=>{
  const {game,playback,opponent}=await fixture("white_state");
  for(let n=0;n<150 && playback.choices.length!==2;n++)assert.equal((await playback.next()).ok,true);
  assert.ok(playback.choices.some(m=>m.edge.id==="white-repeat"));
  const q=machineSnapshot(game.store.manifest,game.history).positions[0];
  let to;
  for(const [dx,dy] of [[-1,0],[1,0],[0,1],[0,-1],[-1,-1],[1,1],[-1,1],[1,-1]]) {
    const target=[q[0]+dx,q[1]+dy];
    if(!await game.pieceAt(...target) && !playback.choices.some(m=>m.to.join()===target.join()) && await game.validatePattern("queensW",q,target,null)){to=target;break;}
  }
  assert.ok(to);assert.equal((await game.move(q,to)).ok,true);await playback.prepare();assert.ok(playback.paused);
  const shared=game.store.manifest.overview.components.filter(p=>game.store.templates[p[0]].source==="transitions/bishop_lock.txt"
    && p[1]+4===game.store.manifest.markers.whiteQueenStart[0]).sort((a,b)=>b[2]-a[2])[0];
  const before=game.snapshot();
  assert.deepEqual(await opponent.nextLock(game,playback),{from:[shared[1]+5,shared[2]+9],to:[shared[1]+4,shared[2]+8]});
  assert.deepEqual(game.snapshot(),before,"Inspecting both routes must not select White's input");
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
  const line=game.store.manifest.lines.find(l=>game.store.templates[l[0]].source==="misc/pipe_quantum.txt" && l[5]>=32);
  assert.ok(line);
  const n=Math.floor(line[5]/2),at=[line[1]+n*line[3],line[2]+n*line[4]];
  const windows=(await strategy.placements(around(at))).filter(p=>p.repeat);
  assert.ok(windows.length);assert.ok(windows.every(p=>p.repeat[1]===1));
  let matched=false;
  for(const p of windows) {const c=await strategy.context(game,p);if(c){assert.ok(c.pieces.length<300);matched=true;}}
  assert.ok(matched,"An intact pipe interior matches its reviewed window");
});

test("viewer strategy controls have matching elements and do not replace playback legality",async()=>{
  const ui=await readFile(new URL("../../../src/viewer/machine-strategy-ui.js",import.meta.url),"utf8"),html=await readFile(new URL("../../../src/index.html",import.meta.url),"utf8");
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
