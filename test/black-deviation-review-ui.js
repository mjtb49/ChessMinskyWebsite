import {WHITE_CAPTURE_POLICY_VERSION} from "../dist/white-strategy.js";
import {currentBlackComponentCriteriaMetadata,hasCurrentBlackComponentCriteria,LOCAL_AUDIT_ATTACKER_MODEL} from "../dist/black-component-criteria.js";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {releaseSafetyObstacle} from "../dist/deviation-diagnostics.js";
import {COMPACT_AUDIT_FORMAT,decodeAuditReport} from "../dist/audit-report-view.js";
import {REGISTER_QUEEN_AUDIT_FORMAT} from "../dist/register-queen-audit-view.js";
import {DEVIATION_AUDIT_FORMAT,deviationEntries,filterDeviationEntries,deviationReplay,deviationMoveText,
  deviationStatusLabel,deviationRegionLayers,setupBlackDeviationReview,releasePhaseExplanation,deviationPendingReplies,
  deviationFilterOptions,deviationOutcomeCount} from "../dist/black-deviation-review.js";

function reportFixture() {
  return {format:DEVIATION_AUDIT_FORMAT,attackerModel:{...LOCAL_AUDIT_ATTACKER_MODEL},options:{maxQueens:0,maxBlackMoves:4,maxNodes:100},
    scope:{meaning:"A bounded local search, not a global proof."},templates:[
      {source:"transitions/test_gate.txt",bounds:{minX:0,minY:0,maxX:5,maxY:5},status:"failure",
        context:{kind:"isolated",required:false,notes:["Exterior access is supplied."]},
        regions:{method:"test-envelope",caveat:"This boundary requires human interpretation.",
          interior:[[1,1]],entranceCorridors:[[2,2]],allowedTransit:[[3,3]]},
        pieces:[[0,0,"queensW"],[1,0,"pawnsW"]],coverage:{states:7,truncations:[]},cases:[
          {id:"capture",arrangementId:"open",status:"failure",kind:"survivor",reason:"A retained exploratory witness.",
            setup:[["1,0",null]],attackers:[[2,2,"queensB"]],survivor:[3,0],assumptions:["The exterior is unobstructed."],witness:[
              {side:"B",piece:"queensB",from:[2,2],to:[1,1],captured:null},
              {side:"W",piece:"queensW",from:[0,0],to:[1,1],captured:"queensB",role:"fixed-guardian"},
              {side:"B",piece:"queensB",from:[4,0],to:[3,0],captured:null,deploy:true},
              {side:"W",kind:"wait",reason:"No prescribed local capture."},
            ]},
          {id:"limit",arrangementId:"closed",status:"inconclusive",kind:"search-limit",reason:"Node budget reached.",witness:[]},
        ]},
      {source:"misc/test_pipe.txt",bounds:{minX:0,minY:0,maxX:3,maxY:3},status:"context-required",
        context:{kind:"adjoining-pipe",required:true,notes:"The adjacent wall is outside this fixture."},
        pieces:[[0,0,"pawnsW"]],coverage:{states:1,truncations:["External route"]},cases:[
          {id:"context",status:"context-required",kind:"external-route",reason:"Requires adjoining pipe geometry.",witness:[]},
          {id:"bounded",status:"bounded-no-counterexample",kind:"bounded-search",reason:"No counterexample in this bounded case.",witness:[]},
        ]},
    ]};
}

function registerReportFixture(){
  const admission={side:"B",piece:"queensB",from:[-1,2],to:[0,2],captured:null,deploy:true,reserveAdmission:true},
    pause={side:"W",kind:"pass",pass:true,role:"abstract-white-pass"},pawn={side:"B",piece:"pawnsB",from:[3,4],to:[3,3],captured:null};
  const row={source:"misc/register_test.txt",analysisMethod:"component-contact-horizon-search",width:8,height:8,bounds:{minX:-2,maxX:9,minY:-2,maxY:9},status:"failure",overallStatus:"failure",
    pieces:[[1,1,"pawnsW"],[4,5,"bishopsB"],[3,4,"pawnsB"],[5,4,"pawnsB"],[3,6,"pawnsB"],[5,6,"pawnsB"]],
    regions:{bounds:{minX:0,maxX:7,minY:0,maxY:7},runs:{interior:[[2,2,2]],corridors:[],transit:[]}},
    options:{maxQueens:3,maxNodes:64,maxPlies:26,halo:2},coverage:{testedBlackTurns:1000,failures:2,testedQueenMoves:900,testedActivatedPawnMoves:100,pendingPositions:3},cases:[
      {id:"actual-queen-entry",arrangementId:"original-root",status:"failure",kind:"register-queen-entered-interior",setup:[],
        witness:[{...admission,to:[2,2]}],analysis:{violations:[{kind:"register-queen-entered-interior",piece:"queensB",from:[-1,2],to:[2,2],areaId:"interior-1"}]}},
      {id:"available-bishop-move",arrangementId:"original-root",status:"failure",kind:"original-nonpawn-liberated",setup:[],
        witness:[admission,pause,pawn],analysis:{violations:[{kind:"original-nonpawn-liberated",piece:"bishopsB",origin:[4,5],from:[4,5],to:[3,4]}]}},
    ]};
  return {format:REGISTER_QUEEN_AUDIT_FORMAT,auditKind:"register-queen-combinations",version:6,options:{...row.options,interactionRadius:15},
    model:{version:6,queenMoves:"actual-component-contact-and-blocker-effects",locality:"author-trusted-radius",localityAppliesTo:"all-later-relevant-register-queen-turns",halfMoveHorizon:26,horizonOutcome:"author-rule-safe-after-ply-check",unsafeExposedQueens:"never-capture-original-unsafe-or-actual-capture-unsafe",reserveAdmission:"conditional finite exterior ring",alreadyMobileBlackActors:"frozen"},
    summary:{testedBlackTurns:1007,expandedNodes:71,failures:2,pendingPositions:3,testedQueenMoves:900,testedActivatedPawnMoves:107,testedBlackPasses:0,failedTemplates:1,bounded:1},
    templates:[row,{...row,source:"misc/register_summary.txt",status:"bounded",overallStatus:"bounded",cases:[],coverage:{testedBlackTurns:7,failures:0,testedQueenMoves:0,testedActivatedPawnMoves:7,pendingPositions:0,searchComplete:true}}]};
}

test("separate register-queen inventory has exact totals, all components and no local probe paging",async t=>{
  const report=registerReportFixture(),before=structuredClone(report),urls=[];let requests=0;
  const f=uiFixture(report,{search:"?report=register",fetchReport:async url=>{urls.push(url);return report;},pageClient:{cancel(){},request(){requests++;throw new Error("No local audit probes for the separate register model");}}});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.deepEqual(urls,["./data/register-queen-audit.json"]);assert.equal(f.element("deviation-policy-note").hidden,true);
  assert.equal(f.element("deviation-register-note").hidden,false);assert.equal(f.element("deviation-local-model-note").hidden,true);assert.equal(f.element("deviation-local-rules-note").hidden,true);
  assert.match(f.element("deviation-register-note").textContent,/conditional assumption.*not a proof of global access.*including the HALT rook/);
  assert.match(f.element("deviation-register-note").textContent,/permanent original-unsafe capture ban.*trusted radius-15.*26-half-move model/);
  assert.ok(f.element("deviation-summary").textContent.includes(`${(1007).toLocaleString()} checked candidate Black turns`));
  assert.match(f.element("deviation-summary").textContent,/1 failure.*2 recorded failure outcomes; 3 pending positions.*900 checked queen prefixes and 107 pawn moves/);
  assert.match(f.element("deviation-summary").textContent,/71 retained state expansions; checked candidate counts also include prefixes whose continuation was excluded/);
  assert.notEqual(report.summary.expandedNodes,deviationEntries(report).length,"Expansion counts come from exact coverage, not representative witness count");
  assert.match(f.element("deviation-status-filter").children.find(option=>option.value==="failure").textContent,/2 failed branches/);
  assert.ok(f.element("deviation-status-filter").children[0].textContent.includes(`${(1007).toLocaleString()} tested Black turns`));
  assert.equal(f.element("deviation-explorer").hidden,true);await f.element("deviation-probe-load").onclick();assert.equal(requests,0);
  assert.ok(f.element("deviation-template-filter").children.some(option=>option.value==="misc/register_summary.txt"));
  f.element("deviation-template-filter").value="misc/register_summary.txt";f.element("deviation-template-filter").onchange();
  assert.equal(f.ui.current.componentSummary,true);assert.equal(f.ui.replay.moves.length,0);
  assert.match(f.element("deviation-source").textContent,/Read-only component summary/);assert.deepEqual(report,before);
});

test("register radius-15 exclusions permit closure within the declared model without pending inflation",async t=>{
  const report=registerReportFixture(),row=report.templates[0],moves=row.cases[1].witness.slice(0,2);report.templates=[row];
  Object.assign(row,{status:"bounded",overallStatus:"bounded",analysisMethod:"component-contact-horizon-search",searchComplete:true,graphExhausted:true,
    relevance:{mode:"trusted-radius",radius:15,pruningAccepted:true,restrictedMoves:"all-later-register-queen-turns"},options:{...report.options,maxQueens:5},
    coverage:{testedBlackTurns:10,failures:0,pendingPositions:0,radiusPrunedContinuations:8,radiusPrunedAdmissions:5,radiusPrunedQueenMoves:3},
    cases:[{id:"pruned",arrangementId:"original-root",status:"bounded",kind:"radius-pruned-continuation",setup:[],witness:moves,
      analysis:{checkedPrefix:true,continuationPruned:true,pruningAccepted:true,interactionRadius:15,minimumDistance:17,focusAnchor:[[20,20]],interactionFootprint:{physicalChanges:[[0,2]],identityOrigins:[[1,1]]}}}]});
  report.summary={...row.coverage,testedQueenMoves:10,testedActivatedPawnMoves:0};const before=structuredClone(report);
  const f=uiFixture(report,{search:"?report=register"});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.ui.current.registerQueenAudit,true);
  assert.match(f.element("deviation-register-note").textContent,/trusted radius-15.*already admitted queen.*Eligible pawn moves and passes are not distance-filtered.*not an unbounded exterior proof/);
  assert.match(f.element("deviation-summary").textContent,/0 pending positions.*8 trusted-radius exclusions \(5 new admissions; 3 already admitted queen moves\), separate from pending search positions/);
  assert.match(f.element("deviation-status-filter").children.find(item=>item.value==="bounded").textContent,/1 completed components \/ 8 trusted-radius exclusions/);
  assert.match(f.element("deviation-reason").textContent,/Black queen turn and White response were played and checked.*accepted reduction.*not.*pending budget position/);
  const definitions=f.element("deviation-coverage").children,index=definitions.findIndex(child=>child.textContent==="search Complete Within Declared Model");
  assert.ok(index>=0);assert.equal(definitions[index+1].textContent,"true");
  assert.ok(definitions.some(child=>child.textContent==="Closed within contact / radius 15 / horizon 26"));
  assert.ok(definitions.some(child=>/"maxQueens"\s*:\s*5/.test(child.textContent??"")),"Per-source physical queen limit remains visible");
  assert.ok(f.element("deviation-safety-obstacles").children.some(child=>/Original White capturer origins.*\(1,1\)/.test(child.textContent)));
  f.ui.next();f.ui.next();assert.equal(f.ui.replay.step,2);assert.equal(f.element("deviation-next").disabled,true);assert.equal(f.ui.replay.moves.length,2);
  assert.deepEqual(report,before);
});

test("accepted contact and 26-half-move results are distinct from pending budgets",async t=>{
  const report=registerReportFixture(),row=report.templates[0];report.templates=[row];
  Object.assign(row,{status:"inconclusive",searchComplete:false,coverage:{testedBlackTurns:40,failures:0,pendingPositions:7,
    irrelevantQueenContinuations:12,irrelevantQueenAdmissions:8,irrelevantQueenMoves:4,horizonSafeContinuations:3},cases:[
    {id:"contact",status:"bounded",kind:"irrelevant-exterior-continuation",witness:row.cases[1].witness.slice(0,2),analysis:{checkedPrefix:true,componentContact:{relevant:false,reason:"No component effect."}}},
    {id:"horizon",status:"bounded",kind:"author-horizon-safe",witness:[],analysis:{halfMoveHorizon:26,actualPliesChecked:26,horizonAccepted:true}},
    {id:"pending",status:"inconclusive",kind:"node-budget",witness:[]} ]});
  report.summary={...row.coverage,testedQueenMoves:40,testedActivatedPawnMoves:0};
  const f=uiFixture(report,{search:"?report=register&case=contact"});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.match(f.element("deviation-summary").textContent,/7 pending positions.*12 component-contact exclusions.*3 continuations accepted safe at half-move 26/);
  assert.equal(f.element("deviation-result").textContent,"No relevant component effect");
  assert.match(f.element("deviation-reason").textContent,/were played and checked.*No additional move was played/);
  f.ui.select(deviationEntries(report).find(entry=>entry.item.id==="horizon").key);
  assert.equal(f.element("deviation-result").textContent,"Safe at half-move 26");
  assert.match(f.element("deviation-reason").textContent,/actual ply through half-move 26.*later play was not enumerated.*not an unfinished/);
  f.ui.select(deviationEntries(report).find(entry=>entry.item.id==="pending").key);
  assert.match(f.element("deviation-reason").textContent,/unexamined Black replies/);
});

test("criteria-only metadata updates preserve the visible original collection provenance",async t=>{
  const report=reportFixture();report.publication={metadataUpdate:{format:"retained-continuation-metadata-update/v1",toCriteria:10,
    searchesRerun:false,previousReportSha256:"a".repeat(64),description:"Every continuation is retained unchanged; no search was rerun."}};
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  const scope=f.element("deviation-scope").children.map(item=>item.textContent).join(" ");
  assert.match(scope,/Every continuation is retained unchanged.*Prior full evidence SHA-256.*criteria metadata is 10.*search was not rerun/);
});

test("a later projected release refresh takes precedence over earlier metadata-only provenance",async t=>{
  const report=reportFixture();report.auditKind="white-queen-release";
  report.publication={metadataUpdate:{format:"retained-continuation-metadata-update/v1",toCriteria:10,searchesRerun:false,
    previousReportSha256:"a".repeat(64),description:"Every continuation is retained unchanged; no search was rerun."},collectionEvidence:{
      runtimeFingerprint:"b".repeat(64),followupReplacements:{format:"unchanged-policy-projected-release-followup/v1",
        currentRuntimeFingerprint:"c".repeat(64),projectedVariants:54,retainedProjectedVariants:1723,
        description:"Fifty-four genuine larger searches replace their projected variants; other records retain their actual prior evidence."}}};
  const before=structuredClone(report),f=uiFixture(report,{search:"?report=release"});t.after(()=>f.ui.destroy());await f.ui.ready;
  const text=id=>f.element(id).children.map(item=>item.textContent).join(" "),scope=text("deviation-scope");
  assert.ok(scope.includes(`54 projected variants rerun; ${(1723).toLocaleString()} retain earlier collection evidence`));
  assert.match(scope,/partial variant refresh, not a rerun of every source or every pocket/);
  assert.ok(scope.includes(`Fresh projected-variant collection runtime: ${"c".repeat(64)}`));
  assert.ok(scope.includes(`Original base collection runtime: ${"b".repeat(64)}`));
  assert.doesNotMatch(scope,/Every continuation is retained unchanged|the search was not rerun|no search was rerun/);
  assert.match(text("deviation-assumptions"),/54 projected variants rerun/);assert.deepEqual(report,before);
});

test("trusted radius exclusions stay distinct from genuine budget and exterior stops",async t=>{
  const report=registerReportFixture(),row=report.templates[0];report.templates=[row];
  Object.assign(row,{status:"inconclusive",overallStatus:"inconclusive",analysisMethod:"component-contact-horizon-search",searchComplete:false,graphExhausted:false,
    coverage:{testedBlackTurns:10,failures:0,pendingPositions:7,radiusPrunedContinuations:8,radiusPrunedAdmissions:5,radiusPrunedQueenMoves:3,spatialContextStops:2},
    cases:[{id:"budget",status:"inconclusive",kind:"edge-budget",witness:[]},{id:"outside",status:"context-required",kind:"finite-exterior-boundary",witness:[]}]});
  report.summary={...row.coverage,testedQueenMoves:10,testedActivatedPawnMoves:0};
  const f=uiFixture(report,{search:"?report=register&case=budget"});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.match(f.element("deviation-summary").textContent,/7 pending positions.*8 trusted-radius exclusions/);
  assert.match(f.element("deviation-reason").textContent,/Some continuations remain unexamined/);
  const definitions=f.element("deviation-coverage").children,index=definitions.findIndex(child=>child.textContent==="search Complete Within Declared Model");
  assert.equal(definitions[index+1].textContent,"false");
  const outside=deviationEntries(report).find(entry=>entry.item.id==="outside");f.ui.select(outside.key);
  assert.match(f.element("deviation-reason").textContent,/requires|needs additional geometry/);
});

test("one current register inventory replaces the archived full and locality controls",async t=>{
  const report=registerReportFixture(),urls=[];
  const f=uiFixture(report,{search:"?report=register",fetchReport:async url=>{urls.push(url);return report;}});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.deepEqual(urls,["./data/register-queen-audit.json"]);assert.equal(f.element("deviation-template-filter").children.length,3);
  assert.equal(f.element("deviation-explorer").hidden,true);
  const html=await readFile(new URL('../dist/black-deviation-review.html',import.meta.url),'utf8');
  assert.match(html,/<option value="register">/);assert.doesNotMatch(html,/register-locality|locality experiment/i);
  for(const version of [1,2,3,4,5])assert.throws(()=>deviationEntries({...report,version}),/not a supported Black deviation review report/);
});

test("register review exposes every failed actor count without adding overlapping violations to branch totals",async t=>{
  const report=registerReportFixture(),row=report.templates[0];report.summary.failureViolations=7;row.coverage.failureViolations=7;
  row.violationInventory=[{kind:"original-nonpawn-liberated",origin:[4,5],piece:"bishopsB",occurrences:5},
    {kind:"original-nonpawn-liberated",origin:[6,7],piece:"rooksB",occurrences:2}];
  const f=uiFixture(report,{search:"?report=register"});t.after(()=>f.ui.destroy());await f.ui.ready;
  const coverage=f.element("deviation-coverage").children.map(item=>item.textContent).join(" ");
  assert.match(coverage,/Black bishop at recorded origin \(4,5\), 5 violation occurrences.*Black rook at recorded origin \(6,7\), 2 violation occurrences/);
  assert.match(coverage,/One failed branch can violate several criteria or affect several actors/);
  assert.match(f.element("deviation-summary").textContent,/2 recorded failure outcomes.*7 individual criterion violations/);
  assert.match(f.element("deviation-status-filter").children.find(item=>item.value==="failure").textContent,/2 failed branches/);
  assert.equal(row.cases.length,2,"Actor inventory does not fabricate more witness examples");
});

test("register witnesses replay actual queen and enabled-pawn moves while liberation remains an unplayed diagnostic",async t=>{
  const report=registerReportFixture(),f=uiFixture(report,{search:"?report=register&case=available-bishop-move"});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.match(f.element("deviation-rejected-move").textContent,/gained a legal move.*has not been played/);
  assert.match(f.element("deviation-safety-obstacles").children[0].textContent,/Original Black bishop.*\(4,5\).*\(3,4\).*not played/);
  f.ui.next();assert.equal(f.ui.replay.board.get("0,2"),"queensB");assert.match(f.element("deviation-step").textContent,/conditional reserve admission; legal local move/);
  const beforePass=new Map(f.ui.replay.board);f.ui.next();assert.deepEqual(f.ui.replay.board,beforePass);assert.match(f.element("deviation-step").textContent,/White pass \(abstract move elsewhere\)/);
  f.ui.next();assert.equal(f.ui.replay.board.get("3,3"),"pawnsB");assert.equal(f.ui.replay.board.has("3,4"),false);
  assert.equal(f.ui.replay.board.get("4,5"),"bishopsB");assert.equal(f.ui.replay.moves.length,3);assert.equal(f.element("deviation-next").disabled,true);
  assert.equal(f.element("deviation-history").children.length,3,"The hypothetical bishop move is not a witness step");
});

test("queen-interior failure ends at the actual Black arrival before any White response",async t=>{
  const report=registerReportFixture(),f=uiFixture(report,{search:"?report=register&case=actual-queen-entry"});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.match(f.element("deviation-rejected-move").textContent,/actually entered an interior at \(2,2\).*before White responds.*recapture does not erase/);
  f.ui.next();assert.equal(f.ui.replay.board.get("2,2"),"queensB");assert.equal(f.ui.replay.board.get("1,1"),"pawnsW");assert.equal(f.ui.replay.moves.length,1);
  const entry=deviationEntries(report)[1];entry.item={...entry.item,witness:[{side:"W",kind:"pass",pass:true,from:[1,1],to:[2,2]}]};
  assert.throws(()=>deviationReplay(entry,1),/invalid abstract/);
});

test("register White-policy refusal keeps its hypothetical safety reply off the played board",async t=>{
  const report=registerReportFixture(),row=report.templates[0];row.cases=[{id:"unsafe-defense",status:"failure",kind:"exposed-queen-policy-failure",
    witness:[row.cases[1].witness[0]],analysis:{whitePolicy:{reason:"The candidate frees a bishop after a pawn reply.",analysis:{
      reply:{side:"B",piece:"pawnsB",from:[3,4],to:[3,3],captured:null},violations:[{piece:"bishopsB",origin:[4,5],from:[4,5],to:[3,4]}]}}}}];
  const f=uiFixture(report,{search:"?report=register"});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.match(f.element("deviation-rejected-move").textContent,/required safe local capture.*Hypothetical Black reply.*\(3,4\) to \(3,3\); not played/);
  assert.match(f.element("deviation-safety-obstacles").children[0].textContent,/Hypothetical result.*not the displayed board/);
  f.ui.next();assert.equal(f.ui.replay.board.get("3,4"),"pawnsB");assert.equal(f.ui.replay.board.has("3,3"),false);
  assert.equal(f.ui.replay.moves.length,1);assert.equal(f.element("deviation-history").children.length,1);
});

test("register search limits explain unexamined work rather than a failed defense",async t=>{
  for(const [kind,expected]of [["edge-budget",/number of tested Black replies.*continuations remain unexamined/],
    ["node-budget",/number of expanded positions.*unexamined Black replies/],
    ["finite-exterior-boundary",/limit of the supplied finite exterior.*additional geometry/]]){
    const report=registerReportFixture(),row=report.templates[0];row.cases=[{id:kind,kind,status:kind==="finite-exterior-boundary"?"context-required":"inconclusive",reason:kind,witness:[]}];
    const before=structuredClone(report),f=uiFixture(report,{search:"?report=register"});t.after(()=>f.ui.destroy());await f.ui.ready;
    assert.match(f.element("deviation-reason").textContent,expected);assert.equal(f.ui.replay.moves.length,0);assert.deepEqual(report,before);
  }
});

test("an empty-failure-domain register certificate is distinct from graph exhaustion and invented moves",async t=>{
  const report=registerReportFixture(),certificate={kind:"empty-failure-domains",originalRootOnly:true,forbiddenInteriorSquares:0,
    protectedOriginalNonpawns:0,eligibleOriginalPawns:0,mandatoryCaptureExceptions:0};
  report.templates=[{...report.templates[0],status:"bounded",overallStatus:"bounded",analysisMethod:"structural-criterion-discharge",graphExhausted:false,
    criterionCertificate:certificate,coverage:{testedBlackTurns:0,criterionCertificates:1,failures:0,pendingPositions:0,searchComplete:true},
    cases:[{id:"certificate",kind:"empty-failure-domains",status:"bounded",witness:[],analysis:{certificate}}]}];
  report.summary={testedBlackTurns:0,criterionCertificates:1,failures:0,pendingPositions:0,testedQueenMoves:0,testedActivatedPawnMoves:0};
  const before=structuredClone(report),f=uiFixture(report,{search:"?report=register"});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-result").textContent,"Criteria discharged by structure");
  assert.match(f.element("deviation-reason").textContent,/failure domains are empty.*without enumerating queen moves.*attack graph was not exhausted/);
  assert.match(f.element("deviation-step").textContent,/No moves were enumerated.*not an exhausted attack graph/);
  assert.match(f.element("deviation-summary").textContent,/1 component criteria discharged by structural certificates without enumerating/);
  assert.match(f.element("deviation-status-filter").children.find(option=>option.value==="bounded").textContent,/Bounded results \/ criterion certificates/);
  const coverage=f.element("deviation-coverage").children,graphIndex=coverage.findIndex(child=>child.textContent==="graph Exhausted");
  assert.ok(graphIndex>=0);assert.equal(coverage[graphIndex+1].textContent,"false");
  assert.equal(f.ui.replay.moves.length,0);assert.deepEqual(report,before);
});

test("the BLACK pilot displays its rejected pawn capture and hypothetical freeing reply without playing them",async t=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url),"utf8")),template=templates.find(row=>row.source==="state_blocks/black_input_gate.txt"),report=registerReportFixture();
  const item={id:"black-39-41-unsafe-defense",arrangementId:"original-root",status:"failure",kind:"exposed-queen-policy-failure",setup:[],
    witness:[{side:"B",from:[39,-2],to:[39,41],piece:"queensB",captured:null,deploy:true,reserveAdmission:true,registerQueen:true}],
    analysis:{rejectedCapture:{side:"W",from:[38,40],to:[39,41],piece:"pawnsW",captured:"queensB",movePlayed:false},
      reply:{side:"B",from:[38,42],to:[39,41],piece:"pawnsB",captured:"pawnsW"},
      violations:[{kind:"original-nonpawn-liberated",piece:"bishopsB",origin:[37,43],from:[37,43],to:[38,42],movePlayed:false}],diagnosticMovesPlayed:false}};
  report.templates=[{...report.templates[0],...template,cases:[item]}];
  const f=uiFixture(report,{search:"?report=register"});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.match(f.element("deviation-rejected-move").textContent,/Rejected White pawn capture: \(38,40\) to \(39,41\); not played/);
  assert.match(f.element("deviation-rejected-move").textContent,/Hypothetical Black reply.*pawn from \(38,42\) to \(39,41\); not played/);
  assert.match(f.element("deviation-safety-obstacles").children[0].textContent,/Hypothetical result.*bishop from \(37,43\).*\(38,42\).*not the displayed board/);
  f.ui.next();assert.deepEqual(["38,40","39,41","38,42","37,43"].map(at=>f.ui.replay.board.get(at)),["pawnsW","queensB","pawnsB","bishopsB"]);
  assert.equal(f.ui.replay.moves.length,1);assert.equal(f.element("deviation-history").children.length,1);
});

test("the four register-audit pipe crossings have no pocket overlay while older review geometry remains intact",async t=>{
  const report=registerReportFixture(),base=report.templates[1];report.templates=["l_leak","l_no_leak","r_leak","r_no_leak"].map(suffix=>({...base,
    source:`misc/pipe_${suffix}.txt`,pieces:[[1,1,"pawnsB"]],scope:{pipeCrossingNoInterior:true},rootActors:{protectedNonpawns:0,eligiblePawns:1},
    regions:{...base.regions,interiorAreas:[{id:"legacy",index:0,label:"Legacy display pocket",runs:[[2,2,2]]}]}}));
  const before=structuredClone(report),f=uiFixture(report,{search:"?report=register"});t.after(()=>f.ui.destroy());await f.ui.ready;
  for(const row of report.templates){
    f.element("deviation-template-filter").value=row.source;f.element("deviation-template-filter").onchange();
    assert.match(f.element("deviation-regions-note").textContent,/has no interior and no original Black non-pawns.*pawn moves and bottom-edge arrivals remain checked/);
    assert.deepEqual(deviationRegionLayers(f.ui.current).map(layer=>layer.id),["entranceCorridors","allowedTransit"]);
    assert.ok(deviationRegionLayers({template:row}).some(layer=>layer.areaId==="legacy"),"Historical/local masks remain separate from the new pipe semantics");
  }
  assert.deepEqual(report,before);
});

test("deviation filters distinguish bounded passes, counterexamples, inconclusive results, and context",()=>{
  const entries=deviationEntries(reportFixture());
  assert.equal(entries.length,4);
  assert.deepEqual(filterDeviationEntries(entries,{status:"failure"}).map(entry=>entry.item.id),["capture"]);
  assert.deepEqual(filterDeviationEntries(entries,{status:"inconclusive",query:"closed"}).map(entry=>entry.item.id),["limit"]);
  assert.deepEqual(filterDeviationEntries(entries,{context:"adjoining-pipe"}).map(entry=>entry.item.id),["context","bounded"]);
  assert.deepEqual(filterDeviationEntries(entries,{template:"transitions/test_gate.txt",query:"budget"}).map(entry=>entry.item.id),["limit"]);
  assert.equal(deviationStatusLabel("bounded-no-counterexample"),"Bounded pass");
  assert.throws(()=>deviationEntries({format:"other",templates:[]}),/not a supported/);
  const renamed=reportFixture();renamed.templates[0].source="state_caps/inc_state_top.txt";
  assert.equal(filterDeviationEntries(deviationEntries(renamed),{query:"INC State Top"}).length,2,"Friendly component names remain searchable after file renaming");
});

test("deviation replay preserves audit JSON, applies inherited setups and captures, and marks waits and deployments",()=>{
  const report=reportFixture(),before=structuredClone(report),entry=deviationEntries(report)[0];
  const start=deviationReplay(entry);
  assert.equal(start.board.has("1,0"),false);assert.equal(start.board.get("2,2"),"queensB");
  const capture=deviationReplay(entry,2);
  assert.equal(capture.board.get("1,1"),"queensW");assert.equal(capture.board.has("0,0"),false);
  const deployment=deviationReplay(entry,3),wait=deviationReplay(entry,4);
  assert.equal(deployment.board.get("3,0"),"queensB");assert.deepEqual(wait.board,deployment.board);
  assert.match(deviationMoveText(wait.move),/White wait \(model assumption\)/);
  assert.match(deviationMoveText(deployment.move),/exterior deployment \(model assumption\)/);
  assert.deepEqual(deviationReplay(entry).board,start.board);assert.deepEqual(report,before);
});

test("compact publication hydrates representative replays while menus retain every recorded outcome",async t=>{
  const report=reportFixture();report.templates=[report.templates[0]];report.summary={blackMoves:1001};
  const template=report.templates[0];template.coverage={blackMoves:1001,outcomesByStatus:{failure:999,inconclusive:2},
    arrangementCoverage:[{id:"open",blackMoves:999,failures:999},{id:"closed",blackMoves:2,pendingPositions:2}]};
  const scope={label:"Lower interior",areaId:"lower",actors:[]},pieces=template.pieces;
  const keys=[...new Set(template.cases.flatMap(item=>Object.keys(item)))];
  const rows=template.cases.map(item=>keys.flatMap((key,index)=>Object.hasOwn(item,key)?[[index,item[key]]]:[]));
  keys.push("interiorScope");template.cases={$auditTable:{keys,defaults:[...keys.slice(0,-1).map(()=>({$auditAbsent:true})),{$auditRef:1}],rows}};
  template.pieces={$auditRef:0};report.publication={format:COMPACT_AUDIT_FORMAT,sharedData:[pieces,scope],sampling:{representative:true}};
  const before=structuredClone(report),f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.ui.current.item.interiorScope.label,"Lower interior");assert.equal(f.ui.replay.board.get("0,0"),"queensW");
  f.ui.next();f.ui.next();assert.equal(f.ui.replay.board.get("1,1"),"queensW");
  const menus=new Map(f.element("deviation-status-filter").children.map(item=>[item.value,item.textContent]));
  assert.match(menus.get("failure"),/999 outcomes/);assert.match(menus.get("inconclusive"),/2 unresolved stops/);
  assert.ok(f.element("deviation-count").textContent.includes(`2 of 2 retained records from ${(1001).toLocaleString()} tested Black moves`));
  assert.ok(f.element("deviation-scope").children.some(item=>/Compact publication.*counts are preserved.*representative/.test(item.textContent)));
  assert.equal(f.ui.current.template.coverage.arrangementCoverage.length,2);assert.deepEqual(report,before);
});

test("published compact inventories expose every component and their exact totals in the existing reviewer",async t=>{
  for(const [artifact,search] of [["black-deviation-audit.json",""],
    ["white-queen-release-audit.json","?report=release"],["white-queen-release-retest.json","?report=release-retest"]]){
    const publication=JSON.parse(await readFile(new URL(`../dist/data/${artifact}`,import.meta.url))),report=decodeAuditReport(publication);
    assert.equal(publication.publication.format,COMPACT_AUDIT_FORMAT);
    const f=uiFixture(publication,{search});t.after(()=>f.ui.destroy());await f.ui.ready;
    assert.equal(f.element("deviation-download").href,"./data/"+artifact);
    const choices=new Set(f.element("deviation-template-filter").children.map(option=>option.value));
    assert.equal(choices.size,report.templates.length+1,`${artifact}: every component remains selectable`);
    for(const template of report.templates){assert.ok(choices.has(template.source));assert.ok(template.cases.length>0);}
    assert.ok(f.element("deviation-summary").textContent.includes(`${report.summary.blackMoves.toLocaleString()} tested Black moves`));
    assert.ok(f.ui.replay,"The first representative uses decoded fixture geometry");
    assert.match(f.element("deviation-count").textContent,/representative/i);
  }
});

test("abstract Black passes replay without moving pieces and reject disguised board changes",()=>{
  const entry={template:{pieces:[[1,1,"bishopsB"]]},item:{witness:[{side:"B",pass:true,kind:"pass",role:"abstract-black-pass"}]}};
  const before=structuredClone(entry),start=deviationReplay(entry),after=deviationReplay(entry,1);
  assert.deepEqual(after.board,start.board);assert.deepEqual(entry,before);
  assert.match(deviationMoveText(after.move),/Black pass \(abstract move elsewhere\)/);
  for(const invalid of [{side:"W"},{from:[1,1],to:[2,2]},{captured:"pawnsW"},{pass:false}]) {
    entry.item.witness[0]={...before.item.witness[0],...invalid};
    assert.throws(()=>deviationReplay(entry,1),/invalid abstract Black pass/);
  }
});

test("interior diagnostics distinguish an unplayed legal target, an actual crossing and a supplied wrong-area occupant",()=>{
  const violation={piece:"bishopsB",origin:[2,2],from:[3,3],to:[4,4],fromArea:"lower",toArea:"upper"};
  const target=releaseSafetyObstacle({...violation,kind:"black-piece-can-reach-other-interior"});
  assert.match(target,/Original Black bishop from \(2,2\), now at \(3,3\).*legal move to \(4,4\)/);
  assert.match(target,/Original interior: lower; target interior: upper/);
  assert.match(target,/With Black next to move.*forbidden before the move is played.*not added to the witness.*Register queens are exempt/);
  const crossed=releaseSafetyObstacle({...violation,kind:"black-piece-crossed-interior",actualMovePlayed:true});
  assert.match(crossed,/actually crossed from \(3,3\) to \(4,4\)/);assert.match(crossed,/later capture or return cannot erase/);
  const occupant=releaseSafetyObstacle({...violation,kind:"black-piece-in-other-interior"});
  assert.match(occupant,/occupies \(4,4\).*No extra move is added/);
});

test("partitioned reports draw separate interior colors and label the scoped analysis",async t=>{
  const report=reportFixture(),template=report.templates[0];
  report.format="minsky-black-deviation-audit/v2";delete report.attackerModel;
  template.regions.interiorAreas=[{id:"a",index:0,label:"Interior 1",runs:[[1,1,1]]},{id:"b",index:1,label:"Interior 2",runs:[[2,1,1]]}];
  template.cases[0].interiorScope={id:"a",label:"Interior 1"};
  const before=structuredClone(report),f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  const layers=deviationRegionLayers(f.ui.current),interiors=layers.filter(layer=>layer.areaId);
  assert.deepEqual(interiors.map(layer=>layer.areaId),["a","b"]);assert.notEqual(interiors[0].color,interiors[1].color);
  f.ctx.fills=[];f.element("deviation-regions").checked=true;f.element("deviation-regions").onchange();
  assert.ok(interiors.every(layer=>f.ctx.fills.includes(layer.color)));
  assert.equal(f.element("deviation-region-legend").children.length,5);
  const scope=f.element("deviation-regions-note").textContent;
  assert.match(scope,/Analysis scope: Interior 1.*Register queens and unassigned Black actors remain active/);
  assert.match(scope,/Black actors assigned to other interiors cannot initiate moves.*White still acts on the full board and may capture or alter those pieces/);
  assert.match(scope,/separate projections do not certify arbitrary interleavings of White wall changes/);
  assert.doesNotMatch(scope,/Other interiors are held fixed/);
  assert.deepEqual(report,before,"Region colors never rewrite archived evidence");
});

test("the current JZ reviewer shows eight stable colors with the original dual-gate center and new side bands",async t=>{
  const {deviationRegions,serializeDeviationRegions}=await import("../dist/black-deviation-regions.js"),{interiorAreaColor}=await import("../dist/interior-area-view.js");
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url))),jz=templates.find(template=>template.source==="state_blocks/jz.txt");
  const regions=serializeDeviationRegions(deviationRegions(jz)),center=regions.interiorAreas.find(area=>area.id==="interior-5");
  const report=reportFixture();report.whitePolicyVersion=WHITE_CAPTURE_POLICY_VERSION;report.invariants=currentBlackComponentCriteriaMetadata();
  report.templates=[{...jz,regions,status:"continued",coverage:{blackMoves:0},cases:[{id:"center-view",status:"continued",witness:[],interiorScope:{id:center.id,label:center.label}}]}];
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  const layers=deviationRegionLayers(f.ui.current).filter(layer=>layer.areaId);assert.equal(layers.length,8);
  assert.deepEqual(layers.map(layer=>layer.color),Array.from({length:8},(_,index)=>interiorAreaColor(index)));
  for(const [id,inside]of [["interior-5",(x1,x2)=>x1>=37&&x2<=65],["interior-7",(_x1,x2)=>x2<=36],["interior-8",x1=>x1>=66]]){
    const layer=layers.find(layer=>layer.areaId===id);assert.ok(layer.runs.length);assert.ok(layer.runs.every(([,x1,x2])=>inside(x1,x2)));
    assert.ok(f.element("deviation-region-legend").children.some(row=>row.children.some(child=>child.textContent===layer.label)));
  }
  assert.match(f.element("deviation-regions-note").textContent,/Analysis scope: Interior 5/);
});

test("the reviewer caches all three exposed categories through camera changes and refreshes on witness steps",async t=>{
  let calls=0;const analysis={exposed:new Set(["1,1","2,1","3,1"]),defenses:new Map([["1,1",{square:[1,1],complete:true}],["3,1",{square:[3,1],classification:"unsafe",complete:false}]]),defendedByPiece:new Map()};
  let history;const f=uiFixture(reportFixture(),{analyzeExposed:(_template,options)=>{calls++;history=options.history;return analysis;}});t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("deviation-exposed").checked=true;f.element("deviation-exposed").onchange();assert.equal(calls,1);
  assert.ok(f.ctx.fills.includes("#279b6088")&&f.ctx.fills.includes("#e34f5988")&&f.ctx.fills.includes("#9b59d088"));
  assert.match(f.element("deviation-exposed-note").textContent,/1 vulnerable; 1 unsafe.*White must never capture/);
  for(let n=0;n<100;n++)f.element("deviation-board").listeners.wheel({deltaY:1,preventDefault(){}});
  assert.equal(calls,1);f.ui.next();assert.equal(calls,2,"A different displayed position refreshes defender availability");
  assert.deepEqual(history,f.ui.replay.moves.slice(0,1),"Original actor tracking receives exactly the displayed history prefix");
  assert.match(f.element("deviation-exposed-note").textContent,/current geometry.*saved witness criteria/);
});

test("the reviewer distinguishes rerun source evidence, retained rows and separately checked runtime changes",async t=>{
  const report=reportFixture(),[rerun,reused]=report.templates;
  report.whitePolicyVersion=WHITE_CAPTURE_POLICY_VERSION;report.invariants=currentBlackComponentCriteriaMetadata();
  report.evidenceRefresh={format:"source-selective-audit-refresh/v1",currentRuntimeFingerprint:"a".repeat(64),
    refreshedSources:[rerun.source],reusedSources:[reused.source],sourceGuardReview:"Only the corrected source was recollected.",
    priorRefreshes:[{currentRuntimeFingerprint:"b".repeat(64)}],
    runtimeEquivalences:[{fromFingerprint:"a".repeat(64),toFingerprint:"c".repeat(64)}]};
  const before=structuredClone(report),f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  const text=id=>f.element(id).children.map(item=>item.textContent).join(" ");
  assert.match(text("deviation-scope"),/1 source rerun; 1 source retains earlier evidence.*retained searches were not rerun/);
  assert.ok(text("deviation-scope").includes(`Recorded runtime for the latest collection: ${"a".repeat(64)}`));
  assert.match(text("deviation-scope"),/Matching policy schema and criterion versions alone do not establish that a source was rerun/);
  assert.match(text("deviation-scope"),/1 earlier source refresh remains.*1 separately checked runtime equivalence step.*Those changes did not rerun/);
  assert.match(text("deviation-assumptions"),/this source was rerun in the latest refresh/);
  f.element("deviation-case").value=deviationEntries(report).find(entry=>entry.template.source===reused.source).key;
  f.element("deviation-case").onchange();
  assert.match(text("deviation-assumptions"),/this source retains earlier results and was not rerun in the latest refresh/);
  assert.equal(f.element("deviation-policy-note").hidden,true,"Matching current criteria do not replace the explicit collection history");
  assert.deepEqual(report,before,"Presentation preserves original provenance and evidence");
});

test("review dropdowns use all recorded outcomes and hide categories without representatives",async t=>{
  const report=reportFixture(),[gate,pipe]=report.templates;
  gate.coverage={blackMoves:10000,outcomesByStatus:{failure:9876,inconclusive:24,defended:100}};
  pipe.coverage={blackMoves:700,outcomesByStatus:{failure:7,"context-required":2,"bounded-no-counterexample":1}};
  report.templates.push({source:"misc/empty.txt",context:{kind:"empty-context"},status:"failure",cases:[],
    coverage:{blackMoves:55,outcomesByStatus:{failure:55}}});
  const before=structuredClone(report),f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  const menu=id=>new Map(f.element(id).children.map(item=>[item.value,item.textContent]));
  assert.match(menu("deviation-status-filter").get("failure"),new RegExp(`${(9938).toLocaleString()} outcomes`));
  assert.equal(menu("deviation-status-filter").has("defended"),false,"A tested outcome without a retained example is omitted");
  assert.equal(menu("deviation-template-filter").has("misc/empty.txt"),false);
  assert.equal(menu("deviation-context-filter").has("empty-context"),false);
  assert.match(menu("deviation-status-filter").get("all"),new RegExp(`${(10755).toLocaleString()} tested Black moves`));
  assert.equal(menu("deviation-status-filter").get("all"),`All results (${(10755).toLocaleString()} tested Black moves)`);
  assert.equal(menu("deviation-status-filter").get("failure"),`Counterexamples (${(9938).toLocaleString()} outcomes)`);
  assert.ok(menu("deviation-context-filter").get("all").startsWith("All contexts ("));
  assert.ok(menu("deviation-template-filter").get("all").startsWith("All components ("));
  for(const id of ["deviation-status-filter","deviation-context-filter","deviation-template-filter","deviation-probe-component"])
    for(const option of f.element(id).children)assert.doesNotMatch(option.textContent,/^\d+[\d,.]* (?:tested|outcomes|unresolved)/,id);
  f.element("deviation-template-filter").value=gate.source;f.element("deviation-template-filter").onchange();
  assert.match(menu("deviation-status-filter").get("failure"),new RegExp(`${(9876).toLocaleString()} outcomes`));
  assert.equal(menu("deviation-status-filter").has("context-required"),false);
  f.element("deviation-search").value="budget";f.element("deviation-search").oninput();
  assert.equal(menu("deviation-status-filter").has("failure"),false);
  assert.match(menu("deviation-status-filter").get("inconclusive"),/24 unresolved stops/);
  assert.deepEqual(report,before,"Menu construction preserves the saved audit");
});

test("probe arrangements show their normalized title before unchanged full counts",async t=>{
  const report=reportFixture(),row=report.templates[0];row.coverage={blackMoves:1024,arrangementCoverage:[{id:"open",blackMoves:1020},{id:"closed",blackMoves:4}]};
  row.arrangements=[{id:"open",label:"Open gate; Lower interior (y ≤ 21)",interiorAreaId:"gate@0,0/interior-1"},
    {id:"closed",label:"Closed gate; Upper interior (y ≥ 22)",interiorAreaId:"gate@0,0/interior-2"}];
  const before=structuredClone(report),f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.deepEqual(f.element("deviation-probe-arrangement").children.map(option=>[option.value,option.textContent]),[
    ["all",`All arrangements (${(1024).toLocaleString()} tested Black moves)`],
    ["open",`Open gate; Interior 1 (${(1020).toLocaleString()} tested Black moves)`],
    ["closed","Closed gate; Interior 2 (4 tested Black moves)"]]);
  assert.deepEqual(report,before);
});

test("historical totals and generated probe pages never confuse retained examples with tested counts",()=>{
  const report=reportFixture(),gate=report.templates[0];
  gate.coverage={blackMoves:80,failures:9,outcomesByKind:{"queen-recaptured":60,"local-piece-recaptured":11}};
  assert.equal(deviationOutcomeCount(gate,"failure"),9);
  assert.equal(deviationOutcomeCount(gate,"defended"),71);
  gate.coverage.outcomesByKind["local-piece-boundary-continuation"]=2;
  assert.equal(deviationOutcomeCount(gate,"continued"),null,"Old mixed boundary categories have no exact status split");
  gate.cases[0].occurrences=900;delete gate.coverage;
  assert.equal(deviationOutcomeCount(gate,"failure"),900);
  const menus=deviationFilterOptions(report,deviationEntries(report),{},{pageMode:true});
  assert.equal(menus.status.find(([,value])=>value==="failure")[0],"Counterexamples (1 probe on this page)");
});

test("components without a release phase are counted as context records rather than tested outcomes",()=>{
  const template={source:"misc/wall.txt",coverage:{blackMoves:0,outcomesByStatus:{}},
    cases:[{id:"context",status:"context-required",kind:"missing-state-queen-context",occurrences:1,witness:[]}]};
  const report={format:DEVIATION_AUDIT_FORMAT,templates:[template]},entries=deviationEntries(report);
  const modern=deviationFilterOptions(report,entries).status.find(([,value])=>value==="context-required");
  assert.equal(modern[0],"Context required / expected exclusions (1 component context record)");
  delete template.coverage.outcomesByStatus;
  assert.deepEqual(deviationFilterOptions(report,entries).status.find(([,value])=>value==="context-required"),modern,
    "Historical representative frequencies do not turn a missing phase into a tested outcome");
});

test("recorded defended samples retain their component's unresolved overall status",()=>{
  const report=reportFixture();report.templates[0].cases[0].status="defended";
  const [entry]=filterDeviationEntries(deviationEntries(report),{status:"defended"});
  assert.equal(entry.item.id,"capture");assert.equal(entry.template.status,"failure");
  assert.equal(deviationStatusLabel(entry.item.status),"Capture response");
});

test("joined context pieces participate in witness legality and missing context is rejected",()=>{
  const template={source:"transitions/test_joined_corridor.txt",pieces:[[0,0,"bishopsB"]],
    contexts:[{id:"joined",pieces:[[0,0,"bishopsB"],[1,1,"pawnsB"]],parts:[]}]};
  const item={contextId:"joined",witness:[{side:"B",piece:"bishopsB",from:[0,0],to:[2,2],captured:null}]};
  const entry={template,item};
  assert.equal(deviationReplay(entry).board.get("1,1"),"pawnsB");
  assert.throws(()=>deviationReplay(entry,1),/not a legal local move/);
  item.setup=[["1,1",null]];assert.equal(deviationReplay(entry,1).board.get("2,2"),"bishopsB");
  item.contextId="absent";assert.throws(()=>deviationReplay(entry),/Missing adjoining context/);
});

test("malformed captures and blocked witness moves are rejected instead of silently animated",()=>{
  const entry=deviationEntries(reportFixture())[0];
  entry.item.witness[1].captured=null;
  assert.throws(()=>deviationReplay(entry,2),/does not match its capture/);
  entry.item.witness[1].captured="queensB";
  entry.item.pieces=[[0,0,"queensW"],[2,1,"pawnsW"]];
  entry.item.witness[0]={side:"B",piece:"queensB",from:[2,2],to:[2,0],captured:null};
  assert.throws(()=>deviationReplay(entry,1),/not a legal local move/);
});

test("stationary pawn replay markers use translated source rules and do not transfer to replacement pawns",()=>{
  const template={source:"transitions/crossing.txt",pieces:[[20,22,"pawnsW"],[19,21,"pawnsW"],[20,25,"queensB"]]},item={witness:[
    {side:"B",piece:"queensB",from:[20,25],to:[20,22],captured:"pawnsW"},
    {side:"W",piece:"pawnsW",from:[19,21],to:[20,22],captured:"queensB"}]};
  assert.deepEqual([...deviationReplay({template,item}).stationaryPawns],["20,22"]);
  const after=deviationReplay({template,item},2);assert.equal(after.board.get("20,22"),"pawnsW");assert.equal(after.stationaryPawns.size,0);
  template.contexts=[{id:"joined",pieces:[[-21,-18,"pawnsW"]],parts:[{source:"transitions/transition_entrance_r.txt",offset:[-44,-30]}]}];
  assert.deepEqual([...deviationReplay({template,item:{contextId:"joined",witness:[]}}).stationaryPawns],["-21,-18"]);
});

function uiFixture(report=reportFixture(),overrides={}) {
  const {animationWindow,...options}=overrides;
  const elements=new Map(),ctx=new Proxy({fills:[],arcs:[],fillRect(){this.fills.push(this.fillStyle);},arc(...args){this.arcs.push(args);}},
    {get:(object,key)=>object[key]??(()=>{})});
  const make=(tag="div")=>({tagName:tag.toUpperCase(),children:[],listeners:{},attributes:{},dataset:{},
    textContent:"",value:"",disabled:false,width:800,height:500,
    classList:{add(){},remove(){}},
    replaceChildren(...children){this.children=children;},append(...children){this.children.push(...children);},
    setAttribute(name,value){this.attributes[name]=value;},
    querySelectorAll(tag){return this.children.flatMap(child=>[...(child.tagName===tag.toUpperCase()?[child]:[]),...child.querySelectorAll(tag)]);},
    addEventListener(name,callback){this.listeners[name]=callback;},getContext:()=>ctx,
    getBoundingClientRect:()=>({width:800,height:500,left:0,top:0})});
  const element=id=>{
    if(!elements.has(id)){const item=make();item.value=id.endsWith("filter")?"all":id==="deviation-view"?"local":"";elements.set(id,item);}
    return elements.get(id);
  };
  const doc={getElementById:element,createElement:make,defaultView:{devicePixelRatio:1,addEventListener(){},removeEventListener(){},...animationWindow}};
  const ui=setupBlackDeviationReview({document:doc,fetchReport:async()=>report,loadImages:false,...options});
  return {ui,element,report,ctx};
}

test("review retains static blockade squares through witness replay without changing saved evidence",async t=>{
  const report=registerReportFixture(),before=structuredClone(report),f=uiFixture(report,{search:"?report=register"});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  const toggle=f.element("deviation-restrictions"),select=f.element("deviation-restriction-select");
  toggle.checked=true;toggle.onchange();
  const options=select.children;assert.ok(options.some(option=>option.value==="3,4"));
  select.value="3,4";select.onchange();
  assert.match(f.element("deviation-restriction-details").textContent,/Black bishop on \(4,5\)/);
  f.ui.next();f.ui.previous();assert.equal(select.children,options);assert.deepEqual(report,before);
});

test("review includes embedded joined geometry when a release witness has no context ID",async t=>{
  const report=reportFixture(),template=report.templates[0],item=template.cases[0];
  const pieces=[...template.pieces,[12,2,"bishopsB"],[11,1,"pawnsB"],[11,3,"pawnsB"],[13,1,"pawnsB"],[13,3,"pawnsB"]];
  template.arrangements=[{id:item.arrangementId,context:{pieces,parts:[
    {source:template.source,offset:[0,0],width:6,height:6},{source:"misc/net.txt",offset:[10,0],width:5,height:5}]}}];
  item.pieces=pieces;
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  const toggle=f.element("deviation-restrictions");toggle.checked=true;toggle.onchange();
  assert.ok(f.element("deviation-restriction-select").children.some(option=>option.value==="11,1"));
});

test("saved policy-nine evidence is historical when current king-first capture policy advances",async t=>{
  const report=reportFixture();report.whitePolicyVersion=9;report.invariants=currentBlackComponentCriteriaMetadata();
  const before=structuredClone(report),f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-policy-note").hidden,false);assert.match(f.element("deviation-policy-note").textContent,/Historical evidence under White policy v9/);
  assert.deepEqual(report,before);
});

test("register evidence with undeclared or older capture policy remains replayable with an explicit freshness note",async t=>{
  for(const version of [undefined,9,WHITE_CAPTURE_POLICY_VERSION]){
    const report=registerReportFixture();if(version!==undefined)report.whitePolicyVersion=version;
    const before=structuredClone(report),f=uiFixture(report,{search:"?report=register&case=actual-queen-entry"});t.after(()=>f.ui.destroy());await f.ui.ready;
    const note=f.element("deviation-register-note").textContent;
    assert.match(note,/capture of Black's king ends the game before geometric checks.*earlier Black-ply failures remain failures/);
    if(version===undefined)assert.match(note,new RegExp(`does not declare its White capture-policy version.*Current policy v${WHITE_CAPTURE_POLICY_VERSION}.*overlays do not refresh`));
    else if(version===9)assert.match(note,new RegExp(`Historical collection under White capture policy v9.*current policy is v${WHITE_CAPTURE_POLICY_VERSION}`));
    else assert.doesNotMatch(note,/Historical collection|does not declare/);
    f.ui.next();assert.equal(f.ui.replay.step,1);assert.deepEqual(report,before);
  }
});

test("Black review coalesces camera events into one frame and cancels queued work on close",async t=>{
  const queued=new Map();let sequence=0,layouts=0;
  const f=uiFixture(reportFixture(),{animationWindow:{requestAnimationFrame(fn){const id=++sequence;queued.set(id,fn);return id;},cancelAnimationFrame(id){queued.delete(id);}}});
  t.after(()=>f.ui.destroy());f.ctx.createPattern=()=>({});
  const canvas=f.element("deviation-board");canvas.getBoundingClientRect=()=>{layouts++;return {width:800,height:500,left:0,top:0};};
  const flush=()=>{const callbacks=[...queued.values()];queued.clear();for(const callback of callbacks)callback();};
  await f.ui.ready;flush();const before=structuredClone(f.report),legend=[...f.element("deviation-region-legend").children];
  const event=(n=0)=>({clientX:400+n,clientY:250+n,pointerId:1,deltaY:1,preventDefault(){}});
  canvas.listeners.pointerdown(event());f.ctx.fills=[];layouts=0;
  for(let i=0;i<100;i++){canvas.listeners.pointermove(event(i));canvas.listeners.wheel(event(i));}
  assert.equal(queued.size,1);assert.equal(f.ctx.fills.length,0);assert.equal(layouts,0);
  flush();assert.equal(layouts,1);assert.equal(f.ctx.fills.filter(color=>color==="#262421").length,1);
  assert.ok(f.ctx.fills.length<25,"The cached checkerboard does not draw individual squares");
  assert.deepEqual(f.element("deviation-region-legend").children,legend);assert.deepEqual(f.report,before);
  canvas.listeners.pointermove(event(110));assert.equal(queued.size,1);f.ui.destroy();assert.equal(queued.size,0);
});

test("audit selection loads only the chosen report, resets filters and downloads that report",async t=>{
  const standard=reportFixture(),extended=reportFixture(),urls=[];
  extended.templates=[{...extended.templates[1],source:"misc/extended_crossing.txt"}];
  extended.templates[0].continuation={checkpoints:[{arrangementId:"seeded",file:".tmp/private-state.json",continuationEdges:75000,pendingStates:1000,droppedStates:12}]};
  const f=uiFixture(standard,{fetchReport:async url=>{urls.push(url);return url.includes("deep-audit")?extended:standard;}});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.deepEqual(urls,["./data/black-deviation-audit.json"],"The extended report is not prefetched");
  f.element("deviation-status-filter").value="failure";f.element("deviation-search").value="old search";
  f.element("deviation-audit").value="extended";await f.element("deviation-audit").onchange();
  assert.equal(urls.length,2);assert.equal(f.ui.current.template.source,"misc/extended_crossing.txt");
  assert.equal(f.element("deviation-status-filter").value,"all");assert.equal(f.element("deviation-search").value,"");
  assert.equal(f.element("deviation-probe-offset").value,"1");assert.equal(f.element("deviation-probe-component").children.length,1);
  assert.equal(f.element("deviation-download").href,"./data/black-deviation-deep-audit.json");
  assert.match(f.element("deviation-summary").textContent,/1 components/);
  const coverage=f.element("deviation-coverage").children.map(child=>child.textContent).join(" ");
  assert.match(coverage,/75000 continuation probes, 1000 pending states, 12 omitted states/);
  assert.doesNotMatch(coverage,/private-state/);
});

test("policy-v2 archives stay historical, preserve saved evidence and cannot launch new probes",async t=>{
  const archived=reportFixture(),current=reportFixture();archived.whitePolicyVersion=2;current.whitePolicyVersion=WHITE_CAPTURE_POLICY_VERSION;
  const original=structuredClone(archived);let requests=0;
  const f=uiFixture(archived,{search:"?report=extended",fetchReport:async url=>url.includes("deep-audit")?archived:current,
    pageClient:{cancel(){},request(){requests++;throw new Error("Historical evidence must not launch a fresh search");}}});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.match(f.element("deviation-summary").textContent,/Historical policy v2 results/);
  assert.equal(f.element("deviation-policy-note").hidden,false);
  assert.match(f.element("deviation-policy-note").textContent,/recorded rules and collection, not every current criterion/);
  assert.equal(f.element("deviation-explorer").hidden,true);assert.equal(f.element("deviation-probe-load").disabled,true);
  await f.element("deviation-probe-load").onclick();assert.equal(requests,0);
  assert.equal(f.element("deviation-download").hidden,false);assert.deepEqual(archived,original);
  assert.ok(f.element("deviation-assumptions").children.some(item=>item.textContent.includes("Historical evidence")));
  f.element("deviation-audit").value="standard";await f.element("deviation-audit").onchange();
  assert.equal(f.element("deviation-policy-note").hidden,true);assert.equal(f.element("deviation-policy-note").textContent,"");
  assert.equal(f.element("deviation-probe-load").disabled,false);
});

test("queen-inclusive v2 evidence remains historical after local-only audit publication",async t=>{
  const report=reportFixture();report.format="minsky-black-deviation-audit/v2";delete report.attackerModel;report.whitePolicyVersion=6;
  let requests=0;const f=uiFixture(report,{pageClient:{cancel(){},request(){requests++;throw new Error("Historical report must not run current probes");}}});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-policy-note").hidden,false);assert.match(f.element("deviation-policy-note").textContent,/included register queens.*current automated local model omits them/);
  assert.equal(f.element("deviation-probe-load").disabled,true);await f.element("deviation-probe-load").onclick();assert.equal(requests,0);
  assert.ok(f.ui.replay,"Historical witness playback stays available");
});

test("release evidence loads lazily, labels its endpoint, and cannot trigger deviation probe searches",async t=>{
  const standard=reportFixture(),release=reportFixture(),urls=[];let requests=0;
  release.auditKind="white-queen-release";release.templates[0].cases[0].status="endpoint";
  const f=uiFixture(standard,{fetchReport:async url=>{urls.push(url);return url.includes("release-audit")?release:standard;},
    pageClient:{cancel(){},request(){requests++;throw new Error("Release evidence must not run deviation paging");}}});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(urls.length,1);f.element("deviation-audit").value="release";await f.element("deviation-audit").onchange();
  assert.equal(urls.at(-1),"./data/white-queen-release-audit.json");assert.equal(f.element("deviation-explorer").hidden,true);
  assert.equal(f.element("deviation-probe-load").disabled,true);await f.element("deviation-probe-load").onclick();assert.equal(requests,0);
  assert.equal(deviationStatusLabel("endpoint"),"First non-state queen moved");assert.match(f.element("deviation-count").textContent,/first non-state queen move/);
  f.element("deviation-audit").value="standard";await f.element("deviation-audit").onchange();assert.equal(f.element("deviation-explorer").hidden,false);
});

test("release phase explanations distinguish a truncated frontier from an inability to continue",()=>{
  const entry={template:{coverage:{arrangementCoverage:[{id:"phase",endpoints:242,blackMoves:256,failures:0,inconclusive:1,truncations:["maxEdges"]}]}},
    item:{arrangementId:"phase",kind:"pending-frontier"}};
  const text=releasePhaseExplanation(entry);
  assert.match(text,/242 tested continuations reached/);assert.match(text,/256 Black replies examined/);
  assert.match(text,/short witness does not mean White cannot continue/);assert.match(text,/max Edges/);
  assert.equal(releasePhaseExplanation({template:{},item:{}}),"");
});

test("release deep links select the requested report, component and witness without loading other reports",async t=>{
  const report=reportFixture(),urls=[];report.auditKind="white-queen-release";
  const f=uiFixture(report,{search:"?report=release&component=transitions%2Ftest_gate.txt&status=inconclusive&case=limit",
    fetchReport:async url=>{urls.push(url);return report;}});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.deepEqual(urls,["./data/white-queen-release-audit.json"]);
  assert.equal(f.ui.current.item.id,"limit");assert.equal(f.element("deviation-status-filter").value,"inconclusive");
  assert.equal(f.element("deviation-template-filter").value,"transitions/test_gate.txt");
  f.element("deviation-audit").value="standard";await f.element("deviation-audit").onchange();
  assert.equal(f.element("deviation-status-filter").value,"all","Links apply only to the first load");
});

test("an inconclusive release record links to a successful witness from the same phase",async t=>{
  const report=reportFixture();report.auditKind="white-queen-release";const template=report.templates[0];
  template.cases[0].status="endpoint";template.cases[1].arrangementId="open";template.cases[1].kind="pending-frontier";
  template.coverage.arrangementCoverage=[{id:"open",endpoints:1,blackMoves:2,inconclusive:1,failures:0,truncations:["maxEdges"]}];
  const f=uiFixture(report,{search:"?report=release&status=inconclusive"});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-phase-endpoint").hidden,false);assert.match(f.element("deviation-phase-result").textContent,/1 tested continuations/);
  f.element("deviation-phase-endpoint").onclick();assert.equal(f.ui.current.item.status,"endpoint");
  assert.equal(f.element("deviation-phase-endpoint").hidden,true);assert.equal(f.ui.replay.step,0);
});

test("release totals count unresolved stops separately from representative records",async t=>{
  const report=reportFixture();report.auditKind="white-queen-release";
  report.summary={endpoints:900,failures:0,inconclusive:8,unresolvedByKind:{"pending-frontier":2,"component-context-required":6}};
  Object.assign(report.templates[0].cases[1],{occurrences:6,reasonCounts:{"Adjoining crossing is absent.":6}});
  const f=uiFixture(report,{search:"?report=release&status=inconclusive"});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.match(f.element("deviation-summary").textContent,/8 unresolved search stops.*not distinct bugs or positions/);
  assert.match(f.element("deviation-summary").textContent,/Tested local outcomes: 900 first non-state queen moves · 0 recorded counterexamples/);
  assert.deepEqual(f.element("deviation-unresolved").children.map(row=>row.textContent),["Pending positions at the search limit: 2","Continuation needs adjoining components: 6"]);
  assert.match(f.element("deviation-frequency").textContent,/Representative of 6.*Only this example/);
  assert.equal(f.element("deviation-reason-counts").children[0].textContent,"6: Adjoining crossing is absent.");
  assert.match(f.element("deviation-count").textContent,/representative examples.*every tested branch/);
});

test("the release reviewer marks a newly mobile queen and a possible destination without playing it",async t=>{
  const report=reportFixture(),component=report.templates[0],coverage={endpoints:9,blackMoves:4,outcomesByKind:{"non-state-queen-liberated":7,"first-non-state-queen-move":2}};
  Object.assign(report,{auditKind:"white-queen-release",releaseAuditVersion:8,templates:[component],summary:{endpoints:9,blackMoves:4}});
  report.collectionRuntime={node:"22.14.0",fingerprint:"a".repeat(64),additionalRuntimes:[
    {node:"22.14.0",fingerprint:"b".repeat(64),source:component.source,projectionIds:["open"]}]};
  component.coverage={...coverage,arrangementCoverage:[{id:"open",...coverage}]};
  component.pieces=Array.from({length:9},(_,i)=>[i%3+1,Math.floor(i/3)+1,i===4?"queensW":"pawnsW"]);
  component.cases=[{id:"liberation",arrangementId:"open",status:"endpoint",kind:"non-state-queen-liberated",
    liberation:{from:[2,2],to:[2,3],piece:"queensW",captured:null},potentialMovePlayed:false,
    witness:[{from:[2,3],to:[2,4],side:"W",piece:"pawnsW",captured:null}]}];
  const f=uiFixture(report,{search:"?report=release"});t.after(()=>f.ui.destroy());await f.ui.ready;
  const detail=f.element("deviation-liberation"),outlines=[];
  f.ctx.strokeRect=function(...rect){if(this.strokeStyle==="#23b7bc")outlines.push(rect);};
  assert.equal(detail.hidden,true);assert.equal(f.element("deviation-result").textContent,"Non-state queen liberated");
  const provenance=f.element("deviation-scope").children.map(item=>item.textContent).join(" ");
  assert.match(provenance,/Primary release collection used Node 22\.14\.0/);
  assert.match(provenance,/Deeper searches for .*fingerprint b{64}\. This run covers open/);
  assert.match(f.element("deviation-summary").textContent,/2 first non-state queen moves and 7 liberations/);
  assert.match(f.element("deviation-phase-result").textContent,/2 first non-state queen moves and 7 liberations/);
  assert.ok(f.element("deviation-status-filter").children.some(item=>item.textContent==="Non-state queen moved or liberated (9 outcomes)"));
  f.ui.next();assert.equal(detail.hidden,false);assert.match(detail.textContent,/on \(2,2\) can now move to \(2,3\)/);
  assert.equal(outlines.length,2);assert.equal(f.ui.replay.step,1);assert.equal(f.ui.replay.moves.length,1);
  assert.equal(f.ui.replay.board.get("2,2"),"queensW");assert.equal(f.ui.replay.board.has("2,3"),false);
  f.ui.previous();assert.equal(detail.hidden,true);
});

test("the standard review loads stronger JZ results once on request and keeps their counts separate",async t=>{
  const report=reportFixture(),source="state_blocks/jz.txt",requests=[];
  report.templates[0].source=source;
  const base={source,interiorAreaId:source+"@0,0/interior-5",originalArrangementId:"arrangement-0"};
  const followup={format:"minsky-local-black-deviation-followup/v1",whitePolicyVersion:12,inventory:[
    {...base,testedBlackTurns:12,localStatus:"bounded-no-counterexample",remaining:false,pendingPositions:0},
    {...base,originalArrangementId:"arrangement-1",testedBlackTurns:31,localStatus:"inconclusive",remaining:true,pendingPositions:2}]};
  let respond;
  const f=uiFixture(report,{fetchReport:async url=>{
    requests.push(url);return url.includes("local-followup")?new Promise(resolve=>{respond=resolve;}):report;
  }});t.after(()=>f.ui.destroy());await f.ui.ready;
  const panel=f.element("deviation-jz-followup"),table=f.element("deviation-jz-table");
  const standard=f.element("deviation-summary").textContent;
  assert.equal(panel.hidden,false);assert.equal(requests.length,1);
  panel.open=true;const pending=panel.ontoggle();assert.equal(requests.length,2);
  const menu=f.element("deviation-audit");menu.value="release";await menu.onchange();
  respond(followup);await pending;assert.equal(panel.hidden,true);assert.equal(table.hidden,true);
  menu.value="standard";await menu.onchange();panel.open=true;await panel.ontoggle();
  assert.equal(table.hidden,false);
  assert.match(f.element("deviation-jz-summary").textContent,/2 JZ variants, 1 closed.*0 failed and 1 remains open.*43 Black turns/);
  assert.deepEqual(f.element("deviation-jz-rows").children.map(tr=>tr.children.map(td=>td.textContent)),
    [["arrangement 0 · Interior 5","Closed","12","0"],["arrangement 1 · Interior 5","Open","31","2"]]);
  assert.equal(f.element("deviation-summary").textContent,standard);
  panel.open=false;await panel.ontoggle();panel.open=true;await panel.ontoggle();
  assert.equal(requests.filter(url=>url.includes("local-followup")).length,1);
});

test("setup inventory shows exclusive confinement categories separately from overlapping attack checks and tested outcomes",async t=>{
  const report=reportFixture();report.auditKind="white-queen-release";
  report.summary={blackMoves:300,endpoints:20,interiorConfigurations:11,safeInitialSquares:8,attackedInitialSquares:3,
    invariantValidInitialSetups:9,invariantInvalidInitialSetups:2,confinementValidInitialSetups:7,confinementInvalidInitialSetups:3,
    confinementContextInitialSetups:1,unexpandedInteriorContinuations:11};
  report.templates[0].coverage.setupInventory={configurations:4,confinementValidInitialSetups:2,confinementInvalidInitialSetups:1,confinementContextInitialSetups:1};
  const original=structuredClone(report),f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  const text=f.element("deviation-setup-inventory").textContent;
  assert.equal(f.element("deviation-setup-inventory").hidden,false);
  assert.match(text,/11 configurations.*8 initially unattacked, 3 attacked.*9 valid, 2 invalid/);
  assert.match(text,/Blue-entry and original-edge check: 7 valid, 3 violations, 1 requiring context/);
  assert.match(text,/11 continuations were not expanded.*checks overlap.*not a successful queen-release continuation/);
  assert.match(f.element("deviation-summary").textContent,/300 tested Black moves/);
  assert.ok(f.element("deviation-coverage").children.some(child=>/Initial setup inventory: 4 configurations.*2 valid, 1 violations, 1 requiring context/.test(child.textContent)));
  assert.deepEqual(report,original);
});

test("historical setup inventory does not invent zero confinement failures when those checks were not recorded",async t=>{
  const report=reportFixture();report.auditKind="white-queen-release";report.summary={interiorConfigurations:9,safeInitialSquares:9,attackedInitialSquares:0};
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.match(f.element("deviation-setup-inventory").textContent,/Current blue-entry and original-edge setup counts were not recorded/);
  assert.doesNotMatch(f.element("deviation-setup-inventory").textContent,/0 violations|9 valid/);
});

test("release menus distinguish search limits, missing context, input choices and unsupported policy with full totals",async t=>{
  const report=reportFixture();report.auditKind="white-queen-release";report.templates=[report.templates[0]];
  const template=report.templates[0];template.status="unsupported-policy";
  template.coverage={blackMoves:100,endpoints:60,inconclusive:3,unresolved:20,
    outcomesByStatus:{endpoint:60,inconclusive:3,"context-required":11,"choice-required":2,"unsupported-policy":4}};
  template.cases=[
    {id:"limit",status:"inconclusive",kind:"pending-frontier",witness:[]},
    {id:"context",status:"context-required",kind:"component-context-required",witness:[]},
    {id:"choice",status:"choice-required",kind:"authored-white-choice-required",witness:[]},
    {id:"unsupported",status:"unsupported-policy",kind:"unsupported-white-continuation",witness:[]},
  ];
  report.summary={blackMoves:100,endpoints:60,failures:0,inconclusive:3,unresolved:20,
    unresolvedByKind:{"pending-frontier":3,"component-context-required":11,"authored-white-choice-required":2,"unsupported-white-continuation":4}};
  const f=uiFixture(report,{search:"?report=release&status=unsupported-policy"});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-result").textContent,"Unsupported White continuation");
  assert.match(f.element("deviation-summary").textContent,/20 unresolved search stops/);
  assert.match(f.element("deviation-summary").textContent,/1 unsupported White continuations/);
  const menu=new Map(f.element("deviation-status-filter").children.map(item=>[item.value,item.textContent]));
  assert.equal(menu.get("inconclusive"),"Inconclusive (3 unresolved stops)");
  assert.equal(menu.get("context-required"),"Context required / expected exclusions (11 outcomes)");
  assert.equal(menu.get("choice-required"),"WHITE input choice required (2 outcomes)");
  assert.equal(menu.get("unsupported-policy"),"Unsupported White continuation (4 outcomes)");
});

test("confirmed components without a main-line stop are expected exclusions, while active context stops remain unresolved",async t=>{
  const report=reportFixture();report.auditKind="white-queen-release";
  const excluded=report.templates[1];excluded.contextExpected=true;excluded.arrangements=[];
  excluded.cases=[{id:"no-stop",status:"context-required",contextExpected:true,kind:"missing-state-queen-context",
    reason:"There is no main-line state-queen stop in this component.",witness:[]}];
  report.templates[0].cases[1].kind="component-context-required";
  const original=structuredClone(report),f=uiFixture(report,{search:"?report=release&status=context-required"});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-result").textContent,"Context required · expected (no main-line stop)");
  assert.equal(f.element("deviation-result").dataset.status,"context-expected");
  assert.match(f.element("deviation-summary").textContent,/0 require context · 1 expected exclusions \(no main-line stop\)/);
  assert.match(f.element("deviation-summary").textContent,/Retained witnesses: 2/);
  assert.match(f.element("deviation-summary").textContent,/1 additional component summary has no witness/);
  assert.match(f.element("deviation-step").textContent,/No standalone release sequence is expected here/);
  assert.ok(f.element("deviation-assumptions").children.some(row=>/neither a failed continuation nor a release pass/.test(row.textContent)));
  f.element("deviation-status-filter").value="inconclusive";f.element("deviation-status-filter").onchange();
  assert.equal(f.ui.current.item.kind,"component-context-required");
  assert.equal(f.element("deviation-result").textContent,"Inconclusive");
  assert.equal(f.element("deviation-result").dataset.status,"inconclusive");
  assert.deepEqual(report,original,"Presentation must preserve the saved evidence and its statuses");
});

test("a missing local arrangement alone does not turn a genuine context requirement into an expected exclusion",async t=>{
  const report=reportFixture();report.auditKind="white-queen-release";report.templates[1].arrangements=[];
  const f=uiFixture(report,{search:"?report=release&status=context-required"});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-result").textContent,"Context required");
  assert.equal(f.element("deviation-result").dataset.status,"context-required");
  assert.doesNotMatch(f.element("deviation-summary").textContent,/expected exclusions/);
  assert.doesNotMatch(f.element("deviation-step").textContent,/No standalone release sequence is expected/);
});

test("authored WHITE input choices display both named moves without choosing or relabeling them as no-stop exclusions",async t=>{
  const report=reportFixture();report.auditKind="white-queen-release";
  report.summary={endpoints:0,failures:0,inconclusive:1,unresolvedByKind:{"authored-white-choice-required":1}};
  const item=report.templates[0].cases[1];Object.assign(item,{kind:"authored-white-choice-required",contextExpected:true,
    reason:"Choose the authored WHITE input.",choices:[
      {from:[0,0],to:[0,2],piece:"queensW",captured:null,branch:"continue",label:"Finish this WHITE input."},
      {from:[0,0],to:[2,2],piece:"queensW",captured:null,branch:"repeat",label:"Add one more on the next traversal."},
    ],analysis:{stage:"authored-white-choice"}});
  const original=structuredClone(report),f=uiFixture(report,{search:"?report=release&status=inconclusive"});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-result").textContent,"WHITE input choice required");
  assert.equal(f.element("deviation-result").dataset.status,"choice-required");
  assert.equal(f.element("deviation-authored-choice").hidden,false);
  const choices=f.element("deviation-authored-choices").children.map(row=>row.textContent);
  assert.equal(choices.length,2);assert.match(choices[0],/Continue to the next state: White queens: \(0,0\).*\(0,2\)/);
  assert.match(choices[1],/Repeat this WHITE state: White queens: \(0,0\).*\(2,2\)/);
  assert.match(f.element("deviation-step").textContent,/Neither option has been played/);
  assert.equal(f.ui.replay.board.get("0,0"),"queensW");assert.equal(f.ui.replay.moves.length,0);
  assert.equal(f.element("deviation-unresolved").children[0].textContent,"WHITE input choices awaiting selection: 1");
  assert.doesNotMatch(f.element("deviation-title").textContent,/no main-line.*stop/);
  assert.deepEqual(report,original);assert.equal(item.status,"inconclusive");
  f.element("deviation-status-filter").value="failure";f.element("deviation-status-filter").onchange();
  assert.equal(f.element("deviation-authored-choice").hidden,true);assert.equal(f.element("deviation-authored-choices").children.length,0);
});

test("a guarded candidate prefix stays separate from the tested alternating witness",async t=>{
  const report=reportFixture();report.auditKind="white-queen-release";
  report.templates[0].arrangements=[{id:"open",candidateWhiteSequence:[{side:"W",from:[0,0],to:[0,1],piece:"queensW",captured:null}],
    candidateWhitePlan:{status:"supported-prefix",endpoint:null,scope:"Immediate captures are verified; later Black replies require separate testing."}}];
  const original=structuredClone(report),f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-candidate-plan").hidden,false);
  assert.match(f.element("deviation-candidate-note").textContent,/supported prefix only.*complete route.*unresolved/);
  assert.match(f.element("deviation-candidate-note").textContent,/Intervening Black moves are unspecified/);
  assert.equal(f.element("deviation-candidate-sequence").children.length,1);
  assert.equal(f.ui.replay.moves.length,4);assert.deepEqual(f.ui.replay.moves[0].from,[2,2]);
  assert.equal(f.ui.replay.board.get("0,0"),"queensW");assert.deepEqual(report,original);
});

test("every saved unresolved case remains selectable, and pending Black replies are clearly untested previews",async t=>{
  const report=reportFixture();report.auditKind="white-queen-release";
  report.retention={allUnresolved:true,allPendingPositions:true,successfulWitnesses:"representative"};
  const pending=report.templates[0].cases[1];pending.witness=[];pending.kind="pending-frontier";
  pending.attackers=[[2,2,"queensB"]];pending.pendingRepliesTested=false;
  pending.pendingBlackReplies=[{side:"B",from:[2,2],to:[2,1],piece:"queensB",captured:null},
    {side:"B",from:[2,2],to:[3,2],piece:"queensB",captured:null}];
  report.templates[0].cases.push({...structuredClone(pending),id:"another-frontier"});
  const before=structuredClone(report);let searches=0;
  const f=uiFixture(report,{search:"?report=release&status=inconclusive",pageClient:{cancel(){},request(){searches++;}}});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-case").children.length,2,"Equal kinds are not collapsed in the viewer");
  assert.match(f.element("deviation-count").textContent,/All recorded unresolved stops/);
  assert.equal(f.element("deviation-pending-move").children.length,2);
  f.element("deviation-pending-preview").onclick();
  assert.equal(f.ui.replay.board.get("2,1"),"queensB");assert.match(f.element("deviation-step").textContent,/Untested reply preview.*has not been evaluated/);
  f.element("deviation-pending-move").value="1";f.element("deviation-pending-move").onchange();
  assert.equal(f.ui.replay.board.get("2,2"),"queensB");
  f.element("deviation-pending-preview").onclick();assert.equal(f.ui.replay.board.get("3,2"),"queensB");
  f.element("deviation-record-next").onclick();assert.equal(f.ui.current.item.id,"another-frontier");
  assert.equal(f.ui.replay.board.get("2,2"),"queensB");assert.equal(f.element("deviation-record-next").disabled,true);
  f.element("deviation-record-back").onclick();assert.equal(f.ui.current.item.id,"limit");
  assert.equal(searches,0);assert.deepEqual(report,before,"Inspection cannot modify saved evidence");
});

test("a refused continuation shows its exact safety obstacle without adding an unsafe move to the witness",async t=>{
  const report=reportFixture();report.auditKind="white-queen-release";
  const item=report.templates[0].cases[1];item.analysis={stage:"release-safety",
    rejectedCandidate:{from:[22,11],to:[22,35],piece:"queensW",captured:null},
    violations:[{kind:"black-piece-can-reach-entrance",from:[20,13],to:[22,11],piece:"bishopsB"}]};
  const f=uiFixture(report,{search:"?report=release&status=inconclusive"});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-rejected").hidden,false);
  assert.match(f.element("deviation-rejected-move").textContent,/Rejected candidate, not played.*22,35/);
  assert.match(f.element("deviation-safety-obstacles").children[0].textContent,/Black bishop at \(20,13\).*entrance square \(22,11\)/);
  assert.equal(f.ui.replay.moves.length,0);assert.equal(f.element("deviation-play").disabled,true);
});

test("guardian rejection evidence labels both hypothetical moves without changing the played witness",async t=>{
  for(const nested of [false,true]){
    const rejection={rejectedCandidate:{from:[3,3],to:[4,4],piece:"pawnsW",captured:"bishopsB"},
      blackReply:{from:[3,4],to:[3,3],piece:"pawnsB",captured:null},
      violations:[{kind:"initially-immobile-black-piece-mobile",origin:[4,5],from:[4,5],to:[3,4],piece:"bishopsB"}]};
    const item={id:"declined-guardian",status:"context-required",kind:"component-context-required",guardianCaptureRejected:true,
      reason:"Further geometry is required; the offered guardian capture is unsafe.",
      witness:[{side:"B",from:[8,8],to:[8,7],piece:"pawnsB",captured:null}],
      analysis:nested?{stage:"assembly-context",guardianRejection:rejection}:{stage:"guardian-reply-safety",...rejection}};
    const report=reportFixture();report.auditKind="white-queen-release";
    report.templates=[{source:"transitions/test_guardian.txt",width:10,height:10,status:"context-required",
      pieces:[[3,3,"pawnsW"],[4,4,"bishopsB"],[3,4,"pawnsB"],[4,5,"bishopsB"],[8,8,"pawnsB"]],cases:[item]}];
    const before=structuredClone(report),f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
    assert.equal(f.element("deviation-rejected").hidden,false);
    assert.match(f.element("deviation-rejected-move").textContent,/Rejected guardian capture, not played.*Hypothetical Black reply/);
    assert.match(f.element("deviation-rejected-move").textContent,/Neither move was played.*not the displayed board/);
    assert.match(f.element("deviation-safety-obstacles").children[0].textContent,/Hypothetical result.*initially immobile Black bishop.*legal move to \(3,4\)/);
    assert.notEqual(f.element("deviation-result").textContent,"Counterexample");
    assert.equal(f.ui.replay.moves.length,1);f.element("deviation-next").onclick();
    assert.equal(f.ui.replay.board.get("8,7"),"pawnsB");assert.equal(f.ui.replay.board.get("3,3"),"pawnsW");
    assert.equal(f.ui.replay.board.get("4,4"),"bishopsB");assert.equal(f.ui.replay.board.get("3,4"),"pawnsB");
    assert.deepEqual(report,before);
  }
});

test("historical invariant metadata includes absent policy versions and the superseded hypothetical-edge criterion",async t=>{
  for(const version of [1,2,3,4,5,6,7]){
    const policyVersion=version===1?undefined:version>=5?6:5,report=reportFixture();report.invariants={version,originalBlackImmobility:true};
    if(version===7)report.invariants={...currentBlackComponentCriteriaMetadata(),version,originalBlackImmobility:true,interiors:{...currentBlackComponentCriteriaMetadata().interiors,partitionVersion:1}};
    if(version===6)report.invariants={...currentBlackComponentCriteriaMetadata(),version,originalBlackImmobility:true,interiors:{partitionVersion:1,criterion:"any-legal-target-in-another-original-interior-forbidden",ownership:"original-actor",registerQueens:"exempt"}};
    if(version===5){report.invariants={...currentBlackComponentCriteriaMetadata(),version,originalBlackImmobility:true};delete report.invariants.interiors;}
    if(version===3)Object.assign(report.invariants,{blueEntrances:{nonPawns:"actual-arrival-forbidden",pawns:"immediate-white-capture",registerQueens:"exempt"},
      componentEdges:{criterion:"legal-move-onto-or-beyond-original-edge",registerQueens:"exempt"}});
    if(policyVersion)report.whitePolicyVersion=policyVersion;
    const before=structuredClone(report),f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
    assert.equal(f.element("deviation-policy-note").hidden,false);
    assert.match(f.element("deviation-policy-note").textContent,/Historical evidence under.*recorded rules and collection, not every current criterion/);
    assert.match(f.element("deviation-policy-note").textContent,/Current geometry and exposure overlays do not rewrite/);
    assert.match(f.element("deviation-policy-note").textContent,/pocket boundaries apply to their recorded rules/);
    assert.doesNotMatch(f.element("deviation-policy-note").textContent,/undefined/);
    assert.equal(f.element("deviation-explorer").hidden,true,"Stale policy metadata must not trigger fresh probe paging");
    assert.equal(f.element("deviation-probe-load").disabled,true);
    assert.deepEqual(report,before);assert.equal(f.ui.current.item.id,"capture","Retained witnesses remain inspectable");
  }
});

test("current explicit confinement metadata keeps the standard report current and probe browsing available",async t=>{
  const report=reportFixture();report.whitePolicyVersion=WHITE_CAPTURE_POLICY_VERSION;report.invariants={...currentBlackComponentCriteriaMetadata(),originalBlackImmobility:true};
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-policy-note").hidden,true);assert.equal(f.element("deviation-explorer").hidden,false);
  assert.equal(f.element("deviation-probe-load").disabled,false);
});

test("White policy seven stays historical local-only evidence after unsafe classification changes",async t=>{
  const report=reportFixture();report.whitePolicyVersion=7;report.invariants={...currentBlackComponentCriteriaMetadata(),version:8,originalBlackImmobility:true,
    interiors:{...currentBlackComponentCriteriaMetadata().interiors,partitionVersion:2}};
  const before=structuredClone(report),f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-policy-note").hidden,false);
  assert.match(f.element("deviation-policy-note").textContent,/Register queens were absent from this local-only search.*recorded rules and collection/);
  assert.doesNotMatch(f.element("deviation-policy-note").textContent,/included register queens|queen-inclusive/);
  assert.equal(f.element("deviation-probe-load").disabled,true);assert.ok(f.ui.replay);assert.deepEqual(report,before);
});

test("partition-two policy-eight reports remain historical local-only evidence after the JZ bands split",async t=>{
  const report=reportFixture();report.whitePolicyVersion=8;report.invariants={...currentBlackComponentCriteriaMetadata(),version:8,originalBlackImmobility:true,
    interiors:{...currentBlackComponentCriteriaMetadata().interiors,partitionVersion:2}};
  const before=structuredClone(report),f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-policy-note").hidden,false);
  assert.match(f.element("deviation-policy-note").textContent,/Historical evidence.*partition 2.*Register queens were absent.*overlays do not rewrite/);
  assert.doesNotMatch(f.element("deviation-policy-note").textContent,/included register queens|queen-inclusive/);
  assert.equal(f.element("deviation-probe-load").disabled,true);assert.ok(f.ui.replay);assert.deepEqual(report,before);
});

test("historical HALT setup and Black-move violations retain the original report without rewriting its evidence",async t=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url))),halt=templates.find(item=>item.source==="state_caps/halt_state_top.txt");
  for(const phase of ["setup","black","terminal"]) {
    const setup=phase==="setup",terminal=phase==="terminal";
    const report=reportFixture(),item={id:"halt-rook-mobile",status:"failure",kind:"initially-immobile-black-piece-mobile",
      reason:"The original rook has gained a legal move.",witness:setup?[]:terminal?
        [{side:"W",from:[25,15],to:[25,19],piece:"queensW",captured:"kingsB"}]:[{side:"B",from:[25,19],to:[25,18],piece:"kingsB",captured:null}],
      ...(setup?{setup:[["25,19",null],["25,18","kingsB"]]}:terminal?{setup:[["25,15","queensW"]]}:{}),
      analysis:{stage:setup?"setup-invariants":terminal?"white-response-invariants":"black-response-invariants",
        violations:[{kind:"initially-immobile-black-piece-mobile",piece:"rooksB",origin:[25,20],from:[25,20],to:[25,19],destinations:[[25,19]]}]}};
    report.whitePolicyVersion=3;report.templates=[{...halt,status:"failure",cases:[item]}];const before=structuredClone(report);
    const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
    assert.equal(f.element("deviation-rejected").hidden,false);
    assert.match(f.element("deviation-policy-note").textContent,/Historical evidence under White policy v3.*recorded rules and collection/);
    assert.match(f.element("deviation-rejected-move").textContent,setup?/initial setup/:terminal?
      /geometric invariant failure on a terminal king-capture board; no later Black move is asserted/:/after the recorded Black move.*before White responds/);
    if(!terminal)assert.doesNotMatch(f.element("deviation-rejected-move").textContent,/terminal king-capture/);
    assert.doesNotMatch(f.element("deviation-rejected-move").textContent,/Rejected candidate/);
    assert.match(f.element("deviation-safety-obstacles").children[0].textContent,/initially immobile Black rook.*originally at \(25,20\).*now at \(25,20\).*legal move to \(25,19\)/);
    assert.equal(f.ui.replay.moves.length,setup?0:1);if(!setup)f.element("deviation-next").onclick();
    if(!terminal)assert.equal(f.ui.replay.board.get("25,18"),"kingsB");
    assert.equal(f.ui.replay.board.get("25,20"),"rooksB","The rook's geometric capture/move is not played by inspection");
    assert.equal(f.ui.replay.board.get("25,19"),terminal?"queensW":undefined);
    assert.equal(f.element("deviation-result").textContent,"Counterexample","Historical evidence retains its original result under the historical-policy notice");
    assert.deepEqual(report,before);
  }
});

test("standard rejected capture metadata shows the White capturer and Black defenders without replaying the proposal",async t=>{
  const report=reportFixture(),item={id:"defended-bishop",status:"failure",kind:"defended-gate-bishop-capture",reason:"Rejected defended gate-bishop capture.",
    witness:[{side:"B",from:[8,8],to:[8,7],piece:"pawnsB",captured:null}],
    proposedMove:{from:[3,3],to:[4,4],piece:"pawnsW",captured:"bishopsB"},proposedMovePlayed:false,
    analysis:{stage:"white-capture-invariants",violations:[{kind:"defended-gate-bishop-capture",from:[3,3],to:[4,4],origin:[4,4],
      piece:"pawnsW",captured:"bishopsB",defenders:[{from:[5,5],to:[4,4],piece:"pawnsB"}]}]}};
  report.templates=[{source:"transitions/test_gate.txt",pieces:[[3,3,"pawnsW"],[4,4,"bishopsB"],[5,5,"pawnsB"],[8,8,"pawnsB"]],status:"failure",cases:[item]}];
  const before=structuredClone(report),f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-rejected").hidden,false);
  assert.match(f.element("deviation-rejected-move").textContent,/Rejected candidate, not played.*White pawns.*\(3,3\).*\(4,4\)/);
  assert.match(f.element("deviation-safety-obstacles").children[0].textContent,/White pawn from \(3,3\).*defended gate bishop on \(4,4\).*Defenders after the capture: Black pawn at \(5,5\)/);
  assert.equal(f.ui.replay.moves.length,1);f.element("deviation-next").onclick();
  assert.equal(f.ui.replay.board.get("4,4"),"bishopsB");assert.equal(f.ui.replay.board.get("3,3"),"pawnsW");
  assert.deepEqual(report,before,"Normalizing the display must not rewrite saved metadata or witness moves");
});

test("historical blue-target diagnostics distinguish the unplayed bishop threat, occupied target and missing geometry",async t=>{
  for(const mode of ["threat","occupied","context"]){
    const report=reportFixture(),violation={kind:"gate-bishop-can-reach-entrance",piece:"bishopsB",origin:[2,2],from:[2,2],to:mode==="occupied"?[2,2]:[5,5],
      onEntrance:mode==="occupied",requiresAdjoiningGeometry:mode==="context",path:mode==="occupied"?[[2,2]]:[[2,2],[5,5]]};
    const item={id:mode,kind:violation.kind,status:mode==="context"?"context-required":"failure",reason:"Inspect blue access.",witness:[{side:"B",from:[3,3],to:[3,2],piece:"pawnsB",captured:null}],
      analysis:{stage:"black-response-invariants",violations:[violation]}};
    report.whitePolicyVersion=5;report.templates=[{source:"transitions/test_gate.txt",status:item.status,pieces:[[2,2,"bishopsB"],[3,3,"pawnsB"]],cases:[item]}];
    const before=structuredClone(report),f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
    const description=f.element("deviation-safety-obstacles").children[0].textContent;
    assert.match(description,/Original Black gate bishop from \(2,2\).*blue entrance square/);
    if(mode==="occupied"){assert.match(description,/occupies/);assert.doesNotMatch(description,/move was not played/);}
    else {assert.match(description,/Threat path: \(2,2\).*\(5,5\).*Black move was not played/);
      assert.match(f.element("deviation-rejected-move").textContent,mode==="context"?/needs adjoining geometry/:/before White responds.*not a played move/);}
    if(mode==="context")assert.match(description,/adjoining geometry is required/);
    f.element("deviation-next").onclick();assert.equal(f.ui.replay.board.get("2,2"),"bishopsB");assert.equal(f.ui.replay.board.get("5,5"),undefined);
    assert.equal(f.ui.replay.moves.length,1);assert.deepEqual(report,before);
  }
});

test("current blue diagnostics describe actual non-pawn entry and an uncaptured pawn after White",async t=>{
  for(const pawn of [false,true]){
    const report=reportFixture(),kind=pawn?"black-pawn-survived-entrance":"black-piece-on-entrance-ray",piece=pawn?"pawnsB":"bishopsB";
    const from=pawn?[3,4]:[2,2],to=[3,3],witness=[{side:"B",from,to,piece,captured:null}];
    if(pawn)witness.push({side:"W",from:[1,1],to:[1,2],piece:"queensW",captured:null});
    report.whitePolicyVersion=5;report.templates=[{source:"transitions/test_gate.txt",status:"failure",pieces:[[...from,piece],[1,1,"queensW"]],cases:[
      {id:kind,kind,status:"failure",witness,analysis:{stage:pawn?"white-response-invariants":"black-response-invariants",violations:[{kind,piece,origin:from,from:to,to,onEntrance:true}]}}
    ]}];
    const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
    const label=f.element("deviation-safety-obstacles").children[0].textContent;
    assert.match(label,pawn?/Black pawn.*remains on blue entrance square \(3,3\).*White's very next move/:/Black bishop.*actually occupies blue entrance square \(3,3\).*may not enter blue/);
    assert.doesNotMatch(label,/hypothetical|not played|Threat path/);
    while(f.ui.step<witness.length)f.ui.next();
    assert.equal(f.ui.replay.board.get("3,3"),piece);assert.equal(f.ui.replay.moves.length,pawn?2:1);
  }
});

test("HALT rook departures name the actual forbidden move and preserve the allowed pair",async t=>{
  const report=reportFixture(),move={side:"B",from:[25,20],to:[24,20],piece:"rooksB",captured:null};
  report.whitePolicyVersion=5;report.templates=[{source:"state_caps/halt_state_top.txt",status:"failure",pieces:[[25,20,"rooksB"]],cases:[
    {id:"rook-departure",status:"failure",kind:"halt-rook-left-shuffle",witness:[move],analysis:{stage:"black-response-invariants",violations:[
      {kind:"halt-rook-left-shuffle",origin:[25,20],from:[24,20],piece:"rooksB",move}]}},
  ]}];
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  const label=f.element("deviation-safety-obstacles").children[0].textContent;
  assert.match(label,/only between \(25,20\) and \(25,19\)/);assert.match(label,/recorded move \(25,20\).*\(24,20\).*later return/);
  assert.doesNotMatch(label,/not played|may not move/);
  f.element("deviation-next").onclick();assert.equal(f.ui.replay.board.get("24,20"),"rooksB");
});

test("historical component-edge diagnostics identify the superseded unplayed move",async t=>{
  for(const conditional of [false,true]){
    const report=reportFixture(),violation={kind:"black-piece-can-reach-component-boundary",from:[2,1],to:[2,0],origin:[2,2],piece:"pawnsB",
      owner:{source:"transitions/test_gate.txt",minX:0,maxX:4,minY:0,maxY:4},requiresAdjoiningGeometry:conditional};
    report.whitePolicyVersion=5;report.templates=[{source:"transitions/test_gate.txt",status:conditional?"context-required":"failure",pieces:[[2,2,"pawnsB"]],cases:[
      {id:"boundary-threat",kind:violation.kind,status:conditional?"context-required":"failure",witness:[{side:"B",from:[2,2],to:[2,1],piece:"pawnsB",captured:null}],analysis:{stage:"black-response-invariants",violations:[violation]}},
    ]}];
    const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
    const text=f.element("deviation-safety-obstacles").children[0].textContent;
    assert.match(text,/Black pawn at \(2,1\).*\(2,0\) on or beyond its original component edge/);
    assert.match(text,/x=0…4, y=0…4/);assert.match(text,/Black move was not played/);
    assert.doesNotMatch(text,/blue entrance/);assert.match(text,/hypothetical-edge criterion is superseded/);
    assert.match(f.element("deviation-rejected-move").textContent,conditional?/needs adjoining geometry/:/before White responds.*not a played move/);
    f.element("deviation-next").onclick();assert.equal(f.ui.replay.board.get("2,1"),"pawnsB");assert.equal(f.ui.replay.board.get("2,0"),undefined);
  }
});

test("current component-edge diagnostics describe the actual Black arrival and its original bounds",async t=>{
  const report=reportFixture(),move={side:"B",from:[2,1],to:[2,0],piece:"pawnsB",captured:null};
  report.whitePolicyVersion=5;report.templates=[{source:"transitions/test_gate.txt",status:"failure",pieces:[[2,1,"pawnsB"],[2,2,"queensW"]],cases:[
    {id:"edge-arrival",kind:"black-piece-reached-component-boundary",status:"failure",witness:[move],analysis:{stage:"black-response-invariants",violations:[
      {kind:"black-piece-reached-component-boundary",piece:"pawnsB",origin:[2,1],from:[2,0],to:[2,0],move,actualMovePlayed:true,
        owner:{source:"transitions/test_gate.txt",minX:0,maxX:4,minY:0,maxY:4}}
    ]}}
  ]}];
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  const text=f.element("deviation-safety-obstacles").children[0].textContent;
  assert.match(text,/actual move \(2,1\) to \(2,0\).*original component edge.*x=0\.\.4/);
  assert.match(text,/arrival fails before White responds.*later capture.*cannot erase/);
  assert.doesNotMatch(text,/not played|historical|unplayed/);
  assert.match(f.element("deviation-rejected-move").textContent,/after the recorded Black move.*before White responds/);
  f.ui.next();assert.equal(f.ui.replay.board.get("2,0"),"pawnsB");assert.equal(f.ui.replay.board.get("2,1"),undefined);
});

test("counterexample stops expose retired untested work without inflating tests or calling zero pending complete",async t=>{
  for(const release of [false,true]){
    const report=reportFixture();report.whitePolicyVersion=5;if(release)report.auditKind="white-queen-release";
    report.summary={blackMoves:10,failures:1,counterexampleStops:1,retiredPositionsAfterCounterexample:23,knownRepliesAfterCounterexample:49,
      ...(release?{endpoints:2,pendingPositions:0,inconclusive:0,unresolved:0}: {})};
    const component=report.templates[0];component.cases=[component.cases[0]];report.templates=[component];
    const phase={id:"open",blackMoves:10,failures:1,counterexampleStops:1,retiredPositionsAfterCounterexample:23,knownRepliesAfterCounterexample:49,searchComplete:false,
      ...(release?{endpoints:2,pendingPositions:0,inconclusive:0,unresolved:0}: {})};
    component.coverage={...phase,outcomesByStatus:{failure:1,continued:9},arrangementCoverage:[phase]};
    const before=structuredClone(report),f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
    const summary=f.element("deviation-summary").textContent,explanation=f.element("deviation-phase-result").textContent;
    assert.match(summary,release?/1 phase stopped after confirmed counterexamples/:/1 arrangement stopped after confirmed counterexamples/);
    for(const text of [summary,explanation]){
      assert.match(text,/23 queued positions were retired without examination; 49 already enumerated Black replies remain untested/);
      assert.match(text,/settled as a failure; retired work is neither a pass nor a tested outcome/);
      assert.match(text,/zero pending count does not establish a complete search/);
    }
    assert.match(f.element("deviation-status-filter").children[0].textContent,/10 tested Black moves/);
    assert.equal(f.element("deviation-phase-result").hidden,false);assert.deepEqual(report,before);
  }
});

test("compact pending cursors reconstruct every legal reply in stable order and reject inconsistent evidence",()=>{
  const entry={template:{bounds:{minX:0,minY:0,maxX:5,maxY:5},pieces:[[3,2,"pawnsB"],[1,2,"pawnsB"],[2,1,"pawnsW"]]},
    item:{witness:[],pendingBlackReplyCursor:{offset:1,total:4},pendingRepliesTested:false}};
  const moves=deviationPendingReplies(entry);
  assert.deepEqual(moves.map(move=>[move.from,move.to,move.captured]),[
    [[1,2],[2,1],"pawnsW"],[[3,2],[2,1],"pawnsW"],[[3,2],[3,1],null]]);
  entry.template.pieces.reverse();assert.deepEqual(deviationPendingReplies(entry),moves,"Piece insertion order cannot change the saved cursor");
  entry.item.pendingBlackReplyCursor.total=5;assert.throws(()=>deviationPendingReplies(entry),/does not match/);
});

test("large reports retain every unresolved record while rendering only one hundred selectors at a time",async t=>{
  const report=reportFixture();report.auditKind="white-queen-release";report.templates=report.templates.slice(0,1);
  report.templates[0].cases=Array.from({length:205},(_,i)=>({id:`stop-${i}`,status:"inconclusive",kind:"pending-frontier",witness:[]}));
  const f=uiFixture(report,{search:"?report=release&status=inconclusive"});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("deviation-case").children.length,100);assert.match(f.element("deviation-record-page").textContent,/1–100 of 205/);
  f.ui.select("0:99");f.element("deviation-record-next").onclick();assert.equal(f.ui.current.item.id,"stop-100");
  assert.match(f.element("deviation-record-page").textContent,/101–200/);
  f.element("deviation-record-page-next").onclick();assert.equal(f.ui.current.item.id,"stop-200");
  assert.equal(f.element("deviation-case").children.length,5);assert.equal(f.element("deviation-record-page-next").disabled,true);
  f.element("deviation-record-page-back").onclick();assert.equal(f.ui.current.item.id,"stop-100");
});

test("changing audit aborts obsolete loads and pages, clears the board and ignores late results",async t=>{
  const report=reportFixture();let resolveReport,resolvePage,oldSignal,cancelled=0;
  const pendingReport=new Promise(resolve=>{resolveReport=resolve;}),pendingPage=new Promise(resolve=>{resolvePage=resolve;});
  const f=uiFixture(report,{fetchReport:async(url,{signal})=>{
    if(url.includes("deep-audit")){oldSignal=signal;return pendingReport;}return report;
  },pageClient:{cancel(){cancelled++;},request:()=>pendingPage}});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  const page=f.element("deviation-probe-load").onclick(),before=cancelled;
  f.element("deviation-play").onclick();assert.equal(f.ui.step,1);
  f.element("deviation-audit").value="extended";const extended=f.element("deviation-audit").onchange();
  assert.ok(cancelled>before);assert.equal(f.ui.current,null);assert.equal(f.ui.replay,null);
  assert.equal(f.element("deviation-probe-load").disabled,true);assert.equal(f.element("deviation-download").hidden,true);
  f.element("deviation-audit").value="standard";await f.element("deviation-audit").onchange();
  assert.equal(oldSignal.aborted,true);
  resolveReport({...report,templates:[]});resolvePage({...report.templates[0],probes:[{id:"stale-page"}]});
  await Promise.all([extended,page]);
  assert.equal(f.ui.current.item.id,"capture");assert.equal(f.ui.step,0);
  assert.equal(f.element("deviation-download").href,"./data/black-deviation-audit.json");
  assert.equal(f.element("deviation-probe-load").disabled,false);
});

test("a failed selected report leaves no stale board or probe settings and remains reloadable",async t=>{
  let fail=true;
  const f=uiFixture(reportFixture(),{fetchReport:async url=>{
    if(fail&&url.includes("deep-audit"))throw new Error("Missing extended report");return reportFixture();
  }});t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("deviation-audit").value="extended";await f.element("deviation-audit").onchange();
  assert.equal(f.ui.current,null);assert.equal(f.element("deviation-probe-load").disabled,true);
  assert.match(f.element("deviation-summary").textContent,/Review unavailable: Missing extended report/);
  fail=false;await f.element("deviation-reload").onclick();assert.equal(f.ui.current.item.id,"capture");
});

test("summary separates overall component outcomes from retained witness statuses and empty summaries",async t=>{
  const report=reportFixture();report.summary={blackMoves:3108823,failures:22734,setupFailures:3};
  report.templates[0].cases.forEach(item=>item.status="failure");
  report.templates[1].cases=[];
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  const summary=f.element("deviation-summary").textContent;
  assert.ok(summary.includes(`${(3108823).toLocaleString()} tested Black moves`));
  assert.match(summary,/Local component outcomes: 1 failure · 0 inconclusive · 1 require context · 0 bounded passes/);
  assert.ok(summary.includes(`Recorded local failure outcomes: ${(22734).toLocaleString()}, including 3 invalid initial setups checked before any Black move`));
  assert.match(summary,/Retained witnesses: 2 — 2 counterexamples/);
  assert.match(summary,/1 additional component summary has no witness/);
  assert.doesNotMatch(summary,/Retained witnesses:.*requiring context/);
  assert.equal(f.element("deviation-case").children.length,2,"Components without examples stay in the summary and do not crowd the selectors");
  report.templates[0].status="inconclusive";report.templates[0].cases.forEach(item=>item.status="defended");
  report.summary.failures=0;delete report.summary.setupFailures;
  await f.element("deviation-reload").onclick();const older=f.element("deviation-summary").textContent;
  assert.match(older,/Local component outcomes: 0 failure · 1 inconclusive · 1 require context/);
  assert.match(older,/Recorded local failure outcomes: 0\. Retained witnesses: 2 — 2 capture responses/);
  assert.doesNotMatch(older,/invalid initial setups|undefined|NaN/);
});

test("stationary pawn review markers and their legend remain visible with region overlay disabled",async t=>{
  const report=reportFixture();report.templates[0].source="transitions/crossing.txt";
  report.templates[0].pieces.push([20,22,"pawnsW"]);report.templates[0].cases[0].witness=[];report.templates[0].cases[0].survivor=[20,22];
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.ok(f.ctx.fills.includes("#f478b655"));assert.equal(f.element("deviation-stationary-legend").hidden,false);
  f.ctx.fills=[];f.element("deviation-regions").checked=false;f.element("deviation-regions").onchange();
  assert.ok(f.ctx.fills.includes("#f478b655"));assert.equal(f.element("deviation-stationary-legend").hidden,false);
});

test("all stationary-pawn legends qualify the ordinary restriction with safe exposed defense",async()=>{
  const pages=await Promise.all(["black-deviation-review.html","black-deviation-sandbox.html","white-guardian-review.html"].map(file=>readFile(new URL(`../dist/${file}`,import.meta.url),"utf8")));
  for(const page of pages){assert.match(page,/Stationary pawn · ordinary captures excluded, except safe exposed defense/);assert.doesNotMatch(page,/Stationary pawn · never captures/);}
});

test("scenario pages show nonterminal probes and can return to the compact saved witnesses",async t=>{
  const report=reportFixture(),requests=[];
  report.templates[0].effectiveOptions={maxEdges:80000,maxNodes:12000,probeLimit:999,probeOffset:999};
  report.templates[0].arrangements=[{id:"seeded",setup:[],prefix:report.templates[0].cases[0].witness}];
  report.templates[0].contexts=[{id:"joined",pieces:[[0,0,"pawnsW"]]}];
  const f=uiFixture(report,{pageClient:{cancel(){},async request(parameters){
    requests.push(parameters);return {...report.templates[0],probes:[{
      id:"probe-50",probeIndex:50,status:"continued",kind:"pawn-continuation",reason:"Continue the pawn and queen moves.",witness:[]
    }]};
  }}});t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("deviation-probe-offset").value="51";
  await f.element("deviation-probe-load").onclick();
  assert.equal(requests[0].options.probeOffset,50);assert.equal(requests[0].options.probeLimit,50);
  assert.equal(requests[0].options.maxNodes,12000);assert.equal(requests[0].options.maxEdges,80000);
  assert.equal(requests[0].options.maxQueens,0,"The local-only report default remains available alongside row-specific search limits");
  assert.deepEqual(requests[0].arrangements,report.templates[0].arrangements,"Saved starting history is sent to the probe worker");
  assert.deepEqual(requests[0].contexts,report.templates[0].contexts);
  assert.equal(f.ui.current.item.id,"probe-50");assert.equal(f.element("deviation-result").textContent,"Continuation explored");
  assert.match(f.element("deviation-count").textContent,/1 of 1 probes/);
  f.element("deviation-retained").onclick();assert.equal(f.ui.current.item.id,"capture");
  assert.match(f.element("deviation-count").textContent,/4 of 4 retained/);
});

test("review UI filters records, steps real captures, and restores the starting board",async t=>{
  const f=uiFixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.ui.current.item.id,"capture");assert.equal(f.ui.step,0);
  f.ui.next();f.ui.next();assert.equal(f.ui.step,2);assert.equal(f.ui.replay.board.get("1,1"),"queensW");
  f.ui.previous();assert.equal(f.ui.replay.board.get("1,1"),"queensB");
  f.element("deviation-first").onclick();assert.equal(f.ui.step,0);assert.equal(f.ui.replay.board.get("0,0"),"queensW");
  assert.match(f.element("deviation-assumptions").children.map(child=>child.textContent).join(" "),/not asserted to be legal pass moves/);
  f.element("deviation-status-filter").value="inconclusive";f.element("deviation-status-filter").onchange();
  assert.equal(f.ui.current.item.id,"limit");assert.equal(f.element("deviation-next").disabled,true);
  assert.match(f.element("deviation-count").textContent,/1 of 4 retained/);
  f.element("deviation-search").value="absent";f.element("deviation-search").oninput();
  assert.equal(f.ui.current,null);assert.equal(f.element("deviation-play").disabled,true);
});

test("designated gate-guard pawn pushes have a deferred result without an immediate White capture",async t=>{
  const report=reportFixture();report.templates[0].cases.push({id:"gate-push",status:"deferred",kind:"gate-guard-pawn-push",
    pieces:[[2,3,"pawnsB"]],reason:"Respond when the state queen arrives; no immediate response is needed.",
    witness:[{side:"B",piece:"pawnsB",from:[2,3],to:[2,2],captured:null}]});
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("deviation-status-filter").value="deferred";f.element("deviation-status-filter").onchange();
  assert.equal(f.ui.current.item.id,"gate-push");
  assert.equal(f.element("deviation-result").textContent,"Deferred until state-queen arrival");
  assert.match(f.element("deviation-summary").textContent,/1 deferred until state-queen arrival/);
  assert.match(f.element("deviation-reason").textContent,/no immediate response/);
  f.ui.next();assert.equal(f.ui.replay.board.get("2,2"),"pawnsB");
  assert.equal(f.ui.step,1);assert.equal(f.element("deviation-next").disabled,true);
});

test("review exposes alternative White captures and guardian-policy dependence alongside a finding",async t=>{
  const report=reportFixture(),item=report.templates[0].cases[0];
  item.alternativeWhiteCapture={from:[0,0],piece:"queensW"};item.policyDependent=true;
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  const text=f.element("deviation-assumptions").children.map(child=>child.textContent).join(" ");
  assert.match(text,/alternative legal White capture.*\(0,0\)/);
  assert.match(text,/does not show that every White defense fails/);
  assert.equal(f.ui.step,0,"The alternative is explanatory evidence, not an inserted witness move");
});

test("changing review selection cancels witness playback and never advances the new record",async t=>{
  const f=uiFixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("deviation-play").onclick();assert.equal(f.ui.step,1);
  f.ui.select("0:1");assert.equal(f.ui.step,0);
  await new Promise(resolve=>setTimeout(resolve,800));
  assert.equal(f.ui.current.item.id,"limit");assert.equal(f.ui.step,0);
  assert.equal(f.element("deviation-play").textContent,"Play witness");
});

test("audit region overlays expose the reported masks without changing the witness, and mark its final survivor",async t=>{
  const f=uiFixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  const layers=deviationRegionLayers(f.ui.current);
  assert.deepEqual(layers.map(layer=>layer.id),["interior","entranceCorridors","allowedTransit"]);
  f.ctx.fills=[];f.element("deviation-regions").checked=true;f.element("deviation-regions").onchange();
  assert.ok(layers.every(layer=>f.ctx.fills.includes(layer.color)));
  assert.equal(f.element("deviation-region-legend").hidden,false);
  assert.match(f.element("deviation-regions-note").textContent,/test-envelope.*human interpretation/);
  f.ctx.fills=[];f.element("deviation-regions").checked=false;f.element("deviation-regions").onchange();
  assert.ok(layers.every(layer=>!f.ctx.fills.includes(layer.color)));
  assert.equal(f.ui.step,0);assert.equal(f.element("deviation-region-legend").hidden,true);
  for(let i=0;i<4;i++)f.ui.next();assert.ok(f.ctx.arcs.length>0,"The final reported Black survivor is ringed");
});

test("review UI exposes malformed retained evidence as an error and disables further playback",async t=>{
  const report=reportFixture();report.templates[0].cases[0].witness[0].captured="pawnsW";
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;f.ui.next();
  assert.match(f.element("deviation-step").textContent,/cannot be replayed.*does not match its capture/);
  assert.equal(f.element("deviation-next").disabled,true);assert.equal(f.element("deviation-play").disabled,true);
});

test("review page provides bounded-result wording and isolates coordinates from inspection text",async()=>{
  const html=await readFile(new URL("../dist/black-deviation-review.html",import.meta.url),"utf8");
  assert.match(html,/<h1>Black deviation review<\/h1>/);
  assert.match(html,/bounded pass means no counterexample was found within the recorded search limits/);
  assert.match(html,/id="deviation-coordinate"/);assert.match(html,/id="deviation-assumptions"/);
  assert.match(html,/id="deviation-status-filter"/);assert.match(html,/aria-live="polite"/);
  assert.match(html,/separate unresolved categories/);
  assert.match(html,/id="deviation-audit"/);assert.match(html,/Archived extended pipe crossings/);
  assert.match(html,/id="deviation-download"/);
});
