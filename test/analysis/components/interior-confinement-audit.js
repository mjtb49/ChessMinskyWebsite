import test from "node:test";
import assert from "node:assert/strict";
import {auditWhiteQueenRelease} from "../../../src/analysis/search/white-queen-release-audit.js";
import {auditBlackDeviation} from "../../../src/analysis/search/black-deviation-audit.js";
import {deviationReplay} from "../../../src/review/deviations/black-deviation-review.js";

function endpointFixture(){
  const template={id:"interior-tail",source:"synthetic/interior-tail.txt",width:12,height:12,
    pieces:[[1,1,"queensW"],[1,2,"pawnsB"],[4,3,"queensW"],[3,3,"pawnsW"],[4,6,"rooksB"],[9,8,"pawnsB"]]};
  const regions={source:template.source,bounds:{minX:0,minY:0,maxX:11,maxY:11},corridors:new Set(),entryRays:[],
    interiorAreas:[
      {id:"active",index:0,label:"Active interior",gateBishopGroups:[],runs:[[1,4,4],[2,1,1],[8,9,9]]},
      {id:"remote",index:1,label:"Remote interior",gateBishopGroups:[],runs:[[3,4,4],[6,4,4]]},
    ]};
  const phase={id:"start",stateQueenOrigin:[1,1],setup:[],interiorAreaId:`${template.source}@0,0/active`};
  const endpoint={from:[4,3],to:[3,3],piece:"queensW",captured:null};
  const chooseResponse=(board,{history})=>!history.length
    ?{ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:"pawnsB"}
    :board.get("3,3")==="pawnsW"
      ?{ok:true,from:[3,3],to:[3,4],piece:"pawnsW",captured:null,release:{endpoint,sequence:[endpoint],cursor:0}}
      :{ok:true,...endpoint};
  return {template,regions,phase,endpoint,chooseResponse};
}

test("tail endpoints check untouched remote actors before counting a release or publishing a success certificate",()=>{
  const {template,regions,phase,endpoint,chooseResponse}=endpointFixture();
  const options={isolateInteriors:true,allowBlackPass:true,maxNodes:1,maxEdges:64,maxPlies:12};
  const limited=auditWhiteQueenRelease(template,[phase],options,{regions,chooseResponse,tailSearch:false});
  assert.equal(limited.coverage.failures,0);
  assert.ok(limited.coverage.pendingPositions>0,"The general node cap leaves the candidate endpoint unexamined");

  const report=auditWhiteQueenRelease(template,[phase],options,{regions,chooseResponse});
  assert.ok(report.coverage.tailSearches>0);assert.ok(report.coverage.tailEdges>0);
  assert.equal(report.coverage.tailClosed,0);assert.equal(report.coverage.endpoints,0);
  assert.equal(report.coverage.proofSuccessClosures,0);assert.equal(report.coverage.tailCacheClosures,0);
  const item=report.cases.find(item=>item.kind==="black-piece-can-reach-other-interior");
  assert.ok(item);assert.equal(item.status,"failure");assert.equal(item.analysis.stage,"white-response-invariants");
  assert.deepEqual(item.witness.at(-1),{...endpoint,side:"W",role:"guardian-capture"});
  assert.ok(item.witness.every(move=>move.piece!=="rooksB"),"The remote rook never moves in this projection");
  assert.ok(item.analysis.violations.some(v=>v.kind===item.kind&&v.origin.join()==="4,6"&&v.from.join()==="4,6"
    &&v.to.join()==="4,1"&&v.fromArea.endsWith("/remote")&&v.toArea.endsWith("/active")&&!v.actualMovePlayed));
  const replay=deviationReplay({template:report,item},item.witness.length);
  assert.equal(replay.board.get("3,3"),"queensW");assert.equal(replay.board.get("4,6"),"rooksB");
  assert.equal(replay.board.has("4,1"),false,"The forbidden hypothetical Black move is never inserted into the witness");

  const ordinary=auditWhiteQueenRelease(template,[phase],{...options,maxNodes:16},{regions,chooseResponse,tailSearch:false});
  assert.equal(ordinary.coverage.tailSearches,0);assert.equal(ordinary.coverage.endpoints,0);
  assert.equal(ordinary.coverage.failures,report.coverage.failures,"Ordinary and finishing expansion reject the same endpoint branches");
  assert.ok(ordinary.cases.some(item=>item.kind==="black-piece-can-reach-other-interior"&&item.analysis.stage==="white-response-invariants"));
});

test("standard guardian captures check untouched remote actors immediately after White opens their wall",()=>{
  const {template:original,regions:originalRegions,phase}=endpointFixture();
  const template={...original,pieces:[[1,1,"queensW"],[4,3,"queensW"],[4,6,"rooksB"],[8,8,"pawnsB"]]};
  const regions={...originalRegions,interiorAreas:originalRegions.interiorAreas.map(area=>area.id==="active"
    ?{...area,runs:[[1,4,4],[8,8,8]]}:area)};
  const context={id:"synthetic-with-regions",bounds:regions.bounds,pieces:template.pieces,
    parts:[{source:template.source,width:template.width,height:template.height,offset:[0,0],regions}]};
  const report=auditBlackDeviation(template,[{...phase,contextId:context.id,context}],
    {maxQueens:0,maxNodes:8,maxEdges:32,maxPlies:8,isolateInteriors:true,allowBlackPass:true},[]);
  const item=report.cases.find(item=>item.kind==="black-piece-can-reach-other-interior");
  assert.ok(item);assert.equal(item.status,"failure");assert.equal(item.analysis.stage,"white-response-invariants");
  assert.equal(item.witness.length,2);
  assert.deepEqual(item.witness.map(move=>[move.side,move.piece,move.from,move.to]),[
    ["B","pawnsB",[8,8],[8,7]],["W","queensW",[4,3],[8,7]],
  ]);
  assert.ok(item.analysis.violations.some(v=>v.origin.join()==="4,6"&&v.from.join()==="4,6"&&v.to.join()==="4,1"&&!v.actualMovePlayed));
  const replay=deviationReplay({template:report,item},item.witness.length);
  assert.equal(replay.board.get("4,6"),"rooksB");assert.equal(replay.board.has("4,1"),false);
});
