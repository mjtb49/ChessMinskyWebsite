import test from "node:test";
import assert from "node:assert/strict";
import {whiteQueenInteriorConfigurations,inventoryWhiteQueenInteriorSetups,auditWhiteQueenRelease,summarizeWhiteQueenReleaseAudit} from "../../../src/analysis/search/white-queen-release-audit.js";
import {deviationRegions,regionRuns} from "../../../src/analysis/components/black-deviation-regions.js";
import {compileReleaseInvariants,releaseInvariantActorLocations} from "../../../src/analysis/components/release-invariants.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from "../../../src/analysis/components/black-component-confinement.js";

const fields=["confinementValidInitialSetups","confinementInvalidInitialSetups","confinementContextInitialSetups"];
const reasons=["confinementViolationsByKind","confinementContextByKind"];
function chamber(black,owner){
  const board=new Map();for(let n=1;n<=7;n++)for(const [x,y]of [[1,n],[7,n],[n,1],[n,7]])board.set(`${x},${y}`,[x,y,"pawnsW"]);
  board.delete("4,1");for(const p of [[4,4,"pawnsW"],[3,5,"pawnsW"],[4,6,"pawnsW"],black])board.set(p.slice(0,2).join(),p);
  const template={id:"inventory-confinement",source:"transitions/interior-confinement.txt",width:9,height:9,flags:{pathEntrance:{north:[[4,0]]}},pieces:[...board.values()]};
  const regions=deviationRegions(template),context={parts:[{source:template.source,width:9,height:9,offset:[0,0],regions}],pieces:template.pieces,
    bounds:regions.bounds,blackActorOwners:owner?{[black.slice(0,2).join()]:{source:"original-owner",...owner}}:{}};
  return {template,arrangement:{id:"conditional-owner",setup:[],context}};
}

// Independent oracle deliberately materializes every placement and scans all
// actors. The production inventory caches each unchanged Black setup: placing
// a White queen cannot itself constitute an actual Black boundary move.
function exhaustive(template,arrangement){
  const expected=Object.fromEntries([...fields.map(field=>[field,0]),...reasons.map(field=>[field,{}])]),positions=new Map();
  const original=new Map((arrangement.context?.pieces??template.pieces).map(([x,y,piece])=>[`${x},${y}`,piece]));
  const baseline=compileReleaseInvariants(template,{initialBoard:original,parts:arrangement.context?.parts}),regions=deviationRegions(template);
  whiteQueenInteriorConfigurations(template,[arrangement],{limit:0,onConfiguration:({queen,board})=>{
    const placed=new Map(board);placed.set(queen.join(),"queensW");
    const confinement=compileBlackComponentConfinement(template,{board:placed,parts:arrangement.context?.parts,ownerBySquare:arrangement.context?.blackActorOwners,
      originalActors:baseline.actors,actorLocations:releaseInvariantActorLocations(placed,{baseline}),regions});
    const checked=checkBlackComponentConfinement(placed,{baseline:confinement,allowPendingPawnCapture:false});
    const definite=checked.violations.filter(v=>!v.requiresAdjoiningGeometry),category=definite.length?fields[1]:checked.violations.length?fields[2]:fields[0];
    expected[category]++;positions.set(queen.join(),category);
    for(const kind of new Set((definite.length?definite:checked.violations).map(v=>v.kind))){const counts=expected[definite.length?reasons[0]:reasons[1]];counts[kind]=(counts[kind]??0)+1;}
  }});
  return {expected,positions};
}

test("interior queen placements and hypothetical slider edge targets never invent Black arrivals",()=>{
  const {template,arrangement}=chamber([4,5,"rooksB"],{minX:0,maxX:6,minY:0,maxY:8});
  const {expected,positions}=exhaustive(template,arrangement),actual=inventoryWhiteQueenInteriorSetups(template,[arrangement]);
  assert.equal(positions.get("5,5"),fields[0],"The queen blocks the rook inside its original edge");
  assert.equal(positions.get("6,5"),fields[0],"A capturable queen on the edge is only a hypothetical target");
  assert.equal(actual.confinementValidInitialSetups,actual.configurations);
  for(const field of [...fields,...reasons])assert.deepEqual(actual[field],expected[field],field);
  assert.equal(fields.reduce((n,field)=>n+actual[field],0),actual.configurations);assert.ok(actual.invariantValidInitialSetups>0);
  assert.equal(actual.unexpandedContinuations,actual.configurations,"Confinement setup checks do not claim successful continuations");
});

test("a queen may add a pawn's edge capture or block its edge push without changing setup confinement",()=>{
  for(const [black,owner,changed,expectedCategory]of [
    [[5,5,"pawnsB"],{minX:0,maxX:6,minY:0,maxY:8},"6,4",fields[0]],
    [[5,3,"pawnsB"],{minX:0,maxX:8,minY:2,maxY:8},"5,2",fields[0]],
  ]){
    const {template,arrangement}=chamber(black,owner),{expected,positions}=exhaustive(template,arrangement),actual=inventoryWhiteQueenInteriorSetups(template,[arrangement]);
    assert.equal(positions.get(changed),expectedCategory,changed);
    assert.equal(actual.confinementValidInitialSetups,actual.configurations);assert.equal(actual.confinementInvalidInitialSetups,0);
    for(const field of [...fields,...reasons])assert.deepEqual(actual[field],expected[field],`${black}/${field}`);
  }
});

test("conditional pawn setups beyond a side are valid, but beyond the owner's top/bottom remain invalid",()=>{
  for(const [owner,valid]of [[{minX:0,maxX:4,minY:0,maxY:8},true],[{minX:0,maxX:8,minY:0,maxY:4},false]]){
    const {template,arrangement}=chamber([5,5,"pawnsB"],owner),{expected}=exhaustive(template,arrangement);
    const actual=inventoryWhiteQueenInteriorSetups(template,[arrangement]);
    for(const field of [...fields,...reasons])assert.deepEqual(actual[field],expected[field],field);
    assert.equal(actual[valid?"confinementValidInitialSetups":"confinementInvalidInitialSetups"],actual.configurations);
    if(!valid)assert.equal(actual.confinementViolationsByKind["black-piece-reached-component-boundary"],actual.configurations);
  }
});

test("missing original ownership is counted as setup context and summary counts stay separate",()=>{
  const {template,arrangement}=chamber([-20,-20,"pawnsB"]),{expected}=exhaustive(template,arrangement);
  const actual=inventoryWhiteQueenInteriorSetups(template,[arrangement]);for(const field of [...fields,...reasons])assert.deepEqual(actual[field],expected[field]);
  assert.equal(actual.confinementContextInitialSetups,actual.configurations);assert.equal(actual.confinementInvalidInitialSetups,0);
  assert.equal(actual.confinementContextByKind["black-component-owner-unknown"],actual.configurations);
  const row=auditWhiteQueenRelease(template,[]);row.coverage.setupInventory=actual;
  const summary=summarizeWhiteQueenReleaseAudit([row,row]);for(const field of fields)assert.equal(summary[field],2*actual[field]);
  assert.equal(summary.confinementContextByKind["black-component-owner-unknown"],2*actual.configurations);
  assert.equal(summary.failures,0,"Setup diagnostics never inflate continuation counterexample counts");
});

test("each queen placement rechecks newly enabled pawn captures into another interior",()=>{
  const {template,arrangement}=chamber([4,5,"pawnsB"]);
  const regions=arrangement.context.parts[0].regions;
  regions.interiorAreas=[true,false].map((left,index)=>({id:`area-${index}`,label:`Area ${index}`,gateBishopGroups:[],
    runs:regionRuns(new Set([...regions.interior].filter(at=>(Number(at.split(",")[0])<=4)===left)))}));
  const {expected,positions}=exhaustive(template,arrangement),actual=inventoryWhiteQueenInteriorSetups(template,[arrangement]);
  assert.equal(positions.get("5,4"),fields[1],"the new queen enables the pawn's cross-area capture");
  assert.ok(actual.confinementValidInitialSetups>0);assert.ok(actual.confinementInvalidInitialSetups>0);
  assert.ok(actual.confinementViolationsByKind["black-piece-can-reach-other-interior"]>0);
  for(const field of [...fields,...reasons])assert.deepEqual(actual[field],expected[field],field);
});

test("a queen placed before a color boundary can remove a slider's cross-interior target",()=>{
  const {template,arrangement}=chamber([2,3,"rooksB"]);
  const regions=arrangement.context.parts[0].regions;
  regions.interiorAreas=[true,false].map((left,index)=>({id:`area-${index}`,label:`Area ${index}`,gateBishopGroups:[],
    runs:regionRuns(new Set([...regions.interior].filter(at=>(Number(at.split(",")[0])<=4)===left)))}));
  const {expected,positions}=exhaustive(template,arrangement),actual=inventoryWhiteQueenInteriorSetups(template,[arrangement]);
  assert.equal(positions.get("3,3"),fields[0],"a queen inside the actor's area blocks the ray before the other area");
  assert.equal(positions.get("5,3"),fields[1],"a queen in the other area remains a forbidden capture target");
  for(const field of [...fields,...reasons])assert.deepEqual(actual[field],expected[field],field);
});
