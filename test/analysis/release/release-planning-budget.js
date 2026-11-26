import test from "node:test";
import assert from "node:assert/strict";
import {retryWhiteReleasePlanning} from "../../../src/strategy/release/release-planning-budget.js";

const limited={ok:false,status:"inconclusive",candidateCount:2};
const opening={opening:{kind:"blockade-pawn",to:[23,9]}};

test("adaptive planning retries an existing opening in increasing budgets and stops at its first supported reply",()=>{
  const calls=[],events=[],supported={ok:true,from:[24,9],to:[23,9],piece:"queensW",release:{expandedNodes:686}};
  const result=retryWhiteReleasePlanning(limited,{initialMaxNodes:64,continuation:opening,
    choose:maxNodes=>{calls.push(maxNodes);return maxNodes>=1024?supported:limited;},onAttempt:attempt=>events.push(attempt)});
  assert.deepEqual(calls,[256,1024]);assert.equal(result.reply,supported);assert.equal(result.rescued,true);
  assert.equal(result.maxPlanNodes,1024);assert.deepEqual(result.attempts,events);
  assert.deepEqual(events,[{maxPlanNodes:256,ok:false,status:"inconclusive",candidateCount:2},
    {maxPlanNodes:1024,ok:true,status:"supported",winningPlanExpandedNodes:686}]);
  assert.deepEqual(opening,{opening:{kind:"blockade-pawn",to:[23,9]}});
});

test("unsupported continuation with an active opening is retried but stays unresolved when every budget fails",()=>{
  const unsupported={ok:false,status:"no-local-candidate",candidateCount:0},calls=[];
  const result=retryWhiteReleasePlanning(unsupported,{initialMaxNodes:64,continuation:opening,choose:maxNodes=>{calls.push(maxNodes);return unsupported;}});
  assert.deepEqual(calls,[256,1024,4096]);assert.equal(result.rescued,false);assert.equal(result.reply,unsupported);
  assert.equal(result.maxPlanNodes,4096);assert.equal(result.attempts.length,3);
});

test("larger configured planning limits are never lowered or retried at the same level",()=>{
  for(const [initialMaxNodes,expected]of [[256,[1024,4096]],[512,[1024,4096]],[1024,[4096]],[4096,[]],[8192,[]]]){
    const calls=[],result=retryWhiteReleasePlanning(limited,{initialMaxNodes,choose:maxNodes=>{calls.push(maxNodes);return limited;}});
    assert.deepEqual(calls,expected);assert.equal(result.maxPlanNodes,expected.at(-1)??initialMaxNodes);
  }
});

test("context, input choices, invalid positions and absent openings cannot be hidden by adaptive planning",()=>{
  for(const reply of [
    {ok:true,status:"candidate-line"},
    {ok:false,status:"context-required"},
    {ok:false,status:"authored-choice-required"},
    {ok:false,status:"release-invariant-violation",invariantFailure:true},
    {ok:false,status:"inconclusive",invariantFailure:true,candidateCount:2},
    {ok:false,status:"inconclusive",endpointReached:true,candidateCount:2},
    {ok:false,status:"unsafe-guardian-capture"},
  ]){
    const result=retryWhiteReleasePlanning(reply,{initialMaxNodes:64,continuation:opening,choose:()=>assert.fail("unrelated stop was retried")});
    assert.equal(result.reply,reply);assert.deepEqual(result.attempts,[]);assert.equal(result.rescued,false);
  }
  for(const status of ["inconclusive","no-local-candidate"]){
    const result=retryWhiteReleasePlanning({ok:false,status,candidateCount:0},{initialMaxNodes:64,choose:()=>assert.fail("missing opening was invented")});
    assert.deepEqual(result.attempts,[]);
  }
});

test("a retry that discovers a context gap stops immediately and retains that exact diagnosis",()=>{
  const context={ok:false,status:"context-required",reason:"The bishop can enter unknown neighboring geometry."},calls=[];
  const result=retryWhiteReleasePlanning(limited,{initialMaxNodes:64,continuation:opening,choose:maxNodes=>{calls.push(maxNodes);return context;}});
  assert.deepEqual(calls,[256]);assert.equal(result.reply,context);assert.equal(result.rescued,false);
});

test("planning attempt records are protected from observer mutation and invalid schedules are rejected",()=>{
  const result=retryWhiteReleasePlanning(limited,{initialMaxNodes:64,levels:[256],choose:()=>limited,onAttempt:attempt=>{attempt.maxPlanNodes=1;}});
  assert.equal(result.attempts[0].maxPlanNodes,256);
  for(const levels of [[256,256],[1024,256],[0],[1.5],null])assert.throws(()=>retryWhiteReleasePlanning(limited,{initialMaxNodes:64,levels,choose:()=>limited}),/retry levels/);
  assert.throws(()=>retryWhiteReleasePlanning(limited,{initialMaxNodes:0,choose:()=>limited}),/initial White planning/);
});
