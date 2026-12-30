import assert from "node:assert/strict";
import test from "node:test";

import { PositionStore, piecesInBounds } from "../../src/chess/position-store.js";
import { SparseGame } from "../../src/chess/game.js";
import {alignedLeakSquares,leakSquares} from "../../src/chess/overview-placements.js";
import {queenAligned} from "../../src/chess/board-geometry.js";

test("aligned leak lookups preserve placement order, ownership, and exact diagonal keys",()=>{
  const hi=Number.MAX_SAFE_INTEGER;
  const points=[[12,3],[2,1],[9,9],[5,3],[2,3],[-1,0],[6,-1],[2,1],[0,3],
    [hi-200,hi-110],[hi-200,hi-109],[hi-150,100-hi],[hi-150,101-hi]];
  const components=points.map(([x,y],i)=>[i%2,x-(i%2?19:11),y-21,["S"+i]]);
  components.splice(4,0,[2,0,0]);
  const store={manifest:{overview:{components}},templates:["pipe_l_leak","pipe_r_leak","pipe_l"].map(name=>({source:"misc/"+name+".txt"}))};
  const all=leakSquares(store);
  assert.deepEqual(all.map(leak=>leak.point),points);
  for(const at of [[2,3],[2,1],[hi-210,hi-100],[hi-160,90-hi],[3,3]])for(const fileOnly of [true,false]){
    const expected=all.filter(({point})=>at.join()!==point.join()&&(fileOnly?at[0]===point[0]:queenAligned(at,point)));
    assert.deepEqual(alignedLeakSquares(store,at,{fileOnly}),expected);
  }
});

test("a dense leak line stops at the actual blockers and retains ties in placement order",()=>{
  const points=[];
  for(let n=41;n>=-41;n--)points.push([n,n],[n,-n],[0,n],[n,0]);
  points.splice(3,0,[4,-4],[-7,-7]);
  const components=points.map(([x,y],i)=>[0,x-11,y-21,["S"+i]]);
  const store={manifest:{overview:{components}},templates:[{source:"misc/pipe_l_leak.txt"}]};
  const all=leakSquares(store),at=[0,0];
  for(const [left,right] of [[7,4],[12,3],[2,14]]){
    const rays=[[-left,0],[right,0],[0,-left],[0,right],[-left,-left],[right,right],[-left,left],[right,-right]]
      .map((blockerSquare,i)=>({blockerSquare,capture:i%2===0}));
    for(const fileOnly of [true,false]){
      const expected=all.filter(({point:[x,y]})=>(!fileOnly||x===0)&&(x||y)!==0&&(x||y)>=-left&&(x||y)<=right);
      assert.deepEqual(alignedLeakSquares(store,at,{fileOnly,rays}),expected);
    }
  }
  assert.deepEqual(alignedLeakSquares(store,at),all.filter(({point:[x,y]})=>x||y));
});

function storeWith({ components = [], lines = [] } = {}) {
  const templates = [{ width: 1, height: 1, pieces: [[0, 0, "pawnsB"]] }];
  const manifest = {
    bounds: { minX: -100, maxX: 100, minY: -100, maxY: 100 },
    chunkSize: 16,
    maxComponentWidth: 1,
    maxComponentHeight: 1,
    chunks: components.length ? { "0,0": { file: "unused.json" } } : {},
    lines,
  };
  const store = new PositionStore(manifest, templates, ".");
  if (components.length) store.chunkCache.set("0,0", { components, used: 0 });
  return store;
}

test("sparse segment queries find fixed component blockers", async () => {
  const store = storeWith({ components: [[0, 0, 5, 0]] });
  assert.deepEqual(await store.firstOccupiedOnSegment([0, 0], [10, 0]),
    { x: 5, y: 0, piece: "pawnsB", distance: 5 });
});

test("an obsolete ray stops before requesting distant placement chunks", async () => {
  const store=storeWith({components:[[0,0,12,0]]});
  const controller=new AbortController();
  let requests=0;
  store.staticPieceAt=async x=>{
    if(x===8)controller.abort();
    return null;
  };
  store.loadChunk=async()=>{requests++;return [];};
  await assert.rejects(store.firstOccupiedOnSegment([0,0],[100,0],new Set(),new Map(),{
    checkpoint:()=>controller.signal.throwIfAborted(),
  }),{name:"AbortError"});
  assert.equal(requests,0);
});

test("short rays ignore remote edits and recheck blockers on the ray, including restored positions", async () => {
  const store = storeWith({components:[[0,0,12,0]]});
  const removed = new Set(), dynamic = new Map();
  for (let i=0;i<5000;i++) dynamic.set(i+",3000","queensW");
  const decode=store.coordinatesOf.bind(store);
  store.coordinatesOf = key => {
    assert.ok(!key.endsWith(",3000"),"a remote sparse edit was decoded");
    return decode(key);
  };
  for (const distance of [38,63,64,100,4096]) {
    const first = () => store.firstOccupiedOnSegment([0,0],[distance,0],removed,dynamic);
    dynamic.set(distance+",0","pawnsB"); // Endpoint is outside the open segment.
    const initial = {x:12,y:0,distance:12,piece:"pawnsB"};
    assert.deepEqual(await first(),initial);
    removed.add("12,0");
    assert.equal(await first(),null);
    dynamic.set("24,0","rooksW");
    dynamic.set("12,0","queensB");
    assert.deepEqual(await first(),{...initial,piece:"queensB"});
    dynamic.set("12,0","bishopsB");
    assert.deepEqual(await first(),{...initial,piece:"bishopsB"});
    dynamic.delete("12,0");
    assert.deepEqual(await first(),{x:24,y:0,piece:"rooksW",distance:24});
    removed.delete("12,0");
    assert.deepEqual(await first(),initial);
    dynamic.delete("24,0");
    dynamic.delete(distance+",0");
  }
});

test("diagonal sparse edit probing preserves order in both directions near the coordinate limit", async () => {
  const store=storeWith(), dynamic=new Map(), limit=Number.MAX_SAFE_INTEGER;
  for (let n=1;n<150;n++) dynamic.set((limit-n)+","+(n+1),"knightsB");
  for (const n of [76,19]) dynamic.set((limit-n)+","+n,"queensB");
  const a=[limit,0],b=[limit-100,100];
  assert.deepEqual(await store.firstOccupiedOnSegment(a,b,new Set(),dynamic),
    {x:limit-19,y:19,distance:19,piece:"queensB"});
  assert.deepEqual(await store.firstOccupiedOnSegment(b,a,new Set(),dynamic),
    {x:limit-76,y:76,distance:24,piece:"queensB"});
});

test("rays entering a join from either side see the same occupant as point lookup",async()=>{
  const chunks={"1,0":[[2,1,22,0]],"0,0":[[1,0,15,0]]};
  const store=new PositionStore({chunkSize:16,maxComponentWidth:26,maxComponentHeight:1,
    lines:[],chunks:{"1,0":{},"0,0":{}}},[
    {width:26,height:1,pieces:[[19,0,"pawnsB"]]},
    {width:16,height:1,pieces:[[12,0,"rooksW"]]},
  ],"",chunks);
  const piece=await store.staticPieceAt(34,0);
  assert.equal(piece,"pawnsB");
  for (const [from,to] of [[60,10],[10,60],[600,-600],[-600,600]]) {
    assert.deepEqual(await store.firstOccupiedOnSegment([from,0],[to,0]),
      {x:34,y:0,piece,distance:Math.abs(34-from)});
  }
});

test("a parallel pipe still blocks short moves when its far end is more than an exact displacement away",async()=>{
  const limit=Number.MAX_SAFE_INTEGER;
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
    const at=n=>[-dx*limit+dx*n,-dy*limit+dy*n];
    for(const reverse of [false,true]) {
      const start=reverse?[16*dx,16*dy]:at(16);
      const dir=reverse?-1:1;
      const lines=[[0,...start,dx*dir,dy*dir,limit,0,0]];
      const store=storeWith({lines}),expected=at(16);
      assert.equal(await store.staticPieceAt(...expected),"pawnsB");
      const hit=await store.firstOccupiedOnSegment(at(0),at(32));
      assert.deepEqual(hit,{x:expected[0],y:expected[1],distance:16,piece:"pawnsB"});
      const removed=new Set([expected.join()]);
      assert.equal((await store.firstOccupiedOnRay(at(0),at(32),removed)).distance,17);
      const side=at(0),end=at(32);
      const axis=dx?1:0,offset=side[axis]>0?-1:1;
      side[axis]+=offset;end[axis]+=offset;
      assert.equal(await store.firstOccupiedOnSegment(side,end),null);
    }
  }
});

test("sparse bounds at both integer extremes retain chunk order and handle pipe offsets",()=>{
  const limit=Number.MAX_SAFE_INTEGER,templates=[{width:3,height:1,pieces:[[0,0,"pawnsW"]]}];
  const chunks={[limit+",0"]: {}, ["0,0"]: {}, [-limit+",0"]: {}};
  const store=new PositionStore({chunks,chunkSize:1,maxComponentWidth:3,maxComponentHeight:1,
    lines:[[0,0,0,1,0,1,1,0]]},templates,"");
  const keys=(minX,maxX)=>store.originChunkKeys({minX,maxX,minY:0,maxY:0});
  assert.deepEqual(keys(limit,limit),[limit+",0"]);
  assert.deepEqual(keys(-limit,-limit),[-limit+",0"]);
  assert.deepEqual(keys(-limit,limit),[-limit+",0","0,0",limit+",0"]);
});

test("large viewports visit finite pipes in the same order as individual padded chunks", () => {
  const lines = [[0,36,24,-1,0,42,2,0],[0,-33,38,1,-1,64,0,0],
    [0,4,-37,0,1,74,1,0],[0,51,51,-1,-1,99,0,0],[0,-43,-32,1,1,56,0,0]];
  const store = new PositionStore({lines,chunks:{},chunkSize:8,maxComponentWidth:4,maxComponentHeight:1},
    [{width:4,height:1,pieces:[[3,0,"pawnsW"]]}],"");
  for (const bounds of [{minX:-42,maxX:36,minY:-31,maxY:36},{minX:-3,maxX:94,minY:-45,maxY:33},
    {minX:13,maxX:18,minY:-159,maxY:163}]) {
    const expected = new Set();
    for (let x=Math.floor(bounds.minX/8); x<=Math.floor(bounds.maxX/8); x++) {
      for (let y=Math.floor(bounds.minY/8); y<=Math.floor(bounds.maxY/8); y++) {
        for (const index of store.linesForBounds({minX:x*8,minY:y*8})) expected.add(index);
      }
    }
    assert.deepEqual([...store.visibleLineIndices(bounds)],[...expected]);
  }
  store.linesForBounds = () => assert.fail("A whole-board view must not enumerate empty chunks");
  const far = Number.MAX_SAFE_INTEGER;
  const drawn = store.visiblePieces({minX:-far,maxX:far,minY:-far,maxY:far},new Set(),new Map(),3);
  assert.equal(drawn.truncated,true);
  assert.equal(drawn.pieces.length,3);
});

test("cancelled visual ray searches stop scanning generated geometry",async()=>{
  const store=storeWith(),controller=new AbortController();let visited=0;
  store.staticPieceAt=async()=>null;
  store.generatedPieceLoci={*[Symbol.iterator](){
    for(let index=0;index<10000;index++) {
      visited++;
      yield {start:[1000000,index+1],direction:[1,0],end:100,piece:"pawnsB",line:[]};
    }
  }};
  await assert.rejects(store.firstOccupiedOnRay([0,0],[1000000,0],new Set(),new Map(),{
    checkpoint:async()=>{
      if(visited>=128)controller.abort();
      controller.signal.throwIfAborted();
    },
  }),{name:"AbortError"});
  assert.ok(visited>=128 && visited<=256,"Stop within a scan batch, not after the whole position");
});

test("attack-ray searches expand only until the first blocker, including horizon boundaries",async()=>{
  for(const distance of [1,8,31,32,33,255,256,257,999999]) {
    const store=storeWith(),extents=[];
    store.firstOccupiedOnSegment=async(from,to)=>{
      const extent=Math.abs(to[0]-from[0]);extents.push(extent);
      return distance<extent?{x:-distance,y:0,piece:"pawnsB",distance}:null;
    };
    assert.equal((await store.firstOccupiedOnRay([0,0],[-1000000,0])).distance,distance);
    assert.equal(extents[0],32);
    if(distance<32)assert.deepEqual(extents,[32],"A nearby blocker must not trigger a distant query");
    assert.ok(extents.at(-1)>distance);
  }
  const store=storeWith();store.firstOccupiedOnSegment=async()=>null;
  assert.equal(await store.firstOccupiedOnRay([0,0],[1000000,0]),null);
});

test("rays returning from the exterior search sparse blockers without stepping across empty space",async()=>{
  for(const [dx,dy] of [[1,0],[0,-1],[-1,1],[1,1]]){
    const from=n=>[dx*n||0,dy*n||0],distance=4_000_000_000_000_000;
    const store=storeWith();
    store.manifest.bounds={minX:-10,maxX:10,minY:-10,maxY:10};
    const dynamic=new Map([[from(-6).join(),"rooksB"],[from(-11).join(),"bishopsW"]]);
    let calls=0;
    const segment=store.firstOccupiedOnSegment.bind(store);
    store.firstOccupiedOnSegment=(...args)=>{calls++;return segment(...args);};
    for(const n of [11,6]){
      calls=0;
      const blocker=await store.firstOccupiedOnRay(from(-distance),from(10000),new Set(),dynamic);
      assert.equal(blocker.distance,distance-n);
      assert.ok(calls<=2,`${calls} overlapping reads of the same exterior`);
      dynamic.delete(from(-n).join());
    }
  }
});

test("sparse segment queries intersect generated pipe loci algebraically", async () => {
  const store = storeWith({ lines: [[0, 3, -5, 0, 1, 10, 0, 0, "pipe", 0]] });
  assert.deepEqual(await store.firstOccupiedOnSegment([0, 0], [10, 0]),
    { x: 3, y: 0, piece: "pawnsB", distance: 3 });
});

test("a pipe piece can enter the supported board after its starting offset crosses either integer limit", async () => {
  for (const sign of [-1,1]) {
    const edge=sign*Number.MAX_SAFE_INTEGER;
    const templates=[{width:9,height:1,pieces:[[4+sign*4,0,"pawnsW"]]}];
    const lines=[[0,edge,12,-sign,0,25,4,0]];
    const store=new PositionStore({chunkSize:16,maxComponentWidth:9,maxComponentHeight:1,chunks:{},lines},templates,"",{});
    for(let i=0;i<26;i++){
      const x=edge-sign*i,actual=await store.staticPieceAt(x,12),expected=i<=21?"pawnsW":null;
      assert.equal(actual,expected);
      const hit=await store.firstOccupiedOnSegment([x,0],[x,24]);
      assert.deepEqual(hit,expected?{x,y:12,distance:12,piece:expected}:null);
    }
  }
});

test("local ray queries on a large machine include offset pipes across the chunk boundary", async () => {
  const templates = [{width:3, height:1, pieces:[[0,0,"pawnsB"]]}];
  const lines = Array.from({length:300}, (_,i) => [0,160+i*16,3,0,1,100,1,0]);
  lines.push([0,16,10,0,1,2,1,0]);
  const store = new PositionStore({chunkSize:16, maxComponentWidth:3, maxComponentHeight:1, chunks:{}, lines},templates,"",{});
  assert.equal(store.segmentPieceLoci([15,0],[15,15]).length,1);
  assert.deepEqual(await store.firstOccupiedOnSegment([15,0],[15,15]),{x:15,y:10,piece:"pawnsB",distance:10});
  assert.deepEqual(await store.firstOccupiedOnSegment([15,0],[15,48]),{x:15,y:10,piece:"pawnsB",distance:10});
  assert.equal(store.linePieceLoci.size,1,"Both local and cross-chunk rays should leave distant pipe templates cold");
});

test("nearby point lookups share local geometry while preserving diagonal pipes and masks over a join",async()=>{
  for(const x of [-16,0]){
    const templates=[{width:3,height:1,pieces:[[0,0,"pawnsB"]]},{width:1,height:1,pieces:[]}];
    const lines=Array.from({length:300},(_,i)=>[0,500+i,5,0,1,8,1,0]);
    lines.push([0,x+3,13,1,1,3,1,0],[0,x+12,12,1,-1,1,1,0],[0,x+16,9,0,1,1,1,0]);
    const key=(x/16+1)+",0";
    const store=new PositionStore({chunkSize:16,maxComponentWidth:1,maxComponentHeight:1,chunks:{[key]:{}},lines},
      templates,"",{[key]:[[0,1,x+16,9]]});
    let queries=0;
    const search=store.pipeLinesNear.bind(store);
    store.pipeLinesNear=(...args)=>{queries++;return search(...args);};
    assert.equal(await store.staticPieceAt(x+7,7),null);
    assert.equal(await store.staticPieceAt(x+2,13),"pawnsB");
    assert.deepEqual(await store.readStaticPiece(x+11,12,{placement:true}),["pipe:301:0",0,x+11,12]);
    assert.equal(queries,1);
    assert.equal(store.chunkCache.size,0);
    assert.equal(await store.staticPieceAt(x+15,9),null);
    assert.equal(await store.staticPieceAt(x+15,10),"pawnsB");
    assert.equal(store.chunkCache.size,1);
  }
});

test("short attacks do not expand unrelated parallel pipes in the same placement chunk", async () => {
  const templates=[{width:3,height:3,pieces:[[2,1,"pawnsB"]]}];
  for (const [dx,dy] of [[0,1],[1,0],[1,1],[-1,1]]) {
    const lines=Array.from({length:2000},(_,i)=>
      [0,5000+dy*i,5000-dx*i,dx,dy,100,1,1]);
    lines.push([0,31,32,dx,dy,8,1,1]);
    const store=new PositionStore({chunkSize:16384,maxComponentWidth:3,maxComponentHeight:3,
      chunks:{},lines},templates,"",{});
    const from=[32-16*dx,32-16*dy],to=[32+16*dx,32+16*dy];
    assert.deepEqual(await store.firstOccupiedOnSegment(from,to),{x:32,y:32,piece:"pawnsB",distance:16});
    assert.equal(store.linePieceLoci.size,1);
  }
});

test("a known dynamic blocker excludes distant static placement downloads",async()=>{
  const store=new PositionStore({chunkSize:64,maxComponentWidth:1,maxComponentHeight:1,
    lines:[],chunks:{"0,0":{},"15,0":{}}},[{width:1,height:1,pieces:[[0,0,"pawnsB"]]}],"",
    {"0,0":[[0,0,14,0]]});
  const dynamic=new Map([["16,0","queensW"]]);
  assert.deepEqual(await store.firstOccupiedOnSegment([0,0],[1000,0],new Set(),dynamic),
    {x:14,y:0,piece:"pawnsB",distance:14});
  assert.deepEqual(await store.firstOccupiedOnSegment([0,0],[1000,0],new Set(["14,0"]),dynamic),
    {x:16,y:0,piece:"queensW",distance:16});
});

test("the empty outer file of repeated wall tiles still masks the generated pipe",async()=>{
  const placements=Array.from({length:2048},(_,y)=>[y,0,-26,y]);
  const templates=[{width:8,height:1,pieces:[[1,0,"pawnsB"]]},{width:1,height:1,pieces:[[0,0,"pawnsW"]]}];
  const store=new PositionStore({chunkSize:4096,maxComponentWidth:8,maxComponentHeight:1,
    lines:[[1,-26,20,0,1,2040,0,0]],chunks:{"-1,0":{}}},templates,"",{"-1,0":placements});
  const candidates=store.componentCandidates.bind(store);
  let fixed=0;
  store.componentCandidates=(groups,intersects,occupiedOnly)=>{
    const result=candidates(groups,intersects,occupiedOnly);
    if (occupiedOnly) fixed+=result.length;
    return result;
  };
  assert.deepEqual(await store.firstOccupiedOnSegment([-26,0],[-26,3000]),
    {x:-26,y:2048,distance:2048,piece:"pawnsW"});
  assert.equal(fixed,0,"All fixed occupants are one file east");
});

test("long ray searches reuse physical pipe masks and recheck sparse edits across trial positions",async()=>{
  const placements=Array.from({length:200},(_,i)=>[i,1,16+i,0]);
  const store=new PositionStore({chunkSize:512,maxComponentWidth:1,maxComponentHeight:1,chunks:{"0,0":{}},
    lines:[[0,32,-1,0,1,2,0,0],[0,216,-1,0,1,2,0,0]]},
    [{width:1,height:1,pieces:[[0,0,"pawnsB"]]},{width:1,height:1,pieces:[]}],"",{"0,0":placements});
  const maskAt=store.componentAtPoint.bind(store);
  store.componentAtPoint=(candidates,x,y)=>{
    assert.ok(candidates.length<32,"A pipe crossing should query only the nearby placement rectangles");
    return maskAt(candidates,x,y);
  };
  const dynamic=new Map(),removed=new Set(),from=[0,0],to=[350,0];
  const query=()=>store.firstOccupiedOnSegment(from,to,removed,dynamic);
  assert.deepEqual(await query(),{x:216,y:0,distance:216,piece:"pawnsB"});
  const initial=store.longSegments.size;
  dynamic.set("100,0","rooksW");
  assert.deepEqual(await query(),{x:100,y:0,distance:100,piece:"rooksW"});
  dynamic.set("100,0","queensB");
  assert.equal((await query()).piece,"queensB");
  dynamic.delete("100,0"); removed.add("216,0");
  assert.equal(await query(),null);
  removed.clear();
  assert.equal((await query()).x,216);
  const original=store.segmentPieceLoci;
  store.segmentPieceLoci=()=>assert.fail("The unrelated trial move cannot affect this segment");
  dynamic.set("100,1","rooksW");
  assert.equal((await query()).piece,"pawnsB");
  assert.equal(store.longSegments.size,initial);
  store.segmentPieceLoci=original;
});

test("long open passages reuse hundreds of vacancies and recheck restored occupants",async()=>{
  const store=storeWith({lines:[[0,1,0,1,0,599,0,0]]});
  const removed=new Set(Array.from({length:500},(_,i)=>(i+1)+",0")),dynamic=new Map();
  const search=()=>store.firstOccupiedOnSegment([0,0],[1000,0],removed,dynamic);
  let queries=0;
  const loci=store.segmentPieceLoci.bind(store);
  store.segmentPieceLoci=(...args)=>{queries++;return loci(...args);};
  assert.equal((await search()).x,501);
  dynamic.set("408,0","queensB");
  assert.equal((await search()).x,408);
  dynamic.clear();
  assert.equal((await search()).x,501);
  assert.equal(queries,1);
  removed.delete("271,0");
  assert.equal((await search()).x,271);
  removed.add("271,0");
  assert.equal((await search()).x,501);
});

test("a cached clear segment ends at the earlier blocker and respects restored static occupants",async()=>{
  const store=storeWith({components:[[0,0,3,0],[1,0,13,0],[2,0,15,0]]});
  const removed=new Set(["3,0"]);
  const dynamic=new Map([["11,0","rooksB"]]);
  const read=()=>store.firstOccupiedOnSegment([0,0],[10000,0],removed,dynamic);
  for(let i=0;i<1000;i++)removed.add(i+",100");
  assert.equal((await read()).x,11);
  dynamic.clear();
  assert.equal((await read()).x,13);
  const decode=store.coordinatesOf.bind(store);
  let visits=0;
  store.coordinatesOf=key=>{visits++;return decode(key);};
  removed.add("500,80");
  assert.equal((await read()).x,13);
  assert.ok(visits<10,"another remote capture must not rescan the entire removal history");
  dynamic.set("13,0","bishopsW");
  assert.equal((await read()).piece,"bishopsW");
  removed.add("13,0");
  dynamic.delete("13,0");
  assert.equal((await read()).x,15);
  removed.add("15,0");
  assert.equal(await read(),null);
  dynamic.set("55,0","queensB");
  assert.equal((await read()).x,55);
  removed.delete("13,0");
  assert.equal((await read()).x,13);
  removed.clear();
  assert.equal((await read()).x,3);
});

test("a known wall clips sparse edits on the same ray across shorter and longer open endpoints",async()=>{
  const store=storeWith({components:[[0,0,13,0],[1,0,15,0]]});
  const live=new Map(),removed=new Set();
  for(let i=0;i<2000;i++)live.set(i+",100","pawnsB");
  const read=(x,end)=>store.firstOccupiedOnSegment([x,0],[end,0],removed,live);
  assert.equal((await read(0,40)).x,13);
  const decode=store.coordinatesOf.bind(store);
  let visits=0;
  store.coordinatesOf=key=>{visits++;return decode(key);};
  assert.equal((await read(0,1000000000)).x,13);
  assert.ok(visits<10,"do not scan unrelated edits beyond the first known occupied wall");
  live.set("13,0","queensW");
  assert.equal((await read(0,50)).piece,"queensW");
  live.set("9,0","pawnsB");
  assert.equal((await read(0,90)).x,9);
  live.delete("9,0");live.delete("13,0");removed.add("13,0");
  assert.equal((await read(0,90)).x,15);
  assert.equal((await read(-70,44)).x,15);
  assert.equal(await read(-70,15),null,"the queried endpoint is excluded");
  assert.equal(await read(-70,12),null);
  assert.equal((await read(-70,16)).x,15);
  removed.clear();
  assert.equal((await read(-70,15)).x,13);
  assert.equal((await read(100,0)).x,15);
});

test("long rays use only edits on their own line and follow live edits, forks and Undo",async()=>{
  const store=storeWith({components:[[0,0,13,0],[1,0,10,10]]});
  const game=new SparseGame(store);
  for(let i=1;i<=2000;i++){
    game.dynamic.set(i+",-5000","rooksW");
    game.removed.add(i+",-6000");
  }
  game.removed.add("13,0");
  game.dynamic.set("300,0","queensW");
  const read=(board,x,y,from=[0,0])=>store.firstOccupiedOnSegment(from,[x,y],board.removed,board.dynamic);
  assert.equal((await read(game,1e9,0)).x,300);
  const decode=store.coordinatesOf.bind(store);
  let visits=0;
  store.coordinatesOf=key=>{visits++;return decode(key);};
  const fork=new SparseGame(store);fork.restore(game);
  fork.dynamic.set("180,0","queensB");
  fork.dynamic.delete("300,0");
  fork.dynamic.set("150,-150","bishopsB");
  game.dynamic.set("0,-230","rooksB");
  assert.equal((await read(fork,1e9,0)).x,180);
  assert.equal((await read(game,1e9,0)).x,300);
  assert.equal(await read(game,1e9,-1e9),null);
  assert.equal((await read(fork,1e9,-1e9)).x,150);
  assert.equal((await read(game,0,-1e9)).y,-230);
  assert.equal(await read(fork,0,-1e9),null);
  fork.removed.delete("13,0");
  assert.equal((await read(fork,1e9,0)).x,13);
  assert.equal((await read(game,1e9,0)).x,300);
  assert.ok(visits<50,`Only aligned candidates should be checked, got ${visits} coordinate lookups`);
  assert.ok((await game.move([300,0],[300,300])).ok);
  assert.equal(await read(game,1e9,0),null);
  assert.equal((await read(game,1e9,1e9)).x,10);
  game.removed.add("10,10");
  assert.equal((await read(game,1e9,1e9)).x,300);
  assert.ok(game.undo());
  assert.equal((await read(game,1e9,1e9)).x,10);
  assert.equal((await read(game,1e9,0)).x,300);
  game.dynamic.clear();game.removed.clear();
  for(let i=0;i<5000;i++)game.dynamic.set(i+",200","knightsB");
  assert.equal((await read(game,1e9,0)).x,13);
  const high=Number.MAX_SAFE_INTEGER;
  game.dynamic.set([high-80,high-78].join(),"queensB");
  assert.equal((await read(game,high-2,high,[high-200,high-198])).distance,120);
});

test("a cached long ray keeps near vacancies across a yield and rechecks every live arrival",async()=>{
  const store=storeWith({components:[[0,0,3,0],[1,0,15,0]]});
  const removed=new Set(["3,0"]),live=new Map();
  const read=options=>store.firstOccupiedOnSegment([0,0],[1e9,0],removed,live,options);
  let steps=0;
  await read({checkpoint:async()=>{if(++steps===6)removed.clear();}});
  assert.equal((await read()).x,3);
  removed.add("3,0");
  assert.equal((await read()).x,15);
  store.staticPieceAt=()=>assert.fail("Do not refetch the known empty prefix of a long ray");
  for(let n=1;n<=8;n++){
    live.set(n+",0","queensW");
    assert.deepEqual(await read(),{x:n,y:0,distance:n,piece:"queensW"});
    live.clear();
  }
  assert.equal((await read()).x,15);
});

test("a move during a long chunk lookup cannot poison the earlier position's cached ray",async()=>{
  const store=storeWith({components:[[0,0,15,0]]}),removed=new Set();
  store.staticPieceAt=async()=>null;
  let started,resume;
  const entering=new Promise(resolve=>started=resolve),waiting=new Promise(resolve=>resume=resolve);
  store.loadChunk=async()=>{started();await waiting;return [[0,0,15,0]];};
  const query=()=>store.firstOccupiedOnSegment([0,0],[100,0],removed);
  const pending=query();
  await entering;removed.add("15,0");resume();
  const original=await pending;
  assert.deepEqual(original,{x:15,y:0,distance:15,piece:"pawnsB"});
  assert.equal(await query(),null);
  removed.clear();
  assert.deepEqual(await query(),original);
});

test("a ray crosses adjacent long pipe masks in either direction without walking their interior", async () => {
  const length = 1_000_000_000;
  for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
    const point = n => [dx*n,dy*n];
    // The pawn is one file away from its generating anchor. Two successive
    // component rectangles exclude the anchors but the far pawn is visible.
    const templates = [{width:2,height:1,pieces:[[1,0,"pawnsB"]]},
      {width:dx ? length : 1,height:dy ? length : 1,pieces:[]}];
    const chunks = {};
    for (const offset of [1,length+1]) {
      const start = point(offset), end = point(offset+length-1);
      const x = Math.min(start[0],end[0])-1, y = Math.min(start[1],end[1]);
      const key = [Math.floor(x/1024), Math.floor(y/1024)].join();
      (chunks[key] ??= []).push([offset,1,x,y]);
    }
    const store = new PositionStore({chunkSize:1024,maxComponentWidth:templates[1].width,
      maxComponentHeight:templates[1].height,chunks:Object.fromEntries(Object.keys(chunks).map(k=>[k,{}])),
      lines:[[0,-1,0,dx,dy,2*length+10,0,0]]},templates,"",chunks);
    let checks = 0;
    const [x,y] = point(2*length+1);
    const hit = await store.firstOccupiedOnSegment([0,0],point(2*length+8),new Set(),new Map(),{
      checkpoint:async()=>assert.ok(++checks<50,"The work should depend on intersecting rectangles"),
    });
    assert.deepEqual(hit,{x,y,piece:"pawnsB",distance:2*length+1});
  }
});

test("an emptied square on a collinear generated line reveals the next blocker", async () => {
  const store = storeWith({ lines: [[0, 10, 0, 1, 0, 100, 0, 0]] });
  const removed = new Set(["10,0", "11,0"]);
  assert.equal(await store.staticPieceAt(10, 0), "pawnsB");
  assert.deepEqual(await store.firstOccupiedOnSegment([0,0], [25,0], removed),
    {x:12, y:0, piece:"pawnsB", distance:12});
  assert.deepEqual(await store.firstOccupiedOnSegment([0,0], [25,0], removed, new Map([["11,0","queensW"]])),
    {x:11, y:0, piece:"queensW", distance:11});
});

test("simultaneous point reads retain the requested geometry through chunk eviction", async () => {
  const template={width:1,height:1,pieces:[[0,0,"kingsB"]]};
  const chunks={"0,0":[[0,0,8,8]],"10,0":[[1,0,168,8]]};
  const manifest={chunkSize:16,maxComponentWidth:1,maxComponentHeight:1,
    chunks:{"0,0":{},"10,0":{}},lines:[]};
  const store=new PositionStore(manifest,[template],"",chunks);
  store.maxCachedChunks=1;
  const lookup=()=>Promise.all([store.staticPieceAt(8,8),store.staticPieceAt(168,8)]);
  assert.deepEqual(await lookup(),["kingsB","kingsB"]);
  assert.deepEqual(await lookup(),["kingsB","kingsB"]);
  assert.equal(store.chunkCache.size,1);
});

test("a known blocker skips distant piece expansion without losing closer pipe blockers",async()=>{
  const templates=[{width:1,height:1,pieces:[[0,0,"pawnsB"]]},
    {width:1,height:1,pieces:[[0,0,"rooksB"]]}];
  const manifest={bounds:{minX:0,maxX:100,minY:-20,maxY:20},chunkSize:128,maxComponentWidth:1,maxComponentHeight:1,
    chunks:{"0,0":{}},lines:[[0,9,-4,0,1,8,0,0]]};
  const store=new PositionStore(manifest,templates,"",{"0,0":[[0,0,12,0],[1,1,40,0]]});
  templates[1].pieces={*[Symbol.iterator](){throw new Error("Pieces beyond the known blocker must not be expanded");}};
  assert.deepEqual(await store.firstOccupiedOnSegment([0,0],[100,0]),{x:9,y:0,piece:"pawnsB",distance:9});
  assert.deepEqual(await store.firstOccupiedOnSegment([0,0],[100,0],new Set(["9,0"])),{x:12,y:0,piece:"pawnsB",distance:12});
  assert.deepEqual(await store.firstOccupiedOnSegment([0,0],[100,0],new Set(["9,0"]),new Map([["10,0","queensW"]])),
    {x:10,y:0,piece:"queensW",distance:10});
  templates[1].pieces=[[0,0,"rooksB"]];
  assert.deepEqual(await store.firstOccupiedOnSegment([0,0],[100,0],new Set(["9,0","12,0"])),
    {x:40,y:0,piece:"rooksB",distance:40},"Removing the near blockers restores the farther attack");
});

test("very long segment queries scan sparse chunk metadata instead of empty space", () => {
  const templates = [{ width: 1, height: 1, pieces: [] }];
  const manifest = {
    chunkSize: 16, maxComponentWidth: 1, maxComponentHeight: 1, lines: [],
    chunks: { "0,0": {}, "1000,0": {}, "1000,1000": {} },
  };
  const store = new PositionStore(manifest, templates, ".");
  assert.deepEqual(store.segmentChunkKeys([0, 0], [1, 0], 1_000_000), ["0,0", "1000,0"]);
});

test("cache eviction preserves chunks pinned by the visible field", () => {
  const templates = [{ width: 1, height: 1, pieces: [] }];
  const manifest = {
    chunkSize: 16, maxComponentWidth: 1, maxComponentHeight: 1, lines: [],
    chunks: { "0,0": {}, "1,0": {}, "2,0": {} },
  };
  const store = new PositionStore(manifest, templates, ".");
  store.maxCachedChunks = 2;
  for (const key of Object.keys(manifest.chunks)) store.chunkCache.set(key, { components: [], used: 0 });
  store.pinBounds({ minX: 0, maxX: 31, minY: 0, maxY: 0 });
  store.evict(new Set(["2,0"]));
  assert.equal(store.chunkCache.has("0,0"), true);
  assert.equal(store.chunkCache.has("1,0"), true);
});

test("moved and restored pieces remain visible when static drawing reaches its limit", () => {
  const store = storeWith({ components: [[0, 0, 5, 0]] });
  const bounds = { minX: 0, maxX: 10, minY: 0, maxY: 0 };
  const dynamic = new Map([["9,0", "bishopsB"]]);
  const visible = store.visiblePieces(bounds, new Set(), dynamic, 1);
  assert.deepEqual(visible.pieces, [[9, 0, "bishopsB"]]);
  assert.equal(visible.truncated, true);
});

test("dense fractional views keep moved and removed pieces in order across a pipe join and Undo", async () => {
  const pawns = Array.from({length: 801}, (_, x) => [x, 6, "pawnsB"]);
  const templates = [
    {width: 501, height: 1, pieces: pawns.slice(0, 501).map(([x]) => [x, 0, "pawnsB"])},
    {width: 1, height: 1, pieces: [[0, 0, "pawnsB"]]},
  ];
  const bounds = {minX: -0.5, maxX: 800.2, minY: 4.7, maxY: 6.1};
  const store = new PositionStore({chunkSize: 1024, chunks: {"0,0": {}}, maxComponentWidth: 501,
    maxComponentHeight: 1, lines: [[1, 0, 6, 1, 0, 800, 0, 0]]}, templates, "", {"0,0": [[0, 0, 0, 6]]});
  const game = new SparseGame(store);
  game.removed.add("499,6");
  game.dynamic.set("500,6", "bishopsW");
  game.dynamic.set("501,5", "queensW");
  const view = limit => piecesInBounds(store, bounds, game.removed, game.dynamic, limit);
  const original = await view();
  assert.deepEqual(original.pieces, [[500, 6, "bishopsW"], [501, 5, "queensW"], ...pawns.slice(0, 499), ...pawns.slice(501)]);
  assert.ok((await game.move([501, 5], [501, 6])).ok);
  const after = await view();
  assert.deepEqual(after.pieces, [[500, 6, "bishopsW"], [501, 6, "queensW"], ...pawns.slice(0, 499), ...pawns.slice(502)]);
  assert.deepEqual(await view(502), {pieces: after.pieces.slice(0, 502), truncated: true});
  assert.ok(game.undo());
  assert.deepEqual(await view(), original);
});

test("overlapping fixed footprints mask diagonal pipe anchors while preserving visible gaps and draw order", async () => {
  const templates = [
    { width: 1, height: 1, pieces: [[0, 0, "pawnsB"]] },
    { width: 4, height: 4, pieces: [] },
  ];
  const components = [[0, 1, 0, 9], [1, 1, 3, 3], [2, 1, 5, 1]];
  const bounds = { minX: 0, minY: 0, maxX: 10, maxY: 10 };
  const manifest = {
    bounds, chunkSize: 16, maxComponentWidth: 4, maxComponentHeight: 4,
    chunks: { "0,0": {} }, lines: [[0, 10, 0, -1, 1, 10, 0, 0]],
  };
  const store = new PositionStore(manifest, templates, "", { "0,0": components });
  await store.ensureBounds(bounds);
  const pieces = [[10, 0, "pawnsB"], [9, 1, "pawnsB"], [3, 7, "pawnsB"], [2, 8, "pawnsB"]];
  assert.deepEqual(store.visiblePieces(bounds), { pieces, truncated: false });
  assert.deepEqual(store.visiblePieces({ ...bounds, minY: 4, maxY: 8 }).pieces, pieces.slice(2));
  const moved = store.visiblePieces(bounds, new Set(["9,1"]), new Map([["5,5", "queensW"]]), 3);
  assert.deepEqual(moved, { pieces: [[5, 5, "queensW"], pieces[0], pieces[2]], truncated: true });
});

test("rays and cropped drawings see a pipe mask across a chunk edge from its offset pawn", async () => {
  const templates = [
    { width: 3, height: 1, pieces: [[0,0,"pawnsB"]] },
    { width: 1, height: 1, pieces: [] },
  ];
  for (const originX of [-16,16]) {
    const chunk = `${originX / 16},0`;
    const manifest = {chunkSize:16,maxComponentWidth:1,maxComponentHeight:1,chunks:{[chunk]:{}},
      lines:[[0,originX,10,0,1,1,1,0]]};
    const store = new PositionStore(manifest,templates,"",{[chunk]:[[0,1,originX,10]]});
    const file = originX-1;
    const expected = {x:file,y:11,piece:"pawnsB",distance:11};
    assert.equal(await store.pieceAt(file,10),null);
    for(const end of [14,1000])
      assert.deepEqual(await store.firstOccupiedOnSegment([file,0],[file,end]),expected);
    const crop = {minX:file,maxX:file,minY:10,maxY:11};
    assert.deepEqual((await piecesInBounds(store,crop)).pieces,[[file,11,"pawnsB"]]);
  }
});

test("dense chunk ray filters retain offset anchor masks and overlapping placement order",async()=>{
  const templates=[
    {width:3,height:1,pieces:[[0,0,"pawnsB"]]},
    {width:1,height:1,pieces:[]},
    {width:1,height:1,pieces:[[0,0,"queensW"]]},
    {width:1,height:1,pieces:[[0,0,"rooksB"]]},
  ];
  const components=Array.from({length:96},(_,i)=>[i,1,40+(i%8),1+(i>>3)]);
  components[16]=[16,1,16,18];
  components[32]=[32,2,15,22];
  components[80]=[80,3,15,22];
  const store=new PositionStore({chunkSize:64,maxComponentWidth:3,maxComponentHeight:1,
    lines:[[0,16,18,0,1,1,1,0]],chunks:{"0,0":{}}},templates,"",{"0,0":components});
  assert.equal(await store.pieceAt(15,18),null);
  assert.equal(await store.pieceAt(15,19),"pawnsB");
  assert.equal(await store.pieceAt(15,22),"queensW");
  const crop = {minX:15,maxX:15,minY:18,maxY:22};
  const local = [components[16], components[32], components[80]];
  assert.deepEqual(await store.componentsFor(crop), local, "Keep the adjacent anchor mask and both overlapping placements in order");
  assert.deepEqual(store.loadedComponents(crop), local);
  assert.deepEqual(store.visiblePieces(crop), store.visiblePieces(crop, undefined, undefined, undefined, components));
  for(const [removed,target,piece] of [[[] ,19,"pawnsB"],[["15,19"],22,"queensW"]]){
    assert.deepEqual(await store.firstOccupiedOnSegment([15,0],[15,32],new Set(removed)),{x:15,y:target,piece,distance:target});
  }
});

test("simultaneous legal highlight queries retain blockers when unrelated chunks are evicted", async () => {
  const {SparseGame} = await import("../../src/chess/game.js");
  const templates=[{width:2,height:1,pieces:[[0,0,"rooksW"],[1,0,"pawnsB"]]}];
  const chunks={"0,0":[[0,0,5,5]],"10,0":[[1,0,165,5]]};
  const store=new PositionStore({chunkSize:16,maxComponentWidth:2,maxComponentHeight:1,
    chunks:{"0,0":{},"10,0":{}},lines:[]},templates,"",chunks);
  store.maxCachedChunks=1;
  const game=new SparseGame(store);
  const moves=await Promise.all([5,165].map(x=>game.legalMovesInBounds([x,5],{minX:x,maxX:x+3,minY:5,maxY:5})));
  assert.deepEqual(moves,[[{x:6,y:5,capture:true}],[{x:166,y:5,capture:true}]]);
});

test("shared seam pawns render once across chunks and respect moves, removals, and the draw limit", async () => {
  const templates = [
    { width: 3, height: 3, pieces: [[0, 1, "queensW"], [1, 1, "bishopsB"], [2, 1, "pawnsB"]] },
    { width: 3, height: 3, pieces: [[0, 1, "pawnsB"], [1, 1, "bishopsW"], [2, 1, "queensW"]] },
  ];
  const chunks = { "0,0": [[0, 0, 14, 0]], "1,0": [[1, 1, 16, 0]], "1000,1000": [[2, 0, 16000, 16000]] };
  const manifest = {
    chunkSize: 16, maxComponentWidth: 3, maxComponentHeight: 3, lines: [],
    chunks: Object.fromEntries(Object.keys(chunks).map((key) => [key, {}])),
  };
  const store = new PositionStore(manifest, templates, "", chunks);
  const bounds = { minX: 14, maxX: 18, minY: 0, maxY: 2 };
  await store.ensureBounds(bounds);
  const original = store.visiblePieces(bounds, new Set(), new Map(), 6);
  assert.deepEqual(original, { pieces: [
    [14, 1, "queensW"], [15, 1, "bishopsB"], [16, 1, "pawnsB"], [17, 1, "bishopsW"], [18, 1, "queensW"],
  ], truncated: false }, "The duplicate must neither draw twice nor consume the six-piece budget");
  assert.equal(store.visiblePieces(bounds, new Set(["16,1"])).pieces.length, 4);
  const moved = store.visiblePieces(bounds, new Set(["16,1"]), new Map([["16,2", "pawnsB"]]));
  assert.equal(moved.pieces.length, 5);
  assert.deepEqual(moved.pieces[0], [16, 2, "pawnsB"]);
  assert.ok(moved.pieces.every(([x, y]) => x !== 16 || y !== 1));
  const restored = store.visiblePieces(bounds, new Set(["16,1"]), new Map([["16,1", "pawnsB"]]));
  assert.equal(restored.pieces.filter(([x, y]) => x === 16 && y === 1).length, 1);
  assert.deepEqual([...store.chunkCache.keys()], ["0,0", "1,0"], "Distant geometry stays unloaded");
});
