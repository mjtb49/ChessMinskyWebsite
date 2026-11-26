import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {BLACK_INTERIOR_PARTITION_VERSION} from "../../../src/analysis/components/black-interior-partition.js";
import {currentBlackComponentCriteriaMetadata} from "../../../src/analysis/components/black-component-criteria.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from "../../../src/analysis/components/black-component-confinement.js";
import {compileReleaseInvariants,releaseInvariantActorLocations} from "../../../src/analysis/components/release-invariants.js";
import {authoredGateBishopGroups} from "../../../src/strategy/white/white-strategy.js";
import {whiteQueenReleaseArrangements} from "../../../src/analysis/search/white-queen-release-audit.js";
import {localAuditArrangements} from "../../../src/analysis/search/black-deviation-audit.js";
import {gateGuardPawnRules} from "../../../src/analysis/components/black-deviation-obligations.js";
import {expandInteriorArrangements,compileInteriorScope,scopedBlackReplies} from "../../../src/analysis/components/interior-analysis.js";
import {interiorAreaLayers,interiorAreaColor} from "../../../src/ui/interior-area-view.js";
const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
const template=templates.find(t=>t.source==="state_blocks/black_input_gate.txt"),regions=deviationRegions(template);
const original=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
const invariant=compileReleaseInvariants(template,{initialBoard:original,gateBishopGroups:authoredGateBishopGroups(template.source)});
const baselineFor=board=>compileBlackComponentConfinement(template,{board,regions,originalActors:invariant.actors,
  actorLocations:releaseInvariantActorLocations(board,{baseline:invariant})});
const squares=area=>area.runs.flatMap(([y,left,right])=>Array.from({length:right-left+1},(_,n)=>`${left+n},${y}`));

test("BLACK input splits only its fourth interior at y=67/68 with stable other IDs and colors",()=>{
  assert.equal(BLACK_INTERIOR_PARTITION_VERSION,3);assert.equal(currentBlackComponentCriteriaMetadata().interiors.partitionVersion,3);
  assert.deepEqual(regions.interiorAreas.map(a=>[a.id,a.index]),[["interior-1",0],["interior-2",1],["interior-3",2],["interior-4",3],["interior-7",6],["interior-5",4],["interior-6",5]]);
  const lower=regions.interiorAreas.find(a=>a.id==="interior-4"),upper=regions.interiorAreas.find(a=>a.id==="interior-7");
  assert.equal(squares(lower).length,105);assert.equal(squares(upper).length,64);
  assert.ok(lower.runs.every(([y])=>y<=67));assert.ok(upper.runs.every(([y])=>y>=68));
  assert.deepEqual(lower.gateBishopGroups,[[[19,63],[23,59]]]);assert.deepEqual(upper.gateBishopGroups,[]);
  assert.equal(lower.label,"Interior 4");assert.equal(upper.label,"Interior 7");
  const all=regions.interiorAreas.flatMap(squares);assert.equal(new Set(all).size,all.length);assert.deepEqual(new Set(all),regions.interior);
  for(const layer of interiorAreaLayers(regions))assert.equal(layer.color,interiorAreaColor(Number(layer.areaId.split("-")[1])-1));
  const baseline=baselineFor(original),owner=origin=>baseline.interiors.actorAreas.get(baseline.boundary.actors.find(a=>a.origin.join()===origin).id);
  assert.ok(owner("19,63").endsWith("/interior-4"));assert.ok(owner("35,80").endsWith("/interior-7"));
});

test("all BLACK-input authored setups and legal earlier guard pushes satisfy the seven-area criterion",()=>{
  const standard=localAuditArrangements(templates).arrangements.get(template.source),release=whiteQueenReleaseArrangements(templates).get(template.source);
  let checked=0,guardPushes=0;
  for(const phase of [...standard,...release]){
    const board=new Map(original);for(const[at,piece]of phase.setup??[])if(piece)board.set(at,piece);else board.delete(at);
    for(const guard of [null,...gateGuardPawnRules(template).filter(g=>board.get(g.from.join())==="pawnsB"&&!board.has(g.to.join()))]){
      const after=new Map(board);if(guard){after.delete(guard.from.join());after.set(guard.to.join(),"pawnsB");guardPushes++;}
      assert.deepEqual(checkBlackComponentConfinement(after,{baseline:baselineFor(after),allowPendingPawnCapture:false,blackToMove:true}).violations,[],`${phase.id}, guard ${guard?.from??"none"}`);checked++;
    }
  }
  assert.equal(checked,259);assert.equal(guardPushes,222);
});

test("both new BLACK-input projections include every register-queen reply and abstract pass",()=>{
  const phase=whiteQueenReleaseArrangements(templates).get(template.source).find(p=>p.id==="release-16"),board=new Map(original);
  for(const[at,piece]of phase.setup)if(piece)board.set(at,piece);else board.delete(at);
  const baseline=baselineFor(board),all=scopedBlackReplies(board,regions.bounds,{allowBlackPass:true});
  const queenReplies=all.filter(move=>move.piece==="queensB");assert.equal(queenReplies.length,50);
  const projected=expandInteriorArrangements(template,[phase],regions);assert.equal(projected.length,7);
  for(const arrangement of projected){
    const scope=compileInteriorScope(template,arrangement,regions,{baseline}),moves=scopedBlackReplies(board,regions.bounds,{scope,allowBlackPass:true});
    assert.deepEqual(moves.filter(move=>move.piece==="queensB"),queenReplies);assert.equal(moves.filter(move=>move.pass).length,1);
    const other=scope.areaId.endsWith("/interior-7")?"/interior-4":"/interior-7";
    const others=new Set(scope.actors.filter(a=>a.areaId?.endsWith(other)).map(a=>a.start?.join()));
    assert.ok(moves.every(move=>move.pass||move.piece==="queensB"||!others.has(move.from.join())));
  }
});
