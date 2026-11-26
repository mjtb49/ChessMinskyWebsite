import test from "node:test";
import assert from "node:assert/strict";
import {compileBlackComponentConfinement,checkBlackComponentConfinement,createTrustedBlackComponentConfinementChecker} from "../../../src/analysis/components/black-component-confinement.js";
import {boardMove,finiteMoves} from "../../../src/chess/finite-review-board.js";
import {auditBlackDeviation} from "../../../src/analysis/search/black-deviation-audit.js";
import {auditWhiteQueenRelease} from "../../../src/analysis/search/white-queen-release-audit.js";

const bounds={minX:0,maxX:19,minY:0,maxY:19};
function fixture(pieces,extra={}){
  const template={id:"trusted",source:"transitions/trusted.txt",width:20,height:20,pieces},board=new Map(pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  const regions={bounds,runs:{corridors:[[8,5,5],[8,14,14]]},entryRays:[{x:10,y:0,direction:-1}]};
  const baseline=compileBlackComponentConfinement(template,{board,regions,...extra});
  return {template,board,baseline,fast:createTrustedBlackComponentConfinementChecker(board,{baseline})};
}
function compare(position,history,{baseline,fast}){
  for(const allowPendingPawnCapture of [false,true])for(const blackToMove of [false,true])assert.deepEqual(fast(position,{history,allowPendingPawnCapture,blackToMove}),
    checkBlackComponentConfinement(position,{baseline,history,allowPendingPawnCapture,blackToMove}),JSON.stringify(history));
}

test("trusted histories preserve the first edge arrival through returns, captures, replacements and White waits",()=>{
  const f=fixture([[3,3,"rooksB"],[4,4,"rooksB"],[5,9,"pawnsB"],[14,9,"pawnsB"],[0,6,"rooksW"],[5,7,"pawnsW"]]);
  let board=f.board;const history=[];compare(board,history,f);
  for(const entry of [
    [[3,3],[0,3]],[[0,6],[0,3]],[[4,4],[3,4]],null,[[3,4],[3,3]],null,
    [[5,9],[5,8]],null,[[14,9],[14,8]],[[5,7],[5,8]],
  ]){
    if(entry){const next=boardMove(board,...entry);board=next.board;history.push({...next.move,side:next.move.piece.endsWith("B")?"B":"W"});}
    else history.push({side:"W",kind:"wait"});
    compare(board,history,f);
  }
  const edge=f.fast(board,{history}).violations.find(v=>v.kind==="black-piece-reached-component-boundary");
  assert.deepEqual(edge.origin,[3,3]);assert.equal(edge.recordedPly,1);
  assert.equal(board.get("3,3"),"rooksB","A surviving replacement does not inherit the captured actor's identity");
});

test("trusted selection preserves every randomized legal history prefix and complete violation ordering",()=>{
  let seed=62544,checks=0;const random=n=>{seed=(1664525*seed+1013904223)>>>0;return seed%n;};
  for(let trial=0;trial<35;trial++){
    const pieces=[[3,3,"rooksB"],[7,7,"bishopsB"],[12,12,"knightsB"],[16,16,"kingsB"],[5,9,"pawnsB"],[14,9,"pawnsB"],
      [2,16,"queensW"],[16,2,"queensW"],[4,4,"pawnsW"],[13,5,"pawnsW"]];
    for(let y=1;y<19;y++)pieces.push([18,y,"pawnsB"]);
    const f=fixture(pieces),history=[];let board=f.board;compare(board,history,f);checks++;
    for(let ply=0;ply<45;ply++){
      const side=ply%2?"W":"B",candidates=[];
      for(const [at,piece]of board)if(piece.endsWith(side))for(const to of finiteMoves(at.split(",").map(Number),piece,board,bounds,true))
        candidates.push([at.split(",").map(Number),to.split(",").map(Number)]);
      if(!candidates.length){if(side==="B")break;history.push({side,kind:"wait"});}
      else {const next=boardMove(board,...candidates[random(candidates.length)]);board=next.board;history.push({...next.move,side});}
      compare(board,history,f);checks++;
    }
  }
  assert.ok(checks>1000);
});

test("any invalid or missing-context setup retains the full default identity check",()=>{
  for(const pieces of [[[5,8,"bishopsB"],[3,3,"pawnsB"]],[[-20,-20,"pawnsB"],[3,3,"pawnsB"]]]){
    const f=fixture(pieces),board=new Map(f.board);board.delete("3,3");
    const history=[{side:"W",kind:"wait"}];compare(board,history,f);
    assert.ok(f.fast(board,{history}).violations.some(v=>v.kind==="black-component-actor-identity-unknown"),
      "The invalid setup fallback even detects an unrecorded edit, as the default checker does");
  }
});

test("the public checker still detects unrecorded edits to otherwise static identities",()=>{
  const f=fixture([[3,3,"pawnsB"],[6,6,"bishopsB"]]),board=new Map(f.board);board.delete("3,3");
  assert.ok(checkBlackComponentConfinement(board,{baseline:f.baseline,history:[{side:"W",kind:"wait"}]}).violations.some(v=>v.kind==="black-component-actor-identity-unknown"));
});

test("both audit APIs produce identical reports with the trusted optimization disabled",()=>{
  const phase={id:"initial",setup:[]},options={maxQueens:0,maxPlies:16,maxNodes:100,maxEdges:500,probeLimit:100,maxCases:30};
  for(const pieces of [[[3,5,"pawnsB"],[6,5,"pawnsB"]],[[3,3,"bishopsB"],[4,4,"pawnsW"],[5,5,"pawnsW"]]]){
    const {template}=fixture(pieces);
    assert.deepEqual(auditBlackDeviation(template,[phase],options),auditBlackDeviation(template,[phase],options,[],{trustedConfinementHistory:false}));
  }
  const {template}=fixture([[3,5,"pawnsB"],[6,5,"pawnsB"],[2,2,"queensW"]]);
  const releasePhase={...phase,stateQueenOrigin:[2,2]},releaseOptions={maxNodes:8,maxEdges:50,maxPlies:10,maxPlanNodes:1};
  const execution={chooseResponse:(board,{history})=>history.length?{ok:false,reason:"No synthetic follow-up"}:{ok:true,from:[2,2],to:[2,3],piece:"queensW",captured:null}};
  assert.deepEqual(auditWhiteQueenRelease(template,[releasePhase],releaseOptions,execution),
    auditWhiteQueenRelease(template,[releasePhase],releaseOptions,{...execution,trustedConfinementHistory:false}));
});
