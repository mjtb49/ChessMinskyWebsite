import test from "node:test";
import assert from "node:assert/strict";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {readFile} from "node:fs/promises";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {ProgrammedPlay} from "../../../src/playback/programmed-play.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {marchExchangeState} from "../../../src/march/victory-march.js";
import {firstMarchLockCapture,lockFlankProgress} from "../../../src/march/routes/victory-march-destination.js";
import {continueOutside,opensTransitionRoof} from "../../../src/march/routes/victory-march-exterior.js";
import {findEscortedMove} from "../../../src/march/victory-march-escort.js";

function fixture() {
  const templates=[{source:"test/wall",width:10,height:10,pieces:[[1,1,"queensW"],[2,1,"queensW"],[1,2,"queensW"],[2,5,"rooksB"]]}];
  const manifest={bounds:{minX:0,maxX:25,minY:0,maxY:9},chunkSize:64,maxComponentWidth:10,maxComponentHeight:10,
    chunks:{"0,0":{}},lines:[],registerRays:{},markers:{whiteQueenStart:[1,1]}};
  return new SparseGame(new PositionStore(manifest,templates,"",{"0,0":[[0,0,0,0],[1,0,12,0]]}));
}

test("an unaligned exterior escort can rendezvous beside a hole billions of files from the preferred roof pawn",async()=>{
  for(const x of [10003,1000000003,-1000000003]){
    const side=Math.sign(x),hole=[x,-100],travellers=[hole,[-13*side,-102]];
    const left=side>0?-10:x*4,right=side>0?x*4:10,halt=side>0?0:-6;
    const template={source:"walls/top",width:2,height:2,pieces:[[1,1,"pawnsB"]],pieceMap:new Map([["1,1","pawnsB"]])};
    const wallPiece=(file,rank)=>{
      if(file<left||file>=right)return null;
      if(rank===11&&file%2!==0)return "pawnsB";
      if(rank===-100&&file!==x)return "pawnsW";
      return null;
    };
    let queries=0;
    const store={templates:[template,{source:"state_caps/halt_state_top.txt",pieces:[[0,0,"kingsB"]]}],
      manifest:{overview:{walls:[["h",0,10,left,right]],components:[[1,halt,0]]},markers:{registerQueens:[[0,-500]]}},
      componentsFor:async({minX:file})=>{
        assert.ok(++queries<20,"Roof searches must skip impossible files");
        return [[0,0,2*Math.floor(file/2),10]];
      },
      firstOccupiedOnSegment:async(a,b)=>{
        for(const rank of [-100,11]){
          if(a[1]===rank&&b[1]===rank){
            const start=Math.max(left,Math.min(a[0],b[0])+1),end=Math.min(right,Math.max(a[0],b[0]));
            for(let f=start;f<Math.min(end,start+2);f++)if(wallPiece(f,rank))return [f,rank];
          }else if(rank>Math.min(a[1],b[1])&&rank<Math.max(a[1],b[1])){
            const file=a[0]+(rank-a[1])*(b[0]-a[0])/(b[1]-a[1]);
            if(wallPiece(file,rank))return [file,rank];
          }
        }
        return null;
      }};
    const game={store,history:[],removed:new Set(),dynamic:new Map(),pieceAt:async(file,rank)=>
      travellers.some(([a,b])=>a===file&&b===rank)?"queensW":wallPiece(file,rank)};
    const result=await continueOutside(game,{}, {hole,travellers,accept:async()=>true,isCurrent:()=>true});
    assert.ok(result.ok,result.reason);
    assert.deepEqual(result.move,{from:hole,to:[x-2*side,-102],piece:"queensW",captured:null});
  }
});

test("correcting an earlier move changes march activation even with the same final move",async()=>{
  const game=fixture();
  assert.ok((await game.move([1,1],[0,0])).ok);
  assert.ok((await game.move([2,5],[3,5])).ok);
  assert.equal(await victoryMarchState(game),null);
  const move=game.history[0];
  move.from=[2,1];move.to=[2,0];
  assert.equal((await victoryMarchState(game))?.part?.[0],0);
  move.from=[13,1];move.to=[13,0];
  assert.equal((await victoryMarchState(game))?.part?.[0],1);
  game.history[0]={...move,from:[1,1],to:[0,0]};
  assert.equal(await victoryMarchState(game),null);
});

test("editing a middle ply invalidates the register and lock history even if both endpoints survive",async()=>{
  const game=fixture(),lock=[-1,-1];
  game.store.manifest.markers.registerQueens=[[10,5]];
  game.store.templates.push({source:"transitions/bishop_lock.txt",pieces:[[3,4,"pawnsB"]]});
  game.store.manifest.overview={components:[[1,...lock]]};
  game.history=[
    {piece:"queensW",from:[2,1],to:[2,0]},
    {piece:"queensB",from:[10,5],to:[10,6]},
    {piece:"queensW",from:[2,0],to:[2,3],captured:"pawnsB"},
    {piece:"rooksB",from:[2,5],to:[3,5]},
  ];
  async function check(register,contact){
    const march=await victoryMarchState(game);
    assert.deepEqual([...(await marchExchangeState(game,march)).registers],[register]);
    assert.equal(lockFlankProgress(game,lock,march.ply).contact,contact);
    assert.equal(firstMarchLockCapture(game,march)?.ply,contact<0?undefined:contact+1);
  }
  await check("10,6",2);
  game.history[1].to[1]=7;
  game.history[2]={piece:"queensW",from:[2,0],to:[3,0]};
  await check("10,7",-1);
});

test("moving into, leaving and being captured in another wall preserve original activation and Undo",async()=>{
  const game=fixture();
  async function play(from,to) {const r=await game.move(from,to);assert.ok(r.ok,r.message);}
  await play([1,1],[0,0]);
  assert.equal(await victoryMarchState(game),null);
  await play([2,5],[3,5]);
  await play([2,1],[12,1]); // visitor in the second placement
  await play([3,5],[3,1]);
  await play([12,1],[6,1]);
  await play([3,1],[6,1]); // take the first traveller
  let state=await victoryMarchState(game);
  assert.equal(state.ply,2);assert.equal(state.activations.length,1);assert.equal(state.part[0],0);
  await play([13,1],[12,0]); // first native queen of the second wall
  state=await victoryMarchState(game);
  assert.equal(state.ply,6);assert.equal(state.part[0],1);assert.equal(state.activations.length,2);
  game.undo();
  assert.equal((await victoryMarchState(game)).part[0],0);
});

for (const side of [false, true]) {
  test(`a remote activation can interrupt a ${side ? "side pawn column" : "roof and rook"} handoff`, async () => {
    const pieces = [[1,9,"queensW"], [3,6,"pawnsB"], [3,5,"pawnsW"], [4,3,"queensW"], [8,0,"rooksB"],
      side ? [5,2,"queensW"] : [2,3,"queensW"],
      [3,4,side ? "pawnsW" : "rooksW"], side ? [4,4,"queensW"] : [3,3,"queensW"]];
    const template = {source:"state_caps/test_state_bottom.txt",width:10,height:10,pieces};
    const manifest = {bounds:{minX:0,maxX:21,minY:0,maxY:9},chunkSize:64,maxComponentWidth:10,maxComponentHeight:10,
      chunks:{"0,0":{}},lines:[],registerRays:{},markers:{whiteQueenStart:[1,9]}};
    const game = new SparseGame(new PositionStore(manifest, [template], "", {"0,0":[[0,0,0,0],[1,0,12,0]]}));
    async function white(from,to) {
      if(game.turn === "B") {
        const y = await game.pieceAt(8,0) ? 0 : 1;
        assert.ok((await game.move([8,y],[8,1-y])).ok);
      }
      const moved = await game.move(from,to);
      assert.ok(moved.ok,moved.message);
      return victoryMarchState(game);
    }
    await white([4,3],[5,4]); // first activation of this band
    await white([5,4],[3,6]); // take its roof pawn
    await white([3,6],[3,7]);
    const remote = await white([16,3],[17,4]);
    assert.equal(remote.part[0],1);
    await white([3,5],[3,6]);
    const ready = await white([3,4],[3,5]);
    assert.equal(ready.ply, remote.ply);
    const from = side ? [4,4] : [3,3], to = side ? [2,4] : [3,4];
    const returned = await white(from,to);
    assert.equal(returned.part[0],0);
    assert.equal(returned.activations.length,3);
    assert.deepEqual(returned.origin,from);
    game.undo();
    assert.equal((await victoryMarchState(game)).ply,remote.ply);
    assert.equal((await white(from,to)).ply,returned.ply);
    // A second native queen through the same opening is an escort.
    // The first passage has already consumed this handoff.
    await white(to,side ? [1,4] : [4,5]);
    const escort = await white(side ? [5,2] : [2,3], side ? [2,5] : [3,4]);
    assert.equal(escort.ply,returned.ply);
  });
}

test("outside the initial drawing, ray limits see both the escort and an intervening piece",async()=>{
  const game=fixture();
  game.dynamic.set("50,50","queensW");game.dynamic.set("80,50","queensW");game.dynamic.set("50,65","queensB");
  const rays=await game.slidingRayLimits([50,50],"queensB");
  const east=rays.find(ray=>ray.dx===1 && ray.dy===0);
  assert.equal(east.capture,true);assert.equal(east.distance,30);
  assert.equal(await game.validatePattern("queensW",[50,50],[100,50],null),false);
  assert.equal(await game.validatePattern("queensW",[50,50],[50,70],null),false);
});

test("a checked exterior waypoint search keeps the stationary queen on the actual board",async()=>{
  const game=fixture(), a=[20,20], b=[21,20], target=[24,20];
  game.dynamic.set(a.join(),"queensW");game.dynamic.set(b.join(),"queensW");
  const options={accept:async()=>true,isCurrent:()=>true};
  const move=await findEscortedMove(game,[a,b],[],target,options);
  assert.deepEqual(move.from,b);
  const alternatives=await findEscortedMove(game,[a,b],[],target,{...options,accept:m=>m.from.join()!==b.join()});
  assert.equal(alternatives,null);
});

test("the escort searches the same ordered detours after a rejected landing or a blocked movement ray",async()=>{
  const a=[100,100],b=[102,100],near=[102,102],far=[104,100],target=[104,104];
  // These sites align with the second queen only. They must not move her
  // preferred common landing behind the more distant alternative.
  const sites=[far,near,...Array.from({length:8},(_,i)=>[102,120+i])];
  for(const reason of ["open","rejected","blocked"]){
    const game=fixture();
    game.dynamic.set(a.join(),"queensW");game.dynamic.set(b.join(),"queensW");
    if(reason==="blocked")game.dynamic.set("102,101","pawnsB");
    const move=await findEscortedMove(game,[a,b],sites,target,{
      accept:m=>reason!=="rejected"||m.to.join()!==near.join(),isCurrent:()=>true,
    });
    assert.deepEqual(move?.from,b);
    assert.deepEqual(move.to,reason==="open"?near:far);
  }
});

test("vacating the last blocker across a diagonal seam would open the transition roof",async()=>{
  const game=fixture();
  game.store.manifest.overview={components:[],walls:[["h",0,0,0,25]]};
  game.dynamic.set("8,4","queensW");
  const move={from:[8,4],to:[9,4]};
  assert.equal(await opensTransitionRoof(game,move),true);
  // Keep a different physical blocker on each of the three downward rays.
  for(const x of [7,8,9])game.dynamic.set([x,3].join(),"pawnsW");
  assert.equal(await opensTransitionRoof(game,move),false);
});

test("the viewer's shared White proposal follows a physical deviation through activation, Undo and king capture",async()=>{
  const load=async name=>JSON.parse(await readFile(new URL(`../../../src/data/${name}.json`,import.meta.url)));
  const [data,pieces]=await Promise.all([load("victory-march-games").then(expandMarchGames),load("builder-pieces")]);
  const sample=data.games.find(g=>g.id==="unclocked-exit");
  const {manifest,templates,chunks}=await createCustomPosition(data.positions[sample.position].definition,"viewer-march",pieces);
  const store=new PositionStore(manifest,templates,"",chunks),game=new SparseGame(store);
  const playback=await MachinePlayback.attach(game),strategy=new WhiteStrategy(store);
  for(let i=0;i<sample.prefix;i++)assert.ok((await playback.next()).ok);
  const viewer=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,whiteFor:()=>strategy});
  let checkedUndo=false;
  for(const expected of sample.moves) {
    if(game.turn==="W") {
      const preview=await viewer.refresh();
      assert.ok(preview.ok,preview.reason);
      assert.deepEqual([preview.from,preview.to],[expected.from,expected.to]);
      assert.equal(await viewer.refresh(),preview);
      if(!checkedUndo && preview.role==="victory-march") {
        assert.ok((await viewer.move()).ok);
        game.undo();viewer.invalidate();
        assert.equal(viewer.current(preview),false);
        const restored=await viewer.refresh();
        assert.deepEqual([restored.from,restored.to],[expected.from,expected.to]);
        checkedUndo=true;
      }
    }
    assert.ok((await viewer.move(expected.from,expected.to)).ok);
    assert.notEqual(viewer.evaluate().kind,"unknown");
  }
  assert.equal(checkedUndo,true);
  assert.equal(game.outcome?.winner,"W");
  assert.equal(game.outcome?.reason,"king-capture");
  strategy.dispose();
});

test("the machine viewer ends a kingless march on its physical lock capture and Undo restores the proposed move",async()=>{
  const load=async name=>JSON.parse(await readFile(new URL(`../../../src/data/${name}.json`,import.meta.url)));
  const [data,pieces]=await Promise.all([load("victory-march-games").then(expandMarchGames),load("builder-pieces")]);
  const sample=data.games.find(g=>g.id==="kingless-entrance");
  const {manifest,templates,chunks}=await createCustomPosition(data.positions[sample.position].definition,"lock-milestone",pieces);
  const store=new PositionStore(manifest,templates,"",chunks),game=new SparseGame(store);
  const playback=await MachinePlayback.attach(game),strategy=new WhiteStrategy(store);
  try {
    for(let i=0;i<sample.prefix;i++)assert.ok((await playback.next()).ok);
    const viewer=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,whiteFor:()=>strategy});
    for(const move of sample.moves) {
      await viewer.refresh();
      assert.ok((await viewer.move(move.from,move.to)).ok);
    }
    assert.equal(game.outcome,null);
    assert.deepEqual((await viewer.refresh()).marchMilestone,sample.milestone);
    assert.equal(viewer.evaluate().kind,"march-complete");
    assert.equal((await viewer.move()).ok,false);
    game.undo();viewer.invalidate();
    const before=await viewer.refresh();
    assert.equal(viewer.evaluate().kind,"strategy");
    assert.equal(before.ok,true);
    assert.deepEqual(before.marchMilestone.square,before.to);
    assert.deepEqual((await viewer.move()).marchMilestone,sample.milestone);
  } finally {strategy.dispose();}
});
