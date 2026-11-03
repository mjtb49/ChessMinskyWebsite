import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {auditWhiteQueenRelease,whiteQueenReleaseArrangements} from "../dist/white-queen-release-audit.js";
import {auditBlackDeviation} from "../dist/black-deviation-audit.js";
import {deviationRegions} from "../dist/black-deviation-regions.js";

const template={id:"stop-fixture",source:"transitions/synthetic_refuted.txt",width:9,height:9,
  pieces:[[6,6,"queensW"],[7,7,"queensW"],[4,4,"rooksB"],[3,4,"pawnsB"],[5,4,"pawnsB"],[4,3,"pawnsB"],[4,5,"pawnsB"]]};
const arrangement={id:"start",stateQueenOrigin:[6,6],setup:[]};

test("one real release counterexample settles its universal claim without counting unexamined siblings as tests",()=>{
  const execution={chooseResponse:()=>({ok:true,from:[6,6],to:[6,5],piece:"queensW",captured:null})};
  const all=auditWhiteQueenRelease(template,[arrangement],{maxNodes:20,maxEdges:100},execution);
  const stopped=auditWhiteQueenRelease(template,[arrangement],{maxNodes:20,maxEdges:100,stopAfterCounterexample:true},execution);
  assert.equal(stopped.status,"failure");assert.equal(stopped.coverage.failures,1);assert.equal(stopped.coverage.blackMoves,1);
  assert.ok(all.coverage.failures>stopped.coverage.failures);assert.equal(stopped.coverage.pendingPositions,0);
  assert.equal(stopped.coverage.counterexampleStops,1);assert.equal(stopped.coverage.retiredPositionsAfterCounterexample,1);
  assert.ok(stopped.coverage.knownRepliesAfterCounterexample>0);assert.equal(stopped.coverage.searchComplete,false);
  assert.equal(stopped.coverage.outcomesByStatus.failure,1);assert.equal(stopped.coverage.inconclusive,0);
  assert.equal(stopped.cases[0].witness.at(-1).side,"B","The counterexample is a real Black move, not a manufactured White response.");
});

test("standard early settlement still examines every initial Black probe and preserves its outcome distribution",()=>{
  const options={maxNodes:10,maxEdges:100,maxPlies:8,maxFrontier:100,maxQueens:0};
  const all=auditBlackDeviation(template,[arrangement],options),stopped=auditBlackDeviation(template,[arrangement],{...options,stopAfterCounterexample:true});
  assert.equal(stopped.status,"failure");assert.equal(stopped.coverage.initialExhaustive,true);
  assert.equal(stopped.coverage.initialLocalMovesTested,all.coverage.initialLocalMovesTested);
  assert.equal(stopped.coverage.initialCandidatesTested,all.coverage.initialCandidatesTested);
  assert.equal(stopped.coverage.counterexampleStops,1);assert.equal(stopped.coverage.frontierRemaining,0);
  assert.equal(Object.values(stopped.coverage.outcomesByStatus).reduce((a,b)=>a+b,0),stopped.coverage.blackMoves+stopped.coverage.setupFailures);
});

test("neither search order turns temporary JZ bishop targeting into a current counterexample",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="state_blocks/jz.txt"),all=whiteQueenReleaseArrangements(templates).get(template.source);
  const phase=all.find(a=>a.id==="release-20-critical-both-absent"),regions=deviationRegions(template,all.map(a=>a.stateQueenOrigin));
  const options={maxNodes:512,maxEdges:512,maxPlies:128,stopAfterCounterexample:true};
  const shallow=auditWhiteQueenRelease(template,[phase],options,{regions});
  const balanced=auditWhiteQueenRelease(template,[phase],{...options,searchOrder:"balanced"},{regions});
  for(const row of [shallow,balanced]){
    assert.equal(row.coverage.failures,0);assert.ok(row.coverage.pendingPositions>0);
    assert.equal(row.coverage.retiredPositionsAfterCounterexample,0);assert.equal(row.coverage.searchComplete,false);
    assert.ok(row.cases.every(c=>c.kind!=="gate-bishop-can-reach-entrance"));
  }
});
