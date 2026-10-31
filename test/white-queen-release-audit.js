import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {whiteQueenReleaseArrangements,whiteQueenInteriorConfigurations,inventoryWhiteQueenInteriorSetups,auditWhiteQueenRelease,releaseSafetyViolation,releaseGraphHasCycle,packWhiteQueenReleaseAudit,replaceWhiteQueenReleasePhase,summarizeWhiteQueenReleaseAudit,combineWhiteQueenReleasePhases,compileWhiteQueenReleaseAudit} from "../dist/white-queen-release-audit.js";
import {deviationReplay} from "../dist/black-deviation-review.js";
import {finiteMoves,finiteBlackReplies} from "../dist/finite-review-board.js";
import {localAuditArrangements,compileAuditWhitePolicy,deviationRegions} from "../dist/black-deviation-audit.js";
import {chooseWhiteCapture} from "../dist/white-strategy.js";

const fixture=pieces=>({id:"test",source:"transitions/synthetic_release.txt",width:6,height:6,pieces});
const initial={id:"start",label:"State queen in chamber",stateQueenOrigin:[1,1],setup:[]};

test("audit rejects invalid setup and first Black or White ply which frees an originally immobile actor",()=>{
  const pieces=[[6,6,"queensW"],[7,7,"queensW"],[2,2,"rooksB"],[1,2,"pawnsB"],[3,2,"pawnsB"],[2,1,"pawnsB"],[2,3,"pawnsB"],[5,2,"queensW"]];
  const template={...fixture(pieces),width:9,height:9},arrangement={...initial,stateQueenOrigin:[6,6]},regions={bounds:{minX:0,minY:0,maxX:8,maxY:8},corridors:new Set(),entryRays:[]};
  const first=()=>({ok:true,from:[6,6],to:[6,5],piece:"queensW",captured:null});
  const setup=auditWhiteQueenRelease(template,[{...arrangement,setup:[["3,2",null]]}],{}, {regions,chooseResponse:first});
  assert.equal(setup.coverage.blackMoves,0);assert.equal(setup.coverage.whiteMoves,0);assert.equal(setup.cases[0].analysis.stage,"setup-invariants");
  const black=auditWhiteQueenRelease(template,[arrangement],{maxNodes:8,maxEdges:32}, {regions,chooseResponse:(board,{history})=>history.length?{ok:false,reason:"Synthetic later continuation"}:first()});
  const released=black.cases.find(c=>c.analysis?.stage==="black-response-invariants");assert.ok(released);assert.equal(released.kind,"initially-immobile-black-piece-mobile");assert.equal(released.witness.length,2);assert.equal(released.witness.at(-1).side,"B");
  const white=auditWhiteQueenRelease(template,[arrangement],{}, {regions,chooseResponse:()=>({ok:true,from:[5,2],to:[3,2],piece:"queensW",captured:"pawnsB"})});
  assert.equal(white.cases[0].analysis.stage,"white-response-invariants");assert.equal(white.coverage.endpoints,0);assert.equal(white.coverage.whiteMoves,1);
});

test("audit refuses a defended gate bishop capture before recording a White endpoint",()=>{
  const template={...fixture([[6,6,"queensW"],[3,1,"queensW"],[2,2,"bishopsB"],[4,2,"rooksB"]]),width:9,height:9,gateBishopGroups:[[[2,2],[1,3]]]},arrangement={...initial,stateQueenOrigin:[6,6]};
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

test("refreshing one phase matches a complete fresh small audit while preserving the other phases exactly",()=>{
  const template=fixture([[1,1,"queensW"],[4,4,"queensW"]]),options={maxNodes:2,maxEdges:4,maxPlies:6};
  const arrangements=[{...initial,id:"one"},{...initial,id:"two"},{...initial,id:"changed",stateQueenOrigin:[2,1],setup:[["1,1",null],["2,1","queensW"]]}];
  const regions=deviationRegions(template,arrangements.map(a=>a.stateQueenOrigin));
  const endpoint=()=>({ok:true,from:[4,4],to:[4,3],piece:"queensW",captured:null});
  const changed=(board,{stateQueen})=>stateQueen[0]===2?{ok:false,reason:"A specific updated policy stop."}:endpoint();
  const base=auditWhiteQueenRelease(template,arrangements,options,{regions,chooseResponse:endpoint});
  const split=arrangements.map(a=>auditWhiteQueenRelease(template,[a],options,{regions,chooseResponse:endpoint}));
  assert.deepEqual(combineWhiteQueenReleasePhases(split),base,"checkpointed phases reproduce the complete component search exactly");
  assert.throws(()=>combineWhiteQueenReleasePhases([split[0],split[0]]),/Duplicate/);
  const replacement=auditWhiteQueenRelease(template,[arrangements[2]],options,{regions,chooseResponse:changed});
  const merged=replaceWhiteQueenReleasePhase(base,replacement),fresh=auditWhiteQueenRelease(template,arrangements,options,{regions,chooseResponse:changed});
  const packed=row=>packWhiteQueenReleaseAudit({scope:{},templates:[row]}).templates[0];
  assert.deepEqual(packed(merged),packed(fresh));
  assert.deepEqual(merged.coverage.arrangementCoverage.slice(0,2),base.coverage.arrangementCoverage.slice(0,2));
  assert.deepEqual(merged.cases.filter(c=>c.arrangementId!=="changed"),base.cases.filter(c=>c.arrangementId!=="changed"));
  const inventory={configurations:0,safeInitialSquares:0,attackedInitialSquares:0,unexpandedContinuations:0};
  for(const row of [merged,fresh])row.coverage.setupInventory=inventory;
  assert.deepEqual(summarizeWhiteQueenReleaseAudit([merged]),summarizeWhiteQueenReleaseAudit([fresh]));
  assert.throws(()=>replaceWhiteQueenReleasePhase(base,{...replacement,pieces:[]}),/component pieces/);
  assert.throws(()=>replaceWhiteQueenReleasePhase(base,{...replacement,regions:{}}),/component regions/);
});

test("release audit stops on the actual first non-state queen move and retains legal evidence",()=>{
  const template=fixture([[1,1,"queensW"],[4,4,"queensW"],[5,5,"pawnsB"]]);
  const report=auditWhiteQueenRelease(template,[initial],{}, {chooseResponse:()=>({ok:true,from:[4,4],to:[4,3],piece:"queensW",captured:null,role:"release-endpoint"})});
  assert.equal(report.coverage.endpoints,1);assert.equal(report.coverage.blackMoves,0);
  const entry=report.cases.find(c=>c.status==="endpoint");assert.equal(entry.witness.length,1);
  assert.equal(deviationReplay({template:report,item:entry},1).board.get("4,3"),"queensW");
});

test("every actual White endpoint is checked for Black entrance access before it is counted",()=>{
  const template=fixture([[1,1,"queensW"],[3,2,"queensW"],[0,2,"rooksB"]]);
  const response=()=>({ok:true,from:[3,2],to:[3,3],piece:"queensW",captured:null});
  const bounds={minX:0,minY:0,maxX:5,maxY:5};
  const failed=auditWhiteQueenRelease(template,[initial],{}, {chooseResponse:response,regions:{bounds,corridors:new Set(["4,2"]),entryRays:[]}});
  assert.equal(failed.coverage.endpoints,0);assert.equal(failed.coverage.failures,1);
  const item=failed.cases[0];assert.equal(item.kind,"black-piece-can-reach-entrance");assert.equal(item.witness.length,1);
  assert.equal(item.threatenedMovePlayed,false);const threat=item.analysis.threatenedBlackMove;
  const {board}=deviationReplay({template:failed,item},1);assert.ok(finiteMoves(threat.from,threat.piece,board,bounds,true).has(threat.to.join(",")));
  const missing=auditWhiteQueenRelease(template,[initial],{}, {chooseResponse:response,regions:{bounds,corridors:new Set(),entryRays:[]}});
  assert.equal(missing.coverage.failures,0);assert.equal(missing.coverage.endpoints,0);assert.equal(missing.cases[0].kind,"adjoining-context-required");
  const attacked=fixture([[1,1,"queensW"],[4,4,"queensW"],[2,2,"pawnsB"]]);
  const reached=auditWhiteQueenRelease(attacked,[initial],{}, {chooseResponse:()=>({ok:true,from:[4,4],to:[4,3],piece:"queensW",captured:null}),regions:{bounds}});
  assert.equal(reached.coverage.endpoints,1,"state-queen attack alone is deferred once the actual non-state queen has moved");
});

test("release audit enumerates every present Black actor reply before reporting unsupported continuations",()=>{
  const template=fixture([[1,1,"queensW"],[4,4,"pawnsB"],[5,4,"pawnsB"]]);
  const report=auditWhiteQueenRelease(template,[initial],{maxNodes:1,maxEdges:100,maxPlies:8}, {chooseResponse:(board,{history})=>history.length
    ?{ok:false,reason:"No authored continuation in synthetic fixture."}
    :{ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null,role:"state-queen-release"}});
  const board=new Map([["1,2","queensW"],["4,4","pawnsB"],["5,4","pawnsB"]]),bounds={minX:0,minY:0,maxX:5,maxY:5};
  const expected=finiteMoves([4,4],"pawnsB",board,bounds,true).size+finiteMoves([5,4],"pawnsB",board,bounds,true).size;
  assert.equal(report.coverage.blackMoves,expected);assert.equal(report.status,"inconclusive");
  assert.ok(report.cases.some(c=>c.kind==="unsupported-white-continuation"));
  assert.equal(Object.values(report.coverage.unresolvedByKind).reduce((a,b)=>a+b,0),report.coverage.inconclusive);
  assert.equal(Object.values(report.coverage.unresolvedByReason).reduce((a,b)=>a+b,0),report.coverage.inconclusive);
  assert.equal(report.cases.filter(c=>c.status==="inconclusive").reduce((n,c)=>n+c.occurrences,0),report.coverage.inconclusive);
  assert.ok(report.cases.filter(c=>c.status==="inconclusive").length<report.coverage.inconclusive,"the interface uses representatives while counting all internal branch stops");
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
    assert.equal(report.coverage.unresolvedByKind[kind],1);assert.equal(report.coverage.unresolvedByReason["Specific diagnostic"],1);
  }
  const choices=[{from:[1,1],to:[1,2],piece:"queensW",captured:null,branch:"continue"},{from:[1,1],to:[2,1],piece:"queensW",captured:null,branch:"repeat"}];
  const report=auditWhiteQueenRelease(template,[initial],{}, {chooseResponse:()=>({ok:false,status:"authored-choice-required",reason:"Choose the authored input.",choices})});
  assert.equal(report.cases[0].kind,"authored-white-choice-required");assert.equal(report.cases[0].contextExpected,true);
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
  assert.equal(report.status,"inconclusive");assert.ok(report.cases.some(c=>c.kind==="external-black-turn-required"));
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
  assert.equal(unsupported.status,"inconclusive");assert.equal(unsupported.coverage.tailClosed,1);
  assert.equal(unsupported.coverage.unresolvedByKind["unsupported-white-continuation"],1);
  assert.equal(unsupported.coverage.endpoints,3,"a failed finishing branch cannot be counted as a queen endpoint");
});

test("an active release delegates nonqueen guardian captures so a safe queen endpoint can take priority",()=>{
  const template=fixture([[1,1,"queensW"],[4,4,"queensW"],[2,0,"pawnsW"],[3,2,"pawnsB"]]);let delegated=0;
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

test("release audit catches illegal programmed White responses as failures",()=>{
  const template=fixture([[1,1,"queensW"],[1,2,"pawnsW"]]);
  const report=auditWhiteQueenRelease(template,[initial],{}, {chooseResponse:()=>({ok:true,from:[1,1],to:[1,3],piece:"queensW",captured:null})});
  assert.equal(report.status,"failure");assert.equal(report.cases[0].kind,"illegal-white-response");
});

test("a captured state queen can release a guardian queen and is not automatically a failure",()=>{
  const template=fixture([[1,1,"queensW"],[3,1,"queensW"],[2,4,"rooksB"],[1,4,"pawnsW"],[3,4,"pawnsW"],[2,5,"pawnsW"],[0,3,"pawnsW"],[4,3,"pawnsW"]]);
  const report=auditWhiteQueenRelease(template,[initial],{maxNodes:1,maxEdges:100,maxPlies:8},{chooseResponse:(board,{history})=>history.length
    ?{ok:false,reason:"No synthetic continuation"}:{ok:true,from:[1,1],to:[2,2],piece:"queensW",captured:null}});
  assert.equal(report.coverage.failures,0);
  assert.ok(report.coverage.endpoints>0);
  const endpoint=report.cases.find(c=>c.status==="endpoint");assert.ok(endpoint);
  for(const item of report.cases)deviationReplay({template:report,item},item.witness.length);
});

test("gate bishops on entrance rays fail even before they can be recaptured",()=>{
  const regions={entryRays:[{x:3,y:5,direction:1}],specialEntrances:[[2,2]]},bounds={minX:0,minY:0,maxX:8,maxY:8};
  assert.equal(releaseSafetyViolation({piece:"bishopsB",from:[1,3],to:[3,5]},regions,bounds).kind,"black-piece-on-entrance-ray");
  assert.equal(releaseSafetyViolation({piece:"bishopsB",from:[1,1],to:[2,2]},regions,bounds).kind,"black-piece-on-entrance-ray");
  assert.equal(releaseSafetyViolation({piece:"queensB",from:[1,3],to:[3,5]},regions,bounds),null);
  assert.equal(releaseSafetyViolation({piece:"bishopsB",from:[1,1],to:[9,9]},regions,bounds),null,"A fixture-edge crossing alone needs context, not a false escape claim");
});

test("release inventory retains actual state queens and bishop phases in both component and instruction graphs",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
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

test("all-interior setup pages are deterministic, include earlier guard pushes, and never overwrite occupants",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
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

test("release transpositions retain actor identity, Black ownership and the unplayed strategy suffix",async()=>{
  const {releaseTranspositionKey}=await import("../dist/white-queen-release-audit.js");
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
    scope:"Descriptive evidence",bishopDetour:true,clearanceRestart:true,evasionDetour:true,confinementDetour:true,stateQueenCaptured:true}},board,policy),signature,
    "search provenance and presentation fields cannot prevent reuse of identical future policy state");
  const suspended={...continuation,pendingContinuation:true,resumeCandidate:continuation};
  assert.equal(releaseTranspositionKey({...node,continuation:{...suspended,resumeCandidate:{...continuation,sequence:[move,move],cursor:1,status:"inconclusive"}}},board,policy),
    releaseTranspositionKey({...node,continuation:suspended},board,policy),"a suspended bishop-detour plan also normalizes only its consumed prefix and annotations");
  assert.notEqual(releaseTranspositionKey({...node,continuation:{...continuation,futurePolicyFlag:true}},board,policy),signature,"unknown fields remain semantic until reviewed");
});

test("release transpositions preserve the opening pocket and historical clearance used after a state-queen capture",async()=>{
  const {releaseTranspositionKey}=await import("../dist/white-queen-release-audit.js");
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
  const {releaseTranspositionKey}=await import("../dist/white-queen-release-audit.js");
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
  const {releaseTranspositionKey}=await import("../dist/white-queen-release-audit.js");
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

test("an exit phase exhausts its finite continuation graph while honestly retaining external-turn context",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="transitions/transition_exit_l.txt"),arrangements=whiteQueenReleaseArrangements(templates).get(template.source);
  const report=auditWhiteQueenRelease(template,[arrangements[0]],{maxNodes:1024,maxEdges:1024,maxPlies:48},
    {regions:deviationRegions(template,arrangements.map(a=>a.stateQueenOrigin)),verifyKeys:true});
  const phase=report.coverage.arrangementCoverage[0];
  assert.equal(phase.pendingPositions,0);assert.deepEqual(phase.truncations,[]);assert.ok(phase.blackMoves<1024);
  assert.equal(phase.failures,0);assert.ok(phase.endpoints>0);assert.equal(phase.rootRepliesTested,phase.rootRepliesTotal);
  assert.ok(phase.tailClosed>0);assert.ok(phase.tailCacheClosures>0);
  assert.deepEqual(Object.keys(phase.unresolvedByKind),["external-black-turn-required"]);
  assert.equal(report.status,"inconclusive","a closed finite local frontier does not invent a Black waiting move elsewhere");
  for(const item of report.cases)deviationReplay({template:report,item},item.witness.length);
});

test("staged edge budgets continue the same live phase and stop extending after its frontier closes",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="transitions/transition_exit_l.txt"),arrangements=whiteQueenReleaseArrangements(templates).get(template.source),extensions=[];
  const report=auditWhiteQueenRelease(template,[arrangements[0]],{maxNodes:64,maxEdges:512,maxPlies:48,edgeSchedule:[512,2048,8192]},
    {regions:deviationRegions(template,arrangements.map(a=>a.stateQueenOrigin)),onBudgetExtension:step=>extensions.push(step)});
  const phase=report.coverage.arrangementCoverage[0];
  assert.equal(phase.pendingPositions,0);assert.equal(extensions.length,1);assert.equal(extensions[0].afterBlackMoves,512);
  assert.equal(extensions[0].maxEdges,2048);assert.equal(phase.effectiveOptions.maxEdges,2048);assert.equal(phase.effectiveOptions.maxNodes,8192);
  assert.ok(phase.blackMoves>512&&phase.blackMoves<2048);assert.equal(phase.depthCoverage.reduce((n,d)=>n+d.testedReplies,0),phase.blackMoves);
  assert.equal(report.cases.filter(c=>c.status==="endpoint").reduce((n,c)=>n+c.occurrences,0),phase.endpoints);
  assert.throws(()=>auditWhiteQueenRelease(template,[arrangements[0]],{edgeSchedule:[1024,512]}),/edgeSchedule/);
});

test("completed phase checkpoints are reused without repeating White decisions or changing evidence",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url))),template=templates.find(t=>t.source==="transitions/transition_exit_l.txt");
  const options={maxNodes:4,maxEdges:8,maxPlies:12,sourceFilter:template.source},cache=new Map();let saves=0,reuses=0;
  const hooks={loadPhase:({arrangement})=>cache.get(arrangement.id),savePhase:({arrangement},row)=>{saves++;cache.set(arrangement.id,row);}};
  const first=compileWhiteQueenReleaseAudit(templates,options,()=>{},hooks);
  assert.ok(saves>1);assert.equal(saves,first.summary.arrangements);
  const second=compileWhiteQueenReleaseAudit(templates,options,()=>{},{...hooks,onPhaseReused:()=>reuses++,chooseResponse:()=>{throw new Error("A completed phase must not run again.");}});
  assert.equal(reuses,saves);assert.deepEqual(second,first);
});

test("the BLACK exterior critical pawn entering its finite threshold is recaptured instead of escaping",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url))),template=templates.find(t=>t.source==="state_blocks/black_input_gate.txt");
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
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url))),inventory=localAuditArrangements(templates);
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
