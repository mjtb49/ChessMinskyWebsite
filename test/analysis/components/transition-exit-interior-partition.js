import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {deviationRegions,interiorAreaAt} from "../../../src/analysis/components/black-deviation-regions.js";
import {auditWhiteQueenRelease,whiteQueenReleaseArrangements} from "../../../src/analysis/search/white-queen-release-audit.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from "../../../src/analysis/components/black-component-confinement.js";
import {horizontalDeviationContexts} from "../../../src/analysis/search/black-deviation-audit.js";
import {finiteMoves,boardMove} from "../../../src/chess/finite-review-board.js";
const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
const sources=["transitions/transition_exit.txt","transitions/transition_exit_with_white_input.txt","transitions/transition_exit_r_with_white_input.txt"];
const boardOf=t=>new Map(t.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
const point=at=>at.split(",").map(Number),key=at=>at.join(",");

test("the Exit x22 split preserves every original quiet gate-bishop route",()=>{
  for(const source of sources){
    const template=templates.find(t=>t.source===source),regions=deviationRegions(template),board=boardOf(template);
    for(const area of regions.interiorAreas)for(const at of area.gateBishopGroups.flat())if(board.get(key(at))==="bishopsB")board.delete(key(at));
    for(const area of regions.interiorAreas){
      const queue=area.gateBishopGroups.flat().map(key),seen=new Set(queue);
      for(let cursor=0;cursor<queue.length;cursor++)for(const at of finiteMoves(point(queue[cursor]),"bishopsB",board,regions.bounds)){
        if(board.get(at)?.endsWith("W"))continue;
        const owner=interiorAreaAt(regions,point(at));assert.ok(owner===null||owner===area.id,`${source}: quiet route to ${at}`);
        if(!seen.has(at)){seen.add(at);queue.push(at);}
      }
    }
  }
});

test("Exit pawns retain their gate through captures and forward moves along its cleared file",()=>{
  const template=templates.find(t=>t.source===sources[0]),regions=deviationRegions(template);
  for(const [origin,file]of [[[19,13],20],[[25,13],24]]){
    let board=boardOf(template);board.delete(`${file},10`);board.set(`${file},12`,"pawnsW");
    const baseline=compileBlackComponentConfinement(template,{board,regions});
    const actor=baseline.boundary.actors.find(actor=>key(actor.origin)===key(origin));
    const owner=baseline.interiors.actorAreas.get(actor.id),history=[];let from=origin;
    for(const to of [[file,12],[file,11],[file,10]]){
      assert.ok(finiteMoves(from,"pawnsB",board,regions.bounds,true).has(key(to)));
      const next=boardMove(board,from,to);board=next.board;history.push({...next.move,side:"B"});
      assert.equal(baseline.interiors.areaAt(to),owner);
      const checks=checkBlackComponentConfinement(board,{baseline,history,blackToMove:false,allowPendingPawnCapture:true});
      assert.deepEqual(checks.violations.filter(v=>v.actorId===actor.id&&v.kind.includes("interior")),[]);
      history.push({side:"W",kind:"wait"});from=to;
    }
  }
});

test("joined WHITE corridors retain the Exit split at each concrete placement",()=>{
  for(const source of ["transitions/transition_entrance_r_with_white_input.txt","transitions/transition_entrance_l_with_white_input.txt","transitions/horizontal_white_input_connector.txt"]){
    const template=templates.find(t=>t.source===source);
    for(const context of horizontalDeviationContexts(template,templates)){
      const exit=context.parts.find(part=>part.source===sources[2]),board=new Map(context.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
      const baseline=compileBlackComponentConfinement(template,{board,regions:deviationRegions(template),parts:context.parts,ownerBySquare:context.blackActorOwners});
      const shifted=at=>at.map((n,i)=>n+exit.offset[i]);
      for(const [origin,target,id]of [[[19,13],[20,12],"interior-1"],[[25,13],[24,12],"interior-2"]]){
        const actor=baseline.boundary.actors.find(actor=>key(actor.origin)===key(shifted(origin)));
        const expected=`${exit.source}@${exit.offset.join(",")}/${id}`;
        assert.equal(baseline.interiors.actorAreas.get(actor.id),expected);
        assert.equal(baseline.interiors.areaAt(shifted(target)),expected);
      }
    }
  }
});

for(const source of sources)test(`${source}: each authored release is searched once through liberation or the component exit`,()=>{
  const template=templates.find(t=>t.source===source),arrangements=whiteQueenReleaseArrangements(templates).get(source);
  const row=auditWhiteQueenRelease(template,arrangements,{maxNodes:8192,maxEdges:8192,maxPlies:128,maxPlanNodes:64,
    planningRetryLevels:[256,1024,4096],stopAfterCounterexample:true,searchOrder:"balanced",isolateInteriors:true,allowBlackPass:true});
  assert.equal(row.coverage.failures,0);assert.equal(row.coverage.pendingPositions,0);
  assert.ok(row.coverage.abstractBlackPasses>0);assert.ok(row.coverage.endpoints>0);
  assert.deepEqual(Object.keys(row.coverage.unresolvedByKind),["component-context-required"]);
  assert.deepEqual(row.coverage.arrangementCoverage.map(phase=>phase.id),arrangements.map(setup=>setup.id));
});
