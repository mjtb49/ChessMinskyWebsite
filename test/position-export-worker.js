import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Worker as NodeWorker } from "node:worker_threads";
import test from "node:test";
import { positionClipboardBlob, positionClipboardText } from "../dist/position-export.js";

// Run the real browser worker module on a separate Node thread. Only the small
// browser messaging surface and local-file fetch transport need adaptation.
class BrowserWorker {
  static instances = [];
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
  postMessage(data) { this.worker.postMessage(data); }
  terminate() { this.terminated = true; this.worker.terminate(); }
}

const dataRoot = new URL("../dist/data/", import.meta.url);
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
  const pending = positionClipboardBlob(store, snapshot);
  const worker = BrowserWorker.instances.at(-1);
  assert.equal(worker.terminated, false);
  const blob = await pending;
  assert.equal(blob.type, "text/plain");
  assert.equal(await blob.text(), await positionClipboardText(store, snapshot));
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
  const pending = positionClipboardBlob(await fixture(), snapshot, controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(BrowserWorker.instances.at(-1).terminated, true);
});
