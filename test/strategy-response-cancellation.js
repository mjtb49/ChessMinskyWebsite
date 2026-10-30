import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {SparseGame} from "../dist/game.js";
import {ReviewedBlackOpponent} from "../dist/machine-strategy.js";

const app=(await readFile(new URL("../dist/app.js",import.meta.url),"utf8")).replaceAll("\r\n","\n");
const start=app.indexOf("async function playStrategyResponse(");
const wrapper=app.slice(start,app.indexOf("\n}",start)+2);
const blackUi=(await readFile(new URL("../dist/machine-strategy-ui.js",import.meta.url),"utf8"))
  .replace(/^import .*\r?\n/gm,"").replace("export function setupMachineStrategyUI","function setupMachineStrategyUI");
const deferred=()=>{let resolve;return {promise:new Promise(done=>{resolve=done;}),resolve:value=>resolve(value)};};
function blackGame() {
  const game=new SparseGame({manifest:{bounds:{minX:0,minY:0,maxX:10,maxY:10},kings:{white:[],black:[]}},
    staticPieceAt:async(x,y)=>x===0 && y===0?"queensB":null});
  game.turn="B";return game;
}
function ui(game) {
  const scope={game,positionLoading:false,lineUiBusy:false,lineRequest:0,moveAnimation:null,renderHold:false,
    componentPlayback:null,clearPieceSelection(){},updatePlaybackUi(){},scheduleRender(){},updateGameUi(){},updateMachineUi(){},
    refreshLandmarkAttackRays:async()=>{},showMoveAnimation:async()=>{}};
  vm.createContext(scope);vm.runInContext(wrapper,scope);return scope;
}

test("Black opponent propagates cancellation through real asynchronous move legality",async()=>{
  const game=blackGame(),before=game.snapshot(),entered=deferred(),release=deferred();let current=true;
  game.store.firstOccupiedOnSegment=async()=>{entered.resolve();await release.promise;return null;};
  const opponent=new ReviewedBlackOpponent({store:game.store});
  const pending=opponent.play(game,{ok:true,version:game.positionVersion,from:[0,0],to:[0,3],reason:"Test reply"},{isCurrent:()=>current});
  await entered.promise;current=false;release.resolve();const result=await pending;
  assert.equal(result.ok,false);assert.equal(result.cancelled,true);assert.deepEqual(game.snapshot(),before);
  assert.equal(game.history.length,0);assert.equal(opponent.certificates.length,0);
});

test("starting a position load cancels the response before it can mutate the still-visible old game",async()=>{
  const game=blackGame(),scope=ui(game),before=game.snapshot(),entered=deferred(),release=deferred();
  const opponent={async play(active,proposal,options){entered.resolve();await release.promise;return active.move([0,0],[0,1],options);}};
  const pending=scope.playStrategyResponse(game,opponent,{});await entered.promise;
  scope.positionLoading=true;scope.lineRequest++;scope.lineUiBusy=false;
  release.resolve();const result=await pending;
  assert.equal(result.ok,false);assert.equal(result.cancelled,true);assert.deepEqual(game.snapshot(),before);
  assert.equal(game.history.length,0);
});

test("an obsolete response cannot release the busy state belonging to a new position",async()=>{
  const game=blackGame(),scope=ui(game),entered=deferred(),release=deferred();
  const pending=scope.playStrategyResponse(game,{async play(){entered.resolve();await release.promise;return {ok:false,cancelled:true};}},{});
  await entered.promise;scope.game=blackGame();scope.lineRequest++;scope.lineUiBusy=true;
  release.resolve();assert.equal((await pending).cancelled,true);assert.equal(scope.lineUiBusy,true);
});

test("a manual Black move cancels an older automatic proposal even when delayed manual validation rejects the move",async()=>{
  const game=blackGame(),scope=ui(game),proposalEntered=deferred(),proposalRelease=deferred(),manualEntered=deferred(),manualRelease=deferred();
  game.history.push({piece:"queensW"});const before=game.snapshot(),elements=new Map();
  const element=id=>{
    if(!elements.has(id))elements.set(id,{checked:false,hidden:true,textContent:"",open:false,
      classList:{toggle(){}},getContext:()=>({}),addEventListener(){},close(){this.open=false;}});
    return elements.get(id);
  };
  game.store.firstOccupiedOnSegment=async(from,to)=>{
    if(to[1]===3){manualEntered.resolve();await manualRelease.promise;return {x:0,y:2,piece:"pawnsW"};}
    return null;
  };
  Object.assign(scope,{document:{getElementById:element},setTimeout,clearTimeout,queueMicrotask,
    fetch:async()=>({ok:true,text:async()=>"{}"}),MachineStrategy:class{constructor(store){this.store=store;}},
    ReviewedBlackOpponent:class extends ReviewedBlackOpponent {
      async propose(){proposalEntered.resolve();await proposalRelease.promise;
        return {ok:true,version:game.positionVersion,from:[0,0],to:[0,1],reason:"Older automatic proposal"};}
    },store:game.store,camera:{scale:20},PIECE_RENDER_SCALE:9,selected:[0,0],selectedPiece:"queensB",selectedAnalysis:false,
    deselectPiece(){scope.selected=null;},colorOf:piece=>piece.at(-1),whiteStrategyUi:{cancel(){},afterBlackMove:async()=>{}}});
  vm.runInContext(blackUi,scope);
  scope.strategyUi=scope.setupMachineStrategyUI({getGame:()=>scope.game,getPlayback:()=>null,
    isBusy:()=>scope.positionLoading || scope.lineUiBusy || scope.renderHold,isPlaying:()=>false,
    render(){},pause(){},pieceImages:()=>new Map(),playResponse:scope.playStrategyResponse});
  const handlerStart=app.indexOf("async function handleSquare(");
  vm.runInContext(app.slice(handlerStart,app.indexOf("\n}",handlerStart)+2),scope);
  element("strategy-opponent").checked=true;
  const automatic=scope.strategyUi.afterWhiteMove();await proposalEntered.promise;
  const manual=scope.handleSquare(0,3,null);await manualEntered.promise;
  manualRelease.resolve();await manual;assert.equal(scope.renderHold,false);
  proposalRelease.resolve();await automatic;
  assert.deepEqual(game.snapshot(),before);assert.equal(game.history.length,1);
  assert.equal(element("strategy-alert").hidden,true);
});
