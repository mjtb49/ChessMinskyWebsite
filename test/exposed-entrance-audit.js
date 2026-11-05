import test from "node:test";
import assert from "node:assert/strict";
import {auditExposedEntrances,compileExposedEntranceAudit,summarizeExposedEntrances} from "../dist/exposed-entrance-audit.js";
import {auditBlackDeviation} from "../dist/black-deviation-audit.js";
import {auditWhiteQueenRelease} from "../dist/white-queen-release-audit.js";
import {savedLocalAuditOptions} from "../tools/local-audit-options.js";
import {LOCAL_AUDIT_ATTACKER_MODEL} from "../dist/black-component-criteria.js";

const template={id:0,source:"misc/entrance-fixture.txt",width:5,height:5,
  flags:{pathEntrance:{north:[[2,0]]}},pieces:[[2,3,"pawnsW"],[1,2,"pawnsW"]]};

test("exposed entrance failures retain exact coordinates and actual short defender chains",()=>{
  const result=auditExposedEntrances(template),failure=result.failures.find(item=>item.square.join()==="2,3");
  assert.equal(result.status,"failure");assert.equal(result.requiredDefenders,5);
  assert.deepEqual(result.defenseSafety,{preserveOriginalBlackImmobility:true,checkBlackBlockerReplies:true,excludeRegisterQueenReplies:true});
  assert.equal(result.total,result.defended+result.failures.length);
  assert.equal(failure.exposed,true);assert.equal(failure.defenderCount,1);
  assert.deepEqual(failure.defenders.map(item=>[item.from,item.piece]),[[[1,2],"pawnsW"]]);
  const excluded={...template,source:"transitions/entrance-fixture.txt"},report=compileExposedEntranceAudit([template,excluded]);
  assert.equal(report.status,"failure");assert.equal(report.summary.failedComponents,1);assert.equal(report.summary.excludedComponents,1);
  assert.deepEqual(report.summary,summarizeExposedEntrances(report.templates));
});

test("unsafe exposure has its own count and evidence and never satisfies an entrance",()=>{
  const unsafe={id:1,source:"misc/unsafe-entrance-fixture.txt",width:10,height:10,
    flags:{pathEntrance:{north:[[4,0]]}},pieces:[
      [3,7,"rooksB"],[2,7,"pawnsB"],[4,7,"pawnsB"],[3,6,"pawnsB"],[3,8,"pawnsB"],
      [2,6,"pawnsW"],[3,5,"pawnsW"],[4,6,"pawnsW"],[5,5,"bishopsW"],
      [6,4,"queensW"],[7,3,"queensW"],[8,2,"queensW"],
    ]};
  const result=auditExposedEntrances(unsafe),evidence=result.unsafeExposedDefenses.find(chain=>chain.square.join()==="4,6");
  assert.equal(evidence.classification,"unsafe");assert.equal(evidence.defenders.length,4);assert.equal(evidence.geometricDefenderCount,5);
  assert.ok(result.unsafeExposedSquares>0);assert.equal(result.unsafeExposedSquares,result.unsafeExposedDefenses.length);
  assert.equal(result.exposedSquares,result.defendedExposedSquares+result.vulnerableExposedSquares+result.unsafeExposedSquares);
  const failure=result.failures.find(item=>item.square.join()==="4,6");
  assert.equal(failure.classification,"unsafe");assert.equal(failure.reason,"no-five-safe-defender-chain");
  const report=compileExposedEntranceAudit([unsafe]);
  assert.equal(report.summary.unsafeExposedSquares,result.unsafeExposedSquares);
  assert.equal(report.summary.exposedSquares,report.summary.defendedExposedSquares+report.summary.vulnerableExposedSquares+report.summary.unsafeExposedSquares);
});

test("a structural failure does not suppress local Black moves or fabricate failed probes",()=>{
  const row=auditBlackDeviation(template,[{id:"initial",setup:[]}],{allowBlackPass:true,maxNodes:2,maxEdges:4,maxPlies:6});
  assert.equal(row.entranceExposure.status,"failure");assert.equal(row.overallStatus,"failure");
  assert.equal(row.coverage.failures,0);assert.ok(row.coverage.abstractBlackPasses>0);
  assert.equal(row.coverage.blackMoves,row.coverage.abstractBlackPasses);
  assert.equal(row.cases.some(item=>item.status==="failure"),false);
});

test("release continues through its endpoint independently of a failed entrance obligation",()=>{
  const t={...template,pieces:[...template.pieces,[0,0,"queensW"],[4,4,"queensW"]]};
  const row=auditWhiteQueenRelease(t,[{id:"initial",setup:[],stateQueenOrigin:[0,0]}],
    {allowBlackPass:true,maxNodes:2,maxEdges:4,maxPlies:6},{chooseResponse:(board,{history})=>history.length?
      {ok:true,from:[4,4],to:[4,3],piece:"queensW",captured:null}:{ok:true,from:[0,0],to:[0,1],piece:"queensW",captured:null}});
  assert.equal(row.entranceExposure.status,"failure");assert.equal(row.overallStatus,"failure");
  assert.equal(row.status,"bounded-no-counterexample");assert.equal(row.coverage.failures,0);
  assert.equal(row.coverage.blackMoves,1);assert.equal(row.coverage.endpoints,1);
});

test("historical options lose queen resources and non-pipe deeper overrides while explicit new settings remain explicit",()=>{
  const old={options:{maxQueens:3,maxEdges:8192,phaseOptions:{
    "state_blocks/jz.txt":{"release-1":{maxEdges:65536}},"misc/pipe_l_leak.txt":{"release-0":{maxEdges:512,maxPlies:48}}}}};
  const migrated=savedLocalAuditOptions(old,{release:true});
  assert.equal(migrated.maxQueens,0);assert.equal(migrated.maxEdges,8192);
  assert.deepEqual(Object.keys(migrated.phaseOptions),["misc/pipe_l_leak.txt"]);
  assert.equal(old.options.maxQueens,3);assert.equal({...migrated,maxQueens:2}.maxQueens,2,"Explicit caller options remain available for the audit's rejection check");
  const current={...old,attackerModel:{...LOCAL_AUDIT_ATTACKER_MODEL},options:{...old.options,maxQueens:0}};
  assert.deepEqual(savedLocalAuditOptions(current,{release:true}),current.options,"Current-model phase budgets are retained");
});
