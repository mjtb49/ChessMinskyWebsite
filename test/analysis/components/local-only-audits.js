import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {localAuditSetup,scopedBlackReplies} from "../../../src/analysis/components/interior-analysis.js";
import {auditBlackDeviation,compileBlackDeviationAudit} from "../../../src/analysis/search/black-deviation-audit.js";
import {auditWhiteQueenRelease,compileWhiteQueenReleaseAudit} from "../../../src/analysis/search/white-queen-release-audit.js";
import {compileReleaseInvariants,checkReleaseInvariants} from "../../../src/analysis/components/release-invariants.js";
import {hasLocalAuditAttackerModel} from "../../../src/analysis/components/black-component-criteria.js";

const bounds={minX:0,minY:0,maxX:6,maxY:6},template={id:0,source:"synthetic/local-only.txt",width:7,height:7,pieces:[[1,1,"queensW"],[5,5,"queensW"],[3,3,"queensB"]]};
test("automated local setup removes original mobile and injected register queens without mutating the template",()=>{
  const state=localAuditSetup(template.pieces,[["4,4","queensB"]]);
  assert.equal([...state.originalBoard.values()].includes("queensB"),false);assert.equal([...state.board.values()].includes("queensB"),false);
  assert.equal(state.removedRegisterQueens,2);assert.deepEqual(state.setup,[["3,3",null],["4,4",null]]);
  assert.equal(template.pieces.filter(piece=>piece[2]==="queensB").length,1);
  const replaced=localAuditSetup(template.pieces,[["3,3","pawnsW"]]);
  assert.equal(replaced.board.get("3,3"),"pawnsW");assert.deepEqual(replaced.setup,[["3,3","pawnsW"]]);
});
test("original trapped construction queens remain protected actors",()=>{
  const pieces=[[3,3,"queensB"],...[-1,0,1].flatMap(dx=>[-1,0,1].filter(dy=>dx||dy).map(dy=>[3+dx,3+dy,"pawnsB"]))];
  const state=localAuditSetup(pieces),baseline=compileReleaseInvariants({...template,pieces},{initialBoard:state.originalBoard});
  assert.equal(state.board.get("3,3"),"queensB");assert.deepEqual(state.protectedQueenOrigins,["3,3"]);
  assert.ok(baseline.immobileActors.some(actor=>actor.piece==="queensB"));
  state.board.delete("3,2");assert.ok(checkReleaseInvariants(state.board,{baseline}).violations.some(item=>item.piece==="queensB"&&item.kind==="initially-immobile-black-piece-mobile"));
});
test("manual reply enumeration retains queens by default while automatic callers can exclude them",()=>{
  const board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  assert.ok(scopedBlackReplies(board,bounds).some(move=>move.piece==="queensB"));
  const replies=scopedBlackReplies(board,bounds,{registerQueens:false,allowBlackPass:true});
  assert.deepEqual(replies.map(move=>move.kind),["pass"]);
});
test("standard audits neither deploy register queens nor allow their supplied board interactions",()=>{
  const row=auditBlackDeviation(template,[{id:"initial",setup:[["4,4","queensB"]]}],{allowBlackPass:true,maxNodes:1,maxEdges:2,maxPlies:4});
  assert.equal(row.coverage.registerQueenBudget,0);assert.equal(row.coverage.initialCandidates,0);assert.equal(row.coverage.queenDeployments,0);
  assert.ok(row.coverage.abstractBlackPasses>0);assert.ok(row.cases.every(item=>item.witness.every(move=>move.piece!=="queensB"&&move.captured!=="queensB"&&!move.deploy)));
  assert.throws(()=>auditBlackDeviation(template,[{id:"initial",setup:[]}],{maxQueens:1}),/do not exist/);
});
test("release audits erase queen blockers and attackers before every programmed response",()=>{
  const phase={id:"start",setup:[["4,4","queensB"]],stateQueenOrigin:[1,1]},boards=[];
  const row=auditWhiteQueenRelease(template,[phase],{allowBlackPass:true,maxNodes:2,maxEdges:4,maxPlies:8},{regions:{bounds},chooseResponse:(board,{history})=>{
    boards.push([...board.values()]);return history.length?{ok:true,from:[5,5],to:[5,4],piece:"queensW",captured:null}:{ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null};
  }});
  assert.ok(boards.length>=2);assert.ok(boards.every(pieces=>!pieces.includes("queensB")));
  assert.equal(row.coverage.abstractBlackPasses,1);assert.equal(row.coverage.endpoints,1);
  assert.ok(row.cases.every(item=>item.witness.every(move=>move.piece!=="queensB"&&move.captured!=="queensB"&&!move.deploy)));
});
test("current report metadata cannot be confused with the former queen-inclusive model",()=>{
  const templates=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url))).templates;
  for(const compile of [compileBlackDeviationAudit,compileWhiteQueenReleaseAudit]){const report=compile(templates,{},()=>{},{includeSource:()=>false});
    assert.equal(report.format,"minsky-black-deviation-audit/v3");assert.equal(hasLocalAuditAttackerModel(report.attackerModel),true);
    assert.equal(hasLocalAuditAttackerModel(report.invariants.automatedAttackers),true);
  }
});
