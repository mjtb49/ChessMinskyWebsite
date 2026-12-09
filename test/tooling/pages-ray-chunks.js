import assert from "node:assert/strict";
import test from "node:test";
import {PositionStore} from "../../src/chess/position-store.js";
import {placementDigest} from "../../src/chess/placement-digest.js";
import {placementOriginBounds,packRayChunkIndex} from "../../tools/web/pack-ray-chunks.js";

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
