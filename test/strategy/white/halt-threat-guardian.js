import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {auditBlackDeviation,compileAuditWhitePolicy} from "../../../src/analysis/search/black-deviation-audit.js";
import {chooseWhiteCapture,WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {ABSTRACT_BLACK_PASS} from "../../../src/analysis/components/interior-analysis.js";

const template=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url))).templates.find(template=>template.source==="state_caps/halt_state_top.txt");
const first={side:"B",from:[22,36],to:[22,18],piece:"queensB",captured:null,deploy:true};
function finite(setup=[],last=first,options={}){
  const board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));board.set("24,16","queensW");
  for(const [at,piece]of setup)if(piece===null)board.delete(at);else board.set(at,piece);
  const policy=compileAuditWhitePolicy(template,board,null,{stateQueenOrigin:[24,16]});
  if(last===first)board.set("22,18","queensB");
  return chooseWhiteCapture(board,last,policy,{history:[last],...options});
}
test("HALT takes a threatening register queen with its existing guardian before the quiet approach",()=>{
  for(const setup of [[],[["25,19",null],["25,18","kingsB"]]]){
    const reply=finite(setup);assert.equal(reply.ok,true);assert.deepEqual(reply.from,[21,17]);assert.deepEqual(reply.to,[22,18]);
    assert.equal(reply.piece,"pawnsW");assert.deepEqual(reply.actorOrigin,[21,17]);
  }
});
test("HALT checks a resident threat after a Black pass, even when it was not the last mover",()=>{
  const reply=finite([["22,18","queensB"]],ABSTRACT_BLACK_PASS);
  assert.deepEqual(reply.from,[21,17]);assert.deepEqual(reply.to,[22,18]);
});
test("HALT retains quiet priority when the queen ray is blocked or a capture cannot clear every threat",()=>{
  assert.equal(finite([["23,17","pawnsW"]]).role,"halt-continuation");
  assert.equal(finite([["25,17","queensB"]]).role,"halt-continuation");
});
test("HALT uses the quiet approach if no prescribed guardian is available, and king capture still comes first",()=>{
  const minimal={...template,pieces:[[24,16,"queensW"],[25,19,"kingsB"],[22,18,"queensB"]]},board=new Map(minimal.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  const policy=compileAuditWhitePolicy(minimal,board,null,{stateQueenOrigin:[24,16]});
  assert.equal(chooseWhiteCapture(board,first,policy,{history:[first]}).role,"halt-continuation");
  const king=finite([["25,19",null],["25,17","kingsB"]]);assert.equal(king.captured,"kingsB");assert.deepEqual(king.from,[24,16]);
});
test("HALT preserves an authored pawn capture before both threat protection and the quiet approach",()=>{
  for(const threatening of [false,true]) {
    const board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));board.set("24,16","queensW");
    board.set("34,77","pawnsW");board.set("35,78","pawnsB");if(threatening)board.set("22,18","queensB");
    const policy=compileAuditWhitePolicy({...template,height:80},board,null,{stateQueenOrigin:[24,16]});
    policy.captureExceptions=[{id:"black-input-pawn-recapture",to:[35,78],targets:["pawnsB"]}];
    const reply=chooseWhiteCapture(board,ABSTRACT_BLACK_PASS,policy,{history:[ABSTRACT_BLACK_PASS]});
    assert.equal(reply.ok,true);assert.deepEqual(reply.from,[34,77]);assert.deepEqual(reply.to,[35,78]);
    assert.equal(reply.authoredCaptureException,"black-input-pawn-recapture");
    board.delete("25,19");board.set("25,17","kingsB");
    const king=chooseWhiteCapture(board,ABSTRACT_BLACK_PASS,policy,{history:[ABSTRACT_BLACK_PASS],kingSquares:[[25,17]]});
    assert.equal(king.captured,"kingsB","King capture remains above the authored target");
  }
});
test("an authored queen target is not vetoed by an unrelated surviving HALT approach threat",()=>{
  const board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));board.set("24,16","queensW");
  board.set("22,18","queensB");board.set("25,17","queensB");
  const policy=compileAuditWhitePolicy(template,board,null,{stateQueenOrigin:[24,16]});
  // Synthetic future authored rule: priority must not depend on the target's type.
  policy.captureExceptions=[{id:"test-mandatory-queen",to:[22,18],targets:["queensB"]}];
  const reply=chooseWhiteCapture(board,ABSTRACT_BLACK_PASS,policy,{history:[ABSTRACT_BLACK_PASS]});
  assert.deepEqual(reply.from,[21,17]);assert.deepEqual(reply.to,[22,18]);assert.equal(reply.authoredCaptureException,"test-mandatory-queen");
});
function live(offset=[0,0],resident=false){
  const base=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));base.set("24,16","queensW");
  base.delete("25,19");base.set("25,18","kingsB");if(resident)base.set("22,18","queensB");
  const local={...template,pieces:[...base].map(([at,piece])=>[...at.split(",").map(Number),piece])},point=at=>at.map((n,i)=>n+offset[i]);
  const chunkKey=offset.map(value=>Math.floor(value/512)).join(",");
  const manifest={bounds:{minX:offset[0],minY:offset[1],maxX:offset[0]+template.width-1,maxY:offset[1]+template.height-1},chunkSize:512,
    chunks:{[chunkKey]:{file:"memory"}},maxComponentWidth:template.width,maxComponentHeight:template.height,lines:[],states:[],fiftyMoveRule:false,
    markers:{whiteQueenStart:point([24,16])},kings:{white:[point([25,13])],black:[point([25,18])]}};
  const store=new PositionStore(manifest,[local],"",{[chunkKey]:[[0,0,...offset]]});
  const game=new SparseGame(store);game.turn="B";return{game,point,strategy:new WhiteStrategy(store)};
}
for(const offset of [[0,0],[640,-128]])test(`live HALT threat protection matches the finite policy at ${offset}`,async()=>{
  const{game,point,strategy}=live(offset);game.dynamic.set(point(first.from).join(","),"queensB");
  assert.equal((await game.move(point(first.from),point(first.to))).ok,true);
  const reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,point([21,17]));assert.deepEqual(reply.to,point([22,18]));
  assert.equal((await strategy.play(game,reply)).ok,true);assert.equal(await game.pieceAt(...point([24,16])),"queensW");
});
test("live HALT captures a resident threatening queen after an unrelated king shuffle",async()=>{
  const{game,point,strategy}=live([0,0],true);assert.equal((await game.move(point([25,18]),point([25,19]))).ok,true);
  const reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);assert.deepEqual(reply.to,[22,18]);
});
test("live HALT also preserves a mandatory queen target while another approach threat survives",async()=>{
  const{game,strategy}=live([0,0],true);assert.equal((await game.move([25,18],[25,19])).ok,true);
  game.dynamic.set("25,17","queensB");
  strategy.authoredCaptureTargets=async()=>[[22,18]];
  const reply=await strategy.proposeCapture(game);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,[21,17]);assert.deepEqual(reply.to,[22,18]);
});
for(const king of [[25,19],[25,18]])test(`HALT local-only initial replies preserve the criteria with king ${king}`,()=>{
  const setup=[["24,16","queensW"],...(king[1]===18?[["25,19",null],["25,18","kingsB"]]:[])];
  const row=auditBlackDeviation(template,[{id:"halt-local-only",setup,stateQueenOrigin:[24,16]}],
    {maxQueens:0,maxNodes:1,maxEdges:0,maxFrontier:5000,maxPlies:16,isolateInteriors:true,allowBlackPass:true});
  assert.equal(row.coverage.failures,0);assert.equal(row.coverage.setupFailures,0);assert.equal(row.coverage.initialExhaustive,true);
  assert.equal(row.coverage.initialCandidatesTested,0);assert.ok(row.coverage.initialLocalMovesTested>0);
  assert.ok(row.coverage.abstractBlackPasses>0);assert.equal(row.coverage.arrangementCoverage[0].seedBlackTurns,0);
  assert.ok(row.cases.every(item=>(item.sequence??[]).every(move=>move.piece!=="queensB")));
});
