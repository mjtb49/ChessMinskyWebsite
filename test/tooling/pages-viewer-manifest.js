import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {gzipSync} from "node:zlib";
import {expandManifestTable,expandViewerManifest,readViewerManifest} from "../../src/chess/viewer-manifest.js";
import {packManifestTable,packViewerManifest} from "../../tools/web/pack-viewer-manifest.js";

test("manifest columns preserve tuple order, sparse ownership, exact coordinates and repeated connection lists",()=>{
  const bound=Number.MAX_SAFE_INTEGER;
  const rows=Array.from({length:240},(_,i)=>[i%3,i%2?bound:-bound,Math.floor(i/3)*5,i%4?[i]:null,
    i%5?[[i,i+1],[i,i-1]]:[],i%3?["S"]:null]);
  assert.deepEqual(expandManifestTable(packManifestTable(rows,6),6),rows);
  assert.deepEqual(expandManifestTable([5,["values",[[2,"a"],"b","a","b"]],["group",[2,3,-4,null,1]]],2),
    [["a",2],["a",5],["b",-4],["a",null],["b",-3]]);
  assert.throws(()=>expandManifestTable([2,["values",[[4,"a"]]]],1),/run/);
  assert.throws(()=>expandManifestTable([2,["delta",[1]]],1),/Incomplete/);
  assert.throws(()=>expandManifestTable([3,["raw","123"]],1),/Incomplete/);
});

test("periodic columns stop at the specified length and give each label an independent list",()=>{
  const rows=expandManifestTable([5,["delta",[[5,[2,-1]]]],["labels",[[5,["A",null]]]]],2);
  assert.deepEqual(rows,[[2,["A"]],[1,null],[3,["A"]],[2,null],[4,["A"]]]);
  rows[0][1].push("B");
  assert.deepEqual(rows[2][1],["A"]);
  for(const pattern of [[],[1,2,3]])assert.throws(()=>expandManifestTable([2,["values",[[2,pattern]]]],1),/pattern/);
});

test("both large machines round-trip their entire manifests with less JSON to transfer and parse",async()=>{
  for(const id of ["universal","game-simulator"]){
    const raw=await readFile(new URL("../../src/data/positions/"+id+"/manifest.json",import.meta.url),"utf8");
    const original=JSON.parse(raw);
    const compact=JSON.stringify(packViewerManifest(original));
    assert.deepEqual(expandViewerManifest(JSON.parse(compact),original.id),original);
    assert.ok(compact.length < raw.length/5);
    assert.ok(gzipSync(compact).length < gzipSync(raw).length/3);
  }
});

test("grid metadata retains chunk order, formats and digests, including fallback for custom metadata",()=>{
  const chunks={};
  for(let i=-16;i<16;i++){
    const stem="chunks/"+i+"_"+(-i);
    const chunk={file:stem+".json",components:100+i,approximatePieces:2000-i};
    if(i%3)chunk.packedFile=stem+(i%2?".runs.json":".columns.json");
    if(i%2)chunk.placementHash="a".repeat(64);
    chunks[[i,-i].join()]=chunk;
  }
  const manifest={id:"grid",states:[],stateEntries:[],overview:{components:[]},lines:[],chunks};
  const packed=packViewerManifest(manifest);
  assert.equal(packed[0],"minsky-viewer-manifest/3");
  assert.deepEqual(Object.entries(expandViewerManifest(packed,"grid").chunks),Object.entries(chunks));
  for(const custom of [{packedFile:"special/packed.json"},{extra:"retained"},{placementHash:"edited"}]){
    const edited={...manifest,chunks:{...chunks,"0,0":{...chunks["0,0"],...custom}}};
    assert.deepEqual(expandViewerManifest(packViewerManifest(edited),"grid"),edited);
  }
});

test("the viewer uses one advertised manifest, falls back to source JSON and preserves aborted loads",async t=>{
  const entry={id:"machine",viewerManifest:"manifest.viewer-example.json"};
  const raw={id:entry.id,lines:[],states:[],stateEntries:[],overview:{components:[],walls:[]},chunks:{}};
  const packed=packViewerManifest(raw), urls=[];
  let behavior="valid";
  const canonical="./data/positions/machine/manifest.json", compact="./data/positions/machine/"+entry.viewerManifest;
  let controller=new AbortController();
  t.mock.method(globalThis,"fetch",async (url,{signal})=>{
    urls.push(url);
    if(url===canonical)return {ok:true,json:()=>raw};
    if(behavior==="aborted"){controller.abort();signal.throwIfAborted();}
    if(behavior==="abort-body")return {ok:true,json(){controller.abort();return packed;}};
    if(behavior==="unavailable")return {ok:false};
    if(behavior==="invalid")return {ok:true,json:()=>["unknown",{}]};
    return {ok:true,json:()=>packed};
  });
  assert.deepEqual(await readViewerManifest(entry),raw);assert.deepEqual(urls,[compact]);
  for(behavior of ["unavailable","invalid"]){
    urls.length=0;assert.deepEqual(await readViewerManifest(entry),raw);assert.deepEqual(urls,[compact,canonical]);
  }
  urls.length=0;assert.deepEqual(await readViewerManifest({id:entry.id}),raw);assert.deepEqual(urls,[canonical]);
  urls.length=0;behavior="aborted";
  await assert.rejects(readViewerManifest(entry,{signal:controller.signal}),{name:"AbortError"});
  assert.deepEqual(urls,[compact]);
  urls.length=0;controller=new AbortController();behavior="abort-body";
  await assert.rejects(readViewerManifest(entry,{signal:controller.signal}),{name:"AbortError"});
  assert.deepEqual(urls,[compact]);
});
