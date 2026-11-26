import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {createRegisterQueenAuditModel,registerQueenBoard} from "../../../src/analysis/search/register-queen-audit.js";
import {registerPawnHorizonCertificate} from "../../../src/analysis/search/register-pawn-horizon.js";
import {registerQueenCertificateNote} from "../../../src/review/deviations/register-queen-audit-view.js";

const templates=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url))).templates;
const certify=model=>registerPawnHorizonCertificate(model,registerQueenBoard(model,model.root));
const modelFor=(y,options={})=>{
  const fixture={source:"synthetic/pawn-distance.txt",width:5,height:20,pieces:[[2,y,"pawnsB"],[2,y-1,"pawnsW"]]};
  return createRegisterQueenAuditModel(fixture,options,{regions:{...deviationRegions(fixture),interior:new Set()}});
};

test("the horizon discharges eligible pawns only when every bottom arrival needs more than 13 Black turns",()=>{
  for(const [source,earliest]of [["misc/halt_state_middle.txt",27],["misc/pipe_l_no_leak.txt",14],["misc/pipe_r_no_leak.txt",14]]){
    const model=createRegisterQueenAuditModel(templates.find(row=>row.source===source)),certificate=certify(model);
    assert.equal(certificate.kind,"pawn-distance-beyond-horizon");assert.equal(certificate.earliestPossibleBlackTurn,earliest);
    assert.equal(certificate.availableBlackTurns,13);assert.equal(certificate.eligibleOriginalPawns,model.eligiblePawns.length);
    const note=registerQueenCertificateNote({criterionCertificate:certificate});
    assert.match(note,new RegExp(`at least ${earliest} Black turns`));assert.match(note,/Only 13 Black turns.*half-move 26/);
  }
  for(const source of ["misc/pipe_l_leak.txt","misc/pipe_r_leak.txt","misc/wall_horizontal.txt"]){
    const model=createRegisterQueenAuditModel(templates.find(row=>row.source===source));assert.equal(certify(model),null);
  }
});

test("the proof checks the real root, counts physical captures as advances, and keeps every other failure channel open",()=>{
  const model=modelFor(13,{initialQueens:[[-1,3]]});
  assert.equal(model.root.usedQueens,1);assert.equal(certify(model).earliestPossibleBlackTurn,14);
  assert.equal(certify(modelFor(12)),null,"An arrival exactly on the thirteenth Black turn must still be checked");
  const at="1,12";
  model.root.delta.set(at,{id:"new-defender",piece:"pawnsW"});
  assert.equal(certify(model),null,"An open diagonal capture advances even with the forward square blocked");
  model.root.delta.delete(at);
  model.policy.captureExceptions.push({to:[0,0],targets:["pawnsB"]});
  assert.equal(certify(model),null,"Conditional mandatory capture failures remain independent");
  model.policy.captureExceptions.pop();model.regions.interior.add("3,3");assert.equal(certify(model),null);
  model.regions.interior.clear();model.protectedActors.push({piece:"bishopsB"});assert.equal(certify(model),null);
  model.protectedActors.pop();model.root.history.push({side:"B",pass:true});assert.equal(certify(model),null);
});
