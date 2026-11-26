import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { PositionStore } from "../../src/chess/position-store.js";
import { SparseGame } from "../../src/chess/game.js";
import { ComponentPlayback } from "../../src/playback/component-lines.js";
import { createIncrementDemo } from "../../src/playback/component-demo.js";
import { incrementLines, registerDestination } from "../../src/playback/inc-line.js";
import { machineSnapshot, registerGuidesFor } from "../../src/playback/abstract-machine.js";

const { templates } = JSON.parse(await readFile(new URL("../../src/data/templates.json", import.meta.url)));

async function source(t, id = "small-inc") {
  const root = new URL(`../../src/data/positions/${id}/`, import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("manifest.json", root)));
  const fetched = new Set();
  t.mock.method(globalThis, "fetch", async (url) => {
    fetched.add(url);
    return { ok: true, json: async () => JSON.parse(await readFile(new URL(url))) };
  });
  return { store: new PositionStore(manifest, templates, root.href.replace(/\/$/, "")), fetched };
}

async function run(playback) {
  const phases = [];
  while (!playback.complete) {
    const choice = playback.choices[0];
    phases.push(choice.edge.phase);
    const result = await playback.next();
    assert.equal(result.ok, true, `${playback.steps}: ${result.message}; ${JSON.stringify(choice)}`);
    assert.equal(playback.paused, null);
  }
  return phases;
}

async function restored(demo) {
  for (const [name, actor] of Object.entries(demo.playback.instance.line.actors)) {
    if (!actor.external) assert.equal(await demo.game.pieceAt(...demo.playback.instance.square(actor.start)), actor.piece, name);
  }
  const external = Object.entries(demo.playback.instance.line.actors).filter(([, actor]) => actor.external).map(([name]) => name);
  const exempt = new Set(external.flatMap((name) => [demo.playback.initialActors[name].join(","), demo.playback.actors[name].join(",")]));
  for (const key of new Set([...demo.game.removed, ...demo.game.dynamic.keys()])) {
    if (!exempt.has(key)) {
      const point = key.split(",").map(Number);
      assert.equal(await demo.game.pieceAt(...point), await demo.store.staticPieceAt(...point), `Local piece not restored at ${key}`);
    }
  }
}

test("INC traverses its gates and clock delays, increments once, and restores the position", async (t) => {
  const { store } = await source(t);
  const demo = await createIncrementDemo(store);
  const initial = machineSnapshot(demo.store.manifest);
  const phases = await run(demo.playback);
  const final = machineSnapshot(demo.store.manifest, demo.game.history);
  assert.deepEqual(final.registers, [initial.registers[0] + 1, ...initial.registers.slice(1)]);
  assert.deepEqual(final.positions.slice(2), initial.positions.slice(2));
  assert.equal(final.stateIndex, 0, "The transition has not occurred yet");
  assert.deepEqual(demo.playback.actors.stateQueen, demo.playback.instance.square("exit-upper-2"));
  assert.equal(demo.playback.steps, 76);
  assert.equal(phases.filter((phase) => phase === "50-move rule clock delay gate set").length, 24);
  assert.equal(demo.game.turn, "W");
  assert.equal(demo.game.halfmoves, 76);
  assert.equal(demo.game.history.every((move) => !move.captured), true);
  await restored(demo);
  const route = demo.game.history.filter((move) => move.piece === "queensB");
  assert.equal(route.length, 4);
  let from = initial.positions[1];
  for (const [index, type] of ["B", "C", "A", "R"].entries()) {
    const to = registerDestination(demo.playback.instance, from, type);
    assert.deepEqual(route[index].from, from); assert.deepEqual(route[index].to, to); from = to;
  }
  assert.equal((await demo.playback.next()).ok, false);
});

test("INC Previous reverses the whole traversal including register updates, and Reset uses sandbox entry", async (t) => {
  const { store } = await source(t);
  const demo = await createIncrementDemo(store, null, [37, 8, 9]);
  const initial = demo.game.snapshot();
  await run(demo.playback);
  for (let i = demo.playback.steps - 1; i >= 0; i--) { assert.equal(demo.playback.previous(), true); assert.equal(demo.playback.steps, i); }
  assert.deepEqual(demo.game.snapshot(), initial);
  assert.deepEqual(machineSnapshot(demo.store.manifest, demo.game.history).registers, [37, 8, 9]);
  await demo.playback.next(); demo.game.reset(); demo.playback.sync();
  assert.deepEqual(demo.game.snapshot(), initial);
  assert.equal(await demo.game.pieceAt(...demo.store.manifest.markers.whiteQueenStart), "queensW");
});

test("the Universal Minsky Machine plays INC for all three registers and extremely large inputs", async (t) => {
  const { store, fetched } = await source(t, "universal");
  const candidates = incrementLines(store.manifest, templates);
  for (const index of [0, 1, 2]) {
    const candidate = candidates.find(({ line }) => line.registerIndex === index);
    assert.ok(candidate);
    for (const values of [[0,0,0], [117_623_871, 23, 31]]) {
      const demo = await createIncrementDemo(store, candidate.state[0], values);
      assert.ok(demo.store.chunkCache.size < Object.keys(store.manifest.chunks).length / 2);
      const before = machineSnapshot(demo.store.manifest);
      await run(demo.playback);
      const after = machineSnapshot(demo.store.manifest, demo.game.history);
      const expected = [...values]; expected[index]++;
      assert.deepEqual(after.registers, expected);
      const guide = registerGuidesFor(demo.store.manifest)[index];
      assert.deepEqual(after.positions[index + 1], before.positions[index + 1].map((value, axis) => value + guide.spacing * guide.ray[axis + 2]));
      await restored(demo);
      assert.ok(demo.store.chunkCache.size <= demo.store.maxCachedChunks);
    }
  }
  assert.ok(fetched.size < Object.keys(store.manifest.chunks).length, "Six traversals load only part of the Universal Minsky Machine board");
});

test("the Halting Game Simulator's INC traversal uses sparse geometry", async (t) => {
  const { store } = await source(t, "game-simulator");
  const demo = await createIncrementDemo(store);
  const before = machineSnapshot(demo.store.manifest);
  await run(demo.playback);
  const expected = [...before.registers]; expected[demo.playback.instance.line.registerIndex]++;
  assert.deepEqual(machineSnapshot(demo.store.manifest, demo.game.history).registers, expected);
  await restored(demo);
  assert.ok(demo.store.chunkCache.size < Object.keys(store.manifest.chunks).length / 2);
});

test("sandbox creation and playback do not change live position, history, templates, or starting markers", async (t) => {
  const { store } = await source(t);
  const live = new SparseGame(store), snapshot = live.snapshot(), history = [...live.history];
  const markers = structuredClone(store.manifest.markers);
  const pieces = templates.map((template) => template.pieces);
  const demo = await createIncrementDemo(store, 0, [42, 7, 8]);
  await run(demo.playback);
  assert.deepEqual(live.snapshot(), snapshot); assert.deepEqual(live.history, history);
  assert.deepEqual(store.manifest.markers, markers);
  templates.forEach((template, index) => assert.equal(template.pieces, pieces[index]));
  assert.notEqual(demo.store.chunkCache, store.chunkCache);
  for (const [index, point] of [markers.whiteQueenStart, ...markers.registerQueens].entries()) {
    assert.equal(await live.pieceAt(...point), index ? "queensB" : "queensW");
  }
});

test("manual INC main-line moves and deviations reconcile with playback", async (t) => {
  const { store } = await source(t);
  const demo = await createIncrementDemo(store);
  for (let i = 0; i < 10; i++) {
    const choice = demo.playback.choices[0];
    assert.equal((await demo.game.move(choice.from, choice.to)).ok, true);
    demo.playback.sync();
  }
  assert.equal(demo.playback.steps, 10);
  const from = demo.playback.actors.stateQueen;
  assert.equal((await demo.game.move(from, [from[0],from[1]-1])).ok, true);
  demo.playback.sync(); assert.match(demo.playback.paused, /outside the recorded/);
  assert.equal(demo.playback.previous(), true);
  assert.equal(demo.playback.paused, null);
  await run(demo.playback);
});

test("INC entry rejects incompatible queens, changed components, and invalid values without writes", async (t) => {
  const { store } = await source(t);
  for (const issue of ["actor", "changed", "diagonal"]) {
    const demo = await createIncrementDemo(store), instance = demo.playback.instance;
    const actors = structuredClone(demo.playback.initialActors);
    if (issue === "actor") actors.registerQueen = demo.store.manifest.markers.registerQueens[1];
    if (issue === "changed") demo.game.removed.add(instance.square("entry-upper-beta").join(","));
    if (issue === "diagonal") {
      const point = [...actors.registerQueen]; point[0]--;
      demo.game.dynamic.set(point.join(","), "queensB"); actors.registerQueen = point;
    }
    const before = demo.game.snapshot();
    await assert.rejects(ComponentPlayback.attach(demo.game, instance, actors));
    assert.deepEqual(demo.game.snapshot(), before);
  }
  for (const value of [-1, .5, Number.MAX_SAFE_INTEGER]) {
    await assert.rejects(createIncrementDemo(store, 0, [value,0,0]));
  }
});

test("INC discovery is cached and never fetches chunks; delay-free variants remain valid", async (t) => {
  const { store } = await source(t);
  t.mock.method(globalThis, "fetch", () => { throw new Error("Discovery must use only linear metadata."); });
  const candidates = incrementLines(store.manifest, templates);
  assert.equal(incrementLines(store.manifest, templates), candidates);
  const noDelays = { ...store.manifest, overview: { ...store.manifest.overview,
    components: store.manifest.overview.components.filter(([index]) => templates[index].source !== "state_blocks/gate_bottom_to_top.txt") } };
  assert.equal(incrementLines(noDelays, templates)[0].line.sequenceLength, 52);
});

test("a real machine without the fifty-move construction traverses INC without delay gates or draws", async (t) => {
  const { store } = await source(t, "collatz-false");
  const demo = await createIncrementDemo(store);
  assert.equal(demo.store.manifest.fiftyMoveRule, false);
  assert.equal(demo.playback.instance.line.sequenceLength, 52);
  const before = machineSnapshot(demo.store.manifest);
  await run(demo.playback);
  const expected = [...before.registers]; expected[demo.playback.instance.line.registerIndex]++;
  assert.deepEqual(machineSnapshot(demo.store.manifest, demo.game.history).registers, expected);
  assert.equal(demo.game.outcome, null);
  await restored(demo);
});

test("exact register intersection math preserves every within-value R1 residue", async (t) => {
  const { store } = await source(t);
  const instance = incrementLines(store.manifest, templates)[0];
  const guide = registerGuidesFor(store.manifest)[0];
  for (let residue = 0; residue < guide.spacing; residue++) {
    const initial = guide.base.map((coordinate, axis) => coordinate + (117_623_871 * guide.spacing + residue) * guide.ray[axis + 2]);
    let final = initial;
    for (const type of ["B", "C", "A", "R"]) final = registerDestination(instance, final, type);
    assert.deepEqual(final, initial.map((coordinate, axis) => coordinate + guide.spacing * guide.ray[axis + 2]));
  }
});

test("every recorded INC gate reply newly guards a pawn threatened by the state queen", async (t) => {
  const { store } = await source(t);
  const demo = await createIncrementDemo(store);
  let replies = 0;
  while (!demo.playback.complete) {
    const move = demo.playback.choices[0];
    assert.equal((await demo.playback.next()).ok, true);
    if (move.edge.actor !== "stateQueen" || !/-[12]$/.test(move.edge.to)) continue;
    const reply = demo.playback.choices[0];
    assert.equal(reply.piece, "bishopsB");
    let guarded = false;
    for (const dx of [-1,1]) for (const dy of [-1,1]) for (let distance = 1; distance <= 12; distance++) {
      const pawn = [move.to[0]+dx*distance, move.to[1]+dy*distance];
      const bx = pawn[0]-reply.to[0], by = pawn[1]-reply.to[1];
      if (Math.abs(bx) !== Math.abs(by) || !bx) continue;
      if (await demo.game.pieceAt(...pawn) !== "pawnsB") continue;
      if (!await demo.game.validatePattern("queensW", move.to, pawn, "pawnsB")) continue;
      if (!await demo.game.validatePattern("bishopsB", reply.to, pawn, "pawnsB")) continue;
      if (await demo.game.validatePattern("bishopsB", reply.from, pawn, "pawnsB")) continue;
      guarded = true;
    }
    assert.equal(guarded, true, `${move.edge.to}: bishop reply must newly defend a threatened pawn`);
    replies++;
  }
  assert.equal(replies, 34);
});
