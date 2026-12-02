import assert from "node:assert/strict";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {marchGateAt} from "../../../src/march/victory-march-interiors.js";
import {marchConfinementViolation} from "../../../src/march/victory-march-confinement.js";
import {marchExchangeState,marchMoveAllowed} from "../../../src/march/victory-march.js";
import {activateMarchWall,marchTravellingSquares} from "../../../src/march/routes/victory-march-route.js";
import {findEscortedMove,safeSoloLanding} from "../../../src/march/victory-march-escort.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {captureBranchPoints,injectRegisterCapture,runCaptureBranch} from "../../../src/review/march/captures/march-capture-branch.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";

test("a bishop-opened gate with a spent receiving pawn can hand off to another pocket of the active wall",async t=>{
  const load=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name,import.meta.url)));
  const library=expandMarchGames(await load("victory-march-games.json"));
  const record=library.games.find(g=>g.id==="jzdec-bottom"),position=library.positions[record.position];
  const built=await createCustomPosition(position.definition,"victory-march-probe",await load("builder-pieces.json"));
  const game=new SparseGame(new PositionStore(built.manifest,built.templates,"",built.chunks)),policy=new WhiteStrategy(game.store);
  t.after(()=>policy.dispose());
  for(const m of [...position.mainline.slice(0,record.prefix),...record.moves].slice(0,57)){
    assert.ok((await game.move(m.from,m.to)).ok);
  }
  const attacks=[[[280,-1429],[279,-1428]],[[298,-1445],[297,-1444]]];
  const king=record.moves.find(m=>m.role==="HALT king");
  const departures=[],openings=[];
  for(let turn=0;turn<20;turn++){
    const forward=await game.pieceAt(...king.from)==="kingsB";
    const [from,to]=attacks[turn]??(forward?[king.from,king.to]:[king.to,king.from]);
    assert.ok((await game.move(from,to)).ok);
    const reply=await policy.propose(game);
    assert.ok(reply.ok,reply.reason);
    if(turn<2)assert.deepEqual([reply.to,reply.captured],[to,"bishopsB"]);
    if(reply.marchStage==="leave-wall" && reply.marchGate[4]==="interior-6")departures.push(reply.to);
    if(reply.marchStage==="open-wall")openings.push(reply.marchGate[4]);
    assert.ok((await policy.play(game,reply)).ok);
    if(reply.marchStage==="activate-wall"){
      assert.equal(reply.marchGate[4],"interior-5");
      break;
    }
  }
  assert.equal(game.history.at(-1).whiteResponse?.marchStage,"activate-wall");
  assert.deepEqual(openings,["interior-5"]);
  assert.equal(departures.length,2);
  const live=marchTravellingSquares(game,await victoryMarchState(game)).map(at=>at.join());
  for(const square of departures)assert.ok(live.includes(square.join()),"The waiting queens still require an escort");
});

test("a lone upper-face recapturer stages outward and replacement queens can reach the breached wall",async()=>{
  const load=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name,import.meta.url)));
  const library=expandFourStateMarch(await load("march-four-interiors.json"));
  const record=library.games.find(g=>g.id==="four-state-machine-ply-89"),position=library.positions[record.position];
  const built=await createCustomPosition(position.definition,"victory-march-probe",await load("builder-pieces.json"));
  const store=new PositionStore(built.manifest,built.templates,"",built.chunks);
  const {game,points}=await captureBranchPoints(store,position,record);
  for(const [ply,chain] of [[141,false],[155,true]]){
    assert.ok(points.includes(ply));
    const trial=await runCaptureBranch(game,record,ply,{chain});
    assert.equal(trial.outcome,"White captured the king",trial.detail);
    assert.equal(trial.moves.filter(move=>move.syntheticRegister!==undefined).length,chain?3:1);
    assert.ok(trial.moves.some(move=>move.stage==="clear-upper-exit"));
    assert.equal(trial.moves.at(-1).captured,"kingsB");
  }
});

test("a replacement can retrace the first pair's turn onto the occupied divider file from INC and JZDEC",async()=>{
  const load=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name,import.meta.url)));
  const library=expandFourStateMarch(await load("march-four-interiors.json")),position=library.positions["four-state-machine"];
  const built=await createCustomPosition(position.definition,"victory-march-probe",await load("builder-pieces.json"));
  const store=new PositionStore(built.manifest,built.templates,"",built.chunks);
  for(const [deviation,ply] of [[185,233],[41,89]]){
    const record=library.games.find(g=>g.id==="four-state-machine-ply-"+deviation);
    const {game,moves}=await captureBranchPoints(store,position,record);
    const target=moves[ply-1].to;
    const trial=await runCaptureBranch(game,record,ply,{chain:true,limit:24});
    assert.equal(trial.simulated,3);
    const lastInterception=trial.moves.findLastIndex(m=>m.syntheticRegister!==undefined);
    const advance=trial.moves.findIndex((m,i)=>i>lastInterception && m.stage==="push-wall-pawn" && m.to.join()===target.join());
    assert.ok(advance>lastInterception,trial.detail);
    const returnRoute=trial.moves.slice(lastInterception+1,advance);
    assert.ok(returnRoute.some(m=>m.stage==="escort-wall" && m.to.join()===moves[ply-1].from.join()));
    assert.ok(returnRoute.some(m=>m.role==="Register interception" && m.from.join()===target.join()));
    assert.ok(trial.moves.slice(advance).some(m=>m.stage==="activate-wall"));
    assert.equal(trial.invariantFailure,undefined);
  }
});

test("Small JZDEC permits the arrival capture on (51,-1356), the defending pawn's capture, and the escort's recapture",async()=>{
  const json=async path=>JSON.parse(await readFile(new URL("../../../src/data/"+path,import.meta.url)));
  const prefix="positions/small-dec/",manifest=await json(prefix+"manifest.json"),{templates}=await json("templates.json");
  const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async([k,m])=>[k,await json(prefix+m.file)])));
  const store=new PositionStore(manifest,templates,"",chunks),game=new SparseGame(store),policy=new WhiteStrategy(store);
  const parts=Object.values(chunks).flat(),middle=parts.find(([,i])=>templates[i].source.endsWith("jzdec_state_middle.txt"));
  const bottom=parts.find(([,i])=>templates[i].source.endsWith("jzdec_state_bottom.txt"));
  // Conditional arrival: preserve the identities of two real middle-wall
  // queens. The approach to these two starting squares is outside this test.
  const where=[[51,-1354],[52,-1355]],bishopWait=[[16,40],[12,36]];
  for(let i=0;i<2;i++){
    const origin=[middle[2]+1+i,middle[3]+22];
    assert.equal(await game.pieceAt(...origin),"queensW");assert.equal(await game.pieceAt(...where[i]),null);
    assert.ok(game.recordedMove(origin,where[i],"queensW",null).ok);
    assert.ok((await game.move(bishopWait[i],bishopWait[1-i])).ok);
  }
  const at=[51,-1356],defender=[50,-1355],march=await victoryMarchState(game),invariants=await policy.worldInvariants();
  const gate=marchGateAt(templates[bottom[1]],bottom,50,12);
  assert.ok(gate);assert.equal(await game.pieceAt(...at),"pawnsB");
  const capture={from:where[0],to:at,piece:"queensW",captured:"pawnsB"},survivors=new Set([where[0].join()]);
  assert.equal(await safeSoloLanding(game,capture,{survivors}),false);
  assert.equal(await safeSoloLanding(game,capture,{survivors},gate),true);
  assert.equal(await safeSoloLanding(game,capture,{survivors},gate.slice(0,4)),false);
  assert.equal(await safeSoloLanding(game,capture,{survivors:new Set()},gate),false);
  // Conditional endgame with no registers and an escort stranded outside.
  // The receiving pawn and its physical defender are the original JZDEC pair.
  const endgame=new SparseGame(new PositionStore({...manifest,markers:{...manifest.markers,registerQueens:[]}},
    templates,"",chunks));
  endgame.restore(game);
  for(const square of manifest.markers.registerQueens)endgame.removed.add(square.join());
  const remote=[-10000,-11000],pair=[where[0],remote];
  endgame.dynamic.delete(where[1].join());
  endgame.dynamic.set(remote.join(),"queensW");
  for(const localGate of [null,gate]){
    const step=await findEscortedMove(endgame,pair,[],at,{
      localGate,exchange:{survivors},isCurrent:()=>true,accept:()=>true,
    });
    assert.deepEqual(step,localGate?capture:null);
  }
  assert.ok(await marchMoveAllowed(game,capture,march,
    {invariants,travelling:true,localGate:gate}));
  for(const from of [where[0],defender]){
    assert.ok((await game.move(from,at)).ok);
    assert.equal(await marchConfinementViolation(game,[from,at],game.history,()=>true),null);
  }
  assert.ok((await marchExchangeState(game,march)).pending.has(at.join()));
  const reply=await policy.propose(game);
  assert.ok(reply.ok,reply.reason);
  assert.deepEqual([reply.from,reply.to,reply.captured],[where[1],at,"pawnsB"]);
  assert.ok((await policy.play(game,reply)).ok);
  assert.equal(await marchConfinementViolation(game,[reply.from,at],game.history,()=>true),null);
  assert.ok((await marchExchangeState(game,march)).survivors.has(at.join()));
  for(const stage of ["clear-pawn-file","push-wall-pawn","clear-guardian","activate-wall"]){
    const i=await game.pieceAt(...bishopWait[0])==="bishopsB"?0:1;
    assert.ok((await game.move(bishopWait[i],bishopWait[1-i])).ok);
    const remaining=(await marchExchangeState(game,march)).survivors;
    const choice=await activateMarchWall(game,bottom,at,[...remaining].map(k=>k.split(",").map(Number)),{
      march,localGate:gate,accept:(move,ctx)=>marchMoveAllowed(game,move,march,{...ctx,localGate:gate,invariants})});
    assert.equal(choice?.stage,stage);
    const {from,to}=choice.move;
    assert.ok((await game.move(from,to)).ok);
    assert.equal(await marchConfinementViolation(game,[from,to],game.history,()=>true),null);
  }
  assert.equal((await victoryMarchState(game)).part[1],bottom[1]);
  policy.dispose();
});

test("when a local gate pawn also takes the lone register recapturer, a fresh pair completes that opening",async()=>{
  const json=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name,import.meta.url)));
  const data=await json("victory-march-games.json").then(expandMarchGames),base=data.games.find(g=>g.id==="black-input-bypass"),
    position=data.positions[base.position],pieces=await json("builder-pieces.json");
  const built=await createCustomPosition(position.definition,"victory-march-probe",pieces);
  const store=new PositionStore(built.manifest,built.templates,"",built.chunks),game=new SparseGame(store),policy=new WhiteStrategy(store);
  const gate=base.moves.findIndex(m=>m.role==="Gate interception");
  assert.ok(gate>5);
  const danger=base.moves[gate],start=base.prefix+gate+1-5;
  for(const m of [...position.mainline.slice(0,base.prefix),...base.moves].slice(0,start))assert.ok((await game.move(m.from,m.to)).ok);
  const count=(await victoryMarchState(game)).activations.length;
  await injectRegisterCapture(game,0);
  const waiting=base.moves.find(m=>m.role==="HALT king"&&!m.captured);
  let registerRetaken=false,pawnCaptured=false,newVisitors=0;
  for(let n=0;n<50;n++){
    if(game.turn==="W"){
      const reply=await policy.propose(game);assert.ok(reply.ok,reply.reason);
      assert.ok((await policy.play(game,reply)).ok);
      if(reply.captured==="queensB")registerRetaken=true;
      if(pawnCaptured&&reply.marchStage==="leave-wall")newVisitors++;
      if((await victoryMarchState(game)).activations.length>count)break;
    }else{
      const last=game.history.at(-1);
      if(!pawnCaptured && last.piece==="queensW" && last.captured==="pawnsB" && last.to.join()===danger.to.join()){
        assert.ok(registerRetaken);
        assert.ok((await game.move(danger.from,danger.to)).ok);
        assert.equal(game.history.at(-1).captured,"queensW");pawnCaptured=true;
      }else{
        const forward=await game.pieceAt(...waiting.from)===waiting.piece;
        assert.ok((await game.move(forward?waiting.from:waiting.to,forward?waiting.to:waiting.from)).ok);
      }
    }
  }
  assert.ok(pawnCaptured);assert.ok(newVisitors>=2);assert.equal((await victoryMarchState(game)).activations.length,count+1);
  policy.dispose();
});

test("a second register takes the escort at the 20-state JZ breach and a fresh queen uses the cleared upper diagonal",async()=>{
  const load=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name,import.meta.url)));
  const data=await load("victory-march-games.json").then(expandMarchGames),base=data.games.find(g=>g.id==="collatz-20-jz-entry");
  const position=data.positions[base.position],pieces=await load("builder-pieces.json");
  const built=await createCustomPosition(position.definition,"victory-march-probe",pieces);
  const store=new PositionStore(built.manifest,built.templates,"",built.chunks),game=new SparseGame(store),policy=new WhiteStrategy(store);
  const first=base.moves.find(m=>m.stage==="leave-upper-wall" && m.captured==="pawnsB");
  const breach=base.moves.findIndex(m=>m.stage==="breach-wall");
  assert.ok(first);assert.ok(breach>base.moves.indexOf(first));
  for(const m of [...position.mainline.slice(0,base.prefix),...base.moves.slice(0,breach+1)])assert.ok((await game.move(m.from,m.to)).ok);
  const latest=await victoryMarchState(game);
  await injectRegisterCapture(game,0);
  const recapture=await policy.propose(game);assert.equal(recapture.captured,"queensB");assert.ok((await policy.play(game,recapture)).ok);
  await injectRegisterCapture(game,1);
  const next=await policy.propose(game);
  assert.ok(next.ok,next.reason);assert.equal(next.marchStage,"leave-upper-wall");assert.deepEqual(next.to,first.to);
  assert.ok(!next.captured);assert.ok((await policy.play(game,next)).ok);
  assert.deepEqual((await victoryMarchState(game)).part,latest.part);
  policy.dispose();
});
