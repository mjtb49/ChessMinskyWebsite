import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRegisterQueenAuditModel,registerQueenCriterionCertificate,auditRegisterQueenAttacks,registerQueenResources,registerQueenBlackReplies,applyRegisterQueenAuditMove,chooseRegisterQueenWhiteReply,checkRegisterQueenAuditState} from "../../../src/analysis/search/register-queen-audit.js";
const template=pieces=>({source:"test/criterion-discharge.txt",width:12,height:11,pieces});
const regions=interior=>({bounds:{minX:0,minY:0,maxX:11,maxY:10},interior:new Set(interior),corridors:new Set(),boundary:new Set(),interiorAreas:[]});

test("empty immutable failure domains receive an explicit certificate rather than fictitious graph coverage",()=>{
  const root=template([[2,2,"pawnsW"]]),row=auditRegisterQueenAttacks(root,{maxQueens:5},{regions:regions([])});
  assert.equal(row.status,"bounded");assert.equal(row.searchComplete,true);
  assert.equal(row.analysisMethod,"structural-criterion-discharge");assert.equal(row.graphExhausted,false);
  assert.equal(row.criterionCertificate.kind,"empty-failure-domains");
  assert.equal(row.coverage.criterionCertificates,1);assert.equal(row.coverage.testedBlackTurns,0);
  assert.equal(row.coverage.expandedNodes,0);assert.equal(row.coverage.pendingPositions,0);
  assert.equal(row.cases[0].witness.length,0);assert.equal(row.cases[0].kind,"empty-failure-domains");
  assert.equal(row.scope.unboundedExteriorProof,false);
  const enumerated=auditRegisterQueenAttacks(root,{maxQueens:1,maxEdges:3,criterionClosure:false},{regions:regions([])});
  assert.equal(enumerated.criterionCertificate,null);assert.equal(enumerated.analysisMethod,"component-contact-horizon-search");
  assert.equal(enumerated.coverage.testedBlackTurns,3);assert.ok(enumerated.pendingPositions>0);
});

test("live interior, nonpawn, pawn and mandatory-policy obligations prevent structural discharge",()=>{
  const bare=createRegisterQueenAuditModel(template([]),{}, {regions:regions([])});
  assert.ok(registerQueenCriterionCertificate(bare));
  assert.equal(registerQueenCriterionCertificate({...bare,regions:{...bare.regions,interior:new Set(["3,3"])}}),null);
  assert.equal(registerQueenCriterionCertificate({...bare,protectedActors:[{id:"protected"}]}),null);
  const lowPawn=createRegisterQueenAuditModel(template([[3,5,"pawnsB"],[3,4,"pawnsW"]]),{}, {regions:regions([])});
  assert.equal(registerQueenCriterionCertificate(lowPawn),null);
  assert.equal(registerQueenCriterionCertificate({...bare,policy:{...bare.policy,captureExceptions:[{to:[1,1]}]}}),null);
  assert.throws(()=>auditRegisterQueenAttacks(template([]),{initialQueens:[[1,1]]},{regions:regions([])}),/exterior/);
});

test("the empty domains and the two unperforated pipe horizon bounds receive distinct certificates",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
  for(const source of ["misc/pipe_quantum.txt","misc/wall_vertical.txt"]){
    const row=auditRegisterQueenAttacks(templates.find(item=>item.source===source));
    assert.equal(row.analysisMethod,"structural-criterion-discharge",source);
    assert.deepEqual([row.rootActors.protectedNonpawns,row.rootActors.eligiblePawns,row.scope.hasInterior],[0,0,false]);
  }
  for(const item of templates.filter(item=>/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(item.source))){
    const model=createRegisterQueenAuditModel(item),certificate=registerQueenCriterionCertificate(model);
    if(item.source.includes("_no_leak")){
      assert.equal(certificate.kind,"pawn-distance-beyond-horizon");
      const result=auditRegisterQueenAttacks(item);
      assert.equal(result.criterionCertificate.kind,result.cases[0].kind);assert.equal(result.graphExhausted,false);
      assert.equal(result.coverage.testedBlackTurns,0);assert.equal(result.status,"bounded");
    }else assert.equal(certificate,null);
    assert.ok(model.eligiblePawns.length>0,item.source);
  }
});

test("physical resources decrease after each capture and the current target plus unused reserve are both counted",()=>{
  const root=template([1,2,3,4,5].map(n=>[n,n,"queensW"])),model=createRegisterQueenAuditModel(root,{maxQueens:3},{regions:regions([])});
  let state=model.root;
  for(let used=1;used<=3;used++){
    const admission=registerQueenBlackReplies(model,state).find(move=>move.deploy&&move.to.join(",")==="6,6");
    assert.ok(admission);state=applyRegisterQueenAuditMove(model,state,admission);
    assert.deepEqual(registerQueenResources(model,state),{alive:1,reserve:3-used,captured:used-1,remaining:4-used});
    const response=chooseRegisterQueenWhiteReply(model,state);
    assert.equal(response.remainingQueenBudget,4-used);assert.deepEqual(response.from,[6-used,6-used]);
    assert.equal(response.practicalDefense.mode,"current-capture-only");assert.ok(response.practicalDefense.actualSafeCapturers>0);assert.equal(response.avoidedUnsafeQueens,undefined);
    const detailed=chooseRegisterQueenWhiteReply(model,state,{includePracticalDefense:true});
    assert.equal(detailed.practicalDefense.sufficient,true);
    assert.deepEqual({...response,practicalDefense:null},{...detailed,practicalDefense:null});
    state=applyRegisterQueenAuditMove(model,state,response);assert.equal(checkRegisterQueenAuditState(model,state).ok,true);
  }
  assert.deepEqual(registerQueenResources(model,state),{alive:0,reserve:0,captured:3,remaining:0});
  assert.equal(registerQueenBlackReplies(model,state).some(move=>move.deploy),false);
});

test("the actual auditor captures safely after depletion even when a hypothetical later fifth recapture would free a bishop",()=>{
  const root=template([[2,3,"bishopsB"],[1,2,"pawnsB"],[1,4,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],[1,1,"pawnsB"],[1,3,"pawnsB"],[3,3,"pawnsB"],
    ...[1,2,3,4,5,6].map(n=>[n+2,n,"queensW"])]),model=createRegisterQueenAuditModel(root,{maxQueens:3},{regions:regions([])});
  let state=model.root;
  for(const expected of [[8,6],[7,5]]){
    const admission=registerQueenBlackReplies(model,state).find(move=>move.deploy&&move.to.join(",")==="9,7");
    state=applyRegisterQueenAuditMove(model,state,admission);assert.equal(checkRegisterQueenAuditState(model,state).ok,true);
    const response=chooseRegisterQueenWhiteReply(model,state);assert.equal(response.ok,true);assert.deepEqual(response.from,expected);
    assert.equal(response.avoidedUnsafeQueens,undefined);assert.ok(response.practicalDefense.actualSafeCapturers>0);
    const detailed=chooseRegisterQueenWhiteReply(model,state,{includePracticalDefense:true});
    assert.equal(detailed.practicalDefense.sufficient,true);
    assert.deepEqual({...response,practicalDefense:null},{...detailed,practicalDefense:null});
    state=applyRegisterQueenAuditMove(model,state,response);assert.equal(checkRegisterQueenAuditState(model,state).ok,true);
  }
  assert.equal(registerQueenResources(model,state).remaining,1);
});
