import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {compileWhiteCapturePolicy} from "../dist/white-strategy.js";
import {localAuditArrangements} from "../dist/black-deviation-audit.js";
import {guardianArrangementPayload} from "../dist/white-guardian-review-worker.js";
import {WhiteGuardianModel,guardianRoleName,guardianRuleName} from "../dist/white-guardian-model.js";
import {setupWhiteGuardianReview,guardianWorkerClient} from "../dist/white-guardian-review.js";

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

function fixture(overrides={}) {
  const elements=new Map();
  const ctx=new Proxy({fills:[],strokes:[],fillRect(){this.fills.push(this.fillStyle);},strokeRect(){this.strokes.push(this.strokeStyle);}}, {get:(object,key)=>object[key]??(()=>{})});
  const make=(tag="div")=>({tagName:tag.toUpperCase(),children:[],listeners:{},attributes:{},value:"",textContent:"",disabled:false,width:800,height:500,
    replaceChildren(...children){this.children=children;},append(...children){this.children.push(...children);},
    setAttribute(name,value){this.attributes[name]=value;},addEventListener(name,fn){this.listeners[name]=fn;},
    getContext:()=>ctx,getBoundingClientRect:()=>({width:800,height:500,left:0,top:0}),setPointerCapture(){}});
  const element=id=>{if(!elements.has(id))elements.set(id,make(id==="guardian-board"?"canvas":"div"));return elements.get(id);};
  const document={getElementById:element,createElement:make,defaultView:{devicePixelRatio:1,addEventListener(){},removeEventListener(){}}};
  const inventory=[{source:template.source,whitePieces:7,arrangements:[{id:"initial",label:"Initial template"},{id:"second",label:"Second arrangement"}]}];
  const ui=setupWhiteGuardianReview({document,loadImages:false,loadInventory:async()=>inventory,loadComponent:async()=>payload(),...overrides});
  return {ui,$:suffix=>element(`guardian-${suffix}`),ctx};
}

test("inspector controls expose role, target priority, mode and keyboard access",async()=>{
  const {ui,$,ctx}=fixture();await ui.ready;
  assert.match($("piece-title").textContent,/Queen \(1, 1\)/);
  assert.match($("squares").textContent,/\(3, 1\)/);
  assert.equal($("actor").children.length,7);assert.match($("board").attributes["aria-label"],/arrow keys pan/);
  assert.deepEqual($("filter").children.map(option=>option.value),["all","queensW","pawnsW","other"],"An empty excluded-piece filter is omitted");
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

test("coordinate validation, empty component, and excluded actor remain explicit",async()=>{
  const {ui,$}=fixture();await ui.ready;
  $("x").value="";$("y").value="2";$("search").onsubmit({preventDefault(){}});assert.match($("status").textContent,/whole-number/);
  $("x").value="9007199254740991";$("search").onsubmit({preventDefault(){}});assert.match($("target-note").textContent,/Outside the finite guard drawing/);
  $("filter").value="excluded";$("filter").onchange();assert.equal($("actor").disabled,true);assert.match($("piece-title").textContent,/No White pieces/);
  ui.destroy();
  const empty=fixture({loadComponent:async()=>payload({...template,pieces:[]})});await empty.ui.ready;
  assert.equal(empty.ui.model.actors.length,0);assert.equal(empty.$("focus").disabled,true);empty.ui.destroy();
  const state=fixture({loadComponent:async()=>payload({source:"transitions/fifty_move_rule_gate_start.txt",width:32,height:32,pieces:[[4,26,"queensW"]]})});await state.ui.ready;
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
  const {templates}=JSON.parse(readFileSync(new URL("../dist/data/templates.json",import.meta.url)));
  const crossing=templates.find(item=>item.source==="transitions/crossing.txt");
  const {ui,$,ctx}=fixture({loadComponent:async()=>payload(crossing)});t.after(()=>ui.destroy());await ui.ready;
  ui.model.inspect([20,22]);$("mode").value="support";$("mode").onchange();
  assert.equal(ui.model.actor.restriction,"never-capture");assert.deepEqual(ui.model.target,[20,22]);
  assert.deepEqual(ui.model.squares(),[]);assert.ok(ui.model.guardians.length>0);
  assert.ok(ctx.fills.includes("#f478b638"));assert.ok(ctx.strokes.includes("#f478b6"));
  assert.ok(ctx.fills.includes("#ff9866"),"Stationary pawns also carry the common excluded-actor badge");
  assert.match($("target").textContent,/White pawn/);assert.match($("enabled").textContent,/never captures/i);
});

test("HALT inspector preserves the authored state queen as a separate actor rather than a wall guardian",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../dist/data/templates.json",import.meta.url)));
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

test("worker client correlates replies and rejects requests on shutdown",async()=>{
  let worker;
  class FakeWorker {constructor(){worker=this;this.sent=[];}postMessage(data){this.sent.push(data);}terminate(){this.terminated=true;}}
  const client=guardianWorkerClient(FakeWorker),first=client.request({kind:"inventory"}),second=client.request({kind:"component"});
  worker.onmessage({data:{id:2,ok:true,answer:"component"}});worker.onmessage({data:{id:1,ok:true,answer:"inventory"}});
  assert.equal((await first).answer,"inventory");assert.equal((await second).answer,"component");
  const pending=client.request({kind:"component"});client.destroy();await assert.rejects(pending,/closed/);assert.equal(worker.terminated,true);
  await assert.rejects(client.request({kind:"inventory"}),/closed/);
});

test("joined inspector arrangements retain neighboring pieces and translated stationary-pawn exclusions and fit the full fixture",async t=>{
  const {templates}=JSON.parse(readFileSync(new URL("../dist/data/templates.json",import.meta.url)));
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
