import assert from "node:assert/strict";
import test from "node:test";
import { expandPlacementRuns, readPlacementChunk } from "../../src/chess/placement-codec.js";
import {expandPlacementColumns} from "../../src/chess/placement-columns.js";
import { packPlacements } from "../../tools/web/build-pages.js";
import {packManifestTable} from "../../tools/web/pack-viewer-manifest.js";
import {placementDigest} from "../../src/chess/placement-digest.js";

const components = [
  [3, 4, 0, -2], [4, 4, 3, -3], [5, 4, 6, -4], [6, 2, 6, -4],
  [7, 2, 6, -5], [9, 4, 2, 2], [10, 4, 2, 2], [11, 4, 2, 2],
];
const packed = [[3, 4, 0, -2, 3, 3, -1], [6, 2, 6, -4], [7, 2, 6, -5], [9, 4, 2, 2, 3, 0, 0]];
const metadata = { file: "chunks/1_2.json", packedFile: "chunks/1_2.runs.json", components: components.length };
const store = { manifest: { chunks: { "1,2": metadata } }, baseUrl: "/project/data/positions/example" };

test("opening placements share the manifest request and keep the independent chunk fallback",async t=>{
  const openingPlacements={"1,2":packed};
  const opening={...store,manifest:{...store.manifest,openingPlacements}};
  const urls=[];
  t.mock.method(globalThis,"fetch",async url=>{urls.push(url);return {ok:true,json:()=>packed};});
  assert.deepEqual(await readPlacementChunk(opening,"1,2"),components);
  assert.deepEqual(urls,[]);
  openingPlacements["1,2"]=packed.slice(1);
  assert.deepEqual(await readPlacementChunk(opening,"1,2"),components);
  assert.deepEqual(urls,[store.baseUrl+"/"+metadata.packedFile]);
});

test("inline opening columns verify the same placements as the independent files",async t=>{
  const table=packManifestTable(packed.map(row=>row.slice(0,4)),4);
  const strides=packManifestTable([[0,3,3,-1],[3,3,0,0]],4);
  const openingPlacements={"1,2":["placement-columns/1",table,strides]};
  const manifest={openingPlacements,placementEncoding:"placement-runs/1",
    chunks:{"1,2":{...metadata,placementHash:await placementDigest(packed)}}};
  const urls=[];
  t.mock.method(globalThis,"fetch",async url=>{urls.push(url);return {ok:true,json:()=>packed};});
  assert.deepEqual(await readPlacementChunk({...store,manifest},"1,2"),components);
  assert.deepEqual(urls,[]);
  // Even a well-formed table with the right count must pass the digest.
  openingPlacements["1,2"][2]=packManifestTable([[0,3,-3,-1],[3,3,0,0]],4);
  assert.deepEqual(await readPlacementChunk({...store,manifest},"1,2"),components);
  assert.deepEqual(urls,[store.baseUrl+"/"+metadata.packedFile]);
});

test("an indexed placement load checks the ordered tuples in either representation", async t => {
  const indexed = {...store,manifest:{chunks:{"1,2":{...metadata,placementHash:await placementDigest(components)}}}};
  let canonical = components, requests = 0;
  t.mock.method(globalThis,"fetch",async url => {
    requests++;
    return {ok:true,json:()=> url.endsWith(metadata.packedFile) ? packed.slice().reverse() : canonical};
  });
  assert.deepEqual(await readPlacementChunk(indexed,"1,2"),components);
  assert.equal(requests,2);
  canonical = components.slice().reverse();
  assert.deepEqual(await readPlacementChunk(indexed,"1,2"),components);
  assert.equal(requests,2,"Reconstructing evicted records should reuse the verified body");
  await assert.rejects(readPlacementChunk({...indexed},"1,2"),/Reload the position/);
});

test("placement runs preserve ID gaps, template changes, overlaps and negative strides", () => {
  assert.deepEqual(packPlacements(components), packed);
  assert.deepEqual(expandPlacementRuns(packed, components.length), components);
  const table = packManifestTable(packed.map(row => row.slice(0, 4)), 4);
  const strides = packManifestTable([[0, 3, 3, -1], [3, 3, 0, 0]], 4);
  assert.deepEqual(expandPlacementColumns(["placement-columns/1", table, strides], components.length), components);
  const duplicate = packManifestTable([[0, 3, 3, -1], [0, 3, 0, 0]], 4);
  assert.throws(() => expandPlacementColumns(["placement-columns/1", table, duplicate], components.length));
});

test("a built manifest requests only its packed chunk, with the original URL as fallback", async t => {
  const urls = [];
  let available = true;
  t.mock.method(globalThis, "fetch", async url => {
    urls.push(url);
    return url.endsWith(metadata.packedFile)
      ? { ok: available, json: () => packed }
      : { ok: true, json: () => components };
  });
  assert.deepEqual(await readPlacementChunk(store, "1,2"), components);
  assert.deepEqual(urls, [store.baseUrl + "/" + metadata.packedFile]);
  available = false;
  urls.length = 0;
  assert.deepEqual(await readPlacementChunk(store, "1,2"), components);
  assert.deepEqual(urls, [store.baseUrl + "/" + metadata.packedFile, store.baseUrl + "/" + metadata.file]);
});

test("column chunks preserve placement order and retry the original when the count disagrees", async t => {
  const table = packManifestTable(components, 4), urls = [];
  assert.ok(table.slice(1).every(([encoding]) => encoding !== "group"),
    "Unique placement IDs cannot supply a previous value for a grouped delta");
  t.mock.method(globalThis, "fetch", async url => {
    urls.push(url);
    return {ok: true, json: () => url.endsWith(metadata.packedFile) ? ["placement-columns/1", table] : components};
  });
  assert.deepEqual(await readPlacementChunk(store, "1,2"), components);
  assert.equal(urls.length, 1);
  table[0]--;
  urls.length = 0;
  assert.deepEqual(await readPlacementChunk(store, "1,2"), components);
  assert.deepEqual(urls, [store.baseUrl + "/" + metadata.packedFile, store.baseUrl + "/" + metadata.file]);
});
