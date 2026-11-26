import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {deviationRegions,interiorAreaAt,serializeDeviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement,createTrustedBlackComponentConfinementChecker} from "../../../src/analysis/components/black-component-confinement.js";
import {compileReleaseInvariants,releaseInvariantActorLocations} from "../../../src/analysis/components/release-invariants.js";
import {authoredGateBishopGroups} from "../../../src/strategy/white/white-strategy.js";
import {whiteQueenReleaseArrangements} from "../../../src/analysis/search/white-queen-release-audit.js";
import {finiteMoves,boardMove} from "../../../src/chess/finite-review-board.js";
import {localAuditArrangements} from "../../../src/analysis/search/black-deviation-audit.js";
import {compileBlackInteriorPartition} from "../../../src/analysis/components/black-interior-partition.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
const pilot=templates.find(t=>t.source==="state_blocks/gate_bottom_to_top.txt");
const boardOf=t=>new Map(t.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
const coordinates=area=>area.runs.flatMap(([y,x1,x2])=>Array.from({length:x2-x1+1},(_,n)=>`${x1+n},${y}`));

test("nearest wall assignment preserves seed order, translations and repeated seeds on a sparse rectangle",()=>{
  const n=3_000_000_000,source="sparse",offset=[-2*n,39];
  const world=([x,y])=>[x+offset[0],y+offset[1]];
  const bounds={minX:n,minY:n,maxX:2*n,maxY:2*n};
  const interiorAreas=[
    {id:"first",index:9,gateBishopGroups:[],runs:[[n,n+2,n+3],[n+20,n+20,n+20]]},
    {id:"second",index:0,gateBishopGroups:[[[n+2,n]]],runs:[[n,n+7,n+7],[n+20,n+20,n+20]]},
  ];
  const regions={source,bounds,interiorAreas},part={source,regions,offset};
  const actors=[["tie",[n+5,n+1]],["overlap",[n+20,n+21]],["gate",[n+2,n]]]
    .map(([id,square])=>({id,origin:world(square),owner:{source}}));
  const boundary={source,actors,components:[{minX:-n,minY:n+39,maxX:0,maxY:2*n+39}]};
  const partition=compileBlackInteriorPartition({boundary,parts:[part]});
  const id=local=>`${source}@${offset}/${local}`;
  assert.equal(partition.actorAreas.get("tie"),id("first"));
  assert.equal(partition.actorAreas.get("overlap"),id("second"));
  assert.equal(partition.actorAreas.get("gate"),id("second"));
  assert.equal(partition.areaAt(world([n+2,n])),id("first"));
  assert.equal(partition.areaAt(world([n+2.5,n])),null);
  assert.equal(partition.areaAt(world([n+20,n+20])),id("second"));
});

test("every component has disjoint coverage with authored shared and subdivided gate areas",()=>{
  for(const template of templates){
    const regions=deviationRegions(template),areas=regions.interiorAreas,all=areas.flatMap(coordinates),groups=authoredGateBishopGroups(template.source);
    assert.equal(new Set(all).size,all.length,template.source);
    assert.deepEqual(new Set(all),regions.interior,template.source);
    assert.equal(areas.length,groups.length?groups.length+(template.source==="state_blocks/jz.txt"||template.source==="state_blocks/black_input_gate.txt"?1:0):Number(regions.interior.size>0),template.source);
    assert.ok(areas.every(area=>coordinates(area).length>0),template.source);
    assert.equal(areas.filter(area=>area.gateBishopGroups.length>1).length,template.source==="state_blocks/jz.txt"?1:0,template.source);
  }
  const jz=deviationRegions(templates.find(t=>t.source==="state_blocks/jz.txt"));
  assert.equal(interiorAreaAt(jz,[62,55]),interiorAreaAt(jz,[40,55]));
  assert.notEqual(interiorAreaAt(jz,[58,70]),interiorAreaAt(jz,[62,55]));
  const clock=deviationRegions(templates.find(t=>t.source==="transitions/fifty_move_rule_gate.txt"));
  const start=deviationRegions(templates.find(t=>t.source==="transitions/fifty_move_rule_gate_start.txt"));
  for(const at of start.interior)assert.equal(interiorAreaAt(start,at.split(",").map(Number)),interiorAreaAt(clock,at.split(",").map(Number)));
});

test("two-gate Transition Exits use the authored x22 cut and preserve the blue entrance",()=>{
  for(const source of ["transitions/transition_exit.txt","transitions/transition_exit_with_white_input.txt","transitions/transition_exit_r_with_white_input.txt"]){
    const regions=deviationRegions(templates.find(t=>t.source===source));
    for(const at of regions.interior){const point=at.split(",").map(Number);
      assert.notEqual(point[0],22,"The existing interior union must not contain the blue x22 entrance");
      assert.equal(interiorAreaAt(regions,point),point[0]<22?"interior-1":"interior-2");
    }
    assert.equal(interiorAreaAt(regions,[21,11]),"interior-1");
    assert.equal(interiorAreaAt(regions,[23,11]),"interior-2");
    assert.equal(interiorAreaAt(regions,[22,12]),null,"The crossing point remains the separately classified entrance");
  }
});

test("both clock placements reserve the whole middle bishop chamber and its capture-exposed interior",()=>{
  for(const source of ["transitions/fifty_move_rule_gate.txt","transitions/fifty_move_rule_gate_start.txt"]){
    const template=templates.find(t=>t.source===source),regions=deviationRegions(template);
    const middle=regions.interiorAreas.find(area=>area.gateBishopGroups.some(group=>group.some(at=>at.join()==="30,18")));
    const domains=regions.interiorAreas.map(area=>coordinates({runs:area.gateQuietRuns}));
    assert.equal(new Set(domains.flat()).size,domains.flat().length,"The three complete quiet bishop chambers are disjoint");
    assert.ok(coordinates({runs:middle.gateQuietRuns}).includes("24,24"));
    assert.equal(interiorAreaAt(regions,[24,24]),"interior-3","The right bishop\'s previously omitted chamber is part of Interior 3");
    for(const target of [[22,24],[21,25],[20,26],[22,22]])assert.equal(interiorAreaAt(regions,target),middle.id);
    assert.equal(interiorAreaAt(regions,[20,22]),middle.id,"The authored file-18 boundary includes this square");
    assert.equal(interiorAreaAt(regions,[17,23]),"interior-2","The upper gate still owns the square immediately below (17,24)");
    assert.deepEqual(serializeDeviationRegions(regions).interiorAreas.find(area=>area.id===middle.id).gateQuietRuns,middle.gateQuietRuns);

    let board=boardOf(template);const baseline=compileBlackComponentConfinement(template,{board,regions});
    const origin=board.get("30,18")==="bishopsB"?[30,18]:[24,12];
    const actor=baseline.boundary.actors.find(actor=>actor.origin.join()===origin.join());
    const owner=baseline.interiors.actorAreas.get(actor.id);
    assert.ok(owner.endsWith(`/${middle.id}`),"The original middle bishop is owned even when outside the colored interior");
    const route=origin[0]===24?[[30,18],[24,24],[23,23]]:[[24,24],[23,23]],history=[];
    let from=origin;
    for(const to of route){
      assert.ok(finiteMoves(from,"bishopsB",board,regions.bounds,true).has(to.join()),`${source}: ${from} -> ${to}`);
      const next=boardMove(board,from,to);board=next.board;history.push({...next.move,side:"B"});
      assert.deepEqual(checkBlackComponentConfinement(board,{baseline,history,allowPendingPawnCapture:true}).violations,[],`${source}: after ${to}`);
      if(to!==route.at(-1))history.push({side:"W",kind:"wait"});
      from=to;
    }
    assert.equal(history.at(-1).captured,"pawnsW");
    for(const target of [[22,24],[21,25],[20,26],[22,22]]){
      assert.ok(finiteMoves([23,23],"bishopsB",board,regions.bounds,true).has(target.join()));
      assert.equal(baseline.interiors.areaAt(target),owner,"These particular targets retain the same ownership even under the strict public target check");
    }
  }
});

test("all authored standard and release setups retain ownership without any legal cross-interior target",()=>{
  const local=localAuditArrangements(templates),release=whiteQueenReleaseArrangements(templates);let checked=0;
  for(const template of templates){
    const regions=deviationRegions(template,local.queenStops.get(template.source)??[]);
    for(const phase of [...local.arrangements.get(template.source),...(release.get(template.source)??[])]){
      const original=new Map((phase.context?.pieces??template.pieces).map(([x,y,piece])=>[`${x},${y}`,piece]));
      const groups=phase.context?.parts?phase.context.parts.flatMap(part=>authoredGateBishopGroups(part.source).map(group=>group.map(p=>p.map((n,i)=>n+part.offset[i])))):
        authoredGateBishopGroups(template.source);
      const invariant=compileReleaseInvariants(template,{initialBoard:original,gateBishopGroups:groups,parts:phase.context?.parts});
      const board=new Map(original);for(const [at,piece]of phase.setup??[])if(piece)board.set(at,piece);else board.delete(at);
      const baseline=compileBlackComponentConfinement(template,{board,regions,parts:phase.context?.parts,ownerBySquare:phase.context?.blackActorOwners,
        originalActors:invariant.actors,actorLocations:releaseInvariantActorLocations(board,{baseline:invariant})});
      if(baseline.interiors.areas.length)assert.ok([...baseline.interiors.actorAreas.values()].every(Boolean),`${template.source}/${phase.id}: every local actor has an area`);
      assert.deepEqual(checkBlackComponentConfinement(board,{baseline,allowPendingPawnCapture:false}).violations.filter(v=>v.kind.includes("interior")),[],`${template.source}/${phase.id}`);
      checked++;
    }
  }
  assert.ok(checked>=523);
});

test("the double-gate pilot has two disjoint complete interiors with whole bishop domains",()=>{
  const regions=deviationRegions(pilot),areas=regions.interiorAreas;
  assert.equal(areas.length,2);
  const a=coordinates(areas[0]),b=coordinates(areas[1]);
  assert.equal(a.some(at=>b.includes(at)),false);
  assert.deepEqual(new Set([...a,...b]),regions.interior);
  assert.equal(interiorAreaAt(regions,[14,17]),interiorAreaAt(regions,[18,13]));
  assert.equal(interiorAreaAt(regions,[16,32]),interiorAreaAt(regions,[12,28]));
  assert.notEqual(interiorAreaAt(regions,[14,17]),interiorAreaAt(regions,[16,32]));
  const serialized=JSON.parse(JSON.stringify(serializeDeviationRegions(regions)));
  for(const at of regions.interior)assert.equal(interiorAreaAt(serialized,at.split(",").map(Number)),interiorAreaAt(regions,at.split(",").map(Number)));
  // Removing every Black blocker enlarges the original bishop domains. No
  // quiet bishop route within that fixed-wall scaffold crosses the partition.
  const walls=new Map([...boardOf(pilot)].filter(([,piece])=>piece.endsWith("W")));
  for(const area of areas)for(const at of coordinates(area)){
    const from=at.split(",").map(Number);
    if((from[0]+from[1])%2!==(area.gateBishopGroups[0][0][0]+area.gateBishopGroups[0][0][1])%2)continue;
    for(const target of finiteMoves(from,"bishopsB",walls,regions.bounds)){
      const owner=interiorAreaAt(regions,target.split(",").map(Number));
      assert.ok(owner===null||owner===area.id,`${at} -> ${target}`);
    }
  }
});

test("every pilot release setup owns all local actors and permits no cross-interior legal move",()=>{
  const regions=deviationRegions(pilot),original=boardOf(pilot);
  const invariants=compileReleaseInvariants(pilot,{gateBishopGroups:authoredGateBishopGroups(pilot.source)});
  const phases=whiteQueenReleaseArrangements(templates).get(pilot.source);
  assert.equal(phases.length,8);
  for(const phase of phases){
    const board=new Map(original);for(const [at,piece]of phase.setup)if(piece)board.set(at,piece);else board.delete(at);
    const baseline=compileBlackComponentConfinement(pilot,{board,regions,originalActors:invariants.actors,
      actorLocations:releaseInvariantActorLocations(board,{baseline:invariants})});
    assert.equal([...baseline.interiors.actorAreas.values()].filter(area=>!area).length,0,phase.id);
    assert.deepEqual(checkBlackComponentConfinement(board,{baseline,allowPendingPawnCapture:false}).violations,[],phase.id);
    for(const actor of baseline.boundary.actors.filter(a=>a.originalId&&invariants.gateActors.some(g=>g.id===a.originalId)))
      assert.equal(baseline.interiors.actorAreas.get(actor.id),baseline.interiors.areaAt(actor.origin),"Authored phase relocation preserves the original gate");
  }
});

const fixture=()=>{
  const template={source:"test/interior-ownership",width:12,height:9,pieces:[[3,4,"rooksB"],[5,4,"pawnsW"],[8,7,"queensB"]]};
  const regions={source:template.source,bounds:{minX:0,minY:0,maxX:11,maxY:8},entryRays:[],corridors:new Set(),
    interiorAreas:[{id:"left",index:0,label:"Left",gateBishopGroups:[],runs:[[4,2,4]]},{id:"right",index:1,label:"Right",gateBishopGroups:[],runs:[[4,6,9]]}]};
  const board=boardOf(template),baseline=compileBlackComponentConfinement(template,{board,regions});
  return {template,regions,board,baseline};
};

test("White opening a wall triggers an unplayed cross-interior threat even for an untouched Black actor",()=>{
  const {board,baseline}=fixture(),check=createTrustedBlackComponentConfinementChecker(board,{baseline});
  assert.equal(check(board).ok,true);
  const after=boardMove(board,[5,4],[5,5]),history=[{...after.move,side:"W"}];
  const violations=check(after.board,{history}).violations.filter(v=>v.kind==="black-piece-can-reach-other-interior");
  assert.ok(violations.some(v=>v.to.join()==="6,4"));
  assert.ok(violations.every(v=>v.actualMovePlayed===false&&v.origin.join()==="3,4"));
  assert.ok(baseline.boundary.actors.every(actor=>actor.piece!=="queensB"),"Register queens remain exempt");
});

test("a played crossing survives capture and replacement does not acquire the original identity",()=>{
  const {board,baseline}=fixture(),opened=boardMove(board,[5,4],[5,5]),crossed=boardMove(opened.board,[3,4],[7,4]);
  const history=[{...opened.move,side:"W"},{...crossed.move,side:"B"}];
  crossed.board.set("7,4","queensW");history.push({from:[7,5],to:[7,4],piece:"queensW",captured:"rooksB",side:"W"});
  crossed.board.set("3,4","rooksB");
  const violations=checkBlackComponentConfinement(crossed.board,{baseline,history}).violations;
  assert.ok(violations.some(v=>v.kind==="black-piece-crossed-interior"&&v.recordedPly===2&&v.actualMovePlayed));
  assert.equal(violations.some(v=>v.kind==="black-piece-can-reach-other-interior"),false,"Captured original does not inherit replacement mobility");
});

test("dependency-selected checking agrees exactly with full checking on changing multi-interior boards",()=>{
  let seed=938571;const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  let prefixes=0;
  for(const template of templates){
    const regions=deviationRegions(template);if(regions.interiorAreas.length<2)continue;
    let board=boardOf(template);const baseline=compileBlackComponentConfinement(template,{board,regions});
    const fast=createTrustedBlackComponentConfinementChecker(board,{baseline}),history=[];
    for(let ply=0;ply<16;ply++){
      const side=ply%2?"B":"W",actors=[...board].filter(([,piece])=>piece.endsWith(side)),options=[];
      for(let tries=0;tries<Math.min(actors.length,80)&&!options.length;tries++){
        const [at,piece]=actors[random(actors.length)],from=at.split(",").map(Number);
        for(const target of finiteMoves(from,piece,board,regions.bounds,true))options.push({from,to:target.split(",").map(Number)});
      }
      if(options.length){const move=options[random(options.length)],applied=boardMove(board,move.from,move.to);board=applied.board;history.push({...applied.move,side});}
      else history.push({side,kind:"pass",pass:true});
      const opts={history,allowPendingPawnCapture:side==="B",blackToMove:side==="W"};
      assert.deepEqual(fast(board,opts),checkBlackComponentConfinement(board,{...opts,baseline}),`${template.source}, prefix ${ply+1}`);
      prefixes++;
    }
  }
  assert.ok(prefixes>=200);
});
