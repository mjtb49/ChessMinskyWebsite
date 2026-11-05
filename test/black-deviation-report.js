import {currentBlackComponentCriteriaMetadata,hasCurrentBlackComponentCriteria,LOCAL_AUDIT_ATTACKER_MODEL} from "../dist/black-component-criteria.js";
import test from "node:test";
import assert from "node:assert/strict";
import {blackDeviationMarkdown} from "../tools/render-black-deviation-report.js";
import {prepareAuditPublication} from "../tools/compact-audit-publication.js";

const rules=()=>({...currentBlackComponentCriteriaMetadata(),originalBlackImmobility:true,defendedGateBishopCaptureForbidden:true,checkedAfterEveryPly:true,
  transitionEntranceCaptureSquare:[13,24],haltKingShuffle:[[25,19],[25,18]],haltRookShuffle:[[25,20],[25,19]],blackInputCapture:{source:"state_blocks/black_input_gate.txt",to:[35,78],piece:"pawnsB"}});
function fixture(){
  const move={side:"B",piece:"pawnsB",from:[2,1],to:[2,0],captured:null};
  const failure={id:"edge-arrival",status:"failure",kind:"black-piece-reached-component-boundary",witness:[move],
    analysis:{violations:[{kind:"black-piece-reached-component-boundary",actualMovePlayed:true,move,owner:{minX:0,maxX:7,minY:0,maxY:7}}]}};
  const component={source:"state_blocks/example.txt",status:"failure",context:{required:false},coverage:{
    arrangements:4,blackMoves:1234,whiteReplies:111,failures:2,setupFailures:0,deferred:3,frontierRemaining:4,frontierDropped:6,
    searchComplete:false,continuationEdges:101,depthReached:7,
    outcomesByKind:{"black-piece-reached-component-boundary":2,"queen-entry-continues":1232}},
    cases:[failure,{...failure,id:"same-kind-second"},{id:"continued",status:"continued",kind:"queen-entry-continues",witness:[move]}]};
  return {report:{format:"minsky-black-deviation-audit/v3",attackerModel:{...LOCAL_AUDIT_ATTACKER_MODEL},whitePolicyVersion:6,invariants:rules(),
    options:{maxPlies:256,maxNodes:1024,maxEdges:20000,maxFrontier:25000,maxCases:8,workQuantum:16},
    summary:{templates:2,arrangements:4,blackMoves:1234,whiteReplies:111,whiteQuietReplies:2,failures:2,setupFailures:0,
      initialCandidatesTested:1000,initialLocalMovesTested:133,pawnMoves:50,pawnCaptures:8,statesExpanded:31,statesDeduplicated:9,
      frontierRemaining:4,frontierDropped:6,counterexampleStops:0,retiredPositionsAfterCounterexample:0,knownRepliesAfterCounterexample:0,
      statuses:{failure:1,excluded:1}},templates:[component,{source:"single_pieces/black_pawn.txt",status:"excluded",coverage:{},cases:[]}]},
    assembled:{summary:{templates:3,positions:2,cases:9,statuses:{"deferred-gate-guard":7,"continuation-required":2}}}};
}

test("current report separates probes, setup failures, representatives and one component table",()=>{
  const {report,assembled}=fixture(),markdown=blackDeviationMarkdown(report,assembled);
  assert.match(markdown,/Tested components \/ arrangements \| 1 \/ 4/);
  assert.match(markdown,/Black-turn probes \(piece moves and abstract passes\) \| 1,234/);
  assert.match(markdown,/Continuation probes \| 101/);
  assert.match(markdown,/Retained representative records \| 3/);
  assert.match(markdown,/White replies \/ authored quiet replies \| 111 \/ 2/);
  assert.equal(markdown.match(/^\| Component \|/gm)?.length,1);
  assert.doesNotMatch(markdown,/single_pieces\/black_pawn|same-kind-second|Standard probe coverage by component|Policy v[0-9]/);
  assert.match(markdown,/white-guardian-roles\.md#response-order/);
  assert.match(markdown,/black-deviations\.md#regions-and-square-labels/);
  assert.match(markdown,/status=failure&case=edge-arrival/);
  assert.match(markdown,/old, unsplit Interior 5.*historical pre-split evidence, not current-partition results/);
  assert.doesNotMatch(markdown,/current local-only JZ followup/);
});

test("all-probe accounting checks component totals and the global total",()=>{
  const {report}=fixture(),markdown=blackDeviationMarkdown(report);
  assert.match(markdown,/\x60black-piece-reached-component-boundary\x60 \| 2 \|/);
  assert.match(markdown,/\x60queen-entry-continues\x60 \| 1,232 \|/);
  assert.match(markdown,/\*\*Total\*\* \| \*\*1,234\*\*/);
  report.templates[0].coverage.outcomesByKind["queen-entry-continues"]++;
  assert.throws(()=>blackDeviationMarkdown(report),/every Black-move probe in state_blocks\/example/);
  report.templates[0].coverage.outcomesByKind["queen-entry-continues"]--;
  report.summary.blackMoves++;
  assert.throws(()=>blackDeviationMarkdown(report),/every Black-move probe in the saved summary/);
});

test("current JZ result wording counts pending setups from saved projections and names the three bands",()=>{
  const {report}=fixture(),row=report.templates[0];row.source="state_blocks/jz.txt";
  row.coverage.arrangementCoverage=[
    {id:"a5",originalArrangementId:"a",interiorAreaId:"state_blocks/jz.txt@0,0/interior-5",frontierRemaining:3},
    {id:"b5",originalArrangementId:"b",interiorAreaId:"state_blocks/jz.txt@0,0/interior-5",frontierRemaining:1},
    {id:"a7",originalArrangementId:"a",interiorAreaId:"state_blocks/jz.txt@0,0/interior-7",frontierRemaining:0},
    {id:"a8",originalArrangementId:"a",interiorAreaId:"state_blocks/jz.txt@0,0/interior-8",frontierRemaining:0}];
  const markdown=blackDeviationMarkdown(report);
  assert.match(markdown,/criteria version 9, White policy 6, interior partition version 3/);
  assert.match(markdown,/2 unresolved projected configurations from 2 original setups, all in central Interior 5 \(x=37\.\.65\)/);
  assert.match(markdown,/Interiors 7 \(x<=36\) and 8 \(x>=66\); neither has a pending frontier/);
  row.coverage.arrangementCoverage[2].frontierRemaining=2;
  assert.doesNotMatch(blackDeviationMarkdown(report),/all in central Interior 5/);
});

test("a matching larger JZ followup is separate from baseline totals and its unsplit history",()=>{
  const {report}=fixture(),followup={whitePolicyVersion:report.whitePolicyVersion,invariants:rules(),summary:{completedAttempts:16,closedVariants:1,remainingVariants:15,
    blackMoves:3484150,abstractBlackPasses:286534,failures:0,remainingInventoryPendingPositions:44488}};
  const markdown=blackDeviationMarkdown(report,null,null,null,followup);
  assert.match(markdown,/16 larger central-pocket attempts.*1 closed variant, 15 still inconclusive, 3,484,150 tested Black turns/);
  assert.match(markdown,/286,534 abstract passes and 0 local failures.*44,488 pending positions/);
  assert.match(markdown,/not counts added to this ordinary baseline.*older three unsplit-pocket attempts remain explicitly historical/);
  assert.match(markdown,/Black-turn probes \(piece moves and abstract passes\) \| 1,234/);
  followup.invariants.interiors.partitionVersion=2;
  assert.doesNotMatch(blackDeviationMarkdown(report,null,null,null,followup),/current local-only JZ followup/);
});

test("current report keeps failed exposed entrances separate from a successful local search",()=>{
  const {report}=fixture(),row=report.templates[0];row.status="bounded-no-counterexample";row.overallStatus="failure";
  row.entranceExposure={applicable:true,status:"failure",total:2,defended:1,failures:[{square:[3,4],defenderCount:2}]};
  report.summary.entranceExposure={failedComponents:1,failedEntrances:1};
  const markdown=blackDeviationMarkdown(report);
  assert.match(markdown,/bounded-no-counterexample \| failure \| failure/);
  assert.match(markdown,/independent exposed-entrance criterion fails in 1 components at 1 entrance squares/);
  assert.match(markdown,/completed local search does not cancel a failed entrance obligation/);
  assert.match(markdown,/Initial local-move probes/);assert.doesNotMatch(markdown,/Initial queen-entry|conditional queen deployments/);
});

test("compact report rendering restores shared fields and distinguishes original evidence hashes from sampled rows",()=>{
  const report=prepareAuditPublication(fixture().report);
  const before=structuredClone(report),markdown=blackDeviationMarkdown(report);
  assert.match(markdown,/Black-turn probes \(piece moves and abstract passes\) \| 1,234/);
  assert.match(markdown,/compact publication preserves exact recorded totals.*representative examples/);
  assert.match(markdown,/source hashes identify the unsampled full evidence.*not the shortened published rows/);
  assert.deepEqual(report,before);
});

test("missing, negative and fractional outcome counts cannot be published",()=>{
  for(const bad of [undefined,{"quiet-local-move":-1},{"quiet-local-move":1234.5}]){
    const {report}=fixture();report.templates[0].coverage.outcomesByKind=bad;
    assert.throws(()=>blackDeviationMarkdown(report),/Missing all-probe|Invalid outcome count/);
  }
});

test("opposing component errors cannot cancel out in the global outcome total",()=>{
  const {report}=fixture(),first=report.templates[0],second=structuredClone(first);
  second.source="state_blocks/other.txt";report.templates=[first,second];report.summary.blackMoves*=2;
  first.coverage.outcomesByKind["queen-entry-continues"]++;
  second.coverage.outcomesByKind["queen-entry-continues"]--;
  assert.throws(()=>blackDeviationMarkdown(report),/every Black-move probe in state_blocks\/example/);
});

test("publication requires complete current standard rule metadata",()=>{
  for(const change of [
    r=>r.format="minsky-black-deviation-audit/v1",
    r=>r.auditKind="white-queen-release",
    r=>r.whitePolicyVersion=5,
    r=>delete r.invariants.blueEntrances,
    r=>r.invariants.version=4,
    r=>r.invariants.version=5,
    r=>r.invariants.version=6,
    r=>delete r.invariants.interiors,
    r=>r.invariants.interiors.partitionVersion=0,
    r=>r.invariants.interiors.partitionVersion=1,
    r=>delete r.invariants.interiors.actualCrossing,
    r=>delete r.invariants.interiors.actualOccupancy,
    r=>r.invariants.interiors.criterion="actual-arrival-forbidden",
    r=>r.invariants.blueEntrances.exemptOriginalActors.pop(),
    r=>r.invariants.blueEntrances.exemptPawnSources.pop(),
    r=>r.invariants.componentEdges.pawnEdges="all",
    r=>r.invariants.componentEdges.criterion="legal-move-onto-or-beyond-original-edge",
    r=>r.invariants.blueEntrances.pawns="forbidden",
    r=>r.invariants.haltRookShuffle=[[25,20]],
    r=>r.invariants.checkedAfterEveryPly=false,
  ]){
    const {report}=fixture();change(report);const before=structuredClone(report);
    assert.throws(()=>blackDeviationMarkdown(report),/Current-rule standard audit metadata/);
    assert.deepEqual(report,before);
  }
});

test("representative failures are one per kind across components with contextual qualifications",()=>{
  const {report}=fixture(),first=report.templates[0],second=structuredClone(first);
  first.context.required=true;first.cases[0].contextId="joined";first.cases[0].alternativeWhiteCapture={};
  second.source="state_blocks/other.txt";second.cases[0].id="same-kind-other-component";
  report.templates=[first,second];report.summary.blackMoves*=2;
  const markdown=blackDeviationMarkdown(report);
  assert.match(markdown,/Requires assembly context/);assert.match(markdown,/Joined fixture; original component ownership retained/);
  assert.match(markdown,/An alternative White capture is recorded/);
  assert.doesNotMatch(markdown,/same-kind-second|same-kind-other-component/);
  assert.match(markdown,/counterexample does not exhaust alternative White responses/);
});

test("a rejected White candidate is not presented as the last played move",()=>{
  const {report}=fixture(),record=report.templates[0].cases[0];
  Object.assign(record,{kind:"defended-gate-bishop-capture",proposedMove:{piece:"pawnsW",from:[4,4],to:[5,5],captured:"bishopsB"},proposedMovePlayed:false});
  record.analysis={stage:"white-capture-invariants",violations:[]};
  const markdown=blackDeviationMarkdown(report);
  assert.match(markdown,/\x60edge-arrival\x60 \| Black pawnsB \(2,1\) -> \(2,0\) \| Rejected White candidate \(not played\): White pawnsW \(4,4\) -> \(5,5\)/);
  assert.doesNotMatch(markdown,/\x60edge-arrival\x60 \| White/);
});

test("a failure after White identifies that White move and labels a newly available Black move unplayed",()=>{
  const {report}=fixture(),record=report.templates[0].cases[0];
  record.kind="initially-immobile-black-piece-mobile";
  record.witness.push({side:"W",piece:"rooksW",from:[3,3],to:[3,4],captured:null});
  record.analysis={violations:[{kind:record.kind,piece:"bishopsB",from:[4,4],to:[5,5]}]};
  const markdown=blackDeviationMarkdown(report);
  assert.match(markdown,/\x60edge-arrival\x60 \| White rooksW \(3,3\) -> \(3,4\)/);
  assert.match(markdown,/Newly available move \(not played\): bishopsB \(4,4\) -> \(5,5\)/);
});

test("invalid setups have no fabricated move and do not inflate probe accounting",()=>{
  const {report}=fixture(),component=report.templates[0];
  report.summary.setupFailures=1;report.summary.failures=3;report.summary.setupFailuresByKind={"initially-immobile-black-piece-mobile":1};
  component.coverage.setupFailures=1;component.coverage.failures=3;
  component.cases.unshift({id:"invalid-setup",kind:"initially-immobile-black-piece-mobile",status:"failure",witness:[],
    analysis:{stage:"setup-invariants",violations:[]}});
  const markdown=blackDeviationMarkdown(report);
  assert.match(markdown,/Invalid setups \(not Black probes\) \| 1/);
  assert.match(markdown,/\x60invalid-setup\x60 \| None \(setup\) \| Invalid setup; no move played/);
  assert.match(markdown,/\*\*Total\*\* \| \*\*1,234\*\*/);
});

test("actual edge arrival retains original ownership without a hypothetical threat narrative",()=>{
  const {report}=fixture(),markdown=blackDeviationMarkdown(report);
  assert.match(markdown,/Actual edge arrival: Black pawnsB \(2,1\) -> \(2,0\)/);
  assert.match(markdown,/Original component x=0\.\.7, y=0\.\.7/);
  assert.doesNotMatch(markdown,/Unplayed boundary threat|hypothetical-edge|withdrawn|fixed-origin policy gap/);
});

test("deployments and abstract waits remain assumptions, not fabricated played moves",()=>{
  const {report}=fixture(),record=report.templates[0].cases[0];
  record.witness=[{side:"B",piece:"queensB",from:[-3,2],to:[1,2],deploy:true},{side:"W",kind:"wait"}];
  record.analysis={violations:[]};
  const markdown=blackDeviationMarkdown(report);
  assert.match(markdown,/None recorded; see setup\/deployment/);
  assert.match(markdown,/Exterior deployment assumption; Abstract White wait in witness/);
  assert.doesNotMatch(markdown,/\| Black queensB \(-3,2\) -> \(1,2\)/);
});

test("interior projections report abstract passes and hypothetical cross-area targets separately from played moves",()=>{
  const {report}=fixture(),component=report.templates[0],record=component.cases[0];
  report.options={...report.options,isolateInteriors:true,allowBlackPass:true};
  report.summary.abstractBlackPasses=12;report.summary.originalArrangements=2;report.summary.interiorProjections=4;
  record.interiorAreaId="source@0,0/interior-1";record.interiorScope={label:"Lower interior"};
  record.kind="black-piece-can-reach-other-interior";
  record.witness=[{side:"B",kind:"pass",pass:true,role:"abstract-black-pass"}];
  record.analysis={violations:[{kind:record.kind,piece:"bishopsB",from:[3,3],to:[4,4],
    fromArea:record.interiorAreaId,toArea:"source@0,0/interior-2",actualMovePlayed:false}]};
  component.coverage.outcomesByKind={...component.coverage.outcomesByKind,"abstract-black-pass":12,"queen-entry-continues":1220};
  const markdown=blackDeviationMarkdown(report);
  assert.match(markdown,/Abstract Black passes \| 12/);
  assert.match(markdown,/Original arrangements \/ interior projections \| 2 \/ 4/);
  assert.match(markdown,/Abstract Black pass in witness; a move elsewhere leaves this board unchanged/);
  assert.match(markdown,/Separate interior projection: Lower interior/);
  assert.match(markdown,/destination source@0,0\/interior-2; available target, not played/);
  assert.match(markdown,/\x60abstract-black-pass\x60 \| 12 \| Black spends a turn elsewhere/);
  assert.doesNotMatch(markdown,/unknown square/);
});

test("retirement is separate from actual tests and cannot make zero pending a complete search",()=>{
  const {report}=fixture();Object.assign(report.summary,{counterexampleStops:2,retiredPositionsAfterCounterexample:80,knownRepliesAfterCounterexample:21,frontierRemaining:0});
  const markdown=blackDeviationMarkdown(report);
  assert.match(markdown,/2 arrangements stopped after confirmed counterexamples/);
  assert.match(markdown,/80 queued positions were retired without examination; 21 already enumerated Black replies remain untested/);
  assert.match(markdown,/Retired work is neither a pass nor a tested outcome/);
  assert.match(markdown,/zero pending count does not establish a complete search/);
  assert.match(markdown,/Black-turn probes \(piece moves and abstract passes\) \| 1,234/);
});

test("assembled diagnostics disclose scope and missing current confinement declarations",()=>{
  const {report,assembled}=fixture(),boundaries={summary:{cases:56,sources:3,positions:5,statuses:{"illegal-in-assembly":56}}};
  const markdown=blackDeviationMarkdown(report,assembled,boundaries);
  assert.match(markdown,/continuation-required: 2; deferred-gate-guard: 7 \| No/);
  assert.match(markdown,/illegal-in-assembly: 56 \| No/);
  assert.match(markdown,/not additional standard probes or proofs over all Black interleavings/);
  assert.match(markdown,/without declared current confinement checks does not certify those criteria/);
  const absent=blackDeviationMarkdown(report);
  assert.match(absent,/Initial pawn moves \| - \| - \| Not supplied \| No/);
});

test("preserved archive has separate counts and no runnable resumption recipe",()=>{
  const {report,assembled}=fixture(),deep={summary:{templates:4,arrangements:6,blackMoves:9000,failures:0,frontierRemaining:100,frontierDropped:2},
    templates:[{continuation:{resumeCommand:"node tools/compile-black-deviation-audit.js --deep-pipes --resume-deep --max-edges 1600000"}}]};
  const before=structuredClone({report,assembled,deep}),markdown=blackDeviationMarkdown(report,assembled,null,deep);
  assert.match(markdown,/4 crossings, 6 arrangements, 9,000 Black probes and 0 failures/);
  assert.match(markdown,/100 pending and 2 omitted states/);
  assert.match(markdown,/inconclusive frontiers are archive limits, not a backlog/);
  assert.match(markdown,/Do not rerun, resume, deepen or reproduce.*explicit user request for extended pipe-crossing testing/);
  assert.match(markdown,/General test or report-refresh requests do not authorize it/);
  assert.match(markdown,/equivalent large-budget filtered runs and automated extended probe paging/);
  assert.doesNotMatch(markdown,/--resume-deep|1600000|Historical continuation command|\x60\x60\x60powershell/);
  assert.deepEqual({report,assembled,deep},before);
});
