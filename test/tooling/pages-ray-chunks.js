import assert from "node:assert/strict";
import test from "node:test";
import {PositionStore} from "../../src/chess/position-store.js";
import {placementDigest} from "../../src/chess/placement-digest.js";
import {completePublishedRayGroups,publishedRayChunkKeys} from "../../src/chess/published-ray-chunks.js";
import {placementOriginBounds,packRayChunkIndex} from "../../tools/web/pack-ray-chunks.js";

test("the lazy ray index supplies single-run walls only after verifying their individual placements",async t=>{
  const key="0,0",wall=[10,0,9,10,40,0,5];
  const placements=Array.from({length:40},(_,i)=>[10+i,0,9,10+i*5]);
  const templates=[{width:3,height:5,pieces:[[0,1,"pawnsW"]]}];
  const hash=await placementDigest([wall]),requests=[];
  let index;
  t.mock.method(globalThis,"fetch",async url=>{
    requests.push(url);
    if(url==="./"+index.file)return {ok:true,text:async()=>index.body};
    assert.equal(url,"./wall.json");
    return {ok:true,json:async()=>placements};
  });
  for(const copy of [wall,[...wall.slice(0,5),0,4]]){
    const manifest={id:"wall",chunkSize:256,maxComponentWidth:3,maxComponentHeight:5,lines:[],
      placementEncoding:"placement-runs/1",chunks:{[key]:{file:"wall.json",components:40,placementHash:hash}}};
    index=packRayChunkIndex(manifest,new Map([[key,placementOriginBounds(placements)]]),new Map([[key,copy]]));
    manifest.rayChunkIndex=index.file;
    const store=new PositionStore(manifest,templates,".");
    assert.ok(await completePublishedRayGroups(store));
    assert.deepEqual(await store.loadChunk(key),placements);
    store.chunkCache.clear();
    assert.deepEqual(await store.loadChunk(key),placements);
    assert.deepEqual(requests.splice(0),["./"+index.file,...(copy===wall?[]:["./wall.json"])]);
    const filtered=()=>publishedRayChunkKeys(store,[key],[0,0],[0,1],220,false,()=>null);
    assert.deepEqual(await filtered(),[]);
    manifest.chunks[key].placementHash="b".repeat(64);
    assert.equal(await completePublishedRayGroups(store),null);
    assert.deepEqual(await filtered(),[key]);
  }
});

test("a ray between resident opening chunks needs no distant index",async t=>{
  const templates=[{width:3,height:5,pieces:[[0,1,"pawnsW"]]}];
  const manifest={id:"opening",chunkSize:16,maxComponentWidth:3,maxComponentHeight:5,lines:[],
    rayChunkIndex:"ray-chunks-"+"0".repeat(64)+".json",chunks:{"0,0":{},"0,1":{}}};
  const board=new PositionStore(manifest,templates,".");
  board.chunkCache.set("0,0",{components:[],used:0});
  board.chunkCache.set("0,1",{components:[[0,0,7,21]],used:0});
  const requests=[];
  t.mock.method(globalThis,"fetch",async url=>{requests.push(url);return {ok:false};});
  assert.deepEqual(await board.firstOccupiedOnSegment([7,6],[7,28]),{x:7,y:22,piece:"pawnsW",distance:16});
  assert.deepEqual(requests,[]);
});

test("published long rays skip empty margins while keeping masks, moved pieces and unindexed boards",async t => {
  const templates = [
    {width:8,height:4,pieces:[[5,1,"pawnsW"]]},
    {width:2,height:4,pieces:[[0,1,"rooksB"]]},
    {width:1,height:1,pieces:[[0,0,"bishopsW"]]},
  ];
  const chunks = new Map(Array.from({length:6},(_,i) => ["0,"+i,[[i,i===5?1:0,0,32*i]]]));
  const manifest = {id:"ray-test",chunkSize:32,maxComponentWidth:8,maxComponentHeight:4,lines:[],chunks:{}};
  for (const [key,records] of chunks) manifest.chunks[key] = {file:key+".json",components:records.length,
    placementHash:await placementDigest(records)};
  const index = packRayChunkIndex(manifest,new Map([...chunks].map(([key,rows])=>[key,placementOriginBounds(rows)])));
  manifest.rayChunkIndex = index.file;
  const requests = [];
  let body = index.body;
  t.mock.method(globalThis,"fetch",async url => {
    const file = url.slice(2);
    requests.push(file);
    return file===index.file ? {ok:true,text:async()=>body} : {ok:true,json:async()=>chunks.get(file.replace(/\.json$/,""))};
  });
  const board = () => new PositionStore(manifest,templates,".");
  const first = await board().firstOccupiedOnSegment([0,5],[0,180]);
  assert.deepEqual(first,{x:0,y:161,piece:"rooksB",distance:156});
  assert.ok(requests.includes(index.file));
  assert.ok(!requests.includes("0,2.json"),"The second remote margin contains no fixed material on file zero");
  requests.length=0;
  const dynamic = new Map([["0,100","queensW"]]);
  assert.equal((await board().firstOccupiedOnSegment([0,5],[0,180],new Set(),dynamic)).piece,"queensW");
  // A generated bishop at (0,64) is covered by an empty cell of the
  // original wall rectangle. Its next unmasked square is (0,68).
  manifest.lines = [[2,0,64,0,1,6,0,0,"pipe"]];
  requests.length=0;
  assert.deepEqual(await board().firstOccupiedOnSegment([0,5],[0,180]),{x:0,y:68,piece:"bishopsW",distance:63});
  assert.ok(requests.includes("0,2.json"));
  manifest.lines = [];
  body += " ";
  requests.length=0;
  assert.deepEqual(await board().firstOccupiedOnSegment([0,5],[0,180]),first);
  assert.ok(requests.includes("0,2.json"),"A sidecar with an incorrect digest must fall back to the full query");
});
