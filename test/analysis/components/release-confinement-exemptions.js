import test from "node:test";
import assert from "node:assert/strict";
import {auditWhiteQueenRelease} from "../../../src/analysis/search/white-queen-release-audit.js";
import {BLUE_ENTRANCE_EXEMPT_ACTORS,BLUE_ENTRANCE_EXEMPT_PAWN_SOURCES} from "../../../src/analysis/components/black-component-criteria.js";

function auditArrival({source,piece,from,to,whiteTarget=null}){
  const template={id:"exemption-fixture",source,width:50,height:50,pieces:[
    [1,1,"queensW"],[2,6,"queensW"],[...from,piece],...(whiteTarget?[[...whiteTarget,"pawnsW"]]:[])]};
  const regions={bounds:{minX:0,maxX:49,minY:0,maxY:49},entryRays:[{x:to[0],y:to[1],direction:1}],specialEntrances:[to]};
  const arrangement={id:"start",stateQueenOrigin:[1,1],setup:[]};
  const chooseResponse=(board,{history})=>history.length
    ?{ok:true,from:[2,6],to:[3,6],piece:"queensW",captured:null,role:"release-endpoint"}
    :{ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null,role:"state-queen-release"};
  const options={maxNodes:1,maxEdges:256,maxPlies:8};
  const fast=auditWhiteQueenRelease(template,[arrangement],options,{regions,chooseResponse});
  const full=auditWhiteQueenRelease(template,[arrangement],options,{regions,chooseResponse,trustedConfinementHistory:false});
  assert.deepEqual(fast,full,"Current exemptions must survive both complete and trusted audit checking");
  assert.equal(fast.coverage.rootRepliesTested,fast.coverage.rootRepliesTotal,"Every legal first Black arrival must be tested");
  return fast;
}

test("release audit preserves both original named blue exemptions before and after White",()=>{
  for(const rule of BLUE_ENTRANCE_EXEMPT_ACTORS){
    const from=rule.localOrigin,to=[from[0]+1,from[1]+(rule.piece==="bishopsB"?1:0)];
    const report=auditArrival({...rule,from,to});
    assert.ok(report.coverage.endpoints>0,`${rule.source} reaches White's actual endpoint after the allowed blue arrival`);
    assert.equal(report.coverage.outcomesByKind["black-piece-on-entrance-ray"],undefined,"No arrival by the sole original exempt actor may be rejected as blue");
  }
});

test("release audit preserves every pipe-owned pawn blue exemption after an unrelated White endpoint",()=>{
  for(const source of BLUE_ENTRANCE_EXEMPT_PAWN_SOURCES){
    const report=auditArrival({source,piece:"pawnsB",from:[5,4],to:[4,3],whiteTarget:[4,3]});
    assert.ok(report.coverage.endpoints>0,`${source} pawn may remain on the actual blue ray`);
    assert.equal(report.coverage.failures,0);
  }
});

test("release audit still fails nonexempt neighboring actors on the same actual blue arrivals",()=>{
  for(const rule of BLUE_ENTRANCE_EXEMPT_ACTORS){
    const from=[rule.localOrigin[0]-2,rule.localOrigin[1]-2],to=[from[0]+1,from[1]+(rule.piece==="bishopsB"?1:0)];
    const report=auditArrival({...rule,from,to}),outcomes=report.cases.filter(item=>item.kind==="black-piece-on-entrance-ray");
    assert.ok(outcomes.length,"The other actor must fail on actual blue arrival");
    assert.ok(outcomes.every(item=>item.status==="failure"&&item.kind==="black-piece-on-entrance-ray"));
    assert.ok(outcomes.every(item=>item.witness.length===2&&item.witness.at(-1).side==="B"));
  }
  const report=auditArrival({source:"misc/ordinary.txt",piece:"pawnsB",from:[5,4],to:[4,3],whiteTarget:[4,3]}),outcomes=report.cases.filter(item=>item.kind==="black-pawn-survived-entrance");
  assert.ok(outcomes.length,"The ordinary pawn must fail after surviving White's response on blue");
  assert.ok(outcomes.every(item=>item.status==="failure"&&item.kind==="black-pawn-survived-entrance"));
  assert.ok(outcomes.every(item=>item.witness.length===3&&item.witness.at(-1).side==="W"));
});
