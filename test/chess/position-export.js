import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PositionStore } from "../../src/chess/position-store.js";
import { SparseGame } from "../../src/chess/game.js";
import { loadPieceLibrary } from "../../tools/construction/build-chess-machines.js";
import { bundledMachineUrl, loadMachine } from "../../tools/construction/node-machine-data.js";
import { StateMachineBuilder } from "../../src/construction/machine-builder.js";
import {
  canCopyPosition,
  positionClipboardParts,
  positionClipboardText,
} from "../../src/viewer/position-export.js";

const dataRoot = new URL("../../src/data/", import.meta.url);
const templates = JSON.parse(
  await readFile(new URL("templates.json", dataRoot)),
).templates;

async function loadStore(id, t) {
  const base = new URL(`positions/${id}/`, dataRoot);
  const manifest = JSON.parse(await readFile(new URL("manifest.json", base)));
  t.mock.method(globalThis, "fetch", async (url) => ({
    ok: true,
    json: async () => JSON.parse(await readFile(new URL(url))),
  }));
  return new PositionStore(manifest, templates, base.href.replace(/\/$/, ""));
}

const cases = [
  ["small-inc", "inc_state"],
  ["small-dec", "jzdec_state"],
  ["small-black-io", "black_state"],
  ["small-white-io", "white_state"],
  ["four-state-machine", "four_state_machine"],
  ["four-state-machine-fifty", "four_state_machine"],
];
const library = await loadPieceLibrary();

for (const sign of [1,-1]) test("pipe offsets stay exact in lookup, rays, drawing and export near "+sign+" × MAX_SAFE_INTEGER", async () => {
  const edge=sign*Number.MAX_SAFE_INTEGER, inside=edge-sign;
  const bounds={minX:Math.min(edge,inside),maxX:Math.max(edge,inside),minY:0,maxY:20};
  const templates=[{width:4,height:1,pieces:[[2,0,"bishopsB"],[2-sign,0,"pawnsW"]]},
    {width:1,height:1,pieces:[]}];
  const key=[Math.floor(edge/16),1].join();
  const manifest={pieceCount:2,chunkSize:16,maxComponentWidth:4,maxComponentHeight:1,bounds,
    chunks:{[key]:{}},markers:{},registerRays:{},lines:[[0,edge,12,-sign,0,0,2,0],[0,edge,16,-sign,0,0,2,0]]};
  const store=new PositionStore(manifest,templates,"",{[key]:[[0,1,edge,16]]});
  for (const [x,piece] of [[edge,"bishopsB"],[inside,"pawnsW"]]) {
    assert.equal(await store.staticPieceAt(x,12),piece);
    assert.equal(await store.staticPieceAt(x,16),null,"The empty fixed component masks the entire generated atom");
    assert.deepEqual(await store.firstOccupiedOnSegment([x,0],[x,20]),{x,y:12,distance:12,piece});
  }
  assert.deepEqual(store.visiblePieces(bounds).pieces,[[edge,12,"bishopsB"],[inside,12,"pawnsW"]]);
  const copied=await positionClipboardText(store,new SparseGame(store).snapshot());
  assert.deepEqual(copied.split(" ")[3].split("|"),["b"+edge+",12","P"+inside+",12"]);
});

for (const [id, machineName] of cases) {
  test(`${id} clipboard export matches the materialized construction with its current rule setting`, async (t) => {
    const store = await loadStore(id, t);
    const game = new SparseGame(store);
    const actual = (await positionClipboardText(store, game.snapshot())).split(
      " ",
    );
    // The generator reference fixtures retain their original rule settings.
    const machine = await loadMachine(bundledMachineUrl(machineName));
    const builder = new StateMachineBuilder(machine, library, { log() {} })
      .build({ fiftyMoveRule: store.manifest.fiftyMoveRule });
    const reference = builder.toNaviaryString({ onWarning() {} }).split(" ");
    assert.deepEqual(actual.slice(0, 3), reference.slice(0, 3));
    const pieces = actual[3].split("|");
    assert.equal(pieces.length, store.manifest.pieceCount);
    // Matching boundary pawns belong to one physical square, even when two
    // neighboring component templates include that square.
    const bySquare = new Map();
    for (const piece of pieces) {
      const square = piece.slice(1);
      assert.ok(!bySquare.has(square), `Repeated piece at ${square}`);
      bySquare.set(square, piece[0]);
    }
    assert.equal(pieces.length, reference[3].split("|").length);
    assert.deepEqual(new Set(pieces), new Set(reference[3].split("|")));
    assert.equal(
      store.chunkCache.size,
      0,
      "export leaves the viewport cache alone",
    );
  });
}

test("export emits a shared pawn seam once across chunks, including moved and captured seams", async () => {
  const store = {
    manifest: { pieceCount: 5, bounds: { minX: 0, minY: 0, maxX: 4, maxY: 0 },
      chunks: { left: {}, right: {} }, lines: [], markers: {}, registerRays: {} },
    templates: [{ width: 3, height: 1, pieces: [[0, 0, "pawnsW"], [1, 0, "pawnsB"], [2, 0, "pawnsW"]] }],
    chunks: { left: [[0, 0, 0, 0]], right: [[1, 0, 2, 0]] },
  };
  const snapshot = new SparseGame(store).snapshot();
  const entries = (value) => value.split(" ")[3].split("|");
  assert.deepEqual(entries(await positionClipboardText(store, snapshot)), ["P0,0", "p1,0", "P2,0", "p3,0", "P4,0"]);
  snapshot.removed.add("2,0");
  assert.deepEqual(entries(await positionClipboardText(store, snapshot)), ["P0,0", "p1,0", "p3,0", "P4,0"]);
  snapshot.dynamic.set("2,1", "pawnsW");
  assert.deepEqual(entries(await positionClipboardText(store, snapshot)), ["P0,0", "p1,0", "p3,0", "P4,0", "P2,1"]);
});

for (const id of ["small-inc", "four-state-machine"]) test(`${id} clipboard export preserves a move snapshot, captures, and pieces outside the original bounds`, async (t) => {
  const store = await loadStore(id, t);
  const game = new SparseGame(store);
  const from = store.manifest.markers.whiteQueenStart.join(",");
  const captured = store.manifest.markers.registerQueens[0].join(",");
  const far = "1000000000,-1000000000";
  game.removed = new Set([from, captured]);
  game.dynamic = new Map([[far, "queensW"]]);
  game.halfmoves = 7;
  const pending = positionClipboardText(store, game.snapshot());
  game.reset();
  const actual = (await pending).split(" ");
  assert.equal(actual[0], store.manifest.fiftyMoveRule ? "7/100" : "");
  const entries = actual[3].split("|");
  const pieces = new Set(entries);
  assert.equal(entries.length, store.manifest.pieceCount - 1);
  assert.ok(pieces.has(`Q${far}`));
  assert.ok(!pieces.has(`Q${from}`));
  assert.ok(!pieces.has(`q${captured}`));
});

test("copy limit is strictly below 3,000,000 and rejects before loading chunks", async () => {
  assert.equal(canCopyPosition({ pieceCount: 2_999_999 }), true);
  for (const count of [3_000_000, 3_000_001, 1_321_495_846, NaN, -1]) {
    const store = { manifest: { pieceCount: count } };
    assert.equal(canCopyPosition(store.manifest), false);
    await assert.rejects(positionClipboardText(store, {}), /below 3,000,000/);
  }
});

test("export subtracts overlapping component rectangles in every ray direction", async (t) => {
  const localTemplates = [
    { width: 3, height: 3, pieces: [[0, 0, "pawnsB"], [2, 2, "pawnsW"]] },
    // Empty component squares must still suppress complete generated atoms.
    { width: 4, height: 4, pieces: [[0, 0, "kingsB"]] },
  ];
  const components = [[0, 1, -2, -2], [1, 1, 0, 0], [2, 1, 4, 0]];
  const directions = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const lines = directions.map(([dx, dy]) => [0, -6 * dx, -6 * dy, dx, dy, 12, 1, 1]);
  const manifest = {
    pieceCount: 100, bounds: { minX: -8, minY: -8, maxX: 8, maxY: 8 },
    chunkSize: 100, maxComponentWidth: 4, maxComponentHeight: 4,
    chunks: { "0,0": { file: "components.json" } }, lines, markers: {}, registerRays: {},
  };
  t.mock.method(globalThis, "fetch", async () => ({ ok: true, json: async () => components }));
  const store = new PositionStore(manifest, localTemplates, ".");
  store.chunkCache.set("0,0", { components, used: 0 });
  const snapshot = { removed: new Set(["-2,-2"]), dynamic: new Map([["0,0", "queensW"]]), halfmoves: 0 };
  const expected = store.visiblePieces(manifest.bounds, snapshot.removed, snapshot.dynamic).pieces
    .map(([x, y, piece]) => `${{ pawnsB: "p", pawnsW: "P", kingsB: "k", queensW: "Q" }[piece]}${x},${y}`);
  const actual = (await positionClipboardText(store, snapshot)).split(" ")[3].split("|");
  assert.deepEqual(actual.sort(), expected.sort());
});

test("export skips a billion blocked anchors and loads only declared chunks in huge sparse bounds", async (t) => {
  const templates = [
    { width: 1, height: 1, pieces: [[0, 0, "pawnsB"]] },
    { width: 1_000_000_000, height: 1, pieces: [[0, 0, "kingsW"]] },
  ];
  const manifest = {
    pieceCount: 2, bounds: { minX: -1e12, minY: -1e12, maxX: 1e12, maxY: 1e12 },
    chunks: { "0,0": { file: "only.json" } },
    lines: [[0, 0, 0, 1, 0, 1_000_000_000, 0, 0]], markers: {}, registerRays: {},
  };
  const fetchMock = t.mock.method(globalThis, "fetch", async () => ({
    ok: true, json: async () => [[0, 1, 0, 0]],
  }));
  const text = await positionClipboardText({ manifest, templates, baseUrl: "." }, {
    removed: new Set(), dynamic: new Map(), halfmoves: 0,
  });
  assert.equal(text, " Squares: Rays: K0,0|p1000000000,0");
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("the Collatz true preset exports its full position in bounded batches", async (t) => {
  const store = await loadStore("collatz", t);
  const parts = await positionClipboardParts(store, new SparseGame(store).snapshot());
  let count = 0;
  for (let index = 1; index < parts.length; index += 1) {
    const entries = parts[index].replace(/^\|/, "").split("|");
    assert.ok(entries.length <= 8192);
    count += entries.length;
  }
  assert.equal(count, store.manifest.pieceCount);
  assert.equal(new Blob(parts, { type: "text/plain" }).type, "text/plain");
});

test("the 18-state Collatz false preset exceeds the clipboard limit before loading any chunks", async t => {
  const store = await loadStore("collatz-false", t);
  assert.equal(canCopyPosition(store.manifest), false);
  await assert.rejects(positionClipboardParts(store, new SparseGame(store).snapshot()), /below 3,000,000/);
  assert.equal(store.chunkCache.size, 0);
});

test("game moves use exact coordinate syntax and bounded batches", async () => {
  const store = { manifest: { pieceCount: 1, bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    chunks: { "0,0": {} }, markers: {}, registerRays: {}, lines: [] },
    chunks: { "0,0": [[0, 0, 0, 0]] }, templates: [{ width: 1, height: 1, pieces: [[0, 0, "kingsW"]] }] };
  const snapshot = new SparseGame(store).snapshot();
  const moves = [[[242, 95], [242, 23]], [[432, 9], [432, 10]], [[3, 6], [2, -23]]];
  const initial = await positionClipboardText(store, snapshot);
  assert.equal((await positionClipboardParts(store, snapshot, moves)).join(""),
    `${initial} 242,95>242,23|432,9>432,10|3,6>2,-23`);
  const many = Array.from({ length: 20_000 }, (_, index) => [[index, -index], [index + 1, -index - 1]]);
  const parts = await positionClipboardParts(store, snapshot, many);
  assert.equal(parts[2], " ");
  assert.ok(parts.slice(3).every(part => part.replace(/^\|/, "").split("|").length <= 8192));
  assert.equal(parts.slice(3).join(""), many.map(([from, to]) => `${from}>${to}`).join("|"));
});
