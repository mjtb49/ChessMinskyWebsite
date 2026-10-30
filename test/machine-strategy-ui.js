import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {componentLabel} from "../dist/component-names.js";

const code=(await readFile(new URL("../dist/machine-strategy-ui.js",import.meta.url),"utf8"))
  .replace(/^import .*\r?\n/gm,"").replace("export function setupMachineStrategyUI","function setupMachineStrategyUI");
const flush=async()=>{for(let i=0;i<6;i++)await new Promise(resolve=>setImmediate(resolve));};
function fixture({placements=[{source:"test",origin:[0,0]}],onAnalyze=()=>{},onPropose=null,onPlay=null,onFetch=()=>{}}={}) {
  const elements=new Map(),stats={proposals:0,plays:0,analyses:0,inspections:0,requests:[]};
  const element=id=>{
    if(!elements.has(id))elements.set(id,{checked:false,hidden:true,textContent:"",open:false,
      classList:{toggle(){}},getContext:()=>({}),addEventListener(){},close(){this.open=false;}});
    return elements.get(id);
  };
  const game={store:{},turn:"B",positionVersion:1,history:[{piece:"queensW"}]};
  let result={ok:true,reason:"Test reply"},playing=false,busy=false;
  const scope={componentLabel,document:{getElementById:element},setTimeout,clearTimeout,queueMicrotask,
    fetch:async url=>{stats.requests.push(url);await onFetch();return {ok:true,text:async()=>"{}"};},
    MachineStrategy:class {
      useOverlay(){}
      async placements(){return placements;}
      async analyze(game,placement,options){stats.analyses++;assert.equal(options.overlay,true);await onAnalyze(placement);return {green:new Map([[placement.origin.join(),{summaryOnly:true}]])};}
      async at(){stats.inspections++;return null;}
    },ReviewedBlackOpponent:class {async propose(){stats.proposals++;return onPropose ? onPropose() : result;}}};
  vm.createContext(scope);vm.runInContext(code,scope);
  const ui=scope.setupMachineStrategyUI({getGame:()=>game,getPlayback:()=>({paused:null}),isBusy:()=>busy,
    isPlaying:()=>playing,render(){},pause(){},pieceImages:()=>new Map(),
    async playResponse(activeGame,opponent,proposal,options){stats.plays++;if(onPlay)return onPlay(game,options);game.history.push({piece:"bishopsB"});game.turn="W";game.positionVersion++;return {ok:true,message:"Black replied"};}});
  return {ui,game,stats,element,setResult:value=>{result=value;},setPlaying:value=>{playing=value;},setBusy:value=>{busy=value;}};
}

for(const takeover of ["toggle","playback"])test(`${takeover} cancels Black's dispatched response before async legality commits`,async()=>{
  let release,enter;const entered=new Promise(resolve=>{enter=resolve;}),wait=new Promise(resolve=>{release=resolve;});
  const f=fixture({onPlay:async(game,{isCurrent=()=>true}={})=>{
    enter();await wait;if(!isCurrent())return {ok:false,cancelled:true};
    game.history.push({piece:"bishopsB"});game.turn="W";game.positionVersion++;return {ok:true,message:"Black replied"};
  }});
  f.element("strategy-opponent").checked=true;const pending=f.ui.afterWhiteMove();await entered;
  if(takeover==="toggle"){f.element("strategy-opponent").checked=false;f.element("strategy-opponent").onchange();}
  else f.setPlaying(true);
  release();await pending;assert.equal(f.game.history.length,1);assert.equal(f.game.turn,"B");
  assert.equal(f.element("strategy-alert").hidden,true);
});

test("a queued Black response retries after another UI action temporarily occupies the board",async()=>{
  const f=fixture();f.element("strategy-opponent").checked=true;f.ui.frame({},1);
  f.setBusy(true);await flush();assert.equal(f.stats.plays,0);
  f.setBusy(false);f.ui.frame({},1);await flush();assert.equal(f.stats.plays,1);
});

test("enabling automatic Black replies immediately answers a pending main-line turn",async()=>{
  const f=fixture(),auto=f.element("strategy-opponent");
  auto.checked=true;auto.onchange();await flush();
  assert.equal(f.stats.plays,1);assert.equal(f.game.turn,"W");
  assert.ok(f.stats.requests.every(url=>!url.includes("capture-overlay")),"The optional display-table download never holds up Black's reply");
  // A subsequent manual White move also replies even with paused === null.
  f.game.history.push({piece:"queensW"});f.game.turn="B";f.game.positionVersion++;
  await f.ui.afterWhiteMove();assert.equal(f.stats.plays,2);
});

test("a stepped White move gets a reply, but autoplay and Undo do not cause duplicate Black moves",async()=>{
  const f=fixture();f.element("strategy-opponent").checked=true;
  f.setPlaying(true);f.ui.frame({},1);await flush();assert.equal(f.stats.plays,0);
  f.setPlaying(false);f.ui.frame({},1);await flush();assert.equal(f.stats.plays,1);
  f.game.history.pop();f.game.turn="B";f.game.positionVersion++;
  f.ui.frame({},1);await flush();assert.equal(f.stats.plays,1,"Undo must not immediately replay the undone reply");
});

test("unsupported replies show a prominent warning, remain stopped, and do not change the game",async()=>{
  const f=fixture();f.setResult({ok:false,reason:"No matching lock"});
  f.element("strategy-opponent").checked=true;await f.ui.afterWhiteMove();
  assert.equal(f.element("strategy-alert").hidden,false);
  assert.match(f.element("strategy-alert-text").textContent,/No programmed Black response.*No matching lock/);
  assert.equal(f.stats.plays,0);assert.equal(f.game.history.length,1);
  f.ui.frame({},1);await flush();assert.equal(f.stats.proposals,1);
  f.element("strategy-alert-dismiss").onclick();assert.equal(f.element("strategy-alert").hidden,true);
});

test("approval inconsistencies are not mislabeled as missing Black responses",async()=>{
  const f=fixture(),reason="Approved strategy inconsistency: recorded White move (2,1) → (2,2) is no longer legal.";
  f.setResult({ok:false,approvalWarning:true,reason});
  f.element("strategy-opponent").checked=true;await f.ui.afterWhiteMove();
  assert.equal(f.element("strategy-alert").hidden,false);
  assert.equal(f.element("strategy-alert-text").textContent,reason);
  assert.match(f.element("strategy-alert-title").textContent,/Approved strategy needs review/);
  assert.equal(f.stats.plays,0);assert.equal(f.game.history.length,1);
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

for(const outcome of ["failure","success","throw"])test(`a superseded reply check cannot publish a late ${outcome}`,async()=>{
  let release,enter;
  const entered=new Promise(resolve=>{enter=resolve;}),pending=new Promise(resolve=>{release=resolve;});
  const f=fixture({onPropose:async()=>{enter();await pending;if(outcome==="throw")throw new Error("Old check failed");return {ok:outcome==="success",reason:"Old check failed"};}});
  f.element("strategy-opponent").checked=true;
  const response=f.ui.afterWhiteMove();await entered;
  // Rapid playback supplies Black's move while the optional opponent checks.
  f.game.history.push({piece:"bishopsB"});f.game.turn="W";f.game.positionVersion++;
  release();await response;
  assert.equal(f.stats.plays,0);assert.equal(f.element("strategy-alert").hidden,true);
  assert.doesNotMatch(f.element("strategy-response-status").textContent,/No programmed|Old check/);
});

test("changing the position during review loading never starts an obsolete proposal",async()=>{
  let release,enter;
  const entered=new Promise(resolve=>{enter=resolve;}),pending=new Promise(resolve=>{release=resolve;});
  const f=fixture({onFetch:async()=>{enter();await pending;}});f.element("strategy-opponent").checked=true;
  const response=f.ui.afterWhiteMove();await entered;
  f.game.history.push({piece:"bishopsB"});f.game.turn="W";f.game.positionVersion++;
  release();await response;
  assert.equal(f.stats.proposals,0);assert.equal(f.stats.plays,0);assert.equal(f.element("strategy-alert").hidden,true);
});

test("a cancelled reply dispatch is not a missing-strategy warning",async()=>{
  const f=fixture({onPlay:async()=>({ok:false,cancelled:true,message:"Position is busy or changed."})});
  await f.element("strategy-reply").onclick();
  assert.equal(f.element("strategy-alert").hidden,true);
  assert.doesNotMatch(f.element("strategy-response-status").textContent,/No programmed/);
});

test("fast playback taking over a pending reply suppresses its warning and permits a later retry",async()=>{
  let release,enter,calls=0;
  const entered=new Promise(resolve=>{enter=resolve;}),pending=new Promise(resolve=>{release=resolve;});
  const f=fixture({onPropose:async()=>{
    if(++calls===1){enter();await pending;return {ok:false,reason:"Intermediate delay-gate position"};}
    return {ok:true,reason:"Ready after playback"};
  }});
  f.element("strategy-opponent").checked=true;
  const response=f.ui.afterWhiteMove();await entered;
  f.setPlaying(true);release();await response;
  assert.equal(f.stats.plays,0);assert.equal(f.element("strategy-alert").hidden,true);
  f.setPlaying(false);f.ui.frame({},1);await flush();
  assert.equal(f.stats.proposals,2);assert.equal(f.stats.plays,1);
});

for(const throws of [false,true])test(`late reply execution ${throws?"exception":"failure"} cannot warn about a newer position`,async()=>{
  let release,enter;
  const entered=new Promise(resolve=>{enter=resolve;}),pending=new Promise(resolve=>{release=resolve;});
  const f=fixture({onPlay:async()=>{enter();await pending;if(throws)throw new Error("Superseded execution");return {ok:false,message:"Superseded execution"};}});
  const response=f.element("strategy-reply").onclick();await entered;
  f.game.history.push({piece:"bishopsB"},{piece:"queensW"});f.game.positionVersion+=2;
  release();await response;
  assert.equal(f.element("strategy-alert").hidden,true);
  assert.doesNotMatch(f.element("strategy-response-status").textContent,/No programmed|Superseded execution/);
});

test("a genuine warning stays readable across moves and later replies until dismissed",async()=>{
  const f=fixture();f.setResult({ok:false,reason:"A real missing defense"});
  await f.element("strategy-reply").onclick();
  const text=f.element("strategy-alert-text").textContent;
  assert.match(text,/A real missing defense/);
  f.game.history.push({piece:"bishopsB"},{piece:"queensW"});f.game.positionVersion+=2;
  f.ui.frame({},1);
  assert.equal(f.element("strategy-alert").hidden,false);
  assert.match(f.element("strategy-alert-context").textContent,/history step 1.*changed/i);
  f.setResult({ok:true,reason:"Valid reply"});await f.element("strategy-reply").onclick();
  assert.equal(f.element("strategy-alert").hidden,false);
  assert.equal(f.element("strategy-alert-text").textContent,text);
  f.element("strategy-alert-dismiss").onclick();f.ui.frame({},1);
  assert.equal(f.element("strategy-alert").hidden,true);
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
