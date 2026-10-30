import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PositionStore} from "../dist/position-store.js";
import {SparseGame} from "../dist/game.js";
import {MachinePlayback} from "../dist/machine-line.js";
import {MachineStrategy,ReviewedBlackOpponent} from "../dist/machine-strategy.js";
import {registerThreatRules,trackedActor} from "../dist/main-line-defense.js";

test("unaligned register cues do not load distant board squares",async()=>{
  const manifest={markers:{whiteQueenStart:[0,0],registerQueens:[[100,100]],registerSquaresByRegister:[]},registerRays:{R:[]},states:[]};
  const game=new SparseGame({manifest});
  game.pieceAt=async()=>{throw new Error("An unaligned trigger must not load its component");};
  const rules=Array.from({length:1000},(_,i)=>({
    actor:{piece:"queensB"},cue:[20+i,5000],edge:{to:{ray:"JA"}},
    instance:{manifest,state:[i],line:{registerIndex:0},defenseTargets:{registerPawn:[20+i,5001]},square:()=>[20+i,5002]},
  }));
  assert.deepEqual(await registerThreatRules(game,rules,[0,0],[]),[]);
  // Bishop identity tracing must not construct a register/state snapshot.
  const bishopGame={history:[{from:[1,1],to:[2,2],piece:"bishopsB"}],store:{get manifest(){throw new Error("Unneeded snapshot");}}};
  assert.deepEqual(trackedActor({start:[1,1],actor:{piece:"bishopsB"}},bishopGame),[2,2]);
});

test("defense probes reuse unchanged rays and invalidate only rays affected by the tested move",async()=>{
  const pieces=new Map([["0,0","queensW"],["2,0","bishopsB"],["10,0","pawnsB"],["0,10","pawnsB"]]);
  const store={manifest:{bounds:{minX:-20,maxX:20,minY:-20,maxY:20},kings:{white:[],black:[]},fiftyMoveRule:false},
    staticPieceAt:async(x,y)=>pieces.get(`${x},${y}`)??null};
  let queries=0;
  store.firstOccupiedOnRay=store.firstOccupiedOnSegment=async(from,to,removed=new Set(),dynamic=new Map())=>{
    queries++;const distance=Math.max(...to.map((v,i)=>Math.abs(v-from[i]))),direction=to.map((v,i)=>Math.sign(v-from[i]));
    for(let n=1;n<distance;n++){
      const [x,y]=from.map((v,i)=>v+n*direction[i]),k=`${x},${y}`;
      const piece=dynamic.get(k)??(removed.has(k)?null:pieces.get(k));if(piece)return{x,y,piece,distance:n};
    }return null;
  };
  const game=new SparseGame(store);game.turn="B";
  const before=await game.slidingRayLimits([0,0],"queensW");assert.equal(queries,8);
  const opponent=new ReviewedBlackOpponent({});opponent.wait=async()=>({ok:true,from:[2,0],to:[3,1]});
  opponent.guarded=async probe=>{
    const rays=await probe.slidingRayLimits([0,0],"queensW");
    assert.equal(rays.find(r=>r.dx===1&&r.dy===0).distance,10,"The moved bishop no longer blocks the pawn");
    assert.equal(rays.find(r=>r.dx===0&&r.dy===1).distance,10);
    assert.notEqual(probe.rayCache,game.rayCache);return true;
  };
  assert.equal((await opponent.safeWait(game,null)).ok,true);
  assert.equal(queries,10,"One move-path check and only one invalidated queen ray");
  assert.deepEqual(await game.slidingRayLimits([0,0],"queensW"),before,"The real position's cached rays are unchanged");
});

test("game simulator replies stay local and choose the same approved gate defense",async t=>{
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  const root=new URL("../dist/data/positions/game-simulator/",import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",root)));
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
  const raw=await readFile(new URL("../dist/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
  const game=new SparseGame(new PositionStore(manifest,templates,root.href.replace(/\/$/,"")));
  const playback=await MachinePlayback.attach(game,{validateMoves:false});
  for(let i=0;i<20;i++)assert.equal((await playback.next()).ok,true);
  const instance=playback.active.instance,queen=instance.square("down-right-1");
  assert.equal(playback.choices[0].edge.to,"down-right-2");
  const deviation=await game.move(queen,[queen[0],queen[1]+1]);
  assert.equal(deviation.ok,true,deviation.message);
  let pieceQueries=0,rayQueries=0;
  const pieceAt=game.store.staticPieceAt.bind(game.store),ray=game.store.firstOccupiedOnRay.bind(game.store);
  game.store.staticPieceAt=(...args)=>{pieceQueries++;return pieceAt(...args);};
  game.store.firstOccupiedOnRay=(...args)=>{rayQueries++;return ray(...args);};
  const opponent=new ReviewedBlackOpponent(new MachineStrategy(game.store,raw)),start=performance.now();
  const reply=await opponent.propose(game,playback);
  assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,instance.square("down-right-alpha"));
  assert.deepEqual(reply.to,instance.square("down-right-beta"));
  assert.ok(pieceQueries<300,`${pieceQueries} point queries must not grow with irrelevant state defenses`);
  assert.equal(rayQueries,16,"Eight king-threat rays and eight queen rays; the bishop probe reuses unchanged answers");
  assert.equal(game.store.generatedPieceLoci.length,14752,"Pipes remain algebraic, never expanded to all pieces");
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal((await opponent.play(game,reply)).ok,false,"A fast response still rejects stale proposals");
  t.diagnostic(`521-state reply ${(performance.now()-start).toFixed(0)} ms, ${pieceQueries} point queries`);
});
