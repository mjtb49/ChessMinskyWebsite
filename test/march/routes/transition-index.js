import test from "node:test";
import assert from "node:assert/strict";
import {locksByDistance,locksInRange,locksNear} from "../../../src/march/routes/victory-march-destination.js";
import {reachableTransitionGoals} from "../../../src/march/routes/transition-goals.js";
import {queenAligned} from "../../../src/chess/board-geometry.js";
import {checkedTransitionPath} from "../../../src/march/routes/victory-march-transition-path.js";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";

test("the lock indexes preserve order, repeated files, distance ties and both directions",()=>{
  const locks=Array.from({length:257},(_,i)=>[(i*53)%83-48,2*i]);
  for(let file=-60;file<=60;file++){
    for(const [low,high] of [[-Infinity,Infinity],[file-4,Infinity],[-Infinity,file+4],[file,60],[-60,file],
      [file,file],[file+5,file+7],[file-8,file-1],[file+1,file-1]]){
      const expected=locks.filter(([x])=>x+4>=low && x+4<=high)
        .sort((a,b)=>Math.abs(a[0]+4-file)-Math.abs(b[0]+4-file));
      assert.deepEqual([...locksByDistance(locks,file,low,high)],expected);
      assert.deepEqual(locksInRange(locks,low,high),expected.sort((a,b)=>a[0]-b[0]));
    }
    const actors=[[file,8],[file+2,18],[-file,7]];
    for(const n of [0,2,4,400])assert.deepEqual(locksNear(locks,actors,n),
      locks.filter(([x])=>actors.some(([a])=>Math.abs(x+4-a)<=n)));
  }
});

const dirs=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
const goals=[-9,0,6,13].flatMap(y=>Array.from({length:31},(_,i)=>({to:[i*2-30,y]})));
goals.push({to:[0,0]});
test("no physically reachable direct or two-leg lock is lost when the board changes",async()=>{
  // The oracle expands each first ray square by square and tests the
  // second leg independently. The index must be a stable superset.
  for(let sample=0;sample<32;sample++){
    const from=[sample%9-5,sample%7-3];
    const occupied=new Set(goals.filter((g,i)=>(i+sample)%3).map(g=>g.to.join()));
    occupied.delete(from.join());
    const game={pieceAt:(x,y)=>occupied.has([x,y].join())?"pawnsB":null};
    const rays=[],pivots=[from];
    for(const [dx,dy] of dirs){
      let distance=0;
      for(let i=1;i<=1+sample%12;i++){
        const at=[from[0]+i*dx,from[1]+i*dy];
        distance=i;
        if(occupied.has(at.join()))break;
        pivots.push(at);
      }
      rays.push({dx,dy,distance});
    }
    const result=await reachableTransitionGoals(game,goals,new Map([[from,rays]]));
    const selected=new Set(result);
    assert.deepEqual(result,goals.filter(g=>selected.has(g)));
    for(const goal of goals){
      const [x,y]=goal.to;
      if(goal.to.join()===from.join())continue;
      for(const [a,b] of pivots){
        if(!queenAligned([a,b],goal.to))continue;
        const dx=Math.sign(x-a),dy=Math.sign(y-b),len=Math.max(Math.abs(x-a),Math.abs(y-b));
        if([a,b].join()===from.join()&&!rays.some(r=>r.dx===dx&&r.dy===dy&&len<=r.distance))continue;
        let clear=true;
        for(let i=1;i<len;i++)if(occupied.has([a+dx*i,b+dy*i].join())){clear=false;break;}
        if(clear)assert.ok(selected.has(goal),from+" via "+[a,b]+" to "+goal.to);
      }
    }
  }
});

test("distant sealed lock rows need only nearby goals when a wall blocks all first rays",async()=>{
  const row=Array.from({length:12000},(_,i)=>({to:[i*25,48]}));
  const game={pieceAt:()=>{throw Error("no first leg reaches the pawn rank");}};
  const rays=dirs.map(([dx,dy])=>({dx,dy,distance:3}));
  const from=[200000,98];
  const result=await reachableTransitionGoals(game,row,new Map([[from,rays]]));
  assert.deepEqual(result.map(g=>g.to[0]),[199950,200000,200050]);
  rays[1].distance=Infinity;
  assert.equal(await reachableTransitionGoals(game,row,new Map([[from,rays]])),row);
});

test("the verified approach bounds follow removed blockers on both diagonals and files, including after Undo",async()=>{
  const row=Array.from({length:6000},(_,i)=>({to:[i,0]}));
  const limits=new Map(row.map(goal=>[goal.to.join(),3]));
  const game=new SparseGame({staticPieceAt:(x,y)=>Math.abs(y)===3?"pawnsB":null});
  const snapshot=game.snapshot();
  for(const sign of [-1,1]){
    const legs=new Map([[[0,100*sign],[{dx:1,dy:-sign,distance:70}]]]);
    // The projected first diagonal spans the target files but misses all
    // three final ranks. Ordinary unindexed boards keep the longer search.
    const candidates=()=>reachableTransitionGoals(game,row,legs,limits);
    assert.ok((await reachableTransitionGoals(game,row,legs)).includes(row[50]));
    assert.deepEqual(await candidates(),[]);
    game.removed.add([50,3*sign].join());
    assert.deepEqual(await candidates(),[row[47],row[50],row[53]]);
    game.restore(snapshot);
    assert.deepEqual(await candidates(),[]);
    game.dynamic.set([50,3*sign].join(),null);
    assert.deepEqual(await candidates(),[row[47],row[50],row[53]]);
    game.restore(snapshot);
  }
});

test("a bounded last leg retains direct moves, bends near either end and a horizontal finish",async()=>{
  const row=Array.from({length:181},(_,i)=>({to:[i-90,0]}));
  const limits=new Map(row.map(goal=>[goal.to.join(),3]));
  const game=new SparseGame({staticPieceAt:()=>null});
  for(const [x,y,dx,dy,length] of [[0,12,1,-1,10],[0,-40,-1,1,39],[50,3,-1,0,50],
    [0,20,0,-1,21],[70,0,-1,0,49],[0,2,1,-1,10]]){
    const legs=new Map([[[x,y],[{dx,dy,distance:length}]]]);
    const selected=new Set(await reachableTransitionGoals(game,row,legs,limits));
    for(let i=1;i<=length;i++) {
      const a=x+i*dx,b=y+i*dy;
      if(Math.abs(b)>3)continue;
      if(!dy&&!b){ // Continuing along the same ray is a direct move, not a bend.
        assert.ok(selected.has(row[a+90]));
        continue;
      }
      for(const goal of row)if(!b || queenAligned([a,b],goal.to))
        assert.ok(selected.has(goal),[x,y]+" via "+[a,b]+" to "+goal.to);
    }
  }
});

test("shared passage check allows straight travel across pawn attacks to an occupied flank",async()=>{
  const start=[0,0],to=[70,0],pieces=[[...start,"queensW"],[...to,"pawnsB"],[36,1,"pawnsB"]];
  for(let y=-9;y<=9;y++)if(y)pieces.push([35,y,"pawnsW"]);
  const board=new Map(pieces.map(([x,y,p])=>[[x,y].join(),p]));
  let reads=0;
  const store={manifest:{},templates:[{width:7,height:7,source:"walls/test"}],
    staticPieceAt:(x,y)=>board.get([x,y].join())??null,
    visiblePieces:async (b,removed,dynamic)=>{
      reads++;
      const current=pieces.filter(([x,y])=>!removed.has(x+","+y)&&!dynamic.has(x+","+y));
      for(const [key,piece] of dynamic)current.push([...key.split(",").map(Number),piece]);
      return {pieces:current.filter(([x,y])=>x>=b.minX&&x<=b.maxX&&y>=b.minY&&y<=b.maxY),truncated:false};
    }};
  const game=new SparseGame(store);
  const goals=Array.from({length:10},(_,i)=>({stage:"bishop-lock",to:[70+i,0]}));
  const active={actors:[start],owns:at=>at.join()===start.join()};
  const search=()=>checkedTransitionPath(game,{part:[null,0,0,0]},active,goals,
    (from,goal,via)=>({move:{from,to:via??goal.to,piece:"queensW",captured:"pawnsB"}}),
    ()=>true,()=>true,{staticCaptureRestriction:()=>false},null,()=>true);
  assert.deepEqual((await search()).move.to,to);
  assert.equal(reads,1);
  const open=game.snapshot();
  game.dynamic.set("35,0","pawnsB");
  reads=0;
  assert.equal(await search(),null);
  assert.equal(reads,1,"a sealed barrier rules out the whole target row in one scan");
  game.restore(open);
  assert.deepEqual((await search()).move.to,to);
});

test("a defender just outside the cropped route can forbid its only turn",async()=>{
  const bounds={minX:-9,minY:-9,maxX:82,maxY:12};
  const template={width:7,height:7,pieces:[],source:"walls/test"};
  const store=new PositionStore({bounds,chunkSize:128,chunks:{},lines:[],maxComponentWidth:7,maxComponentHeight:7},[template],"",{});
  const game=new SparseGame(store),start=[0,0],target=[64,0];
  // Two diagonals joined by a horizontal passage at the very top of
  // the search rectangle. Its first bend (9,9) has no alternative.
  for(let x=-9;x<=82;x++)for(let y=-9;y<=9;y++){
    if(x>=0&&x<=64&&y===Math.min(x,9,64-x))continue;
    game.dynamic.set([x,y].join(),"pawnsW");
  }
  game.dynamic.set(start.join(),"queensW");game.dynamic.set(target.join(),"pawnsB");
  const open=game.snapshot(),active={actors:[start],owns:at=>at.join()===start.join()};
  const goals=Array.from({length:9},(_,i)=>({stage:"bishop-lock",to:[64+i,0]}));
  let probes=0;
  const search=()=>checkedTransitionPath(game,{part:[null,0,0,0]},active,goals,
    (from,goal,via)=>({move:{from,to:via??goal.to,piece:"queensW"}}),
    ()=>true,()=>true,{staticCaptureRestriction:()=>{probes++;return false;}},null,()=>true);
  assert.deepEqual((await search()).move.to,[9,9]);
  for(const [at,piece] of [["10,10","pawnsB"],["10,11","knightsB"],["9,10","rooksB"],["10,10","bishopsB"]]){
    game.restore(open);
    game.dynamic.set(at,piece);probes=0;
    assert.equal(await search(),null,piece);
    assert.equal(probes,0,"no per-goal search behind a sealed passage");
  }
  game.restore(open);
  assert.deepEqual((await search()).move.to,[9,9]);
});
