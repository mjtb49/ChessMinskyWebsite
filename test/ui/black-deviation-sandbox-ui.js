import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {setupBlackDeviationSandbox,createSandboxWorkerClient} from "../../src/review/deviations/black-deviation-sandbox.js";
import {compileWhiteCapturePolicy} from "../../src/strategy/white/white-strategy.js";

const deferred=()=>{let resolve;return {promise:new Promise(done=>{resolve=done;}),resolve:value=>resolve(value)};};
const source="misc/test.txt",transition="transitions/test.txt";
function component(name=source,id="a") {
  const template={source:name,width:8,height:8,pieces:name===source?[[1,1,"pawnsW"]]:[[2,3,"pawnsB"]]};
  return {template,arrangement:{id,label:id==="a"?"Initial arrangement":"Second arrangement",setup:[]},
    policy:compileWhiteCapturePolicy(template),regions:{entryRays:[{x:3,y:3,direction:1}],runs:{interior:[[2,2,4]],corridors:[[3,3,3]],transit:[],uncertain:[]}},
    context:{notes:["Exterior access is a local setup assumption."]}};
}
function fixture({loadComponent=async(source,id)=>component(source,id),loadRelease,loadConfigurationPage,loadConfiguration,useWorker=false,animationWindow,analyzeExposed}={}) {
  const elements=new Map(),ctx=new Proxy({fills:[],arcs:[],arc(...args){this.arcs.push(args);},fillRect(){this.fills.push(this.fillStyle);}},{get:(object,key)=>object[key]??(()=>{})});
  const make=(tag="div")=>({tagName:tag.toUpperCase(),children:[],listeners:{},attributes:{},dataset:{},value:"",textContent:"",disabled:false,hidden:false,checked:false,
    replaceChildren(...children){this.children=children;},append(...children){this.children.push(...children);},setAttribute(name,value){this.attributes[name]=value;},
    getContext:()=>ctx,getBoundingClientRect:()=>({width:800,height:500,left:0,top:0}),addEventListener(name,fn){this.listeners[name]=fn;}});
  const element=id=>{if(!elements.has(id)){const node=make();if(id==="sandbox-regions")node.checked=true;elements.set(id,node);}return elements.get(id);};
  const doc={getElementById:element,createElement:make,defaultView:{devicePixelRatio:1,addEventListener(){},removeEventListener(){},...animationWindow}};
  const ui=setupBlackDeviationSandbox({document:doc,loadImages:false,loadRelease,loadConfigurationPage,loadConfiguration,analyzeExposed,loadInventory:useWorker?undefined:async()=>[
    {source,arrangements:[{id:"a",label:"Initial"},{id:"b",label:"Second"}]},{source:transition,arrangements:[{id:"a",label:"Initial"}]}],loadComponent:useWorker?undefined:loadComponent});
  return {ui,element,ctx};
}
const submit={preventDefault(){}};

test("sandbox blockade squares stay fixed through a Black move and Undo",async t=>{
  const template={source:transition,width:12,height:12,pieces:[
    [6,5,"bishopsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],[7,4,"pawnsB"],[7,6,"pawnsB"],[9,8,"pawnsB"]]};
  const f=fixture({loadComponent:async()=>({...component(transition),template,policy:compileWhiteCapturePolicy(template)})});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  const toggle=f.element("sandbox-restrictions"),select=f.element("sandbox-restriction-select");
  toggle.checked=true;toggle.onchange();
  assert.ok(select.children.some(option=>option.value==="4,3"),"An empty pawn recapture square is marked");
  const options=select.children;
  const turn=f.ui.play([9,8],[9,7]);assert.equal(turn.ok,true,turn.message);
  f.element("sandbox-undo").onclick();
  for(let n=0;n<10;n++)f.element("sandbox-board").listeners.wheel({deltaY:1,preventDefault(){}});
  assert.equal(select.children,options,"Play, Undo and zoom reuse the original geometry");
  toggle.checked=false;toggle.onchange();
  assert.equal(f.element("sandbox-restriction-panel").hidden,true);
});

test("sandbox pan and zoom share one paint and one layout read per frame",async t=>{
  const queued=new Map();let sequence=0,layouts=0;
  const f=fixture({animationWindow:{requestAnimationFrame(fn){const id=++sequence;queued.set(id,fn);return id;},cancelAnimationFrame(id){queued.delete(id);}}});
  t.after(()=>f.ui.destroy());f.ctx.createPattern=()=>({});
  const canvas=f.element("sandbox-board");canvas.getBoundingClientRect=()=>{layouts++;return {width:800,height:500,left:0,top:0};};
  const flush=()=>{const callbacks=[...queued.values()];queued.clear();for(const callback of callbacks)callback();};
  await f.ui.ready;flush();const before=new Map(f.ui.session.board),legend=[...f.element("sandbox-legend").children];
  const event=(n=0)=>({clientX:20+n,clientY:20+n,pointerId:1,deltaY:1,preventDefault(){}});
  canvas.listeners.pointerdown(event());f.ctx.fills=[];layouts=0;
  for(let i=0;i<100;i++){canvas.listeners.pointermove(event(i));canvas.listeners.wheel(event(i));}
  assert.equal(queued.size,1);assert.equal(f.ctx.fills.length,0);assert.equal(layouts,0);
  flush();assert.equal(layouts,1);assert.equal(f.ctx.fills.filter(color=>color==="#25221e").length,1);
  assert.ok(f.ctx.fills.length<25);assert.deepEqual(f.ui.session.board,before);assert.deepEqual(f.element("sandbox-legend").children,legend);
  canvas.listeners.pointermove(event(110));assert.equal(queued.size,1);f.ui.destroy();assert.equal(queued.size,0);
});

test("sandbox drawing coordinates refresh after a move and in-place undo or redo",async t=>{
  const f=fixture({loadComponent:async()=>component(transition)}),pieceFills=[];t.after(()=>f.ui.destroy());
  f.ctx.fillRect=function(...rectangle){this.fills.push(this.fillStyle);if(this.fillStyle==="#111")pieceFills.push(rectangle);};
  await f.ui.ready;f.ui.fit();const initial=pieceFills.at(-1);
  assert.equal(f.ui.play([2,3],[2,2]).ok,true);f.ui.fit();const moved=pieceFills.at(-1);
  assert.notDeepEqual(moved,initial);
  f.element("sandbox-undo").onclick();f.ui.fit();assert.deepEqual(pieceFills.at(-1),initial);
  f.element("sandbox-redo").onclick();f.ui.fit();assert.deepEqual(pieceFills.at(-1),moved);
});

test("sandbox exposure colors refresh after moves and undo while camera changes reuse the map",async t=>{
  let calls=0;const analysis={exposed:new Set(["1,2","2,2","3,2"]),defenses:new Map([["1,2",{square:[1,2],complete:true}],["3,2",{square:[3,2],classification:"unsafe",complete:false}]]),defendedByPiece:new Map()};
  let history;const f=fixture({loadComponent:async()=>component(transition),analyzeExposed:(_template,options)=>{calls++;history=options.history;return analysis;}});t.after(()=>f.ui.destroy());await f.ui.ready;
  const queenCount=f.ui.session.queens.length;
  f.element("sandbox-exposed").checked=true;f.element("sandbox-exposed").onchange();assert.equal(calls,1);
  for(let n=0;n<100;n++)f.element("sandbox-board").listeners.wheel({deltaY:1,preventDefault(){}});
  assert.equal(calls,1);assert.ok(f.ctx.fills.includes("#279b6088")&&f.ctx.fills.includes("#e34f5988")&&f.ctx.fills.includes("#9b59d088"));
  assert.match(f.element("sandbox-exposed-note").textContent,/1 vulnerable; 1 unsafe.*White must never capture/);
  assert.equal(f.ui.play([2,3],[2,2]).ok,true);assert.equal(calls,2);
  assert.deepEqual(history,f.ui.session.history,"Defense safety tracks original Black actors through the played history");
  f.element("sandbox-undo").onclick();assert.equal(calls,3);f.element("sandbox-redo").onclick();assert.equal(calls,4);
  f.element("sandbox-exposed").checked=false;f.element("sandbox-exposed").onchange();f.element("sandbox-exposed").checked=true;f.element("sandbox-exposed").onchange();assert.equal(calls,4);
  assert.equal(f.ui.session.queens.length,queenCount,"The display preserves the manual register-queen inventory");
});

test("sandbox pointer actions use resized canvas dimensions before the queued frame",async t=>{
  const queued=new Map(),listeners=new Map();let sequence=0,layouts=0;
  const f=fixture({animationWindow:{requestAnimationFrame(fn){const id=++sequence;queued.set(id,fn);return id;},
    cancelAnimationFrame(id){queued.delete(id);},addEventListener(name,fn){listeners.set(name,fn);}}});
  t.after(()=>f.ui.destroy());
  const canvas=f.element("sandbox-board");let rect={width:800,height:500,left:0,top:0};
  canvas.getBoundingClientRect=()=>{layouts++;return rect;};
  await f.ui.ready;const callbacks=[...queued.values()];queued.clear();for(const callback of callbacks)callback();
  const event=(clientX,clientY)=>({clientX,clientY,pointerId:1});
  rect={width:1000,height:700,left:40,top:60};listeners.get("resize")();layouts=0;
  canvas.listeners.pointerdown(event(540,410));canvas.listeners.pointermove(event(588,434));canvas.listeners.pointerup(event(588,434));
  assert.equal(layouts,2,"Only committing pointer actions read layout; movement uses the cached viewport");
  assert.deepEqual(f.ui.session.queenPosition("Q1"),[-3,2],"The press selects the queen using the new canvas center");
  assert.equal(f.ui.session.cursor,1);assert.equal(queued.size,1);
  canvas.listeners.pointerdown(event(588,434));rect={width:1200,height:900,left:20,top:30};listeners.get("resize")();
  canvas.listeners.pointerup(event(668,504));
  assert.equal(f.element("sandbox-from-x").value,"-3");assert.equal(f.element("sandbox-from-y").value,"2");
  assert.match(f.element("sandbox-selection").textContent,/queen selected/);
  assert.equal(f.ui.session.cursor,1,"The resized release selects the existing queen, without an unintended move");
  assert.equal(queued.size,1,"Both resize events still share one pending paint");
});

test("sandbox draws each partition in its own color without altering the experiment",async t=>{
  const data=component();data.regions.interiorAreas=[
    {id:"a",index:0,label:"Interior 1",runs:[[2,2,2]]},{id:"b",index:1,label:"Interior 2",runs:[[2,3,4]]}];
  const f=fixture({loadComponent:async()=>data});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.ok(f.ctx.fills.includes("#e9784066"));assert.ok(f.ctx.fills.includes("#b777d566"));
  assert.equal(f.element("sandbox-legend").children.length,4);
  const board=new Map(f.ui.session.board);f.ctx.fills=[];f.element("sandbox-regions").checked=false;f.element("sandbox-regions").onchange();
  assert.ok(!f.ctx.fills.includes("#b777d566"));assert.deepEqual(f.ui.session.board,board);assert.equal(f.ui.session.history.length,0);
});

test("HALT supplies three register queens and enables their exterior setup",async t=>{
  const f=fixture({loadComponent:async()=>({...component("state_caps/halt_state_top.txt"),context:{kind:"halt-local",notes:[]}})});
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

test("sandbox replays a queen capture of an occupied target and the replacement on its designated defender square",async t=>{
  const data=component(),original={source,width:8,height:8,pieces:[[1,1,"queensW"],[2,2,"pawnsW"]]};
  data.template=original;data.policy=compileWhiteCapturePolicy(original);
  data.arrangement={id:"replacement",label:"Explicit replacement fixture",setup:[["1,1","bishopsW"],["2,1","rooksW"]]};
  const f=fixture({loadComponent:async()=>data});t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("sandbox-setup").checked=true;f.element("sandbox-setup").onchange();
  f.element("sandbox-setup-x").value="2";f.element("sandbox-setup-y").value="3";f.element("sandbox-setup-form").onsubmit(submit);
  f.element("sandbox-setup").checked=false;f.element("sandbox-setup").onchange();
  for(const [id,value]of [["from-x","2"],["from-y","3"],["to-x","2"],["to-y","2"]])f.element(`sandbox-${id}`).value=value;
  f.element("sandbox-move-form").onsubmit(submit);
  assert.equal(f.ui.session.cursor,1);const turn=f.ui.session.turns[0];
  assert.equal(turn.black.captured,"pawnsW");assert.deepEqual(turn.white.from,[1,1]);assert.equal(turn.white.piece,"bishopsW");
  assert.equal(f.ui.session.board.get("2,2"),"bishopsW");assert.equal(f.ui.session.board.get("2,1"),"rooksW","The nearer new rook does not displace the original square priority");
  f.element("sandbox-undo").onclick();assert.equal(f.ui.session.board.get("2,2"),"pawnsW");assert.equal(f.ui.session.board.get("1,1"),"bishopsW");
  f.element("sandbox-redo").onclick();assert.equal(f.ui.session.board.get("2,2"),"bishopsW");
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

test("the setup locator, coordinate form and board drag all relocate the selected exterior queen",async t=>{
  const f=fixture();t.after(()=>f.ui.destroy());await f.ui.ready;
  const toggle=f.element("sandbox-setup"),queens=f.element("sandbox-queens");
  toggle.checked=true;toggle.onchange();queens.children[1].onclick();
  assert.equal(f.element("sandbox-setup-queen").value,"Q2");
  const first=[...f.ui.session.queenPosition("Q1")];
  f.element("sandbox-setup-x").value="-25";f.element("sandbox-setup-y").value="-30";
  f.element("sandbox-setup-form").onsubmit(submit);
  assert.deepEqual(f.ui.session.queenPosition("Q2"),[-25,-30]);
  queens.children[1].onclick();
  const canvas=f.element("sandbox-board"),event=(x,y)=>({clientX:x,clientY:y,pointerId:1,preventDefault(){}});
  canvas.listeners.pointerdown(event(400,250));
  canvas.listeners.pointermove(event(448,274));canvas.listeners.pointerup(event(448,274));
  assert.deepEqual(f.ui.session.queenPosition("Q2"),[-23,-31]);
  assert.deepEqual(f.ui.session.queenPosition("Q1"),first);
  assert.equal(f.ui.session.cursor,0);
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

test("sandbox displays actual blue entry while permitting an available blue target",async t=>{
  const template={source:transition,width:8,height:8,pieces:[[2,2,"bishopsB"],[1,1,"pawnsW"],[1,3,"pawnsW"],[3,1,"pawnsW"],[6,6,"pawnsB"]],gateBishopGroups:[[[2,2]]]},
    regions={bounds:{minX:0,maxX:7,minY:0,maxY:7},runs:{corridors:[[5,5,5]],interior:[],transit:[]},entryRays:[]};
  const f=fixture({loadComponent:async()=>({template,arrangement:{id:"a",setup:[]},policy:compileWhiteCapturePolicy(template),regions,context:{notes:[]}})});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.element("sandbox-rule-diagnostics").hidden,true);
  assert.equal(f.ui.play([2,2],[5,5]).ok,true);assert.equal(f.ui.session.releaseStopped,true);
  assert.equal(f.element("sandbox-rule-diagnostics").hidden,false);
  assert.match(f.element("sandbox-rule-diagnostics").children[0].textContent,/Black bishop.*actually occupies blue entrance square \(5,5\)/);
  assert.equal(f.ui.session.board.get("2,2"),undefined);assert.equal(f.ui.session.board.get("5,5"),"bishopsB");
  assert.equal(f.ui.session.history.length,1,"Only the actual Black bishop move belongs to played history");
  f.element("sandbox-undo").onclick();assert.equal(f.element("sandbox-rule-diagnostics").hidden,true);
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
  const dead=worker,retried=client.request({kind:"release"});assert.notEqual(dead,worker);
  worker.onmessage({data:{id:worker.messages[0].id,ok:true,reply:{ok:false}}});assert.equal((await retried).reply.ok,false);
  const broken=client.request({kind:"component"});worker.onmessageerror();await assert.rejects(broken,/could not be read/);
  const silentClient=createSandboxWorkerClient(FakeWorker,10);
  await assert.rejects(silentClient.request({kind:"release"}),/timed out/);silentClient.destroy();
  client.destroy();assert.equal(worker.stopped,true);
});

test("sandbox loads only local template/policy work and explains pass, setup, and no-limit semantics",async()=>{
  const [html,worker]=await Promise.all(["black-deviation-sandbox.html","review/deviations/black-deviation-sandbox-worker.js"].map(name=>readFile(new URL(`../../src/${name}`,import.meta.url),"utf8")));
  assert.match(html,/not legal chess pass moves/);assert.match(html,/no move limit or 50-move draw/);
  assert.match(html,/Entering setup restarts this experiment/);assert.match(html,/aria-live="polite"/);
  assert.doesNotMatch(worker,/white-capture-policies\.json|black-deviation-audit\.json/);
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
  const template={source:"transitions/crossing.txt",width:44,height:44,pieces:[[20,22,"pawnsW"],[20,20,"bishopsB"]]};
  const f=fixture({loadComponent:async()=>({...component(),template,policy:compileWhiteCapturePolicy(template)})});t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.ok(f.ctx.fills.includes("#f478b655"));assert.equal(f.element("sandbox-stationary-legend").hidden,false);
  f.ctx.fills=[];f.element("sandbox-regions").checked=false;f.element("sandbox-regions").onchange();
  assert.ok(f.ctx.fills.includes("#f478b655"));assert.equal(f.element("sandbox-stationary-legend").hidden,false);
});

test("state queen controls prepare a local probe and wait for the worker before committing a turn",async t=>{
  const pending=deferred();let sent;
  const f=fixture({loadComponent:async()=>{
    const data=component(),template={...data.template,width:10,height:10,pieces:[[1,1,"pawnsW"],[7,7,"pawnsB"]]};
    return {...data,template,policy:compileWhiteCapturePolicy(template),queenStops:[[3,3]]};
  },loadRelease:context=>{sent=context;return pending.promise;}});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("sandbox-state-queen").checked=true;f.element("sandbox-state-queen").onchange();
  assert.deepEqual(f.ui.session.stateQueenPosition,[3,3]);assert.equal(f.element("sandbox-state-queen-form").hidden,false);
  const turn=f.ui.play([7,7],[7,6]);assert.equal(f.ui.busy,true);assert.equal(f.ui.session.cursor,0);
  assert.deepEqual(sent.options.stateQueen,[3,3]);assert.equal(f.element("sandbox-move").disabled,true);
  pending.resolve({ok:true,from:[3,3],to:[3,4],piece:"queensW",captured:null,role:"queen-release",reason:"Checked continuation.",release:{version:1,source,status:"continuing",sequence:[]}});
  assert.equal((await turn).ok,true);assert.equal(f.ui.busy,false);assert.deepEqual(f.ui.session.stateQueenPosition,[3,4]);
  assert.match(f.element("sandbox-release-status").textContent,/continuing/);
  f.element("sandbox-undo").onclick();assert.deepEqual(f.ui.session.stateQueenPosition,[3,3]);
  f.element("sandbox-redo").onclick();assert.deepEqual(f.ui.session.stateQueenPosition,[3,4]);
  f.element("sandbox-state-queen").checked=false;f.element("sandbox-state-queen").onchange();
  assert.equal(f.ui.session.stateQueenPosition,null);assert.equal(f.ui.session.cursor,0);
});

test("the human Black Pass button sends coordless release history and Undo/Redo restores the full turn",async t=>{
  const pending=deferred();let sent;
  const f=fixture({loadComponent:async()=>{const data=component(),template={...data.template,width:10,height:10,pieces:[[7,7,"pawnsB"]]};
    return {...data,template,policy:compileWhiteCapturePolicy(template),queenStops:[[3,3]]};},loadRelease:context=>{sent=context;return pending.promise;}});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("sandbox-state-queen").checked=true;f.element("sandbox-state-queen").onchange();
  const before=new Map(f.ui.session.board),played=f.element("sandbox-pass").onclick();
  assert.equal(f.ui.busy,true);assert.equal(f.element("sandbox-pass").disabled,true);assert.equal(sent.options.history.at(-1).pass,true);
  assert.equal(sent.options.history.at(-1).from,undefined);
  pending.resolve({ok:true,from:[3,3],to:[3,4],piece:"queensW",captured:null,role:"queen-release",reason:"Continue after Black passes.",release:{status:"continuing"}});
  await played;assert.deepEqual(f.ui.session.stateQueenPosition,[3,4]);assert.equal(f.ui.session.history[0].pass,true);
  assert.match(f.element("sandbox-history").children[0].children[0].textContent,/passes/);
  f.element("sandbox-undo").onclick();assert.deepEqual(f.ui.session.board,before);assert.deepEqual(f.ui.session.stateQueenPosition,[3,3]);
  f.element("sandbox-redo").onclick();assert.deepEqual(f.ui.session.stateQueenPosition,[3,4]);assert.equal(f.element("sandbox-pass").disabled,false);
});

test("sandbox presents a non-state queen endpoint and allows Undo to resume another branch",async t=>{
  const f=fixture({loadComponent:async()=>{
    const data=component(),template={...data.template,width:10,height:10,pieces:[[1,1,"queensW"],[1,4,"pawnsB"]]};
    return {...data,template,policy:compileWhiteCapturePolicy(template),queenStops:[[3,3]]};
  }});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("sandbox-state-queen").checked=true;f.element("sandbox-state-queen").onchange();
  assert.equal(f.ui.play([1,4],[1,3]).ok,true);
  assert.equal(f.element("sandbox-turn").textContent,"Queen endpoint");assert.equal(f.element("sandbox-move").disabled,true);
  assert.match(f.element("sandbox-release-status").textContent,/first non-state White queen/);
  f.element("sandbox-undo").onclick();assert.equal(f.element("sandbox-move").disabled,false);
  assert.equal(f.element("sandbox-turn").textContent,"Black to move");
});

test("an unsafe guardian continuation is displayed as stopped, without a sandbox pass or game outcome",async t=>{
  const f=fixture({loadComponent:async()=>{
    const data=component(),template={...data.template,width:10,height:10,pieces:[[7,7,"pawnsB"]]};
    return {...data,template,policy:compileWhiteCapturePolicy(template),queenStops:[[3,3]]};
  },loadRelease:async()=>({ok:false,status:"unsafe-guardian-capture",reason:"The capture exposes a rook to the entrance ray."})});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("sandbox-state-queen").checked=true;f.element("sandbox-state-queen").onchange();
  assert.equal((await f.ui.play([7,7],[7,6])).ok,true);
  assert.equal(f.element("sandbox-turn").textContent,"White stopped");assert.equal(f.element("sandbox-move").disabled,true);
  assert.match(f.element("sandbox-release-status").textContent,/Stopped:.*entrance ray/);
  assert.match(f.element("sandbox-release-status").textContent,/No win or loss is inferred/);
  const label=f.element("sandbox-history").children[0].children[0].children[0].textContent;
  assert.match(label,/White stopped/);assert.doesNotMatch(label,/passes/);assert.equal(f.ui.session.outcome,null);
  assert.equal(f.ui.play([7,6],[7,5]).ok,false);assert.equal(f.ui.session.cursor,1);
  f.element("sandbox-undo").onclick();assert.equal(f.element("sandbox-move").disabled,false);
  f.element("sandbox-redo").onclick();assert.equal(f.element("sandbox-turn").textContent,"White stopped");
  assert.equal(f.element("sandbox-move").disabled,true);
});

test("sandbox distinguishes a nested hypothetical guardian threat from the actual stopped board",async t=>{
  const rejection={rejectedCandidate:{from:[1,1],to:[2,2],piece:"pawnsW",captured:"bishopsB"},
    blackReply:{from:[1,2],to:[1,1],piece:"pawnsB",captured:null},
    violations:[{kind:"initially-immobile-black-piece-mobile",origin:[2,3],from:[2,3],to:[1,2],piece:"bishopsB"}]};
  const f=fixture({loadComponent:async()=>{
    const data=component(),template={...data.template,width:10,height:10,pieces:[[1,1,"pawnsW"],[7,7,"pawnsB"]]};
    return {...data,template,policy:compileWhiteCapturePolicy(template),queenStops:[[3,3]]};
  },loadRelease:async()=>({ok:false,status:"context-required",guardianCaptureRejected:true,reason:"Adjoining geometry is required; this guardian was declined.",
    analysis:{stage:"assembly-context",guardianRejection:rejection}})});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("sandbox-state-queen").checked=true;f.element("sandbox-state-queen").onchange();
  assert.equal((await f.ui.play([7,7],[7,6])).ok,true);
  assert.equal(f.element("sandbox-turn").textContent,"White stopped");assert.equal(f.element("sandbox-rule-diagnostics").hidden,false);
  const labels=f.element("sandbox-rule-diagnostics").children.map(item=>item.textContent);
  assert.match(labels[0],/Rejected guardian capture, not played.*Hypothetical Black reply.*Neither move was played/);
  assert.match(labels[1],/Hypothetical result.*initially immobile Black bishop/);
  assert.equal(f.ui.session.history.length,1);assert.equal(f.ui.session.board.get("1,1"),"pawnsW");
  assert.equal(f.ui.session.board.get("7,6"),"pawnsB");assert.equal(f.ui.session.outcome,null);
  f.element("sandbox-undo").onclick();assert.equal(f.element("sandbox-rule-diagnostics").hidden,true);
});

test("an edited setup that unlocks an original Black rook remains visible and stops play even with release probing off",async t=>{
  const f=fixture({loadComponent:async()=>{
    const data=component(),template={...data.template,width:10,height:10,pieces:[[3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],[7,7,"pawnsB"]]};
    return {...data,template,arrangement:{...data.arrangement,setup:[["3,2",null]]},policy:compileWhiteCapturePolicy(template)};
  }});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  assert.equal(f.ui.session.stateQueenOrigin,null);assert.equal(f.ui.session.board.get("3,3"),"rooksB");
  assert.equal(f.element("sandbox-turn").textContent,"Invalid setup");assert.equal(f.element("sandbox-move").disabled,true);
  assert.match(f.element("sandbox-release-status").textContent,/Invalid setup:.*originally immobile Black rook/);
  assert.equal(f.ui.play([7,7],[7,6]).ok,false);assert.equal(f.ui.session.history.length,0);
  f.element("sandbox-reset").onclick();assert.equal(f.element("sandbox-turn").textContent,"Invalid setup");
  assert.match(f.element("sandbox-status").textContent,/Invalid setup/);
  assert.equal(f.ui.session.outcome,null);assert.equal(f.element("sandbox-move").disabled,true);
});

test("a late release calculation cannot write into a newly selected arrangement",async t=>{
  const pending=deferred();
  const f=fixture({loadComponent:async(source,id)=>{
    const data=component(source,id),template={...data.template,width:10,height:10,pieces:[[7,7,"pawnsB"]]};
    return {...data,template,policy:compileWhiteCapturePolicy(template),queenStops:[[3,3]]};
  },loadRelease:()=>pending.promise});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  f.element("sandbox-state-queen").checked=true;f.element("sandbox-state-queen").onchange();
  const turn=f.ui.play([7,7],[7,6]);f.element("sandbox-arrangement").value="b";await f.element("sandbox-arrangement").onchange();
  pending.resolve({ok:false,reason:"Search exhausted.",release:{status:"inconclusive"}});
  assert.equal((await turn).ok,false);assert.equal(f.ui.session.arrangement.id,"b");assert.equal(f.ui.session.cursor,0);
  assert.equal(f.ui.session.board.get("7,7"),"pawnsB");assert.equal(f.ui.busy,false);
});

test("all-interior configuration pages expose bounded evidence and load their exact setup",async t=>{
  const configuration={id:"inside-1",originalBlackArrangementId:"b",label:"Initial · queen (3,3)",setup:[["3,3","queensW"]],stateQueenOrigin:[3,3]},calls=[];
  const f=fixture({loadConfigurationPage:async payload=>{calls.push(payload);return {page:{offset:0,total:1,nextOffset:1,complete:true,configurations:[configuration]},
    results:payload.audit?[{status:"inconclusive",coverage:{endpoints:1,failures:0,inconclusive:1,unresolved:2,blackMoves:32},cases:[{status:"inconclusive",reason:"Unexpanded Black replies remain."}]}]:null};},
    loadConfiguration:async()=>{const data=component();return {...data,arrangement:configuration,stateQueen:[3,3],queenStops:[[2,2],[3,3]],
      policy:compileWhiteCapturePolicy({...data.template,width:10,height:10,pieces:[...data.template.pieces,[3,3,"queensW"]],stateQueenOrigins:[[3,3]]})};}});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  await f.element("sandbox-config-browse").onclick();assert.match(f.element("sandbox-config-status").textContent,/1–1 of 1/);
  assert.equal(f.element("sandbox-config-next").disabled,true);assert.equal(f.element("sandbox-config-select").children.length,1);
  await f.element("sandbox-config-audit").onclick();assert.equal(calls[1].audit,true);
  assert.match(f.element("sandbox-config-results").children[0].textContent,/1 endpoints, 0 failures, 2 unresolved; 32 Black replies/);
  f.element("sandbox-config-budget").value="standard";f.element("sandbox-config-budget").onchange();
  await f.element("sandbox-config-browse").onclick();await f.element("sandbox-config-audit").onclick();
  assert.equal(calls.at(-1).budget,"standard");assert.match(f.element("sandbox-config-limits").textContent,/Standard budget/);
  await f.element("sandbox-config-load").onclick();assert.deepEqual(f.ui.session.stateQueenPosition,[3,3]);
  assert.equal(f.element("sandbox-arrangement").value,"b");
  assert.equal(f.element("sandbox-state-queen-x").value,"3");assert.equal(f.element("sandbox-state-queen-y").value,"3");
  assert.equal(f.element("sandbox-state-queen").checked,true);assert.equal(f.ui.session.arrangement.id,"inside-1");
});

test("cancelling configuration work discards a late page without changing the board",async t=>{
  const pending=deferred(),f=fixture({loadConfigurationPage:()=>pending.promise});t.after(()=>f.ui.destroy());await f.ui.ready;
  const before=new Map(f.ui.session.board),job=f.element("sandbox-config-browse").onclick();assert.equal(f.element("sandbox-config-cancel").disabled,false);
  f.element("sandbox-config-cancel").onclick();pending.resolve({page:{offset:0,total:0,nextOffset:0,complete:true,configurations:[]}});await job;
  assert.match(f.element("sandbox-config-status").textContent,/cancelled/);assert.deepEqual(f.ui.session.board,before);
});

test("configuration witnesses retain abstract Black passes and White waits in their displayed order",async t=>{
  const f=fixture({loadConfigurationPage:async()=>({page:{offset:0,total:1,configurations:[{id:"test",label:"Test"}]},
    results:[{status:"inconclusive",cases:[{status:"inconclusive",reason:"Bounded projection",witness:[
      {side:"B",kind:"pass",pass:true},{side:"W",kind:"wait"},{side:"B",from:[2,3],to:[2,2],piece:"pawnsB"}]}]}]})});
  t.after(()=>f.ui.destroy());await f.ui.ready;
  const before=new Map(f.ui.session.board);await f.element("sandbox-config-audit").onclick();
  const sequence=f.element("sandbox-config-results").children[0].children.find(node=>node.tagName==="DETAILS").children[1].children;
  assert.equal(sequence.length,3);assert.match(sequence[0].textContent,/Black: abstract pass.*local board unchanged/);
  assert.match(sequence[1].textContent,/White: abstract wait/);assert.match(sequence[2].textContent,/Black: pawn/);
  assert.deepEqual(f.ui.session.board,before);
});

test("the sandbox explains a relocated critical pawn’s original interior for the tested configuration",async t=>{
  const pawn={origin:[2,4],square:[2,3],areaId:source+"@0,0/interior-2",ply:2};
  const f=fixture({loadConfigurationPage:async()=>({page:{offset:0,total:1,configurations:[{id:"selected",label:"Queen setup"}]},
    results:[{status:"inconclusive",cases:[{status:"inconclusive",reason:"Search limit reached.",criticalPawn:pawn,
      witness:[{side:"B",piece:"pawnsB",from:[2,4],to:[2,3]},{side:"W",piece:"queensW",from:[1,2],to:[2,3],captured:"pawnsB"}]}]}]})});
  t.after(()=>f.ui.destroy());await f.ui.ready;const board=new Map(f.ui.session.board);
  await f.element("sandbox-config-audit").onclick();
  const texts=f.element("sandbox-config-results").children[0].children.map(node=>node.textContent);
  assert.ok(texts.some(text=>text.includes("captured the critical pawn on (2,3). The pawn began on (2,4).")&&text.includes("originally in Interior 2")));
  assert.deepEqual(f.ui.session.board,board);assert.equal(f.element("sandbox-pass").disabled,false);
});

test("configuration pages explain provided setup counts without turning them into tested continuation results",async t=>{
  const configuration={id:"interior",label:"Queen (3,3)",setup:[["3,3","queensW"]],stateQueenOrigin:[3,3]},calls=[];
  const f=fixture({loadConfigurationPage:async request=>{calls.push(request);return {
    page:{offset:0,total:1,complete:true,configurations:[configuration]},
    setupInventory:{configurations:1,confinementValidInitialSetups:0,confinementInvalidInitialSetups:0,confinementContextInitialSetups:1,unexpandedContinuations:1}
  };}});
  t.after(()=>f.ui.destroy());await f.ui.ready;await f.element("sandbox-config-browse").onclick();
  assert.equal(calls.length,1);assert.equal(calls[0].audit,false,"Rendering counts must not trigger continuation testing");
  assert.match(f.element("sandbox-config-status").textContent,/0 valid, 0 violations, 1 requiring context.*1 continuations were not expanded/);
  assert.match(f.element("sandbox-config-status").textContent,/not a successful queen-release continuation/);
  assert.equal(f.element("sandbox-config-results").children.length,0);
});

test("changing a component terminates its release worker without blocking inventory work",async t=>{
  const original=globalThis.Worker,workers=[];
  globalThis.Worker=class {
    constructor(){this.messages=[];workers.push(this);}
    postMessage(message){this.messages.push(message);if(message.kind==="release")return;
      let data;if(message.kind==="inventory")data={inventory:[{source,arrangements:[{id:"a",label:"Initial"},{id:"b",label:"Second"}]}]};
      else {data=component(source,message.arrangementId);data.template={...data.template,width:10,height:10,pieces:[[7,7,"pawnsB"]]};data.policy=compileWhiteCapturePolicy(data.template);data.queenStops=[[3,3]];}
      queueMicrotask(()=>this.onmessage({data:{id:message.id,ok:true,...data}}));
    }
    terminate(){this.stopped=true;}
  };
  const f=fixture({useWorker:true});t.after(()=>{f.ui.destroy();globalThis.Worker=original;});await f.ui.ready;
  f.element("sandbox-state-queen").checked=true;f.element("sandbox-state-queen").onchange();
  const turn=f.ui.play([7,7],[7,6]),releaseWorker=workers.find(worker=>worker.messages.some(message=>message.kind==="release"));assert.ok(releaseWorker);
  f.element("sandbox-arrangement").value="b";await f.element("sandbox-arrangement").onchange();
  assert.equal(releaseWorker.stopped,true);assert.equal((await turn).ok,false);
  assert.equal(f.ui.session.arrangement.id,"b");assert.equal(f.ui.busy,false);assert.equal(workers[0].stopped,undefined);
});
