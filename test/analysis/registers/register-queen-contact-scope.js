import test from "node:test";
import assert from "node:assert/strict";
import {createRegisterQueenAuditModel,registerQueenBoard,applyRegisterQueenAuditMove,chooseRegisterQueenWhiteReply,checkRegisterQueenAuditState,registerQueenComponentContact,auditRegisterQueenAttacks,compileRegisterQueenAudit} from "../../../src/analysis/search/register-queen-audit.js";

const fixture=(pieces=[],extra={})=>({source:"test/register-contact.txt",width:45,height:40,pieces,...extra});
const regions=t=>({bounds:{minX:0,minY:0,maxX:t.width-1,maxY:t.height-1},interior:new Set(),corridors:new Set(),interiorAreas:[]});
const modelFor=(pieces=[],options={},extra={})=>{const t=fixture(pieces,extra);return createRegisterQueenAuditModel(t,{criterionClosure:false,...options},{regions:regions(t)});};
const turn=(model,state,from,to,{deploy=true}={})=>{
  const board=registerQueenBoard(model,state),afterBlack=applyRegisterQueenAuditMove(model,state,{side:"B",from,to,piece:deploy?"queensB":board.get(from.join(",")),captured:board.get(to.join(","))??null,...(deploy?{deploy:true}:{})});
  const response=chooseRegisterQueenWhiteReply(model,afterBlack);assert.equal(response.ok,true);
  const afterWhite=applyRegisterQueenAuditMove(model,afterBlack,response);
  return {afterBlack,afterWhite,response,contact:registerQueenComponentContact(model,state,afterBlack,afterWhite)};
};

test("quiet exterior queen positions without component effects are excluded rather than made into frontiers",()=>{
  const model=modelFor(),arrival=turn(model,model.root,[5,-2],[5,5]);
  assert.equal(arrival.contact.relevant,false);assert.equal(arrival.response.pass,true);
  const t=fixture([],{width:5,height:5}),row=auditRegisterQueenAttacks(t,{criterionClosure:false,maxQueens:1},{regions:regions(t)});
  assert.equal(row.status,"bounded");assert.equal(row.pendingPositions,0);
  assert.equal(row.coverage.testedInitialCandidates,row.coverage.initialCandidates);
  assert.equal(row.coverage.irrelevantQueenContinuations,row.coverage.irrelevantQueenAdmissions);
  assert.ok(row.coverage.irrelevantQueenContinuations>0);
  assert.equal(row.coverage.expandedNodes,1);
  assert.equal(row.cases.find(c=>c.kind==="irrelevant-exterior-continuation").analysis.checkedPrefix,true);
});

test("actual distant captures, including an outside sacrifice, retain the White blocker origin",()=>{
  const model=modelFor([[3,3,"rooksW"]]),sacrifice=turn(model,model.root,[30,-2],[30,3]);
  assert.equal(sacrifice.contact.relevant,true);assert.deepEqual(sacrifice.response.from,[3,3]);
  const outside=turn(model,model.root,[3,-2],[3,-1]);
  assert.equal(outside.contact.relevant,true);assert.deepEqual(outside.response.from,[3,3]);
  const capture=turn(model,model.root,[3,-2],[3,3]);
  assert.equal(capture.contact.relevant,true);assert.equal(capture.afterBlack.history.at(-1).captured,"rooksW");
});

test("unsafe surviving queens and their actual later component attacks remain relevant",()=>{
  const model=modelFor([[3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],[2,2,"pawnsW"],[3,1,"pawnsW"],[4,2,"pawnsW"]],{maxQueens:1},{width:7,height:7});
  const unsafe=turn(model,model.root,[4,-2],[4,2]);
  assert.equal(unsafe.response.pass,true);assert.ok(unsafe.response.avoidedUnsafeQueens.length);assert.equal(unsafe.contact.relevant,true);
  const attack=turn(model,unsafe.afterWhite,[4,2],[3,1],{deploy:false});
  assert.equal(attack.contact.relevant,true);assert.equal(attack.afterBlack.history.at(-1).captured,"pawnsW");
});

test("a far empty square that blocks a stationary queen's actual ray is relevant",()=>{
  const model=modelFor([[2,0,"queensB"]]),arrival=turn(model,model.root,[25,-2],[25,0]);
  assert.equal(arrival.contact.relevant,true);
  assert.ok(arrival.contact.footprint.affectedQueenMoves.some(item=>item.from.join(",")==="2,0"));
});

test("fixed author horizon cannot be changed by global or per-source options",()=>{
  assert.equal(modelFor().settings.maxPlies,26);
  for(const maxPlies of [1,25,27,128])assert.throws(()=>modelFor([],{maxPlies}),/fixed 26-half-move/);
  assert.throws(()=>compileRegisterQueenAudit([],{sourceOptions:{"test/register-contact.txt":{maxPlies:128}}}),/fixed 26-half-move/);
});

test("a surviving activated-pawn branch is safe at 26 checked half-moves, without a ply-budget frontier",()=>{
  const t=fixture([[2,14,"pawnsB"],[2,13,"pawnsW"]],{width:5,height:17});
  const row=auditRegisterQueenAttacks(t,{maxQueens:1,maxNodes:2048,maxEdges:20000,criterionClosure:false},{regions:regions(t)});
  assert.ok(row.coverage.horizonSafeContinuations>0);
  assert.equal(row.coverage.maxPliesReached,26);
  assert.equal(row.cases.some(c=>c.kind==="ply-budget"),false);
  const sample=row.cases.find(c=>c.kind==="author-horizon-safe");assert.equal(sample.witness.length,26);
  assert.equal(sample.analysis.horizonAccepted,true);assert.equal(sample.status,"bounded");
  assert.equal(row.coverage.failures,0);
});

test("an actual bottom escape before the horizon still fails immediately",()=>{
  const t=fixture([[2,12,"pawnsB"],[2,11,"pawnsW"]],{width:5,height:15});
  const row=auditRegisterQueenAttacks(t,{maxQueens:1,maxNodes:2048,maxEdges:20000,criterionClosure:false},{regions:regions(t)});
  const failure=row.cases.find(c=>c.kind==="activated-pawn-reached-bottom");assert.ok(failure);
  assert.equal(failure.witness.at(-1).side,"B");assert.equal(failure.witness.length,25);
  assert.equal(row.status,"failure");
  const model=createRegisterQueenAuditModel(t,{maxQueens:1},{regions:regions(t)});
  let state=model.root;for(const move of failure.witness)state=applyRegisterQueenAuditMove(model,state,move);
  assert.equal(checkRegisterQueenAuditState(model,state).ok,false);
});
