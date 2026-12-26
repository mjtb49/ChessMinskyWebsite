import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";
import {ProgrammedPlay,conciseProgrammedReason} from "../../src/playback/programmed-play.js";
import {PlaybackClock,PlaybackControls,playbackTiming,playbackInputPrompt,keyboardPlaybackAction} from "../../src/playback/playback-controls.js";
import {boardCameraShortcut,roundedBoardAxis,shiftBoardCamera,squareCamera,zoomBoardCamera} from "../../src/ui/board-camera-shortcuts.js";
import {SparseGame} from "../../src/chess/game.js";
import {PositionStore} from "../../src/chess/position-store.js";
import {findWhiteKingCapture} from "../../src/chess/king-squares.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {MachineStrategy, ReviewedBlackOpponent} from "../../src/strategy/black/machine-strategy.js";
import {componentFrame,latestMoveCamera,moveFitsCamera,visibleMovePath,MoveAnimation,queenMoveTour,runQueenMoveTour} from "../../src/ui/move-visuals.js";

const source=(await readFile(new URL("../../src/viewer/app.js",import.meta.url),"utf8"))
  .replace(/^import[\s\S]*?;\r?\n/gm,"").replace(/start\(\)\.catch\([\s\S]*$/,"")
  .replace('const {setupMachineStrategyUI} = await import("./machine-strategy-ui.js");',"");
function fixture(){
  const nodes=new Map(),queued=[],draw=[],listeners=new Map();
  const context=new Proxy({createPattern:()=>({}),moveTo(x,y){draw.push(["from",x,y,this.strokeStyle]);},lineTo(x,y){draw.push(["to",x,y,this.strokeStyle]);},
    setLineDash(pattern){draw.push(["dash",...pattern,this.strokeStyle]);},stroke(){draw.push(["width",this.lineWidth,this.strokeStyle]);},
    strokeRect(x,y,w,h){draw.push(["square",x+w/2,y+h/2,this.strokeStyle]);},
    fillRect(x,y,w,h){draw.push(["fill",x+w/2,y+h/2,this.fillStyle]);},arc(x,y){draw.push(["circle",x,y,this.strokeStyle]);}},{get:(o,k)=>o[k]??(()=>{})});
  const node=id=>{if(!nodes.has(id))nodes.set(id,{id,value:"",checked:false,hidden:false,disabled:false,textContent:"",dataset:{},style:{},
    classList:{toggle(){},add(){},remove(){}},getContext:()=>context,setPointerCapture(){},
    focus(){scope.document.activeElement=this;},
    addEventListener(name,handler){listeners.set(id+" "+name,handler);},setAttribute(name,value){this[name]=value;},
    getBoundingClientRect:()=>({width:1000,height:700}),replaceChildren(){},append(){},querySelector:selector=>node(`${id} ${selector}`),scrollIntoView(){},close(){},contains(){return false;}});return nodes.get(id);};
  node("#playback-speed").value="1";
  node("#animate-moves").checked=false;
  const scope={attachMoveHistory:()=>()=>{},ProgrammedPlay,conciseProgrammedReason,PlaybackClock,PlaybackControls,playbackTiming,playbackInputPrompt,keyboardPlaybackAction,boardCameraShortcut,zoomBoardCamera,componentFrame,latestMoveCamera,moveFitsCamera,visibleMovePath,MoveAnimation,queenMoveTour,runQueenMoveTour,console,performance,setTimeout,clearTimeout,
    roundedBoardAxis,shiftBoardCamera,squareCamera,
    queueMicrotask:callback=>queued.push(callback),requestAnimationFrame:()=>1,cancelAnimationFrame(){},addEventListener(){},devicePixelRatio:1,innerWidth:1000,innerHeight:700,
    document:{hidden:false,querySelector:selector=>selector==="dialog[open]"?null:node(selector),querySelectorAll:()=>[],getElementById:id=>node(`#${id}`),createElement:tag=>node(`new-${tag}`),addEventListener:(name,handler)=>listeners.set(name,handler)},
    Option:class {constructor(text,value){this.text=text;this.value=value;}},
    setupPositionEditor:()=>({}),setupMachineStrategyUI:()=>({cancel(){},frame(){},inspect(){return false;}}),
    blackInputReservedOffsets:()=>[],blackInputBlockedOffsets:()=>[],registerGuidesFor:()=>[],
  };
  vm.createContext(scope);
  vm.runInContext(source+`\nthis.api={programmedPlay,playbackControls,updatePlaybackUi,refreshProgrammedAction,showProgrammedStop,drawComponentPlayback,disposeWhiteResponder,whiteOpponents,stepNextMove,get busy(){return lineUiBusy;},
    setPosition(g,p){game=g;store=g.store;componentPlayback=p;},setBusy(value){lineUiBusy=value;}};`,scope);
  const game={turn:"W",positionVersion:0,history:[],outcome:null,store:{manifest:{id:"fixture",states:[],tutorial:false,kings:{white:[]}},
    pinBounds(){},originChunkKeys:()=>[],chunkCache:new Map(),evict(){}}};
  const playback={paused:null,complete:false,baseLength:0,steps:0,choices:[{from:[2,3],to:[4,5],piece:"queensW",edge:{id:"go",text:"State queen travels"}}],sync(){},prepare(){},
    async next(){game.history.push({piece:"queensW",from:[2,3],to:[4,5]});game.turn="B";game.positionVersion++;this.paused="Black deviation";return {ok:true};}};
  scope.api.setPosition(game,playback);
  const setHidden=hidden=>{scope.document.hidden=hidden;listeners.get("visibilitychange")();};
  return {node,scope,api:scope.api,game,playback,queued,draw,setHidden,keydown:listeners.get("keydown"),
    boardEvent:(type,event)=>listeners.get("#board "+type)(event)};
}

test("the enabled capture overlay gives the pending programmed decision priority and resumes when it is ready",async()=>{
  const f=fixture(),overlay=f.node("#strategy-overlay");
  let busy,finish;
  f.scope.setupMachineStrategyUI=options=>{
    busy=options.isBusy;
    overlay.onchange=()=>{};
    return {cancel(){},frame(){}};
  };
  overlay.checked=true;
  await overlay.onchange({currentTarget:overlay});
  assert.equal(busy(),false);
  f.playback.prepare=()=>new Promise(resolve=>{finish=resolve;});
  f.game.store.manifest.kings.black=[];
  const next=f.api.programmedPlay.refresh();
  assert.equal(busy(),true);
  assert.ok(overlay.checked);
  finish();
  assert.ok((await next).ok);
  assert.equal(busy(),false);
  assert.ok(overlay.checked);
});

for(const automatic of [false,true]) test(`Undo is available during the next decision after ${automatic?"automatic play":"Move"}`,async()=>{
  const f=fixture(),{programmedPlay:program,playbackControls:controls}=f.api;
  f.game.store.manifest.kings.black=[];
  vm.runInContext("catalog=[{}]; updateGameUi=updatePlaybackUi; focusPlayback=async()=>{}; refreshLandmarkAttackRays=async()=>{}; showMoveAnimation=async()=>{};",f.scope);
  f.game.undo=()=>{
    f.game.history.pop();f.game.turn="W";f.game.positionVersion++;
    f.playback.paused=null;return true;
  };
  await program.refresh();
  let release,entered;
  const waiting=new Promise(resolve=>entered=resolve);
  f.playback.prepare=()=>{
    if(f.game.history.length && program.decision.phase==="checking"){
      entered();
      return new Promise(resolve=>release=resolve);
    }
  };
  if(automatic)program.setBoth(true);
  const playing=automatic?controls.play():f.node("#line-next").onclick();
  await waiting;
  try{
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(f.game.history.length,1);
    assert.equal(f.node("#line-next").disabled,true);
    assert.equal(f.node("#undo").disabled,false);
    assert.equal(f.node("#machine-select").disabled,false);
    await f.node("#undo").onclick();
    assert.equal(f.game.history.length,0);
    const restored=await program.refresh();
    release();await playing;
    assert.equal(program.action,restored);
    assert.equal(controls.timer,null);
    assert.equal(controls.running,false);
  }finally{release();}
});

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
  for(const menu of [f.node("#position-actions"),f.node("#paper")]){
    menu.open=true;
    assert.equal(press("w"),false);
    press("Escape");
    assert.equal(menu.open,false);
    assert.equal(f.scope.document.activeElement,menu.querySelector("summary"));
  }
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
  vm.runInContext("moveAnimation=new MoveAnimation(game,{},220); requestCamera=async target=>{desiredCamera=target;};",f.scope);
  follow.checked=true;follow.onchange();
  assert.equal(vm.runInContext("moveAnimation",f.scope),null);
  assert.deepEqual(JSON.parse(vm.runInContext("JSON.stringify(desiredCamera)",f.scope)),{x:-295.5,y:44.5,scale:20});
  assert.deepEqual(f.game.history,[played]);
});

test("Follow skips a dummy played on the board or automatically, and follows the defender's next move", async t => {
  t.mock.timers.enable({apis:["setTimeout"]});
  for (const automatic of [false,true]) {
    const f=fixture(),program=f.api.programmedPlay,follow=f.node("#line-follow");
    const game=new SparseGame(f.game.store);
    game.store.staticPieceAt=async(x,y)=>y!==0?null:x===200?"kingsW":x===-200?"kingsB":null;
    f.playback.paused="Deviation";
    f.api.setPosition(game,f.playback);
    f.scope.matchMedia=()=>({matches:false});
    vm.runInContext("updateMachineUi=()=>{}; updateGameUi=updatePlaybackUi; refreshLandmarkAttackRays=async()=>{}; refreshProgrammedAction=async()=>{};",f.scope);
    const cameraRequest=t.mock.method(f.scope,"requestCamera");
    follow.checked=true;
    f.node("#animate-moves").checked=automatic;
    const home=readCamera(f);
    function offer(kind,from,to) {
      program.action={game,version:game.positionVersion,generation:program.generation,side:game.turn,
        ok:true,kind,piece:"kings"+game.turn,from,to,execute:options=>game.move(from,to,options)};
    }
    offer("dummy",[200,0],[201,0]);
    if(automatic) {
      program.setAutomatic("W",true);
      const play=f.api.playbackControls.play();
      await new Promise(done=>setImmediate(done));
      assert.deepEqual(readCamera(f),home);
      follow.checked=false;follow.onchange();
      follow.checked=true;follow.onchange();
      vm.runInContext("finishMoveAnimation()",f.scope);
      await play;
    } else {
      await vm.runInContext('selected=[200,0]; selectedPiece="kingsW"; handleSquare(201,0,null)',f.scope);
    }
    assert.deepEqual(game.history.at(-1).to,[201,0]);
    assert.deepEqual(readCamera(f),home);
    assert.deepEqual(readCamera(f,"desiredCamera"),home);
    assert.equal(cameraRequest.mock.callCount(),0,"A dummy must never start camera navigation");
    assert.equal(follow.checked,true);

    f.node("#animate-moves").checked=false;
    offer("response",[-200,0],[-199,0]);
    await f.node("#line-next").onclick();
    assert.deepEqual(game.history.at(-1).to,[-199,0]);
    const defended=readCamera(f);
    assert.equal(defended.x,-199);
    await f.node("#undo").onclick();
    assert.deepEqual(game.history.at(-1).to,[201,0]);
    assert.deepEqual(readCamera(f),defended,"Undo onto a dummy keeps the current view");
    await f.node("#jump-last-move").onclick();
    assert.equal(readCamera(f).x,201,"Show last move can still visit that dummy");
    t.mock.timers.tick(1500);

    await f.node("#undo").onclick();
    vm.runInContext("camera=desiredCamera={x:0,y:0,scale:20};",f.scope);
    offer("dummy",[200,0],[201,0]);
    await vm.runInContext('selected=[200,0]; selectedPiece="kingsW"; handleSquare(199,0,null)',f.scope);
    assert.deepEqual(game.history.at(-1).to,[199,0]);
    assert.equal(readCamera(f).x,200,"Follow tracks a different legal move by the deviator");
  }
});

test("a visible recorded register move keeps the player's view even across a component boundary",async t=>{
  for(const animate of [false,true]){
    const f=fixture(),follow=f.node("#line-follow");
    const move={from:[-3,0],to:[2,0],piece:"queensB"};
    f.game.history.push(move);
    f.playback.instance={key:"next",origin:[150,150],line:{bounds:{minX:0,maxX:8,minY:0,maxY:8}}};
    f.scope.matchMedia=()=>({matches:false});
    vm.runInContext('followedBlock="previous";camera=desiredCamera={x:23,y:14,scale:9};',f.scope);
    const view=readCamera(f),requests=t.mock.method(f.scope,"requestCamera");
    f.node("#animate-moves").checked=animate;
    follow.checked=true;
    const playback=vm.runInContext("showMoveAnimation(game.history.at(-1))",f.scope);
    if(animate){
      await new Promise(done=>setImmediate(done));
      assert.ok(vm.runInContext("moveAnimation?.path",f.scope),"Animate the move in the current view");
      assert.ok(!vm.runInContext("moveAnimation?.touring",f.scope));
      vm.runInContext("finishMoveAnimation()",f.scope);
    }
    await playback;
    follow.checked=false;follow.onchange();
    follow.checked=true;follow.onchange();
    assert.equal(requests.mock.callCount(),0);
    assert.deepEqual(readCamera(f),view);
    assert.deepEqual(readCamera(f,"desiredCamera"),view);

    const frame=componentFrame(f.playback.instance,null,{width:1000,height:700});
    f.scope.frameKey=frame.key;
    vm.runInContext("followedBlock=frameKey",f.scope);
    f.game.history.push({from:[151,150],to:[152,151],piece:"queensW"});
    await vm.runInContext("focusPlayback()",f.scope);
    assert.equal(requests.mock.callCount(),1,"A later offscreen move resumes following within the same block");
    assert.deepEqual(readCamera(f),frame.camera);
  }
});

test("Previous move checks the squares of the move being reversed",async t=>{
  const f=fixture();
  f.playback.instance={key:"block",origin:[150,150],line:{bounds:{minX:0,maxX:8,minY:0,maxY:8}}};
  f.game.history.push({from:[150,150],to:[152,152],piece:"queensW"},{from:[2,0],to:[4,0],piece:"queensB"});
  f.playback.previous=()=>{f.game.history.pop();f.game.positionVersion++;return true;};
  vm.runInContext("camera=desiredCamera={x:18,y:12,scale:13};updateGameUi=updatePlaybackUi;refreshLandmarkAttackRays=async()=>{};",f.scope);
  const view=readCamera(f),requests=t.mock.method(f.scope,"requestCamera");
  f.node("#line-follow").checked=true;
  await vm.runInContext("stepPreviousMove()",f.scope);
  assert.equal(f.game.history.length,1);
  assert.equal(vm.runInContext("lineNotice",f.scope),"");
  assert.equal(requests.mock.callCount(),0);
  assert.deepEqual(readCamera(f),view);
});

test("following a visible move respects a queued player pan and discards a superseded automatic frame",async t=>{
  for(const pending of ["player","follow"]){
    const f=fixture(),view=readCamera(f);
    f.playback.paused="Deviation";
    f.node("#line-follow").checked=true;
    let finish,loading;
    if(pending==="follow"){
      f.game.store.originChunkKeys=()=>["remote"];
      f.game.store.ensureBounds=()=>new Promise(resolve=>{finish=resolve;});
      f.game.history.push({from:[210,0],to:[212,0],piece:"queensB"});
      loading=vm.runInContext("focusPlayback()",f.scope);
      assert.equal(typeof finish,"function");
    }else vm.runInContext("queueCamera({x:50,y:12,scale:16})",f.scope);
    const requested=readCamera(f,"desiredCamera"),requests=t.mock.method(f.scope,"requestCamera");
    f.game.history.push({from:[1,0],to:[3,0],piece:"queensW"});
    f.game.positionVersion++;
    await vm.runInContext("focusPlayback()",f.scope);
    finish?.();await loading;
    assert.equal(requests.mock.callCount(),0);
    assert.deepEqual(readCamera(f),view);
    if(pending==="player"){
      assert.deepEqual(readCamera(f,"desiredCamera"),requested);
      assert.deepEqual(readCamera(f,"queuedCamera"),requested);
    }
  }
});

test("Show last move frames the current history entry on either line without changing Follow, automatic sides or the selected move", async () => {
  for (const follow of [true,false]) {
    const f=fixture(),button=f.node("#jump-last-move");
    f.node("#line-follow").checked=follow;
    f.api.programmedPlay.setAutomatic("B",true);
    vm.runInContext("requestCamera=async target=>{camera=desiredCamera=target;};",f.scope);
    const camera=()=>JSON.parse(vm.runInContext("JSON.stringify(desiredCamera)",f.scope));
    f.api.updatePlaybackUi();assert.equal(button.disabled,true);

    const first={from:[-60,8],to:[-56,12],piece:"queensW"};
    const last={from:[42,-2300],to:[42,6],piece:"queensB"};
    f.game.history.push(first);f.api.updatePlaybackUi();
    await button.onclick();assert.deepEqual(camera(),{x:-57.5,y:10.5,scale:20});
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
    await button.onclick();assert.deepEqual(camera(),{x:-57.5,y:10.5,scale:20});
    f.api.setBusy(true);f.api.updatePlaybackUi();assert.equal(button.disabled,true);
    f.api.setBusy(false);f.game.history.pop();f.api.updatePlaybackUi();assert.equal(button.disabled,true);
  }
});

test("Show last move takes over a running register tour and stays at the arrival square", async t => {
  t.mock.timers.enable({apis:["setTimeout"]});
  const f=fixture(),move={from:[-600,0],to:[600,0],piece:"queensB"};
  f.playback.instance={key:"fixture",origin:[0,0],line:{bounds:{minX:-3,minY:-3,maxX:3,maxY:3}}};
  f.game.history.push(move);
  f.node("#animate-moves").checked=true;f.node("#line-follow").checked=true;
  f.scope.matchMedia=()=>({matches:false});
  vm.runInContext("requestCamera=async target=>{camera=target;desiredCamera=target;};",f.scope);
  const animation=vm.runInContext("showMoveAnimation(game.history.at(-1))",f.scope);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(vm.runInContext("moveAnimation?.phase",f.scope),"departure");
  const departure=readCamera(f);
  const button=f.node("#jump-last-move");
  assert.equal(button.disabled,false);
  await button.onclick();await animation;
  const arrival={x:600.5,y:.5,scale:20};
  assert.deepEqual(readCamera(f),arrival);
  assert.notDeepEqual(departure,arrival);
  assert.equal(vm.runInContext("moveAnimation",f.scope),null);
  t.mock.timers.tick(1500);
  assert.deepEqual(readCamera(f),arrival);
  assert.deepEqual(f.game.history,[move]);assert.equal(f.node("#line-follow").checked,true);
});

const yellow="#f3c95c",cyan="#49d8ec";

test("hiding the tab releases a move still waiting for its camera frame", async () => {
  const f = fixture();
  const move = {from:[0,0], to:[8,8], piece:"queensW"};
  f.game.history.push(move);
  f.node("#animate-moves").checked = true;
  f.scope.matchMedia = () => ({matches:false});
  let finishFraming;
  f.scope.framing = new Promise(resolve => { finishFraming = resolve; });
  vm.runInContext("focusPlayback = () => framing", f.scope);
  const shown = vm.runInContext("showMoveAnimation(game.history.at(-1))", f.scope);
  assert.equal(vm.runInContext("moveAnimation.phase", f.scope), "framing");
  f.setHidden(true);
  await shown;
  assert.equal(vm.runInContext("moveAnimation", f.scope), null);
  finishFraming(null);
});
function readCamera(f,name="camera") {
  return {...vm.runInContext(name,f.scope)};
}
function paintedMove(f,color) {
  f.draw.length=0;
  f.api.drawComponentPlayback([]);
  return Object.fromEntries(f.draw.filter(call=>call.at(-1)===color && (call[0]!=="dash"||call.length>2))
    .map(call=>[call[0],call.slice(1,-1)]));
}

test("Follow and Show last move preserve a sprite-scale camera only when both complete squares are visible",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const move={from:[-3,0],to:[2,0],piece:"rooksB"};
  const panel={left:482,right:518,top:250,bottom:380};
  for(const {label,view,cover,requests} of [
    {label:"both visible on opposite sides of a panel at sprite threshold",view:{x:0,y:0,scale:9},cover:panel,requests:0},
    {label:"both visible off-center above sprite threshold",view:{x:38,y:23,scale:10},requests:0},
    {label:"overview zoom just below sprite threshold",view:{x:0,y:0,scale:8.99},requests:1},
    {label:"panel covers one pixel of departure",view:{x:0,y:0,scale:9},cover:{...panel,left:481},requests:1},
    {label:"panel covers one pixel of arrival",view:{x:0,y:0,scale:9},cover:{...panel,right:519},requests:1},
    {label:"departure clipped by left edge",view:{x:47.1,y:0,scale:10},requests:1},
    {label:"arrival clipped by right edge",view:{x:-47.1,y:0,scale:10},requests:1},
    {label:"endpoints clipped by top edge",view:{x:0,y:-34.1,scale:10},requests:1},
    {label:"endpoints clipped by bottom edge",view:{x:0,y:35.1,scale:10},requests:1},
  ]) for(const highlight of [false,true]) {
    const f=fixture(),button=f.node("#jump-last-move");
    f.scope.initialView=view;
    vm.runInContext("camera=desiredCamera=initialView;",f.scope);
    if(cover)vm.runInContext("followPanels",f.scope).push({getBoundingClientRect:()=>cover});
    const request=f.scope.requestCamera;
    let count=0;
    f.scope.requestCamera=(...args)=>{count++;return request(...args);};
    f.game.history.push(move);f.playback.paused="Deviation";f.api.updatePlaybackUi();
    f.node("#line-follow").checked=true;
    if(highlight)await button.onclick();
    else await vm.runInContext("showMoveAnimation(game.history.at(-1))",f.scope);
    assert.equal(count,requests,label);
    const shown=readCamera(f);
    if(requests)assert.notDeepEqual(shown,view,label);
    else assert.deepEqual(shown,view,label);
    assert.ok(shown.scale>=9,label);
    assert.equal(Boolean(paintedMove(f,cyan).square),highlight,label);
    t.mock.timers.tick(1500);
    assert.deepEqual(paintedMove(f,cyan),{},label);
    assert.deepEqual(readCamera(f),shown,label);
    assert.deepEqual(readCamera(f,"desiredCamera"),shown,label);
    assert.equal(count,requests,label);
  }
});

test("Show last move keeps an overlapping next move visible and repeated clicks extend only the highlight",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const f=fixture(),button=f.node("#jump-last-move");
  vm.runInContext("camera=desiredCamera={x:-7,y:4,scale:8};",f.scope);
  const home=readCamera(f);
  let loaded;
  f.game.store.originChunkKeys=()=>["local"];
  f.game.store.ensureBounds=()=>new Promise(resolve=>{
    loaded=()=>{f.game.store.chunkCache.set("local",true);resolve();};
  });
  const center=([x,y])=>Array.from(vm.runInContext("boardToScreen",f.scope)(x+.5,y+.5));
  // Black moved between the White queen and her upcoming capture square.
  // The next ray overlaps the whole final leg and ends on the same square.
  const played={from:[3,4],to:[4,5],piece:"queensB"};
  f.game.history.push(played);
  f.api.programmedPlay.whiteFor=()=>({proposeKingCapture:async()=>null});
  const next=await f.api.programmedPlay.refresh();
  f.api.programmedPlay.refresh=()=>assert.fail("Highlighting history must reuse the programmed move");
  assert.deepEqual(paintedMove(f,yellow).circle,center(next.to));
  const framing=button.onclick();
  t.mock.timers.tick(2000);
  assert.deepEqual(readCamera(f),home,"Wait for loaded board before framing the move");
  assert.deepEqual(paintedMove(f,yellow).circle,center(next.to));
  loaded();await framing;
  const shown=readCamera(f),flash=paintedMove(f,cyan);
  assert.notDeepEqual(shown,home);
  assert.deepEqual(flash.from,center(played.from));assert.deepEqual(flash.to,center(played.to));
  assert.deepEqual(flash.square,center(played.to));
  assert.deepEqual(paintedMove(f,"rgba(73,216,236,.30)").fill,center(played.to));
  const simultaneous=paintedMove(f,yellow);
  assert.deepEqual(simultaneous.circle,center(next.to));assert.deepEqual(simultaneous.dash,[7,5]);
  assert.deepEqual(simultaneous.from,center(next.from));assert.deepEqual(simultaneous.to,center(next.to));
  assert.ok(f.draw.findIndex(call=>call[0]==="to"&&call.at(-1)===cyan)<f.draw.findIndex(call=>call[0]==="to"&&call.at(-1)===yellow));
  assert.ok(flash.width[0]>simultaneous.width[0],"Both colors remain visible along the same ray");
  assert.match(f.node("#next-move-message").textContent,/\(2, 3\).*\(4, 5\)/);
  let extraRequests=0;
  const request=f.scope.requestCamera;
  f.scope.requestCamera=(...args)=>{extraRequests++;return request(...args);};
  t.mock.timers.tick(1000);
  await button.onclick();
  t.mock.timers.tick(600);
  assert.deepEqual(paintedMove(f,cyan),flash);assert.deepEqual(readCamera(f),shown);
  t.mock.timers.tick(1000);
  assert.deepEqual(paintedMove(f,cyan),{});
  assert.deepEqual(readCamera(f),shown);assert.deepEqual(readCamera(f,"desiredCamera"),shown);
  assert.equal(extraRequests,0,"An already visible move must not request the camera again");
  const preview=paintedMove(f,yellow);
  assert.deepEqual(preview.circle,center(next.to));
  assert.deepEqual(preview.from,center(next.from));assert.deepEqual(preview.to,center(next.to));
  assert.equal(f.api.programmedPlay.action,next);
});

test("an already-visible last move cancels an earlier pan from the displayed camera",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  for(const phase of ["queued","loading","loading during selection"]) {
    const f=fixture(),displayed=readCamera(f);
    f.game.history.push({from:[2,5],to:[7,5],piece:"queensW"});
    f.api.updatePlaybackUi();
    const status=f.node("#status em"),pins=[];
    f.game.store.pinBounds=(...bounds)=>pins.push(bounds);
    let expectedStatus=status.textContent;
    let finish,loading;
    if(phase!=="queued"){
      f.game.store.originChunkKeys=()=>["other viewport"];
      f.game.store.ensureBounds=()=>new Promise(resolve=>{finish=resolve;});
      loading=vm.runInContext("requestCamera({x:200,y:120,scale:16})",f.scope);
      assert.equal(typeof finish,"function");
      assert.match(status.textContent,/^Resolving/);
      assert.equal(pins.at(-1).length,2,"Both the displayed and loading views are pinned");
      expectedStatus="Local field ready";
      if(phase==="loading during selection"){
        expectedStatus="Finding legal moves…";
        f.scope.setStatus(expectedStatus);
      }
    }else{
      vm.runInContext("queueCamera({x:200,y:120,scale:16})",f.scope);
      assert.ok(vm.runInContext("queuedCamera",f.scope));
    }
    assert.notDeepEqual(readCamera(f,"desiredCamera"),displayed);
    assert.deepEqual(readCamera(f),displayed);
    let cameraRequests=0;
    const request=f.scope.requestCamera;
    f.scope.requestCamera=(...args)=>{cameraRequests++;return request(...args);};
    await f.node("#jump-last-move").onclick();
    assert.equal(vm.runInContext("queuedCamera",f.scope),null);
    assert.ok(paintedMove(f,cyan).square);
    assert.equal(status.textContent,expectedStatus,phase);
    if(phase!=="queued")assert.deepEqual(pins.at(-1),[pins[0][0]],"Only the displayed board stays pinned");
    finish?.();await loading;
    t.mock.timers.tick(1500);
    assert.equal(cameraRequests,0);
    assert.deepEqual(readCamera(f),displayed);
    assert.deepEqual(readCamera(f,"desiredCamera"),displayed);
    assert.equal(status.textContent,expectedStatus,phase);
  }
});

test("the final capture can be highlighted with its visible ray and destination at sprite scale",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const f=fixture(),played={from:[0,-12000],to:[0,22],piece:"queensW",captured:"kingsB"};
  f.game.history.push(played);f.game.outcome={reason:"king-capture",winner:"W"};
  f.api.updatePlaybackUi();
  vm.runInContext("requestCamera=async target=>{camera=desiredCamera=target;};",f.scope);
  const follow=f.node("#line-follow");follow.checked=true;follow.onchange();
  assert.deepEqual(paintedMove(f,cyan),{},"Following alone should not flash a move");
  vm.runInContext("camera=desiredCamera={x:25.5,y:99.5,scale:14};",f.scope);
  await f.node("#jump-last-move").onclick();
  const shown=readCamera(f);
  const flash=paintedMove(f,cyan);
  assert.deepEqual(flash.to,[500,350]);assert.deepEqual(flash.square,[500,350]);
  assert.equal(flash.from[0],500);assert.ok(flash.from[1]>=700&&flash.from[1]<800,"Only the visible part of the long ray is drawn");
  t.mock.timers.tick(2000);assert.deepEqual(paintedMove(f,cyan),{});
  assert.deepEqual(readCamera(f),shown);
});

test("history navigation with Follow off keeps the visible board and discards stale highlight loads",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  for(const pending of [false,true])for(const change of ["undo","advance","replace"]){
    const f=fixture(),played={from:[55,56],to:[58,59],piece:"queensB"};
    f.game.history.push(played);f.api.updatePlaybackUi();
    let finish;
    if(pending){
      f.game.store.originChunkKeys=bounds=>bounds.minX+bounds.maxX>4?["pending"]:[];
      f.game.store.ensureBounds=()=>new Promise(resolve=>{
        finish=()=>{f.game.store.chunkCache.set("pending",true);resolve();};
      });
    }
    const click=f.node("#jump-last-move").onclick();
    if(pending)assert.equal(typeof finish,"function","The new camera is waiting for tiles");
    else {await click;assert.ok(paintedMove(f,cyan).square);}
    if(change==="replace"){
      f.api.setPosition({...f.game},f.playback);
      vm.runInContext("camera=desiredCamera={x:18,y:15,scale:22};",f.scope);
    }
    else {
      if(change==="undo")f.game.history.pop();
      else f.game.history.push({from:[2,3],to:[4,5],piece:"queensW"});
      f.game.positionVersion++;
    }
    const newView=readCamera(f);
    f.api.updatePlaybackUi();
    finish?.();await click;
    assert.equal(paintedMove(f,cyan).square,undefined,change+" must discard the previous highlight");
    assert.deepEqual(readCamera(f),newView,change+" must respect the view of the resulting board");
    t.mock.timers.tick(1500);
    assert.deepEqual(readCamera(f),newView,change+" must keep the view after the stale highlight expires");
  }
});

test("following the next move takes precedence over the last move highlight",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const f=fixture(),home=readCamera(f),follow=f.node("#line-follow");
  f.playback.paused="Deviation";follow.checked=true;
  f.game.history.push({from:[5,6],to:[8,9],piece:"queensB"});f.api.updatePlaybackUi();
  await f.node("#jump-last-move").onclick();
  const peek=readCamera(f);
  f.game.history.push({from:[6,90],to:[20,90],piece:"queensW"});
  f.game.positionVersion++;
  f.api.updatePlaybackUi();
  await vm.runInContext("focusPlayback()",f.scope);
  const followed=readCamera(f);
  assert.notDeepEqual(followed,home);assert.notDeepEqual(followed,peek);
  t.mock.timers.tick(1500);
  assert.deepEqual(readCamera(f),followed);assert.deepEqual(paintedMove(f,cyan),{});
});

test("panning or zooming during Show last move keeps the player's chosen view after expiry",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  for(const control of ["key","drag","wheel"]){
    const f=fixture(),home=readCamera(f);
    f.game.history.push({from:[56,40],to:[64,48],piece:"queensB"});f.api.updatePlaybackUi();
    await f.node("#jump-last-move").onclick();
    const shown=readCamera(f);
    assert.notDeepEqual(shown,home);
    if(control==="key")f.keydown({key:"w",preventDefault(){}});
    if(control==="drag"){
      f.boardEvent("pointerdown",{pointerId:1,clientX:500,clientY:350});
      f.boardEvent("pointermove",{pointerId:1,clientX:530,clientY:310});
      f.boardEvent("pointerup",{pointerId:1});
    }
    if(control==="wheel")f.boardEvent("wheel",{clientX:500,clientY:350,deltaY:-100,preventDefault(){}});
    const chosen=readCamera(f,"desiredCamera");
    assert.notDeepEqual(chosen,shown);
    // A queued input can arrive just before the expiry callback and before
    // the next animation frame presents the new camera.
    t.mock.timers.tick(1500);
    assert.deepEqual(readCamera(f,"desiredCamera"),chosen,control);
    assert.deepEqual(paintedMove(f,cyan),{});
  }
});

test("dragging before the last move has loaded pans from the visible board",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const f=fixture(),home=readCamera(f);
  f.game.history.push({from:[60,40],to:[64,44],piece:"queensB"});
  f.api.updatePlaybackUi();
  let finish;
  f.game.store.originChunkKeys=()=>["not loaded"];
  f.game.store.ensureBounds=()=>new Promise(resolve=>{finish=resolve;});
  const click=f.node("#jump-last-move").onclick();
  f.boardEvent("pointerdown",{pointerId:1,clientX:500,clientY:350});
  f.boardEvent("pointermove",{pointerId:1,clientX:532,clientY:334});
  f.boardEvent("pointerup",{pointerId:1});
  const chosen={...home,x:home.x-32/home.scale,y:home.y-16/home.scale};
  assert.deepEqual(readCamera(f,"desiredCamera"),chosen);
  finish();await click;t.mock.timers.tick(1500);
  assert.deepEqual(readCamera(f,"desiredCamera"),chosen);
  assert.deepEqual(paintedMove(f,cyan),{});
});

for(const outcome of ["resolve","reject"])test("a superseded last move load can "+outcome+" before the next pan frame",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const f=fixture(),home=readCamera(f);
  f.game.history.push({from:[60,40],to:[64,44],piece:"queensB"});
  f.api.updatePlaybackUi();
  let finish;
  f.game.store.originChunkKeys=()=>["move viewport"];
  f.game.store.ensureBounds=()=>new Promise((resolve,reject)=>{
    finish=outcome==="resolve"?resolve:()=>reject(new Error("Superseded viewport fetch"));
  });
  const click=f.node("#jump-last-move").onclick();
  assert.equal(typeof finish,"function");
  assert.deepEqual(paintedMove(f,cyan),{});
  f.keydown({key:"w",preventDefault(){}});
  // W pans by one fifth of this 700px viewport at the visible zoom.
  const chosen={...home,y:home.y+140/home.scale};
  assert.deepEqual(readCamera(f,"desiredCamera"),chosen);
  finish();await click;t.mock.timers.tick(1500);
  assert.deepEqual(readCamera(f),home,"The old destination must not repaint the board");
  assert.deepEqual(readCamera(f,"desiredCamera"),chosen);
  assert.deepEqual(paintedMove(f,cyan),{});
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

for (const [turn,outcome] of [["B","king-capture"],["W","king-capture"],["B","fifty-move"]]) {
  test(`a pending ${turn} input gives the preview and Move button to ${outcome}`,async()=>{
    const f=fixture(), program=f.api.programmedPlay;
    const kings={white:[[10,8]],black:[[8,8]]};
    const board=[[10,8,"kingsW"],[8,8,"kingsB"]];
    if(outcome==="king-capture")board.push([turn==="B"?10:8,14,"rooks"+turn]);
    const manifest={...f.game.store.manifest,kings,chunkSize:64,chunks:{"0,0":{}},lines:[],
      maxComponentWidth:20,maxComponentHeight:20,fiftyMoveRule:true};
    const game=new SparseGame(new PositionStore(manifest,[{width:20,height:20,pieces:board}],"",{"0,0":[[0,0,0,0]]}));
    game.turn=turn;game.halfmoves=99;
    f.playback.needsWhiteInput=turn==="W";f.playback.needsInput=turn==="B";
    f.playback.next=f.playback.confirmWhiteInput=()=>assert.fail("The input must yield to the terminal move");
    f.api.setPosition(game,f.playback);
    program.whiteFor=()=>({proposeKingCapture:async game=>({ok:true,...await findWhiteKingCapture(game)}),
      play:(game,proposal,options)=>game.move(proposal.from,proposal.to,options)});
    vm.runInContext("updateGameUi=updatePlaybackUi; refreshLandmarkAttackRays=async()=>{}; showMoveAnimation=async()=>{};",f.scope);
    const action=await program.refresh();
    assert.equal(action.endsGame,true,action.reason);
    assert.equal(f.node("#line-input-controls").hidden,true);
    assert.equal(f.node("#line-next").disabled,false);
    assert.match(f.node("#line-next").textContent,/Move/);
    assert.equal((await f.api.stepNextMove()).ok,true);
    assert.deepEqual(game.history.at(-1).to,action.to);
    assert.equal(game.outcome.reason,outcome);
    game.undo();program.invalidate();
    assert.equal((await program.refresh()).endsGame,true);
  });
}

test("Small BLACK input accepts a reviewed defensive move through the panel or the board after White departs",async t=>{
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  const root=new URL("../../src/data/positions/small-black-io/",import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",root)));
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
  const reviews=await readFile(new URL("../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
  const game=new SparseGame(new PositionStore(manifest,templates,root.href.replace(/\/$/,"")));
  const playback=await MachinePlayback.attach(game), f=fixture(), program=f.api.programmedPlay;
  program.blackFor=()=>opponent;
  const opponent=new ReviewedBlackOpponent(new MachineStrategy(game.store,reviews));
  program.whiteFor=()=>({proposeKingCapture:async()=>null});
  f.api.setPosition(game,playback);
  vm.runInContext("currentStateIndex=()=>null; updateGameUi=updatePlaybackUi; refreshLandmarkAttackRays=async()=>{}; showMoveAnimation=async()=>{};",f.scope);
  for(let i=0;i<36;i++)assert.ok((await playback.next()).ok);
  assert.ok((await program.move([114,-70],[115,-71])).ok);
  assert.ok((await program.move()).ok);
  assert.ok((await program.move([115,-71],[118,-74])).ok);
  const x=[122,-70],s=[1515,-1463];
  const prompt=await program.refresh();assert.ok(prompt.blackInput,prompt.reason);
  assert.equal(f.node("#line-input-controls").hidden,false);
  assert.equal(f.node("#line-submit-input").disabled,false);
  assert.match(f.node("#line-next").textContent,/Submit input/);
  assert.equal((await program.move()).ok,false,"automatic play waits for a choice");
  f.node("#line-input").value="-1";
  assert.equal((await f.api.stepNextMove()).ok,false);
  assert.equal(game.history.length,39);
  assert.match(f.node("#main-line-status em").textContent,/nonnegative/);
  f.node("#line-input").value="13";f.node("#input-square-offset").value="3";
  assert.equal((await f.api.stepNextMove()).ok,true);
  assert.deepEqual(game.history.at(-1).to,s);
  assert.equal(program.records.get(game.history.at(-1)).kind,"response");
  assert.equal(program.evaluate().kind,"strategy");
  game.undo();program.invalidate();await program.refresh();
  assert.ok((await program.move(x,s)).ok);
  assert.equal(program.records.get(game.history.at(-1)).matches,true);
  assert.equal(opponent.playedMoves.has(game.history.at(-1)),true);
  game.undo();program.invalidate();await program.refresh();
  assert.ok((await program.move(x,[122,-69])).ok);
  assert.equal(program.evaluate().bothDeviated,true);
});

test("State waits for a verified action and both WHITE submission buttons require valid input",async()=>{
  const f=fixture();
  Object.assign(f.playback,{machine:true,requireWhiteInput:true,needsInput:false,needsWhiteInput:false});
  f.api.updatePlaybackUi();
  assert.equal(f.node("#state-next").disabled,true);
  f.api.programmedPlay.whiteFor=async()=>null;
  await f.api.programmedPlay.refresh();
  f.api.updatePlaybackUi();
  assert.equal(f.node("#state-next").disabled,false);
  Object.assign(f.playback,{needsWhiteInput:true,whiteInputKey:{},whiteInputMovePending:true});
  f.api.programmedPlay.invalidate();
  await f.api.programmedPlay.refresh();
  for(const [text,disabled] of [["0",true],["",true],["1.5",true],["9007199254740992",true],["2",false]]){
    f.node("#white-iterations").value=text;
    f.api.updatePlaybackUi();
    assert.equal(f.node("#white-submit-input").disabled,disabled);
    assert.equal(f.node("#line-next").disabled,disabled);
    assert.equal(f.node("#state-next").disabled,true);
  }
  const message="The moves already played require at least 3 WHITE iterations.";
  f.playback.confirmWhiteInput=()=>({ok:false,message});
  assert.equal((await f.api.stepNextMove()).ok,false);
  assert.match(f.node("#main-line-status em").textContent,/at least 3 WHITE iterations/);
  assert.equal(f.game.history.length,0);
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
  f.api.programmedPlay.action={ok:true,kind:"dummy",deviatorTurn:true,piece:"kingsB",from:[25,19],to:[25,18],side:"B",
    game:f.game,version:0,generation:0,reason:"Shuffle the king to a safe square."};
  f.api.updatePlaybackUi();
  const message=f.node("#next-move-message");
  assert.equal(message.textContent,"Next: Black dummy move (25, 19) → (25, 18).");assert.equal(message.disabled,false);
  const reason="No safe dummy move was found. Choose a move for the deviating side.";
  Object.assign(f.api.programmedPlay.action,{ok:false,reason});f.api.updatePlaybackUi();
  assert.equal(message.textContent,reason);assert.equal(message.disabled,true);
});

test("a Black register wait shows only the dummy move label and coordinates",()=>{
  const f=fixture(),controls=f.api.programmedPlay,message=f.node("#next-move-message");
  const departure={piece:"bishopsB",from:[1,1],to:[2,2]};
  f.game.turn="B";f.game.history.push(departure);
  f.playback.paused="Deviation";f.playback.deviation={index:0,move:departure};
  for(const reason of ["There is no Black king. Wait with a register queen.",
                       "Black has no safe king step. Wait with a register queen."]) {
    controls.action={ok:true,kind:"dummy",deviatorTurn:true,piece:"queensB",from:[1182,-1367],to:[1185,-1370],
      side:"B",game:f.game,version:0,generation:0,reason};
    f.api.updatePlaybackUi();
    assert.equal(message.textContent,"Next: Black dummy move (1182, -1367) → (1185, -1370).");
    assert.equal(message.disabled,false);
  }
  assert.equal(f.node("#main-line-status em").textContent,controls.evaluate().reason);
  vm.runInContext('lineNotice="Camera follows this component.";',f.scope);
  f.api.updatePlaybackUi();
  assert.equal(f.node("#main-line-status em").textContent,"Camera follows this component.");
  assert.equal(message.textContent,"Next: Black dummy move (1182, -1367) → (1185, -1370).");
  controls.invalidate();f.api.updatePlaybackUi();
  assert.equal(message.textContent,"Checking the next programmed move…");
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

test("a missing-response alert expires on a move, an input change or a new game at the same ply",()=>{
  const f=fixture(),alert=f.node("#strategy-alert");
  function report(){
    f.api.showProgrammedStop({ok:false,reason:"No verified continuation here."});
    f.api.updatePlaybackUi();assert.equal(alert.hidden,false);
  }
  report();
  f.game.positionVersion++;
  f.api.updatePlaybackUi();assert.equal(alert.hidden,true);
  report();
  f.api.programmedPlay.invalidate();assert.equal(alert.hidden,true);
  report();
  f.api.setPosition({...f.game},f.playback);
  f.api.updatePlaybackUi();assert.equal(alert.hidden,true);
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
