import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {componentLabel} from "../../../src/ui/component-names.js";
import {boardCameraShortcut,zoomBoardCamera} from "../../../src/ui/board-camera-shortcuts.js";

const code=(await readFile(new URL("../../../src/viewer/machine-strategy-ui.js",import.meta.url),"utf8"))
  .replace(/^import .*\r?\n/gm,"").replace("export function setupMachineStrategyUI","function setupMachineStrategyUI");
const flush=async()=>{for(let i=0;i<6;i++)await new Promise(resolve=>setImmediate(resolve));};
function fixture({placements=[{source:"test",origin:[0,0]}],onAnalyze=()=>{},onInspect=()=>null,isBusy=()=>false,preview,context={}}={}) {
  const elements=new Map(),stats={analyses:0,inspections:0,requests:[]};
  const element=id=>{
    if(!elements.has(id))elements.set(id,{checked:false,hidden:true,textContent:"",open:false,
      classList:{toggle(){}},getContext:()=>context,replaceChildren(){},focus(){},setPointerCapture(){},
      addEventListener(type,handler){this["on"+type]=handler;},showModal(){this.open=true;},close(){this.open=false;}});
    return elements.get(id);
  };
  let game={store:{},turn:"B",positionVersion:1,history:[{piece:"queensW"}]};
  const scope={componentLabel,boardCameraShortcut,zoomBoardCamera,Option:class {},document:{getElementById:element},setTimeout,clearTimeout,queueMicrotask,
    fetch:async url=>{stats.requests.push(url);return {ok:true,text:async()=>"{}",json:async()=>({})};},
    MachineStrategy:class {
      useOverlay(){}
      async placements(bounds){return typeof placements==="function"?placements(bounds):placements;}
      async analyze(game,placement,options){stats.analyses++;assert.equal(options.overlay,true);await onAnalyze(placement);return {green:new Map([[placement.origin.join(),{summaryOnly:true}]])};}
      async at(){stats.inspections++;return onInspect();}
      preview(){return preview;}
    }};
  scope.loadReviewedStrategy=async()=>({MachineStrategy:scope.MachineStrategy,approvals:await (await scope.fetch("./data/reviews/component-redesign-reviews.json")).text()});
  vm.createContext(scope);vm.runInContext(code,scope);
  const ui=scope.setupMachineStrategyUI({getGame:()=>game,isBusy,render(){},pause(){},pieceImages:()=>new Map()});
  return {ui,game,stats,element,replaceGame:()=>{game={...game,store:{}};}};
}

test("opening the overlay on a different machine reuses its signed table and rechecks the new position",async()=>{
  const f=fixture(),frame=()=>f.ui.frame({minX:-10,maxX:10,minY:-10,maxY:10},10,{fillRect(){}},()=>[0,0]);
  f.element("strategy-overlay").checked=true;
  for(let pass=0;pass<2;pass++){
    if(pass)f.replaceGame();
    frame();await flush();frame();
    await new Promise(resolve=>setTimeout(resolve,45));await flush();
    assert.equal(f.stats.analyses,pass+1);
  }
  assert.equal(f.stats.requests.filter(url=>url.endsWith("capture-redesign-overlay.json")).length,1);
});

test("turning off capture squares exits inspection and restores ordinary board clicks",()=>{
  const {ui,element}=fixture();
  const inspect=element("strategy-inspect"),overlay=element("strategy-overlay");
  inspect.checked=true;inspect.onchange();
  assert.equal(overlay.checked,true);
  assert.equal(ui.inspect([0,0]),true);
  overlay.checked=false;overlay.onchange();
  assert.equal(inspect.checked,false);
  assert.equal(ui.inspect([0,0]),false);
});

test("clicking an empty square supersedes a pending capture inspection",async()=>{
  let finish;
  const f=fixture({onInspect:()=>new Promise(resolve=>{finish=resolve;})});
  const frame=()=>f.ui.frame({minX:-1,maxX:1,minY:-1,maxY:1},10,{fillRect(){}},()=>[0,0]);
  f.element("strategy-overlay").checked=true;
  f.element("strategy-inspect").checked=true;
  frame();await flush();frame();
  for(let i=0;i<100&&!f.element("strategy-status").textContent.includes("matched arrangements");i++)
    await new Promise(resolve=>setTimeout(resolve,5));
  assert.equal(f.ui.inspect([0,0]),true);
  assert.equal(f.ui.inspect([1,0]),true);
  finish(null);await flush();
  assert.match(f.element("strategy-status").textContent,/No current approved capture/);
});

test("a held pointer anchors keyboard and wheel zoom in the capture preview",async()=>{
  let mark;
  const context={fillRect(x,y,w){if(this.fillStyle==="#fff")mark={x:x+w/2,y:y+w/2,scale:w/.6};}};
  const preview={bounds:{minX:-40,maxX:40,minY:-40,maxY:40},current:{text:"Capture"},node:0,
    board:new Map([["0,0","queensW"]]),externalGuards:[],choices:[]};
  const f=fixture({context,preview,onInspect:()=>({context:{cat:{componentSource:"test"}},captures:[{worldFrom:[1,1]}],target:[0,0]})});
  const canvas=f.element("strategy-preview-board"),dialog=f.element("strategy-preview");
  Object.assign(canvas,{width:800,height:600,tagName:"CANVAS",getBoundingClientRect:()=>({left:60,top:10,width:400,height:300})});
  f.element("strategy-overlay").checked=true;f.element("strategy-inspect").checked=true;
  const frame=()=>f.ui.frame({minX:-1,maxX:1,minY:-1,maxY:1},10,{fillRect(){}},()=>[0,0]);
  frame();await flush();frame();
  for(let i=0;i<100&&!f.element("strategy-status").textContent.includes("matched arrangements");i++)
    await new Promise(resolve=>setTimeout(resolve,5));
  f.ui.inspect([0,0]);await flush();assert.ok(dialog.open);
  const pointer={button:0,pointerId:1,clientX:325,clientY:145},key=k=>dialog.onkeydown({key:k,target:canvas,preventDefault(){}});
  const anchored=()=>[(530-mark.x)/mark.scale,(270-mark.y)/mark.scale];
  canvas.onpointerdown(pointer);const before=anchored(),initial=mark.scale;
  key("q");assert.ok(mark.scale>initial);canvas.onwheel({...pointer,deltaY:-1,preventDefault(){}});
  for(let i=0;i<2;i++)assert.ok(Math.abs(anchored()[i]-before[i])<1e-10);
  canvas.onpointerup(pointer);key("f");assert.equal(mark.x,400);assert.equal(mark.y,300);
});

test("panning retains green squares and reuses completed arrangements; moves invalidate them and inspection is lazy",async()=>{
  const f=fixture(),bounds={minX:-10,maxX:10,minY:-10,maxY:10};let fills=0;
  const ctx={fillRect(){fills++;}},screen=()=>[0,0];
  f.element("strategy-overlay").checked=true;
  f.ui.frame(bounds,10,ctx,screen);await flush();
  f.ui.frame(bounds,10,ctx,screen);await new Promise(resolve=>setTimeout(resolve,45));await flush();
  assert.equal(f.stats.analyses,1);assert.equal(f.stats.inspections,0);
  const pan={...bounds,maxX:20};
  f.ui.frame(pan,10,ctx,screen);assert.ok(fills>0,"Previously loaded green squares remain drawn during a pan");
  await new Promise(resolve=>setTimeout(resolve,45));await flush();
  assert.equal(f.stats.analyses,1,"Panning over the same placement doesn't classify it again");
  f.element("strategy-inspect").checked=true;assert.equal(f.ui.inspect([0,0]),true);await flush();
  assert.equal(f.stats.inspections,1,"Only the clicked square requests its full certificate");
  f.game.positionVersion++;fills=0;
  f.ui.frame(pan,10,ctx,screen);assert.equal(fills,0,"Old-version green squares are never drawn");
  await new Promise(resolve=>setTimeout(resolve,45));await flush();assert.equal(f.stats.analyses,2);
});

test("the overlay displays every visible placement, including connectors after the sixth component",async()=>{
  // More than the 64-entry reuse cache as well: cache eviction must not erase
  // green squares belonging to the current viewport.
  const placements=Array.from({length:70},(_,i)=>({source:i===6?"connector":"test",origin:[i,0]}));
  const f=fixture({placements}),bounds={minX:-1,maxX:75,minY:-1,maxY:2},drawn=new Set();
  const ctx={fillRect(x){drawn.add(x-1);}},screen=x=>[x,0];
  f.element("strategy-overlay").checked=true;
  f.ui.frame(bounds,10,ctx,screen);await flush();f.ui.frame(bounds,10,ctx,screen);
  for(let i=0;i<100 && !f.element("strategy-status").textContent.includes("70 matched arrangements");i++)
    await new Promise(resolve=>setTimeout(resolve,5));
  assert.equal(f.stats.analyses,70,"Do not silently skip the seventh and later components");
  f.ui.frame(bounds,10,ctx,screen);
  assert.equal(drawn.size,70,"All current green squares remain visible despite cache eviction");
  assert.ok(drawn.has(6));assert.ok(drawn.has(69));
  assert.doesNotMatch(f.element("strategy-status").textContent,/zoom closer/);
});

test("a one-square pan exposes cached approved captures at each viewport edge",async()=>{
  const placements=[[3,3],[2,5],[5,2],[5,7],[7,5]].map(origin=>({source:"test",origin}));
  const f=fixture({placements}),drawn=new Set(),ctx={fillRect(x,y){drawn.add([x-1,y-2].join());}};
  f.element("strategy-overlay").checked=true;
  const frame=b=>f.ui.frame(b,20,ctx,(x,y)=>[x,y]);
  const initial={minX:3,maxX:6,minY:3,maxY:6};
  frame(initial);await flush();frame(initial);
  for(const [bounds,expected] of [[initial,["3,3"]],
    [{minX:2,maxX:7,minY:2,maxY:7},placements.map(p=>p.origin.join())]]) {
    frame(bounds);await new Promise(r=>setTimeout(r,60));
    drawn.clear();frame(bounds);
    assert.deepEqual([...drawn].sort(),expected.sort());
  }
  assert.equal(f.stats.analyses,placements.length,"Camera motion reuses previously checked arrangements");
});

test("an interrupted lookup retries at the same viewport and position",async()=>{
  let busy=false,finish,enter;
  const started=new Promise(resolve=>enter=resolve);
  const held=new Promise(resolve=>finish=resolve);
  const f=fixture({isBusy:()=>busy,onAnalyze:async()=>{enter();await held;}});
  f.element("strategy-overlay").checked=true;
  const frame=()=>f.ui.frame({minX:0,maxX:5,minY:0,maxY:5},20,{fillRect(){}},()=>[0,0]);
  frame();await flush();frame();await started;
  busy=true;finish();await flush();
  busy=false;frame();
  await new Promise(resolve=>setTimeout(resolve,60));await flush();
  assert.match(f.element("strategy-status").textContent,/1 approved capture squares/);
  assert.equal(f.stats.analyses,2);
});

test("moving from a reviewed position to empty exterior clears its capture count",async()=>{
  const f=fixture({placements:b=>b.minX<100?[{source:"test",origin:[0,0]}]:[]});
  f.element("strategy-overlay").checked=true;
  const frame=x=>f.ui.frame({minX:x,maxX:x+8,minY:0,maxY:8},20,{fillRect(){}},()=>[0,0]);
  frame(0);await flush();frame(0);await new Promise(r=>setTimeout(r,60));
  assert.match(f.element("strategy-status").textContent,/1 approved capture squares/);
  frame(1000);await new Promise(r=>setTimeout(r,60));
  assert.match(f.element("strategy-status").textContent,/0 approved capture squares/);
});

test("a position change cancels the remaining overlay work instead of drawing stale results",async()=>{
  let release,entered;
  const started=new Promise(resolve=>{entered=resolve;});
  const paused=new Promise(resolve=>{release=resolve;});
  const f=fixture({placements:Array.from({length:8},(_,i)=>({source:"test",origin:[i,0]})),
    onAnalyze:async()=>{entered();await paused;}});
  const bounds={minX:-1,maxX:10,minY:-1,maxY:2};let fills=0;
  const ctx={fillRect(){fills++;}},screen=()=>[0,0];
  f.element("strategy-overlay").checked=true;
  f.ui.frame(bounds,10,ctx,screen);await flush();f.ui.frame(bounds,10,ctx,screen);await started;
  f.game.positionVersion++;release();await flush();
  assert.equal(f.stats.analyses,1);
  f.element("strategy-overlay").checked=false;f.element("strategy-overlay").onchange();
  f.ui.frame(bounds,10,ctx,screen);assert.equal(fills,0);
});
