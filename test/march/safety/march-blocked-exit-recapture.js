import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {captureBranchBoard,captureBranchPoints,runCaptureBranch} from "../../../src/review/march/captures/march-capture-branch.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {fourStateBoard,publishedFourStateBoard} from "../../../tools/march/probes/probe-four-state-interiors.js";
import {usesForbiddenMarchPipe} from "../../../src/march/routes/victory-march-route.js";
import {SparseGame} from "../../../src/chess/game.js";
import {blackInputUpperHandoff} from "../../../src/march/routes/victory-march-black-input.js";
import {loneTravellerOptions} from "../../../src/march/victory-march-escort.js";
import {marchExchangeState,marchMoveAllowed} from "../../../src/march/victory-march.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";

test("BLACK input's finite blue file forbids longitudinal travel while allowing a lateral approach to its wall",async()=>{
  const {store}=await fourStateBoard(false),board=new SparseGame(store),at=([x,y])=>[747+x,-127+y];
  for(const [from,to] of [[[35,80],[35,48]],[[35,51],[35,79]],[[35,79],[35,78]]])
    assert.ok(await usesForbiddenMarchPipe(board,at(from),at(to)));
  for(const [from,to] of [[[34,79],[35,80]],[[35,80],[37,80]],[[35,49],[35,50]],[[34,80],[34,48]]])
    assert.equal(await usesForbiddenMarchPipe(board,at(from),at(to)),false);
});

test("the floor exit accepts its preferred queen recapture and can recover after a manual pawn recapture",async()=>{
  const library=expandFourStateMarch(JSON.parse(await readFile(new URL("../../../src/data/march-four-interiors.json",import.meta.url),"utf8")));
  const {store,id}=await publishedFourStateBoard(false),record=library.games.find(g=>g.id==="four-state-machine-ply-185");
  const {game,points}=await captureBranchPoints(store,library.positions[id],record),ply=257;
  assert.ok(points.includes(ply));
  const trial=await runCaptureBranch(game,record,ply),[attack,recapture]=trial.moves;
  assert.equal(attack.captured,"queensW");assert.deepEqual(attack.to,[176,-1093]);
  assert.equal(recapture.piece,"queensW");assert.equal(recapture.captured,"queensB");assert.deepEqual(recapture.to,attack.to);
  assert.ok(!trial.invariantFailure);assert.equal(trial.outcome,"White captured the king");
  const manual=captureBranchBoard(game,ply),live=new WhiteStrategy(store);
  assert.ok(manual.recordedMove(attack.from,attack.to,attack.piece,attack.captured).ok);
  assert.ok((await manual.move([177,-1094],attack.to)).ok);
  let opened=false,rejoined=false;
  try{
    for(let n=0;n<20&&!rejoined;n++){
      if(manual.turn==="B"){
        const high=await manual.pieceAt(25,19)==="kingsB";
        assert.ok((await manual.move([25,high?19:18],[25,high?18:19])).ok);
      }else{
        const reply=await live.propose(manual);
        assert.ok(reply.ok,reply.reason);
        assert.ok((await live.play(manual,reply)).ok);
        if(reply.piece==="pawnsW"&&reply.from.join()==="175,-1093")opened=true;
        if(opened&&reply.piece==="queensW"&&reply.from.join()==="175,-1094"&&reply.marchStage==="escort-wall")rejoined=true;
      }
    }
    assert.ok(rejoined,"The waiting queen joins the new escort after the neighbouring file opens.");
  }finally{live.dispose();}
});

test("three register captures on the same guarded upper exit can be answered by refilling the native diagonal",async()=>{
  const lib=expandFourStateMarch(JSON.parse(await readFile(new URL("../../../src/data/march-four-interiors.json",import.meta.url),"utf8")));
  const {store,id}=await publishedFourStateBoard(false),record=lib.games.find(g=>g.id==="four-state-machine-ply-101");
  const {game,points}=await captureBranchPoints(store,lib.positions[id],record);
  assert.ok(points.includes(157));
  const trial=await runCaptureBranch(game,record,157,{chain:true});
  const assaults=trial.moves.filter(m=>Number.isInteger(m.syntheticRegister));
  assert.equal(new Set(assaults.map(m=>m.syntheticRegister)).size,3);
  assert.ok(assaults.every(m=>m.to.join()==="781,-55"));
  assert.ok(trial.moves.some(m=>m.stage==="refill-upper-diagonal"&&m.piece==="queensW"));
  assert.ok(!trial.invariantFailure);assert.equal(trial.outcome,"White captured the king");
});

test("a BLACK input gate interception admits a checked flank or a replacement escort from the upper wall",async()=>{
  const lib=expandFourStateMarch(JSON.parse(await readFile(new URL("../../../src/data/march-four-interiors.json",import.meta.url),"utf8")));
  const {store,id}=await publishedFourStateBoard(false),g=lib.games.find(g=>g.id==="four-state-machine-ply-101");
  const {game}=await captureBranchPoints(store,lib.positions[id],g);
  const solo=await runCaptureBranch(game,g,119);
  assert.ok(solo.moves.some(m=>m.role==="Gate interception"&&m.piece==="pawnsB"));
  assert.ok(solo.moves.some(m=>m.piece==="queensW"&&m.from.join()==="781,-48"&&m.to.join()==="782,-47"));
  assert.ok(solo.moves.some(m=>m.piece==="queensW"&&m.from.join()==="782,-47"&&m.to.join()==="784,-47"&&m.captured==="pawnsB"));
  for(const m of solo.moves.filter(m=>m.stage&&m.piece==="queensW"))assert.equal(await usesForbiddenMarchPipe(game,m.from,m.to),false);
  assert.ok(!solo.invariantFailure);assert.equal(solo.outcome,"White captured the king");
  const beforeFlank=captureBranchBoard(game,119),target=[784,-47];
  for(const m of solo.moves){
    if(m.piece==="queensW"&&m.to.join()===target.join()&&m.from.join()==="782,-47")break;
    const played=Number.isInteger(m.syntheticRegister)?beforeFlank.recordedMove(m.from,m.to,m.piece,m.captured):await beforeFlank.move(m.from,m.to);
    assert.ok(played.ok);
  }
  const march=await victoryMarchState(beforeFlank),exchange=await marchExchangeState(beforeFlank,march);
  const original=beforeFlank.snapshot(),localGate=[...march.part.slice(0,4),"interior-7"],strategy=new WhiteStrategy(store);
  const invariants=await strategy.worldInvariants();
  const options=loneTravellerOptions(beforeFlank,{localGate,exchange,isCurrent:()=>true,
    accept:(move,context)=>marchMoveAllowed(beforeFlank,move,march,{...context,localGate,invariants})});
  const flank=()=>blackInputUpperHandoff(beforeFlank,march,[779,-55],[[782,-47]],options);
  try{
    assert.deepEqual((await flank())?.move.to,target);
    // A knight at local (35,79) defends the target without blocking the
    // direct horizontal capture ray. The solitary visitor must respect it.
    assert.equal(await beforeFlank.pieceAt(782,-48),null);
    const defended=beforeFlank.snapshot();defended.dynamic.set("782,-48","knightsB");beforeFlank.restore(defended);
    assert.equal(await flank(),null);
    // If the pawn is already gone, its file can open without moving the visitor.
    original.removed.add(target.join());original.dynamic.delete(target.join());beforeFlank.restore(original);
    const advance=await flank();
    assert.equal(advance?.stage,"push-wall-pawn");assert.deepEqual(advance.move.to,target);
  }finally{strategy.dispose();}
  const fresh=await runCaptureBranch(game,g,169);
  assert.ok(fresh.moves.some(m=>m.stage==="refill-upper-diagonal"));
  assert.ok(!fresh.invariantFailure);assert.equal(fresh.outcome,"White captured the king");
});

test("the upper BLACK input handoff survives a returning escort, an obstructing recapturer and two kinds of occupied breach",async()=>{
  const lib=expandFourStateMarch(JSON.parse(await readFile(new URL("../../../src/data/march-four-interiors.json",import.meta.url),"utf8")));
  const {store,id}=await publishedFourStateBoard(false),g=lib.games.find(g=>g.id==="four-state-machine-ply-101");
  const {game}=await captureBranchPoints(store,lib.positions[id],g);
  // Each sample requires a different physical reply on the same gate.
  const variants=[
    {ply:157,piece:"queensW",from:[781,-55],to:[781,-48],captured:"pawnsB"},
    {ply:159,piece:"queensW",from:[777,-59],to:[782,-54],captured:"queensB"},
    {ply:165,piece:"queensW",from:[781,-55],to:[781,-48],captured:"pawnsB",stage:"escort-recapture"},
    {ply:171,chain:true,piece:"queensW",from:[776,-60],to:[778,-58],captured:"queensB"}
  ];
  for(const {ply,chain,piece,from,to,captured,stage} of variants){
    const trial=await runCaptureBranch(game,g,ply,{chain});
    assert.equal(trial.outcome,"White captured the king","Interception at ply "+ply);
    assert.ok(!trial.invariantFailure);
    assert.ok(trial.moves.some(m=>m.piece===piece&&m.from.join()===from.join()&&m.to.join()===to.join()&&
      (!captured||m.captured===captured)&&(!stage||m.stage===stage)),"Physical handoff at ply "+ply);
    for(const m of trial.moves.filter(m=>m.piece==="queensW"))
      assert.equal(await usesForbiddenMarchPipe(game,m.from,m.to),false);
  }
});
