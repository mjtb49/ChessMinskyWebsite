import test from "node:test";
import assert from "node:assert/strict";
import {PositionStore,piecesInBounds} from "../../src/chess/position-store.js";
import {readPlacementChunk,expandPlacementRuns} from "../../src/chess/placement-codec.js";
import {readPlacementRuns,packPlacements} from "../../src/chess/placement-runs.js";
import {placementDigest} from "../../src/chess/placement-digest.js";
import {packManifestTable} from "../../tools/web/pack-viewer-manifest.js";

function board(count,hash,chunks,lines=[]) {
  const bounds={minX:0,maxX:2**40-1,minY:0,maxY:2**40-1};
  const data={components:count,placementHash:hash,file:"full",packedFile:"compact"};
  const manifest={bounds,chunkSize:2**40,maxComponentWidth:4,maxComponentHeight:4,lines,
    placementEncoding:"placement-runs/1",chunks:{"0,0":data}};
  const templates=[
    {width:4,height:3,pieces:[[0,1,"pawnsB"],[3,1,"queensW"],[2,2,"pawnsW"]]},
    {width:3,height:4,pieces:[[1,0,"bishopsB"],[1,3,"rooksB"]]},
  ];
  return new PositionStore(manifest,templates,"/published",chunks);
}
const key="0,0";

test("large source positions retain compact strides through eviction without supplying verified requests",async t=>{
  const count=65536,rows=[[1,0,0,15,count,4,0]],store=board(count);
  delete store.manifest.placementEncoding;
  store.manifest.partCount=count;
  delete store.manifest.chunks[key].packedFile;
  let requests=0;
  t.mock.method(globalThis,"fetch",async()=>{requests++;return {ok:true,json:async()=>expandPlacementRuns(rows,count)};});
  store.maxCachedChunks=0;
  const packed=await store.loadChunk(key,true);
  assert.deepEqual(packed.records,rows);
  store.evict();
  assert.deepEqual((await store.loadChunk(key)).at(-1),[count,0,4*(count-1),15]);
  assert.equal(requests,1);
  store.evict();
  store.manifest.placementEncoding="placement-runs/1";
  store.manifest.chunks[key].placementHash=await placementDigest(rows);
  assert.deepEqual((await store.loadChunk(key,true)).records,rows);
  assert.equal(requests,2);
});

test("point and narrow viewport queries prune a billion repetitions before expansion",async t=>{
  const n=1_000_000_000, x=4*(n-2), rows=[[1,0,0,113,n,4,0]];
  const store=board(n,await placementDigest(rows));
  let requests=0;
  t.mock.method(globalThis,"fetch",async()=>{requests++;return {ok:true,json:()=>rows};});
  const group=await store.loadChunk(key,true);
  assert.equal(group.records.length,1);
  let visits=0;
  const collect=group.collect;
  group.collect=(r,b,hit,out,ray)=>collect(r,b,n=>{
    if(++visits>4096)assert.fail("the query walked along the wall");
    return hit(n);
  },out,ray);
  assert.equal(await store.staticPieceAt(x,114),"pawnsB");
  const bounds={minX:x,maxX:x+3,minY:113,maxY:115};
  assert.deepEqual(await store.componentsFor(bounds),[[n-1,0,x,113]]);
  assert.equal((await piecesInBounds(store,bounds,new Set(),new Map())).pieces.length,3);
  assert.deepEqual(await store.firstOccupiedOnSegment([x,99],[x,120]),
    {x,y:114,piece:"pawnsB",distance:15});
  const end=4*n+100;
  assert.deepEqual(await store.firstOccupiedOnSegment([-100,114],[end,114],new Set(["0,114","3,114"])),
    {x:4,y:114,piece:"pawnsB",distance:104});
  assert.deepEqual(await store.firstOccupiedOnSegment([end,114],[-100,114],new Set([(4*n-1)+",114"])),
    {x:4*n-4,y:114,piece:"pawnsB",distance:104});
  assert.equal(await store.firstOccupiedOnSegment([-100,113],[end,113]),null);
  assert.equal(requests,1);
});

test("a billion repeated masks skip a covered pipe but preserve the first real gap",async t=>{
  const n=1_000_000_000;
  let rows;
  t.mock.method(globalThis,"fetch",async()=>({ok:true,json:()=>rows}));
  for(const step of [1,-2,4,-4,5])for(const reverse of [false,true]){
    const last=Math.abs(step)*(n-1)+3;
    rows=[[1,0,step<0?last-3:0,113,n,step,0]];
    const store=board(n,await placementDigest(rows),null,[[1,reverse?-1:0,113,1,0,last+1,1,0]]);
    const group=await store.loadChunk(key,true),collect=group.collect;
    let queries=0;
    group.collect=(...args)=>{
      assert.ok(++queries<100,"walked along a repeated placement or a masked pipe");
      return collect(...args);
    };
    const ends=[[-100,113],[last+100,113]];
    if(reverse)ends.reverse();
    const hit=await store.firstOccupiedOnSegment(...ends);
    const x=step===5?(reverse?last-4:4):(reverse?-1:last+1);
    assert.deepEqual(hit,{x,y:113,piece:"bishopsB",distance:Math.abs(ends[0][0]-x)});
  }
});

test("column strides, joins, sparse edits, eviction and explicit export agree with full ordered placements",async t=>{
  const rows=[[11,0,405,54,100,-4,0],[111,1,80,54,40,0,3],[151,0,5,46,46,2,2],[197,1,10,5]];
  const count=187,literals=expandPlacementRuns(rows,count);
  assert.deepEqual(packPlacements(literals),rows);
  const columns=["placement-columns/1",packManifestTable(rows.map(r=>r.slice(0,4)),4),
    packManifestTable(rows.slice(0,3).map((r,i)=>[i,...r.slice(4)]),4)];
  const hash=await placementDigest(rows),store=board(count,hash),full=board(count,hash,{[key]:literals});
  let requests=0;
  t.mock.method(globalThis,"fetch",async()=>{requests++;return {ok:true,json:()=>columns};});
  const [records,all]=await Promise.all([store.loadChunk(key,true),store.loadChunk(key)]);
  assert.equal(records.records.length,4);
  assert.deepEqual(all,literals);
  for(const [x,y] of [[81,55],[8,56],[224,50],[100,69],[80,166]]){
    const bounds={minX:x-9,minY:y-9,maxX:x+9,maxY:y+9};
    assert.deepEqual(await store.componentsFor(bounds),await full.componentsFor(bounds));
    assert.deepEqual(await store.staticPieceAt(x,y),await full.staticPieceAt(x,y));
    for(const [dx,dy] of [[1,0],[0,1],[1,1],[1,-1]])for(const d of [1,-1]){
      const ray=s=>[x+s*d*dx,y+s*d*dy],from=ray(-80),to=ray(80);
      const edits=[new Set(["81,54","80,55","8,55"]),new Map([["81,116","queensB"]])];
      assert.deepEqual(await store.firstOccupiedOnSegment(from,to,...edits),await full.firstOccupiedOnSegment(from,to,...edits));
    }
  }
  store.chunkCache.clear();
  assert.deepEqual(await readPlacementChunk(store,key),literals);
  assert.equal(requests,1);
});

test("a stale stride cannot supply a published placement or a verified cache hit",async t=>{
  const rows=[[15,0,400,1,75,-4,0]],body=expandPlacementRuns(rows,75);
  const hash=await placementDigest(rows);
  let changed=false,requests=0;
  t.mock.method(globalThis,"fetch",async url=>{
    requests++;
    return {ok:true,json:()=>url.endsWith("compact")?[[15,0,400,1,75,-3,0]]:changed?body.slice().reverse():body};
  });
  const store=board(75,hash);
  assert.deepEqual(await store.loadChunk(key),body);
  assert.equal(requests,2);
  changed=true;
  store.chunkCache.clear();
  assert.deepEqual(await store.loadChunk(key),body);
  assert.equal(requests,2);
  await assert.rejects(board(75,hash).loadChunk(key),/Reload the position/);
  assert.throws(()=>readPlacementRuns([[1,0,5,6,40,Number.MAX_SAFE_INTEGER,1]],40,true),/Invalid/);
  assert.throws(()=>readPlacementRuns(rows,74,true),/Invalid/);
  assert.throws(()=>readPlacementRuns(rows,76,true),/Incomplete/);
});
