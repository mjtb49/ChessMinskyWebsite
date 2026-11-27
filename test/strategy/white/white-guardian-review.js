import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {compileWhiteCapturePolicy} from "../../../src/strategy/white/white-strategy.js";
import {localAuditArrangements} from "../../../src/analysis/search/black-deviation-audit.js";
import {guardianArrangementPayload} from "../../../src/review/guardians/white-guardian-review-worker.js";
import {WhiteGuardianModel,guardianRoleName,guardianRuleName} from "../../../src/strategy/white/white-guardian-model.js";
import {setupWhiteGuardianReview,guardianWorkerClient} from "../../../src/review/guardians/white-guardian-review.js";

const template={source:"Fixture/Guardian.txt",width:12,height:12,pieces:[
  [1,1,"queensW"],[3,1,"pawnsW"],[6,1,"rooksB"],[2,0,"pawnsW"],
  [7,5,"rooksW"],[9,6,"bishopsW"],[9,9,"knightsW"],[1,9,"kingsW"]
]};
const payload=(input=template)=>({template:input,arrangement:{id:"initial",label:"Initial template"},pieces:input.pieces,policy:compileWhiteCapturePolicy(input)});
const keys=points=>points.map(at=>at.join(","));

test("guardian inspector separates current defended blockers from potential rays without changing the board",()=>{
  const data=payload(),before=JSON.stringify(data),model=new WhiteGuardianModel(data),board=[...model.board];
  model.setMode("current");
  assert.equal(model.actor.piece,"queensW");
  assert.ok(keys(model.squares()).includes("3,1"),"first friendly blocker is defended");
  assert.ok(!keys(model.squares()).includes("4,1"));
  model.setMode("potential");assert.ok(keys(model.squares()).includes("6,1"));
  model.inspect([3,1],{pick:"target"});assert.deepEqual(model.guardians,[0,1]);
  model.setMode("current");assert.deepEqual(model.guardians,[0,1]);
  model.inspect([6,1],{pick:"target"});assert.deepEqual(model.guardians,[]);
  model.setMode("potential");assert.deepEqual(model.guardians,[0]);
  assert.deepEqual([...model.board],board);assert.equal(JSON.stringify(data),before);
});

test("wall support exposes reserve layers and their blockers but never passes through a Black piece",()=>{
  const wall={source:"Fixture/Wall",width:10,height:4,pieces:[[1,1,"queensW"],[2,1,"queensW"],[3,1,"queensW"],
    [4,1,"pawnsW"],[6,1,"rooksB"],[7,1,"queensW"]]};
  const model=new WhiteGuardianModel(payload(wall));assert.equal(model.mode,"support");
  model.inspect([1,1]);assert.deepEqual(model.target,[1,1]);
  assert.ok(keys(model.squares()).includes("6,1"));assert.ok(!keys(model.squares()).includes("7,1"));
  assert.deepEqual(model.guardedPieces.map(({at,direct})=>({at,direct})),[
    {at:[2,1],direct:true},{at:[3,1],direct:false},{at:[4,1],direct:false}]);
  model.inspect([4,1]);assert.equal(model.actor.piece,"pawnsW");assert.deepEqual(model.target,[4,1]);
  const support=model.guardianDetails();assert.deepEqual(support.map(item=>model.actors[item.actorIndex].origin),[[1,1],[2,1],[3,1]]);
  assert.deepEqual(support[0].blockers.map(item=>item.at),[[2,1],[3,1]]);assert.equal(support[2].direct,true);
  model.setMode("current");assert.deepEqual(model.guardianDetails().map(item=>model.actors[item.actorIndex].origin),[[3,1]]);
  model.setMode("potential");assert.ok(model.guardianDetails().some(item=>model.actors[item.actorIndex].origin[0]===7));
});

test("every White actor can be selected and cycled, including other pieces and excluded state queen",()=>{
  const model=new WhiteGuardianModel(payload());
  model.setFilter("other");assert.equal(model.visibleActors.length,4);
  const start=model.selected;for(let i=0;i<4;i++)model.cycle(1);assert.equal(model.selected,start);
  assert.match(guardianRuleName(model.actor),/Ranks and files/);
  assert.equal(model.selectActor(-1),false);
  model.setFilter("pawnsW");assert.equal(model.visibleActors.length,2);
  model.inspect([9,9]);assert.equal(model.actor.piece,"knightsW");assert.equal(model.filter,"all");
  const startTemplate={source:"transitions/fifty_move_rule_gate_start.txt",width:32,height:32,pieces:[[4,26,"queensW"],[2,2,"pawnsW"]]};
  const excluded=new WhiteGuardianModel(payload(startTemplate));excluded.setFilter("excluded");
  assert.equal(excluded.actor.enabled,false);assert.equal(guardianRoleName(excluded.actor),"Mobile state queen");
  assert.deepEqual(excluded.squares(),[]);excluded.setMode("potential");assert.deepEqual(excluded.squares(),[]);
  excluded.inspect([5,26],{pick:"target"});assert.deepEqual(excluded.guardians,[]);
});

test("pawn coverage follows increasing Y and filter with no pieces is usable",()=>{
  const model=new WhiteGuardianModel(payload());model.selectActor(model.actorAt.get("3,1"));
  assert.deepEqual(model.squares(),[[2,2],[4,2]]);
  model.setFilter("excluded");assert.equal(model.actor,null);assert.equal(model.cycle(1),false);
  assert.deepEqual(model.squares(),[]);assert.equal(model.inspect([1.1,2]),false);
});

function fixture({windowOverrides={},...overrides}={}) {
  const elements=new Map();
  const ctx=new Proxy({fills:[],strokes:[],fillRect(){this.fills.push(this.fillStyle);},strokeRect(){this.strokes.push(this.strokeStyle);}}, {get:(object,key)=>object[key]??(()=>{})});
  const make=(tag="div")=>({tagName:tag.toUpperCase(),children:[],listeners:{},attributes:{},value:"",textContent:"",disabled:false,width:800,height:500,
    replaceChildren(...children){this.children=children;},append(...children){this.children.push(...children);},
    setAttribute(name,value){this.attributes[name]=value;},addEventListener(name,fn){this.listeners[name]=fn;},
    getContext:()=>ctx,getBoundingClientRect:()=>({width:800,height:500,left:0,top:0}),setPointerCapture(){}});
  const element=id=>{if(!elements.has(id))elements.set(id,make(id==="guardian-board"?"canvas":"div"));return elements.get(id);};
  const document=Object.assign(new EventTarget(),{getElementById:element,createElement:make,
    defaultView:{devicePixelRatio:1,addEventListener(){},removeEventListener(){},...windowOverrides}});
  const inventory=[{source:template.source,whitePieces:7,arrangements:[{id:"initial",label:"Initial template"},{id:"second",label:"Second arrangement"}]}];
  const ui=setupWhiteGuardianReview({document,loadImages:false,loadInventory:async()=>inventory,loadComponent:async()=>payload(),...overrides});
  return {ui,$:suffix=>element(`guardian-${suffix}`),ctx,document};
}

test("page camera keys pan, zoom and fit independently of guardian selection",async()=>{
  const {ui,document}=fixture();await ui.ready;
  const key=key=>document.dispatchEvent(Object.assign(new Event("keydown",{cancelable:true}),{key}));
  const fitted=ui.camera,actor=ui.model.actor;
  assert.equal(key("w"),false);assert.ok(ui.camera.y>fitted.y);
  assert.equal(key("d"),false);assert.ok(ui.camera.x>fitted.x);
  key("q");assert.ok(ui.camera.scale>fitted.scale);
  key("e");assert.equal(ui.camera.scale,fitted.scale);
  key("f");assert.deepEqual(ui.camera,fitted);
  assert.equal(ui.model.actor,actor);
  ui.destroy();
  assert.equal(key("a"),true);assert.deepEqual(ui.camera,fitted);
});

test("inspector controls expose role, target priority, mode and keyboard access",async()=>{
  const {ui,$,ctx}=fixture();await ui.ready;
  assert.match($("piece-title").textContent,/Queen \(1, 1\)/);
  assert.match($("squares").textContent,/\(3, 1\)/);
  assert.equal($("actor").children.length,7);assert.match($("board").attributes["aria-label"],/arrow keys pan/);
  assert.deepEqual($("filter").children.map(option=>option.value),["all","queensW","pawnsW","other"],"An empty excluded-piece filter is omitted");
  assert.deepEqual($("filter").children.map(option=>option.textContent),["All White pieces (7)","Queens (1)","Pawns (2)","Rooks, bishops, knights and kings (4)"],
    "Piece titles precede exact counts even in a narrow selector");
  $("x").value="3";$("y").value="1";$("search").onsubmit({preventDefault(){}});
  assert.equal($("target-list").children.length,2);assert.match($("target-note").textContent,/not legal White capture targets/);
  $("target-list").children[1].children[0].onclick();assert.equal(ui.model.actor.piece,"pawnsW");
  $("mode").value="potential";$("mode").onchange();assert.match($("target-note").textContent,/not necessarily a legal capture/);
  assert.match($("square-label").textContent,/after blockers vacate/);
  $("pick-target").onclick();assert.equal($("pick-target").attributes["aria-pressed"],"true");
  const before=ui.camera;$("board").listeners.keydown({key:"ArrowRight",preventDefault(){}});assert.ok(ui.camera.x>before.x);
  $("board").listeners.keydown({key:"n",preventDefault(){}});assert.equal(ui.model.actor.piece,"pawnsW");
  assert.ok(ctx.fills.includes("#78b7ca63"));
  ui.destroy();
});

test("guardian inspector can locate an empty restricted square and explain its fixed blockade",async t=>{
  const original=payload(),template={...original.template,width:16,pieces:[...original.template.pieces,
    [12,5,"bishopsB"],[11,4,"pawnsB"],[11,6,"pawnsB"],[13,4,"pawnsB"],[13,6,"pawnsB"]]};
  const f=fixture({loadComponent:async()=>({...original,template,pieces:template.pieces,policy:compileWhiteCapturePolicy(template)})});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  f.$("restrictions").checked=true;f.$("restrictions").onchange();
  const select=f.$("restriction-select");
  assert.ok(select.children.some(option=>option.value==="10,3"));
  select.value="10,3";select.onchange();assert.equal(f.ui.camera.x,10.5);assert.equal(f.ui.camera.y,3.5);
  assert.match(f.$("restriction-details").textContent,/Black pawn on \(11,4\).*Black bishop on \(12,5\)/);
  f.$("x").value="1";f.$("y").value="1";f.$("search").onsubmit({preventDefault(){}});
  assert.match(f.$("restriction-details").textContent,/no static restriction/);
});

test("guardian inspector shares optional area colors while preserving guard selection and occupancy",async t=>{
  const data=payload();data.regions={interiorAreas:[
    {id:"a",index:0,label:"Interior 1",runs:[[2,2,2]]},{id:"b",index:1,label:"Interior 2",runs:[[2,3,4]]}]};
  const {ui,$,ctx}=fixture({loadComponent:async()=>data});t.after(()=>ui.destroy());await ui.ready;
  const board=new Map(ui.model.board),selected=ui.model.selected;
  $("interiors").checked=true;$("interiors").onchange();
  assert.ok(ctx.fills.includes("#e9784077"));assert.ok(ctx.fills.includes("#b777d577"));
  assert.equal($("interior-legend").hidden,false);assert.equal($("interior-legend").children.length,2);
  ctx.fills=[];$("interiors").checked=false;$("interiors").onchange();
  assert.ok(!ctx.fills.includes("#b777d577"));assert.equal($("interior-legend").hidden,true);
  assert.deepEqual(ui.model.board,board);assert.equal(ui.model.selected,selected);
});

test("coordinate validation, empty component, and excluded actor remain explicit",async()=>{
  const {ui,$}=fixture();await ui.ready;
  $("x").value="";$("y").value="2";$("search").onsubmit({preventDefault(){}});assert.match($("status").textContent,/whole-number/);
  $("x").value="9007199254740991";$("search").onsubmit({preventDefault(){}});assert.match($("target-note").textContent,/Outside the finite guard drawing/);
  $("filter").value="excluded";$("filter").onchange();assert.equal($("actor").disabled,true);assert.match($("piece-title").textContent,/No White pieces/);
  ui.destroy();
  const empty=fixture({loadComponent:async()=>payload({...template,pieces:[]})});await empty.ui.ready;
  assert.equal(empty.ui.model.actors.length,0);assert.equal(empty.$("focus").disabled,true);empty.ui.destroy();
  // This role-only fixture deliberately omits START's walls and gate bishops.
  // Do not derive the real component's confinement partition from that crop.
  const state=fixture({loadComponent:async()=>({...payload({source:"transitions/fifty_move_rule_gate_start.txt",width:32,height:32,pieces:[[4,26,"queensW"]]}),
    regions:{interiorAreas:[]}})});await state.ui.ready;
  assert.deepEqual(state.$("filter").children.map(option=>option.value),["all","queensW","excluded"]);
  assert.match(state.$("enabled").textContent,/not a fixed capture guardian/);assert.equal(state.$("square-count").textContent,"0");
  assert.ok(state.ctx.fills.includes("#ff986638"));assert.ok(state.ctx.fills.includes("#ff9866"),"The selected excluded queen retains an orange corner badge");state.ui.destroy();
});

test("clicking a White piece shows its own guardians and supported pieces link to target inspection",async t=>{
  const {ui,$}=fixture();t.after(()=>ui.destroy());await ui.ready;
  ui.model.inspect([3,1]);ui.draw();assert.equal(ui.model.actor.piece,"pawnsW");assert.deepEqual(ui.model.target,[3,1]);
  $("actor").value="0";$("actor").onchange();assert.match($("defended-summary").textContent,/White pieces defended directly/);
  assert.ok($("defended-list").children.length>0);
  $("defended-list").children[0].children[0].onclick();assert.ok(ui.model.target);assert.ok($("target-list").children.length>0);
  const after=[...ui.model.target];$("target-list").children[0].children[0].onclick();assert.deepEqual(ui.model.target,after,"Choosing a guardian preserves the inspected target");
});

test("stationary pawns are colored and can be inspected as defended targets without capture coverage",async t=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url)));
  const crossing=templates.find(item=>item.source==="transitions/crossing.txt");
  const {ui,$,ctx}=fixture({loadComponent:async()=>payload(crossing)});t.after(()=>ui.destroy());await ui.ready;
  ui.model.inspect([20,22]);$("mode").value="support";$("mode").onchange();
  assert.equal(ui.model.actor.restriction,"never-capture");assert.deepEqual(ui.model.target,[20,22]);
  assert.deepEqual(ui.model.squares(),[]);assert.ok(ui.model.guardians.length>0);
  assert.ok(ctx.fills.includes("#f478b638"));assert.ok(ctx.strokes.includes("#f478b6"));
  assert.ok(ctx.fills.includes("#ff9866"),"Stationary pawns also carry the common excluded-actor badge");
  assert.match($("target").textContent,/White pawn/);assert.match($("enabled").textContent,/during ordinary guardian play/i);
  assert.match($("role").textContent,/ordinary captures excluded/);assert.match($("enabled").textContent,/ordinary-policy restriction; legal king captures and safe exposed-square defense/);
});

test("HALT inspector preserves the authored state queen as a separate actor rather than a wall guardian",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url)));
  const halt=templates.find(item=>item.source==="state_caps/halt_state_top.txt"),arrangements=localAuditArrangements(templates).arrangements.get(halt.source);
  const reached=arrangements.filter(item=>item.stateQueenOrigin);assert.ok(reached.length>0);
  for(const arrangement of reached) {
    const model=new WhiteGuardianModel(guardianArrangementPayload(halt,arrangement));
    model.inspect(arrangement.stateQueenOrigin);assert.equal(model.actor.role,"state-queen");assert.equal(model.actor.enabled,false);
    assert.equal(model.board.get(arrangement.stateQueenOrigin.join(",")),"queensW");assert.deepEqual(model.squares(),[]);
  }
});

test("outside target queries retain unbounded current and potential guardian rules while drawings stay finite",async()=>{
  const {ui,$}=fixture();await ui.ready;
  $("x").value="-100";$("y").value="1";$("search").onsubmit({preventDefault(){}});
  assert.deepEqual(ui.model.guardians,[0]);assert.equal($("target-list").children.length,1);
  assert.match($("target-note").textContent,/still follows the full capture rules/);
  assert.ok(!keys(ui.model.squares()).includes("-100,1"),"only the overlay is clipped");
  $("mode").value="potential";$("mode").onchange();assert.deepEqual(ui.model.guardians,[0]);
  assert.match($("target-note").textContent,/not necessarily a legal capture/);ui.destroy();
});

test("slow arrangement responses cannot replace a newer selection and failures clear the view",async()=>{
  let call=0,oldResolve;
  const {ui,$}=fixture({loadComponent:async({arrangementId})=>{
    call++;if(call===1)return payload();if(call===2)return new Promise(resolve=>oldResolve=resolve);
    if(call===4)throw new Error("Arrangement failed.");
    const data=payload({...template,pieces:[[6,6,"queensW"]]});data.arrangement={id:arrangementId,label:"Latest arrangement"};return data;
  }});
  await ui.ready;$("arrangement").value="second";const stale=ui.chooseComponent();
  $("arrangement").value="initial";await ui.chooseComponent();oldResolve(payload());await stale;
  assert.deepEqual(ui.model.actor.origin,[6,6]);assert.equal($("arrangement-note").textContent,"Latest arrangement");
  await ui.chooseComponent();assert.equal(ui.model,null);assert.equal($("actor").disabled,true);assert.equal($("status").textContent,"Arrangement failed.");ui.destroy();
});

test("pointer selection inspects targets but dragging only pans",async()=>{
  const {ui,$}=fixture();await ui.ready;$("pick-target").onclick();
  const events=$("board").listeners,before=[...ui.model.board];
  events.pointerdown({pointerId:1,button:0,clientX:400,clientY:250});
  events.pointerup({pointerId:1,clientX:400,clientY:250});assert.ok(ui.model.target);
  const target=[...ui.model.target];
  events.pointerdown({pointerId:2,button:0,clientX:400,clientY:250});
  events.pointermove({pointerId:2,clientX:440,clientY:270});
  events.pointerup({pointerId:2,clientX:440,clientY:270});
  assert.deepEqual(ui.model.target,target);assert.deepEqual([...ui.model.board],before);assert.match($("coordinate").textContent,/\(.*\)/);ui.destroy();
});

test("guardian pan and zoom share one frame without per-motion layout reads and reuse guard coverage",async t=>{
  const pending=new Map();let nextFrame=0,paints=0,layouts=0;
  const f=fixture({windowOverrides:{requestAnimationFrame:callback=>{pending.set(++nextFrame,callback);return nextFrame;},
    cancelAnimationFrame:id=>pending.delete(id)}});
  t.after(()=>f.ui.destroy());
  const board=f.$("board");board.getBoundingClientRect=()=>{layouts++;return {width:800,height:500,left:0,top:0};};
  f.ctx.setTransform=()=>{paints++;};
  const flush=()=>{const callbacks=[...pending.values()];pending.clear();for(const callback of callbacks)callback();};
  await f.ui.ready;assert.equal(pending.size,1);flush();
  const originalSquares=f.ui.model.squares.bind(f.ui.model);let coverageReads=0;
  f.ui.model.squares=(...args)=>{coverageReads++;return originalSquares(...args);};
  const initialCamera=f.ui.camera,initialPaints=paints,beforeLayouts=layouts;
  board.listeners.pointerdown({pointerId:1,button:0,clientX:400,clientY:250});
  for(let i=1;i<=100;i++)board.listeners.pointermove({pointerId:1,clientX:400+i,clientY:250+i/2});
  board.listeners.pointerup({pointerId:1,clientX:500,clientY:300});
  for(let i=0;i<100;i++)board.listeners.wheel({deltaY:-1,clientX:500,clientY:300,preventDefault(){}});
  assert.equal(pending.size,1,"All input events share the next animation frame");
  assert.equal(paints,initialPaints,"Input handlers do not paint synchronously");
  assert.ok(f.ui.camera.scale>initialCamera.scale);
  assert.equal(layouts-beforeLayouts,2,"Only pointerdown and pointerup refresh layout across all 200 motion events");
  flush();
  assert.equal(paints,initialPaints+1);assert.equal(layouts-beforeLayouts,2,"Painting reuses the input burst's measurement");
  assert.equal(coverageReads,0,"Camera changes do not rebuild guarded-square sets");
  assert.match(f.$("coordinate").textContent,/\(.*\)/);
  f.ui.model.setMode("potential");f.ui.draw();flush();assert.ok(coverageReads>0,"A different coverage mode invalidates the cache");
  f.ui.draw();assert.equal(pending.size,1);f.ui.destroy();assert.equal(pending.size,0,"Destroy cancels an outstanding redraw");
});

test("held keyboard and wheel zoom retain the grabbed world point through the next drag, then keyboard zoom returns to center",async t=>{
  const f=fixture();await f.ui.ready;t.after(()=>f.ui.destroy());
  const board=f.$("board"),id=2;
  board.getBoundingClientRect=()=>({left:41,top:20,width:800,height:500});
  const mouse=(x,y)=>({clientX:x+41,clientY:y+20,button:0,pointerId:id});
  const world=(x,y)=>{const c=f.ui.camera;return [c.x+(x-400)/c.scale,c.y-(y-250)/c.scale];};
  const close=(a,b)=>a.every((n,i)=>Math.abs(n-b[i])<1e-8);
  const key=key=>f.document.dispatchEvent(Object.assign(new Event("keydown",{cancelable:true}),{key}));
  board.listeners.pointerdown(mouse(600,100));const anchor=world(600,100);
  key("q");assert.ok(close(world(600,100),anchor));
  board.listeners.pointermove(mouse(635,120));assert.ok(close(world(635,120),anchor));
  board.listeners.wheel({...mouse(635,120),deltaY:-30,preventDefault(){}});key("e");
  assert.ok(close(world(635,120),anchor));
  board.listeners.pointermove(mouse(648,133));assert.ok(close(world(648,133),anchor));
  board.listeners.pointerup(mouse(648,133));const c=f.ui.camera;key("q");
  assert.equal(f.ui.camera.x,c.x);assert.equal(f.ui.camera.y,c.y);
});

test("guardian clicks use resized canvas dimensions even before its pending frame",async t=>{
  const pending=[];const f=fixture({windowOverrides:{requestAnimationFrame:callback=>(pending.push(callback),pending.length),cancelAnimationFrame(){}}});
  t.after(()=>f.ui.destroy());await f.ui.ready;while(pending.length)pending.shift()();
  f.$("pick-target").onclick();
  const board=f.$("board"),camera=f.ui.camera;
  let rect={width:800,height:500,left:0,top:0};board.getBoundingClientRect=()=>rect;
  f.ui.draw();
  const event={pointerId:1,button:0,clientX:610,clientY:370};
  board.listeners.pointerdown(event);rect={width:1200,height:700,left:10,top:20};board.listeners.pointerup(event);
  assert.deepEqual(f.ui.model.target,[Math.floor(camera.x),Math.floor(camera.y)]);
});

test("exposed targets show five numbered defenders and piece selection shows only its assigned exposed targets",async t=>{
  const defenders=template.pieces.filter(([, ,piece])=>piece.endsWith("W")).slice(0,5).map(([x,y,piece],index)=>({from:[x,y],piece,index:index+1}));
  const analysis={exposed:new Set(["4,4","5,4","6,4"]),defenses:new Map([["4,4",{square:[4,4],complete:true,classification:"defended",defenders}],
    ["5,4",{square:[5,4],complete:false,classification:"unsafe",defenders:[],reason:"no-five-safe-defender-chain",geometricDefenderCount:5,safety:{geometricChainRejected:true,reply:{from:[6,5],to:[6,4]}}}],
    ["6,4",{square:[6,4],complete:false,classification:"vulnerable",defenders:[],geometricDefenderCount:0}]]),
    defendedByPiece:new Map(defenders.map(d=>[d.from.join(","),new Set(["4,4"])]))};
  let calls=0;const f=fixture({analyzeExposed:()=>{calls++;return analysis;}}),labels=[];t.after(()=>f.ui.destroy());await f.ui.ready;
  f.ctx.fillText=text=>labels.push(text);f.$("exposed").checked=true;f.$("exposed").onchange();
  f.$("mode").value="exposed";f.$("mode").onchange();f.$("x").value="4";f.$("y").value="4";f.$("search").onsubmit({preventDefault(){}});
  assert.equal(calls,1);assert.equal(f.$("target-list").children.length,5);
  assert.deepEqual(f.$("target-list").children.map(li=>li.children[0].textContent),defenders.map(d=>`${guardianPieceNameForTest(d.piece)} (${d.from[0]}, ${d.from[1]})`));
  assert.ok(["1","2","3","4","5"].every(label=>labels.includes(label)),"The same ordering is numbered on the board");
  f.$("target-list").children[2].children[0].onclick();assert.deepEqual(f.ui.model.squares(),[[4,4]]);
  assert.equal(f.$("defended-list").children.length,1);assert.match(f.$("square-label").textContent,/exposed squares assigned/);
  labels.length=0;f.$("x").value="5";f.$("search").onsubmit({preventDefault(){}});assert.match(f.$("target").textContent,/unsafe; Black-queen captures forbidden/);
  assert.match(f.$("target-note").textContent,/would free an originally immobile Black piece.*Hypothetical Black reply.*has not been played/);
  assert.equal(f.$("target-list").children.length,0);assert.deepEqual(f.ui.model.guardians,[]);
  assert.equal(labels.some(label=>/^[1-6]$/.test(String(label))),false,"A zero-safe-defender target draws no fabricated numbered defender badges");
  const record=analysis.defenses.get("5,4");record.complete=true;record.unsafeInOriginalPosition=true;record.currentClassification="defended";record.defenders=defenders;
  labels.length=0;f.$("search").onsubmit({preventDefault(){}});
  assert.equal(f.$("target-list").children.length,0);assert.deepEqual(f.ui.model.guardians,[]);
  assert.equal(labels.some(label=>/^[1-6]$/.test(String(label))),false,"Even a later safe five does not designate captures on an originally unsafe target");
  assert.match(f.$("target-note").textContent,/No automatic capturer is designated.*later defender changes do not remove/);
  f.$("x").value="6";f.$("search").onsubmit({preventDefault(){}});assert.match(f.$("target").textContent,/vulnerable.*Five defenders are required/);
  assert.match(f.$("target-note").textContent,/When no legal Black-king capture is available, capture a Black queen here/);assert.equal(f.$("target-list").children.length,5);
  f.$("x").value="8";f.$("search").onsubmit({preventDefault(){}});assert.match(f.$("target").textContent,/not an exposed square/);
  assert.match(f.$("target-note").textContent,/Not exposed within the inventory: White control, outside access or component eligibility is absent/);
  for(let n=0;n<100;n++)f.$("board").listeners.wheel({deltaY:1,clientX:400,clientY:250,preventDefault(){}});
  assert.equal(calls,1,"Zoom and selection reuse the position's exposure map");
  assert.ok(f.ctx.fills.includes("#279b6088")&&f.ctx.fills.includes("#e34f5988")&&f.ctx.fills.includes("#9b59d088"));
});
function guardianPieceNameForTest(piece){return {queensW:"Queen",pawnsW:"Pawn",rooksW:"Rook",bishopsW:"Bishop"}[piece];}

test("guardian inspection separates original five-defender designation from four remaining defenders",async t=>{
  const original={source:"Fixture/Depleted.txt",width:9,height:9,pieces:[[5,5,"pawnsW"],[4,4,"queensW"],[3,3,"queensW"],[2,2,"queensW"],[1,1,"queensW"]]};
  const f=fixture({loadComponent:async()=>({...payload(original),pieces:original.pieces.slice(1)})});t.after(()=>f.ui.destroy());await f.ui.ready;
  f.$("mode").value="exposed";f.$("mode").onchange();f.$("x").value="6";f.$("y").value="6";f.$("search").onsubmit({preventDefault(){}});
  assert.match(f.$("target").textContent,/original classification: defended.*Five defenders are required because no Black pawn attacks this square in the original position.*Current remaining safe successive defenders: 4/);
  assert.match(f.$("target-note").textContent,/original classification stays fixed.*Defender depletion alone records no audit failure/);
  assert.match(f.$("target-note").textContent,/register that just took a non-state White queen gives safe queen recaptures priority/);
  assert.equal(f.$("target-list").children.filter(row=>row.children.length).length,4);
  assert.equal(f.$("target-list").children[4].textContent,"No further defender available");
  assert.match(f.$("exposed-note").textContent,/Original geometry:/);
});

test("an original pawn attack still requires six after the attacking pawn and one of the six defenders leave",async t=>{
  const current=Array.from({length:5},(_,n)=>[n,n,"queensW"]);
  const original={source:"Fixture/PawnAttack.txt",width:9,height:9,pieces:[...current,[5,5,"pawnsW"],[7,7,"pawnsB"]]};
  const f=fixture({loadComponent:async()=>({...payload(original),pieces:current})});t.after(()=>f.ui.destroy());await f.ui.ready;
  f.$("mode").value="exposed";f.$("mode").onchange();f.$("x").value="6";f.$("y").value="6";f.$("search").onsubmit({preventDefault(){}});
  assert.match(f.$("target").textContent,/original classification: defended.*Six defenders are required because one Black pawn attacks this square in the original position.*Current remaining safe successive defenders: 5/);
  assert.equal(f.$("target-list").children.length,6);
  assert.equal(f.$("target-list").children.filter(row=>row.children.length).length,5);
  assert.equal(f.$("target-list").children[5].textContent,"No further defender available");
});

test("guardian inspection shows the seventh numbered defender after both original attacking pawns leave",async t=>{
  const defenders=[...Array.from({length:6},(_,n)=>[n,n,"queensW"]),[6,6,"pawnsW"]];
  const original={source:"Fixture/TwoPawnAttack.txt",width:10,height:10,pieces:[...defenders,[6,8,"pawnsB"],[8,8,"pawnsB"]]};
  const f=fixture({loadComponent:async()=>({...payload(original),pieces:defenders})});
  t.after(()=>f.ui.destroy());
  await f.ui.ready;
  const labels=[];
  f.ctx.fillText=text=>labels.push(text);
  f.$("mode").value="exposed";f.$("mode").onchange();
  f.$("x").value="7";f.$("y").value="7";f.$("search").onsubmit({preventDefault(){}});
  assert.match(f.$("target").textContent,/original classification: defended.*Seven defenders are required because two Black pawns attack this square in the original position.*Current remaining safe successive defenders: 7/);
  const rows=f.$("target-list").children;
  assert.equal(rows.length,7);
  assert.equal(rows[6].children[0].textContent,"Queen (0, 0)");
  assert.ok(labels.includes("7"),"The seventh defender has a matching board badge");
});

test("INC State Bottom shows five usable defenders and a vacant sixth slot on an originally vulnerable target",async t=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url)));
  const bottom=templates.find(item=>item.source==="state_caps/inc_state_bottom.txt");
  const f=fixture({loadComponent:async()=>payload(bottom)});t.after(()=>f.ui.destroy());await f.ui.ready;
  f.$("mode").value="exposed";f.$("mode").onchange();f.$("x").value="30";f.$("y").value="34";f.$("search").onsubmit({preventDefault(){}});
  assert.match(f.$("target").textContent,/original classification: vulnerable.*Six defenders are required because one Black pawn attacks this square.*Current remaining safe successive defenders: 5/);
  assert.equal(f.$("target-list").children.filter(row=>row.children.length).length,5);
  assert.equal(f.$("target-list").children[5].textContent,"No further defender available");
});

test("the BLACK inspector explains defended, vulnerable, unsafe and not-exposed author examples",async t=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url))),black=templates.find(item=>item.source==="state_blocks/black_input_gate.txt"),
    f=fixture({loadComponent:async()=>payload(black)});t.after(()=>f.ui.destroy());await f.ui.ready;
  f.$("mode").value="exposed";f.$("mode").onchange();
  const inspect=(x,y)=>{f.$("x").value=String(x);f.$("y").value=String(y);f.$("search").onsubmit({preventDefault(){}});};
  f.$("restrictions").checked=true;f.$("restrictions").onchange();
  inspect(39,42);assert.match(f.$("target").textContent,/unsafe; Black-queen captures forbidden/);
  assert.equal(f.$("restriction-select").value,"39,42");
  assert.match(f.$("restriction-details").textContent,/White capture.*pawn on \(38,43\) can recapture.*pawn on \(38,44\) can push.*Black bishop on \(37,43\)/);
  assert.ok(f.ctx.strokes.includes("#ffb14c"),"The static outline accompanies the original exposure classification");
  assert.match(f.$("target-note").textContent,/No automatic capturer is designated.*pawn vacate and free an originally immobile Black non-pawn/);
  assert.equal(f.$("target-list").children.length,0);assert.deepEqual(f.ui.model.guardians,[]);
  inspect(38,41);assert.match(f.$("target").textContent,/defended.*Five defenders are required/);assert.equal(f.$("target-list").children.length,5);
  assert.ok(f.$("target-list").children.every(li=>li.children.length===1));
  const labels=[];f.ctx.fillText=text=>labels.push(text);
  inspect(35,78);assert.match(f.$("target").textContent,/defended.*Six defenders are required.*Current remaining safe successive defenders: 6/);
  assert.equal(f.$("target-list").children.length,6);assert.equal(f.$("target-list").children[5].children[0].textContent,"Queen (41, 72)");
  assert.ok(labels.includes("6"),"The sixth defender has a matching board badge");
  inspect(43,90);assert.match(f.$("target").textContent,/vulnerable.*Seven defenders are required because two Black pawns attack this square in the original position.*Current remaining safe successive defenders: 1/);
  assert.equal(f.$("target-list").children.length,7);
  assert.equal(f.$("target-list").children.filter(row=>row.children.length).length,1);
  assert.equal(f.$("target-list").children[6].textContent,"No further defender available");
  inspect(35,49);assert.match(f.$("target").textContent,/vulnerable.*Five defenders are required/);
  assert.match(f.$("target-note").textContent,/When no legal Black-king capture is available, capture a Black queen here/);
  inspect(31,43);assert.match(f.$("target").textContent,/not an exposed square/);assert.equal(f.$("target-list").children.length,0);
  assert.match(f.$("target-note").textContent,/White control, outside access or component eligibility is absent/);
  assert.match(f.$("exposed-note").textContent,/609 defended.*56 vulnerable; 2 unsafe/);
  inspect(1000,43);assert.match(f.$("target").textContent,/outside the exposure inventory; no designation is claimed/);
  assert.doesNotMatch(f.$("target").textContent,/not an exposed square/);
  assert.match(f.$("target-note").textContent,/within the component and its one-square halo/);
});

test("guardian viewport cache expires each frame and responds to nested scroll and resize before painting",async t=>{
  const pending=new Map(),listeners=new Map(),removed=[];let nextFrame=0,layouts=0;
  const f=fixture({windowOverrides:{requestAnimationFrame:callback=>{pending.set(++nextFrame,callback);return nextFrame;},
    cancelAnimationFrame:id=>pending.delete(id),addEventListener:(name,fn,capture)=>listeners.set(name,{fn,capture}),
    removeEventListener:(name,fn,capture)=>removed.push({name,fn,capture})}});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  const flush=()=>{const callbacks=[...pending.values()];pending.clear();for(const callback of callbacks)callback();};flush();
  const board=f.$("board");let rect={width:800,height:500,left:0,top:0};
  board.getBoundingClientRect=()=>{layouts++;return rect;};
  const move=()=>board.listeners.pointermove({pointerId:1,clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2});
  for(const eventName of ["scroll","resize"]) {
    const before=layouts;move();rect={width:rect.width+40,height:rect.height+20,left:rect.left+70,top:rect.top+30};
    listeners.get(eventName).fn();move();flush();
    assert.equal(layouts-before,2,`${eventName} invalidates the earlier event measurement, then paint reuses it`);
    assert.match(f.$("coordinate").textContent,new RegExp(`^\\(${Math.floor(f.ui.camera.x)}, ${Math.floor(f.ui.camera.y)}\\)`));
  }
  assert.equal(listeners.get("scroll").capture,true,"Capture observes scrolling containers as well as the window");
  rect={...rect,left:rect.left+150,top:rect.top+70};const before=layouts;move();flush();
  assert.equal(layouts-before,1,"A later frame remeasures even when layout moved without a window event");
  assert.match(f.$("coordinate").textContent,new RegExp(`^\\(${Math.floor(f.ui.camera.x)}, ${Math.floor(f.ui.camera.y)}\\)`));
  f.ui.destroy();for(const name of ["scroll","resize"])assert.ok(removed.some(item=>item.name===name&&item.fn===listeners.get(name).fn));
});

test("moving the guardian canvas between drag frames does not create an artificial pan",async t=>{
  const pending=[];const f=fixture({windowOverrides:{requestAnimationFrame:callback=>(pending.push(callback),pending.length),cancelAnimationFrame(){}}});
  t.after(()=>f.ui.destroy());await f.ui.ready;const flush=()=>{while(pending.length)pending.shift()();};flush();
  const board=f.$("board");let rect={width:800,height:500,left:0,top:0};board.getBoundingClientRect=()=>rect;
  board.listeners.pointerdown({pointerId:1,button:0,clientX:400,clientY:250});
  board.listeners.pointermove({pointerId:1,clientX:420,clientY:260});flush();const camera=f.ui.camera;
  rect={...rect,left:200,top:100};board.listeners.pointermove({pointerId:1,clientX:420,clientY:260});flush();
  assert.deepEqual(f.ui.camera,camera,"Only pointer movement changes the camera during a drag");
  board.listeners.pointerup({pointerId:1,clientX:420,clientY:260});
});

test("worker client correlates replies and rejects requests on shutdown",async()=>{
  let worker;
  class FakeWorker {constructor(){worker=this;this.sent=[];}postMessage(data){this.sent.push(data);}terminate(){this.terminated=true;}}
  const client=guardianWorkerClient(FakeWorker),first=client.request({kind:"inventory"}),second=client.request({kind:"component"});
  worker.onmessage({data:{id:2,ok:true,answer:"component"}});worker.onmessage({data:{id:1,ok:true,answer:"inventory"}});
  assert.equal((await first).answer,"inventory");assert.equal((await second).answer,"component");
  const pending=client.request({kind:"component"});client.destroy();await assert.rejects(pending,/closed/);assert.equal(worker.terminated,true);
  await assert.rejects(client.request({kind:"inventory"}),/closed/);
});

test("an unreadable guardian worker reply settles every pending inspection",async()=>{
  let worker;
  class Worker {constructor(){worker=this;}postMessage(){}terminate(){this.terminated=true;}}
  const client=guardianWorkerClient(Worker),first=client.request({kind:"inventory"}),second=client.request({kind:"component"});
  worker.onmessageerror();
  await Promise.all([assert.rejects(first,/read the guardian/),assert.rejects(second,/read the guardian/)]);
  await assert.rejects(client.request({kind:"inventory"}),/closed/);
  assert.equal(worker.terminated,true);
});

test("joined inspector arrangements retain neighboring pieces and translated stationary-pawn exclusions and fit the full fixture",async t=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url)));
  const primary=templates.find(item=>item.source==="transitions/horizontal_white_input_connector.txt");
  const arrangement=localAuditArrangements(templates).arrangements.get(primary.source)[0];
  const data=guardianArrangementPayload(primary,arrangement),model=new WhiteGuardianModel(data);
  assert.ok(model.board.size>primary.pieces.length);assert.equal(model.board.get("44,16"),"pawnsB");
  const entrance=arrangement.context.parts.find(part=>part.source.includes("transition_entrance"));
  const original=[23+entrance.offset[0],12+entrance.offset[1]],id=model.actorAt.get(original.join(","));
  assert.equal(model.selectActor(id),true);assert.equal(model.actor.role,"stationary-pawn");assert.equal(model.actor.enabled,false);
  assert.deepEqual(model.squares(),[]);model.setMode("potential");assert.deepEqual(model.squares(),[]);
  model.inspect([original[0]-1,original[1]+1],{pick:"target"});assert.ok(!model.guardians.includes(id));
  assert.throws(()=>guardianArrangementPayload(primary,{...arrangement,context:null}),/Missing assembled context/);
  const f=fixture({loadComponent:async()=>data});t.after(()=>f.ui.destroy());await f.ui.ready;
  const b=arrangement.context.bounds,camera=f.ui.camera;
  assert.deepEqual(f.ui.model.bounds,b);assert.equal(camera.x,(b.minX+b.maxX+1)/2);assert.equal(camera.y,(b.minY+b.maxY+1)/2);
  assert.ok((b.maxX-b.minX+1)*camera.scale<=744);assert.match(f.$("arrangement-note").textContent,/joined fixture/);
  f.$("filter").value="excluded";f.$("filter").onchange();
  assert.match(f.$("enabled").textContent,/translated by \(-44, -30\).*template's coordinates/);
});
