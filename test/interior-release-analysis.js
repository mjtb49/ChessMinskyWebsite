import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {auditWhiteQueenRelease,releaseTranspositionKey,whiteQueenReleaseArrangements,compileWhiteQueenReleaseAudit} from "../dist/white-queen-release-audit.js";
import {deviationReplay,deviationPendingReplies,deviationMoveText} from "../dist/black-deviation-review.js";

const template={id:"pass-fixture",source:"transitions/pass-fixture.txt",width:8,height:8,
  pieces:[[1,1,"queensW"],[4,4,"queensW"]]};
const phase={id:"start",label:"Abstract tempo",stateQueenOrigin:[1,1],setup:[]};
const chooseResponse=(board,{history})=>history.length
  ?{ok:true,from:[4,4],to:[4,3],piece:"queensW",captured:null}
  :{ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null};

test("an explicit abstract Black pass supplies a local tempo and preserves replay occupancy",()=>{
  const row=auditWhiteQueenRelease(template,[phase],{allowBlackPass:true},{chooseResponse});
  assert.equal(row.status,"bounded-no-counterexample");
  assert.equal(row.coverage.abstractBlackPasses,1);
  assert.equal(row.coverage.blackMoves,1);
  assert.equal(row.coverage.endpoints,1);
  const item=row.cases.find(c=>c.status==="endpoint"),pass=item.witness[1];
  assert.equal(pass.pass,true);assert.equal(pass.side,"B");assert.equal(pass.from,undefined);
  assert.match(deviationMoveText(pass),/abstract move elsewhere/);
  const entry={template:row,item};
  assert.deepEqual(deviationReplay(entry,1).board,deviationReplay(entry,2).board);
  assert.equal(deviationReplay(entry,3).board.get("4,3"),"queensW");
});

test("pending reply cursors reconstruct abstract passes and ordinary moves exactly",()=>{
  const t={...template,pieces:[...template.pieces,[5,5,"pawnsB"]]};
  const row=auditWhiteQueenRelease(t,[phase],{allowBlackPass:true,maxNodes:1,maxEdges:1,maxPlies:10},{chooseResponse});
  const item=row.cases.find(c=>c.pendingBlackReplyCursor);assert.ok(item);
  assert.equal(item.allowBlackPass,true);
  const remaining=deviationPendingReplies({template:row,item});
  assert.equal(remaining.length,item.pendingBlackReplyCursor.total-item.pendingBlackReplyCursor.offset);
  assert.equal(remaining.at(-1).pass,true);
});

test("abstract pass history is safe for exact transposition keys",()=>{
  const board=new Map([["1,1","queensW"]]),identities=new Map([["1,1","state-queen"]]);
  const node={board,identities,owners:new Map(),queen:[1,1],history:[]};
  const policy={actors:[],kingOrigins:[]},options={phasePolicy:true,stateQueenOrigin:[1,1]};
  const before=releaseTranspositionKey(node,board,policy,options);
  assert.equal(releaseTranspositionKey({...node,history:[{side:"B",pass:true,kind:"pass"}]},board,policy,options),before);
});

test("the real gate planner continues after abstract Black passes",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../dist/data/templates.json",import.meta.url),"utf8"));
  const gate=templates.find(t=>t.source==="state_blocks/gate_bottom_to_top.txt");
  const phase=whiteQueenReleaseArrangements(templates).get(gate.source)[1];
  const row=auditWhiteQueenRelease(gate,[phase],{isolateInteriors:true,allowBlackPass:true,maxNodes:16,maxEdges:48,maxPlies:32});
  assert.ok(row.coverage.abstractBlackPasses>0);
  assert.equal(row.coverage.failures,0);
});

test("targeted pocket diagnostics and checkpoint signatures preserve scoped budgets",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../dist/data/templates.json",import.meta.url),"utf8"));
  const source="state_blocks/gate_bottom_to_top.txt",id=`release-0@${source}@0,0/interior-2`;
  const requests=[],execution={chooseResponse:()=>({ok:false,status:"component-context-required",reason:"Fixture stop"}),
    savePhase:request=>requests.push(request)};
  const options={sourceFilter:source,arrangementFilter:id,maxNodes:1,maxEdges:1,
    phaseOptions:{[source]:{[id]:{maxEdges:7}}}};
  const report=compileWhiteQueenReleaseAudit(templates,options,()=>{},execution);
  assert.equal(report.summary.arrangements,1);
  assert.equal(report.templates[0].coverage.arrangementCoverage[0].id,id);
  assert.equal(report.templates[0].coverage.arrangementCoverage[0].effectiveOptions.maxEdges,7);
  assert.equal(requests[0].options.arrangementFilter,id);
  assert.deepEqual(requests[0].options.interiorPhaseOptions,{[id]:{maxEdges:7}});
});
