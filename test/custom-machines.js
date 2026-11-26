import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { Worker as NodeWorker } from "node:worker_threads";
import { createCustomPosition } from "../dist/custom-position.js";
import { buildCustomMachine, CUSTOM_STORAGE_KEY, readCustomMachines, saveCustomMachine, updateCustomMachine, deleteCustomMachine, machineDefinitionFromManifest, positionOptionLabel, validateMachine } from "../dist/custom-machines.js";
import { PositionStore } from "../dist/position-store.js";
import { SparseGame } from "../dist/game.js";
import { MachinePlayback, clockPawnPosition } from "../dist/machine-line.js";
import { machineSnapshot, instructionText, stateLabel } from "../dist/abstract-machine.js";
import { positionClipboardBlob, positionClipboardText } from "../dist/position-export.js";
import { createIncrementDemo } from "../dist/component-demo.js";
import { loadPieceLibrary } from "../src/build-chess-machines.js";
import { machineFromData } from "../src/machine-data.js";
import { StateMachineBuilder } from "../src/machine-builder.js";

const root = new URL("../", import.meta.url);
const json = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
const pieces = await json("dist/data/builder-pieces.json");
const example = { ...await json("data/machines/Simple INC.json"), fiftyMoveRule: true };
const storeFor = ({ manifest, templates, chunks }) => new PositionStore(manifest, templates, "./", chunks);

for (const [id, file, label, fiftyMoveRule] of [["small-inc", "Simple INC", "INC state", true], ["small-dec", "Simple JZDEC", "JZDEC state", true],
  ["small-white-io", "Simple WHITE_IO", "WHITE state", true], ["small-black-io", "Simple BLACK_IO", "BLACK state", true],
  ["four-state-machine", "Four state machine", "Four-state machine", false], ["four-state-machine-fifty", "Four state machine", "Four-state machine", true]]) {
  test(`browser-built ${id} exactly matches the bundled example geometry and chunks`, async () => {
    const definition = { ...await json(`data/machines/${file}.json`), fiftyMoveRule };
    const { manifest, templates, chunks } = await createCustomPosition(definition, "custom-test", pieces);
    const bundled = await json(`dist/data/positions/${id}/manifest.json`);
    const catalog = (await json("dist/data/positions.json")).positions.find((entry) => entry.id === id);
    assert.equal(catalog.label, label);
    assert.equal(bundled.label, label);
    assert.equal(catalog.fiftyMoveRule, fiftyMoveRule);
    assert.equal(bundled.fiftyMoveRule, fiftyMoveRule);
    assert.equal(Boolean(clockPawnPosition(bundled)), fiftyMoveRule);
    assert.equal(bundled.overview.components.some(([index]) => templates[index].source.startsWith("transitions/fifty_move_rule_gate")), fiftyMoveRule);
    assert.deepEqual(templates, (await json("dist/data/templates.json")).templates);
    const comparable = (value) => {
      const { id, label, machine, generation, chunks, stateNames, ...geometry } = value;
      geometry.markers = { ...geometry.markers, clockPawnStart: value.fiftyMoveRule ? clockPawnPosition(value) : null };
      return geometry;
    };
    assert.deepEqual(comparable(manifest), comparable(bundled));
    assert.deepEqual(Object.keys(chunks), Object.keys(bundled.chunks));
    for (const [key, metadata] of Object.entries(bundled.chunks)) {
      assert.deepEqual(chunks[key], await json(`dist/data/positions/${id}/${metadata.file}`));
    }
  });
}

test("named states, a non-first initial state, and all three register values survive relabeling", async () => {
  const definition = { ...example, start: "second", registers: [["0", 2], ["1", 7], ["2", 11]], states: [
    { name: "done", instruction: ["halt"] },
    { name: "second", instruction: ["increment", "2", ["done"]] },
  ] };
  for (const fiftyMoveRule of [false, true]) {
    const position = await createCustomPosition({ ...definition, fiftyMoveRule }, "custom-named", pieces);
    const game = new SparseGame(storeFor(position));
    assert.equal(position.manifest.fiftyMoveRule, fiftyMoveRule);
    assert.deepEqual(machineSnapshot(position.manifest).registers, [2, 7, 11]);
    assert.equal(stateLabel(position.manifest, position.manifest.startState), "second");
    assert.equal(instructionText(position.manifest, position.manifest.states[1][6]), "INC(R3, done)");
    const playback = await MachinePlayback.attach(game);
    for (let i = 0; i < 250 && !game.outcome; i++) {
      const result = await playback.next();
      assert.equal(result.ok, true, result.message);
    }
    assert.ok(game.outcome, "INC to HALT must finish");
    assert.deepEqual(machineSnapshot(position.manifest, game.history).registers, [2, 7, 12]);
  }
});

test("HALT-only positions build without path errors and play through king capture", async () => {
  for (const fiftyMoveRule of [false, true]) {
    const definition = { ...example, fiftyMoveRule, states: [{ name: "0", instruction: ["halt"] }] };
    const builder = new StateMachineBuilder(machineFromData(definition), await loadPieceLibrary(), { log() {} });
    builder.build({ fiftyMoveRule, debugMode: true });
    const position = await createCustomPosition(definition, "custom-halt", pieces);
    const game = new SparseGame(storeFor(position));
    const playback = await MachinePlayback.attach(game);
    for (let i = 0; i < 100 && !game.outcome; i++) {
      const result = await playback.next();
      assert.equal(result.ok, true, result.message);
    }
    assert.ok(game.outcome, "HALT must capture the king");
  }
});

test("invalid machine definitions fail before construction", () => {
  for (const change of [
    { name: " " }, { start: "missing" }, { fiftyMoveRule: "false" }, { states: [] },
    { states: [...example.states, ...example.states] },
    { states: [{ name: "0", instruction: ["unknown"] }] },
    { states: [{ name: "0", instruction: ["increment", "3", ["0"]] }] },
    { states: [{ name: "0", instruction: ["increment", "0", ["missing"]] }] },
    { states: [{ name: "0", instruction: ["jump if zero & decrement", "0", ["0"]] }] },
    { states: [{ name: "0", instruction: ["readblack", "0", ["0"]] }] },
    ...[-1, 0.5, Infinity, NaN, 1e15, "1"].map((value) => ({ registers: [["0", value], ["1", 0], ["2", 0]] })),
  ]) assert.throws(() => validateMachine({ ...example, ...change }));
});

test("browser persistence reloads definitions and reports quota/corruption failures", () => {
  const saved = new Map();
  const storage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  saveCustomMachine(storage, { id: "custom-one", definition: example });
  saveCustomMachine(storage, { id: "custom-two", definition: { ...example, name: "Another" } });
  assert.equal(readCustomMachines(storage).length, 2);
  assert.deepEqual(readCustomMachines(storage)[0].definition, validateMachine(example));
  assert.deepEqual([...saved.keys()], [CUSTOM_STORAGE_KEY]);
  const before = storage.getItem(CUSTOM_STORAGE_KEY);
  assert.throws(() => saveCustomMachine({ ...storage, setItem() { throw new Error("Quota exceeded"); } },
    { id: "custom-three", definition: example }), /Quota exceeded/);
  assert.equal(storage.getItem(CUSTOM_STORAGE_KEY), before);
  saved.set(CUSTOM_STORAGE_KEY, "not json");
  assert.throws(() => readCustomMachines(storage));
});

test("every example can be copied with the same instructions, start state, registers, and rule", async () => {
  const { positions } = await json("dist/data/positions.json");
  for (const position of positions) {
    const manifest = await json(`dist/data/positions/${position.id}/manifest.json`);
    const before = JSON.stringify(manifest);
    const definition = machineDefinitionFromManifest(manifest);
    const [states, start, values] = StateMachineBuilder.relabelMachine(machineFromData(definition));
    assert.deepEqual(states, manifest.states.map((state) => state[6]), position.id);
    assert.equal(start, manifest.startState, position.id);
    assert.deepEqual(values, machineSnapshot(manifest).registers, position.id);
    assert.equal(definition.fiftyMoveRule, manifest.fiftyMoveRule, position.id);
    assert.equal(position.fiftyMoveRule, manifest.fiftyMoveRule, `${position.id} dropdown rule indicator`);
    assert.equal(JSON.stringify(manifest), before, "Copying must not change an example");
  }
});

test("editing replaces a custom definition; copying and deleting keep the source and other positions intact", () => {
  const saved = new Map();
  const storage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  saveCustomMachine(storage, { id: "custom-source", definition: example });
  saveCustomMachine(storage, { id: "custom-copy", definition: example });
  const edited = { ...example, name: "Edited copy", fiftyMoveRule: false, registers: [["0", 3], ["1", 4], ["2", 5]] };
  updateCustomMachine(storage, { id: "custom-copy", definition: edited });
  const records = readCustomMachines(storage);
  assert.equal(records.length, 2, "An edit must not append a duplicate");
  assert.deepEqual(records[0].definition, validateMachine(example));
  assert.deepEqual(records[1].definition, validateMachine(edited));
  deleteCustomMachine(storage, "custom-copy");
  assert.deepEqual(readCustomMachines(storage), [records[0]]);
  const before = storage.getItem(CUSTOM_STORAGE_KEY);
  assert.throws(() => updateCustomMachine(storage, { id: "small-inc", definition: edited }), /no longer exists/);
  assert.throws(() => deleteCustomMachine(storage, "small-inc"), /Only saved custom/);
  assert.throws(() => updateCustomMachine(storage, { id: "custom-copy", definition: edited }), /no longer exists/);
  assert.equal(storage.getItem(CUSTOM_STORAGE_KEY), before);
});

test("failed edits and deletions leave browser storage untouched", () => {
  const saved = new Map();
  const storage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  saveCustomMachine(storage, { id: "custom-original", definition: example });
  const before = storage.getItem(CUSTOM_STORAGE_KEY);
  const unavailable = { ...storage, setItem() { throw new Error("Storage unavailable"); } };
  assert.throws(() => updateCustomMachine(unavailable, { id: "custom-original", definition: { ...example, name: "Changed" } }), /Storage unavailable/);
  assert.throws(() => deleteCustomMachine(unavailable, "custom-original"), /Storage unavailable/);
  assert.throws(() => updateCustomMachine(storage, { id: "custom-original", definition: { ...example, start: "missing" } }), /initial state/);
  assert.equal(storage.getItem(CUSTOM_STORAGE_KEY), before);
});

test("copied custom state names and initial values survive a second build", async () => {
  const definition = { ...example, name: "Named program", start: "Start here", fiftyMoveRule: false,
    registers: [["0", 3], ["1", 2], ["2", 1]], states: [
      { name: "Start here", instruction: ["increment", "1", ["Finished"]] },
      { name: "Finished", instruction: ["halt"] },
    ] };
  const original = await createCustomPosition(definition, "custom-original", pieces);
  const copy = await createCustomPosition(machineDefinitionFromManifest(original.manifest), "custom-copy", pieces);
  assert.deepEqual(copy.manifest.states, original.manifest.states);
  assert.deepEqual(copy.manifest.stateNames, original.manifest.stateNames);
  assert.deepEqual(copy.manifest.markers, original.manifest.markers);
  assert.deepEqual(machineSnapshot(copy.manifest).registers, [3, 2, 1]);
  assert.equal(copy.manifest.startState, original.manifest.startState);
});

test("dropdown labels explicitly distinguish both 50-move rule settings", () => {
  assert.match(positionOptionLabel("My machine", true), /✓ 50 on.*My machine/);
  assert.match(positionOptionLabel("My machine", false), /50 off.*My machine/);
});

test("local chunks remain available after eviction, without any fetch", async (t) => {
  const store = storeFor(await createCustomPosition(example, "custom-cache", pieces));
  t.mock.method(globalThis, "fetch", () => { throw new Error("Local positions must not fetch chunks"); });
  const key = Object.keys(store.manifest.chunks)[0];
  const first = await store.loadChunk(key);
  store.maxCachedChunks = 0; store.evict();
  assert.equal(store.chunkCache.size, 0);
  assert.deepEqual(await store.loadChunk(key), first);
  assert.equal(await store.staticPieceAt(...store.manifest.markers.whiteQueenStart), "queensW");
});

test("instruction demos can traverse local custom geometry without fetching example chunks", async (t) => {
  const store = storeFor(await createCustomPosition(example, "custom-demo", pieces));
  const before = machineSnapshot(store.manifest);
  t.mock.method(globalThis, "fetch", () => { throw new Error("Custom demos must not fetch chunks"); });
  const { game, playback } = await createIncrementDemo(store);
  while (!playback.complete) {
    const result = await playback.next();
    assert.equal(result.ok, true, result.message);
  }
  assert.equal(machineSnapshot(game.store.manifest, game.history).registers[0], 1);
  assert.deepEqual(machineSnapshot(store.manifest), before);
});

function installWorker(t) {
  const instances = [];
  class BrowserWorker {
    constructor(url) {
      instances.push(this);
      const bootstrap = `
        import { parentPort, workerData } from 'node:worker_threads';
        import { readFile } from 'node:fs/promises';
        globalThis.fetch = async url => ({ ok: true, json: async () => JSON.parse(await readFile(new URL(url))) });
        globalThis.self = { postMessage: data => parentPort.postMessage(data) };
        await import(workerData.url);
        parentPort.on('message', data => self.onmessage({ data }));
      `;
      this.worker = new NodeWorker(new URL(`data:text/javascript,${encodeURIComponent(bootstrap)}`), { workerData: { url: url.href } });
      this.worker.on("message", (data) => this.onmessage?.({ data }));
      this.worker.on("error", (error) => this.onerror?.(error));
    }
    postMessage(data) { this.worker.postMessage(data); }
    terminate() { this.terminated = true; this.worker.terminate(); }
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, "Worker");
  Object.defineProperty(globalThis, "Worker", { configurable: true, value: BrowserWorker });
  t.after(() => {
    instances.forEach((worker) => worker.terminate());
    if (previous) Object.defineProperty(globalThis, "Worker", previous); else delete globalThis.Worker;
  });
  return instances;
}

test("real build and clipboard workers round-trip a local position and terminate", async (t) => {
  const instances = installWorker(t);
  const position = await buildCustomMachine(example, "custom-worker");
  assert.equal(instances[0].terminated, true);
  const store = storeFor(position);
  const snapshot = new SparseGame(store).snapshot();
  const result = await positionClipboardBlob(store, snapshot);
  assert.equal(await result.text(), await positionClipboardText(store, snapshot));
  assert.ok(instances.every(({ terminated }) => terminated));
});

test("cancelling construction terminates the worker without producing a position", async (t) => {
  const instances = installWorker(t);
  const controller = new AbortController();
  const pending = buildCustomMachine(example, "custom-cancel", controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(instances[0].terminated, true);
});

test("packaged browser builder stays synchronized with its canonical source", async () => {
  // Git can check these copies out with different Windows/Unix line endings.
  // Ignore only CRLF versus LF; every other source difference must still fail.
  const normalizeNewlines = (source) => source.replace(/\r\n/g, "\n");
  for (const name of ["state", "chess-ray", "machine-pieces", "minsky-machine", "machine-data", "machine-builder", "web-position"]) {
    assert.equal(normalizeNewlines(await readFile(new URL(`dist/builder/${name}.js`, root), "utf8")), normalizeNewlines(await readFile(new URL(`src/${name}.js`, root), "utf8")),
      `${name}: run npm run web:builder after changing the builder`);
  }
});
