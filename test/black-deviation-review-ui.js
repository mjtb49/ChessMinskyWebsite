import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {DEVIATION_AUDIT_FORMAT,deviationEntries,filterDeviationEntries,deviationReplay,deviationMoveText,
  deviationStatusLabel,deviationRegionLayers,setupBlackDeviationReview,releasePhaseExplanation,deviationPendingReplies} from "../dist/black-deviation-review.js";

function reportFixture() {
  return {format:DEVIATION_AUDIT_FORMAT,options:{maxQueens:3,maxBlackMoves:4,maxNodes:100},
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
  const doc={getElementById:element,createElement:make,defaultView:{devicePixelRatio:1,addEventListener(){},removeEventListener(){}}};
  const ui=setupBlackDeviationReview({document:doc,fetchReport:async()=>report,loadImages:false,...overrides});
  return {ui,element,report,ctx};
}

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
  const archived=reportFixture(),current=reportFixture();archived.whitePolicyVersion=2;current.whitePolicyVersion=3;
  const original=structuredClone(archived);let requests=0;
  const f=uiFixture(archived,{search:"?report=extended",fetchReport:async url=>url.includes("deep-audit")?archived:current,
    pageClient:{cancel(){},request(){requests++;throw new Error("Historical evidence must not launch a fresh search");}}});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.match(f.element("deviation-summary").textContent,/Historical policy v2 results/);
  assert.equal(f.element("deviation-policy-note").hidden,false);
  assert.match(f.element("deviation-policy-note").textContent,/do not verify the current rule.*initially immobile.*defended gate bishops/);
  assert.equal(f.element("deviation-explorer").hidden,true);assert.equal(f.element("deviation-probe-load").disabled,true);
  await f.element("deviation-probe-load").onclick();assert.equal(requests,0);
  assert.equal(f.element("deviation-download").hidden,false);assert.deepEqual(archived,original);
  assert.ok(f.element("deviation-assumptions").children.some(item=>item.textContent.includes("Historical evidence")));
  f.element("deviation-audit").value="standard";await f.element("deviation-audit").onchange();
  assert.equal(f.element("deviation-policy-note").hidden,true);assert.equal(f.element("deviation-policy-note").textContent,"");
  assert.equal(f.element("deviation-probe-load").disabled,false);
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
  assert.match(f.element("deviation-summary").textContent,/Tested outcomes: 900 first non-state queen moves · 0 recorded counterexamples/);
  assert.deepEqual(f.element("deviation-unresolved").children.map(row=>row.textContent),["Pending positions at the search limit: 2","Continuation needs adjoining components: 6"]);
  assert.match(f.element("deviation-frequency").textContent,/Representative of 6.*Only this example/);
  assert.equal(f.element("deviation-reason-counts").children[0].textContent,"6: Adjoining crossing is absent.");
  assert.match(f.element("deviation-count").textContent,/representative examples.*every tested branch/);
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

test("actual HALT setup and Black-move violations show the original immobile rook without a rejected candidate",async t=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url))),halt=templates.find(item=>item.source==="state_caps/halt_state_top.txt");
  for(const phase of ["setup","black","terminal"]) {
    const setup=phase==="setup",terminal=phase==="terminal";
    const report=reportFixture(),item={id:"halt-rook-mobile",status:"failure",kind:"initially-immobile-black-piece-mobile",
      reason:"The original rook has gained a legal move.",witness:setup?[]:terminal?
        [{side:"W",from:[25,15],to:[25,19],piece:"queensW",captured:"kingsB"}]:[{side:"B",from:[25,19],to:[25,18],piece:"kingsB",captured:null}],
      ...(setup?{setup:[["25,19",null],["25,18","kingsB"]]}:terminal?{setup:[["25,15","queensW"]]}:{}),
      analysis:{stage:setup?"setup-invariants":terminal?"white-response-invariants":"black-response-invariants",
        violations:[{kind:"initially-immobile-black-piece-mobile",piece:"rooksB",origin:[25,20],from:[25,20],to:[25,19],destinations:[[25,19]]}]}};
    report.templates=[{...halt,status:"failure",cases:[item]}];const before=structuredClone(report);
    const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
    assert.equal(f.element("deviation-rejected").hidden,false);
    assert.match(f.element("deviation-rejected-move").textContent,setup?/initial setup/:terminal?
      /geometric invariant failure on a terminal king-capture board; no later Black move is asserted/:/after the recorded Black move.*before White responds/);
    if(!terminal)assert.doesNotMatch(f.element("deviation-rejected-move").textContent,/terminal king-capture/);
    assert.doesNotMatch(f.element("deviation-rejected-move").textContent,/Rejected candidate/);
    assert.match(f.element("deviation-safety-obstacles").children[0].textContent,/initially immobile Black rook.*originally at \(25,20\).*now at \(25,20\).*legal move to \(25,19\)/);
    assert.equal(f.ui.replay.moves.length,setup?0:1);if(!setup)f.element("deviation-next").onclick();
    if(!terminal)assert.equal(f.ui.replay.board.get("25,18"),"kingsB");
    assert.equal(f.ui.replay.board.get("25,20"),"rooksB","The rook's geometric capture/move is not played by inspection");
    assert.equal(f.ui.replay.board.get("25,19"),terminal?"queensW":undefined);
    assert.equal(f.element("deviation-result").textContent,"Counterexample","Terminal geometry retains the same failure criterion");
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
  assert.match(summary,/Component outcomes: 1 failure · 0 inconclusive · 1 require context · 0 bounded passes/);
  assert.ok(summary.includes(`Recorded failure outcomes: ${(22734).toLocaleString()}, including 3 invalid initial setups checked before any Black move`));
  assert.match(summary,/Retained witnesses: 2 — 2 counterexamples/);
  assert.match(summary,/1 additional component summary has no witness/);
  assert.doesNotMatch(summary,/Retained witnesses:.*requiring context/);
  assert.equal(f.element("deviation-case").children.length,3,"Summary records remain inspectable without inflating witness counts");
  report.templates[0].status="inconclusive";report.templates[0].cases.forEach(item=>item.status="defended");
  report.summary.failures=0;delete report.summary.setupFailures;
  await f.element("deviation-reload").onclick();const older=f.element("deviation-summary").textContent;
  assert.match(older,/Component outcomes: 0 failure · 1 inconclusive · 1 require context/);
  assert.match(older,/Recorded failure outcomes: 0\. Retained witnesses: 2 — 2 capture responses/);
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
  assert.equal(requests[0].options.maxQueens,3,"Report defaults remain available alongside row-specific search limits");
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
  assert.match(html,/value="context-required"/);assert.match(html,/aria-live="polite"/);
  assert.match(html,/value="deferred"/);
  assert.match(html,/id="deviation-audit"/);assert.match(html,/Archived extended pipe crossings/);
  assert.match(html,/id="deviation-download"/);
});
