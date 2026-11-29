import test from "node:test";
import assert from "node:assert/strict";
import {compileWhiteCapturePolicy,chooseWhiteCapture,chooseWhiteKingCapture,chooseWhiteKingCaptureInGame,WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {chooseWhiteQueenRelease,WHITE_QUEEN_RELEASE_VERSION} from "../../../src/strategy/release/white-queen-release.js";
import {chooseWhiteQueenReleaseResponse} from "../../../src/strategy/release/white-queen-release-response.js";
import {WhiteContinuation} from "../../../src/strategy/white/white-continuation.js";
import {whiteMainLineContinuation} from "../../../src/strategy/white/white-mainline-continuation.js";
import {createRegisterQueenAuditModel,chooseRegisterQueenWhiteReply,auditRegisterQueenAttacks,applyRegisterQueenAuditMove,registerQueenBlackReplies,checkRegisterQueenAuditState} from "../../../src/analysis/search/register-queen-audit.js";
import {auditWhiteQueenRelease} from "../../../src/analysis/search/white-queen-release-audit.js";
import {auditBlackDeviation} from "../../../src/analysis/search/black-deviation-audit.js";
import {BlackDeviationSession} from "../../../src/review/deviations/black-deviation-session.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {ProgrammedPlay} from "../../../src/playback/programmed-play.js";

const template=(pieces,source="synthetic/king-priority.txt")=>({source,width:12,height:12,pieces});
const board=t=>new Map(t.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
const regions={bounds:{minX:0,minY:0,maxX:11,maxY:11},interior:new Set(),corridors:new Set(),entryRays:[],interiorAreas:[]};
const pass={side:"B",kind:"pass",pass:true,role:"abstract-black-pass"};
function live(t,{markers={},offset=[0,0],indexedKings=true}={}) {
  const world=at=>at.map((n,i)=>n+offset[i]),parts=[[0,0,...offset]],chunk=`${Math.floor(offset[0]/64)},${Math.floor(offset[1]/64)}`;
  const manifest={bounds:{minX:offset[0],minY:offset[1],maxX:offset[0]+11,maxY:offset[1]+11},chunkSize:64,maxComponentWidth:12,maxComponentHeight:12,
    chunks:{[chunk]:{file:"memory"}},lines:[],registerRays:{},states:[],fiftyMoveRule:false,markers,
    ...(indexedKings?{kings:{black:t.pieces.filter(([, ,p])=>p==="kingsB").map(([x,y])=>world([x,y])),white:[]}}:{})};
  const store=new PositionStore(manifest,[t],"",{[chunk]:parts}),game=new SparseGame(store);
  return {store,game,strategy:new WhiteStrategy(store),world};
}

test("every physical White piece may take a king without guardian or original-identity eligibility",()=>{
  for(const [piece,from]of [["queensW",[4,0]],["rooksW",[4,0]],["bishopsW",[0,0]],["knightsW",[2,3]],["pawnsW",[3,3]],["kingsW",[3,4]]]) {
    const original=template([]),current=board(template([[...from,piece],[4,4,"kingsB"]]));
    const reply=chooseWhiteCapture(current,null,compileWhiteCapturePolicy(original),{excludedOrigins:[from],kingSquares:[]});
    assert.equal(reply?.captured,"kingsB",piece);assert.deepEqual(reply.from,from);assert.equal(reply.terminalKingCapture,true);
  }
  const stationary=template([[20,22,"pawnsW"],[21,23,"kingsB"]],"transitions/crossing.txt");stationary.width=stationary.height=44;
  const policy=compileWhiteCapturePolicy(stationary);assert.equal(policy.actors.find(a=>a.piece==="pawnsW").enabled,false);
  assert.equal(chooseWhiteCapture(board(stationary),pass,policy).captured,"kingsB");
});

test("king priority retains geometry and blocker legality",()=>{
  for(const t of [template([[1,1,"pawnsW"],[2,0,"kingsB"]]),template([[0,0,"rooksW"],[0,2,"pawnsW"],[0,4,"kingsB"]]),template([[0,0,"bishopsW"],[0,4,"kingsB"]])])assert.equal(chooseWhiteKingCapture(board(t)),null);
});

test("a fork cannot play or consume another history's White response",async()=>{
  const {store,strategy}=live(template([[0,0,"kingsB"],[10,0,"rooksW"],[7,8,"rooksB"]]));
  for(const [first,second] of [
    [[[0,0],[1,0]],[[0,0],[0,1]]],
    [[[7,8],[8,8]],[[7,8],[6,8]]],
  ]) {
    const game=new SparseGame(store),fork=new SparseGame(store);
    game.turn=fork.turn="B";
    assert.ok((await game.move(...first)).ok);
    assert.ok((await fork.move(...second)).ok);
    assert.equal(game.positionVersion,fork.positionVersion);
    const proposal=await strategy.proposeKingCapture(game);
    assert.equal((await strategy.play(fork,proposal)).ok,false);
    assert.equal(fork.history.length,1);
    assert.ok((await strategy.play(game,proposal)).win);
  }
});

test("cancelling White invalidates both a ready response and one awaiting its landing check",async()=>{
  const {game,strategy}=live(template([[0,0,"kingsB"],[10,0,"rooksW"]]));
  const ready=await strategy.proposeKingCapture(game);
  strategy.cancel();
  assert.equal((await strategy.play(game,ready)).ok,false);
  const proposal=await strategy.proposeKingCapture(game);
  const lookup=game.pieceAt.bind(game);
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  game.pieceAt=async(x,y)=>{await gate;return lookup(x,y);};
  const pending=strategy.play(game,proposal);
  strategy.cancel();release();
  assert.equal((await pending).ok,false);
  assert.equal(game.history.length,0);
  const current=await strategy.proposeKingCapture(game);
  assert.ok((await strategy.play(game,current)).win);
});

test("king capture precedes exposed-register and mandatory-pawn captures",()=>{
  const t=template([[0,0,"queensW"],[0,4,"kingsB"],[5,1,"pawnsW"],[6,2,"queensB"],[8,1,"pawnsW"],[9,2,"pawnsB"]]);
  const policy={...compileWhiteCapturePolicy(t),captureExceptions:[{id:"mandatory-test",to:[9,2],targets:["pawnsB"],pieces:["pawnsW"]}]};
  const reply=chooseWhiteCapture(board(t),{side:"B",piece:"queensB",from:[6,5],to:[6,2]},policy);
  assert.deepEqual(reply.to,[0,4]);assert.equal(reply.exposedQueenPriority,undefined);
  const model=createRegisterQueenAuditModel(t,{maxQueens:1},{regions});
  assert.equal(chooseRegisterQueenWhiteReply(model,model.root).captured,"kingsB");
});

test("finite release king capture precedes endpoint, unsupported planning and supplied exposed guardian",()=>{
  const t=template([[1,1,"queensW"],[5,1,"knightsW"],[6,3,"kingsB"]]),current=board(t);
  const options={template:t,stateQueen:[1,1],stateQueenOrigin:[1,1],
    continuation:{version:WHITE_QUEEN_RELEASE_VERSION,source:t.source,stateQueenOrigin:[1,1],endpoint:{},cursor:1,sequence:[{}]},
    guardianCapture:{ok:true,exposedQueenPriority:true,from:[1,1],to:[2,2],piece:"queensW",captured:"queensB"}};
  assert.equal(chooseWhiteQueenRelease(current,options).captured,"kingsB");
  assert.equal(chooseWhiteQueenReleaseResponse(current,options,{choose:()=>assert.fail("No planner should run before a terminal capture")}).reply.captured,"kingsB");
});

test("live physical kings and unranked capturers bypass construction checks, but not legal game execution",async()=>{
  const t=template([[3,0,"rooksW"],[3,2,"kingsB"],[3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,4,"pawnsB"]]);
  const {game,strategy}=live(t);
  strategy.worldInvariants=async()=>assert.fail("A legal terminal capture must not consult construction safety");
  const reply=await strategy.propose(game);assert.equal(reply.captured,"kingsB");assert.equal(reply.endpoint,false);
  assert.equal((await strategy.play(game,reply)).ok,true);assert.equal(game.outcome.winner,"W");
  assert.equal(await strategy.proposeKingCapture(game),null,"An ended game cannot play another capture");
  game.undo();game.turn="B";assert.equal(await strategy.proposeKingCapture(game),null);
  game.turn="W";const stale=await strategy.proposeKingCapture(game);game.undo();game.positionVersion++;
  assert.equal((await strategy.play(game,stale)).ok,false);
});

test("live terminal scans include dynamic kings and missing manifest king index at world offsets",async()=>{
  for(const indexedKings of [true,false]) {
    const {game,strategy,world}=live(template([[3,1,"knightsW"],[4,3,"kingsB"]]),{indexedKings,offset:[128,-64]});
    const reply=await strategy.proposeCapture(game);assert.deepEqual(reply.to,world([4,3]));assert.equal(reply.captured,"kingsB");
  }
  const {game}=live(template([[0,0,"queensW"]]));game.dynamic.set("0,5","kingsB");
  assert.deepEqual((await chooseWhiteKingCaptureInGame(game)).to,[0,5]);
});

test("live king capture includes every physical capturer and revalidates cancellation and blockers",async()=>{
  for(const [piece,from]of [["queensW",[4,0]],["rooksW",[4,0]],["bishopsW",[0,0]],["knightsW",[2,3]],["pawnsW",[3,3]],["kingsW",[3,4]]]) {
    const {game,strategy}=live(template([[...from,piece],[4,4,"kingsB"]]));
    const reply=await strategy.proposeKingCapture(game);assert.equal(reply?.piece,piece);assert.equal((await strategy.play(game,reply)).ok,true);
  }
  const {game,strategy}=live(template([[0,0,"rooksW"],[0,5,"kingsB"]]));
  const blocked=await strategy.proposeKingCapture(game);game.dynamic.set("0,3","pawnsW");
  assert.equal((await strategy.play(game,blocked)).ok,false,"An issued terminal proposal still obeys physical blockers");assert.equal(game.outcome,null);
  game.dynamic.delete("0,3");const cancelled=await strategy.proposeKingCapture(game);let current=true;
  const validate=game.validatePattern.bind(game);game.validatePattern=async(...args)=>{const result=await validate(...args);current=false;return result;};
  assert.equal((await strategy.play(game,cancelled,{isCurrent:()=>current})).ok,false);assert.equal(game.history.length,0);
});

test("live terminal capture survives a previous release endpoint and direct continuation entry",async()=>{
  const {game,strategy,store}=live(template([[0,0,"queensW"],[5,0,"queensW"],[0,5,"kingsB"]]),{markers:{whiteQueenStart:[5,0]}});
  game.history.push({side:"W",from:[0,1],to:[0,0],piece:"queensW",captured:null,whiteResponse:{endpoint:true}});
  assert.equal((await strategy.propose(game)).captured,"kingsB");
  const continuation=new WhiteContinuation(store);assert.equal((await continuation.propose(game,{guardianCapture:{ok:false,exposedQueenPriority:true}})).captured,"kingsB");continuation.dispose();
  assert.equal((await whiteMainLineContinuation(game,null)).captured,"kingsB","A terminal win needs no attached route or continuation certificate");
});

const unlockAtTerminal=()=>template([[8,8,"queensW"],[3,0,"rooksW"],[3,2,"kingsB"],[3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,4,"pawnsB"]]);
test("release audit ends on a legal king capture before post-win immobility and non-state-queen endpoints",()=>{
  const t=unlockAtTerminal(),arrangement={id:"king",stateQueenOrigin:[8,8],setup:[]};
  const row=auditWhiteQueenRelease(t,[arrangement],{maxNodes:1,maxEdges:1},{regions});
  assert.equal(row.coverage.failures,0);assert.equal(row.cases[0].kind,"black-king-captured");assert.equal(row.cases[0].witness.at(-1).captured,"kingsB");
  const queen=template([[8,8,"queensW"],[3,0,"queensW"],[3,2,"kingsB"]]);
  const endpoint=auditWhiteQueenRelease(queen,[arrangement],{maxNodes:1,maxEdges:1},{regions});
  assert.equal(endpoint.coverage.endpoints,0);assert.equal(endpoint.cases[0].kind,"black-king-captured");
});

test("separate register audit accepts terminal White capture but retains a preceding Black violation",()=>{
  const t=unlockAtTerminal();
  const row=auditRegisterQueenAttacks(t,{maxQueens:0,maxNodes:1,maxEdges:1},{regions});
  assert.equal(row.coverage.terminalKingCaptures,1);assert.equal(row.coverage.failures,0);
  const bad=template([[0,0,"queensW"],[0,5,"kingsB"],[6,6,"rooksB"],[5,6,"pawnsB"],[7,6,"pawnsB"],[6,5,"pawnsB"],[6,7,"pawnsB"]]);
  const model=createRegisterQueenAuditModel(bad,{maxQueens:1},{regions:{...regions,interior:new Set(["4,4"])}});
  const move=registerQueenBlackReplies(model,model.root).find(m=>m.to?.join() === "4,4");assert.ok(move);
  const after=applyRegisterQueenAuditMove(model,model.root,move);assert.equal(checkRegisterQueenAuditState(model,after).ok,false);
  assert.equal(chooseRegisterQueenWhiteReply(model,after).captured,"kingsB");
  const failed=auditRegisterQueenAttacks(bad,{maxQueens:1,maxNodes:1,maxEdges:1},{regions:model.regions});
  assert.equal(failed.coverage.failures,1);assert.equal(failed.cases[0].witness.length,1);
});

test("ordinary local audit and Black sandbox do not veto terminal capture for post-win mobility",()=>{
  const t=unlockAtTerminal(),arrangement={id:"initial",setup:[]};
  const row=auditBlackDeviation(t,[arrangement],{maxDepth:1,maxNodes:8,maxEdges:30,allowBlackPass:true},[],{regions});
  assert.ok(row.cases.some(c=>c.kind==="black-king-captured"&&c.witness.at(-1).captured==="kingsB"));
  const session=new BlackDeviationSession({template:t,regions,queenBudget:0});
  const turn=session.pass();assert.equal(turn.ok,true);assert.equal(turn.turn.white.captured,"kingsB");assert.equal(session.outcome.winner,"W");
});

test("main viewer caches terminal capture before mainline and input actions",async()=>{
  for(const prompt of [null,{message:"Choose the next machine input"}]) {
    const {game,strategy}=live(template([[0,0,"queensW"],[0,5,"kingsB"]]));let checks=0;
    const original=strategy.proposeKingCapture.bind(strategy);strategy.proposeKingCapture=async(...args)=>{checks++;return original(...args);};
    const playback={paused:false,complete:false,prepare(){},sync(){},choices:[{from:[0,0],to:[1,0],piece:"queensW",edge:{id:"main",text:"Other move"}}],next(){assert.fail("Mainline must not preempt the terminal capture");}};
    const controller=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,getPrompt:()=>prompt,whiteFor:()=>strategy});
    const action=await controller.refresh();assert.equal(action.captured,"kingsB");assert.equal(await controller.refresh(),action);assert.equal(checks,1);
    assert.equal((await controller.move()).ok,true);assert.equal(controller.evaluate().title,"White wins");
  }
});
