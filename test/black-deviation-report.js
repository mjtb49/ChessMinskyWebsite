import test from "node:test";
import assert from "node:assert/strict";
import {blackDeviationMarkdown} from "../tools/render-black-deviation-report.js";

function fixture() {
  const move={side:"B",piece:"pawnsB",from:[2,0],to:[2,-1]},failure={id:"pawn-exit",status:"failure",kind:"pawn-bottom-escape",witness:[move]};
  const component={source:"state_blocks/example.txt",status:"failure",context:{required:false},
    coverage:{failures:2,deferred:3,frontierRemaining:4,searchComplete:false,continuationEdges:101,depthReached:7},
    cases:[failure,{...failure,id:"same-kind-second"},{id:"blocked",status:"continued",kind:"pawn-blocked",witness:[move]}]};
  return {report:{format:"minsky-black-deviation-audit/v2",options:{maxPlies:256,maxNodes:1024,maxEdges:20000,maxFrontier:25000,maxCases:8,workQuantum:16},
    summary:{templates:2,arrangements:4,blackMoves:1234,whiteReplies:111,initialCandidatesTested:1000,initialLocalMovesTested:133,
      pawnMoves:50,pawnCaptures:8,pawnBlockedOutcomes:12,pawnBottomEscapes:2,statesExpanded:31,statesDeduplicated:9,frontierRemaining:4,frontierDropped:6,
      statuses:{failure:1,excluded:1}},templates:[component,{source:"single_pieces/black_pawn.txt",status:"excluded",coverage:{},cases:[]}]},
    assembled:{summary:{templates:3,positions:2,statuses:{"deferred-gate-guard":7,"continuation-required":2}}}};
}

test("v2 report separates tested components, graph probes and retained witnesses",()=>{
  const {report,assembled}=fixture(),markdown=blackDeviationMarkdown(report,assembled);
  assert.match(markdown,/\*\*1 tested components\*\*/);assert.match(markdown,/\*\*1,234 Black-move probes\*\*/);
  assert.match(markdown,/\*\*101 continuation probes\*\*/);assert.match(markdown,/\*\*3 representative witnesses\*\*/);
  assert.match(markdown,/\*\*2 surviving arrivals on the bottommost row\*\*/);assert.match(markdown,/\*\*12 blocked outcomes\*\*/);
  assert.match(markdown,/\*\*2 moves needing further continuation analysis\*\*/);
  assert.match(markdown,/An unrecaptured move or temporary blockage is not itself a pawn failure/);
  assert.match(markdown,/pages of 50 individual outcomes/);assert.match(markdown,/zero register queens/);
  assert.doesNotMatch(markdown,/single_pieces\/black_pawn|sacrifice sweeps|unrecapturable-black-pawn|immediate-recapture failures/);
});

test("failure rows retain witness IDs and qualifications without claiming all White responses were exhausted",()=>{
  const {report,assembled}=fixture(),component=report.templates[0];component.context.required=true;
  component.cases[0].manuscriptException="Crossing allowance";
  const markdown=blackDeviationMarkdown(report,assembled);
  assert.match(markdown,/\(2,0\) → \(2,-1\) \| `pawn-exit`/);
  assert.match(markdown,/Requires assembly context; Manuscript crossing allowance/);
  assert.doesNotMatch(markdown,/same-kind-second|No local White capture is available/);
  assert.match(markdown,/Alternative earlier White replies or assembled geometry can change the outcome/);
});

test("old immediate-pawn-failure reports must be regenerated before publishing results",()=>{
  const {report,assembled}=fixture();report.format="minsky-black-deviation-audit/v1";
  assert.throws(()=>blackDeviationMarkdown(report,assembled),/current v2 continuation criteria/);
});

test("HALT findings describe the actual queen and authored continuation rather than the obsolete missing-queen fixture",()=>{
  const {report,assembled}=fixture();report.templates[0].source="state_caps/halt_state_top.txt";
  report.templates[0].cases[0].stateQueenOrigin=[24,16];report.summary.whiteQuietReplies=2;
  const markdown=blackDeviationMarkdown(report,assembled);
  assert.match(markdown,/Actual HALT state queen and authored winning continuation included/);
  assert.match(markdown,/2 authored quiet HALT continuations/);
  assert.doesNotMatch(markdown,/winning-line arrangements omit|arrangement omits the state queen/);
  assert.match(markdown,/Their original identity, role, stationary exceptions and priority remain attached/);
  assert.match(markdown,/including HALT before and after state-queen arrival.*at most three register queens/);
});

test("boundary evidence distinguishes real assembled blockers from bounded follow-up claims",()=>{
  const {report,assembled}=fixture(),boundaries={summary:{cases:56,sources:3,positions:5,statuses:{"illegal-in-assembly":56},missingSources:[]}};
  const markdown=blackDeviationMarkdown(report,assembled,boundaries);
  assert.match(markdown,/56 placement\/witness combinations/);assert.match(markdown,/56 moves or histories invalid/);
  assert.match(markdown,/0 confirmed departures/);assert.match(markdown,/Black pawns belonging to the next connector or exit/);
  assert.match(markdown,/does not rule out another Black piece unlocking it/);
  assert.match(markdown,/\(26,51\).*\(76,51\).*both absent/);
});

test("reviewed Black-input findings disclose the earlier displaced-guardian reply only while it survives",()=>{
  const {report,assembled}=fixture(),component=report.templates[0];
  component.source="state_blocks/black_input_gate.txt";
  const witness=[
    {side:"W",piece:"queensW",from:[37,77],to:[36,78],captured:"pawnsB"},
    {side:"B",piece:"queensB",from:[35,48],to:[35,79],captured:"pawnsW"},
    {side:"W",kind:"wait"},
    {side:"B",piece:"queensB",from:[35,79],to:[34,79]},
  ];
  component.cases=[{id:"reviewed",status:"failure",kind:"surviving-interior-queen",witness}];
  let markdown=blackDeviationMarkdown(report,assembled);
  assert.match(markdown,/Earlier displaced-guardian capture is available; fixed-origin policy gap/);
  assert.match(markdown,/supported displaced-guardian regression/);
  assert.match(markdown,/not a construction counterexample/);
  witness.splice(1,0,{side:"B",piece:"pawnsB",from:[35,79],to:[36,78],captured:"queensW"});
  markdown=blackDeviationMarkdown(report,assembled);
  assert.doesNotMatch(markdown,/Earlier displaced-guardian capture|supported displaced-guardian regression/);
});

test("extended crossing results separate exhausted branches, pending frontier and seeded continuations",()=>{
  const {report,assembled}=fixture();
  const deep={options:{maxPlies:1024,maxNodes:50000,maxEdges:800000,maxFrontier:250000},summary:{templates:4,arrangements:6,blackMoves:9000,pawnMoves:123,pawnCaptures:12,
    permittedCrossingEntries:9,failures:0,pawnBottomEscapes:0,exhaustedClosedStates:17,frontierRemaining:100,frontierDropped:2},
    templates:[{source:"misc/pipe_r_leak.txt",coverage:{arrangementCoverage:[{id:"prior-interior-entry",seedBlackTurns:17,depthReached:115,continuationEdges:200000,
      exhaustedClosedStates:7,frontierRemaining:50,frontierDropped:0}]},continuation:{resumeCommand:"node tools/compile-black-deviation-audit.js --deep-pipes --resume-deep --max-edges 1600000"}}]};
  const markdown=blackDeviationMarkdown(report,assembled,null,deep);
  assert.match(markdown,/17 closed states with all register resources used/);assert.match(markdown,/100 pending states/);
  assert.match(markdown,/A closed branch does not certify the other branches/);assert.match(markdown,/conditional continuations of exact earlier lines/);
  assert.match(markdown,/--resume-deep --max-edges 1600000/);assert.match(markdown,/every intermediate Black move and White response/);
  assert.match(markdown,/original component's actual bottommost row/);
  assert.match(markdown,/archived one-off.*Do not rerun, resume, deepen, or reproduce/);
  assert.match(markdown,/General requests to run tests or refresh reports do not authorize/);
  assert.match(markdown,/Historical continuation command, retained for provenance only/);
  assert.match(markdown,/`--deep-pipes --check` performs the whole search again/);
  assert.doesNotMatch(markdown,/Resume the saved profile with a larger/);
});

test("outcome summaries account for every probe and reject inconsistent saved counts without running an audit",()=>{
  const {report,assembled}=fixture();
  report.templates[0].coverage.outcomesByKind={"pawn-bottom-escape":2,"queen-entry-continues":1232};
  const markdown=blackDeviationMarkdown(report,assembled);
  assert.match(markdown,/`pawn-bottom-escape` \| 2 \| Not recorded/);
  assert.match(markdown,/`queen-entry-continues` \| 1,232 \| Not recorded/);
  assert.match(markdown,/\*\*Total\*\* \| \*\*1,234\*\*/);
  assert.match(markdown,/Do not add these columns or earlier runs as independent scenarios/);
  report.templates[0].coverage.outcomesByKind["queen-entry-continues"]++;
  assert.throws(()=>blackDeviationMarkdown(report,assembled),/do not account for every Black-move probe/);
});

test("strict reports distinguish unplayed invalid setups from probe outcomes",()=>{
  const {report,assembled}=fixture();report.invariants={originalBlackImmobility:true};report.whitePolicyVersion=3;
  report.summary.setupFailures=1;report.summary.setupFailuresByKind={"initially-immobile-black-piece-mobile":1};
  report.templates[0].coverage.outcomesByKind={"pawn-bottom-escape":2,"queen-entry-continues":1232};
  const markdown=blackDeviationMarkdown(report,assembled);
  assert.match(markdown,/1 invalid initial arrangements/);
  assert.match(markdown,/setup records contain no played move/);
  assert.match(markdown,/Even one newly available move is a failure/);
  assert.match(markdown,/No HALT exception is granted/);
  assert.match(markdown,/\*\*Total\*\* \| \*\*1,234\*\*/);
});
