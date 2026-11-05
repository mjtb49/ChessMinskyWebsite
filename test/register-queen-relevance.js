import test from "node:test";
import assert from "node:assert/strict";
import {createRegisterQueenAuditModel,registerQueenBoard,registerQueenBlackReplies,applyRegisterQueenAuditMove,chooseRegisterQueenWhiteReply,checkRegisterQueenAuditState,registerQueenAdmissionRelevance,registerQueenAuditStateKey,auditRegisterQueenAttacks} from "../dist/register-queen-audit.js";
const key=point=>point.join(",");
const template=(pieces=[],extra={})=>({source:"test/register-radius.txt",width:60,height:45,pieces,...extra});
const regions=template=>({bounds:{minX:0,minY:0,maxX:template.width-1,maxY:template.height-1},interior:new Set(),corridors:new Set(),boundary:new Set(),interiorAreas:[]});
const modelFor=(pieces=[],options={},extra={})=>{const input=template(pieces,extra);return createRegisterQueenAuditModel(input,{relevanceMode:"radius",interactionRadius:10,criterionClosure:false,...options},{regions:regions(input)});};
const turn=(model,before,from,to,{deploy=true}={})=>{
  const board=registerQueenBoard(model,before),move={side:"B",from,to,piece:deploy?"queensB":board.get(key(from)),captured:board.get(key(to))??null,...(deploy?{deploy:true,reserveAdmission:true}:{})};
  const afterBlack=applyRegisterQueenAuditMove(model,before,move);assert.equal(checkRegisterQueenAuditState(model,afterBlack).ok,true);
  const response=chooseRegisterQueenWhiteReply(model,afterBlack);assert.equal(response.ok,true);
  const afterWhite=applyRegisterQueenAuditMove(model,afterBlack,response);assert.equal(checkRegisterQueenAuditState(model,afterWhite).ok,true);
  const relevance=registerQueenAdmissionRelevance(model,before,afterBlack,afterWhite);
  return {before,afterBlack,afterWhite,response,relevance,state:{...afterWhite,...(relevance.anchor?{focusAnchor:relevance.anchor}:{})}};
};

test("a quiet first queen arrival establishes the focus and a separate distant sacrifice is explicitly omitted",()=>{
  const model=modelFor([[30,29,"pawnsW"]]),first=turn(model,model.root,[2,-2],[2,2]);
  assert.equal(first.response.pass,true);assert.equal(first.relevance.omit,false);assert.deepEqual(first.state.focusAnchor,[[2,2]]);
  const distant=turn(model,first.state,[31,-2],[31,30]);
  assert.deepEqual(distant.response.from,[30,29]);assert.equal(distant.relevance.omit,true);
  assert.ok(distant.relevance.minimumDistance>10);assert.equal(distant.state.history.length,4);
});

test("a far sacrifice is retained when its actual White capturer vacates a nearby square",()=>{
  const model=modelFor([[3,3,"rooksW"]]),first=turn(model,model.root,[2,-2],[2,2]);
  const distant=turn(model,first.state,[30,-2],[30,3]);
  assert.deepEqual(distant.response.from,[3,3]);assert.equal(distant.relevance.omit,false);
  assert.ok(distant.relevance.footprint.physicalChanges.some(at=>key(at)==="3,3"));
});

test("a distant White reply that changes a nearby eligible pawn's capture is retained",()=>{
  const model=modelFor([[10,10,"pawnsB"],[10,9,"pawnsW"],[20,18,"bishopsW"]]),first=turn(model,model.root,[0,-2],[0,0]);
  const distant=turn(model,first.state,[11,-2],[11,9]);
  assert.deepEqual(distant.response.from,[20,18]);
  assert.ok(distant.relevance.footprint.physicalChanges.every(at=>Math.max(...at.map(Math.abs))>10));
  assert.equal(distant.relevance.omit,false);
  assert.ok(distant.relevance.footprint.affectedPawns.some(actor=>key(actor.from)==="10,10"));
  assert.ok(registerQueenBlackReplies(model,distant.state).some(move=>move.piece==="pawnsB"&&key(move.to)==="11,9"));
});

test("a far queen that shields a nearby surviving queen is retained even when White must wait",()=>{
  const model=modelFor([[40,0,"queensB"],[50,0,"rooksW"],[39,2,"bishopsB"],[38,1,"pawnsB"],[38,3,"pawnsB"],[40,1,"pawnsB"],[40,3,"pawnsB"]]);
  const first=turn(model,model.root,[2,-2],[2,0]);
  assert.deepEqual(first.response.from,[50,0]);assert.deepEqual(first.response.to,[40,0]);
  const distant=turn(model,first.state,[20,-2],[20,0]);
  assert.equal(distant.response.pass,true);assert.equal(distant.relevance.omit,false);
  assert.ok(distant.relevance.footprint.physicalChanges.every(at=>first.state.focusAnchor.every(anchor=>Math.max(Math.abs(at[0]-anchor[0]),Math.abs(at[1]-anchor[1]))>10)));
  assert.ok(distant.relevance.footprint.affectedWhiteTargets.some(at=>key(at)==="2,0"));
  assert.ok(distant.relevance.footprint.affectedQueenMoves.some(item=>key(item.from)==="2,0"));
});

test("existing queens and enabled original pawns remain unrestricted outside the focus",()=>{
  const model=modelFor([[31,40,"queensB"],[30,30,"pawnsB"],[30,29,"pawnsW"]]),first=turn(model,model.root,[0,-2],[0,0]);
  const queen=turn(model,first.state,[31,40],[31,30],{deploy:false});
  assert.equal(queen.relevance.omit,false);assert.deepEqual(queen.response.from,[30,29]);
  const pawn=turn(model,queen.state,[30,30],[30,29],{deploy:false});
  assert.equal(pawn.relevance.omit,false);assert.deepEqual(pawn.state.focusAnchor,first.state.focusAnchor);
});

test("focus anchors are part of state identity because they change future admission selection",()=>{
  const model=modelFor();
  assert.notEqual(registerQueenAuditStateKey({...model.root,focusAnchor:[[1,1]]}),registerQueenAuditStateKey({...model.root,focusAnchor:[[20,20]]}));
  const first=turn(model,model.root,[2,-2],[2,2]),moved=turn(model,first.state,[2,2],[30,30],{deploy:false});
  assert.deepEqual(moved.state.focusAnchor,first.state.focusAnchor);
});

test("radius omissions retain checked prefixes and never masquerade as complete global coverage",()=>{
  const input=template([],{width:4,height:4}),options={maxQueens:2,halo:1,maxNodes:128,maxEdges:6000,maxPlies:16,criterionClosure:false,relevanceMode:"radius",interactionRadius:1};
  const row=auditRegisterQueenAttacks(input,options,{regions:regions(input)});
  assert.equal(row.coverage.testedInitialCandidates,row.coverage.initialCandidates);
  assert.ok(row.coverage.omittedAdmissionEvents>0);assert.ok(row.coverage.pendingOmittedPositions>0);
  assert.equal(row.searchComplete,false);assert.equal(row.graphExhausted,false);assert.equal(row.status,"inconclusive");
  assert.equal(row.coverage.pendingPositions,row.coverage.pendingExpandedPositions+row.coverage.pendingUnexpandedPositions+row.coverage.retiredPendingPositions+row.coverage.pendingOmittedPositions);
  const sample=row.cases.find(item=>item.kind==="radius-omitted-continuation");assert.ok(sample);
  assert.equal(sample.analysis.checkedPrefix,true);assert.equal(sample.analysis.continuationOmitted,true);
  assert.equal(sample.witness.at(-1).side,"W");assert.equal(sample.witness.at(-2).deploy,true);
  assert.ok(sample.analysis.minimumDistance>1);assert.ok(sample.analysis.focusAnchor.length);
});

test("radius mode still records immediate interior failures while testing every root reply",()=>{
  const input=template([],{width:4,height:4}),shape={...regions(input),interior:new Set(["3,3"])};
  const row=auditRegisterQueenAttacks(input,{maxQueens:2,halo:1,maxNodes:128,maxEdges:3000,maxPlies:12,criterionClosure:false,relevanceMode:"radius",interactionRadius:1},{regions:shape});
  assert.equal(row.coverage.testedInitialCandidates,row.coverage.initialCandidates);assert.ok(row.coverage.failures>1);
  assert.equal(row.status,"failure");assert.ok(row.cases.some(item=>item.kind==="register-queen-entered-interior"));
});

test("the exact wait fast path matches generic scheduling and preserves king and authored-pawn obligations",()=>{
  const fixtures=[modelFor([],{}, {width:8,height:8}),modelFor([[2,1,"pawnsW"]],{}, {width:8,height:8}),
    modelFor([[4,4,"kingsB"],[4,1,"queensW"]],{}, {width:8,height:8}),
    modelFor([[34,77,"pawnsW"],[35,78,"pawnsB"],[35,79,"pawnsB"]],{}, {source:"state_blocks/black_input_gate.txt",width:45,height:85})];
  for(const model of fixtures){
    const passed=applyRegisterQueenAuditMove(model,model.root,{side:"B",kind:"pass",pass:true});
    assert.deepEqual(chooseRegisterQueenWhiteReply(model,passed),chooseRegisterQueenWhiteReply(model,passed,{forceGenericFallback:true}));
  }
  assert.equal(chooseRegisterQueenWhiteReply(fixtures[2],applyRegisterQueenAuditMove(fixtures[2],fixtures[2].root,{side:"B",kind:"pass",pass:true})).captured,"kingsB");
  assert.equal(chooseRegisterQueenWhiteReply(fixtures[3],applyRegisterQueenAuditMove(fixtures[3],fixtures[3].root,{side:"B",kind:"pass",pass:true})).captured,"pawnsB");
  for(const pieces of [[],[[2,2,"pawnsB"],[2,1,"pawnsW"],[0,2,"pawnsB"]],[[3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],[2,2,"pawnsW"],[3,1,"pawnsW"],[4,2,"pawnsW"]]]){
    const input=template(pieces,{width:7,height:7}),options={maxQueens:2,halo:1,maxNodes:64,maxEdges:512,maxPlies:16,criterionClosure:false,relevanceMode:"full"},shape=regions(input);
    assert.deepEqual(auditRegisterQueenAttacks(input,options,{regions:shape}),auditRegisterQueenAttacks(input,options,{regions:shape,forceGenericFallback:true}));
  }
});
