import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {SparseGame} from "../../src/chess/game.js";
import {PositionStore} from "../../src/chess/position-store.js";
import {readViewerManifest as readExampleManifest} from "../../src/chess/placement-codec.js";
import {MachinePlayback,clockPawnPosition} from "../../src/playback/machine-line.js";
import {gameClockPawnTarget} from "../../src/chess/clock-pawn.js";
import {componentLineBindings} from "../../src/playback/component-lines.js";
import {createGateDemo,createInstructionDemo} from "../../src/playback/component-demo.js";
import {PlaybackControls,playbackInputPrompt,playbackTiming} from "../../src/playback/playback-controls.js";
import {playbackStatus} from "../../src/playback/playback-status.js";
import {gameMachineSnapshot, machineSnapshot} from "../../src/playback/abstract-machine.js";
import {instructionLines} from "../../src/playback/instruction-lines.js";
import {componentFrame,latestMoveCamera,moveFitsCamera,visibleMovePath,queenMoveTour} from "../../src/ui/move-visuals.js";
import {ProgrammedPlay} from "../../src/playback/programmed-play.js";
import {canCopyPosition} from "../../src/viewer/position-export.js";
import {attachMoveHistory} from "../../src/viewer/move-history.js";
import {roundedBoardAxis,shiftBoardCamera,squareCamera,zoomBoardCamera} from "../../src/ui/board-camera-shortcuts.js";

// Exercise the actual canvas handlers and playback action with a lightweight UI
// surface; the chess rules and machine playback still run their production code.
const app=(await readFile(new URL("../../src/viewer/app.js",import.meta.url),"utf8")).replaceAll("\r\n","\n");
function loadFunctions(scope,names) {
  Object.assign(scope,{roundedBoardAxis,shiftBoardCamera,squareCamera});
  scope.lineRequest??=0;
  scope.positionLoading??=false;
  scope.lastMoveHighlight??=null;
  scope.programmedPlay??=new ProgrammedPlay({getGame:()=>scope.game,getPlayback:()=>scope.componentPlayback,
    getPrompt:()=>playbackInputPrompt(scope.componentPlayback),
    blackFor:()=>({propose:async()=>({ok:false,reason:"No fixture response"})}),
    whiteFor:()=>({propose:async()=>({ok:false,reason:"No fixture response"})})});
  scope.refreshProgrammedAction??=async()=>{if(!scope.positionLoading&&!scope.lineUiBusy&&!scope.renderHold)return scope.programmedPlay.refresh();};
  scope.pauseAutomatic??=()=>{scope.programmedPlay.setBoth(false);scope.programmedPlay.invalidate();scope.playbackControls?.pause();};
  scope.disposeWhiteResponder??=()=>scope.programmedPlay.invalidate();
  scope.showProgrammedStop??=()=>{};
  vm.createContext(scope);
  for(const name of names) {
    const start=app.search(new RegExp(`^(?:async )?function ${name}\\(`,"m"));
    assert.notEqual(start,-1,`${name} must exist`);
    vm.runInContext(app.slice(start,app.indexOf("\n}",start)+2),scope);
  }
  return scope;
}
const noop=()=>{};
test("animation frames reuse visible material until a ply, viewport change, or new machine",()=>{
  const store={chunkCache:new Map(),originChunkKeys:()=>["view"],visiblePieces:()=>({})};
  const ui=loadFunctions({store,game:{positionVersion:0},pieceFrame:null},["piecesForFrame"]);
  const bounds={minX:-10,maxX:10,minY:-8,maxY:8};
  const partial=ui.piecesForFrame(bounds);
  store.chunkCache.set("view",{});
  const complete=ui.piecesForFrame(bounds);
  assert.notEqual(complete,partial,"A partial field must be drawn again once its chunk loads");
  assert.equal(ui.piecesForFrame({...bounds}),complete);
  ui.game.positionVersion++;
  const played=ui.piecesForFrame(bounds);
  assert.notEqual(played,complete);
  const moved=ui.piecesForFrame({...bounds,maxY:9});
  assert.notEqual(moved,played);
  ui.game={positionVersion:1};
  assert.notEqual(ui.piecesForFrame({...bounds,maxY:9}),moved);
});

test("grid and construction ray iteration terminate at both safe integer boundaries",()=>{
  let lines=0;
  const context=new Proxy({moveTo(){assert.ok(++lines<100,"Grid iteration must advance at the integer boundary");}},
    {get:(ctx,prop)=>ctx[prop]??noop});
  const ui=loadFunctions({camera:{x:Number.MAX_SAFE_INTEGER-4,y:Number.MIN_SAFE_INTEGER+4,scale:20},
    viewportSize:()=>({width:600,height:400}),context,boardHint:{classList:{toggle:noop}},
    DOMMatrix:class {},boardPattern:{setTransform:noop}},["boardToScreen","viewBounds","drawBackground","visibleRayRange"]);
  ui.drawBackground(ui.viewBounds());
  assert.ok(lines>0);
  const bounds={minX:Number.MAX_SAFE_INTEGER-5,maxX:Number.MAX_SAFE_INTEGER+40,minY:0,maxY:0};
  assert.equal(ui.visibleRayRange([0,0,1,0,-1],bounds)[1],Number.MAX_SAFE_INTEGER);
  assert.equal(ui.visibleRayRange([-100,0,1,0,-1],bounds),null);
});

test("a failed region load resets the camera target only if it is still current",async()=>{
  let reject;
  const messages=[],pins=[];
  const ui=loadFunctions({camera:{x:0,y:0,scale:20},viewRequest:0,desiredCamera:null,queuedCamera:null,cameraLoadingMessage:"",
    DETAIL_SCALE:1.6,normalizeCamera:next=>next,viewBounds:v=>v.x,scheduleRender:noop,scheduleLegalRefresh:noop,
    status:{querySelector:()=>({textContent:messages.at(-1)})},
    setStatus:msg=>messages.push(msg),console:{error:noop},store:{pinBounds:(...a)=>pins.push(a),originChunkKeys:x=>[x],
      chunkCache:new Map([[2,true]]),evict:noop,ensureBounds:()=>new Promise((_,fail)=>{reject=fail;})}},["clearCameraLoadingStatus","requestCamera"]);
  const jump=x=>ui.requestCamera({x,y:0,scale:20});
  const first=jump(1);await jump(2);reject(Error("old load"));await first;
  assert.equal(ui.desiredCamera.x,2);assert.ok(!messages.includes("Could not load this region"));
  const latest=jump(3);reject(Error("current load"));await latest;
  assert.equal(ui.desiredCamera.x,2);assert.deepEqual(pins.at(-1),[2]);assert.equal(messages.at(-1),"Could not load this region");
});
test("move history keeps a bounded window, retaining shared rows on Undo and branching",()=>{
  const rows=[],history=[];
  let created=0, scroll;
  const list={
    ownerDocument:{createElement(){created++;return {remove(){rows.splice(rows.indexOf(this),1);},
      getBoundingClientRect:()=>({height:22}),setAttribute(k,v){this[k]=String(v);},getAttribute(k){return this[k];}};}},
    style:{setProperty(){}},addEventListener(_,callback){scroll=callback;},
    replaceChildren(){rows.length=0;},append(item){rows.push(item);},
    insertBefore(item,next){rows.splice(next?rows.indexOf(next):rows.length,0,item);},
    get firstElementChild(){return rows[0];},
  };
  const update=attachMoveHistory(list);
  for(let n=1;n<=1000;n++){
    history.push({from:[n,0],to:[n,1]});
    update(history);
  }
  assert.equal(created,1000);
  assert.ok(rows.length<=32);
  const retained=rows.at(-2);
  history.pop();
  update(history);
  history.push({from:[20,34],to:[19,33],captured:"pawnsB"});
  update(history);
  update(history);
  assert.equal(created,1002); // One earlier row on Undo and the new branch.
  assert.equal(rows.at(-2),retained);
  assert.equal(rows.at(-1).textContent,"20,34 → 19,33 ×");
  list.scrollTop=500*22;scroll();
  assert.equal(rows[501-list.start].textContent,"501,0 → 501,1");
  assert.equal(rows[501-list.start]["aria-posinset"],"501");
  assert.equal(rows[501-list.start]["aria-setsize"],"1000");
  list.scrollTop=0;scroll();
  assert.equal(list.start,1);
  update([{from:[1,2],to:[2,2]}]);
  assert.deepEqual(rows.map(row=>row.textContent),["1,2 → 2,2"]);
  update([]);
  assert.equal(rows[0].className,"empty");
  assert.deepEqual(rows.map(row=>row.textContent),["No moves played yet."]);
});
test("camera bursts paint the latest view on the first frame without refreshing playback",async()=>{
  const frames=[],painted=[],keys=new Map([["loaded",true]]);
  const ui=loadFunctions({camera:{x:0,y:0,scale:20},viewRequest:0,queuedCamera:null,renderPending:false,cameraLoadingMessage:"",
    desiredCamera:null,DETAIL_SCALE:1.6,normalizeCamera:a=>({...a}),requestAnimationFrame:fn=>frames.push(fn),
    render:()=>painted.push(ui.camera.x),viewBounds:()=>({}),scheduleLegalRefresh:noop,
    store:{pinBounds:noop,originChunkKeys:()=>["loaded"],chunkCache:keys,evict:noop}},
    ["queueCamera","scheduleRender","clearCameraLoadingStatus","requestCamera"]);
  for(let x=1;x<=20;x++)ui.queueCamera({x,y:0,scale:20});
  assert.equal(frames.length,1);
  frames.shift()();
  assert.deepEqual(painted,[20]);
  assert.equal(frames.length,0);
  ui.queueCamera({x:21,y:0,scale:20});
  await ui.requestCamera({x:30,y:0,scale:20});
  frames.shift()();
  assert.deepEqual(painted,[20,30],"A later direct camera jump supersedes an older pointer event");
});

test("resizing refreshes the board projection and piece sprite resolution",()=>{
  const canvas={clientWidth:400,clientHeight:300},rasters=[];
  const ui=loadFunctions({canvas,viewport:null,devicePixelRatio:1,boardPixelRatio:1,
    camera:{x:0,y:0,scale:18},desiredCamera:{},context:{setTransform:noop},store:null,
    requestCamera:noop,spriteSize:0,sprites:new Map(),document:{createElement:()=>({
      getContext:()=>({drawImage:(...args)=>rasters.push(args)})})}},
    ["viewportSize","boardToScreen","resize","pieceSprite"]);
  const image={};
  ui.resize();
  const first=ui.pieceSprite("queensW",image);
  assert.equal(ui.pieceSprite("queensW",image),first);
  assert.deepEqual(Array.from(ui.boardToScreen(0,0)),[200,150]);
  canvas.clientWidth=600;ui.devicePixelRatio=2;ui.resize();
  assert.deepEqual(Array.from(ui.boardToScreen(0,0)),[300,150]);
  assert.notEqual(ui.pieceSprite("queensW",image),first);
  assert.deepEqual(rasters,[[image,0,0,18,18],[image,0,0,36,36]]);
  assert.equal(ui.sprites.size,1);
});

function board() {
  const pieces=new Map([["0,0","pawnsW"],["0,2","pawnsB"],["1,1","pawnsB"],["3,0","rooksW"]]);
  const game=new SparseGame({manifest:{bounds:{minX:-5,maxX:5,minY:-5,maxY:5},kings:{white:[],black:[]}},
    staticPieceAt:async(x,y)=>pieces.get(`${x},${y}`) ?? null});
  const messages=[],animations=[];
  const scope={game,store:game.store,selected:[0,0],selectedPiece:"pawnsW",selectedAnalysis:false,selectedGuide:null,
    legalMoves:[],legalRays:[],legalRequest:0,longRayRequest:0,boardClickRequest:0,legalRefreshTimer:null,
    clearTimeout,positionLoading:false,lineUiBusy:false,lineRequest:0,moveAnimation:null,renderHold:false,
    camera:{scale:20},PIECE_RENDER_SCALE:9,DETAIL_SCALE:1.6,componentPlayback:null,
    playbackControls:{pause:noop},screenToBoard:(x,y)=>[x,y],nearestVisibleGuide:()=>null,
    strategyUi:{inspect:()=>false,cancel:noop,afterUndo:noop,afterWhiteMove:async()=>{}},
    colorOf:piece=>piece.at(-1),setStatus:(...message)=>messages.push(message),scheduleRender:noop,
    updatePlaybackUi:noop,updateGameUi:noop,updateMachineUi:noop,refreshLandmarkAttackRays:async()=>{},
    showMoveAnimation:async move=>animations.push(move),refreshLegalMoves:async()=>{},messages,animations};
  return loadFunctions(scope,["isOpponentSelection","clearPieceSelection","deselectPiece","selectPiece","handleSquare","handleCanvasClick"]);
}

test("selected-piece clicks and invalid empty/capture moves quietly clear selection",async()=>{
  for(const destination of [[0,0],[4,4],[0,2]]) {
    const ui=board();
    await ui.handleCanvasClick(...destination);
    assert.equal(ui.selected,null);
    assert.equal(ui.selectedPiece,null);
    assert.equal(ui.legalMoves.length,0);
    assert.equal(ui.game.history.length,0);
    assert.deepEqual(ui.messages,[["Local field ready",true]]);
    assert.equal(ui.renderHold,false);
  }
  const ui=board();ui.selected=null;ui.selectedPiece=null;
  await ui.handleCanvasClick(4,4);
  assert.equal(ui.selected,null);
  assert.deepEqual(ui.messages,[["Local field ready",true]]);
});

test("valid empty-square moves and captures still execute and animate without cached move options",async()=>{
  for(const destination of [[0,1],[1,1]]) {
    const ui=board();
    await ui.handleCanvasClick(...destination);
    assert.equal(ui.selected,null);
    assert.equal(ui.game.history.length,1);
    assert.equal(await ui.game.pieceAt(...destination),"pawnsW");
    assert.equal(ui.animations.length,1);
    assert.equal(ui.animations[0].piece,"pawnsW");
  }
});

test("manual deviations with animation off reframe an offscreen move and keep visible moves in view through Undo", async () => {
  const ui=board(), cameras=[];
  const viewport={width:640,height:400};
  Object.assign(ui,{componentPlayback:{paused:"Deviation",choices:[]}, lineFollow:{checked:true},
    animateMoves:{checked:false},finishMoveAnimation:noop,playbackTiming,latestMoveCamera,moveFitsCamera,followPanels:[],
    viewportSize:()=>viewport,innerWidth:640,innerHeight:400,camera:{x:80,y:80,scale:20},desiredCamera:{scale:20},
    followedBlock:"old component",requestCamera:async camera=>{ui.camera=ui.desiredCamera=camera;cameras.push(camera);},lineNotice:""});
  loadFunctions(ui,["moveCameraRegion","focusLastMove","focusPlayback","showMoveAnimation","undoMove"]);
  await ui.handleCanvasClick(1,1);
  assert.deepEqual(cameras,[{x:1,y:1,scale:20}]);
  assert.equal(ui.followedBlock,null);
  await ui.handleCanvasClick(0,2);await ui.handleCanvasClick(0,1);
  assert.equal(cameras.length,1);
  await ui.undoMove();
  assert.equal(ui.game.history.length,1);
  assert.deepEqual(cameras,[{x:1,y:1,scale:20}]);
  ui.lineFollow.checked=false;
  await ui.handleCanvasClick(0,2);await ui.handleCanvasClick(0,1);
  assert.equal(cameras.length,1);
});

test("main viewer refreshes visible destinations for an offscreen selected piece",async()=>{
  const ui=board();ui.selected=[3,0];ui.selectedPiece="rooksW";
  ui.viewBounds=()=>({minX:5,maxX:8,minY:-1,maxY:1});ui.annotateSpecialMoves=moves=>moves;
  ui.updateLegalRays=()=>{};ui.resolveLongRays=async()=>{};
  loadFunctions(ui,["refreshLegalMoves"]);
  await ui.refreshLegalMoves({announce:true});
  assert.deepEqual(Array.from(ui.legalMoves,m=>[m.x,m.y]),[[5,0],[6,0],[7,0],[8,0]]);
  await ui.handleSquare(5,0,null);
  assert.equal(await ui.game.pieceAt(5,0),"rooksW");assert.equal(ui.game.history.length,1);
});

test("starting a position load cancels a pending manual move without releasing the newer render hold",async()=>{
  const ui=board(),before=ui.game.snapshot();ui.selected=[3,0];ui.selectedPiece="rooksW";
  let release,enter;const entered=new Promise(resolve=>{enter=resolve;});
  ui.store.firstOccupiedOnSegment=()=>{enter();return new Promise(resolve=>{release=resolve;});};
  const pending=ui.handleSquare(3,2,null);await entered;
  ui.positionLoading=true;ui.lineRequest++;ui.renderHold=true;ui.programmedPlay.invalidate();
  release(null);await pending;
  assert.deepEqual(ui.game.snapshot(),before);assert.equal(ui.game.history.length,0);
  assert.equal(ui.animations.length,0);assert.equal(ui.renderHold,true);
});

test("a failed position load releases obsolete move holds and animation instead of freezing the old board",async t=>{
  const ui=board();ui.renderHold=true;ui.lineUiBusy=true;ui.moveAnimation={};
  Object.assign(ui,{positionLoadController:null,AbortController,catalog:[],customMachines:[],machineSelect:{value:"old"},
    finishMoveAnimation(){ui.moveAnimation=null;},readExampleManifest,scheduleLegalRefresh:noop,
    landmarkAttackController:new AbortController()});
  t.mock.method(globalThis,"fetch",async()=>{throw new Error("Manifest unavailable");});
  ui.store.manifest.id="old";loadFunctions(ui,["loadPosition"]);
  await assert.rejects(ui.loadPosition("missing"),/Manifest unavailable/);
  assert.ok(ui.landmarkAttackController.signal.aborted);
  assert.equal(ui.positionLoading,false);assert.equal(ui.lineUiBusy,false);assert.equal(ui.renderHold,false);
  assert.equal(ui.moveAnimation,null);assert.equal(ui.machineSelect.value,"old");
});

test("an obsolete manifest failure leaves the newest failure and the last playable board intact",async t=>{
  const ui=board(),original=ui.game;
  const failures=new Map();
  Object.assign(ui,{positionLoadController:null,AbortController,catalog:[],customMachines:[],machineSelect:{},
    finishMoveAnimation(){},readExampleManifest,scheduleLegalRefresh:noop,landmarkAttackController:null});
  t.mock.method(globalThis,"fetch",(url,options)=>new Promise((resolve,reject)=>failures.set(url,{reject,signal:options.signal})));
  ui.store.manifest.id="current";loadFunctions(ui,["loadPosition"]);
  const first=ui.loadPosition("superseded"),second=ui.loadPosition("unavailable");
  const earlier=failures.get("./data/positions/superseded/manifest.json");
  assert.ok(earlier.signal.aborted);
  failures.get("./data/positions/unavailable/manifest.json").reject(Error("Missing replacement"));
  await assert.rejects(second,/Missing replacement/);
  earlier.reject(Error("Late failure"));
  await first;
  assert.equal(ui.machineSelect.value,"current");
  assert.equal(ui.game,original);
  assert.equal(ui.positionLoading,false);
});

test("friendly-piece reselection remains available and an analysis selection clears quietly",async()=>{
  const ui=board();
  await ui.handleCanvasClick(3,0);
  assert.equal(ui.selectedPiece,"rooksW");
  assert.equal(ui.game.history.length,0);
  ui.selectedAnalysis=true;ui.messages.length=0;
  await ui.handleCanvasClick(4,4);
  assert.equal(ui.selected,null);
  assert.deepEqual(ui.messages,[["Local field ready",true]]);
});

test("a stale square lookup cannot restore selection after a newer empty-square click",async()=>{
  const ui=board();ui.selected=null;ui.selectedPiece=null;
  let resolve;
  ui.game.pieceAt=(x)=>x===0?new Promise(done=>{resolve=done;}):Promise.resolve(null);
  const oldClick=ui.handleCanvasClick(0,0);
  await ui.handleCanvasClick(4,4);
  resolve("pawnsW");await oldClick;
  assert.equal(ui.selected,null);
  assert.deepEqual(ui.messages,[["Local field ready",true]]);
});

test("clicking during an animation pauses autoplay without starting another board action",async()=>{
  const ui=board();let pauses=0;
  ui.playbackControls.pause=()=>{pauses++;};ui.moveAnimation={};
  await ui.handleCanvasClick(0,1);
  assert.equal(pauses,1);
  assert.equal(ui.game.history.length,0);
  assert.deepEqual(ui.messages,[]);
});

test("pawn forward and capture options reach the highlight renderer without sliding rays",async()=>{
  const ui=board(),dots=[];
  ui.legalMoves=await ui.game.legalMovesInBounds([0,0],ui.store.manifest.bounds);
  assert.equal(ui.legalMoves.length,2);
  ui.context={save:noop,restore:noop,beginPath:noop,stroke:noop,setLineDash:noop,fill:noop,
    arc:(x,y)=>dots.push([x,y])};
  ui.boardToScreen=(x,y,offset=0)=>[x+offset,y+offset];
  loadFunctions(ui,["drawLegalMoves"]);
  ui.drawLegalMoves();
  assert.deepEqual(dots,[[.5,1.5],[1.5,1.5]]);
  ui.clearPieceSelection();dots.length=0;ui.drawLegalMoves();
  assert.deepEqual(dots,[]);
});

async function machineUi(t,id) {
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
  const root=new URL(`../../src/data/positions/${id}/`,import.meta.url);
  const store=new PositionStore(JSON.parse(await readFile(new URL("manifest.json",root))),templates,root.href.replace(/\/$/,""));
  const game=new SparseGame(store),playback=await MachinePlayback.attach(game,{requireWhiteInput:true});
  const animations=[],messages=[];
  const ui=loadFunctions({componentPlayback:playback,game,positionLoading:false,lineUiBusy:false,lineNotice:"",renderHold:false,moveAnimation:null,
    strategyUi:{cancel:noop},
    whiteInputControls:{hidden:id!=="small-white-io"},whiteIterations:{value:"1"},lineChoiceControls:{hidden:true},
    lineInput:{value:"0"},inputSquareOffset:{value:"0"},updatePlaybackUi:noop,clearPieceSelection:noop,
    updateGameUi:message=>messages.push(message),scheduleRender:noop,refreshLandmarkAttackRays:async()=>{},showMoveAnimation:async move=>animations.push(move)},["stepNextMove","stepPreviousMove"]);
  ui.playbackControls=new PlaybackControls({step:()=>ui.stepNextMove(),previous:noop,
    canAdvance:()=>!playback.needsInput&&!playback.needsWhiteInput});
  playback.whiteIterations=1;
  return {ui,playback,game,animations,messages};
}

test("a distant legal ray joins its continuation at the square center and clips both ends",()=>{
  const ui=board(),lines=[];
  const x=7_000_000_000_000_001,y=-x;
  ui.selected=[0,y];ui.selectedPiece="queensW";
  ui.context={save:noop,restore:noop,beginPath:noop,stroke:noop,setLineDash:noop,
    moveTo:(a,b)=>lines.push([a,b]),lineTo:(a,b)=>lines.push([a,b])};
  ui.viewportSize=()=>({width:320,height:240});
  ui.camera={x,y,scale:32};
  loadFunctions(ui,["boardToScreen","viewBounds","visibleRayRange","drawLegalMoves"]);
  const draw=distance=>{
    lines.length=0;
    ui.legalRays=[{dx:1,dy:0,distance,open:true}];
    ui.drawLegalMoves();
    return lines;
  };
  assert.deepEqual(draw(x),[[-16,104],[176,104],[176,104],[368,104]]);
  assert.deepEqual(draw(x+1_000),[[-16,104],[368,104]]);
  assert.deepEqual(draw(x-1_000),[[-16,104],[368,104]]);
});

test("a click in the last pixel of a distant register square still selects that file and rank",async()=>{
  const ui=board();
  ui.viewportSize=()=>({width:900,height:600});
  loadFunctions(ui,["screenToBoard","boardToScreen"]);
  let clicked;
  ui.strategyUi.inspect=point=>{clicked=Array.from(point);return true;};
  for(const x of [4000000000508597,Number.MAX_SAFE_INTEGER-8,-Number.MAX_SAFE_INTEGER+8]){
    const y=-x;
    ui.camera={x,y,scale:32};
    for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
      const [left,bottom]=ui.boardToScreen(x+dx,y+dy);
      for(const inset of [1,16,31]){
        await ui.handleCanvasClick(left+inset,bottom-inset);
        assert.deepEqual(clicked,[x+dx,y+dy]);
      }
    }
  }
});

test("distant one-pixel pans and held zooms preserve the exact square under the mouse",()=>{
  const handlers=new Map();
  const canvas={classList:{add:noop,remove:noop},setPointerCapture:noop,
    addEventListener:(name,fn)=>handlers.set(name,fn),getBoundingClientRect:()=>({left:11,top:21})};
  const x=4000000000508597,y=-4000000000365378;
  const ui=loadFunctions({canvas,MIN_SCALE:1e-9,drag:null,zoomBoardCamera,desiredCamera:{x,y,scale:32},
    viewportSize:()=>({width:900,height:600}),queueCoordinateReadout:square=>{ui.readout=Array.from(square,Math.floor);}},
    ["boardToScreen","screenToBoard","viewBounds"]);
  const normalizeStart=app.indexOf("const normalizeCamera =");
  vm.runInContext(app.slice(normalizeStart,app.indexOf("\nfunction queueCamera",normalizeStart)),ui);
  ui.queueCamera=next=>{ui.camera=ui.desiredCamera=ui.normalize(next);};
  ui.normalize=vm.runInContext("normalizeCamera",ui);
  const start=app.indexOf('canvas.addEventListener("pointerdown",');
  vm.runInContext(app.slice(start,app.indexOf('\ndocument.querySelector("#zoom-in")',start)),ui);
  const fire=(name,dx,dy)=>handlers.get(name)({clientX:461+dx,clientY:321+dy,pointerId:6,deltaY:-73,preventDefault:noop});
  const verify=(dx,dy)=>{
    const [left,bottom]=ui.boardToScreen(x,y);
    assert.ok(Math.abs(left+ui.camera.scale*31/32-450-dx)<1e-8);
    assert.ok(Math.abs(bottom-ui.camera.scale*31/32-300-dy)<1e-8);
    assert.deepEqual(ui.readout,[x,y]);
  };
  fire("pointerdown",31,-31);
  for(let n=1;n<=10;n++){
    fire("pointermove",31+n,-31-n);
    verify(31+n,-31-n);
    if(n===4)ui.zoomMainBoard(1.25);
    if(n===7)fire("wheel",31+n,-31-n);
    verify(31+n,-31-n);
  }
});

test("wheel zoom stays still at both limits and preserves the cursor anchor when reaching a limit",()=>{
  let wheel;
  const queued=[];
  const ui=loadFunctions({MIN_SCALE:1e-9,desiredCamera:{x:123,y:-456,scale:84},drag:null,zoomBoardCamera,
    viewportSize:()=>({width:1200,height:800}),
    canvas:{getBoundingClientRect:()=>({left:0,top:0}),addEventListener:(type,handler)=>{assert.equal(type,"wheel");wheel=handler;}},
    queueCamera:next=>queued.push(next)},["screenToBoard","zoomMainBoard"]);
  const normalizeStart=app.indexOf("const normalizeCamera =");
  vm.runInContext(app.slice(normalizeStart,app.indexOf("\nfunction queueCamera",normalizeStart)),ui);
  const wheelStart=app.indexOf('canvas.addEventListener(\n  "wheel",');
  assert.notEqual(wheelStart,-1);
  vm.runInContext(app.slice(wheelStart,app.indexOf('\ndocument.querySelector("#zoom-in")',wheelStart)),ui);
  let prevented=0;
  const scroll=deltaY=>wheel({clientX:973,clientY:157,deltaY,preventDefault:()=>prevented++});
  for(const [scale,delta] of [[84,-100],[84,0],[1e-9,100]]) {
    ui.desiredCamera.scale=scale;
    scroll(delta);
    assert.equal(queued.length,0,"A clamped scroll must not queue a camera update");
    assert.equal(ui.desiredCamera.x,123);
    assert.equal(ui.desiredCamera.y,-456);
  }
  for(const [scale,delta,expectedScale] of [[80,-100,84],[2e-9,1000,1e-9],[84,100,84*Math.exp(-.135)]]) {
    ui.desiredCamera.scale=scale;
    const before=ui.screenToBoard(973,157,ui.desiredCamera);
    scroll(delta);
    const next=queued.at(-1),after=ui.screenToBoard(973,157,next);
    assert.equal(next.scale,expectedScale);
    for(let axis=0;axis<2;axis++) assert.ok(Math.abs(before[axis]-after[axis])<=Math.abs(before[axis])*1e-14);
  }
  assert.equal(prevented,6);
});

test("main board keeps the held square under successive zooms and drags and only clicks after a fresh press",()=>{
  const handlers=new Map(),clicks=[];
  const canvas={classList:{add:noop,remove:noop},setPointerCapture:noop,
    addEventListener:(name,fn)=>handlers.set(name,fn),getBoundingClientRect:()=>({left:0,top:0})};
  const ui=loadFunctions({canvas,drag:null,zoomBoardCamera,desiredCamera:{x:14,y:-15,scale:8},
    viewportSize:()=>({width:900,height:600}),normalizeCamera:camera=>camera,
    queueCoordinateReadout:square=>{ui.readout=Array.from(square);},queueCamera:camera=>{ui.desiredCamera=camera;},
    handleCanvasClick:async(x,y)=>{clicks.push([x,y]);}},["screenToBoard"]);
  const start=app.indexOf('canvas.addEventListener("pointerdown",');
  const end=app.indexOf('\ndocument.querySelector("#zoom-in")',start);
  vm.runInContext(app.slice(start,end),ui);
  const fire=(type,x,y,extra={})=>handlers.get(type)({clientX:x,clientY:y,pointerId:5,...extra});
  const square=(x,y)=>Array.from(ui.screenToBoard(x,y,ui.desiredCamera));
  const anchor=square(610,236);
  fire("pointerdown",610,236);
  ui.zoomMainBoard(2);
  assert.deepEqual(square(610,236),anchor);
  fire("pointermove",634,244);
  assert.deepEqual(ui.readout,anchor);
  fire("wheel",634,244,{deltaY:-100,preventDefault:noop});
  ui.zoomMainBoard(0.5);
  fire("pointermove",646,254);
  for(const axis of [0,1])assert.ok(Math.abs(ui.readout[axis]-anchor[axis])<1e-12);
  fire("pointerup",646,254);
  fire("pointerdown",610,236);
  ui.zoomMainBoard(2);
  fire("pointerup",610,236);
  assert.deepEqual(clicks,[]);
  const {x,y}=ui.desiredCamera;
  ui.zoomMainBoard(0.5);
  assert.deepEqual([ui.desiredCamera.x,ui.desiredCamera.y],[x,y]);
  fire("pointerdown",610,236);
  fire("pointerup",610,236);
  assert.deepEqual(clicks,[[610,236]]);
});

test("forward playback replaces undone status only when it actually plays a move",async t=>{
  const {ui,messages}=await machineUi(t,"small-inc");
  assert.equal((await ui.stepNextMove()).ok,true);
  assert.equal(messages.at(-1),"Move played");
  await ui.stepPreviousMove();
  assert.equal(messages.at(-1),"Playback move undone");
  assert.equal((await ui.stepNextMove()).ok,true);
  assert.equal(messages.at(-1),"Move played");
  ui.componentPlayback.next=async()=>({ok:false,message:"Stopped"});
  assert.equal((await ui.stepNextMove()).ok,false);
  assert.equal(messages.at(-1),undefined);
});

test("Undo follows the restored component, waits for its camera, and respects Follow camera",async t=>{
  for(const follow of [true,false]) {
    const {ui,game,playback}=await machineUi(t,"small-inc");
    const viewport={width:1280,height:720},frames=[];
    while(frames.length<2 || frames.at(-1).key===frames.at(-2).key) {
      assert.equal((await playback.next()).ok,true);
      frames.push(componentFrame(playback.instance,playback.lastEdge,viewport));
      assert.ok(frames.length<100,"Playback must cross a component boundary");
    }
    const before=game.history.length,cameras=[];
    let release;
    Object.assign(ui,{lineFollow:{checked:follow},followedBlock:frames.at(-1).key,componentFrame,moveFitsCamera,
      viewportSize:()=>viewport,innerWidth:1280,innerHeight:720,followPanels:[],PIECE_RENDER_SCALE:9,
      camera:{x:-5000,y:5000,scale:20},undoButton:{},console,
      updateGameUi:()=>playback.sync(),
      requestCamera:async camera=>{cameras.push({...camera});await new Promise(resolve=>{release=resolve;});}});
    loadFunctions(ui,["moveCameraRegion","undoMove","focusPlayback"]);
    const handler=app.indexOf("undoButton.onclick =");
    vm.runInContext(app.slice(handler,app.indexOf("\n",handler)),ui);
    const pending=ui.undoButton.onclick();
    assert.equal(game.history.length,before-1);
    if(follow) {
      assert.deepEqual(cameras,[frames.at(-2).camera]);
      assert.equal(ui.lineUiBusy,true);
      await ui.undoButton.onclick();
      assert.equal(game.history.length,before-1,"A camera load must not admit another Undo");
      release();
    } else assert.deepEqual(cameras,[]);
    await pending;
    assert.equal(ui.lineUiBusy,false);
    assert.equal(ui.playbackControls.busy,false);

    // Previous move also recenters after a manual pan within the same block.
    cameras.length=0;
    ui.requestCamera=async camera=>cameras.push({...camera});
    Object.assign(ui,{animateMoves:{checked:false},finishMoveAnimation:noop,playbackTiming});
    loadFunctions(ui,["showMoveAnimation"]);
    await ui.stepPreviousMove();
    const edge=playback.lastEdge??playback.choices[0]?.edge;
    assert.equal(ui.lineNotice,"");
    assert.deepEqual(cameras,follow?[componentFrame(playback.instance,edge,viewport).camera]:[]);

    cameras.length=0;
    ui.previousStateButton={};
    const stateHandler=app.indexOf("previousStateButton.onclick =");
    vm.runInContext(app.slice(stateHandler,app.indexOf("\nasync function stepPreviousMove",stateHandler)),ui);
    await ui.previousStateButton.onclick();
    assert.equal(game.history.length,0);
    assert.deepEqual(cameras,follow?[componentFrame(playback.instance,playback.choices[0]?.edge,viewport).camera]:[]);
  }
});

test("reversing a clock-pawn move retains its pawn camera tour and restored component",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
  const {game,playback}=await createGateDemo(templates,componentLineBindings.find(b=>b.id==="fifty-gate"));
  while(game.history.at(-1)?.piece!=="pawnsW")assert.equal((await playback.next()).ok,true);
  const move=game.history.at(-1),animations=[];
  const ui=loadFunctions({game,componentPlayback:playback,positionLoading:false,lineUiBusy:false,moveAnimation:null,
    strategyUi:{cancel:noop},
    renderHold:false,lineNotice:"",followedBlock:null,clearPieceSelection:noop,updateGameUi:noop,
    updatePlaybackUi:noop,scheduleRender:noop,refreshLandmarkAttackRays:async()=>{},
    showMoveAnimation:async(...args)=>animations.push(args)},["stepPreviousMove"]);
  await ui.stepPreviousMove();
  const [reverse,cameraEdge]=animations[0];
  assert.deepEqual(reverse.from,move.to);
  assert.deepEqual(reverse.to,move.from);
  assert.equal(reverse.edge.actor,"clockPawn");
  assert.equal(cameraEdge,playback.lastEdge);
  const frame=componentFrame(playback.instance,cameraEdge,{width:1280,height:720});
  const tour=queenMoveTour(reverse,{minX:0,maxX:0,minY:0,maxY:0},frame.camera,{width:1280,height:720});
  assert.ok(tour.local,"Undo must visit the outside pawn before returning to the component");
  assert.deepEqual(tour.home,frame.camera);
});

function clipboardUi(clipboard) {
  const button=()=>({disabled:false,setAttribute:noop});
  const ui=loadFunctions({store:{manifest:{pieceCount:2_999_999}},game:{snapshot:()=>"current"},
    copyButton:button(),copyGameButton:button(),copyStatus:{textContent:""},copyInProgress:false,
    canCopyPosition,AbortController,navigator:{clipboard},console:{error:noop},
    ClipboardItem:class {constructor(data){this.data=data;}}},["updateCopyButtons","copyToClipboard"]);
  ui.updateCopyButtons();
  return ui;
}

test("both copy buttons share strict eligibility and busy state with activation-safe writes",async()=>{
  let resolve,blobPromise;
  const writes=[],exports=[];
  const ui=clipboardUi({write:async items=>{writes.push(items);blobPromise=items[0].data["text/plain"];await blobPromise;}});
  ui.gameClipboardBlob=(store,game,signal)=>{exports.push({store,game,signal});return new Promise(done=>{resolve=done;});};
  ui.positionClipboardBlob=()=>{throw new Error("Wrong exporter");};
  const pending=ui.copyToClipboard(true);
  assert.equal(writes.length,1,"Clipboard write starts synchronously during the click");
  assert.equal(exports[0].game,ui.game);
  assert.equal(ui.copyButton.disabled,true);
  assert.equal(ui.copyGameButton.disabled,true);
  await ui.copyToClipboard();
  assert.equal(writes.length,1,"A second copy cannot run concurrently");
  resolve(new Blob(["game"]));await pending;
  assert.equal(ui.copyStatus.textContent,"Game copied.");
  assert.equal(exports[0].signal.aborted,true);
  assert.equal(ui.copyButton.disabled,false);
  assert.equal(ui.copyGameButton.disabled,false);
  for(const count of [3_000_000,3_000_001]) {
    ui.store.manifest.pieceCount=count;
    ui.updateCopyButtons();
    assert.equal(ui.copyButton.disabled,true);
    assert.equal(ui.copyGameButton.disabled,true);
    await ui.copyToClipboard(true);
    assert.equal(writes.length,1);
  }
});

test("shared clipboard fallback handles both exports, denial, and a changed position",async()=>{
  const writes=[];
  const ui=clipboardUi({writeText:async text=>writes.push(text)});
  ui.positionClipboardBlob=async(store,snapshot)=>{assert.equal(snapshot,"current");return new Blob(["position"]);};
  ui.gameClipboardBlob=async()=>new Blob(["game"]);
  await ui.copyToClipboard();
  assert.equal(ui.copyStatus.textContent,"Position copied.");
  await ui.copyToClipboard(true);
  assert.deepEqual(writes,["position","game"]);
  ui.navigator.clipboard.writeText=async()=>{throw new DOMException("Denied","NotAllowedError");};
  await ui.copyToClipboard(true);
  assert.match(ui.copyStatus.textContent,/Allow clipboard access/);
  assert.equal(ui.copyGameButton.disabled,false);
  let resolve;
  ui.navigator.clipboard.writeText=async()=>new Promise(done=>{resolve=done;});
  const pending=ui.copyToClipboard(true);
  while(!resolve) await new Promise(done=>setImmediate(done));
  ui.store={manifest:{pieceCount:3_000_000}};
  ui.copyStatus.textContent="";
  resolve();await pending;
  assert.equal(ui.copyStatus.textContent,"");
  assert.equal(ui.copyGameButton.disabled,true);
  assert.equal(ui.copyButton.disabled,true);
});

test("landmark attack refreshes cancel obsolete work and publish only the latest position",async()=>{
  let release,queries=0,active=0,maxActive=0,renders=0,cancelled=0,enter;
  const started=new Promise(resolve=>{enter=resolve;});
  const game={history:[],positionVersion:0,pieceAt:async()=>"queensW",slidingRayLimits:async(from,piece,{background,signal})=>{
    assert.equal(background,true);
    queries++;active++;maxActive=Math.max(maxActive,active);
    try {
      if(queries===1) await new Promise((resolve,reject)=>{
        release=resolve;enter();
        signal.addEventListener("abort",()=>{cancelled++;reject(signal.reason);},{once:true});
      });
    } finally {active--;}
    return [{dx:1,dy:0,distance:from[0]+1}];
  }};
  const ui=loadFunctions({store:{},game,landmarkAttackRequest:0,landmarkAttackTask:null,
    landmarkAttackController:null,landmarkAttackGame:null,landmarkAttackVersion:-1,
    AbortController,setTimeout,clearTimeout,moveAnimation:null,renderHold:false,lineUiBusy:false,
    landmarkAttackRays:[],landmarkPositions:()=>[{index:0,position:[game.history.length,0]}],
    kindOf:()=>"queen",scheduleRender:()=>renders++},["refreshLandmarkAttackRays"]);
  const first=ui.refreshLandmarkAttackRays();
  await Promise.race([first,started]);
  assert.ok(release);
  game.history.push({});
  game.positionVersion++;
  const queued=[ui.refreshLandmarkAttackRays(),ui.refreshLandmarkAttackRays()];
  assert.equal(queries,1,"No overlapping worker should start");
  release();await Promise.all([first,...queued]);
  assert.equal(queries,3,"Only the latest request computes a preview and full rays");
  assert.equal(cancelled,1,"The obsolete query is aborted rather than drained");
  assert.equal(maxActive,1);
  assert.equal(renders,2,"Publish only the latest preview and its full replacement");
  assert.deepEqual(Array.from(ui.landmarkAttackRays[0].position),[1,0]);
  assert.equal(ui.landmarkAttackGame,game);
  assert.equal(ui.landmarkAttackVersion,1);
  assert.equal(ui.landmarkAttackTask,null);
  await ui.refreshLandmarkAttackRays();
  assert.equal(queries,5,"A finished worker must allow subsequent preview/full refreshes");
});

test("refutation inspection consumes a board click without selecting or moving a piece",async()=>{
  const ui=board();let inspections=0;
  ui.strategyUi.inspect=()=>{inspections++;return true;};
  await ui.handleCanvasClick(0,1);
  assert.equal(inspections,1);assert.equal(ui.game.history.length,0);assert.deepEqual(ui.selected,[0,0]);
});

test("a manual White move refreshes the unified response only after releasing the render hold",async()=>{
  const ui=board();let replies=0;
  ui.refreshProgrammedAction=async()=>{assert.equal(ui.renderHold,false);assert.equal(ui.game.turn,"B");replies++;};
  await ui.handleCanvasClick(0,1);assert.equal(replies,1);
});

test("a manual Black move refreshes the unified White response after animation and releases the render hold",async()=>{
  const ui=board();let replies=0;
  ui.game.turn="B";ui.selected=[0,2];ui.selectedPiece="pawnsB";
  ui.refreshProgrammedAction=async()=>{
    assert.equal(ui.renderHold,false);assert.equal(ui.game.turn,"W");
    assert.equal(ui.animations.length,1);replies++;
  };
  await ui.handleCanvasClick(0,1);assert.equal(replies,1);
});

test("local queen rays stay visible and faster full rays don't wait for a slower queen",async()=>{
  let release,enter;
  const started=new Promise(resolve=>{enter=resolve;});
  const game={history:[],positionVersion:0,pieceAt:async()=>"queensW",
    slidingRayLimits:async(from,piece,{maxDistance=Infinity})=>{
      if(maxDistance===32)return [{dx:1,dy:0,distance:32,infinite:false}];
      if(from[0]===30)return [{dx:1,dy:0,distance:128,infinite:false}];
      await new Promise(resolve=>{release=resolve;enter();});
      return [{dx:1,dy:0,distance:Infinity,infinite:true}];
    }};
  const ui=loadFunctions({store:{},game,landmarkAttackRequest:0,landmarkAttackTask:null,
    landmarkAttackController:null,landmarkAttackGame:null,landmarkAttackVersion:-1,
    AbortController,setTimeout,clearTimeout,moveAnimation:null,renderHold:false,lineUiBusy:false,
    landmarkAttackRays:[],landmarkPositions:()=>[{index:0,position:[10,20]},{index:1,position:[30,40]}],
    kindOf:()=>"queen",scheduleRender:noop},["refreshLandmarkAttackRays"]);
  const pending=ui.refreshLandmarkAttackRays();
  await Promise.race([pending,started]);
  assert.ok(release);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(ui.landmarkAttackRays[0].rays[0].distance,32);
  assert.equal(ui.landmarkAttackRays[1].rays[0].distance,128,
    "The faster queen should already have full rays while the first has its preview");
  assert.equal(ui.landmarkAttackVersion,game.positionVersion);
  assert.deepEqual(Array.from(ui.landmarkAttackRays[0].position),[10,20]);
  release();await pending;
  assert.equal(ui.landmarkAttackRays[0].rays[0].distance,Infinity);
});

test("landmark rays are hidden on stale boards and throughout move animations",()=>{
  let strokes=0;
  const game={positionVersion:4},context={save:noop,restore:noop,setLineDash:noop,
    beginPath:noop,moveTo:noop,lineTo:noop,stroke:()=>strokes++};
  const ui=loadFunctions({game,landmarkAttackGame:game,landmarkAttackVersion:4,
    landmarkAttackRays:[{index:0,position:[10,20],rays:[{dx:1,dy:0,distance:1}]}],
    moveAnimation:null,renderHold:false,lineUiBusy:false,context,camera:{scale:10},DETAIL_SCALE:1.6,
    visibleRayRange:()=>[0,1],boardToScreen:(...point)=>point},["drawLandmarkAttacks"]);
  ui.moveAnimation={};ui.drawLandmarkAttacks();assert.equal(strokes,0);
  ui.moveAnimation=null;game.positionVersion++;ui.drawLandmarkAttacks();assert.equal(strokes,0);
  ui.landmarkAttackVersion=5;ui.landmarkAttackGame={};ui.drawLandmarkAttacks();assert.equal(strokes,0);
  ui.landmarkAttackGame=game;ui.drawLandmarkAttacks();assert.equal(strokes,1);
});

test("Key queens keep their capture squares and identities, then track restored queens after Undo",async()=>{
  for(let capturedIndex=0;capturedIndex<4;capturedIndex++) {
    const starts=[[0,0],[10,0],[20,0],[30,0]],from=starts[capturedIndex];
    const capture=[from[0],1],attacker=[from[0]+4,1];
    const victimColor=capturedIndex===0?"W":"B",attackerColor=victimColor==="W"?"B":"W";
    const pieces=new Map(starts.map((point,index)=>[point.join(","),index===0?"queensW":"queensB"]));
    pieces.set(attacker.join(","),`queens${attackerColor}`);
    pieces.set("100,100",`pawns${victimColor}`);
    const store={manifest:{markers:{whiteQueenStart:starts[0],registerQueens:starts.slice(1)},registerRays:{},
      bounds:{minX:-10,maxX:110,minY:-10,maxY:110}},staticPieceAt:async(x,y)=>pieces.get(`${x},${y}`)??null};
    const game=new SparseGame(store);game.turn=victimColor;
    const cameras=[],messages=[],buttons=starts.map((_,index)=>({dataset:{landmark:String(index)}}));
    let decodes=0;
    const ui=loadFunctions({store,game,gameMachineSnapshot:g=>{decodes++;return gameMachineSnapshot(g);},
      decodedGame:null,decodedPosition:null,decodedVersion:-1,landmarkButtons:buttons,selected:null,selectedGuide:null,
      clearPieceSelection:noop,desiredCamera:{scale:10},queueCamera:camera=>cameras.push(camera),
      setStatus:(text)=>messages.push(text),landmarkAttackRequest:0,landmarkAttackTask:null,landmarkAttackRays:[],scheduleRender:noop,
      landmarkAttackController:null,landmarkAttackGame:null,landmarkAttackVersion:-1,
      AbortController,setTimeout,clearTimeout,moveAnimation:null,renderHold:false,lineUiBusy:false,
      kindOf:piece=>piece?.replace(/[WB]$/,"").replace(/s$/,"")},
      ["currentMachineSnapshot","landmarkTargets","landmarkPositions","isSelectedLandmark","refreshLandmarkAttackRays"]);
    const handlerStart=app.indexOf("\nlandmarkButtons.forEach((button) => {");
    assert.notEqual(handlerStart,-1);
    vm.runInContext(app.slice(handlerStart,app.indexOf("\njumpClockPawnButton.onclick",handlerStart)),ui);
    const focus=(index,point)=>{
      buttons[index].onclick();
      assert.deepEqual({...cameras.at(-1)},{x:point[0]+.5,y:point[1]+.5,scale:20});
    };
    assert.equal((await game.move(from,capture)).ok,true);
    assert.equal((await game.move(attacker,capture)).ok,true);
    assert.equal(machineSnapshot(store.manifest,game.history).positions[capturedIndex],null);
    for(let index=0;index<4;index++) focus(index,index===capturedIndex?capture:starts[index]);
    focus(capturedIndex,capture);
    assert.match(messages.at(-1),/capture square located/);
    assert.equal(ui.landmarkPositions().length,3);
    const recordedDecodes=decodes;
    ui.landmarkPositions();
    assert.equal(decodes,recordedDecodes,"Additional camera frames reuse the decoded position");
    ui.selected=capture;
    assert.equal(ui.isSelectedLandmark(),false,"The capturing queen must not inherit the captured queen's identity");
    game.slidingRayLimits=async()=>[{dx:1,dy:0,distance:1}];
    await ui.refreshLandmarkAttackRays();
    assert.deepEqual(Array.from(ui.landmarkAttackRays,attack=>attack.index),[0,1,2,3].filter(index=>index!==capturedIndex));
    assert.equal((await game.move([100,100],[100,100+(victimColor==="W"?1:-1)])).ok,true);
    assert.equal((await game.move(capture,[from[0]+4,1])).ok,true);
    focus(capturedIndex,capture);
    for(let undo=0;undo<3;undo++) assert.equal(game.undo(),true);
    focus(capturedIndex,capture);
    assert.equal(ui.landmarkTargets()[capturedIndex].captured,false);
    assert.doesNotMatch(messages.at(-1),/capture/);
    assert.equal(game.undo(),true);
    assert.equal((await game.move(from,[from[0],2])).ok,true);
    focus(capturedIndex,[from[0],2]);
    assert.equal(ui.landmarkPositions().length,4);
  }
});

test("Jump to pawn follows moves, retains its capture square, and recovers through Undo and Reset",async()=>{
  const pieces=new Map([["10,10","pawnsW"],["14,11","rooksB"],["0,0","pawnsW"]]);
  const store={manifest:{fiftyMoveRule:true,markers:{clockPawnStart:[10,10]}},
    staticPieceAt:async(x,y)=>pieces.get(`${x},${y}`)??null};
  const game=new SparseGame(store),cameras=[],messages=[];
  const ui=loadFunctions({store,game,gameClockPawnTarget,selectedGuide:{},clearPieceSelection:noop,
    desiredCamera:{scale:10},queueCamera:camera=>cameras.push({...camera}),
    setStatus:message=>messages.push(message)},["jumpToClockPawn"]);
  const jump=(point,captured=false)=>{
    ui.jumpToClockPawn();
    assert.deepEqual(cameras.at(-1),{x:point[0]+.5,y:point[1]+.5,scale:Math.max(20,ui.desiredCamera.scale)});
    assert.equal(ui.selectedGuide,null);
    assert.equal(messages.at(-1),`50-move prevention pawn${captured?" capture square":""} located`);
  };
  jump([10,10]);
  assert.equal((await game.move([10,10],[10,11])).ok,true);
  jump([10,11]);
  assert.equal((await game.move([14,11],[10,11])).ok,true);
  jump([10,11],true);
  assert.equal(clockPawnPosition(store.manifest,game.history),null,"Playback must not reuse a captured pawn");
  assert.equal((await game.move([0,0],[0,1])).ok,true);
  assert.equal((await game.move([10,11],[14,11])).ok,true);
  ui.desiredCamera.scale=40;
  jump([10,11],true);
  for(let i=0;i<3;i++)assert.equal(game.undo(),true);
  jump([10,11]);
  game.reset();jump([10,10]);
  store.manifest.fiftyMoveRule=false;
  const count=cameras.length;
  ui.jumpToClockPawn();
  assert.equal(cameras.length,count);
});

test("the occupied component labels every named square, with no entrance or exit destinations",async t=>{
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
  const demos=[];
  for(const binding of componentLineBindings)
    demos.push(await createGateDemo(templates,binding));
  for(const id of ["small-inc","small-white-io","small-dec","small-black-io","four-state-machine"]) {
    const root=new URL(`../../src/data/positions/${id}/`,import.meta.url);
    const store=new PositionStore(JSON.parse(await readFile(new URL("manifest.json",root))),templates,root.href.replace(/\/$/,""));
    for(const candidate of instructionLines(store.manifest,templates))
      demos.push(await createInstructionDemo(store,candidate.state[0],candidate.line.branch==="nonzero"?[1,1,1]:[0,0,0]));
  }
  for(const {game,playback} of demos) {
    for(const name of ["entrance","exit"]) {
      assert.equal(Object.hasOwn(playback.instance.line.squares,name),false);
      assert.throws(()=>playback.instance.square(name),/Unknown .*square/);
    }
    const labels=[],boxes=[];
    const context={save:noop,restore:noop,setLineDash:noop,beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop,arc:noop,strokeText:noop,
      strokeRect:(...box)=>boxes.push(box),fillText:(...label)=>labels.push(label)};
    const ui=loadFunctions({game,componentPlayback:playback,context,camera:{scale:20},PIECE_RENDER_SCALE:9,
      moveAnimation:null,lineChoice:{value:""},boardToScreen:(x,y)=>[x,y],
      visibleMovePath,viewBounds:()=>game.store.manifest.bounds},["currentLastMoveHighlight","drawMoveHighlight","drawComponentPlayback"]);
    for(let step=0;step<2;step++) {
      assert.equal((await playback.next()).ok,true);
      labels.length=0;boxes.length=0;
      const deferred=[];
      ui.drawComponentPlayback(deferred);
      assert.equal(labels.length,0,"Square outlines draw first; all square text is deferred above the pieces");
      for(const draw of deferred)draw();
      const names=Object.keys(playback.instance.line.squares);
      assert.equal(labels.length,names.length);
      assert.equal(boxes.length,names.length);
      for(const name of names) {
        const [x,y]=playback.instance.square(name);
        assert.ok(labels.some(([text,labelX,labelY])=>text && labelX===x+2 && labelY===y-1),`${playback.instance.line.id}: ${name} must be labeled`);
      }
    }
  }
});

test("submitting WHITE input confirms its count and executes exactly the advertised White move",async t=>{
  const {ui,playback,game,animations}=await machineUi(t,"small-white-io");
  const next=playback.choices[0];
  assert.equal(playback.needsWhiteInput,true);
  const status=playbackStatus(playback,{prompt:playbackInputPrompt(playback)});
  assert.equal(status.kind,"input");
  assert.ok(status.text.startsWith(`Next — White: ${next.edge.text}`));
  assert.equal((await ui.playbackControls.next()).ok,true);
  assert.equal(playback.needsWhiteInput,false);
  assert.equal(playback.whiteInputCount,1);
  assert.equal(game.history.length,1);
  assert.deepEqual(game.history[0].from,next.from);
  assert.deepEqual(game.history[0].to,next.to);
  assert.equal(animations.length,1);
  assert.equal(playbackStatus(playback).kind,"ready");
});

test("invalid WHITE input neither confirms a count nor plays a move",async t=>{
  const {ui,playback,game}=await machineUi(t,"small-white-io");
  ui.whiteIterations.value="0";playback.whiteIterations=null;
  assert.equal((await ui.playbackControls.next()).ok,false);
  assert.equal(playback.needsWhiteInput,true);
  assert.equal(game.history.length,0);
});

test("confirming WHITE after manual progress saves the count without making another move",async t=>{
  for(const moves of [1,2,9]) {
    const {ui,playback,game,animations}=await machineUi(t,"small-white-io");
    for(let i=0;i<moves;i++) {
      const next=playback.choices[0];
      assert.equal((await game.move(next.from,next.to)).ok,true);
      await playback.prepare();
    }
    assert.equal(playback.needsWhiteInput,true);
    assert.equal(playback.whiteInputMovePending,false);
    const prompt=playbackInputPrompt(playback);
    assert.match(prompt.message,/prompted move has already been played/);
    assert.doesNotMatch(prompt.message,/plays this move/);
    const before=game.snapshot();ui.whiteIterations.value="3";
    assert.equal((await ui.playbackControls.next()).ok,true);
    assert.equal(playback.whiteInputCount,3);
    assert.equal(playback.needsWhiteInput,false);
    assert.deepEqual(game.snapshot(),before);
    assert.equal(animations.length,0);
    while(game.history.length)assert.equal(playback.previous(),true);
    assert.equal(playback.needsWhiteInput,true);
    assert.equal(playback.whiteInputCount,null);
    ui.whiteIterations.value="2";
    assert.equal((await ui.playbackControls.next()).ok,true);
    assert.equal(game.history.length,1);
    assert.equal(playback.whiteInputCount,2);
  }
});

test("Undo preserves later WHITE moves' choice but reopens it before the prompted move",async t=>{
  const {ui,playback,game}=await machineUi(t,"small-white-io");
  ui.whiteIterations.value="3";
  assert.equal((await ui.playbackControls.next()).ok,true);
  assert.equal((await ui.playbackControls.next()).ok,true);
  assert.equal(playback.previous(),true);
  assert.equal(playback.whiteInputCount,3);
  assert.equal(playback.needsWhiteInput,false);
  assert.equal(playback.previous(),true);
  assert.equal(playback.whiteInputCount,null);
  assert.equal(playback.needsWhiteInput,true);
  assert.equal(playback.whiteInputMovePending,true);
  ui.whiteIterations.value="2";
  assert.equal((await ui.playbackControls.next()).ok,true);
  assert.equal(game.history.length,1);
  assert.equal(playback.whiteInputCount,2);
});

test("replacing the prompted move at the same history length invalidates the old choice",async t=>{
  const {ui,playback,game}=await machineUi(t,"small-white-io");
  assert.equal((await ui.playbackControls.next()).ok,true);
  const move=game.history[0];
  game.undo();
  assert.equal((await game.move(move.from,move.to)).ok,true);
  await playback.prepare();
  assert.equal(playback.needsWhiteInput,true);
  assert.equal(playback.whiteInputMovePending,false);
  ui.whiteIterations.value="4";
  assert.equal((await ui.playbackControls.next()).ok,true);
  assert.equal(playback.whiteInputCount,4);
  assert.equal(game.history.length,1);
});

test("BLACK input status advertises its X-to-S move and submission executes it",async t=>{
  const {ui,playback,game,animations}=await machineUi(t,"small-black-io");
  while(!playback.needsInput)assert.equal((await playback.next()).ok,true);
  const before=game.history.length,next=playback.choices[0];
  const status=playbackStatus(playback,{prompt:playbackInputPrompt(playback)});
  assert.equal(status.kind,"input");
  assert.ok(status.text.startsWith(`Next — Black: ${next.edge.text}`));
  assert.match(status.text,/queen from X onto S/);
  assert.equal((await ui.playbackControls.next()).ok,true);
  assert.equal(game.history.length,before+1);
  assert.equal(game.history.at(-1).piece,"queensB");
  assert.equal(playback.needsInput,false);
  assert.equal(animations.length,1);
  assert.equal(playback.previous(),true);
  assert.equal(playback.needsInput,true);
  ui.lineInput.value="2";
  assert.equal((await ui.playbackControls.next()).ok,true);
  assert.equal(game.history.length,before+1);
  assert.equal(playback.needsInput,false);
});
