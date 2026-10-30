import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {INTRUSION_AUDIT_FORMAT,intrusionEntries,filterIntrusionEntries,intrusionReplay,intrusionMoveText,
  intrusionStatusLabel,intrusionRegionLayers,setupBlackIntrusionReview} from "../dist/black-intrusion-review.js";

function reportFixture() {
  return {format:INTRUSION_AUDIT_FORMAT,options:{maxQueens:3,maxBlackMoves:4,maxNodes:100},
    scope:{meaning:"A bounded local search, not a global proof."},templates:[
      {source:"Transitions/Test gate.txt",bounds:{minX:0,minY:0,maxX:5,maxY:5},status:"failure",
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
      {source:"Misc/Test pipe.txt",bounds:{minX:0,minY:0,maxX:3,maxY:3},status:"context-required",
        context:{kind:"adjoining-pipe",required:true,notes:"The adjacent wall is outside this fixture."},
        pieces:[[0,0,"pawnsW"]],coverage:{states:1,truncations:["External route"]},cases:[
          {id:"context",status:"context-required",kind:"external-route",reason:"Requires adjoining pipe geometry.",witness:[]},
          {id:"bounded",status:"bounded-no-counterexample",kind:"bounded-search",reason:"No counterexample in this bounded case.",witness:[]},
        ]},
    ]};
}

test("intrusion filters distinguish bounded passes, counterexamples, inconclusive results, and context",()=>{
  const entries=intrusionEntries(reportFixture());
  assert.equal(entries.length,4);
  assert.deepEqual(filterIntrusionEntries(entries,{status:"failure"}).map(entry=>entry.item.id),["capture"]);
  assert.deepEqual(filterIntrusionEntries(entries,{status:"inconclusive",query:"closed"}).map(entry=>entry.item.id),["limit"]);
  assert.deepEqual(filterIntrusionEntries(entries,{context:"adjoining-pipe"}).map(entry=>entry.item.id),["context","bounded"]);
  assert.deepEqual(filterIntrusionEntries(entries,{template:"Transitions/Test gate.txt",query:"budget"}).map(entry=>entry.item.id),["limit"]);
  assert.equal(intrusionStatusLabel("bounded-no-counterexample"),"Bounded pass");
  assert.throws(()=>intrusionEntries({format:"other",templates:[]}),/not a supported/);
});

test("intrusion replay preserves audit JSON, applies inherited setups and captures, and marks waits and deployments",()=>{
  const report=reportFixture(),before=structuredClone(report),entry=intrusionEntries(report)[0];
  const start=intrusionReplay(entry);
  assert.equal(start.board.has("1,0"),false);assert.equal(start.board.get("2,2"),"queensB");
  const capture=intrusionReplay(entry,2);
  assert.equal(capture.board.get("1,1"),"queensW");assert.equal(capture.board.has("0,0"),false);
  const deployment=intrusionReplay(entry,3),wait=intrusionReplay(entry,4);
  assert.equal(deployment.board.get("3,0"),"queensB");assert.deepEqual(wait.board,deployment.board);
  assert.match(intrusionMoveText(wait.move),/White wait \(model assumption\)/);
  assert.match(intrusionMoveText(deployment.move),/exterior deployment \(model assumption\)/);
  assert.deepEqual(intrusionReplay(entry).board,start.board);assert.deepEqual(report,before);
});

test("recorded defended samples retain their component's unresolved overall status",()=>{
  const report=reportFixture();report.templates[0].cases[0].status="defended";
  const [entry]=filterIntrusionEntries(intrusionEntries(report),{status:"defended"});
  assert.equal(entry.item.id,"capture");assert.equal(entry.template.status,"failure");
  assert.equal(intrusionStatusLabel(entry.item.status),"Capture response");
});

test("joined context pieces participate in witness legality and missing context is rejected",()=>{
  const template={source:"Transitions/Test joined corridor",pieces:[[0,0,"bishopsB"]],
    contexts:[{id:"joined",pieces:[[0,0,"bishopsB"],[1,1,"pawnsB"]],parts:[]}]};
  const item={contextId:"joined",witness:[{side:"B",piece:"bishopsB",from:[0,0],to:[2,2],captured:null}]};
  const entry={template,item};
  assert.equal(intrusionReplay(entry).board.get("1,1"),"pawnsB");
  assert.throws(()=>intrusionReplay(entry,1),/not a legal local move/);
  item.setup=[["1,1",null]];assert.equal(intrusionReplay(entry,1).board.get("2,2"),"bishopsB");
  item.contextId="absent";assert.throws(()=>intrusionReplay(entry),/Missing adjoining context/);
});

test("malformed captures and blocked witness moves are rejected instead of silently animated",()=>{
  const entry=intrusionEntries(reportFixture())[0];
  entry.item.witness[1].captured=null;
  assert.throws(()=>intrusionReplay(entry,2),/does not match its capture/);
  entry.item.witness[1].captured="queensB";
  entry.item.pieces=[[0,0,"queensW"],[2,1,"pawnsW"]];
  entry.item.witness[0]={side:"B",piece:"queensB",from:[2,2],to:[2,0],captured:null};
  assert.throws(()=>intrusionReplay(entry,1),/not a legal local move/);
});

test("stationary pawn replay markers use translated source rules and do not transfer to replacement pawns",()=>{
  const template={source:"Transitions/Crossing.txt",pieces:[[20,22,"pawnsW"],[19,21,"pawnsW"],[20,25,"queensB"]]},item={witness:[
    {side:"B",piece:"queensB",from:[20,25],to:[20,22],captured:"pawnsW"},
    {side:"W",piece:"pawnsW",from:[19,21],to:[20,22],captured:"queensB"}]};
  assert.deepEqual([...intrusionReplay({template,item}).stationaryPawns],["20,22"]);
  const after=intrusionReplay({template,item},2);assert.equal(after.board.get("20,22"),"pawnsW");assert.equal(after.stationaryPawns.size,0);
  template.contexts=[{id:"joined",pieces:[[-21,-18,"pawnsW"]],parts:[{source:"Transitions/Transition Entrance-R.txt",offset:[-44,-30]}]}];
  assert.deepEqual([...intrusionReplay({template,item:{contextId:"joined",witness:[]}}).stationaryPawns],["-21,-18"]);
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
    if(!elements.has(id)){const item=make();item.value=id.endsWith("filter")?"all":id==="intrusion-view"?"local":"";elements.set(id,item);}
    return elements.get(id);
  };
  const doc={getElementById:element,createElement:make,defaultView:{devicePixelRatio:1,addEventListener(){},removeEventListener(){}}};
  const ui=setupBlackIntrusionReview({document:doc,fetchReport:async()=>report,loadImages:false,...overrides});
  return {ui,element,report,ctx};
}

test("audit selection loads only the chosen report, resets filters and downloads that report",async t=>{
  const standard=reportFixture(),extended=reportFixture(),urls=[];
  extended.templates=[{...extended.templates[1],source:"Misc/Extended crossing.txt"}];
  extended.templates[0].continuation={checkpoints:[{arrangementId:"seeded",file:".tmp/private-state.json",continuationEdges:75000,pendingStates:1000,droppedStates:12}]};
  const f=uiFixture(standard,{fetchReport:async url=>{urls.push(url);return url.includes("deep-audit")?extended:standard;}});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.deepEqual(urls,["./data/black-intrusion-audit.json"],"The extended report is not prefetched");
  f.element("intrusion-status-filter").value="failure";f.element("intrusion-search").value="old search";
  f.element("intrusion-audit").value="extended";await f.element("intrusion-audit").onchange();
  assert.equal(urls.length,2);assert.equal(f.ui.current.template.source,"Misc/Extended crossing.txt");
  assert.equal(f.element("intrusion-status-filter").value,"all");assert.equal(f.element("intrusion-search").value,"");
  assert.equal(f.element("intrusion-probe-offset").value,"1");assert.equal(f.element("intrusion-probe-component").children.length,1);
  assert.equal(f.element("intrusion-download").href,"./data/black-intrusion-deep-audit.json");
  assert.match(f.element("intrusion-summary").textContent,/1 components/);
  const coverage=f.element("intrusion-coverage").children.map(child=>child.textContent).join(" ");
  assert.match(coverage,/75000 continuation probes, 1000 pending states, 12 omitted states/);
  assert.doesNotMatch(coverage,/private-state/);
});

test("changing audit aborts obsolete loads and pages, clears the board and ignores late results",async t=>{
  const report=reportFixture();let resolveReport,resolvePage,oldSignal,cancelled=0;
  const pendingReport=new Promise(resolve=>{resolveReport=resolve;}),pendingPage=new Promise(resolve=>{resolvePage=resolve;});
  const f=uiFixture(report,{fetchReport:async(url,{signal})=>{
    if(url.includes("deep-audit")){oldSignal=signal;return pendingReport;}return report;
  },pageClient:{cancel(){cancelled++;},request:()=>pendingPage}});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  const page=f.element("intrusion-probe-load").onclick(),before=cancelled;
  f.element("intrusion-play").onclick();assert.equal(f.ui.step,1);
  f.element("intrusion-audit").value="extended";const extended=f.element("intrusion-audit").onchange();
  assert.ok(cancelled>before);assert.equal(f.ui.current,null);assert.equal(f.ui.replay,null);
  assert.equal(f.element("intrusion-probe-load").disabled,true);assert.equal(f.element("intrusion-download").hidden,true);
  f.element("intrusion-audit").value="standard";await f.element("intrusion-audit").onchange();
  assert.equal(oldSignal.aborted,true);
  resolveReport({...report,templates:[]});resolvePage({...report.templates[0],probes:[{id:"stale-page"}]});
  await Promise.all([extended,page]);
  assert.equal(f.ui.current.item.id,"capture");assert.equal(f.ui.step,0);
  assert.equal(f.element("intrusion-download").href,"./data/black-intrusion-audit.json");
  assert.equal(f.element("intrusion-probe-load").disabled,false);
});

test("a failed selected report leaves no stale board or probe settings and remains reloadable",async t=>{
  let fail=true;
  const f=uiFixture(reportFixture(),{fetchReport:async url=>{
    if(fail&&url.includes("deep-audit"))throw new Error("Missing extended report");return reportFixture();
  }});t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("intrusion-audit").value="extended";await f.element("intrusion-audit").onchange();
  assert.equal(f.ui.current,null);assert.equal(f.element("intrusion-probe-load").disabled,true);
  assert.match(f.element("intrusion-summary").textContent,/Audit unavailable: Missing extended report/);
  fail=false;await f.element("intrusion-reload").onclick();assert.equal(f.ui.current.item.id,"capture");
});

test("summary separates overall component outcomes from retained witness statuses and empty summaries",async t=>{
  const report=reportFixture();report.templates[0].status="inconclusive";
  report.templates[0].cases.forEach(item=>item.status="defended");
  report.templates[1].cases=[];
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  const summary=f.element("intrusion-summary").textContent;
  assert.match(summary,/Component outcomes: 0 failure · 1 inconclusive · 1 require context · 0 bounded passes/);
  assert.match(summary,/Retained witnesses: 2 — 2 capture responses/);
  assert.match(summary,/1 additional component summary has no witness/);
  assert.doesNotMatch(summary,/Retained witnesses:.*requiring context/);
  assert.equal(f.element("intrusion-case").children.length,3,"Summary records remain inspectable without inflating witness counts");
});

test("stationary pawn review markers and their legend remain visible with region overlay disabled",async t=>{
  const report=reportFixture();report.templates[0].source="Transitions/Crossing.txt";
  report.templates[0].pieces.push([20,22,"pawnsW"]);report.templates[0].cases[0].witness=[];report.templates[0].cases[0].survivor=[20,22];
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.ok(f.ctx.fills.includes("#f478b655"));assert.equal(f.element("intrusion-stationary-legend").hidden,false);
  f.ctx.fills=[];f.element("intrusion-regions").checked=false;f.element("intrusion-regions").onchange();
  assert.ok(f.ctx.fills.includes("#f478b655"));assert.equal(f.element("intrusion-stationary-legend").hidden,false);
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
  f.element("intrusion-probe-offset").value="51";
  await f.element("intrusion-probe-load").onclick();
  assert.equal(requests[0].options.probeOffset,50);assert.equal(requests[0].options.probeLimit,50);
  assert.equal(requests[0].options.maxNodes,12000);assert.equal(requests[0].options.maxEdges,80000);
  assert.equal(requests[0].options.maxQueens,3,"Report defaults remain available alongside row-specific search limits");
  assert.deepEqual(requests[0].arrangements,report.templates[0].arrangements,"Saved starting history is sent to the probe worker");
  assert.deepEqual(requests[0].contexts,report.templates[0].contexts);
  assert.equal(f.ui.current.item.id,"probe-50");assert.equal(f.element("intrusion-result").textContent,"Continuation explored");
  assert.match(f.element("intrusion-count").textContent,/1 of 1 probes/);
  f.element("intrusion-retained").onclick();assert.equal(f.ui.current.item.id,"capture");
  assert.match(f.element("intrusion-count").textContent,/4 of 4 retained/);
});

test("review UI filters records, steps real captures, and restores the starting board",async t=>{
  const f=uiFixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.ui.current.item.id,"capture");assert.equal(f.ui.step,0);
  f.ui.next();f.ui.next();assert.equal(f.ui.step,2);assert.equal(f.ui.replay.board.get("1,1"),"queensW");
  f.ui.previous();assert.equal(f.ui.replay.board.get("1,1"),"queensB");
  f.element("intrusion-first").onclick();assert.equal(f.ui.step,0);assert.equal(f.ui.replay.board.get("0,0"),"queensW");
  assert.match(f.element("intrusion-assumptions").children.map(child=>child.textContent).join(" "),/not asserted to be legal pass moves/);
  f.element("intrusion-status-filter").value="inconclusive";f.element("intrusion-status-filter").onchange();
  assert.equal(f.ui.current.item.id,"limit");assert.equal(f.element("intrusion-next").disabled,true);
  assert.match(f.element("intrusion-count").textContent,/1 of 4 retained/);
  f.element("intrusion-search").value="absent";f.element("intrusion-search").oninput();
  assert.equal(f.ui.current,null);assert.equal(f.element("intrusion-play").disabled,true);
});

test("designated gate-guard pawn pushes have a deferred result without an immediate White capture",async t=>{
  const report=reportFixture();report.templates[0].cases.push({id:"gate-push",status:"deferred",kind:"gate-guard-pawn-push",
    pieces:[[2,3,"pawnsB"]],reason:"Respond when the state queen arrives; no immediate response is needed.",
    witness:[{side:"B",piece:"pawnsB",from:[2,3],to:[2,2],captured:null}]});
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("intrusion-status-filter").value="deferred";f.element("intrusion-status-filter").onchange();
  assert.equal(f.ui.current.item.id,"gate-push");
  assert.equal(f.element("intrusion-result").textContent,"Deferred until state-queen arrival");
  assert.match(f.element("intrusion-summary").textContent,/1 deferred until state-queen arrival/);
  assert.match(f.element("intrusion-reason").textContent,/no immediate response/);
  f.ui.next();assert.equal(f.ui.replay.board.get("2,2"),"pawnsB");
  assert.equal(f.ui.step,1);assert.equal(f.element("intrusion-next").disabled,true);
});

test("review exposes alternative White captures and guardian-policy dependence alongside a finding",async t=>{
  const report=reportFixture(),item=report.templates[0].cases[0];
  item.alternativeWhiteCapture={from:[0,0],piece:"queensW"};item.policyDependent=true;
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;
  const text=f.element("intrusion-assumptions").children.map(child=>child.textContent).join(" ");
  assert.match(text,/alternative legal White capture.*\(0,0\)/);
  assert.match(text,/does not show that every White defense fails/);
  assert.equal(f.ui.step,0,"The alternative is explanatory evidence, not an inserted witness move");
});

test("changing review selection cancels witness playback and never advances the new record",async t=>{
  const f=uiFixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("intrusion-play").onclick();assert.equal(f.ui.step,1);
  f.ui.select("0:1");assert.equal(f.ui.step,0);
  await new Promise(resolve=>setTimeout(resolve,800));
  assert.equal(f.ui.current.item.id,"limit");assert.equal(f.ui.step,0);
  assert.equal(f.element("intrusion-play").textContent,"Play witness");
});

test("audit region overlays expose the reported masks without changing the witness, and mark its final survivor",async t=>{
  const f=uiFixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  const layers=intrusionRegionLayers(f.ui.current);
  assert.deepEqual(layers.map(layer=>layer.id),["interior","entranceCorridors","allowedTransit"]);
  f.ctx.fills=[];f.element("intrusion-regions").checked=true;f.element("intrusion-regions").onchange();
  assert.ok(layers.every(layer=>f.ctx.fills.includes(layer.color)));
  assert.equal(f.element("intrusion-region-legend").hidden,false);
  assert.match(f.element("intrusion-regions-note").textContent,/test-envelope.*human interpretation/);
  f.ctx.fills=[];f.element("intrusion-regions").checked=false;f.element("intrusion-regions").onchange();
  assert.ok(layers.every(layer=>!f.ctx.fills.includes(layer.color)));
  assert.equal(f.ui.step,0);assert.equal(f.element("intrusion-region-legend").hidden,true);
  for(let i=0;i<4;i++)f.ui.next();assert.ok(f.ctx.arcs.length>0,"The final reported Black survivor is ringed");
});

test("review UI exposes malformed retained evidence as an error and disables further playback",async t=>{
  const report=reportFixture();report.templates[0].cases[0].witness[0].captured="pawnsW";
  const f=uiFixture(report);t.after(()=>f.ui.destroy());await f.ui.ready;f.ui.next();
  assert.match(f.element("intrusion-step").textContent,/cannot be replayed.*does not match its capture/);
  assert.equal(f.element("intrusion-next").disabled,true);assert.equal(f.element("intrusion-play").disabled,true);
});

test("review page provides bounded-result wording and isolates coordinates from inspection text",async()=>{
  const html=await readFile(new URL("../dist/black-intrusion-review.html",import.meta.url),"utf8");
  assert.match(html,/bounded pass means no counterexample was found within the recorded search limits/);
  assert.match(html,/id="intrusion-coordinate"/);assert.match(html,/id="intrusion-assumptions"/);
  assert.match(html,/value="context-required"/);assert.match(html,/aria-live="polite"/);
  assert.match(html,/value="deferred"/);
  assert.match(html,/id="intrusion-audit"/);assert.match(html,/Extended pipe crossings/);
  assert.match(html,/id="intrusion-download"/);
});
