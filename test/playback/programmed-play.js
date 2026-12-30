import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {ProgrammedPlay} from "../../src/playback/programmed-play.js";
import {PlaybackControls} from "../../src/playback/playback-controls.js";
import {SparseGame} from "../../src/chess/game.js";
import {PositionStore} from "../../src/chess/position-store.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {ComponentPlayback} from "../../src/playback/component-lines.js";

function fixture() {
  const game={turn:"W",positionVersion:0,history:[],store:{},outcome:null};
  const expected=()=>({from:[0,game.history.length],to:[1,game.history.length],piece:`queens${game.turn}`,edge:{id:"next",text:"Recorded move"}});
  const playback={paused:null,complete:false,deviation:null,get choices(){return this.paused?[]:[expected()];},
    prepare(){this.sync();},sync(){const first=game.history.findIndex(move=>move.to[0]!==1);this.paused=first<0?null:"Deviation";this.deviation=first<0?null:{index:first,move:game.history[first]};},
    next(){const move=expected();return game.move(move.from,move.to);}};
  game.move=async(from,to)=>{const move={from:[...from],to:[...to],piece:`queens${game.turn}`,captured:null};game.history.push(move);game.turn=game.turn==="W"?"B":"W";game.positionVersion++;playback.sync();return {ok:true,move};};
  game.undo=()=>{const move=game.history.pop();game.turn=move.piece.at(-1);game.positionVersion++;playback.sync();};
  let proposals=0,executions=0,unsupported=false;
  const opponent={async propose(){proposals++;return unsupported?{ok:false,reason:"No approved policy covers this position."}:{ok:true,from:[3,game.history.length],to:[4,game.history.length],reason:"Supported defense"};},
    async play(g,p){executions++;const result=await g.move(p.from,p.to);g.history.at(-1).responseCertificate=true;return result;}};
  const controller=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,blackFor:()=>opponent,whiteFor:()=>opponent});
  return {game,playback,controller,set unsupported(v){unsupported=v;},get proposals(){return proposals;},get executions(){return executions;}};
}

test("adherence reuses retained history and rechecks the tail, changed departure and Undo branch",()=>{
  const {game,playback,controller:c}=fixture();
  for(let i=0;i<512;i++)game.history.push({piece:i%2?"queensB":"queensW"});
  let reads=0;
  const get=c.records.get.bind(c.records);
  c.records.get=move=>{reads++;return get(move);};
  assert.equal(c.evaluate().kind,"mainline");
  assert.equal(reads,512);
  for(let i=0;i<10;i++)assert.equal(c.evaluate().kind,"mainline");
  assert.equal(reads,522,"a redraw only rechecks the last physical move");
  playback.deviation={index:510};
  assert.ok(c.evaluate().unverifiedReply);
  assert.equal(reads,524,"changing the departure only rechecks the affected plies");
  c.records.set(game.history.at(-1),{matches:true,verified:true});
  assert.equal(c.evaluate().kind,"strategy");
  const milestone={square:[1,3],ply:512};
  game.history.at(-1).whiteResponse={marchMilestone:milestone};
  assert.equal(c.evaluate().marchMilestone,milestone);
  game.history.push({piece:"pawnsW"});
  assert.equal(c.evaluate().marchMilestone,milestone);
  game.history.splice(511);
  game.history.push({piece:"queensB"});
  assert.ok(c.evaluate().unverifiedReply);
  playback.deviation=null;
  assert.equal(c.evaluate().kind,"mainline");
});

test("moving the departure earlier and later uses the correct surviving responder history",()=>{
  const {game,playback,controller:c}=fixture();
  for(let i=0;i<1000;i++)game.history.push({piece:i%2?"pawnsB":"pawnsW"});
  c.evaluate();
  for(const index of [997,900,995,999,896]){
    playback.deviation={index};
    const result=c.evaluate();
    assert.equal(result.firstDeviator,index%2?"B":"W");
    assert.equal(Boolean(result.unverifiedReply),index<999);
  }
  game.history.length=897;
  assert.equal(c.evaluate().firstDeviator,"W");
  playback.deviation=null;
  assert.equal(c.evaluate().kind,"mainline");
});

test("the first background checks limit the unchecked suffix of a short main-line game",async()=>{
  const {game,playback,controller}=fixture();
  playback.machine=true;
  const checked=[];
  controller.whiteFor=async()=>({checkpointHistory(board){checked.push(board.history.length);return true;}});
  for(let ply=1;ply<=4608;ply++){
    game.history.push({piece:ply%2?"queensW":"queensB"});
    const job=controller.checkpointMainline();
    if(job)assert.ok(await job);
  }
  assert.deepEqual(checked,[...Array.from({length:32},(_,i)=>(i+1)*128),4608]);
  // No redraw happened above. The first status request after a deviation
  // should still use the background prefix and recheck its live tail.
  let reads=0;
  const get=controller.records.get.bind(controller.records);
  controller.records.get=move=>{reads++;return get(move);};
  playback.deviation={index:4608};
  game.history.push({piece:"pawnsW"},{piece:"pawnsB"});
  assert.ok(controller.evaluate().unverifiedReply);
  assert.equal(reads,3);
  game.history.length=4608;
  playback.deviation=null;
  assert.equal(controller.evaluate().kind,"mainline");
});

test("long main-line play checks its physical history in the background and cancels disposed games",async()=>{
  const {game,playback,controller}=fixture();
  playback.machine=true;
  game.store.manifest={kings:{black:[],white:[]}};
  game.dynamic=new Map();
  let release,started;
  const gate=new Promise(resolve=>{release=resolve;});
  const entering=new Promise(resolve=>{started=resolve;});
  let checks=0;
  controller.whiteFor=async()=>({async checkpointHistory(board,current){
    checks++;assert.equal(board,game);started();await gate;return current();
  }});
  for(let index=0;index<2047;index++)game.history.push({from:[0,index],to:[1,index],piece:index%2?"queensB":"queensW"});
  assert.equal(controller.checkpointMainline(),undefined);
  assert.ok((await controller.move()).ok);
  await entering;
  assert.equal(controller.checkpointMainline(),undefined);
  controller.cancelCheckpoint();
  playback.paused="Deviation";
  assert.equal(controller.checkpointMainline(),undefined);
  release();
  playback.paused=null;
  const valid=controller.checkpointMainline();
  assert.equal(await valid,true);
  assert.equal(checks,2);
  const abandoned=controller.checkpointMainline();
  controller.getGame=()=>null;
  assert.equal(await abandoned,false);
  assert.equal(checks,2);
});

test("the full White response owns its single king check after a Black departure",async()=>{
  for(const win of [false,true]){
    const {controller,game}=fixture();
    assert.ok((await controller.move()).ok);
    assert.ok((await controller.move([2,3],[2,4])).ok);
    let scans=0;
    controller.whiteFor=()=>({
      proposeKingCapture(){scans++;return win?{ok:true,terminalKingCapture:true,from:[0,1],to:[0,5]}:null;},
      propose(){return this.proposeKingCapture()??{ok:true,from:[0,1],to:[0,2]};},
      play:(board,proposal)=>board.move(proposal.from,proposal.to)
    });
    const action=await controller.refresh();
    assert.equal(action.kind,"response");
    assert.equal(Boolean(action.endsGame),win);
    assert.ok((await controller.move(action.from,action.to)).ok);
    assert.deepEqual(game.history.at(-1).to,win?[0,5]:[0,2]);
    assert.equal(scans,1);
  }
});

test("kingless main-line playback defers the responder and an edited king restores terminal priority", async () => {
  const {game, controller} = fixture();
  game.store.manifest = {kings: {black: []}};
  game.dynamic = new Map();
  let loads = 0;
  controller.whiteFor = () => {
    loads++;
    return {proposeKingCapture: () => ({ok: true, terminalKingCapture: true})};
  };
  assert.equal((await controller.refresh()).kind, "mainline");
  assert.equal(loads, 0);
  game.dynamic.set("1,2", "kingsB");
  game.positionVersion++;
  assert.equal((await controller.refresh()).terminalKingCapture, true);
  assert.equal(loads, 1);
});

test("a delayed responder record updates adherence when another physical move already follows it",async()=>{
  const {game,playback,controller:c}=fixture();
  await c.move([0,0],[7,0]);
  await c.refresh();
  let entered,release;
  const started=new Promise(resolve=>entered=resolve);
  const ready=new Promise(resolve=>release=resolve);
  playback.prepare=async()=>{entered();await ready;playback.sync();};
  const reply=c.move();
  await started;
  await game.move([0,2],[6,2]);
  assert.ok(c.evaluate().unverifiedReply);
  release();
  assert.ok((await reply).ok);
  assert.equal(c.evaluate().unverifiedReply,undefined);
  assert.equal(c.evaluate().firstDeviator,"W");
});

test("preview, single step and manual exact reply share one cached decision and certificate",async()=>{
  const f=fixture(),c=f.controller;
  const mainline=await c.refresh();assert.equal(mainline.kind,"mainline");
  assert.equal((await c.move([0,0],[7,0])).ok,true);
  const action=await c.refresh();assert.equal(action.kind,"response");
  assert.equal(await c.refresh(),action);assert.equal(f.proposals,1);
  assert.equal((await c.move(action.from,action.to)).ok,true);
  assert.equal(f.executions,1);assert.equal(f.game.history.at(-1).responseCertificate,true);
  await c.refresh();assert.equal(c.action.deviatorTurn,true);
  assert.equal(c.evaluate().title,"Black can force a draw");
  assert.equal(c.evaluate().bothDeviated,undefined);
});

test("a different defender move stays unknown, and Undo restores first-deviator policy",async()=>{
  const f=fixture(),c=f.controller;
  await c.move([0,0],[7,0]);await c.refresh();
  await c.move([3,1],[9,1]);await c.refresh();
  assert.equal(c.evaluate().bothDeviated,true);assert.equal(c.evaluate().kind,"unknown");
  f.game.undo();c.invalidate();await c.refresh();
  assert.equal(c.evaluate().title,"Black can force a draw");assert.equal(c.action.ok,true);
  f.game.undo();c.invalidate();await c.refresh();assert.equal(c.evaluate().kind,"mainline");
});

test("Black first deviation gives White the same supported and unsupported semantics",async()=>{
  const f=fixture(),c=f.controller;await c.move();
  await c.move([0,1],[7,1]);await c.refresh();assert.equal(c.evaluate().title,"White winning");
  f.unsupported=true;c.invalidate();await c.refresh();
  assert.equal(c.evaluate().kind,"unknown");assert.match(c.action.reason,/No approved policy/);
});

test("when no dummy move is available, manual deviator play keeps the responder armed",async()=>{
  const f=fixture(),c=f.controller;c.setBoth(true);
  await c.move([0,0],[7,0]);await c.refresh();await c.move();await c.refresh();
  const count=f.proposals;assert.equal(c.action.deviatorTurn,true);assert.equal(c.action.ok,false);assert.equal(f.proposals,count);
  assert.equal(c.automaticEnabled,true);
  await c.move([3,2],[9,2]);await c.refresh();
  assert.equal(c.action.ok,true);assert.equal(f.proposals,count+1);assert.equal(c.evaluate().kind,"strategy");
});

test("pending strategy and replaced position discard stale proposals",async()=>{
  const f=fixture();await f.controller.move([0,0],[7,0]);
  let resolve,game=f.game;
  const c=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>f.playback,
    blackFor:()=>({propose:()=>new Promise(done=>resolve=done)}),whiteFor:()=>{throw Error("Unexpected");}});
  const pending=c.refresh();await new Promise(done=>setImmediate(done));
  assert.equal(c.action,null);assert.ok(c.pending);
  game={...game,positionVersion:999};c.invalidate();resolve({ok:true,from:[0,0],to:[1,1]});
  assert.equal(await pending,null);assert.equal(c.action,null);
});

test("a refresh for a new board version can finish while an old decision is still checking", async () => {
  const {controller, game} = fixture();
  await controller.move([0, 0], [7, 0]);
  let releaseOld;
  let attempts = 0;
  controller.blackFor = () => ({
    propose() {
      if (++attempts === 1) return new Promise(resolve => { releaseOld = resolve; });
      return {ok: true, from: [2, 3], to: [2, 4]};
    },
  });
  const old = controller.refresh();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(controller.decision.phase, "checking");
  game.positionVersion++;
  const current = await controller.refresh();
  releaseOld({ok: false, reason: "Obsolete decision"});
  assert.equal(await old, null);
  assert.equal(controller.decision.phase, "ready");
  assert.equal(controller.action, current);
  assert.equal(controller.pending, null);
});

test("a successful manual reply before verification is unknown without asserting a known deviation",async()=>{
  const f=fixture(),c=f.controller;await c.move([0,0],[7,0]);
  let resolve;
  c.blackFor=()=>({propose:()=>new Promise(done=>resolve=done)});
  const pending=c.refresh();await new Promise(done=>setImmediate(done));
  assert.equal((await c.move([3,1],[4,1])).ok,true);
  // The cancelled check would have proposed exactly the move the human played.
  // It was never verified before play, so neither adherence nor deviation is known.
  resolve({ok:true,from:[3,1],to:[4,1]});assert.equal(await pending,null);
  const evaluation=c.evaluate();
  assert.equal(evaluation.kind,"unknown");assert.equal(evaluation.bothDeviated,false);
  assert.equal(evaluation.unverifiedReply,true);assert.match(evaluation.reason,/before its programmed reply was verified/);
  await c.refresh();assert.equal(c.action.manual,true);assert.match(c.action.reason,/before its programmed reply was verified/);
  assert.doesNotMatch(c.action.reason,/Both sides have left|departed from its exact/);
});

test("input stops are not missing programmed responses and are cached without strategy work",async()=>{
  const f=fixture();f.controller.getPrompt=()=>({message:"Choose an input"});
  const action=await f.controller.refresh();assert.equal(action.input,true);assert.equal(f.proposals,0);
  assert.equal((await f.controller.move()).input,true);assert.equal(f.game.history.length,0);
});

test("chapter requests share one preparation and discard a superseded board", async t => {
  const {templates} = JSON.parse(await readFile(new URL("../../src/data/templates.json", import.meta.url)));
  const root = new URL("../../src/data/positions/small-inc/", import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("manifest.json", root)));
  const game = new SparseGame(new PositionStore(manifest, templates, root.href));
  const playback = new MachinePlayback(game, {validateMoves:false});
  let releaseOld;
  let requests = 0;
  const original = ComponentPlayback.attach;
  t.mock.method(ComponentPlayback, "attach", async (...args) => {
    if (++requests === 1) await new Promise(resolve => { releaseOld = resolve; });
    return original(...args);
  });
  const first = playback.prepare();
  const joined = playback.prepare();
  assert.equal(requests, 1);
  game.reset();
  await playback.prepare();
  releaseOld();
  await Promise.all([first, joined]);
  assert.equal(requests, 2);
  assert.equal(playback.chapters.length, 1);
});

test("a cancelled main-line decision cannot commit after an awaited legality check", async t => {
  t.mock.method(globalThis, "fetch", async url => ({ok:true,json:async () => JSON.parse(await readFile(new URL(url)))}));
  const {templates} = JSON.parse(await readFile(new URL("../../src/data/templates.json", import.meta.url)));
  const root = new URL("../../src/data/positions/small-inc/", import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("manifest.json", root)));
  const game = new SparseGame(new PositionStore(manifest, templates, root.href));
  const playback = await MachinePlayback.attach(game);
  const controller = new ProgrammedPlay({getGame:() => game, getPlayback:() => playback,
    whiteFor:() => ({proposeKingCapture:() => null})});
  await controller.refresh();
  let enter, release;
  const entered = new Promise(resolve => { enter = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  t.mock.method(game, "validatePattern", async () => { enter(); await gate; return true; });
  const pending = controller.move();
  await entered;
  controller.invalidate();
  release();
  assert.equal((await pending).cancelled, true);
  assert.equal(game.history.length, 0);
});

test("pausing a dispatched response cancels its deferred legality commit",async()=>{
  const f=fixture(),c=f.controller;await c.move([0,0],[7,0]);
  let enter,release;const entered=new Promise(done=>enter=done),gate=new Promise(done=>release=done);
  c.blackFor=()=>({propose:async()=>({ok:true,from:[3,1],to:[4,1]}),
    async play(game,proposal,{isCurrent}){enter();await gate;if(!isCurrent())return {ok:false,cancelled:true};return game.move(proposal.from,proposal.to);}});
  c.invalidate();await c.refresh();const pending=c.move();await entered;
  c.setBoth(false);c.invalidate();release();
  assert.equal((await pending).cancelled,true);assert.equal(f.game.history.length,1);
  assert.equal(c.automaticEnabled,false);
});

test("changing the input cancels an in-flight defensive S-square choice from the form or board",async()=>{
  for(const manual of [false,true]){
    const {game,controller}=fixture();
    await controller.move([0,0],[7,0]);
    let begin,finish;
    const started=new Promise(resolve=>{begin=resolve;}),gate=new Promise(resolve=>{finish=resolve;});
    controller.blackFor=()=>({
      propose:()=>({ok:false,input:true,blackInput:{from:[3,1]}}),
      async resolveInput(){begin();await gate;return {ok:true,from:[3,1],to:[5,3]};},
      play(){assert.fail("The superseded input has no physical reply");}
    });
    controller.invalidate();await controller.refresh();
    const move=manual?controller.move([3,1],[5,3]):controller.move(null,null,{submitBlackInput:true});
    await started;
    controller.invalidate();finish();
    assert.equal((await move).cancelled,true);
    assert.equal(game.history.length,1);
    assert.ok((await controller.refresh()).blackInput);
  }
});

for(const throws of [false,true])test(`a failed programmed dispatch ${throws?"exception":"result"} stays stopped instead of retrying automatically`,async()=>{
  const f=fixture(),c=f.controller;await c.move([0,0],[7,0]);let attempts=0;
  c.blackFor=()=>({propose:async()=>({ok:true,from:[3,1],to:[4,1]}),
    async play(){attempts++;if(throws)throw Error("Move no longer available");return {ok:false,message:"Move no longer available"};}});
  c.invalidate();await c.refresh();assert.equal((await c.move()).ok,false);
  assert.equal((await c.refresh()).ok,false);assert.equal((await c.move()).ok,false);
  assert.equal(attempts,1);assert.match(c.action.reason,/no longer available/);assert.equal(c.evaluate().kind,"unknown");
});

test("automatic side flags and Play/Pause state remain consistent",async()=>{
  const f=fixture(),c=f.controller;c.setAutomatic("W",true);assert.equal(c.sideEnabled,true);
  assert.equal(c.bothAutomatic,false,"One automatic side leaves the button as Play; Play enables both");
  await c.move();assert.equal(c.sideEnabled,false);assert.equal(c.automaticEnabled,true);
  c.setBoth(true);assert.deepEqual(c.automatic,{W:true,B:true});
  assert.equal(c.bothAutomatic,true);
  c.setBoth(false);assert.deepEqual(c.automatic,{W:false,B:false});
});

test("White-only automatic mainline crosses component boundaries without invoking the deviation responder",async t=>{
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
  const root=new URL("../../src/data/positions/small-inc/",import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",root)));
  const game=new SparseGame(new PositionStore(manifest,templates,root.href.replace(/\/$/,"")));
  const playback=await MachinePlayback.attach(game,{validateMoves:false,lockHistory:true});
  const c=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,
    blackFor:()=>{throw Error("Mainline must stay available");},whiteFor:()=>({proposeKingCapture:async()=>null,propose:()=>{throw Error("White mainline is not a deviation");}})});
  c.setAutomatic("W",true);
  const components=new Set();
  const controls=new PlaybackControls({step:async()=>{const r=await c.move();await c.refresh();return r;},
    previous:()=>{},canAdvance:()=>c.sideEnabled&&c.current()&&c.action.ok,visit:()=>playback.visit});
  for(let i=0;i<100;i++){
    const action=await c.refresh();assert.equal(action.ok,true,action.reason);components.add(playback.instance.key);
    if(game.turn==="W")await controls.play();else await c.move(action.from,action.to);
  }
  controls.pause();assert.equal(game.history.length,100);assert.ok(components.size>1);
  assert.equal(c.evaluate().kind,"mainline");
  assert.ok(Object.isFrozen(game.history.at(-1)),"manual moves share the viewer's completed history");
  assert.ok(Object.isFrozen(game.history.at(-2)),"automatic moves are complete too");
  assert.ok(playback.previous());
  c.invalidate();
  assert.equal((await c.move()).ok,true);
  assert.equal(c.evaluate().kind,"mainline");
});

test("main viewer exposes one playback surface and keeps review tools at the top",async()=>{
  const html=await readFile(new URL("../../src/index.html",import.meta.url),"utf8");
  for(const id of ["black-plays-automatically","white-plays-automatically","next-move-message"])assert.ok(html.includes(`id="${id}"`));
  for(const id of ["component-line","demo-component","attach-line","detach-line","inc-demo","strategy-reply","white-strategy-reply"])assert.ok(!html.includes(`id="${id}"`));
  assert.ok(html.indexOf('id="playback-debug"')<html.indexOf('<aside'));
  assert.match(html,/white-deviation-review\.html/);
  assert.match(html,/black-deviation-sandbox\.html/);
});
