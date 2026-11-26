import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {whiteQueenReleaseArrangements,expandJzCriticalPawnArrangements,whiteQueenInteriorConfigurations,inventoryWhiteQueenInteriorSetups,auditWhiteQueenRelease,releaseGraphHasCycle,packWhiteQueenReleaseAudit,combineWhiteQueenReleasePhases,compileWhiteQueenReleaseAudit} from "../../../src/analysis/search/white-queen-release-audit.js";
import {deviationReplay} from "../../../src/review/deviations/black-deviation-review.js";
import {finiteMoves,finiteBlackReplies} from "../../../src/chess/finite-review-board.js";
import {localAuditArrangements,compileAuditWhitePolicy,deviationRegions} from "../../../src/analysis/search/black-deviation-audit.js";
import {chooseWhiteCapture} from "../../../src/strategy/white/white-strategy.js";

// Keep the search fixtures' actors away from component edges; confinement is
// tested explicitly below rather than accidentally invalidating setup.
const fixture=pieces=>({id:"test",source:"transitions/synthetic_release.txt",width:8,height:8,pieces});
const initial={id:"start",label:"State queen in chamber",stateQueenOrigin:[1,1],setup:[]};

test("audit records an invalid setup or Black liberation and rejects a White blockade capture before play",()=>{
  const pieces=[[6,6,"queensW"],[7,7,"queensW"],[2,2,"rooksB"],[1,2,"pawnsB"],[3,2,"pawnsB"],[2,1,"pawnsB"],[2,3,"pawnsB"],[5,2,"queensW"],[2,0,"pawnsW"]];
  const template={...fixture(pieces),width:9,height:9},arrangement={...initial,stateQueenOrigin:[6,6]},regions={bounds:{minX:0,minY:0,maxX:8,maxY:8},corridors:new Set(),entryRays:[]};
  const first=()=>({ok:true,from:[6,6],to:[6,5],piece:"queensW",captured:null});
  const setup=auditWhiteQueenRelease(template,[{...arrangement,setup:[["3,2",null]]}],{}, {regions,chooseResponse:first});
  assert.equal(setup.coverage.blackMoves,0);assert.equal(setup.coverage.whiteMoves,0);assert.equal(setup.cases[0].analysis.stage,"setup-invariants");
  const black=auditWhiteQueenRelease(template,[arrangement],{maxNodes:8,maxEdges:32}, {regions,chooseResponse:(board,{history})=>history.length?{ok:false,reason:"Synthetic later continuation"}:first()});
  const released=black.cases.find(c=>c.analysis?.stage==="black-response-invariants");assert.ok(released);assert.equal(released.kind,"initially-immobile-black-piece-mobile");assert.equal(released.witness.length,2);assert.equal(released.witness.at(-1).side,"B");
  const white=auditWhiteQueenRelease(template,[arrangement],{}, {regions,chooseResponse:()=>({ok:true,from:[5,2],to:[3,2],piece:"queensW",captured:"pawnsB"})});
  const rejected=white.cases[0];
  assert.equal(rejected.analysis.stage,"static-capture-restriction");
  assert.deepEqual(rejected.analysis.rejectedCandidate.to,[3,2]);
  assert.equal(rejected.analysis.candidatePlayed,false);
  assert.deepEqual(rejected.witness,[]);
  assert.equal(rejected.status,"unsupported-policy");
  assert.equal(white.coverage.failures,0);
  assert.equal(white.coverage.endpoints,0);
  assert.equal(white.coverage.whiteMoves,0);
});

test("audit refuses a defended gate bishop capture before recording a White endpoint",()=>{
  const template={...fixture([[6,6,"queensW"],[3,1,"queensW"],[2,2,"bishopsB"],[4,2,"rooksB"],
    [1,1,"pawnsW"],[1,3,"pawnsW"],[3,3,"pawnsW"],[4,1,"pawnsW"],[4,3,"pawnsW"],[5,2,"pawnsW"]]),width:9,height:9,gateBishopGroups:[[[2,2],[1,3]]]},arrangement={...initial,stateQueenOrigin:[6,6]};
  const result=auditWhiteQueenRelease(template,[arrangement],{}, {chooseResponse:()=>({ok:true,from:[3,1],to:[2,2],piece:"queensW",captured:"bishopsB"})});
  assert.equal(result.coverage.endpoints,0);assert.equal(result.coverage.whiteMoves,0);assert.equal(result.cases[0].kind,"defended-gate-bishop-capture");assert.equal(result.cases[0].proposedMovePlayed,false);assert.deepEqual(result.cases[0].witness,[]);
});

test("representative evidence preserves all internal outcome counts and distinct reasons",()=>{
  const first={id:"old:1",arrangementId:"phase",status:"inconclusive",kind:"unsupported-white-continuation",reason:"First reason",occurrences:1,reasonCounts:{"First reason":1},witness:[]};
  const raw={scope:{},summary:{inconclusive:4},templates:[{templateId:"fixture",coverage:{inconclusive:4},cases:[first,
    {...first,id:"old:2",reason:"Other reason",occurrences:2,reasonCounts:{"Other reason":2}},
    {...first,id:"old:3",kind:"pending-frontier",reason:"Budget",reasonCounts:{Budget:1}}]}]};
  const report=packWhiteQueenReleaseAudit(raw),cases=report.templates[0].cases;
  assert.equal(cases.length,2);assert.equal(cases[0].id,"fixture:phase:unsupported-white-continuation");assert.equal(cases[0].occurrences,3);
  assert.deepEqual(cases[0].reasonCounts,{"First reason":1,"Other reason":2});assert.equal(cases.reduce((n,c)=>n+c.occurrences,0),raw.summary.inconclusive);
  assert.deepEqual(report.summary,raw.summary);assert.equal(raw.templates[0].cases.length,3);assert.equal(first.occurrences,1);
  assert.equal(report.retention.allUnresolved,false);assert.equal(report.retention.unresolvedWitnesses,"representative");assert.deepEqual(packWhiteQueenReleaseAudit(report),report);
});

test("combining independently searched phases reproduces a complete component search",()=>{
  const template=fixture([[1,1,"queensW"],[4,4,"queensW"]]),options={maxNodes:2,maxEdges:4,maxPlies:6};
  const arrangements=[{...initial,id:"one"},{...initial,id:"two"},{...initial,id:"changed",stateQueenOrigin:[2,1],setup:[["1,1",null],["2,1","queensW"]]}];
  const regions=deviationRegions(template,arrangements.map(a=>a.stateQueenOrigin));
  const endpoint=()=>({ok:true,from:[4,4],to:[4,3],piece:"queensW",captured:null});
  const base=auditWhiteQueenRelease(template,arrangements,options,{regions,chooseResponse:endpoint});
  const split=arrangements.map(a=>auditWhiteQueenRelease(template,[a],options,{regions,chooseResponse:endpoint}));
  assert.deepEqual(combineWhiteQueenReleasePhases(split),base,"checkpointed phases reproduce the complete component search exactly");
  assert.throws(()=>combineWhiteQueenReleasePhases([split[0],split[0]]),/Duplicate/);

});

test("release audit stops on the actual first non-state queen move and retains legal evidence",()=>{
  const template=fixture([[1,1,"queensW"],[4,4,"queensW"],[5,5,"pawnsB"]]);
  const report=auditWhiteQueenRelease(template,[initial],{}, {chooseResponse:()=>({ok:true,from:[4,4],to:[4,3],piece:"queensW",captured:null,role:"release-endpoint"})});
  assert.equal(report.coverage.endpoints,1);assert.equal(report.coverage.blackMoves,0);
  const entry=report.cases.find(c=>c.status==="endpoint");assert.equal(entry.witness.length,1);
  assert.equal(deviationReplay({template:report,item:entry},1).board.get("4,3"),"queensW");
});

const enclosedQueen=()=>[[4,4,"queensW"],[1,1,"queensW"],
  ...[[3,3],[3,4],[3,5],[4,3],[4,5],[5,3],[5,4],[5,5]].map(at=>[...at,"pawnsW"])];
const releasePawn=()=>({ok:true,from:[4,5],to:[4,6],piece:"pawnsW",captured:null});

test("a checked White blocker move liberates an untouched queen, including at the last allowed ply",()=>{
  const template=fixture(enclosedQueen());
  const row=auditWhiteQueenRelease(template,[initial],{maxPlies:1},{chooseResponse:releasePawn});
  const item=row.cases[0];
  assert.equal(item.kind,"non-state-queen-liberated");
  assert.deepEqual(item.liberation,{from:[4,4],to:[4,5],piece:"queensW",captured:null});
  assert.equal(item.potentialMovePlayed,false);assert.equal(item.witness.length,1);
  assert.equal(row.coverage.whiteMoves,1);assert.equal(row.coverage.blackMoves,0);
  const {board}=deviationReplay({template:row,item},1);
  assert.equal(board.get("4,4"),"queensW");
  assert.ok(finiteMoves([4,4],"queensW",board,item.bounds).has("4,5"));
});

test("an authored position may already liberate an original queen, but ordinary mobility and the state queen do not count",()=>{
  const opened={...initial,setup:[["4,5",null]]};
  const template=fixture(enclosedQueen());
  const row=auditWhiteQueenRelease(template,[opened],{},{chooseResponse:()=>assert.fail("no White move is needed")});
  assert.equal(row.coverage.endpoints,1);assert.equal(row.cases[0].witness.length,0);
  assert.deepEqual(row.cases[0].liberation.to,[4,5]);
  const unsupported=()=>({ok:false,reason:"No move in this fixture."});
  for(const [t,arrangement] of [
    [fixture(template.pieces.filter(([x,y])=>x!==3||y!==4)),opened],
    [template,{...opened,stateQueenOrigin:[4,4]}],
    [fixture(template.pieces.filter(([x,y])=>x!==4||y!==4)),{...opened,setup:[...opened.setup,["4,4","queensW"]]}]
  ])assert.equal(auditWhiteQueenRelease(t,[arrangement],{},{chooseResponse:unsupported}).coverage.endpoints,0);
});

test("Black can uncover a queen on his own ply; a pending blue-pawn recapture must still be answered",()=>{
  const template=fixture([...enclosedQueen(),[6,6,"pawnsB"]]);
  const chooseResponse=()=>({ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null});
  const limits={maxNodes:1,maxEdges:64,maxPlies:4};
  const bounds={minX:0,minY:0,maxX:7,maxY:7};
  const run=corridors=>auditWhiteQueenRelease(template,[initial],limits,{chooseResponse,regions:{bounds,corridors:new Set(corridors)}});
  const capturesOpening=(item)=>item.witness[1]?.captured==="pawnsW" && item.witness[1]?.to.join()==="5,5";
  const physical=run([]).cases.find(capturesOpening);
  assert.equal(physical.kind,"non-state-queen-liberated");assert.equal(physical.witness.length,2);
  assert.deepEqual(physical.liberation,{from:[4,4],to:[5,5],piece:"queensW",captured:"pawnsB"});
  const required=run(["5,5"]).cases.find(capturesOpening);
  assert.equal(required.kind,"first-non-state-queen-move");
  assert.deepEqual(required.witness[2].from,[4,4]);assert.equal(required.witness[2].captured,"pawnsB");
});

test("a legal Black-king capture outranks a simultaneously available setup liberation",()=>{
  const template=fixture([...enclosedQueen(),[1,2,"kingsB"]]);
  const row=auditWhiteQueenRelease(template,[{...initial,setup:[["4,5",null]]}],{},{chooseResponse:()=>assert.fail()});
  assert.equal(row.cases[0].kind,"black-king-captured");assert.equal(row.coverage.endpoints,0);
  assert.equal(row.cases[0].witness.at(-1).captured,"kingsB");
});

test("the original White queen recaptures a pawn-taking bishop before its new mobility can end the branch",()=>{
  const t=fixture([...enclosedQueen(),[6,6,"bishopsB"]]);
  const bounds={minX:0,minY:0,maxX:7,maxY:7};
  const row=auditWhiteQueenRelease(t,[initial],{maxNodes:1,maxEdges:64,maxPlies:4},{
    regions:{bounds,corridors:new Set(),entryRays:[]},
    chooseResponse:()=>({ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null})});
  const capture=row.cases.find(c=>c.witness[1]?.piece==="bishopsB"&&c.witness[1].to.join()==="5,5");
  assert.ok(capture);
  assert.equal(capture.kind,"first-non-state-queen-move");
  assert.equal(capture.witness.length,3);
  assert.deepEqual(capture.witness[2].from,[4,4]);
  assert.deepEqual(capture.witness[2].to,[5,5]);
  assert.equal(capture.witness[2].captured,"bishopsB");
});

test("an authored setup capture is played before either release planning or an available liberation",()=>{
  const template={...fixture([...enclosedQueen(),[34,77,"pawnsW"],[35,78,"pawnsB"]]),
    source:"state_blocks/black_input_gate.txt",width:70,height:120};
  const regions={bounds:{minX:0,minY:0,maxX:69,maxY:119},corridors:new Set(),entryRays:[]};
  for(const open of [false,true]){
    const arrangement={...initial,setup:open?[["4,5",null]]:[]};
    const row=auditWhiteQueenRelease(template,[arrangement],{maxPlies:1},{
      regions,chooseResponse:()=>assert.fail("the available guardian capture takes priority")});
    const item=row.cases[0];
    assert.equal(item.kind,open?"non-state-queen-liberated":"ply-limit");
    assert.equal(item.witness.length,1);
    assert.deepEqual(item.witness[0],{side:"W",piece:"pawnsW",from:[34,77],to:[35,78],
      captured:"pawnsB",role:"guardian-capture"});
  }
});

test("a White endpoint may expose a possible edge move while an actual Black edge arrival fails immediately",()=>{
  const template=fixture([[1,1,"queensW"],[3,3,"queensW"],[2,3,"rooksB"],[1,3,"pawnsW"],[2,2,"pawnsW"],[2,4,"pawnsW"]]);
  const response=()=>({ok:true,from:[3,3],to:[3,4],piece:"queensW",captured:null});
  const bounds={minX:0,minY:0,maxX:7,maxY:7};
  const endpoint=auditWhiteQueenRelease(template,[initial],{}, {chooseResponse:response,regions:{bounds,corridors:new Set(["5,3"]),entryRays:[]}});
  assert.equal(endpoint.coverage.endpoints,1);assert.equal(endpoint.coverage.failures,0,"An unplayed edge move does not invalidate the actual White queen endpoint");
  const failed=auditWhiteQueenRelease(template,[{...initial,stateQueenOrigin:[3,3]}],{maxNodes:1,maxEdges:100,maxPlies:8},
    {chooseResponse:(board,{history})=>history.length?{ok:false,reason:"No further synthetic White continuation"}:response(),regions:{bounds,corridors:new Set(),entryRays:[]}});
  const item=failed.cases.find(item=>item.kind==="black-piece-reached-component-boundary"&&item.witness.at(-1)?.to.join()==="7,3");assert.ok(item);
  assert.equal(item.witness.length,2);assert.equal(item.analysis.stage,"black-response-invariants");
  assert.equal(item.threatenedMove,undefined);
  const {board}=deviationReplay({template:failed,item},2);assert.equal(board.get("7,3"),"rooksB");assert.equal(board.get("2,3"),undefined);
  assert.ok(item.analysis.violations.some(violation=>violation.kind===item.kind&&violation.actualMovePlayed===true));
  const confined={...template,pieces:[...template.pieces,[6,3,"pawnsW"]]};
  const allowed=auditWhiteQueenRelease(confined,[initial],{}, {chooseResponse:response,regions:{bounds,corridors:new Set(["5,3"]),entryRays:[]}});
  assert.equal(allowed.coverage.failures,0);assert.equal(allowed.coverage.endpoints,1,"Mere targeting of blue and the edge is allowed");
  const attacked=fixture([[1,1,"queensW"],[4,4,"queensW"],[2,2,"pawnsB"]]);
  const reached=auditWhiteQueenRelease(attacked,[initial],{}, {chooseResponse:()=>({ok:true,from:[4,4],to:[4,3],piece:"queensW",captured:null}),regions:{bounds}});
  assert.equal(reached.coverage.endpoints,1,"state-queen attack alone is deferred once the actual non-state queen has moved");
});

test("a pawn actually entering its component edge fails before a possible White capture, even on blue",()=>{
  const template=fixture([[1,1,"queensW"],[4,2,"queensW"],[4,1,"pawnsB"]]),regions={bounds:{minX:0,minY:0,maxX:7,maxY:7},corridors:new Set(["4,0"]),entryRays:[]};
  const report=auditWhiteQueenRelease(template,[initial],{maxNodes:1,maxEdges:10,maxPlies:8},
    {regions,chooseResponse:()=>({ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null})});
  const item=report.cases.find(item=>item.kind==="black-piece-reached-component-boundary");assert.ok(item);
  assert.equal(item.witness.length,2);assert.equal(item.witness.at(-1).side,"B");assert.deepEqual(item.witness.at(-1).to,[4,0]);
  assert.equal(report.coverage.endpoints,0);const {board}=deviationReplay({template:report,item},2);
  assert.ok(finiteMoves([4,2],"queensW",board,regions.bounds,true).has("4,0"),"The next White capture exists but cannot undo an actual edge arrival");
});

test("release audit enumerates every present Black actor reply before reporting unsupported continuations",()=>{
  const template=fixture([[1,1,"queensW"],[4,4,"pawnsB"],[5,4,"pawnsB"]]);
  const report=auditWhiteQueenRelease(template,[initial],{maxNodes:1,maxEdges:100,maxPlies:8}, {chooseResponse:(board,{history})=>history.length
    ?{ok:false,reason:"No authored continuation in synthetic fixture."}
    :{ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null,role:"state-queen-release"}});
  const board=new Map([["1,2","queensW"],["4,4","pawnsB"],["5,4","pawnsB"]]),bounds={minX:0,minY:0,maxX:5,maxY:5};
  const expected=finiteMoves([4,4],"pawnsB",board,bounds,true).size+finiteMoves([5,4],"pawnsB",board,bounds,true).size;
  assert.equal(report.coverage.blackMoves,expected);assert.equal(report.status,"unsupported-policy");
  assert.ok(report.cases.some(c=>c.kind==="unsupported-white-continuation"));
  assert.equal(Object.values(report.coverage.unresolvedByKind).reduce((a,b)=>a+b,0),report.coverage.unresolved);
  assert.equal(Object.values(report.coverage.unresolvedByReason).reduce((a,b)=>a+b,0),report.coverage.unresolved);
  assert.equal(report.coverage.inconclusive,0,"a missing policy is a diagnosed limitation, not a search cutoff or a pass");
  assert.equal(report.cases.filter(c=>c.status==="unsupported-policy").reduce((n,c)=>n+c.occurrences,0),report.coverage.unresolved);
  assert.ok(report.cases.filter(c=>c.status==="unsupported-policy").length<report.coverage.unresolved,"the interface uses representatives while counting all internal branch stops");
  assert.equal(new Set(report.cases.map(c=>c.id)).size,report.cases.length);
  for(const item of report.cases)deviationReplay({template:report,item},item.witness.length);
});

test("release audit preserves exact per-phase limits and explains a pending frontier without calling White stuck",()=>{
  const template=fixture([[1,1,"queensW"],[5,5,"pawnsB"],[4,5,"pawnsB"]]);
  const report=auditWhiteQueenRelease(template,[initial],{maxEdges:1,phaseOptions:{[template.source]:{start:{maxEdges:2,maxNodes:3,maxPlies:10}}}},
    {chooseResponse:(board,{stateQueen})=>({ok:true,from:stateQueen,to:[stateQueen[0],stateQueen[1]===1?2:1],piece:"queensW",captured:null})});
  const stats=report.coverage.arrangementCoverage[0];assert.deepEqual(stats.effectiveOptions,{maxNodes:3,maxEdges:2,maxPlies:10,maxPlanNodes:64});
  assert.equal(stats.blackMoves,2);assert.equal(stats.pendingPositions,stats.unexpandedPositions+stats.partiallyExpandedPositions);
  const frontier=report.cases.find(c=>c.kind==="pending-frontier");assert.ok(frontier);
  assert.ok(frontier.witness.length>=3,"the retained witness reaches a deeper pending position instead of replaying only the opener");
  assert.equal(frontier.analysis.recordedPlies,stats.deepestPendingPlies);assert.ok(frontier.analysis.limitsReached.includes("maxEdges"));
  assert.match(frontier.reason,/not a claim that White cannot continue/);assert.match(frontier.nextStep,/larger maxEdges/);
  const frontiers=report.cases.filter(c=>c.kind==="pending-frontier");assert.equal(frontiers.length,1);
  assert.equal(frontiers[0].occurrences,stats.pendingPositions);assert.ok(frontiers[0].pendingBlackReplyCursor.total-frontiers[0].pendingBlackReplyCursor.offset<=stats.knownPendingReplies);
  for(const item of frontiers){assert.equal(item.pendingRepliesTested,false);
    const {board}=deviationReplay({template:report,item},item.witness.length);
    const moves=finiteBlackReplies(board,item.bounds);assert.equal(moves.length,item.pendingBlackReplyCursor.total);
    for(const move of moves.slice(item.pendingBlackReplyCursor.offset))assert.ok(finiteMoves(move.from,move.piece,board,item.bounds,true).has(move.to.join(",")));}
  assert.throws(()=>auditWhiteQueenRelease(template,[initial],{phaseOptions:{[template.source]:{start:{maxEdges:0}}}}),/Invalid maxEdges/);
  const plyLimited=auditWhiteQueenRelease(template,[initial],{maxPlies:1},{chooseResponse:()=>({ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null})});
  assert.equal(plyLimited.coverage.unresolvedByKind["ply-limit"],1);assert.equal(plyLimited.coverage.pendingPositions,0);
  assert.equal(plyLimited.coverage.truncatedPhases,1,"a ply cutoff is still a truncated search even with no queued frontier");
});

test("missing adjoining geometry and exhausted White planning have different actionable outcomes",()=>{
  const template=fixture([[1,1,"queensW"]]);
  for(const [status,kind,stage]of [["context-required","component-context-required","assembly-context"],["inconclusive","release-planning-limit","release-planning"]]){
    const report=auditWhiteQueenRelease(template,[initial],{}, {chooseResponse:()=>({ok:false,status,reason:"Specific diagnostic",context:{kind:"adjoining-component-required"},limits:{maxNodes:64}})});
    const item=report.cases[0];assert.equal(item.kind,kind);assert.equal(item.analysis.stage,stage);assert.equal(item.occurrences,1);
    assert.equal(item.status,status);assert.equal(report.status,status);assert.equal(report.coverage.unresolved,1);
    assert.equal(report.coverage.inconclusive,Number(status==="inconclusive"));assert.equal(report.coverage.searchComplete,false);
    assert.equal(report.coverage.unresolvedByKind[kind],1);assert.equal(report.coverage.unresolvedByReason["Specific diagnostic"],1);
  }
  const choices=[{from:[1,1],to:[1,2],piece:"queensW",captured:null,branch:"continue"},{from:[1,1],to:[2,1],piece:"queensW",captured:null,branch:"repeat"}];
  const report=auditWhiteQueenRelease(template,[initial],{}, {chooseResponse:()=>({ok:false,status:"authored-choice-required",reason:"Choose the authored input.",choices})});
  assert.equal(report.cases[0].kind,"authored-white-choice-required");assert.equal(report.cases[0].contextExpected,true);
  assert.equal(report.cases[0].status,"choice-required");assert.equal(report.status,"choice-required");assert.equal(report.coverage.inconclusive,0);
  assert.deepEqual(report.cases[0].choices,choices);assert.equal(report.coverage.unresolvedByKind["unsupported-white-continuation"],undefined);
});

test("fair release scheduling tests every immediate Black response while retaining deep queen endpoints",()=>{
  const template={...fixture([[1,1,"queensW"],[0,0,"queensW"],...[5,6,7,8,9].map(x=>[x,10,"pawnsB"])]),width:12,height:12};
  let deepEndpointProposals=0;
  const report=auditWhiteQueenRelease(template,[initial],{maxNodes:24,maxEdges:180,maxPlies:20},{chooseResponse:(board,{stateQueen,history})=>{
    if(!stateQueen)return {ok:false,reason:"Synthetic state queen was captured."};
    if(history.length>=8&&board.get("0,0")==="queensW"){
      deepEndpointProposals++;return {ok:true,from:[0,0],to:[0,1],piece:"queensW",captured:board.get("0,1")??null};
    }
    return {ok:true,from:stateQueen,to:[1,stateQueen[1]===1?2:1],piece:"queensW",captured:board.get(`1,${stateQueen[1]===1?2:1}`)??null,
      release:{syntheticMovesRemaining:8-history.length}};
  }});
  const phase=report.coverage.arrangementCoverage[0];
  assert.ok(phase.rootRepliesTotal>4);assert.equal(phase.rootRepliesTested,phase.rootRepliesTotal,"a wide deep subtree cannot starve remaining immediate replies");
  assert.equal(phase.states,24);assert.ok(phase.blackMoves>phase.rootRepliesTotal,"known cursors continue even after no further position can be expanded");
  assert.ok(deepEndpointProposals>0,"fair scheduling still reaches the long release route");assert.equal(report.coverage.failures,0);
  assert.equal(phase.depthCoverage.reduce((n,d)=>n+d.testedReplies,0),phase.blackMoves);
  for(const depth of phase.depthCoverage)assert.equal(depth.knownLegalReplies,depth.testedReplies+depth.pendingReplies);
});

test("release audit never treats missing Black waits or absent state-queen contexts as passes",()=>{
  const template=fixture([[1,1,"queensW"]]);
  const report=auditWhiteQueenRelease(template,[initial],{}, {chooseResponse:()=>({ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null})});
  assert.equal(report.status,"context-required");assert.ok(report.cases.some(c=>c.kind==="external-black-turn-required"));
  assert.equal(auditWhiteQueenRelease(template,[]).status,"context-required");
  assert.equal(auditWhiteQueenRelease(template,[]).contextExpected,undefined,"an unknown missing fixture is not automatically an expected omission");
  const primitive=auditWhiteQueenRelease({...template,source:"misc/wall_horizontal.txt"},[]);
  assert.equal(primitive.contextExpected,true);assert.equal(primitive.cases[0].contextExpected,true);
  assert.match(primitive.cases[0].reason,/omission.*expected/);
});

test("exact finishing checks close every Black reply after the branch-node cap without hiding extra edges",()=>{
  const template=fixture([[1,1,"queensW"],[3,0,"queensW"],[2,0,"pawnsW"],[4,5,"pawnsB"],[5,5,"pawnsB"]]);
  const endpoint={from:[3,0],to:[2,0],piece:"queensW",captured:null};
  const chooseResponse=(board,{history})=>!history.length?{ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null}:
    board.get("2,0")==="pawnsW"?{ok:true,from:[2,0],to:[2,1],piece:"pawnsW",captured:null,
      release:{endpoint,sequence:[endpoint],cursor:0}}:{ok:true,...endpoint};
  const options={maxNodes:1,maxEdges:20,maxPlies:12},execution={chooseResponse,regions:{}};
  const limited=auditWhiteQueenRelease(template,[initial],options,{...execution,tailSearch:false});
  assert.equal(limited.coverage.pendingPositions,2);assert.equal(limited.coverage.endpoints,0);
  const finished=auditWhiteQueenRelease(template,[initial],options,execution),phase=finished.coverage.arrangementCoverage[0];
  assert.equal(phase.rootRepliesTested,phase.rootRepliesTotal);assert.equal(phase.states,1);
  assert.equal(phase.tailClosed,2);assert.equal(phase.tailEdges,4);assert.equal(phase.blackMoves,6);assert.equal(phase.endpoints,4);
  assert.equal(finished.coverage.pendingPositions,0);assert.equal(finished.status,"bounded-no-counterexample");
  for(const item of finished.cases)deviationReplay({template:finished,item},item.witness.length);
  const stopped=auditWhiteQueenRelease(template,[initial],{...options,maxEdges:3},execution);
  assert.equal(stopped.coverage.blackMoves,3,"finishing checks obey the unchanged global edge limit");
  assert.ok(stopped.coverage.pendingPositions>0);assert.equal(stopped.coverage.tailClosed,0);
  for(const item of stopped.cases.filter(c=>c.kind==="pending-frontier")){
    const {board}=deviationReplay({template:stopped,item},item.witness.length);
    assert.equal(finiteBlackReplies(board,item.bounds).length,item.pendingBlackReplyCursor.total);
  }
  const unsupported=auditWhiteQueenRelease(template,[initial],options,{...execution,chooseResponse:(board,opts)=>
    opts.history.at(-1)?.from.join(",")==="4,4"?{ok:false,reason:"One concrete finishing reply is unsupported."}:chooseResponse(board,opts)});
  assert.equal(unsupported.status,"unsupported-policy");assert.equal(unsupported.coverage.tailClosed,1);
  assert.equal(unsupported.coverage.unresolvedByKind["unsupported-white-continuation"],1);
  assert.equal(unsupported.coverage.endpoints,3,"a failed finishing branch cannot be counted as a queen endpoint");
});

test("an active release delegates nonqueen guardian captures so a safe queen endpoint can take priority",()=>{
  const template=fixture([[1,1,"queensW"],[4,4,"queensW"],[2,1,"pawnsW"],[3,3,"pawnsB"]]);let delegated=0;
  const report=auditWhiteQueenRelease(template,[initial],{maxNodes:4,maxEdges:8,maxPlies:12},{regions:{},chooseResponse:(board,{history,guardianCapture})=>{
    if(!history.length)return {ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null,
      release:{version:1,source:template.source,stateQueenOrigin:[1,1],sequence:[],cursor:0,endpoint:null}};
    assert.ok(guardianCapture?.ok);assert.equal(guardianCapture.piece,"pawnsW");assert.equal(guardianCapture.captured,"pawnsB");delegated++;
    return {ok:true,from:[4,4],to:[4,3],piece:"queensW",captured:null};
  }});
  assert.equal(delegated,1);assert.equal(report.coverage.endpoints,1);assert.equal(report.coverage.blackMoves,1);
  const witness=report.cases.find(c=>c.status==="endpoint").witness;
  assert.equal(witness.at(-1).piece,"queensW");assert.equal(witness.some(m=>m.piece==="pawnsW"),false);
  deviationReplay({template:report,item:report.cases.find(c=>c.status==="endpoint")},witness.length);
});

test("release evidence retains a guardian veto without relabeling its adjoining-context diagnostic",()=>{
  const template=fixture([[1,1,"queensW"],[2,1,"pawnsW"],[3,3,"pawnsB"]]);
  const guardianRejection={rejectedCandidate:{from:[2,1],to:[3,2],piece:"pawnsW"},
    blackReply:{from:[2,2],to:[2,1],piece:"pawnsB"},violations:[{kind:"initially-immobile-black-piece-mobile"}]};
  const report=auditWhiteQueenRelease(template,[initial],{maxNodes:4,maxEdges:8,maxPlies:12},{regions:{},chooseResponse:(_board,{history,guardianCapture})=>{
    if(!history.length)return {ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null,
      release:{version:1,source:template.source,stateQueenOrigin:[1,1],sequence:[],cursor:0,endpoint:null}};
    assert.equal(guardianCapture?.ok,true);
    return {ok:false,status:"context-required",guardianCaptureRejected:true,reason:"Neighboring geometry is required; this guardian capture remains rejected.",
      analysis:{stage:"assembly-context",guardianRejection}};
  }});
  assert.equal(report.coverage.failures,0);assert.equal(report.coverage.endpoints,0);
  const item=report.cases.find(c=>c.kind==="component-context-required");assert.ok(item);
  assert.equal(item.guardianCaptureRejected,true);assert.deepEqual(item.analysis.guardianRejection,guardianRejection);
  assert.equal(item.witness.some(m=>m.piece==="pawnsW"),false,"The hypothetical rejected capture is never played.");
});

test("release audit catches illegal programmed White responses as failures",()=>{
  const template=fixture([[1,1,"queensW"],[1,2,"pawnsW"]]);
  const report=auditWhiteQueenRelease(template,[initial],{}, {chooseResponse:()=>({ok:true,from:[1,1],to:[1,3],piece:"queensW",captured:null})});
  assert.equal(report.status,"failure");assert.equal(report.cases[0].kind,"illegal-white-response");
});

test("a captured state queen can release a guardian queen and is not automatically a failure",()=>{
  const template=fixture([[1,1,"queensW"],[3,1,"queensW"],[3,3,"pawnsB"]]);
  const report=auditWhiteQueenRelease(template,[initial],{maxNodes:1,maxEdges:100,maxPlies:8},{chooseResponse:(board,{history})=>history.length
    ?{ok:false,reason:"No synthetic continuation"}:{ok:true,from:[1,1],to:[2,2],piece:"queensW",captured:null}});
  assert.equal(report.coverage.failures,0);
  assert.ok(report.coverage.endpoints>0);
  const endpoint=report.cases.find(c=>c.status==="endpoint");assert.ok(endpoint);
  assert.ok(report.cases.some(c=>c.status==="endpoint"&&c.witness.some(move=>move.side==="B"&&move.captured==="queensW")),"A concrete Black capture of the state queen reaches a different queen's endpoint");
  for(const item of report.cases)deviationReplay({template:report,item},item.witness.length);
});

test("Black capturing White's king ends a geometrically valid release branch before another White response",()=>{
  const template=fixture([[1,1,"queensW"],[3,4,"knightsB"],[4,2,"kingsW"]]);
  const regions={bounds:{minX:0,minY:0,maxX:7,maxY:7},corridors:new Set(),entryRays:[],complete:true};
  const report=auditWhiteQueenRelease(template,[initial],{maxNodes:8,maxEdges:64,maxPlies:8},{regions,
    chooseResponse:(board,{history})=>history.length?{ok:false,reason:"No later synthetic response"}:
      {ok:true,piece:"queensW",from:[1,1],to:[1,2],captured:null}});
  const terminal=report.cases.find(item=>item.kind==="white-king-captured");
  assert.ok(terminal);assert.equal(terminal.status,"failure");assert.equal(terminal.witness.length,2);
  assert.deepEqual(terminal.witness.at(-1),{side:"B",piece:"knightsB",from:[3,4],to:[4,2],captured:"kingsW"});
  assert.equal(report.coverage.whiteMoves,1,"No White reply may repair or follow the king capture");
  deviationReplay({template:report,item:terminal},terminal.witness.length);
});

test("release inventory retains actual state queens and bishop phases in both component and instruction graphs",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const inventory=whiteQueenReleaseArrangements(templates);
  for(const source of ["misc/inc_state_middle.txt","state_blocks/jz.txt","state_blocks/black_input_gate.txt","state_caps/halt_state_top.txt"]){
    const template=templates.find(t=>t.source===source),arrangements=inventory.get(source);assert.ok(arrangements.length,source);
    const signatures=new Set();for(const arrangement of arrangements){
      const board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
      for(const [at,piece]of arrangement.setup)if(piece)board.set(at,piece);else board.delete(at);
      assert.equal(board.get(arrangement.stateQueenOrigin.join(",")),"queensW");
      const signature=JSON.stringify([arrangement.stateQueenOrigin,arrangement.setup]);assert.ok(!signatures.has(signature));signatures.add(signature);
    }
  }
  assert.equal(inventory.get("misc/pipe_l_leak.txt").length,2,"Critical crossings have explicitly conditional upper/lower entry fixtures");
  assert.ok(inventory.get("misc/pipe_l_leak.txt").every(a=>a.provenance.conditional));
  assert.equal(inventory.get("misc/pipe_l_no_leak.txt").length,0,"Safe through-pipes require adjoining main-line context");
});

test("every authored JZ release phase has exactly intact and both-absent critical-pawn variants",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url))),template=templates.find(t=>t.source==="state_blocks/jz.txt");
  const arrangements=whiteQueenReleaseArrangements(templates).get(template.source),intact=arrangements.filter(a=>a.criticalPawnVariant==="intact");
  assert.deepEqual(intact.map(a=>a.id),Array.from({length:29},(_,i)=>`release-${i}`),"Existing phase IDs and ordering remain stable.");
  assert.equal(arrangements.length,2*intact.length);assert.equal(new Set(arrangements.map(a=>a.id)).size,arrangements.length);
  const boardOf=arrangement=>{const board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));for(const[at,piece]of arrangement.setup)if(piece)board.set(at,piece);else board.delete(at);return board;};
  for(const base of intact){const variants=arrangements.filter(a=>a.originalReleaseArrangementId===base.id),original=boardOf(base);
    assert.deepEqual(variants.map(a=>a.criticalPawnVariant),["intact","both-absent"]);
    for(const variant of variants){const board=boardOf(variant),absent=new Set(variant.criticalPawnsAbsent.map(at=>at.join()));
      assert.equal(board.get(variant.stateQueenOrigin.join()),"queensW");assert.deepEqual(variant.stateQueenOrigin,base.stateQueenOrigin);
      for(const at of ["26,51","76,51"])assert.equal(board.has(at),!absent.has(at));
      for(const at of new Set([...original.keys(),...board.keys()]))if(!["26,51","76,51"].includes(at))assert.equal(board.get(at),original.get(at),`${variant.id}: only the named pawns change`);
      assert.equal(variant.provenance.line,base.provenance.line);assert.equal(variant.provenance.node,base.provenance.node);assert.deepEqual(variant.provenance.path,base.provenance.path);
      if(absent.size){assert.equal(variant.id,`${base.id}-critical-${variant.criticalPawnVariant}`);assert.equal(variant.provenance.conditional,true);
        assert.equal(variant.provenance.baseArrangementId,base.id);assert.match(variant.assumptions[0],/does not assert an earlier capture sequence/);}
    }
  }
});

test("a manual single-absent JZ setup adds only the both-absent inventory variant and preserves its state queen",()=>{
  const template={source:"state_blocks/jz.txt",width:100,height:80,pieces:[[26,51,"pawnsB"],[76,51,"pawnsB"]]};
  const phase={id:"captured-ja",label:"State queen after the JA capture",stateQueenOrigin:[26,51],setup:[["26,51","queensW"]],provenance:{line:"test-capture",node:"after-capture",path:["capture-ja"]}};
  const before=structuredClone({template,phase}),variants=expandJzCriticalPawnArrangements(template,[phase]);
  assert.deepEqual(variants.map(a=>a.criticalPawnVariant),["both-absent"]);
  assert.equal(variants[0].id,"captured-ja-critical-both-absent");
  for(const variant of variants){assert.deepEqual(variant.setup.find(([at])=>at==="26,51"),["26,51","queensW"]);assert.deepEqual(variant.stateQueenOrigin,[26,51]);}
  assert.deepEqual({template,phase},before,"Inventory expansion must not edit the original geometry or input phase.");
});

test("standard and release JZ inventories cover exactly the same Black arrangements in the two pawn conditions",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url))),template=templates.find(t=>t.source==="state_blocks/jz.txt");
  const base=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  const boardOf=arrangement=>{const board=new Map(base);for(const[at,piece]of arrangement.setup)if(piece)board.set(at,piece);else board.delete(at);return board;};
  const signature=board=>JSON.stringify([...board].sort(([a],[b])=>a.localeCompare(b)));
  const standard=localAuditArrangements(templates).arrangements.get(template.source),release=whiteQueenReleaseArrangements(templates).get(template.source);
  const standardBoards=new Set(standard.map(arrangement=>signature(boardOf(arrangement)))),releaseBoards=new Set();
  assert.equal(standard.length,16);assert.equal(standardBoards.size,standard.length,"Eight distinct Black arrangements each retain two critical-pawn conditions.");
  for(const arrangement of release){const board=boardOf(arrangement);assert.equal(board.get(arrangement.stateQueenOrigin.join()),"queensW");
    board.delete(arrangement.stateQueenOrigin.join());const key=signature(board);
    assert.ok(standardBoards.has(key),`${arrangement.id}: removing only the mobile state queen must recover a tested standard arrangement`);releaseBoards.add(key);
  }
  assert.deepEqual(releaseBoards,standardBoards,"No standard JZ Black arrangement or missing-pawn condition is omitted from release phases.");
});

test("JZ missing-pawn variants retain the original Black immobility baseline",()=>{
  const template={id:0,source:"state_blocks/jz.txt",width:100,height:80,pieces:[[26,51,"pawnsB"],[76,51,"pawnsB"],
    [76,52,"rooksB"],[75,52,"pawnsB"],[77,52,"pawnsB"],[76,53,"pawnsB"]]};
  const phase={id:"original",label:"Conditional baseline check",stateQueenOrigin:[1,1],setup:[["1,1","queensW"]]};
  const variants=expandJzCriticalPawnArrangements(template,[phase]),limits={maxNodes:2,maxEdges:2,maxPlies:4,maxPlanNodes:2};
  const intact=auditWhiteQueenRelease(template,[variants[0]],limits,{chooseResponse:()=>({ok:false,status:"unsupported",reason:"No continuation supplied by this test."})});
  assert.equal(intact.coverage.failures,0);
  const absent=auditWhiteQueenRelease(template,[variants.find(a=>a.criticalPawnVariant==="both-absent")],limits,
    {chooseResponse:()=>{throw new Error("An invalid setup must stop before a White decision.");}});
  assert.equal(absent.coverage.failures,1);assert.equal(absent.coverage.blackMoves,0);
  assert.equal(absent.cases[0].analysis.stage,"setup-invariants");assert.equal(absent.cases[0].kind,"initially-immobile-black-piece-mobile");
  assert.deepEqual(absent.cases[0].analysis.violations[0].origin,[76,52]);
});

test("real JZ intact and both-absent phases both reach legal queen-release endpoints under Black replies",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url))),template=templates.find(t=>t.source==="state_blocks/jz.txt");
  const arrangements=whiteQueenReleaseArrangements(templates).get(template.source),limits={maxNodes:16,maxEdges:64,maxPlies:32,maxPlanNodes:128};
  const options={maxNodes:1,maxEdges:1,maxPlies:2,maxPlanNodes:1,phaseOptions:{[template.source]:{"release-20":limits}}};
  for(const id of ["release-20","release-20-critical-both-absent"]){
    const phase=arrangements.find(a=>a.id===id),report=auditWhiteQueenRelease(template,[phase],options);
    assert.deepEqual(report.coverage.arrangementCoverage[0].effectiveOptions,limits,"Missing-pawn variants inherit the intact phase's configured search budget.");
    assert.ok(report.coverage.blackMoves>0&&report.coverage.blackMoves<=limits.maxEdges);
    assert.ok(report.coverage.endpoints>0,`${id}: actually move a non-state queen after tested Black replies`);
    assert.equal(report.coverage.failures,0);assert.ok(report.coverage.pendingPositions>0,"This small regression budget does not claim full graph closure.");
    const first=report.arrangements[0].candidateWhiteSequence[0];assert.deepEqual(first.from,[28,49]);assert.deepEqual(first.to,[26,51]);
    assert.equal(first.captured,phase.criticalPawnVariant==="intact"?"pawnsB":null,"The absent-pawn route enters the empty square without an invented capture.");
    assert.equal(report.arrangements[0].criticalPawnVariant,phase.criticalPawnVariant);
    for(const item of report.cases)assert.doesNotThrow(()=>deviationReplay({template:report,item},item.witness.length));
  }
});

test("all-interior setup pages are deterministic, include earlier guard pushes, and never overwrite occupants",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="misc/inc_state_middle.txt"),arrangements=[{id:"initial",label:"Initial",setup:[]}];
  const first=whiteQueenInteriorConfigurations(template,arrangements,{limit:7}),second=whiteQueenInteriorConfigurations(template,arrangements,{offset:7,limit:7});
  assert.equal(first.configurations.length,7);assert.equal(second.configurations.length,7);assert.equal(first.total,second.total);
  assert.deepEqual(first.configurations.map(c=>c.configurationIndex),[0,1,2,3,4,5,6]);
  const all=whiteQueenInteriorConfigurations(template,arrangements,{limit:first.total});assert.equal(all.complete,true);
  assert.ok(all.configurations.some(c=>c.priorGuardPush));assert.ok(all.configurations.every(c=>c.originalBlackArrangementId==="initial"));
  assert.equal(new Set(all.configurations.map(c=>c.id)).size,all.total);
  assert.ok(whiteQueenInteriorConfigurations(template,arrangements,{limit:0,includeDeferredGuards:false}).total<all.total);
  for(const config of all.configurations){const square=config.stateQueenOrigin.join(","),last=config.setup.find(([at])=>at===square);assert.equal(last[1],"queensW");
    assert.ok(!template.pieces.some(([x,y])=>`${x},${y}`===square)||config.priorGuardPush?.from.join(",")===square);}
});

test("Figure 22 transpositions remember the tracked queen captured ah43 from either approach in the WHITE entrances",async()=>{
  const {releaseTranspositionKey}=await import("../../../src/analysis/search/white-queen-release-audit.js");
  const home=[39,42],target=[38,41],corner=[38,42];
  const original=new Map([[home.join(),"queensW"],[target.join(),"pawnsB"]]);
  const final=new Map([[home.join(),"queensW"]]),identities=new Map([[home.join(),"queensW@39,42"]]);
  const move=(from,to,captured=null)=>({side:"W",piece:"queensW",from,to,captured});
  const pass={side:"B",pass:true};
  const direct=[move(home,target,"pawnsB"),pass,move(target,home)];
  const around=[move(home,corner),pass,move(corner,target,"pawnsB"),pass,move(target,home)];
  const policy={actors:[],kingOrigins:[]},node={board:final,identities,owners:new Map(),queen:home,continuation:null};
  const key=(history,source,compact=false)=>releaseTranspositionKey({...node,history},original,policy,
    {source,...(compact?{stateQueenOrigin:home}:{})});
  const ordinary=key(direct,undefined);
  assert.equal(ordinary,key(around,undefined));
  assert.equal(key(direct,"state_blocks/jz.txt"),key(around,"state_blocks/jz.txt"),"a different approach to the WHITE entrance square creates no JZ obligation");
  for(const source of ["transitions/transition_entrance_r.txt","transitions/transition_exit_r_with_white_input.txt"]){
    assert.equal(key(direct,source),ordinary);
    assert.equal(key(around,source),ordinary);
  }
  for(const side of ["l","r"]){
    const source=`transitions/transition_entrance_${side}_with_white_input.txt`;
    assert.equal(key(around,source),key(direct,source));
    assert.deepEqual(JSON.parse(key(direct,source)),[...JSON.parse(ordinary),"critical-pawn-capture"]);
    assert.equal(key(direct,source,true),key(direct,source));
    assert.equal(key(around,source,true),key(around,source));
    const bridge=[36,41],bishop=[37,42];
    const straight=[move(home,target,"pawnsB"),pass,move(target,bishop,"bishopsB")];
    const detour=[move(home,target,"pawnsB"),pass,move(target,bridge),pass,move(bridge,bishop,"bishopsB")];
    const originalWithBishop=new Map([...original,[bishop.join(),"bishopsB"]]);
    const arrived={...node,queen:bishop,board:new Map([[bishop.join(),"queensW"]]),identities:new Map([[bishop.join(),"queensW@39,42"]])};
    const atBishop=(history,fullBoard)=>releaseTranspositionKey({...arrived,history},originalWithBishop,policy,
      {source,stateQueenOrigin:home,fullBoard});
    assert.notEqual(atBishop(straight,true),atBishop(detour,true));
    assert.equal(atBishop(straight,false),atBishop(straight,true));
    assert.equal(atBishop(detour,false),atBishop(detour,true));
  }
});

test("the JZ audit delegates an elective wall-queen capture after Qx(54,49) and plays a compulsory blue capture",()=>{
  const home=[48,55],guardian=[60,52],arrival=[63,52];
  const template={id:1,source:"state_blocks/jz.txt",width:80,height:65,pieces:[[...home,"queensW"],[54,49,"pawnsB"],
    [55,43,"pawnsB"],[55,42,"pawnsW"],[63,53,"pawnsB"],[...guardian,"queensW"]]};
  const start={id:"central",label:"Central JZ",stateQueenOrigin:home,setup:[]};
  for(const compulsory of [false,true]){
    let elective=0;
    const report=auditWhiteQueenRelease(template,[start],{maxNodes:8,maxEdges:8,maxPlies:8},{verifyKeys:true,
      regions:{entranceCorridors:compulsory?[arrival]:[]},chooseResponse:(_board,{history,guardianCapture})=>{
        if(!history.length)return {ok:true,from:home,to:[54,49],piece:"queensW",captured:"pawnsB"};
        if(history.at(-1).to?.join()===arrival.join()){
          assert.equal(compulsory,false);
          assert.deepEqual(guardianCapture?.from,guardian);
          assert.deepEqual(guardianCapture?.to,arrival);
          elective++;
        }
        return {ok:false,status:"no-local-candidate",reason:"No further fixture move."};
      }});
    assert.equal(elective,Number(!compulsory));
    const captured=report.cases.find(c=>c.kind==="first-non-state-queen-move");
    assert.equal(Boolean(captured),compulsory);
    if(compulsory)assert.deepEqual(captured.witness.at(-1).to,arrival);
  }
});

test("central JZ proof keys remember the stage and anchor after a queen returns to the same square",async()=>{
  const {releaseTranspositionKey}=await import("../../../src/analysis/search/white-queen-release-audit.js");
  const source="state_blocks/jz.txt",home=[48,55],critical=[54,49],turn=[55,49];
  const move=(from,to,captured=null)=>({piece:"queensW",side:"W",from,to,captured});
  const root=new Map([[home.join(),"queensW"],[critical.join(),"pawnsB"]]);
  const board=new Map([[critical.join(),"queensW"]]),node={board,queen:critical,owners:new Map(),identities:new Map([[critical.join(),"state-queen"]]),continuation:null};
  const policy={actors:[],kingOrigins:[]};
  const signature=(history,fullBoard=false)=>releaseTranspositionKey({...node,history},root,policy,{source,stateQueenOrigin:home,fullBoard});
  const capture=move(home,critical,"pawnsB"),pass={side:"B",pass:true},first=[capture],advanced=[capture,pass,move(critical,turn),pass,move(turn,critical)];
  assert.notEqual(signature(first),signature(advanced));
  assert.equal(signature(advanced),signature(advanced,true));
  assert.equal(signature([pass,...advanced]),signature(advanced));
  const push={side:"B",piece:"pawnsB",from:[55,43],to:[55,42],captured:null};
  const targetPosition=history=>JSON.parse(signature(history)).at(-1)[2];
  assert.deepEqual(targetPosition(first),[55,43]);
  assert.deepEqual(targetPosition([capture,push]),[55,42]);
  assert.equal(targetPosition([capture,push,{side:"W",piece:"rooksW",from:[55,41],to:[55,42],captured:"pawnsB"}]),null);
  const elsewhere=[capture,pass,move([8,8],[9,8]),pass,move([9,8],[8,8])];
  assert.notEqual(signature(first),signature(elsewhere));
  const guardian={side:"W",piece:"bishopsW",from:[60,47],to:[59,48],captured:"bishopsB"};
  assert.notEqual(signature([guardian,pass,capture]),signature([capture,pass,guardian]));
  // The same guardian origin can be vacated with or without a new queen move.
  // Both orders finish on the same board after the neighboring rook returns.
  for(let x=59;x<=61;x++)for(let y=45;y<=47;y++){
    const at=[x,y].join(),piece=at==="60,46"?"queensW":at==="60,47"?"bishopsW":at==="61,45"?"rooksW":"pawnsW";
    root.set(at,piece);board.set(at,piece);
  }
  root.set("59,48","bishopsB");board.delete("60,47");board.set("59,48","bishopsW");
  const leave={side:"W",piece:"rooksW",from:[61,45],to:[62,45],captured:null};
  const back={...leave,from:leave.to,to:leave.from};
  const actuallyFreed=signature([capture,pass,guardian,pass,leave,pass,back]);
  const previouslyMobile=signature([capture,pass,leave,pass,guardian,pass,back]);
  assert.notEqual(actuallyFreed,previouslyMobile);
  assert.deepEqual(JSON.parse(actuallyFreed).at(-1).at(-1),[[[60,46],[60,47]]]);
  assert.deepEqual(JSON.parse(previouslyMobile).at(-1).at(-1),[]);
});

test("release transpositions retain actor identity, Black ownership and the unplayed strategy suffix",async()=>{
  const {releaseTranspositionKey}=await import("../../../src/analysis/search/white-queen-release-audit.js");
  const board=new Map([["1,1","queensW"],["2,2","queensW"],["4,4","pawnsB"]]);
  const identities=new Map([["1,1","state-queen"],["2,2","queensW@2,2"],["4,4","pawnsB@4,4"]]);
  const owners=new Map([["4,4",{origin:[4,4],minY:0}]]),policy={actors:[{origin:[2,2],piece:"queensW",enabled:true}],kingOrigins:[]};
  const move={from:[1,1],to:[1,2],piece:"queensW",captured:null};
  const continuation={version:1,source:"Test",stateQueenOrigin:[1,1],opening:{kind:"critical-gate-pawn",from:[1,0],to:[1,1]},sequence:[move],cursor:0,limits:{maxNodes:8}};
  const node={board,identities,owners,queen:[1,1],history:[],continuation},signature=releaseTranspositionKey(node,board,policy);
  const swapped=new Map(identities);swapped.set("1,1","queensW@2,2");swapped.set("2,2","state-queen");
  assert.notEqual(releaseTranspositionKey({...node,identities:swapped},board,policy),signature,"same-kind replacements retain their original identities");
  assert.notEqual(releaseTranspositionKey({...node,owners:new Map([["4,4",{origin:[4,5],minY:2}]])},board,policy),signature,"pawn bottom-exit ownership is material");
  assert.notEqual(releaseTranspositionKey({...node,continuation:{...continuation,sequence:[{...move,to:[2,1]}]}},board,policy),signature,"different future White responses cannot share a certificate");
  assert.equal(releaseTranspositionKey({...node,continuation:{...continuation,sequence:[{...move,from:[9,9]},move],cursor:1}},board,policy),signature,"an irrelevant consumed script prefix is normalized away");
  assert.equal(releaseTranspositionKey({...node,continuation:{...continuation,status:"candidate-line",limits:{maxNodes:200},expandedNodes:99,
    scope:"Descriptive evidence",clearanceRestart:true,evasionDetour:true,confinementDetour:true,stateQueenCaptured:true}},board,policy),signature,
    "search provenance and presentation fields cannot prevent reuse of identical future policy state");
  const suspended={...continuation,pendingContinuation:true,resumeCandidate:continuation};
  assert.equal(releaseTranspositionKey({...node,continuation:{...suspended,resumeCandidate:{...continuation,sequence:[move,move],cursor:1,status:"inconclusive"}}},board,policy),
    releaseTranspositionKey({...node,continuation:suspended},board,policy),"a suspended bishop-detour plan also normalizes only its consumed prefix and annotations");
  assert.notEqual(releaseTranspositionKey({...node,continuation:{...continuation,futurePolicyFlag:true}},board,policy),signature,"unknown fields remain semantic until reviewed");
  assert.notEqual(releaseTranspositionKey({...node,continuation:{...continuation,bishopDetour:true}},board,policy),signature,
    "a shortened bishop detour can capture a pawn interposed before the next way point even without the original return cursor");
  const saved=JSON.parse(await readFile(new URL("../../fixtures/inc-middle-bishop-return.json",import.meta.url)));
  assert.notEqual(releaseTranspositionKey({...node,continuation:saved},board,policy),
    releaseTranspositionKey({...node,continuation:{...saved,bishopDetour:false}},board,policy),
    "the same remaining destinations can permit a shortcut only for an actual saved gate-bishop return");
});

test("release transpositions preserve spent pawn captures, played entrance wall moves, and the two JZ guard pushes",async()=>{
  const {releaseTranspositionKey}=await import("../../../src/analysis/search/white-queen-release-audit.js");
  const board=new Map(),policy={actors:[],kingOrigins:[]};
  const node={board,identities:new Map(),owners:new Map(),queen:null,continuation:null};
  const signature=(history,source)=>releaseTranspositionKey({...node,history},board,policy,{source});
  const pawn=(from,to,captured=null)=>({piece:"pawnsW",from,to,captured});
  const left=pawn([2,2],[3,3],"bishopsB"),right=pawn([4,2],[3,3]),vacate=pawn([3,3],[3,4]);
  assert.notEqual(signature([left,vacate,right]),signature([{...left,captured:null},vacate,{...right,captured:"bishopsB"}]),
    "the same captured blockade can be taken from different wall squares");
  const a=pawn([27,30],[27,31]),b=pawn([28,30],[28,31]);
  assert.notEqual(signature([a,b],"transitions/transition_entrance_l.txt"),signature([{...a,to:b.to},{...b,to:a.to}],"transitions/transition_entrance_l.txt"),
    "the entrance recovery checks which exact blocker moves have already been played");
  const push={piece:"pawnsB",from:[39,56],to:[39,55]};
  assert.notEqual(signature([push],"state_blocks/jz.txt"),signature([],"state_blocks/jz.txt"));
});

test("release transpositions preserve the opening pocket and historical clearance used after a state-queen capture",async()=>{
  const {releaseTranspositionKey}=await import("../../../src/analysis/search/white-queen-release-audit.js");
  const board=new Map([["1,1","queensW"],["4,1","bishopsW"]]),policy={actors:[],kingOrigins:[]};
  const node={board,identities:new Map([["1,1","state-queen"],["4,1","bishopsW@4,1"]]),owners:new Map(),queen:[1,1],history:[],
    continuation:{version:1,source:"Test",stateQueenOrigin:[1,1],opening:{kind:"critical-gate-pawn",from:[1,0],to:[1,1]},sequence:[],cursor:0}};
  const signature=releaseTranspositionKey(node,board,policy);
  assert.notEqual(releaseTranspositionKey({...node,continuation:{...node.continuation,opening:{...node.continuation.opening,to:[20,20]}}},board,policy),signature,
    "the same planned suffix can require a different rescue search around a different opening");
  const history=[{from:[4,1],to:[5,2],piece:"bishopsW",captured:null},{from:[5,2],to:[4,1],piece:"bishopsW",captured:null}];
  assert.notEqual(releaseTranspositionKey({...node,history},board,policy),signature,
    "equal occupancy and actor identities do not erase the prior clearance squares consumed by the rescue planner");
  assert.notEqual(releaseTranspositionKey({...node,continuation:null,history},board,policy),releaseTranspositionKey({...node,continuation:null},board,policy),
    "remote guardian vacancies remain policy evidence before any scripted release prefix exists");
  const captures=[{from:[1,0],to:[1,1],piece:"queensW",captured:"pawnsB"}];
  assert.notEqual(releaseTranspositionKey({...node,history:captures},board,policy),signature,
    "a queen-captured Black blockade remains a known clearance hole even without any non-queen White movement");
});

test("phase-local keys omit repeated policy and owner baselines without merging changed actor ownership",async()=>{
  const {releaseTranspositionKey}=await import("../../../src/analysis/search/white-queen-release-audit.js");
  const board=new Map([["1,1","queensW"],["4,4","pawnsB"]]),owner={origin:[4,4],minY:0};
  const owners=new Map([["4,4",owner]]),identities=new Map([["1,1","state-queen"],["4,4","pawnsB@4,4"]]);
  const policy={actors:Array.from({length:1000},(_,i)=>({origin:[i,20],piece:"pawnsW",enabled:true})),kingOrigins:[]};
  const node={board,identities,owners,queen:[1,1],history:[],continuation:null},options={phasePolicy:true,initialOwners:owners};
  const full=releaseTranspositionKey(node,board,policy),compact=releaseTranspositionKey(node,board,policy,options);
  assert.ok(compact.length*100<full.length,"thousands of immutable guardians must not be repeated for each searched position");
  assert.notEqual(releaseTranspositionKey({...node,owners:new Map([["4,4",{origin:[4,5],minY:1}]])},board,policy,options),compact);
  assert.notEqual(releaseTranspositionKey(node,board,{...policy,kingOrigins:[[0,0]]}),full,"public cross-policy keys still retain policy semantics");
});

test("history-indexed internal keys are exactly equal to full-board keys after captures and returns",async()=>{
  const {releaseTranspositionKey}=await import("../../../src/analysis/search/white-queen-release-audit.js");
  const initialBoard=new Map([["1,1","queensW"],["2,2","pawnsB"],["3,3","bishopsB"],["4,4","bishopsW"],["5,3","pawnsW"]]);
  const initialOwners=new Map([["2,2",{origin:[2,2]}],["3,3",{origin:[3,3]}]]),policy={actors:[],kingOrigins:[]};
  const node={board:new Map(initialBoard),owners:new Map(initialOwners),identities:new Map([...initialBoard].map(([at,piece])=>[at,at==="1,1"?"state-queen":`${piece}@${at}`])),
    queen:[1,1],history:[],continuation:null};
  const options={phasePolicy:true,initialOwners},fast={...options,stateQueenOrigin:[1,1]};
  const moves=[{piece:"queensW",from:[1,1],to:[2,2],captured:"pawnsB"},{piece:"bishopsB",from:[3,3],to:[2,2],captured:"queensW"},
    {piece:"bishopsW",from:[4,4],to:[3,3],captured:null},{piece:"bishopsB",from:[2,2],to:[3,3],captured:"bishopsW"},
    {piece:"pawnsW",from:[5,3],to:[5,4],captured:null}];
  for(const move of [null,...moves]){
    if(move){const from=move.from.join(","),to=move.to.join(",");
      node.board.delete(from);node.board.set(to,move.piece);node.identities.set(to,node.identities.get(from));node.identities.delete(from);
      if(move.piece.endsWith("B")){node.owners.set(to,node.owners.get(from));node.owners.delete(from);}
      node.history.push({...move,side:move.piece.at(-1)});
      if(node.queen?.join(",")===from)node.queen=move.to;else if(node.queen?.join(",")===to)node.queen=null;
    }
    assert.equal(releaseTranspositionKey(node,initialBoard,policy,fast),releaseTranspositionKey(node,initialBoard,policy,options));
  }
});

test("an exit phase exhausts its graph under actual-arrival criteria while retaining external-turn context",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="transitions/transition_exit_l.txt"),arrangements=whiteQueenReleaseArrangements(templates).get(template.source);
  const report=auditWhiteQueenRelease(template,[arrangements[0]],{maxNodes:1024,maxEdges:1024,maxPlies:48},
    {regions:deviationRegions(template,arrangements.map(a=>a.stateQueenOrigin)),verifyKeys:true});
  const phase=report.coverage.arrangementCoverage[0];
  assert.equal(phase.pendingPositions,0);assert.deepEqual(phase.truncations,[]);assert.ok(phase.blackMoves<1024);
  assert.equal(phase.failures,0);assert.equal(phase.inconclusive,0);
  assert.ok(phase.endpoints>0);assert.equal(phase.rootRepliesTested,phase.rootRepliesTotal);
  const liberated=phase.outcomesByKind["non-state-queen-liberated"],played=phase.outcomesByKind["first-non-state-queen-move"];
  assert.ok(liberated>0&&played>0);
  assert.equal(liberated+played,phase.endpoints);assert.ok(phase.tailCacheClosures>0);
  const queenRecapture=report.cases.find(c=>c.kind==="first-non-state-queen-move"&&c.witness.at(-1)?.captured==="bishopsB");
  assert.ok(queenRecapture);
  assert.equal(queenRecapture.witness.at(-2).captured,"pawnsW");
  assert.deepEqual(queenRecapture.witness.at(-1).to,queenRecapture.witness.at(-2).to);
  assert.deepEqual(Object.keys(phase.unresolvedByKind),["external-black-turn-required"]);
  assert.equal(report.status,"context-required","Closing the frontier does not invent a Black waiting move elsewhere");
  const external=report.cases.find(item=>item.kind==="external-black-turn-required");assert.ok(external);
  assert.equal(external.analysis.stage,"assembly-context");assert.equal(external.witness.at(-1).side,"W");
  assert.ok(external.witness.some(move=>move.side==="W"&&move.captured==="bishopsB"),"The actual guardian recapture remains playable before any edge arrival");
  const {board}=deviationReplay({template:report,item:external},external.witness.length);
  assert.equal(finiteBlackReplies(board,external.bounds).length,0,"An external tempo is a context obligation, not an invented local pass");
  for(const item of report.cases)deviationReplay({template:report,item},item.witness.length);
});

test("staged edge budgets continue the same live phase and stop extending after its frontier closes",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="transitions/transition_exit_l.txt"),arrangements=whiteQueenReleaseArrangements(templates).get(template.source),extensions=[];
  const report=auditWhiteQueenRelease(template,[arrangements[0]],{maxNodes:64,maxEdges:128,maxPlies:48,edgeSchedule:[128,512,8192]},
    {regions:deviationRegions(template,arrangements.map(a=>a.stateQueenOrigin)),onBudgetExtension:step=>extensions.push(step)});
  const phase=report.coverage.arrangementCoverage[0];
  assert.equal(phase.pendingPositions,0);assert.equal(extensions.length,1);assert.equal(extensions[0].afterBlackMoves,128);
  assert.equal(extensions[0].maxEdges,512);assert.equal(phase.effectiveOptions.maxEdges,512);assert.equal(phase.effectiveOptions.maxNodes,8192);
  assert.ok(phase.blackMoves>128&&phase.blackMoves<512);assert.equal(phase.depthCoverage.reduce((n,d)=>n+d.testedReplies,0),phase.blackMoves);
  assert.equal(report.cases.filter(c=>c.status==="endpoint").reduce((n,c)=>n+c.occurrences,0),phase.endpoints);
  assert.throws(()=>auditWhiteQueenRelease(template,[arrangements[0]],{edgeSchedule:[1024,512]}),/edgeSchedule/);
});

test("completed phase checkpoints are reused without repeating White decisions or changing evidence",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url))),template=templates.find(t=>t.source==="transitions/transition_exit_l.txt");
  const options={maxNodes:4,maxEdges:8,maxPlies:12,sourceFilter:template.source},cache=new Map();let saves=0,reuses=0;
  const hooks={loadPhase:({arrangement})=>cache.get(arrangement.id),savePhase:({arrangement},row)=>{saves++;cache.set(arrangement.id,row);}};
  const first=compileWhiteQueenReleaseAudit(templates,options,()=>{},hooks);
  assert.ok(saves>1);assert.equal(saves,first.summary.arrangements);
  const second=compileWhiteQueenReleaseAudit(templates,options,()=>{},{...hooks,onPhaseReused:()=>reuses++,chooseResponse:()=>{throw new Error("A completed phase must not run again.");}});
  assert.equal(reuses,saves);assert.deepEqual(second,first);
});

test("the BLACK exterior critical pawn entering its finite threshold is recaptured instead of escaping",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url))),template=templates.find(t=>t.source==="state_blocks/black_input_gate.txt");
  const arrangement={...initial,stateQueenOrigin:[23,105],setup:[["23,105","queensW"]]};
  const board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));board.set("23,105","queensW");
  const policy=compileAuditWhitePolicy(template,board,null,arrangement);
  const history=[{side:"W",piece:"queensW",from:[23,105],to:[20,102],captured:"pawnsB"},
    {side:"B",piece:"pawnsB",from:[35,80],to:[35,79],captured:null}];
  for(const move of history){board.delete(move.from.join(","));board.set(move.to.join(","),move.piece);}
  const reply=chooseWhiteCapture(board,history.at(-1),policy,{history});assert.equal(reply.ok,true);assert.equal(reply.piece,"pawnsW");assert.deepEqual(reply.to,[35,79]);
  const witness=[...history,{...reply,side:"W"}],entry={template,item:{setup:arrangement.setup,witness}};
  assert.equal(deviationReplay(entry,witness.length).board.get("35,79"),"pawnsW");
});

test("merged response branches distinguish a DAG from a reachable cycle",()=>{
  const dag=new Map([["root",new Set(["A","B"])],["A",new Set(["C"])],["B",new Set(["C"])],["C",new Set()]]);
  assert.equal(releaseGraphHasCycle(dag),false);
  const cycle=new Map([["root",new Set(["A","B"])],["A",new Set(["B"])],["B",new Set(["A"])]]);
  assert.equal(releaseGraphHasCycle(cycle),true);
});

test("the whole finite interior inventory is attack-checked without labelling its continuations passed",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url))),inventory=localAuditArrangements(templates);
  let total=0,attacked=0,guards=0;
  for(const template of templates.filter(t=>!t.source.startsWith("single_pieces/"))){
    const row=inventoryWhiteQueenInteriorSetups(template,inventory.arrangements.get(template.source));
    assert.equal(row.safeInitialSquares+row.attackedInitialSquares,row.configurations,template.source);
    assert.equal(row.invariantValidInitialSetups+row.invariantInvalidInitialSetups,row.configurations,template.source);
    assert.equal(row.unexpandedContinuations,row.configurations);assert.equal(row.continuationsComplete,false);assert.equal(row.inventoryComplete,true);
    total+=row.configurations;attacked+=row.attackedInitialSquares;guards+=row.priorGuardPushConfigurations;
  }
  assert.ok(total>80000);assert.ok(attacked>0);assert.ok(guards>0);
});
