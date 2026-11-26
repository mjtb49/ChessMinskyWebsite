import test from "node:test";
import assert from "node:assert/strict";
import {auditWhiteQueenRelease} from "../../../src/analysis/search/white-queen-release-audit.js";

test("a shorter path reopens an exact release position and replaces stale longer reply cursors",()=>{
  const template={id:0,source:"transitions/synthetic_depth.txt",width:100,height:100,
    pieces:[[30,30,"queensW"],[30,43,"queensW"],[37,37,"knightsB"]]};
  const arrangement={id:"start",stateQueenOrigin:[30,30],setup:[]},decisions=[];
  const report=auditWhiteQueenRelease(template,[arrangement],{maxNodes:2000,maxEdges:20000,maxPlies:13,maxPlanNodes:1},{
    regions:{bounds:{minX:0,maxX:99,minY:0,maxY:99}},tailSearch:false,shortestFirst:false,
    chooseResponse(board,{history,stateQueen}) {
      decisions.push({board:JSON.stringify([...board].sort(([a],[b])=>a.localeCompare(b))),
        history:history.map(move=>[move.side,move.piece,move.from,move.to,move.captured??null])});
      if(!stateQueen)return {ok:false,reason:"The knight took the state queen."};
      if(board.get("36,39")==="knightsB")return {ok:true,from:[30,43],to:[31,43],piece:"queensW",captured:null};
      const to=history.length?[stateQueen[0]===30?31:30,31]:[30,31];
      return {ok:true,from:stateQueen,to,piece:"queensW",captured:board.get(to.join(","))??null};
    },
  });
  const prior=new Map();let reopened=null;
  for(const decision of decisions){
    if((prior.get(decision.board)?.history.length??0)>decision.history.length
      &&decisions.some(next=>next.history.length===decision.history.length+2&&JSON.stringify(next.history.slice(0,decision.history.length))===JSON.stringify(decision.history))){reopened=decision;break;}
    prior.set(decision.board,decision);
  }
  assert.ok(reopened,
    "A legal Black reply after the shorter White continuation is actually examined instead of discarded as seen");
  assert.ok(report.coverage.horizonReopens>0);
  assert.ok(report.coverage.staleQueuedPositions>0,"Previously queued longer cursors are dropped in favor of the complete shorter cursor");
  assert.ok(report.coverage.uniquePositions>0);
  assert.equal(report.coverage.pendingPositions,0);
  assert.ok(report.coverage.endpoints>0);assert.ok(report.coverage.outcomesByKind["ply-limit"]>0);
  const phase=report.coverage.arrangementCoverage[0];
  assert.equal(phase.horizonReopens,report.coverage.horizonReopens);
  assert.equal(phase.staleQueuedPositions,report.coverage.staleQueuedPositions);
});
