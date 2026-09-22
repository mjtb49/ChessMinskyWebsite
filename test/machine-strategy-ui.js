import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";

const code=(await readFile(new URL("../dist/machine-strategy-ui.js",import.meta.url),"utf8"))
  .replace(/^import .*\r?\n/,"").replace("export function setupMachineStrategyUI","function setupMachineStrategyUI");
const flush=async()=>{for(let i=0;i<6;i++)await new Promise(resolve=>setImmediate(resolve));};
function fixture() {
  const elements=new Map(),stats={proposals:0,plays:0,analyses:0,inspections:0,requests:[]};
  const element=id=>{
    if(!elements.has(id))elements.set(id,{checked:false,hidden:true,textContent:"",open:false,
      classList:{toggle(){}},getContext:()=>({}),addEventListener(){},close(){this.open=false;}});
    return elements.get(id);
  };
  const game={store:{},turn:"B",positionVersion:1,history:[{piece:"queensW"}]};
  let result={ok:true,reason:"Test reply"},playing=false;
  const scope={document:{getElementById:element},setTimeout,clearTimeout,queueMicrotask,
    fetch:async url=>{stats.requests.push(url);return {ok:true,text:async()=>"{}"};},
    MachineStrategy:class {
      useOverlay(){}
      async placements(){return [{source:"test",origin:[0,0]}];}
      async analyze(game,placement,options){stats.analyses++;assert.equal(options.overlay,true);return {green:new Map([["0,0",{summaryOnly:true}]])};}
      async at(){stats.inspections++;return null;}
    },ReviewedBlackOpponent:class {async propose(){stats.proposals++;return result;}}};
  vm.createContext(scope);vm.runInContext(code,scope);
  const ui=scope.setupMachineStrategyUI({getGame:()=>game,getPlayback:()=>({paused:null}),isBusy:()=>false,
    isPlaying:()=>playing,render(){},pause(){},pieceImages:()=>new Map(),
    async playResponse(){stats.plays++;game.history.push({piece:"bishopsB"});game.turn="W";game.positionVersion++;return {ok:true,message:"Black replied"};}});
  return {ui,game,stats,element,setResult:value=>{result=value;},setPlaying:value=>{playing=value;}};
}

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
