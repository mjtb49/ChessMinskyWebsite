import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {whiteQueenReleaseArrangements,whiteQueenInteriorConfigurations,inventoryWhiteQueenInteriorSetups,auditWhiteQueenRelease,releaseSafetyViolation,releaseGraphHasCycle,packWhiteQueenReleaseAudit,replaceWhiteQueenReleasePhase,summarizeWhiteQueenReleaseAudit} from "../dist/white-queen-release-audit.js";
import {deviationReplay} from "../dist/black-deviation-review.js";
import {finiteMoves,finiteBlackReplies} from "../dist/finite-review-board.js";
import {localAuditArrangements,compileAuditWhitePolicy,deviationRegions} from "../dist/black-deviation-audit.js";
import {chooseWhiteCapture} from "../dist/white-strategy.js";

const fixture=pieces=>({id:"test",source:"transitions/synthetic_release.txt",width:6,height:6,pieces});
const initial={id:"start",label:"State queen in chamber",stateQueenOrigin:[1,1],setup:[]};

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

test("release audit enumerates every present Black actor reply before reporting unsupported continuations",()=>{
  const template=fixture([[1,1,"queensW"],[4,4,"bishopsB"],[5,4,"pawnsB"]]);
  const report=auditWhiteQueenRelease(template,[initial],{maxNodes:1,maxEdges:100,maxPlies:8}, {chooseResponse:(board,{history})=>history.length
    ?{ok:false,reason:"No authored continuation in synthetic fixture."}
    :{ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null,role:"state-queen-release"}});
  const board=new Map([["1,2","queensW"],["4,4","bishopsB"],["5,4","pawnsB"]]),bounds={minX:0,minY:0,maxX:5,maxY:5};
  const expected=finiteMoves([4,4],"bishopsB",board,bounds,true).size+finiteMoves([5,4],"pawnsB",board,bounds,true).size;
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
});

test("missing adjoining geometry and exhausted White planning have different actionable outcomes",()=>{
  const template=fixture([[1,1,"queensW"]]);
  for(const [status,kind,stage]of [["context-required","component-context-required","assembly-context"],["inconclusive","release-planning-limit","release-planning"]]){
    const report=auditWhiteQueenRelease(template,[initial],{}, {chooseResponse:()=>({ok:false,status,reason:"Specific diagnostic",context:{kind:"adjoining-component-required"},limits:{maxNodes:64}})});
    const item=report.cases[0];assert.equal(item.kind,kind);assert.equal(item.analysis.stage,stage);assert.equal(item.occurrences,1);
    assert.equal(report.coverage.unresolvedByKind[kind],1);assert.equal(report.coverage.unresolvedByReason["Specific diagnostic"],1);
  }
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
});

test("release audit catches illegal programmed White responses as failures",()=>{
  const template=fixture([[1,1,"queensW"],[1,2,"pawnsW"]]);
  const report=auditWhiteQueenRelease(template,[initial],{}, {chooseResponse:()=>({ok:true,from:[1,1],to:[1,3],piece:"queensW",captured:null})});
  assert.equal(report.status,"failure");assert.equal(report.cases[0].kind,"illegal-white-response");
});

test("a captured state queen can release a guardian queen and is not automatically a failure",()=>{
  const template=fixture([[1,1,"queensW"],[3,1,"queensW"],[2,4,"rooksB"]]);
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
    assert.equal(row.unexpandedContinuations,row.configurations);assert.equal(row.continuationsComplete,false);assert.equal(row.inventoryComplete,true);
    total+=row.configurations;attacked+=row.attackedInitialSquares;guards+=row.priorGuardPushConfigurations;
  }
  assert.ok(total>80000);assert.ok(attacked>0);assert.ok(guards>0);
});
