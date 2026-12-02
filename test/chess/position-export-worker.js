import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Worker as NodeWorker } from "node:worker_threads";
import test from "node:test";
import { gameClipboardBlob, positionClipboardBlob, positionClipboardText } from "../../src/viewer/position-export.js";
import { SparseGame } from "../../src/chess/game.js";

// Run the real browser worker module on a separate Node thread. Only the small
// browser messaging surface and local-file fetch transport need adaptation.
class BrowserWorker {
  static instances = [];
  static nextMessage() {
    return new Promise(resolve => { BrowserWorker.notify = resolve; });
  }
  constructor(url) {
    this.terminated = false;
    BrowserWorker.instances.push(this);
    const bootstrap = `
      import { parentPort, workerData } from 'node:worker_threads';
      import { readFile } from 'node:fs/promises';
      globalThis.fetch = async url => ({ ok: true, json: async () => JSON.parse(await readFile(new URL(url))) });
      globalThis.self = { postMessage: data => parentPort.postMessage(data) };
      await import(workerData.url);
      parentPort.on('message', data => self.onmessage({ data }));
    `;
    this.worker = new NodeWorker(new URL(`data:text/javascript,${encodeURIComponent(bootstrap)}`), {
      workerData: { url: url.href },
    });
    this.worker.on("message", (data) => this.onmessage?.({ data }));
    this.worker.on("error", (error) => this.onerror?.(error));
    this.worker.on("messageerror", () => this.onmessageerror?.());
  }
  postMessage(data) {
    this.sent = data;
    this.worker.postMessage(data);
    BrowserWorker.notify?.(this);
    BrowserWorker.notify = null;
  }
  terminate() { this.terminated = true; this.worker.terminate(); }
}

const dataRoot = new URL("../../src/data/", import.meta.url);
async function fixture() {
  return {
    manifest: JSON.parse(await readFile(new URL("positions/small-inc/manifest.json", dataRoot))),
    templates: JSON.parse(await readFile(new URL("templates.json", dataRoot))).templates,
    baseUrl: new URL("positions/small-inc", dataRoot).href,
  };
}
const snapshot = { removed: new Set(), dynamic: new Map(), halfmoves: 0 };

function installWorker(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "Worker");
  Object.defineProperty(globalThis, "Worker", { value: BrowserWorker, configurable: true, writable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "Worker", original);
    else delete globalThis.Worker;
    for (const worker of BrowserWorker.instances) if (!worker.terminated) worker.terminate();
    BrowserWorker.instances.length = 0;
  });
}

test("the real worker produces the same Blob as text export and terminates", async (t) => {
  t.mock.method(globalThis, "fetch", async url => ({
    ok: true, json: async () => JSON.parse(await readFile(new URL(url))),
  }));
  installWorker(t);
  const store = await fixture();
  const expected = await positionClipboardText(store, snapshot);
  store.packedTemplates = JSON.parse(await readFile(new URL("viewer-templates.json",dataRoot)));
  Object.defineProperty(store,"templates",{get(){assert.fail("Packed export expanded the main-thread catalogue");}});
  const started = BrowserWorker.nextMessage();
  const pending = positionClipboardBlob(store, snapshot);
  const worker = await started;
  assert.equal(worker.terminated, false);
  assert.equal(worker.sent.templates, store.packedTemplates);
  const blob = await pending;
  assert.equal(blob.type, "text/plain");
  assert.equal(await blob.text(), expected);
  assert.equal(worker.terminated, true);
});

test("worker fetch errors reject and terminate instead of leaving copying pending", async (t) => {
  installWorker(t);
  const store = await fixture();
  store.baseUrl = new URL("missing", dataRoot).href;
  await assert.rejects(positionClipboardBlob(store, snapshot), /ENOENT/);
  assert.equal(BrowserWorker.instances.at(-1).terminated, true);
});

test("cancelling a clipboard operation stops its export worker", async (t) => {
  installWorker(t);
  const controller = new AbortController();
  const started = BrowserWorker.nextMessage();
  const pending = positionClipboardBlob(await fixture(), snapshot, controller.signal);
  await started;
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(BrowserWorker.instances.at(-1).terminated, true);
});

test("game worker exports the initial board and frozen moves, with capture, undo, and reset", async (t) => {
  installWorker(t);
  const pieces = [[0, 0, "queensW"], [0, 2, "pawnsB"], [10, 10, "queensB"]];
  const store = {
    manifest: { pieceCount: 3, fiftyMoveRule: true, bounds: { minX: -100, minY: -100, maxX: 100, maxY: 100 },
      chunks: { "0,0": { file: "unused.json" } }, lines: [], markers: {}, registerRays: {} },
    chunks: { "0,0": [[0, 0, 0, 0]] },
    templates: [{ width: 11, height: 11, pieces }], baseUrl: ".",
    staticPieceAt: async (x, y) => pieces.find(piece => piece[0] === x && piece[1] === y)?.[2] ?? null,
  };
  const game = new SparseGame(store);
  game.halfmoves = 7;
  const initial = await positionClipboardText(store, game.snapshot());
  for (const [from, to] of [[[0, 0], [0, 2]], [[10, 10], [10, -10]], [[0, 2], [-23, 2]]])
    assert.equal((await game.move(from, to)).ok, true);
  const current = await positionClipboardText(store, game.snapshot());
  assert.notEqual(current, initial);
  const before = game.snapshot();
  const started = BrowserWorker.nextMessage();
  const pending = gameClipboardBlob(store, game);
  assert.deepEqual(game.snapshot(), before, "Export must leave the live board alone");
  assert.equal(game.undo(), true);
  const worker = await started;
  assert.deepEqual(worker.sent.moves, [[[0, 0], [0, 2]], [[10, 10], [10, -10]], [[0, 2], [-23, 2]]]);
  const afterUndo = gameClipboardBlob(store, game);
  game.reset();
  assert.equal(await (await pending).text(), `${initial} 0,0>0,2|10,10>10,-10|0,2>-23,2`);
  assert.equal(await (await afterUndo).text(), `${initial} 0,0>0,2|10,10>10,-10`);
  assert.equal(await (await gameClipboardBlob(store, game)).text(), `${initial.replace("7/100", "0/100")} `);
  assert.ok(BrowserWorker.instances.every(worker => worker.terminated));
});

test("game copy rejects large positions before inspecting history or starting a worker", (t) => {
  installWorker(t);
  for (const pieceCount of [3_000_000, 3_000_001]) {
    assert.throws(() => gameClipboardBlob({ manifest: { pieceCount } }, {}), /below 3,000,000/);
    assert.equal(BrowserWorker.instances.length, 0);
  }
});

test("cancelling a game export before the worker starts skips its creation", async (t) => {
  installWorker(t);
  const controller = new AbortController();
  const store = await fixture();
  const pending = gameClipboardBlob(store, new SparseGame(store), controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(BrowserWorker.instances.length, 0);
});
