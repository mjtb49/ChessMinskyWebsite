import assert from "node:assert/strict";
import test from "node:test";

import { PositionStore } from "../dist/position-store.js";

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

test("sparse segment queries intersect generated pipe loci algebraically", async () => {
  const store = storeWith({ lines: [[0, 3, -5, 0, 1, 10, 0, 0, "pipe", 0]] });
  assert.deepEqual(await store.firstOccupiedOnSegment([0, 0], [10, 0]),
    { x: 3, y: 0, piece: "pawnsB", distance: 3 });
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
