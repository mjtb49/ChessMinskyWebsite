import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {SparseGame} from "../dist/game.js";
import {PositionStore} from "../dist/position-store.js";
import {WhiteStrategy} from "../dist/white-strategy.js";

const code=(await readFile(new URL("../dist/white-strategy-ui.js",import.meta.url),"utf8"))
  .replace(/^import .*\r?\n/gm,"").replace("export function setupWhiteStrategyUI","function setupWhiteStrategyUI");
const flush=async()=>{for(let i=0;i<5;i++)await new Promise(resolve=>setImmediate(resolve));};
const deferred=()=>{let resolve;return {promise:new Promise(done=>resolve=done),resolve:value=>resolve(value)};};
function fixture({onPropose=null,onPlay=null,onInspect=null,makeStrategy=null}={}) {
  const elements=new Map(),stats={proposals:0,plays:0,inspections:0,created:0,cancelled:0,disposed:0};
  const element=id=>{
    if(!elements.has(id)){const classes=new Set();elements.set(id,{checked:false,disabled:false,textContent:"",classList:{
      toggle(name,enabled){if(enabled)classes.add(name);else classes.delete(name);},contains:name=>classes.has(name)}});}
    return elements.get(id);
  };
  let game={store:{},history:[{piece:"queensB"}],positionVersion:1,turn:"W",outcome:null},busy=false,playing=false;
  let proposal={ok:true,from:[1,1],to:[2,2],piece:"pawnsW",captured:"queensB"};
  const scope={document:{getElementById:element},queueMicrotask};
  vm.createContext(scope);vm.runInContext(code,scope);
  const ui=scope.setupWhiteStrategyUI({getGame:()=>game,isBusy:()=>busy,isPlaying:()=>playing,
    render(){},pause(){},createStrategy:store=>{stats.created++;return makeStrategy?makeStrategy(store):{
      async propose(current,options){stats.proposals++;return onPropose?onPropose(current,options):proposal;},
      async worldInvariants(){return {inspect:async(current,options)=>{stats.inspections++;return onInspect?onInspect(current,options):{ok:true};}};},
      cancel(){stats.cancelled++;},dispose(){stats.disposed++;},
    };},
    async playResponse(current,strategy,choice,options) {
      stats.plays++;
      if(onPlay)return onPlay(current,choice,options);
      if(!options.isCurrent())return {ok:false,cancelled:true};
      current.history.push({...choice});current.positionVersion++;current.turn="B";
      return {ok:true,message:"White captured the intruder."};
    }});
  return {ui,element,stats,get game(){return game;},setGame:value=>{game=value;},setBusy:value=>{busy=value;},
    setPlaying:value=>{playing=value;},setProposal:value=>{proposal=value;},
    blackMove(){game.history.push({piece:"queensB"});game.positionVersion++;game.turn="W";},
    enable(){element("white-strategy-opponent").checked=true;return element("white-strategy-opponent").onchange();}};
}

test("White auto reply answers pending and subsequent Black moves with one capture each",async()=>{
  const f=fixture();await f.enable();
  assert.equal(f.stats.plays,1);assert.equal(f.game.turn,"B");assert.equal(f.ui.busy,false);
  f.blackMove();await f.ui.afterBlackMove();
  assert.equal(f.stats.plays,2);assert.equal(f.stats.created,1);
  assert.equal(f.element("white-strategy-status").textContent,"White captured the intruder.");
});

test("frame waits for playback, and Undo suppresses automatic repetition but permits an explicit reply",async()=>{
  const f=fixture();f.element("white-strategy-opponent").checked=true;
  f.setPlaying(true);f.ui.frame();await flush();assert.equal(f.stats.plays,0);
  f.setPlaying(false);f.ui.frame();f.ui.frame();await flush();assert.equal(f.stats.plays,1);
  f.game.history.pop();f.game.turn="W";f.game.positionVersion++;f.ui.afterUndo();
  f.ui.frame();f.ui.frame();await flush();assert.equal(f.stats.plays,1);
  await f.element("white-strategy-reply").onclick();assert.equal(f.stats.plays,2);
  f.blackMove();f.ui.frame();f.ui.afterUndo();await flush();
  assert.equal(f.stats.plays,2,"Undo cancels an already queued response");
});

test("a frame queued just before the board becomes busy retries after the board is released",async()=>{
  const f=fixture();f.element("white-strategy-opponent").checked=true;
  f.ui.frame();f.setBusy(true);await flush();assert.equal(f.stats.proposals,0);
  f.setBusy(false);f.ui.frame();await flush();assert.equal(f.stats.plays,1);
});

test("missing capture coverage stops once and does not manufacture a waiting move",async()=>{
  const f=fixture();f.setProposal({ok:false,reason:"This displaced guardian is outside the supported policy."});
  await f.enable();f.ui.frame();await flush();
  assert.equal(f.stats.proposals,1);assert.equal(f.stats.plays,0);assert.equal(f.game.history.length,1);
  assert.match(f.element("white-strategy-status").textContent,/No supported White response.*displaced guardian/);
  assert.equal(f.element("white-strategy-status").classList.contains("strategy-error"),false);
});

test("a construction invariant failure is visibly distinct from missing White response coverage",async()=>{
  const f=fixture();f.setProposal({ok:false,invariantFailure:true,reason:"An originally immobile Black rook has a legal move."});
  await f.enable();assert.equal(f.stats.plays,0);assert.equal(f.game.history.length,1);
  assert.match(f.element("white-strategy-status").textContent,/Construction rule violation:.*immobile Black rook/);
  assert.equal(f.element("white-strategy-status").classList.contains("strategy-error"),true);
});

test("manual Black moves run only the invariant diagnostic when automatic White replies are off",async()=>{
  const f=fixture({onInspect:async()=>({ok:false,invariantFailure:true,reason:"A boxed bishop gained a legal move."})});
  const before=structuredClone(f.game);await f.ui.afterBlackMove();
  assert.equal(f.stats.inspections,1);assert.equal(f.stats.proposals,0);assert.equal(f.stats.plays,0);
  assert.deepEqual(f.game,before);assert.equal(f.ui.busy,false);assert.equal(f.element("white-strategy-reply").disabled,false);
  assert.match(f.element("white-strategy-status").textContent,/Construction rule violation:.*boxed bishop/);
  assert.equal(f.element("white-strategy-status").classList.contains("strategy-error"),true);
  await f.enable();assert.equal(f.stats.created,1,"The explicit responder reuses the lazy strategy instance");
});

test("a successful manual diagnostic records no White move and does not claim release coverage",async()=>{
  const f=fixture(),before=structuredClone(f.game);await f.ui.afterBlackMove();
  assert.equal(f.stats.inspections,1);assert.equal(f.stats.proposals,0);assert.equal(f.stats.plays,0);
  assert.deepEqual(f.game,before);assert.match(f.element("white-strategy-status").textContent,/No construction rule violation detected.*responses are off/);
  assert.equal(f.element("white-strategy-status").classList.contains("strategy-error"),false);
});

test("a real manual Black pawn move exposes the boxed original rook in the UI before any White response",async()=>{
  const template={source:"test/world_ui",width:10,height:10,pieces:[[5,5,"rooksB"],
    [4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],[0,0,"queensW"]]};
  const manifest={bounds:{minX:0,minY:0,maxX:9,maxY:9},chunkSize:512,chunks:{"0,0":{file:"memory"}},
    maxComponentWidth:10,maxComponentHeight:10,lines:[],states:[],kings:{white:[],black:[]},markers:{},fiftyMoveRule:false};
  const game=new SparseGame(new PositionStore(manifest,[template],"",{"0,0":[[0,0,0,0]]}));
  game.turn="B";assert.equal((await game.move([5,4],[5,3])).ok,true);
  const f=fixture({makeStrategy:store=>new WhiteStrategy(store)});f.setGame(game);
  const before=game.snapshot();await f.ui.afterBlackMove();
  assert.equal(game.history.length,1);assert.equal(game.turn,"W");assert.equal(f.stats.plays,0);
  assert.deepEqual(game.snapshot(),before);
  assert.match(f.element("white-strategy-status").textContent,/Construction rule violation:.*initially immobile Black/);
  assert.equal(f.element("white-strategy-status").classList.contains("strategy-error"),true);
  assert.equal(game.undo(),true);f.ui.afterUndo();
  assert.equal(f.element("white-strategy-status").classList.contains("strategy-error"),false);
});

test("Undo cancels an unfinished manual invariant diagnostic without publishing its late failure",async()=>{
  const entered=deferred(),wait=deferred();
  const f=fixture({onInspect:async(game,{isCurrent})=>{entered.resolve();await wait.promise;
    assert.equal(isCurrent(),false);return {ok:false,invariantFailure:true,reason:"Stale violation"};}});
  const pending=f.ui.afterBlackMove();await entered.promise;
  f.game.history.pop();f.game.positionVersion++;f.game.turn="B";f.ui.afterUndo();wait.resolve();await pending;
  assert.match(f.element("white-strategy-status").textContent,/Move undone/);
  assert.doesNotMatch(f.element("white-strategy-status").textContent,/Stale violation/);
  assert.equal(f.stats.plays,0);assert.equal(f.ui.busy,false);
});

test("a designated gate-guard pawn push reports its deferred response without changing the game",async()=>{
  const f=fixture(),before=structuredClone(f.game);
  const reason="No immediate White response is needed; the gate-guard pawn affects the state queen when it arrives.";
  f.setProposal({ok:false,deferred:true,reason});await f.enable();f.ui.frame();await flush();
  assert.equal(f.stats.proposals,1);assert.equal(f.stats.plays,0);assert.deepEqual(f.game,before);
  assert.equal(f.element("white-strategy-status").textContent,reason);
  assert.doesNotMatch(f.element("white-strategy-status").textContent,/No supported White capture/);
});

test("White UI refuses unrecognized quiet moves, wrong-color moves and malformed HALT proposals",async()=>{
  for(const proposal of [{ok:true,piece:"pawnsW",captured:null},{ok:true,piece:"queensB",captured:"queensW"},
    {ok:true,piece:"pawnsW",captured:null,role:"halt-continuation"},{ok:true,piece:"queensW",captured:null,role:"other-continuation"},
    {ok:true,piece:"queensW",role:"halt-continuation"}]) {
    const f=fixture();f.setProposal(proposal);await f.enable();
    assert.equal(f.stats.plays,0);assert.equal(f.game.history.length,1);
    assert.match(f.element("white-strategy-status").textContent,/neither a White capture nor the authored HALT continuation/);
  }
});

test("White UI dispatches the authored quiet HALT continuation and suppresses its automatic repetition after Undo",async()=>{
  const f=fixture();f.setProposal({ok:true,piece:"queensW",from:[24,16],to:[25,15],captured:null,role:"halt-continuation"});
  await f.enable();assert.equal(f.stats.plays,1);assert.equal(f.game.turn,"B");
  assert.equal(f.game.history.at(-1).captured,null);assert.match(f.element("white-strategy-status").textContent,/prescribed HALT continuation/);
  f.game.history.pop();f.game.turn="W";f.game.positionVersion++;f.ui.afterUndo();f.ui.frame();await flush();
  assert.equal(f.stats.plays,1);await f.element("white-strategy-reply").onclick();assert.equal(f.stats.plays,2);
});

for(const outcome of ["success","failure","throw"])test(`a superseded White proposal cannot publish a late ${outcome}`,async()=>{
  const entered=deferred(),wait=deferred();
  const f=fixture({onPropose:async()=>{entered.resolve();await wait.promise;
    if(outcome==="throw")throw new Error("Stale result");
    return {ok:outcome==="success",piece:"pawnsW",captured:"queensB",reason:"Stale result"};}});
  const pending=f.enable();await entered.promise;
  f.setGame({store:{},history:[],positionVersion:0,turn:"W",outcome:null});
  wait.resolve();await pending;
  assert.equal(f.stats.plays,0);assert.equal(f.ui.busy,false);
  assert.doesNotMatch(f.element("white-strategy-status").textContent,/Stale result|stopped/);
});

test("switching automatic White replies off cancels a pending proposal without later changing its status",async()=>{
  const entered=deferred(),wait=deferred();
  const f=fixture({onPropose:async(game,{isCurrent})=>{entered.resolve();await wait.promise;
    assert.equal(isCurrent(),false);return {ok:true,piece:"pawnsW",captured:"queensB"};}});
  const pending=f.enable();await entered.promise;
  f.element("white-strategy-opponent").checked=false;f.element("white-strategy-opponent").onchange();
  wait.resolve();await pending;
  assert.equal(f.stats.plays,0);assert.equal(f.ui.busy,false);
  assert.equal(f.element("white-strategy-status").textContent,"Automatic White responses off.");
});

test("toggle cancellation reaches a dispatched White response before its move commits",async()=>{
  const entered=deferred(),wait=deferred();
  const f=fixture({onPlay:async(game,proposal,{isCurrent})=>{
    entered.resolve();await wait.promise;
    assert.equal(isCurrent(),false);return {ok:false,cancelled:true};
  }});
  const pending=f.enable();await entered.promise;
  f.element("white-strategy-opponent").checked=false;f.element("white-strategy-opponent").onchange();
  wait.resolve();await pending;
  assert.equal(f.game.history.length,1);assert.equal(f.ui.busy,false);
  assert.equal(f.element("white-strategy-status").textContent,"Automatic White responses off.");
});

test("a pending White proposal yields to playback and can retry afterwards",async()=>{
  const entered=deferred(),wait=deferred();let calls=0;
  const f=fixture({onPropose:async()=>{if(++calls===1){entered.resolve();await wait.promise;}
    return {ok:true,piece:"pawnsW",captured:"queensB"};}});
  const pending=f.enable();await entered.promise;f.setPlaying(true);wait.resolve();await pending;
  assert.equal(f.stats.plays,0);f.setPlaying(false);f.ui.frame();await flush();assert.equal(f.stats.plays,1);
});

test("playback starting during White move validation prevents its commit and permits a later retry",async()=>{
  const entered=deferred(),wait=deferred();let calls=0;
  const f=fixture({onPlay:async(game,proposal,{isCurrent})=>{
    if(++calls===1){entered.resolve();await wait.promise;assert.equal(isCurrent(),false);return {ok:false,cancelled:true};}
    assert.equal(isCurrent(),true);game.history.push({...proposal});game.turn="B";game.positionVersion++;
    return {ok:true,message:"White captured the intruder."};
  }});
  const pending=f.enable();await entered.promise;f.setPlaying(true);wait.resolve();await pending;
  assert.equal(f.game.history.length,1);f.setPlaying(false);f.ui.frame();await flush();
  assert.equal(f.stats.plays,2);assert.equal(f.game.history.length,2);
});

test("White reply is unavailable without a preceding Black move, on Black's turn, or after game end",async()=>{
  for(const change of [game=>{game.history=[];},game=>{game.turn="B";},game=>{game.outcome={result:"draw"};}]) {
    const f=fixture();change(f.game);await f.enable();await f.element("white-strategy-reply").onclick();
    f.ui.frame();await flush();assert.equal(f.stats.proposals,0);
  }
});

test("White UI plays quiet release clearance moves and recorded fallbacks",async()=>{
  for(const proposal of [
    {ok:true,piece:"pawnsW",from:[2,2],to:[2,3],captured:null,role:"queen-release"},
    {ok:true,piece:"bishopsW",from:[2,2],to:[3,3],captured:null,role:"queen-release"},
    {ok:true,piece:"queensW",from:[2,2],to:[3,3],captured:null,role:"main-line-continuation"},
  ]) {
    const f=fixture();f.setProposal(proposal);await f.enable();
    assert.equal(f.stats.plays,1);assert.equal(f.game.turn,"B");
  }
});

test("White UI reports the first non-state queen endpoint without inventing further play",async()=>{
  const f=fixture();f.setProposal({ok:true,piece:"queensW",from:[2,2],to:[3,3],captured:null,role:"queen-release",endpoint:true});
  await f.enable();assert.equal(f.stats.plays,1);assert.match(f.element("white-strategy-status").textContent,/Endpoint reached/);
  f.blackMove();f.setProposal({ok:false,endpoint:true,reason:"First non-state queen endpoint reached."});
  await f.ui.afterBlackMove();assert.equal(f.stats.plays,1);
  assert.equal(f.element("white-strategy-status").textContent,"First non-state queen endpoint reached.");
});

test("changing positions disposes the previous strategy's idle release worker",async()=>{
  const f=fixture();await f.enable();f.ui.cancel();assert.equal(f.stats.cancelled,1);
  f.setGame({store:{},history:[],positionVersion:0,turn:"W",outcome:null});f.ui.frame();
  assert.equal(f.stats.disposed,1);f.ui.frame();assert.equal(f.stats.disposed,1);
});
