import assert from "node:assert/strict";
import test from "node:test";
import { expandPlacementRuns, readPlacementChunk } from "../../src/chess/placement-codec.js";
import { packPlacements } from "../../tools/web/build-pages.js";

const components = [
  [3, 4, 0, -2], [4, 4, 3, -3], [5, 4, 6, -4], [6, 2, 6, -4],
  [7, 2, 6, -5], [9, 4, 2, 2], [10, 4, 2, 2], [11, 4, 2, 2],
];
const packed = [[3, 4, 0, -2, 3, 3, -1], [6, 2, 6, -4], [7, 2, 6, -5], [9, 4, 2, 2, 3, 0, 0]];
const metadata = { file: "chunks/1_2.json", packedFile: "chunks/1_2.runs.json", components: components.length };
const store = { manifest: { chunks: { "1,2": metadata } }, baseUrl: "/project/data/positions/example" };

test("placement runs preserve ID gaps, template changes, overlaps and negative strides", () => {
  assert.deepEqual(packPlacements(components), packed);
  assert.deepEqual(expandPlacementRuns(packed, components.length), components);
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
