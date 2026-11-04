import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {compileWhiteCapturePolicy,chooseWhiteCapture,WhiteStrategy} from "../dist/white-strategy.js";
import {BlackDeviationSession} from "../dist/black-deviation-session.js";
import {SparseGame} from "../dist/game.js";
import {PositionStore} from "../dist/position-store.js";
import {WHITE_QUEEN_RELEASE_VERSION} from "../dist/white-queen-release.js";
import {boardMove} from "../dist/finite-review-board.js";

const source="state_blocks/black_input_gate.txt",key=p=>p.join();
const template={source,width:45,height:118,stateQueenOrigins:[[10,10]],pieces:[[35,80,"pawnsB"],[36,77,"pawnsW"],[10,10,"queensW"],[8,8,"queensW"]]};
const boardOf=t=>new Map(t.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
const release={version:WHITE_QUEEN_RELEASE_VERSION,source,stateQueenOrigin:[10,10],opening:{kind:"blockade-pawn",to:[35,80]},
  sequence:[{from:[10,10],to:[10,11],piece:"queensW",captured:null},{from:[8,8],to:[8,9],piece:"queensW",captured:null}],cursor:1,
  endpoint:{from:[8,8],to:[8,9],piece:"queensW",captured:null},status:"candidate-line"};
const opening={ok:true,...release.sequence[0],role:"queen-release",release};

test("an abstract Black pass still triggers the mandatory pawn78 capture",()=>{
  const t={...template,pieces:[[35,78,"pawnsB"],[36,77,"pawnsW"],[10,10,"queensW"]]};
  const pass={side:"B",kind:"pass",pass:true};
  const reply=chooseWhiteCapture(boardOf(t),pass,compileWhiteCapturePolicy(t),{history:[pass]});
  assert.equal(reply.ok,true);assert.equal(reply.authoredCaptureException,"black-input-pawn-recapture");
  assert.deepEqual(reply.from,[36,77]);assert.deepEqual(reply.to,[35,78]);
  assert.equal(chooseWhiteCapture(boardOf(t),{...pass,to:[35,78]},compileWhiteCapturePolicy(t)).ok,false,
    "a pass cannot secretly carry a move or capture target");
});

test("the real BLACK-input pawn79 has no added priority, while pawn78 has the exact original guardian capture",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url))),real=templates.find(t=>t.source===source);
  const policy=compileWhiteCapturePolicy(real),first=boardMove(boardOf(real),[35,80],[35,79]),history=[{...first.move,side:"B"}];
  const ordinary=chooseWhiteCapture(first.board,history[0],policy,{history});assert.equal(ordinary.ok,true);assert.equal(ordinary.authoredCaptureException,undefined);
  assert.deepEqual(ordinary.from,[36,78]);
  const second=boardMove(first.board,[35,79],[35,78]);history.push({side:"W",kind:"wait"},{...second.move,side:"B"});
  const forced=chooseWhiteCapture(second.board,history.at(-1),policy,{history});assert.equal(forced.ok,true);
  assert.equal(forced.authoredCaptureException,"black-input-pawn-recapture");assert.deepEqual(forced.from,[36,77]);assert.deepEqual(forced.to,[35,78]);
});

test("pawn78 priority is target-based, skips state queens, and does not include bishops or other squares",()=>{
  for(const from of [[35,79],[36,79]]){
    const t={...template,pieces:[[...from,"pawnsB"],[36,77,"pawnsW"],[8,8,"queensW"],[5,5,"bishopsB"],...(from[0]===36?[[35,78,"pawnsW"]]:[])]};
    const moved=boardMove(boardOf(t),from,[35,78]),unrelated=boardMove(moved.board,[5,5],[6,6]);
    const history=[{...moved.move,side:"B"},{side:"W",kind:"wait"},{...unrelated.move,side:"B"}];
    const chosen=chooseWhiteCapture(unrelated.board,history.at(-1),compileWhiteCapturePolicy(t),{history});
    assert.equal(chosen.authoredCaptureException,"black-input-pawn-recapture");assert.deepEqual(chosen.from,[36,77]);
  }
  const excluded={...template,stateQueenOrigins:[[36,77]],pieces:[[35,78,"pawnsB"],[36,77,"queensW"]]},last={piece:"pawnsB",from:[35,79],to:[35,78]};
  assert.equal(chooseWhiteCapture(boardOf(excluded),last,compileWhiteCapturePolicy(excluded)).ok,false);
  const wrongSource={...template,source:"other",pieces:[[35,78,"pawnsB"],[36,77,"pawnsW"]]};
  assert.equal(chooseWhiteCapture(boardOf(wrongSource),last,compileWhiteCapturePolicy(wrongSource)).authoredCaptureException,undefined);
  const bishop={...template,pieces:[[35,78,"bishopsB"],[34,79,"pawnsB"],[36,77,"pawnsW"]],gateBishopGroups:[[[35,78]]]};
  assert.equal(chooseWhiteCapture(boardOf(bishop),{...last,piece:"bishopsB"},compileWhiteCapturePolicy(bishop)).ok,false,"No defended-bishop exception was introduced here");
});

test("sandbox pawn78 recapture preempts an active endpoint while pawn79 may continue the release",()=>{
  const game=new BlackDeviationSession({template:{...template,pieces:template.pieces.filter(([x,y])=>x!==10||y!==10)},
    stateQueen:[10,10],queenStops:[[10,10]],queenBudget:0});
  assert.ok(game.queenReleaseRequest([35,80],[35,79]));
  assert.equal(game.play([35,80],[35,79],{releaseReply:opening}).ok,true);
  assert.equal(game.releaseComplete,false);assert.equal(game.releaseStopped,false);
  assert.equal(game.queenReleaseRequest([35,79],[35,78]),null);
  const response=game.play([35,79],[35,78],{releaseReply:{ok:true,...release.endpoint,role:"queen-release",release:{...release,cursor:2}}});
  assert.equal(response.ok,true);assert.deepEqual(response.turn.white.from,[36,77]);assert.deepEqual(response.turn.white.to,[35,78]);
  assert.equal(game.releaseComplete,false);assert.equal(game.board.get("8,8"),"queensW");
});

test("translated live play captures pawn78 before invoking any active continuation planner",async()=>{
  const offset=[100,200],shift=p=>p.map((n,i)=>n+offset[i]),manifest={bounds:{minX:100,maxX:144,minY:200,maxY:317},chunkSize:512,
    chunks:{"0,0":{file:"memory"}},maxComponentWidth:45,maxComponentHeight:118,lines:[],states:[],kings:{white:[],black:[]},
    markers:{whiteQueenStart:shift([10,10])},fiftyMoveRule:false};
  const store=new PositionStore(manifest,[template],"",{"0,0":[[0,0,...offset]]}),game=new SparseGame(store),strategy=new WhiteStrategy(store);game.turn="B";
  assert.equal((await game.move(shift([35,80]),shift([35,79]))).ok,true);
  assert.equal((await game.move(shift([10,10]),shift([10,11]))).ok,true);game.history.at(-1).whiteResponse={release};
  assert.equal((await game.move(shift([35,79]),shift([35,78]))).ok,true);
  strategy.continuation={propose(){throw new Error("The mandatory capture must precede endpoint/detour planning");}};
  const reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);assert.equal(reply.authoredCaptureException,"black-input-pawn-recapture");
  assert.deepEqual(reply.from,shift([36,77]));assert.deepEqual(reply.to,shift([35,78]));assert.equal((await strategy.play(game,reply)).ok,true);
  assert.equal(await game.pieceAt(...shift([35,78])),"pawnsW");assert.equal(game.history.length,4);
});
