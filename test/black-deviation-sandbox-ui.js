import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {setupBlackDeviationSandbox,createSandboxWorkerClient} from "../dist/black-deviation-sandbox.js";
import {compileWhiteCapturePolicy} from "../dist/white-strategy.js";

const deferred=()=>{let resolve;return {promise:new Promise(done=>{resolve=done;}),resolve:value=>resolve(value)};};
const source="Misc/Test.txt",transition="Transitions/Test.txt";
function component(name=source,id="a") {
  const template={source:name,width:8,height:8,pieces:name===source?[[1,1,"pawnsW"]]:[[2,3,"pawnsB"]]};
  return {template,arrangement:{id,label:id==="a"?"Initial arrangement":"Second arrangement",setup:[]},
    policy:compileWhiteCapturePolicy(template),regions:{entryRays:[{x:3,y:3,direction:1}],runs:{interior:[[2,2,4]],corridors:[[3,3,3]],transit:[],uncertain:[]}},
    context:{notes:["Exterior access is a local setup assumption."]}};
}
function fixture({loadComponent=async(source,id)=>component(source,id)}={}) {
  const elements=new Map(),ctx=new Proxy({fills:[],arcs:[],arc(...args){this.arcs.push(args);},fillRect(){this.fills.push(this.fillStyle);}},{get:(object,key)=>object[key]??(()=>{})});
  const make=(tag="div")=>({tagName:tag.toUpperCase(),children:[],listeners:{},attributes:{},dataset:{},value:"",textContent:"",disabled:false,hidden:false,checked:false,
    replaceChildren(...children){this.children=children;},append(...children){this.children.push(...children);},setAttribute(name,value){this.attributes[name]=value;},
    getContext:()=>ctx,getBoundingClientRect:()=>({width:800,height:500,left:0,top:0}),addEventListener(name,fn){this.listeners[name]=fn;}});
  const element=id=>{if(!elements.has(id)){const node=make();if(id==="sandbox-regions")node.checked=true;elements.set(id,node);}return elements.get(id);};
  const doc={getElementById:element,createElement:make,defaultView:{devicePixelRatio:1,addEventListener(){},removeEventListener(){}}};
  const ui=setupBlackDeviationSandbox({document:doc,loadImages:false,loadInventory:async()=>[
    {source,arrangements:[{id:"a",label:"Initial"},{id:"b",label:"Second"}]},{source:transition,arrangements:[{id:"a",label:"Initial"}]}],loadComponent});
  return {ui,element,ctx};
}
const submit={preventDefault(){}};

test("HALT supplies three register queens and enables their exterior setup",async t=>{
  const f=fixture({loadComponent:async()=>({...component("State Caps/HALT State Top.txt"),context:{kind:"halt-local",notes:[]}})});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.ui.session.queens.length,3);assert.equal(f.element("sandbox-setup").disabled,false);
  assert.match(f.element("sandbox-queen-count").textContent,/3 total: 3 supplied outside/);
  assert.equal(f.ui.play([2,3],[2,2]).ok,true,"Local Black moves remain available");
});

test("sandbox moves and White captures work through coordinate controls with whole-turn Undo, Redo, and click replay",async t=>{
  const f=fixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("sandbox-setup").checked=true;f.element("sandbox-setup").onchange();
  f.element("sandbox-setup-x").value="2";f.element("sandbox-setup-y").value="-1";f.element("sandbox-setup-form").onsubmit(submit);
  f.element("sandbox-setup").checked=false;f.element("sandbox-setup").onchange();
  for(const [id,value] of [["from-x","2"],["from-y","-1"],["to-x","2"],["to-y","2"]])f.element(`sandbox-${id}`).value=value;
  f.element("sandbox-move-form").onsubmit(submit);
  assert.equal(f.ui.session.cursor,1);assert.equal(f.ui.session.board.get("2,2"),"pawnsW");
  assert.match(f.element("sandbox-status").textContent,/prescribed local capture/);
  f.element("sandbox-undo").onclick();assert.equal(f.ui.session.board.get("2,-1"),"queensB");
  f.element("sandbox-redo").onclick();assert.equal(f.ui.session.board.get("2,2"),"pawnsW");
  f.element("sandbox-start").onclick();assert.equal(f.ui.session.cursor,0);
  f.element("sandbox-history").children[0].children[0].onclick();assert.equal(f.ui.session.cursor,1);
  assert.equal(f.element("sandbox-history").children[0].children[0].attributes["aria-current"],"step");
});

test("canvas selection gives legality feedback and can continue after a White pass",async t=>{
  const f=fixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  const from=f.ui.session.queenPosition("Q1"),to=[from[0]-1,from[1]];
  f.ui.click(from);assert.match(f.element("sandbox-selection").textContent,/queen selected/);
  f.ui.click([2,2]);assert.match(f.element("sandbox-status").textContent,/Illegal move/);
  assert.equal(f.ui.session.cursor,0);f.ui.click(to);assert.equal(f.ui.session.cursor,1);
  assert.match(f.element("sandbox-status").textContent,/White passes under the sandbox convention/);
  assert.equal(f.element("sandbox-turn").textContent,"Black to move");
  f.ui.click(to);f.ui.click(from);assert.equal(f.ui.session.cursor,2);
});

test("explicit setup still validates exterior placement and restarts the experiment",async t=>{
  const f=fixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  const from=f.ui.session.queenPosition("Q1");f.ui.play(from,[from[0]-1,from[1]]);
  f.element("sandbox-setup").checked=true;f.element("sandbox-setup").onchange();
  assert.equal(f.ui.session.turns.length,0);assert.equal(f.element("sandbox-move").disabled,true);
  f.ui.click([2,2]);assert.match(f.element("sandbox-status").textContent,/exterior space/);
  f.ui.click([-10,10]);assert.equal(f.ui.session.board.get("-10,10"),"queensB");
  assert.match(f.element("sandbox-status").textContent,/setup, not a chess move/);
  f.element("sandbox-reset").onclick();assert.equal(f.ui.session.board.get("-10,10"),"queensB");
});

test("changing arrangements resets history and transition scope disables external queen setup",async t=>{
  const f=fixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  const from=f.ui.session.queenPosition("Q1");f.ui.play(from,[from[0]-1,from[1]]);
  f.element("sandbox-arrangement").value="b";await f.element("sandbox-arrangement").onchange();
  assert.equal(f.ui.session.arrangement.id,"b");assert.equal(f.ui.session.history.length,0);
  f.element("sandbox-component").value=transition;await f.element("sandbox-component").onchange();
  assert.equal(f.ui.session.queens.length,0);assert.equal(f.element("sandbox-setup").disabled,true);
  assert.match(f.element("sandbox-queen-count").textContent,/no register queens/);
  f.ui.click([2,3]);f.ui.click([2,2]);assert.equal(f.ui.session.cursor,1);
});

test("an obsolete worker response cannot overwrite a newer component selection",async t=>{
  const wait=deferred();let delayed=false;
  const f=fixture({loadComponent:async(name,id)=>delayed && name===source?wait.promise:component(name,id)});
  t.after(()=>f.ui.destroy());await f.ui.ready;delayed=true;
  f.element("sandbox-arrangement").value="b";const old=f.element("sandbox-arrangement").onchange();
  f.element("sandbox-component").value=transition;await f.element("sandbox-component").onchange();
  wait.resolve(component(source,"b"));await old;
  assert.equal(f.ui.session.template.source,transition);assert.equal(f.ui.busy,false);
});

test("region overlays toggle without altering the experiment or history",async t=>{
  const f=fixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  const before=new Map(f.ui.session.board);f.ctx.fills=[];f.element("sandbox-regions").onchange();
  assert.ok(f.ctx.fills.includes("#e9784066"));assert.equal(f.element("sandbox-legend").hidden,false);
  f.ctx.fills=[];f.element("sandbox-regions").checked=false;f.element("sandbox-regions").onchange();
  assert.equal(f.element("sandbox-legend").hidden,true);assert.equal(f.ctx.fills.includes("#e9784066"),false);
  assert.deepEqual(f.ui.session.board,before);assert.equal(f.ui.session.cursor,0);
});

test("component switches cancel history autoplay rather than advancing the new board",async t=>{
  const f=fixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  const from=f.ui.session.queenPosition("Q1"),to=[from[0]-1,from[1]];f.ui.play(from,to);f.ui.play(to,from);
  f.element("sandbox-replay").onclick();assert.equal(f.ui.session.cursor,1);
  f.element("sandbox-component").value=transition;await f.element("sandbox-component").onchange();
  await new Promise(resolve=>setTimeout(resolve,850));assert.equal(f.ui.session.cursor,0);
  assert.equal(f.element("sandbox-replay").textContent,"Replay turns");
});

test("worker requests are matched by identity and errors reject pending work",async()=>{
  let worker;class FakeWorker{constructor(url,options){worker=this;this.messages=[];assert.match(url.pathname,/sandbox-worker\.js$/);assert.equal(options.type,"module");}postMessage(message){this.messages.push(message);}terminate(){this.stopped=true;}}
  const client=createSandboxWorkerClient(FakeWorker),first=client.request({kind:"inventory"}),second=client.request({kind:"component"});
  worker.onmessage({data:{id:worker.messages[1].id,ok:true,value:"second"}});
  worker.onmessage({data:{id:worker.messages[0].id,ok:true,value:"first"}});
  assert.equal((await first).value,"first");assert.equal((await second).value,"second");
  const failed=client.request({kind:"component"});worker.onerror({message:"Worker failed"});await assert.rejects(failed,/Worker failed/);
  client.destroy();assert.equal(worker.stopped,true);
});

test("sandbox loads only local template/policy work and explains pass, setup, and no-limit semantics",async()=>{
  const [html,worker]=await Promise.all(["black-deviation-sandbox.html","black-deviation-sandbox-worker.js"].map(name=>readFile(new URL(`../dist/${name}`,import.meta.url),"utf8")));
  assert.match(html,/not legal chess pass moves/);assert.match(html,/no move limit or 50-move draw/);
  assert.match(html,/Entering setup restarts this experiment/);assert.match(html,/aria-live="polite"/);
  assert.doesNotMatch(worker,/white-capture-policies\.json|black-intrusion-audit\.json/);
  assert.match(worker,/compileAuditWhitePolicy\(template,initial,arrangement.context,arrangement\)/);
});

test("clicks, drag and coordinate form all relocate an exterior queen without enabling setup",async t=>{
  const f=fixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  const canvas=f.element("sandbox-board"),event=(clientX,clientY)=>({clientX,clientY,pointerId:1});
  canvas.listeners.pointerdown(event(400,250));canvas.listeners.pointermove(event(448,274));canvas.listeners.pointerup(event(448,274));
  assert.deepEqual(f.ui.session.queenPosition("Q1"),[-3,2]);assert.equal(f.ui.session.turns[0].kind,"relocation");
  assert.equal(f.element("sandbox-setup").checked,false);assert.equal(f.ui.session.turns[0].white,null);
  for(const [id,value] of [["from-x","-3"],["from-y","2"],["to-x","-11"],["to-y","6"]])f.element(`sandbox-${id}`).value=value;
  f.element("sandbox-move-form").onsubmit(submit);assert.deepEqual(f.ui.session.queenPosition("Q1"),[-11,6]);
  f.ui.click([-11,6]);f.ui.click([-13,9]);assert.deepEqual(f.ui.session.queenPosition("Q1"),[-13,9]);
  assert.match(f.element("sandbox-history").children[2].children[0].children[0].textContent,/White did not move/);
  f.element("sandbox-undo").onclick();assert.deepEqual(f.ui.session.queenPosition("Q1"),[-11,6]);
  f.element("sandbox-redo").onclick();assert.deepEqual(f.ui.session.queenPosition("Q1"),[-13,9]);
});

test("click and coordinate controls relocate to and from entrance rays without setup, including Undo and Redo",async t=>{
  const f=fixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  const from=f.ui.session.queenPosition("Q1");f.ui.click(from);f.ui.click([3,7]);
  assert.equal(f.ui.session.turns[0].kind,"relocation");assert.equal(f.ui.session.turns[0].white,null);
  assert.equal(f.element("sandbox-setup").checked,false);
  assert.match(f.element("sandbox-relocation").textContent,/exterior or entrance-ray squares/);
  for(const [id,value] of [["from-x","3"],["from-y","7"],["to-x","-6"],["to-y","2"]])f.element(`sandbox-${id}`).value=value;
  f.element("sandbox-move-form").onsubmit(submit);assert.deepEqual(f.ui.session.queenPosition("Q1"),[-6,2]);
  f.element("sandbox-undo").onclick();assert.deepEqual(f.ui.session.queenPosition("Q1"),[3,7]);
  f.element("sandbox-redo").onclick();assert.deepEqual(f.ui.session.queenPosition("Q1"),[-6,2]);
});

test("panning a selected queen offscreen retains its visible legal destinations and click movement",async t=>{
  const f=fixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  const from=f.ui.session.queenPosition("Q1"),canvas=f.element("sandbox-board"),event=(clientX,clientY)=>({clientX,clientY,pointerId:1});
  f.ui.click(from);f.ctx.arcs=[];
  canvas.listeners.pointerdown(event(100,100));canvas.listeners.pointermove(event(-900,100));canvas.listeners.pointerup(event(-900,100));
  assert.ok(f.ctx.arcs.length>0,"Legal rays remain drawn from an offscreen selection");assert.equal(f.ui.session.cursor,0);
  canvas.listeners.pointerdown(event(400,250));canvas.listeners.pointerup(event(400,250));
  assert.deepEqual(f.ui.session.queenPosition("Q1"),[37,3]);assert.equal(f.ui.session.cursor,1);
});

test("stationary White pawns have a colored marker and persistent legend independently of audit regions",async t=>{
  const template={source:"Transitions/Crossing.txt",width:44,height:44,pieces:[[20,22,"pawnsW"],[20,20,"bishopsB"]]};
  const f=fixture({loadComponent:async()=>({...component(),template,policy:compileWhiteCapturePolicy(template)})});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.ok(f.ctx.fills.includes("#f478b655"));assert.equal(f.element("sandbox-stationary-legend").hidden,false);
  f.ctx.fills=[];f.element("sandbox-regions").checked=false;f.element("sandbox-regions").onchange();
  assert.ok(f.ctx.fills.includes("#f478b655"));assert.equal(f.element("sandbox-stationary-legend").hidden,false);
});
