import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";
import {ProgrammedPlay,conciseProgrammedReason} from "../dist/programmed-play.js";
import {PlaybackClock,PlaybackControls,playbackTiming,playbackInputPrompt,keyboardPlaybackAction} from "../dist/playback-controls.js";
import {boardCameraShortcut,zoomBoardCamera} from "../dist/board-camera-shortcuts.js";
import {componentFrame,latestMoveCamera,visibleMovePath,queenMoveTour,runQueenMoveTour} from "../dist/move-visuals.js";

const source=(await readFile(new URL("../dist/app.js",import.meta.url),"utf8"))
  .replace(/^import[\s\S]*?;\r?\n/gm,"").replace(/start\(\)\.catch\([\s\S]*$/,"");
function fixture(){
  const nodes=new Map(),queued=[],draw=[],listeners=new Map();
  const context=new Proxy({createPattern:()=>({}),moveTo:(...v)=>draw.push(["from",...v]),lineTo:(...v)=>draw.push(["to",...v]),
    setLineDash:pattern=>draw.push(["dash",...pattern]),stroke(){draw.push(["stroke",this.strokeStyle]);},
    strokeRect(x,y,w,h){draw.push(["square",x+w/2,y+h/2,this.strokeStyle]);},
    fillRect(x,y,w,h){draw.push(["fill",x+w/2,y+h/2,this.fillStyle]);},arc:(x,y)=>draw.push(["circle",x,y])},{get:(o,k)=>o[k]??(()=>{})});
  const node=id=>{if(!nodes.has(id))nodes.set(id,{id,value:"",checked:false,hidden:false,disabled:false,textContent:"",dataset:{},style:{},
    classList:{toggle(){},add(){},remove(){}},getContext:()=>context,addEventListener(){},setAttribute(name,value){this[name]=value;},
    getBoundingClientRect:()=>({width:1000,height:700}),replaceChildren(){},append(){},querySelector:selector=>node(`${id} ${selector}`),scrollIntoView(){},close(){},contains(){return false;}});return nodes.get(id);};
  node("#playback-speed").value="1";
  node("#animate-moves").checked=false;
  const scope={ProgrammedPlay,conciseProgrammedReason,PlaybackClock,PlaybackControls,playbackTiming,playbackInputPrompt,keyboardPlaybackAction,boardCameraShortcut,zoomBoardCamera,componentFrame,latestMoveCamera,visibleMovePath,queenMoveTour,runQueenMoveTour,console,performance,setTimeout,clearTimeout,
    queueMicrotask:callback=>queued.push(callback),requestAnimationFrame:()=>1,cancelAnimationFrame(){},addEventListener(){},devicePixelRatio:1,innerWidth:1000,innerHeight:700,
    document:{hidden:false,querySelector:selector=>selector==="dialog[open]"?null:node(selector),querySelectorAll:()=>[],getElementById:id=>node(`#${id}`),createElement:tag=>node(`new-${tag}`),addEventListener:(name,handler)=>listeners.set(name,handler)},
    Option:class {constructor(text,value){this.text=text;this.value=value;}},
    setupPositionEditor:()=>({}),setupMachineStrategyUI:()=>({cancel(){},frame(){},inspect(){return false;}}),
    blackInputReservedOffsets:()=>[],blackInputBlockedOffsets:()=>[],registerGuidesFor:()=>[],
  };
  vm.createContext(scope);
  vm.runInContext(source+`\nthis.api={programmedPlay,playbackControls,updatePlaybackUi,refreshProgrammedAction,showProgrammedStop,drawComponentPlayback,disposeWhiteResponder,whiteOpponents,stepNextMove,get busy(){return lineUiBusy;},
    setPosition(g,p){game=g;store=g.store;componentPlayback=p;},setBusy(value){lineUiBusy=value;}};`,scope);
  const game={turn:"W",positionVersion:0,history:[],outcome:null,store:{manifest:{id:"fixture",states:[],tutorial:false}}};
  const playback={paused:null,complete:false,baseLength:0,steps:0,choices:[{from:[2,3],to:[4,5],piece:"queensW",edge:{id:"go",text:"State queen travels"}}],sync(){},prepare(){},
    async next(){game.history.push({piece:"queensW",from:[2,3],to:[4,5]});game.turn="B";game.positionVersion++;this.paused="Black deviation";return {ok:true};}};
  scope.api.setPosition(game,playback);
  const setHidden=hidden=>{scope.document.hidden=hidden;listeners.get("visibilitychange")();};
  return {node,scope,api:scope.api,game,playback,queued,draw,setHidden,keydown:listeners.get("keydown")};
}

test("camera keys share the main viewer camera, leave playback keys available, and respect dialogs and editors",async()=>{
  const f=fixture();
  const action=await f.api.programmedPlay.refresh();
  f.api.programmedPlay.refresh=()=>assert.fail("Camera navigation must retain the selected move");
  f.game.store.manifest.bounds={minX:0,maxX:100,minY:0,maxY:100};
  vm.runInContext("desiredCamera={x:50,y:80,scale:10};",f.scope);
  function press(key,properties={}) {
    const event={key,preventDefault(){this.defaultPrevented=true;},...properties};
    f.keydown(event);
    return Boolean(event.defaultPrevented);
  }
  const camera=()=>JSON.parse(vm.runInContext("JSON.stringify(desiredCamera)",f.scope));
  assert.ok(press("w"));assert.equal(camera().y,94);
  assert.ok(press("d"));assert.equal(camera().x,70);
  assert.ok(press("s"));assert.ok(press("a"));assert.deepEqual(camera(),{x:50,y:80,scale:10});
  assert.ok(press("q"));assert.equal(camera().scale,12.5);
  assert.ok(press("e"));assert.equal(camera().scale,10);
  assert.ok(press("f"));assert.equal(camera().x,50);assert.equal(camera().y,50);
  assert.ok(Math.abs(camera().scale-5.31)<1e-10);
  const fitted=camera();
  assert.equal(press("w",{target:{tagName:"INPUT",closest:()=>true}}),false);
  assert.equal(press("f",{ctrlKey:true}),false);
  const lookup=f.scope.document.querySelector;
  f.scope.document.querySelector=selector=>selector==="dialog[open]"?{}:lookup(selector);
  assert.equal(press("q"),false);
  f.scope.document.querySelector=lookup;
  f.node("#position-actions").open=true;
  assert.equal(press("w"),false);press("Escape");
  assert.equal(f.node("#position-actions").open,false);
  let next=0;vm.runInContext("nextLineButton",f.scope).click=()=>next++;
  assert.ok(press("ArrowRight"));assert.equal(next,1);
  assert.deepEqual(camera(),fitted);
  assert.equal(f.api.programmedPlay.action,action);
});

test("switching tabs preserves single-side and two-side playback, including the next scheduled move",async()=>{
  for(const sides of [["W"],["B"],["W","B"]]){
    const f=fixture(),{playbackControls:controls,programmedPlay:program}=f.api;
    f.game.turn=sides[0];
    program.whiteFor=()=>({proposeKingCapture:async()=>null});
    await program.refresh();
    for(const side of sides)program.setAutomatic(side,true);
    let nextTick,moves=0;
    controls.step=async()=>({ok:++moves<2});
    controls.clock={setTimeout(callback){nextTick=callback;return 1;},clearTimeout(){}};
    await controls.play();
    const generation=controls.generation,action=program.action;
    f.setHidden(true);
    assert.equal(controls.running,true);
    assert.equal(controls.generation,generation);
    assert.equal(program.action,action);
    await nextTick();
    assert.equal(moves,2,"the second move runs while the tab is hidden");
    f.setHidden(false);
    assert.equal(f.node("#white-plays-automatically").checked,sides.includes("W"));
    assert.equal(f.node("#black-plays-automatically").checked,sides.includes("B"));
  }
});

test("enabling Follow during an off-line animation shows its landing even on the last move", () => {
  const f=fixture();
  const played={from:[-296,-2327],to:[-296,44],piece:"queensB"};
  f.game.history.push(played);
  f.playback.paused="Deviation";
  f.game.outcome={reason:"king-capture",winner:"B"};
  const follow=f.node("#line-follow");
  f.api.updatePlaybackUi();
  assert.equal(follow.disabled,false);
  vm.runInContext("moveAnimation={game}; requestCamera=async target=>{desiredCamera=target;};",f.scope);
  follow.checked=true;follow.onchange();
  assert.equal(vm.runInContext("moveAnimation",f.scope),null);
  assert.deepEqual(JSON.parse(vm.runInContext("JSON.stringify(desiredCamera)",f.scope)),{x:-295.5,y:44.5,scale:20});
  assert.deepEqual(f.game.history,[played]);
});

test("Show last move frames the current history entry on either line without changing Follow, automatic sides or the selected move", async () => {
  for (const follow of [true,false]) {
    const f=fixture(),button=f.node("#jump-last-move");
    f.node("#line-follow").checked=follow;
    f.api.programmedPlay.setAutomatic("B",true);
    vm.runInContext("requestCamera=async target=>{desiredCamera=target;};",f.scope);
    const camera=()=>JSON.parse(vm.runInContext("JSON.stringify(desiredCamera)",f.scope));
    f.api.updatePlaybackUi();assert.equal(button.disabled,true);

    const first={from:[6,8],to:[10,12],piece:"queensW"};
    const last={from:[42,-2300],to:[42,6],piece:"queensB"};
    f.game.history.push(first);f.api.updatePlaybackUi();
    await button.onclick();assert.deepEqual(camera(),{x:8.5,y:10.5,scale:20});
    f.playback.paused="Deviation";
    f.game.history.push(last);f.game.outcome={reason:"king-capture",winner:"B"};
    const action=await f.api.programmedPlay.refresh();
    f.api.programmedPlay.refresh=()=>assert.fail("Camera navigation must not recompute the next action");
    await button.onclick();assert.deepEqual(camera(),{x:42.5,y:6.5,scale:20});
    assert.equal(f.game.history.at(-1),last);
    assert.equal(f.node("#line-follow").checked,follow);
    assert.equal(f.api.programmedPlay.action,action);
    assert.deepEqual(f.api.programmedPlay.automatic,{B:true,W:false});
    f.game.history.pop();f.game.outcome=null;f.api.updatePlaybackUi();
    await button.onclick();assert.deepEqual(camera(),{x:8.5,y:10.5,scale:20});
    f.api.setBusy(true);f.api.updatePlaybackUi();assert.equal(button.disabled,true);
    f.api.setBusy(false);f.game.history.pop();f.api.updatePlaybackUi();assert.equal(button.disabled,true);
  }
});

test("Show last move takes over a running register tour without its return camera undoing the jump", async () => {
  const f=fixture(),move={from:[-600,0],to:[600,0],piece:"queensB"};
  f.playback.instance={key:"fixture",origin:[0,0],line:{bounds:{minX:-3,minY:-3,maxX:3,maxY:3}}};
  f.game.history.push(move);
  f.node("#animate-moves").checked=true;f.node("#line-follow").checked=true;
  f.scope.matchMedia=()=>({matches:false});
  vm.runInContext("requestCamera=async target=>{camera=target;desiredCamera=target;};",f.scope);
  const animation=vm.runInContext("showMoveAnimation(game.history.at(-1))",f.scope);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(vm.runInContext("moveAnimation?.phase",f.scope),"departure");
  const button=f.node("#jump-last-move");
  assert.equal(button.disabled,false);
  await button.onclick();await animation;
  assert.deepEqual(JSON.parse(vm.runInContext("JSON.stringify(camera)",f.scope)),{x:600.5,y:.5,scale:20});
  assert.equal(vm.runInContext("moveAnimation",f.scope),null);
  assert.deepEqual(f.game.history,[move]);assert.equal(f.node("#line-follow").checked,true);
});

function paintedMove(f) {
  f.draw.length=0;
  f.api.drawComponentPlayback([]);
  return Object.fromEntries(f.draw.filter(call=>call[0]!=="dash"||call.length>1)
    .map(([name,...values])=>[name,values]));
}

test("Show last move briefly paints the played ray and destination, then restores the cached next move",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const f=fixture(),button=f.node("#jump-last-move");
  let finishFraming;
  f.scope.cameraReady=new Promise(resolve=>{finishFraming=resolve;});
  vm.runInContext("requestCamera=async target=>{await cameraReady;camera=desiredCamera=target;};",f.scope);
  const center=([x,y])=>Array.from(vm.runInContext("boardToScreen",f.scope)(x+.5,y+.5));
  const played={from:[5,6],to:[8,9],piece:"queensB"};
  f.game.history.push(played);
  f.api.programmedPlay.whiteFor=()=>({proposeKingCapture:async()=>null});
  const next=await f.api.programmedPlay.refresh();
  f.api.programmedPlay.refresh=()=>assert.fail("Highlighting history must reuse the programmed move");
  assert.deepEqual(paintedMove(f).circle,center(next.to));
  const show=async()=>{await button.onclick();return paintedMove(f);};
  const framing=show();
  t.mock.timers.tick(2000);
  assert.deepEqual(paintedMove(f).circle,center(next.to),"Slow camera loads leave time to see the highlight after framing");
  finishFraming();
  const flash=await framing;
  assert.deepEqual(flash.from,center(played.from));assert.deepEqual(flash.to,center(played.to));
  assert.deepEqual(flash.dash,[7,5]);assert.deepEqual(flash.stroke,["#f3c95c"]);
  assert.deepEqual(flash.square,[...center(played.to),"#f3c95c"]);
  assert.deepEqual(flash.fill,[...center(played.to),"rgba(243,201,92,.32)"]);
  assert.equal(flash.circle,undefined);
  assert.match(f.node("#next-move-message").textContent,/\(2, 3\).*\(4, 5\)/);
  t.mock.timers.tick(1000);
  assert.deepEqual(await show(),flash);
  t.mock.timers.tick(600);
  assert.deepEqual(paintedMove(f),flash,"Repeated clicks renew the highlight");
  t.mock.timers.tick(1000);
  const preview=paintedMove(f);
  assert.equal(preview.square,undefined);assert.deepEqual(preview.circle,center(next.to));
  assert.deepEqual(preview.from,center(next.from));assert.deepEqual(preview.to,center(next.to));
  assert.equal(f.api.programmedPlay.action,next);
});

test("the final capture can be highlighted with its visible ray and destination at sprite scale",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const f=fixture(),played={from:[0,-12000],to:[0,22],piece:"queensW",captured:"kingsB"};
  f.game.history.push(played);f.game.outcome={reason:"king-capture",winner:"W"};
  f.api.updatePlaybackUi();
  vm.runInContext("requestCamera=async target=>{camera=desiredCamera=target;};",f.scope);
  const follow=f.node("#line-follow");follow.checked=true;follow.onchange();
  assert.deepEqual(paintedMove(f),{},"Following alone should not flash a move");
  await f.node("#jump-last-move").onclick();
  const flash=paintedMove(f);
  assert.deepEqual(flash.to,[500,350]);assert.deepEqual(flash.square,[500,350,"#f3c95c"]);
  assert.equal(flash.from[0],500);assert.ok(flash.from[1]>=700&&flash.from[1]<800,"Only the visible part of the long ray is drawn");
  t.mock.timers.tick(2000);assert.deepEqual(paintedMove(f),{});
});

test("a history change or position replacement invalidates a last-move highlight, including during framing",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  for(const pending of [false,true])for(const change of ["undo","advance","replace"]){
    const f=fixture(),played={from:[5,6],to:[8,9],piece:"queensB"};
    f.game.history.push(played);f.api.updatePlaybackUi();
    let finish;
    const cameraReady=new Promise(resolve=>{finish=resolve;});
    f.scope.frame=()=>pending?cameraReady:Promise.resolve();
    vm.runInContext("requestCamera=frame;",f.scope);
    const click=f.node("#jump-last-move").onclick();
    if(!pending){await click;assert.ok(paintedMove(f).square);}
    if(change==="replace")f.api.setPosition({...f.game},f.playback);
    else {
      if(change==="undo")f.game.history.pop();
      else f.game.history.push({from:[2,3],to:[4,5],piece:"queensW"});
      f.game.positionVersion++;
    }
    finish();await click;
    assert.equal(paintedMove(f).square,undefined,change+" must discard the previous highlight");
  }
});

test("actual viewer checkbox and Play/Pause handlers agree for partial automatic play",async()=>{
  const f=fixture();f.api.playbackControls.play=async()=>true;
  await f.api.programmedPlay.refresh();
  const white=f.node("#white-plays-automatically"),black=f.node("#black-plays-automatically"),play=f.node("#line-play");
  white.checked=true;white.onchange();assert.equal(f.api.programmedPlay.automatic.W,true);
  assert.equal(white.checked,true);assert.equal(black.checked,false);assert.match(play.textContent,/Play/);
  play.onclick();assert.equal(white.checked,true);assert.equal(black.checked,true);assert.match(play.textContent,/Pause/);
  play.onclick();assert.equal(white.checked,false);assert.equal(black.checked,false);assert.match(play.textContent,/Play/);
});

test("actual viewer preview and bottom next-move text use the same cached response",async()=>{
  const f=fixture();f.playback.paused="Deviation";f.playback.instance=null;
  const deviation={piece:"bishopsB",from:[1,1],to:[2,2]};f.game.history.push(deviation);f.playback.deviation={index:0,move:deviation};
  const action={ok:true,kind:"response",from:[8,9],to:[11,12],reason:"Prescribed guardian capture",side:"W",game:f.game,version:0,generation:0};
  f.api.programmedPlay.action=action;
  f.api.updatePlaybackUi();f.api.drawComponentPlayback([]);
  assert.match(f.node("#next-move-message").textContent,/\(8, 9\).*\(11, 12\)/);
  assert.doesNotMatch(f.node("#next-move-message").textContent,/Prescribed guardian capture/);
  assert.equal(f.node("#main-line-status strong").textContent,"White winning");
  assert.equal(f.node("#main-line-status em").textContent,f.api.programmedPlay.evaluate().reason,"Off-main-line status retains its concise evaluation");
  assert.equal(f.draw.filter(x=>x[0]==="from").length,1);assert.equal(f.draw.filter(x=>x[0]==="to").length,1);
  assert.equal(f.api.programmedPlay.action,action,"Drawing and status never call a strategy");
});

test("the viewer identifies the deviator's preview as a dummy move and explains a manual stop",()=>{
  const f=fixture();f.playback.paused="Deviation";f.game.turn="B";
  const departure={piece:"bishopsB",from:[1,1],to:[2,2]};
  f.game.history.push(departure);f.playback.deviation={index:0,move:departure};
  f.api.programmedPlay.action={ok:true,kind:"dummy",deviatorTurn:true,from:[25,19],to:[25,18],side:"B",
    game:f.game,version:0,generation:0,reason:"Shuffle the king to a safe square."};
  f.api.updatePlaybackUi();
  const message=f.node("#next-move-message");
  assert.match(message.textContent,/Black dummy move \(25, 19\) → \(25, 18\)/);assert.equal(message.disabled,false);
  const reason="No safe dummy move was found. Choose a move for the deviating side.";
  Object.assign(f.api.programmedPlay.action,{ok:false,reason});f.api.updatePlaybackUi();
  assert.equal(message.textContent,reason);assert.equal(message.disabled,true);
});

test("main-line status restores complete selected-move reasoning for both sides without replanning on redraw",async()=>{
  for(const side of ["W","B"]){
    const f=fixture();f.game.turn=side;
    f.api.programmedPlay.whiteFor=()=>({proposeKingCapture:async()=>null});
    f.playback.instance={key:"status-fixture"};f.playback.node="choice";
    const explanation="Move the state queen through the next gate. Black must guard the critical pawn because abandoning that guard lets White open the wall and release another queen. The gate closes behind the state queen, so she can continue into the next component without allowing a return along her entry route.";
    f.playback.choices=[{from:[2,3],to:[4,5],piece:`queens${side}`,edge:{id:"other",text:"Unselected route"}},
      {from:[4,5],to:[8,9],piece:`queens${side}`,edge:{id:"chosen",text:explanation}}];
    f.playback.automaticWhiteChoice=()=>"chosen";
    const action=await f.api.programmedPlay.refresh();
    f.api.programmedPlay.refresh=()=>assert.fail("Status redraw must reuse the current action");
    for(let i=0;i<3;i++)f.api.updatePlaybackUi();
    assert.equal(f.node("#main-line-status strong").textContent,"Following the main line");
    assert.equal(f.node("#main-line-status em").textContent,`Next — ${side==="W"?"White":"Black"}: ${explanation}`);
    assert.match(f.node("#next-move-message").textContent,/\(4, 5\).*\(8, 9\)/);
    assert.equal(f.api.programmedPlay.action,action);
  }
});

test("main-line notices retain the winning move reason and invalidation removes stale narration",async()=>{
  const f=fixture();
  f.api.programmedPlay.whiteFor=()=>({proposeKingCapture:async()=>null});
  const action=await f.api.programmedPlay.refresh();
  Object.assign(action,{kind:"response",reason:"Capture Black's king; the game ends immediately."});
  vm.runInContext('lineNotice="Camera follows this component.";',f.scope);
  f.api.updatePlaybackUi();
  assert.equal(f.node("#main-line-status em").textContent,"Next — White: Capture Black's king; the game ends immediately. Camera follows this component.");
  f.playback.explanation="Choose how many times White should traverse this input state.";
  f.api.programmedPlay.invalidate();f.api.updatePlaybackUi();
  assert.match(f.node("#main-line-status em").textContent,/Choose how many times/);
  assert.doesNotMatch(f.node("#main-line-status em").textContent,/Capture Black's king|State queen travels/);
});

test("clicking the next-move text centers its origin at piece zoom without playing or replanning",async()=>{
  const f=fixture();f.game.turn="B";
  f.playback.choices=[{from:[23,70],to:[22,69],piece:"bishopsB",edge:{id:"next",text:"Return the gate bishop to its guard square."}}];
  const action=await f.api.programmedPlay.refresh(),button=f.node("#next-move-message");
  f.api.programmedPlay.refresh=()=>assert.fail("Camera focus must not rerun strategy selection");
  assert.equal(button.disabled,false);assert.match(button.title,/piece that will move next/);
  const camera=()=>JSON.parse(vm.runInContext("JSON.stringify(queuedCamera)",f.scope));
  vm.runInContext("desiredCamera={x:100,y:100,scale:0.5};",f.scope);
  button.onclick();assert.deepEqual(camera(),{x:23.5,y:70.5,scale:32});
  vm.runInContext("desiredCamera.scale=60;",f.scope);
  button.onclick();assert.deepEqual(camera(),{x:23.5,y:70.5,scale:60});
  assert.equal(f.game.history.length,0);assert.equal(f.api.programmedPlay.action,action);
  f.game.positionVersion++;f.api.updatePlaybackUi();assert.equal(button.disabled,true);
  vm.runInContext("queuedCamera=null;",f.scope);button.onclick();assert.equal(camera(),null);
  assert.equal(f.game.history.length,0,"Clicking stale text must not act on the previous position");
});

test("actual viewer gives symmetric missing-response warnings, suppressing inputs, cancellation and deviator waits",()=>{
  const f=fixture();
  for(const side of ["W","B"]){
    f.game.turn=side;f.api.showProgrammedStop({ok:false,reason:"No supported local policy"});
    assert.equal(f.node("#strategy-alert").hidden,false);
    assert.equal(f.node("#strategy-alert-title").textContent,`No programmed ${side==="W"?"White":"Black"} response`);
    f.node("#strategy-alert-dismiss").onclick();assert.equal(f.node("#strategy-alert").hidden,true);
    for(const flag of ["input","cancelled","terminal","deviatorTurn","manual"]){f.api.showProgrammedStop({ok:false,[flag]:true});assert.equal(f.node("#strategy-alert").hidden,true);}
  }
});

test("rejected BLACK input stays at the prompt and exposes the validation message",async()=>{
  const f=fixture();
  f.game.turn="B";
  f.playback.needsInput=true;
  f.playback.next=async()=>{throw new Error("Black input must be a nonnegative exact integer.");};
  f.node("#line-input").value="-1";
  f.node("#strategy-alert").hidden=true;
  vm.runInContext("updateGameUi=()=>updatePlaybackUi();",f.scope);
  const rejected=await f.api.stepNextMove();
  assert.equal(rejected.ok,false);
  assert.equal(rejected.input,true);
  assert.equal(f.api.busy,false);
  assert.equal(f.game.history.length,0);
  assert.equal(f.node("#strategy-alert").hidden,true);
  assert.match(f.node("#main-line-status em").textContent,/Black input must be a nonnegative exact integer/);
});

test("switching positions invalidates pending decisions before disposing the old White worker",()=>{
  const f=fixture(),generation=f.api.programmedPlay.generation,calls=[];
  f.api.whiteOpponents.set(f.game.store,{cancel(){assert.ok(f.api.programmedPlay.generation>generation);calls.push("cancel");},dispose(){calls.push("dispose");}});
  f.api.disposeWhiteResponder(f.game.store);
  assert.deepEqual(calls,["cancel","dispose"]);assert.equal(f.api.whiteOpponents.has(f.game.store),false);
  assert.equal(f.api.programmedPlay.action,null);
});

test("a stale actual Move handler cannot release a newer position's busy state",async()=>{
  const f=fixture();let enter,release;
  const entered=new Promise(done=>enter=done),wait=new Promise(done=>release=done);
  f.api.programmedPlay.action={ok:true,from:[2,3],to:[4,5],game:f.game,version:0,generation:0,
    async execute(){enter();await wait;return {ok:false,cancelled:true};}};
  const pending=f.api.stepNextMove();await entered;
  f.api.setPosition({...f.game,positionVersion:10},f.playback);f.api.setBusy(true);f.api.programmedPlay.invalidate();
  release();assert.equal((await pending).cancelled,true);assert.equal(f.api.busy,true);
});
