import test from "node:test";
import assert from "node:assert/strict";
import {checkReleaseInvariants,checkReleaseMove,compileReleaseInvariants,prepareReleaseInvariantGeometry,releaseInvariantActorLocations} from "../../../src/analysis/components/release-invariants.js";

test("prepared release geometry checks current occupancy, original identities and hypothetical captures against a complete scan",()=>{
  const pieces=[[2,2,"rooksB"],[1,2,"pawnsB"],[3,2,"pawnsB"],[2,1,"pawnsB"],[2,3,"pawnsB"],[4,3,"bishopsB"],[5,3,"queensW"]];
  const fixture={source:"synthetic/prepared-invariants.txt",pieces,width:8,height:7};
  const root=new Map(pieces.map(([x,y,p])=>[[x,y].join(),p])),baseline=compileReleaseInvariants(fixture,{initialBoard:root,gateBishopGroups:[[[4,3],[5,4]]]});
  const actorLocations=releaseInvariantActorLocations(root,{baseline});
  const plain={...baseline},options={baseline,actorLocations},reference={baseline:plain,actorLocations};
  prepareReleaseInvariantGeometry(baseline,actorLocations);
  const compare=(board,history=[])=>{
    const full=checkReleaseInvariants(board,{...reference,history});
    assert.deepEqual(checkReleaseInvariants(board,{...options,history}),full);return full;
  };
  assert.equal(compare(root).ok,true);
  // A planner can propose an arbitrary board without a preceding matching
  // move. Both the real mobility and the resulting diagnostic order matter.
  const unblocked=new Map(root);unblocked.delete("2,1");unblocked.set("3,2","queensW");
  assert.deepEqual(compare(unblocked).violations[0].destinations,[[3,2],[2,1]]);
  const missing=new Map(root);missing.delete("2,2");
  assert.equal(compare(missing).violations[0].kind,"release-actor-identity-unknown");
  const captures=[
    {from:[5,3],to:[4,3],piece:"queensW",captured:"bishopsB",side:"W"},
    {from:[2,2],to:[1,2],piece:"rooksB",captured:"pawnsB",side:"B"},
    {from:[1,2],to:[2,2],piece:"rooksB",captured:null,side:"B"}];
  assert.deepEqual(checkReleaseMove(root,captures[0],options),checkReleaseMove(root,captures[0],reference));
  assert.equal(compare(root,captures.slice(1)).violations[0].kind,"initially-immobile-black-piece-moved");
  const captured=new Map(root);captured.set("2,2","queensW");
  assert.equal(compare(captured,[{from:[5,2],to:[2,2],piece:"queensW",captured:"rooksB"}]).ok,true);
  const alternate=new Map(actorLocations);alternate.set("2,2",null);
  assert.equal(checkReleaseInvariants(root,{baseline,actorLocations:alternate}).ok,false);
});
