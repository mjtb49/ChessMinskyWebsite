import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {auditWhiteQueenRelease,releaseTranspositionKey,whiteQueenReleaseArrangements,compileWhiteQueenReleaseAudit} from "../../../src/analysis/search/white-queen-release-audit.js";
import {deviationReplay,deviationPendingReplies,deviationMoveText} from "../../../src/review/deviations/black-deviation-review.js";
import {scopedBlackReplies} from "../../../src/analysis/components/interior-analysis.js";

const template={id:"pass-fixture",source:"transitions/pass-fixture.txt",width:8,height:8,
  pieces:[[1,1,"queensW"],[4,4,"queensW"]]};
const phase={id:"start",label:"Abstract tempo",stateQueenOrigin:[1,1],setup:[]};
const chooseResponse=(board,{history})=>history.length
  ?{ok:true,from:[4,4],to:[4,3],piece:"queensW",captured:null}
  :{ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null};

test("an explicit abstract Black pass supplies a local tempo and preserves replay occupancy",()=>{
  const row=auditWhiteQueenRelease(template,[phase],{allowBlackPass:true},{chooseResponse});
  assert.equal(row.status,"bounded-no-counterexample");
  assert.equal(row.coverage.abstractBlackPasses,1);
  assert.equal(row.coverage.blackMoves,1);
  assert.equal(row.coverage.endpoints,1);
  const item=row.cases.find(c=>c.status==="endpoint"),pass=item.witness[1];
  assert.equal(pass.pass,true);assert.equal(pass.side,"B");assert.equal(pass.from,undefined);
  assert.match(deviationMoveText(pass),/abstract move elsewhere/);
  const entry={template:row,item};
  assert.deepEqual(deviationReplay(entry,1).board,deviationReplay(entry,2).board);
  assert.equal(deviationReplay(entry,3).board.get("4,3"),"queensW");
});

test("pending reply cursors reconstruct abstract passes and ordinary moves exactly",()=>{
  const t={...template,pieces:[...template.pieces,[5,5,"pawnsB"]]};
  const row=auditWhiteQueenRelease(t,[phase],{allowBlackPass:true,maxNodes:1,maxEdges:1,maxPlies:10},{chooseResponse});
  const item=row.cases.find(c=>c.pendingBlackReplyCursor);assert.ok(item);
  assert.equal(item.allowBlackPass,true);
  const remaining=deviationPendingReplies({template:row,item});
  assert.equal(remaining.length,item.pendingBlackReplyCursor.total-item.pendingBlackReplyCursor.offset);
  assert.equal(remaining.at(-1).pass,true);
});

test("abstract pass history is safe for exact transposition keys",()=>{
  const board=new Map([["1,1","queensW"]]),identities=new Map([["1,1","state-queen"]]);
  const node={board,identities,owners:new Map(),queen:[1,1],history:[]};
  const policy={actors:[],kingOrigins:[]},options={phasePolicy:true,stateQueenOrigin:[1,1]};
  const before=releaseTranspositionKey(node,board,policy,options);
  assert.equal(releaseTranspositionKey({...node,history:[{side:"B",pass:true,kind:"pass"}]},board,policy,options),before);
});

test("the real gate planner continues after abstract Black passes",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
  const gate=templates.find(t=>t.source==="state_blocks/gate_bottom_to_top.txt");
  const phase=whiteQueenReleaseArrangements(templates).get(gate.source)[1];
  const row=auditWhiteQueenRelease(gate,[phase],{isolateInteriors:true,allowBlackPass:true,maxNodes:16,maxEdges:48,maxPlies:32});
  assert.ok(row.coverage.abstractBlackPasses>0);
  assert.equal(row.coverage.failures,0);
});

test("a release budget and its checkpoint belong to one authored setup",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
  const source="state_blocks/gate_bottom_to_top.txt",id="release-0";
  const requests=[],execution={chooseResponse:()=>({ok:false,status:"component-context-required",reason:"Fixture stop"}),
    savePhase:request=>requests.push(request)};
  const options={sourceFilter:source,arrangementFilter:id,maxNodes:1,maxEdges:1,
    phaseOptions:{[source]:{[id]:{maxEdges:7}}}};
  const report=compileWhiteQueenReleaseAudit(templates,options,()=>{},execution);
  assert.equal(report.summary.arrangements,1);
  assert.equal(report.templates[0].coverage.arrangementCoverage[0].id,id);
  assert.equal(report.templates[0].coverage.arrangementCoverage[0].effectiveOptions.maxEdges,7);
  assert.equal(requests[0].arrangement.id,id);
  assert.equal(requests[0].options.maxEdges,7);
});

test("the JZ capture from (68,55) selects the original (65,52) pawn's Interior 5",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
  const jz=templates.find(t=>t.source==="state_blocks/jz.txt");
  const phase=whiteQueenReleaseArrangements(templates).get(jz.source).find(a=>a.id==="release-6");
  const row=auditWhiteQueenRelease(jz,[phase],{isolateInteriors:true,allowBlackPass:true,maxEdges:1,maxNodes:1});
  assert.deepEqual(row.arrangements.map(a=>a.id),[phase.id]);
  const item=row.cases.find(c=>c.pendingBlackReplyCursor),areaId=jz.source+"@0,0/interior-5";
  assert.deepEqual(item.criticalPawn,{actorId:"at:65,52",origin:[65,52],square:[65,52],areaId,ply:1});
  assert.deepEqual(item.witness[0].from,[68,55]);
  assert.equal(item.interiorScope.strictOriginalActors,true);
  const entry={template:row,item},next=deviationPendingReplies(entry);
  assert.equal(item.pendingBlackReplyCursor.total,27);
  assert.equal(next.length,item.pendingBlackReplyCursor.total-item.pendingBlackReplyCursor.offset);
  assert.ok(next.at(-1).pass);
  const members=new Set(item.interiorScope.actors.filter(a=>a.areaId===areaId).map(a=>a.start.join()));
  assert.ok(next.every(move=>move.pass||members.has(move.from.join())));
  assert.deepEqual(Object.keys(row.coverage.arrangementCoverage[0].byReleaseInterior),[areaId]);
});

test("a quiet opening keeps both pockets eligible until the first actual pawn capture",()=>{
  const t={id:"choice",source:"synthetic/choice",width:14,height:12,
    pieces:[[6,4,"queensW"],[1,1,"queensW"],[4,7,"pawnsB"],[8,7,"pawnsB"],[2,9,"pawnsB"],[10,9,"pawnsB"]]};
  const regions={source:t.source,bounds:{minX:0,maxX:13,minY:0,maxY:11},corridors:new Set(),entryRays:[],interiorAreas:[
    {id:"left",label:"Left",index:0,runs:[[7,4,4],[9,2,2]],gateBishopGroups:[]},
    {id:"right",label:"Right",index:1,runs:[[7,8,8],[9,10,10]],gateBishopGroups:[]}
  ]};
  const queen=(from,to,captured=null)=>({ok:true,from,to,piece:"queensW",captured});
  const chooseResponse=(board,{history})=>{
    if(!history.length)return queen([6,4],[6,5]);
    if(history.length===2)return queen([6,5],board.has("4,7")?[4,7]:[8,7],"pawnsB");
    return queen([1,1],[1,2]);
  };
  const result=auditWhiteQueenRelease(t,[{id:"start",stateQueenOrigin:[6,4],setup:[]}],
    {isolateInteriors:true,allowBlackPass:true,maxNodes:32,maxEdges:64},{regions,chooseResponse});
  assert.equal(result.coverage.arrangements,1);assert.equal(result.coverage.pendingPositions,0);
  const counts=result.coverage.arrangementCoverage[0].byReleaseInterior;
  assert.equal(counts["before-capture"].blackMoves,5);
  for(const id of ["left","right"]){
    const area=t.source+"@0,0/"+id;
    assert.ok(counts[area]?.blackMoves>0,JSON.stringify(counts));
    const item=result.cases.find(c=>c.criticalPawn?.areaId===area&&c.status==="endpoint");
    assert.equal(item.criticalPawn.ply,3);
    assert.equal(item.witness[2].captured,"pawnsB");
  }
  const bounded=auditWhiteQueenRelease(t,[{id:"start",stateQueenOrigin:[6,4],setup:[]}],
    {isolateInteriors:true,allowBlackPass:true,maxNodes:32,maxEdges:4},{regions,chooseResponse});
  const pending=bounded.cases.filter(item=>item.pendingBlackReplyCursor);
  assert.equal(new Set(pending.map(item=>item.releaseArea)).size,2);
  for(const item of pending){
    const replies=deviationPendingReplies({template:bounded,item});
    assert.ok(replies.length>0);
    assert.deepEqual(item.analysis.nextUntestedBlackReply,replies[0]);
  }
  const board=new Map(),node={board,owners:new Map(),identities:new Map(),queen:[6,5],history:[]},policy={actors:[]};
  const signature=areaId=>releaseTranspositionKey({...node,criticalPawn:{areaId}},board,policy,{phasePolicy:true});
  assert.notEqual(signature("left"),signature("right"));
  assert.notEqual(signature("right"),signature(null));
});

test("only original members may move in a committed release after captures and replacements",()=>{
  const areaId="left",scope={areaId,strictOriginalActors:true,actors:[
    {id:"pawn",origin:[3,8],start:[3,7],piece:"pawnsB",areaId},
    {id:"bishop",origin:[4,4],start:[4,4],piece:"bishopsB",areaId}]};
  const history=[{from:[3,7],to:[3,6],piece:"pawnsB",captured:null,side:"B"},
    {from:[5,5],to:[4,4],piece:"queensW",captured:"bishopsB",side:"W"},
    {from:[6,6],to:[4,4],piece:"bishopsB",captured:"queensW",side:"B"}];
  const board=new Map([["3,6","pawnsB"],["4,4","bishopsB"],["7,7","pawnsB"]]);
  const moves=scopedBlackReplies(board,{minX:0,maxX:9,minY:0,maxY:9},{scope,history});
  assert.deepEqual(moves.map(move=>move.pass?"pass":move.from.join()),["3,6","pass"]);
});
