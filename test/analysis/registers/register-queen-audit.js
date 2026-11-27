import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {WHITE_CAPTURE_POLICY_VERSION} from "../../../src/strategy/white/white-strategy.js";
import {createRegisterQueenAuditModel,registerQueenBoard,registerQueenBlackReplies,applyRegisterQueenAuditMove,checkRegisterQueenAuditState,chooseRegisterQueenWhiteReply,registerQueenAuditStateKey,auditRegisterQueenAttacks,compileRegisterQueenAudit,summarizeRegisterQueenAudit} from "../../../src/analysis/search/register-queen-audit.js";
const fixture=(pieces=[],extra={})=>({source:"synthetic/register-queens.txt",width:7,height:7,pieces,...extra});
const modelFor=(template,options={},interior=[])=>createRegisterQueenAuditModel(template,options,{regions:{...deviationRegions(template),interior:new Set(interior)}});
const move=(model,state,side,from,to,extra={})=>applyRegisterQueenAuditMove(model,state,{side,from,to,piece:extra.deploy?"queensB":registerQueenBoard(model,state).get(from.join(",")),captured:registerQueenBoard(model,state).get(to.join(","))??null,...extra});

test("five physical queens are supported without converting frozen local actors into attackers",()=>{
  const model=modelFor(fixture([[2,2,"bishopsB"],[4,4,"pawnsB"]]),{maxQueens:5,initialQueens:[[-1,0],[-1,1],[-1,2],[-1,3],[-1,4]]});
  const replies=registerQueenBlackReplies(model,model.root);
  assert.equal(model.root.usedQueens,5);assert.equal(replies.some(m=>m.deploy),false);
  assert.equal(new Set(replies.filter(m=>!m.pass).map(m=>m.from.join(","))).size,5);
  assert.equal(replies.some(m=>m.piece==="bishopsB"||m.piece==="pawnsB"),false);
  assert.throws(()=>move(model,model.root,"B",[4,4],[4,3]),/frozen/);
});

test("a register taking the new JZDEC bottom rook from either diagonal meets the designated queen",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
  const bottom=templates.find(t=>t.source==="state_caps/jzdec_state_bottom.txt");
  const model=createRegisterQueenAuditModel(bottom);
  for(const file of [264,266]){
    let state=move(model,model.root,"B",[file,model.bounds.maxY],[file,40],{deploy:true});
    assert.ok(checkRegisterQueenAuditState(model,state).ok);
    const wait=chooseRegisterQueenWhiteReply(model,state);
    assert.equal(wait.pass,true);
    state=applyRegisterQueenAuditMove(model,state,wait);
    assert.ok(checkRegisterQueenAuditState(model,state).ok);
    state=move(model,state,"B",[file,40],[265,39],{captured:"rooksW"});
    assert.ok(checkRegisterQueenAuditState(model,state).ok);
    const reply=chooseRegisterQueenWhiteReply(model,state);
    assert.deepEqual([reply.from,reply.to,reply.piece,reply.captured],[[265,38],[265,39],"queensW","queensB"]);
    state=applyRegisterQueenAuditMove(model,state,reply);
    assert.ok(checkRegisterQueenAuditState(model,state).ok);
  }
});

test("register arrival in the fixed interior fails before its legal White recapture",()=>{
  const model=modelFor(fixture([[2,2,"pawnsW"]]),{maxQueens:1},["3,3"]);
  const arrival=registerQueenBlackReplies(model,model.root).find(m=>m.deploy&&m.to.join(",")==="3,3");
  assert.ok(arrival);const next=applyRegisterQueenAuditMove(model,model.root,arrival);
  assert.equal(checkRegisterQueenAuditState(model,next).violations[0].kind,"register-queen-entered-interior");
  const white=chooseRegisterQueenWhiteReply(model,next);assert.equal(white.captured,"queensB");
  const row=auditRegisterQueenAttacks(model.template,{maxQueens:1,maxEdges:3,maxNodes:3},{regions:model.regions});
  assert.equal(row.status,"failure");assert.equal(row.cases.find(c=>c.kind==="register-queen-entered-interior").witness.length,1);
  assert.equal(row.violationInventory.reduce((sum,item)=>sum+item.occurrences,0),row.coverage.failureViolations);
  assert.equal(row.violationInventory[0].kind,"register-queen-entered-interior");assert.equal(row.violationInventory[0].origin,null);
  assert.equal(row.searchComplete,false);assert.ok(row.coverage.testedInitialCandidates>0);
});

test("original nonpawn mobility is checked immediately after White removes a Black blocker",()=>{
  const model=modelFor(fixture([[3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],[2,1,"pawnsW"]]),{maxQueens:0});
  assert.equal(model.protectedActors.some(a=>a.piece==="rooksB"),true);
  assert.equal(checkRegisterQueenAuditState(model,model.root).ok,true);
  const after=move(model,model.root,"W",[2,1],[3,2]);
  const check=checkRegisterQueenAuditState(model,after);assert.equal(check.ok,false);
  assert.deepEqual(check.violations[0].origin,[3,3]);assert.equal(check.violations[0].movePlayed,false);
  assert.equal(after.history.length,1);
});

test("a consumed physical queen never respawns and a newly mobile original pawn still moves afterwards",()=>{
  const model=modelFor(fixture([[2,2,"pawnsB"],[2,1,"pawnsW"],[0,2,"pawnsB"]]),{maxQueens:1});
  let state=move(model,model.root,"B",[3,8],[3,2],{deploy:true,reserveAdmission:true});
  const response=chooseRegisterQueenWhiteReply(model,state);assert.deepEqual(response.from,[2,1]);
  state=applyRegisterQueenAuditMove(model,state,response);
  assert.equal([...registerQueenBoard(model,state)].some(([,piece])=>piece==="queensB"),false);
  assert.equal(registerQueenBlackReplies(model,state).some(m=>m.deploy),false);
  assert.equal(registerQueenBlackReplies(model,state).some(m=>m.from?.join(",")==="0,2"),false);
  state=move(model,state,"B",[2,2],[2,1]);assert.equal(checkRegisterQueenAuditState(model,state).ok,true);
  state=applyRegisterQueenAuditMove(model,state,chooseRegisterQueenWhiteReply(model,state));
  state=move(model,state,"B",[2,1],[2,0]);
  const violation=checkRegisterQueenAuditState(model,state).violations[0];assert.equal(violation.kind,"activated-pawn-reached-bottom");assert.deepEqual(violation.origin,[2,2]);
});

test("canonical legal admission origins have exactly the same future state and resource count",()=>{
  const model=modelFor(fixture(),{maxQueens:1});
  const a=move(model,model.root,"B",[-2,2],[2,2],{deploy:true});
  const b=move(model,model.root,"B",[2,-2],[2,2],{deploy:true});
  assert.equal(registerQueenAuditStateKey(a),registerQueenAuditStateKey(b));
  assert.equal(a.usedQueens,1);assert.equal(registerQueenBlackReplies(model,a).some(m=>m.deploy),false);
  assert.deepEqual(a.history[0].from,[-2,2]);assert.deepEqual(b.history[0].from,[2,-2]);
});

test("capture-only White waits explicitly when no capture obligation exists",()=>{
  const model=modelFor(fixture(),{maxQueens:1});
  const state=move(model,model.root,"B",[-2,2],[2,2],{deploy:true});
  const response=chooseRegisterQueenWhiteReply(model,state);
  assert.equal(response.pass,true);assert.equal(response.side,"W");assert.equal(response.from,undefined);
  assert.throws(()=>applyRegisterQueenAuditMove(model,state,{...response,from:[1,1]}),/Malformed/);
});

test("zero remaining attackers closes only the finite pass transposition graph",()=>{
  const row=auditRegisterQueenAttacks(fixture(),{maxQueens:0,maxEdges:5,criterionClosure:false});
  assert.equal(row.status,"bounded");assert.equal(row.searchComplete,true);assert.equal(row.coverage.testedBlackPasses,1);
  assert.equal(row.coverage.testedWhitePasses,1);assert.equal(row.scope.unboundedExteriorProof,false);
  const summary=summarizeRegisterQueenAudit([row]);assert.equal(summary.testedBlackTurns,1);assert.equal(summary.templates,1);assert.equal(summary.bounded,1);
  const doubled=summarizeRegisterQueenAudit([row,row]);assert.equal(doubled.maxPliesReached,row.coverage.maxPliesReached);assert.equal(doubled.testedBlackTurns,2);
});

test("the separate compiler excludes transitions and applies exact source-specific budgets",()=>{
  const a=fixture(),b=fixture([],{source:"transitions/gate.txt"});
  const report=compileRegisterQueenAudit([a,b],{maxQueens:0,sourceOptions:{[a.source]:{maxEdges:3}}});
  assert.equal(report.templates.length,1);assert.equal(report.templates[0].options.maxEdges,3);
  assert.equal(report.format,"minsky-register-queen-audit/v1");
  assert.equal(report.whitePolicyVersion,WHITE_CAPTURE_POLICY_VERSION,"New collections record the current White capture policy");
});

test("unsafe exposed queens stay uncaptured and their real causal continuation remains available",()=>{
  const pieces=[[3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],[2,2,"pawnsW"],[3,1,"pawnsW"],[4,2,"pawnsW"]];
  const model=modelFor(fixture(pieces),{maxQueens:1});
  const state=move(model,model.root,"B",[4,-2],[4,2],{deploy:true});
  const response=chooseRegisterQueenWhiteReply(model,state);
  assert.equal(response.ok,true);assert.equal(response.pass,true);
  assert.deepEqual(response.avoidedUnsafeQueens[0].square,[4,2]);assert.equal(state.history.length,1);
  let continued=applyRegisterQueenAuditMove(model,state,response);
  continued=move(model,continued,"B",[4,2],[3,1]);
  continued=applyRegisterQueenAuditMove(model,continued,chooseRegisterQueenWhiteReply(model,continued));
  continued=move(model,continued,"B",[3,1],[4,0]);
  continued=applyRegisterQueenAuditMove(model,continued,chooseRegisterQueenWhiteReply(model,continued));
  continued=move(model,continued,"B",[3,2],[3,1]);
  assert.equal(checkRegisterQueenAuditState(model,continued).violations[0].kind,"original-nonpawn-liberated");
  assert.equal(continued.history.some(move=>move.side==="W"&&move.captured==="queensB"),false);
  const safer=modelFor(fixture([...pieces,[5,1,"bishopsW"]]),{maxQueens:1});
  const safeResponse=chooseRegisterQueenWhiteReply(safer,move(safer,safer.root,"B",[4,-2],[4,2],{deploy:true}));
  // A safe first bishop capture is still forbidden when the full available
  // geometric chain cannot preserve original Black immobility.
  assert.equal(safeResponse.ok,true);assert.equal(safeResponse.pass,true);
  assert.deepEqual(safeResponse.avoidedUnsafeQueens[0].square,[4,2]);
});

test("defended and vulnerable queen targets are still captured immediately",()=>{
  const vulnerable=modelFor(fixture([[2,1,"pawnsW"]]),{maxQueens:1});
  const arrival=move(vulnerable,vulnerable.root,"B",[3,8],[3,2],{deploy:true});
  const capture=chooseRegisterQueenWhiteReply(vulnerable,arrival);assert.equal(capture.captured,"queensB");assert.deepEqual(capture.from,[2,1]);
  const defended=modelFor(fixture([1,2,3,4,5].map(n=>[n,n,"queensW"]),{width:9,height:9}),{maxQueens:1});
  const strongArrival=move(defended,defended.root,"B",[6,-2],[6,6],{deploy:true});
  const strongCapture=chooseRegisterQueenWhiteReply(defended,strongArrival);assert.equal(strongCapture.captured,"queensB");assert.deepEqual(strongCapture.from,[5,5]);
});

test("a second vulnerable queen is captured while a queen on an unsafe target survives",()=>{
  const pieces=[[3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],[2,2,"pawnsW"],[3,1,"pawnsW"],[4,2,"pawnsW"],[0,1,"pawnsW"]];
  const model=modelFor(fixture(pieces),{maxQueens:2});
  let state=move(model,model.root,"B",[4,-2],[4,2],{deploy:true});
  state=applyRegisterQueenAuditMove(model,state,chooseRegisterQueenWhiteReply(model,state));
  state=move(model,state,"B",[-2,1],[-1,2],{deploy:true});
  const response=chooseRegisterQueenWhiteReply(model,state);assert.deepEqual(response.to,[-1,2]);assert.equal(response.captured,"queensB");
  state=applyRegisterQueenAuditMove(model,state,response);assert.equal(registerQueenBoard(model,state).get("4,2"),"queensB");
  state=applyRegisterQueenAuditMove(model,state,{side:"B",kind:"pass",pass:true});
  assert.equal(chooseRegisterQueenWhiteReply(model,state).pass,true);
});

test("after a capture uncovers another queen, a Black pass still requires its physical recapture",()=>{
  const model=modelFor(fixture([[0,0,"rooksW"]]),{maxQueens:2,initialQueens:[[-1,0],[-2,0]]});
  let state=applyRegisterQueenAuditMove(model,model.root,{side:"B",kind:"pass",pass:true});
  let response=chooseRegisterQueenWhiteReply(model,state);assert.equal(response.captured,"queensB");assert.deepEqual(response.to,[-1,0]);
  state=applyRegisterQueenAuditMove(model,state,response);
  state=applyRegisterQueenAuditMove(model,state,{side:"B",kind:"pass",pass:true});
  response=chooseRegisterQueenWhiteReply(model,state);assert.equal(response.captured,"queensB");assert.deepEqual(response.to,[-2,0]);
  assert.deepEqual(response.from,[-1,0]);
});

test("the new strict nonpawn criterion has no historical HALT rook-shuffle exemption",()=>{
  const model=modelFor(fixture([[25,20,"rooksB"],[24,20,"pawnsB"],[26,20,"pawnsB"],[25,19,"kingsB"],[25,21,"pawnsB"],[23,19,"pawnsW"]],{source:"state_caps/halt_state_top.txt",width:30,height:24}),{maxQueens:0});
  const state=move(model,model.root,"W",[23,19],[24,20]);
  assert.equal(checkRegisterQueenAuditState(model,state).violations[0].kind,"original-nonpawn-liberated");
});

test("the finite search completes the root inventory before visiting deeper nodes",()=>{
  const template=fixture([[2,2,"pawnsW"]]),model=modelFor(template,{maxQueens:1,maxNodes:1,maxEdges:2000,criterionClosure:false});
  const row=auditRegisterQueenAttacks(template,model.settings,{regions:model.regions});
  assert.equal(row.coverage.testedInitialCandidates,row.coverage.initialCandidates);
  assert.equal(row.coverage.expandedNodes,1);assert.ok(row.coverage.pendingUnexpandedPositions>0);
  assert.equal(row.searchComplete,false);assert.equal(row.kindCounts["node-budget"],1);
});

test("a previously exposed gate square with no remaining actual defender permits a continuing White wait",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
  const template=templates.find(t=>t.source==="state_blocks/gate_bottom_to_top.txt"),model=createRegisterQueenAuditModel(template);
  let state=move(model,model.root,"B",[19,-2],[21,0],{deploy:true});
  let response=chooseRegisterQueenWhiteReply(model,state);assert.equal(response.pass,true);
  state=applyRegisterQueenAuditMove(model,state,response);
  state=move(model,state,"B",[17,-2],[20,1],{deploy:true});
  response=chooseRegisterQueenWhiteReply(model,state);
  assert.equal(response.ok,true);assert.equal(response.pass,true);
  assert.equal(checkRegisterQueenAuditState(model,state).ok,true);
  state=applyRegisterQueenAuditMove(model,state,response);
  assert.ok(registerQueenBlackReplies(model,state).length>1);assert.equal(state.usedQueens,2);
});

test("the BLACK-input unsafe aperture never invokes the old rejected defender capture",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
  const template=templates.find(t=>t.source==="state_blocks/black_input_gate.txt"),model=createRegisterQueenAuditModel(template);
  assert.equal(model.policy.source,template.source);
  let state=move(model,model.root,"B",[39,-2],[39,41],{deploy:true});
  const response=chooseRegisterQueenWhiteReply(model,state);
  assert.equal(response.ok,true);assert.equal(response.captured,undefined);
  assert.equal(response.pass,true);assert.deepEqual(response.avoidedUnsafeQueens[0].square,[39,41]);
  state=applyRegisterQueenAuditMove(model,state,response);
  assert.equal(registerQueenBoard(model,state).get("39,41"),"queensB");
  assert.ok(registerQueenBlackReplies(model,state).some(reply=>reply.from?.join(",")==="39,41"));
});

test("balanced and breadth-first orders exhaust the same tiny finite graph without a false ply frontier",()=>{
  const template=fixture([],{width:2,height:2});
  const options={maxQueens:1,initialQueens:[[-1,0]],halo:1,maxNodes:1000,maxEdges:10000,maxPlies:26,criterionClosure:false};
  const balanced=auditRegisterQueenAttacks(template,options),breadth=auditRegisterQueenAttacks(template,{...options,searchOrder:"breadth-first"});
  assert.equal(balanced.searchComplete,true);assert.equal(breadth.searchComplete,true);
  assert.equal(balanced.status,breadth.status);assert.equal(balanced.coverage.failures,0);assert.equal(balanced.coverage.pendingPositions,0);
  assert.equal(balanced.coverage.initialCandidates,balanced.coverage.testedInitialCandidates);
});
