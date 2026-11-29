import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { createGateDemo, demoQueenPosition } from "../../src/playback/component-demo.js";
import { bindComponentLine, componentLineBindings, ComponentPlayback, linesForComponents } from "../../src/playback/component-lines.js";
import { PositionStore } from "../../src/chess/position-store.js";
import { SparseGame } from "../../src/chess/game.js";

const { templates } = JSON.parse(await readFile(new URL("../../src/data/templates.json", import.meta.url)));

test("local gate bindings run in both offsets and very distant translated instances without fetching", async (t) => {
  t.mock.method(globalThis, "fetch", () => { throw new Error("A gate demo must not fetch machine chunks."); });
  for (const binding of componentLineBindings.filter(({ line }) => line.id === "ordinary-downward-gate")) {
    for (const origin of [[0, 0], [117_623_871, -117_623_871], [-16385, 16380]]) {
      const { game, store, playback } = await createGateDemo(templates, binding, origin);
      const expectedQueen = playback.instance.square("2");
      const bishopStart = playback.instance.square("beta");
      for (let index = 0; index < 4; index++) assert.equal((await playback.next()).ok, true);
      assert.equal(playback.complete, true);
      assert.equal(game.turn, "W");
      assert.equal(game.halfmoves, 4);
      assert.equal(await game.pieceAt(...expectedQueen), "queensW");
      assert.equal(await game.pieceAt(...bishopStart), "bishopsB");
      assert.equal(await game.pieceAt(...playback.instance.square("alpha")), null);
      // The only final local change is the mobile state queen.
      for (const key of new Set([...game.removed, ...game.dynamic.keys()])) {
        const point = key.split(",").map(Number);
        if (point.join(",") === expectedQueen.join(",") || point.join(",") === store.manifest.markers.whiteQueenStart.join(",")) continue;
        assert.equal(await game.pieceAt(...point), await store.staticPieceAt(...point));
      }
      assert.equal((await playback.next()).ok, false);
      assert.equal(game.history.length, 4);
    }
  }
});

test("Previous restores actors, turn, clock, sparse state, and cursor, and supports replay", async () => {
  const { game, playback } = await createGateDemo(templates);
  const initial = game.snapshot();
  for (let i = 0; i < 4; i++) await playback.next();
  for (let i = 3; i >= 0; i--) {
    assert.equal(playback.previous(), true);
    assert.equal(playback.steps, i);
    assert.equal(game.halfmoves, i);
    assert.equal(game.history.length, i);
  }
  assert.deepEqual(game.snapshot(), initial);
  assert.equal(playback.node, "enter");
  assert.equal(playback.previous(), false);
  assert.equal((await playback.next()).ok, true);
});

test("manual main-line moves and ordinary Undo synchronize with the variation cursor", async () => {
  const { game, playback } = await createGateDemo(templates);
  let move = playback.choices[0];
  assert.equal((await game.move(move.from, move.to)).ok, true);
  playback.sync();
  assert.equal(playback.node, "defend-right");
  assert.equal(playback.steps, 1);
  assert.equal(playback.paused, null);
  game.undo(); playback.sync();
  assert.equal(playback.node, "enter");
  move = playback.choices[0];
  await game.move(move.from, move.to); playback.sync();
  assert.equal((await playback.next()).ok, true);
  assert.equal(playback.steps, 2);
});

test("a legal deviation stops playback without rejecting the game move, and Previous resumes", async () => {
  const { game, playback } = await createGateDemo(templates);
  const from = playback.actors.stateQueen;
  const to = [from[0], from[1] - 1];
  assert.equal((await game.move(from, to)).ok, true);
  playback.sync();
  assert.match(playback.paused, /outside the recorded/);
  assert.equal((await playback.next()).ok, false);
  assert.equal(playback.previous(), true, "Previous explicitly undoes the unrecorded move");
  assert.equal(game.history.length, 0);
  assert.equal(playback.paused, null);
  assert.equal((await playback.next()).ok, true);
});

test("attachment rejects wrong turn, wrong actor, changed gate, and blocked entry without mutations", async () => {
  for (const problem of ["turn", "queen", "bishop", "changed", "blocked", "outcome"]) {
    const { game, playback } = await createGateDemo(templates);
    const instance = playback.instance;
    let queen = game.store.manifest.markers.whiteQueenStart;
    if (problem === "turn") game.turn = "B";
    if (problem === "queen") queen = instance.square("2");
    if (problem === "bishop") game.removed.add(instance.square("beta").join(","));
    if (problem === "changed") game.removed.add(instance.square("beta").map((n, i) => n + (i ? -1 : 0)).join(","));
    if (problem === "blocked") game.dynamic.set([queen[0], queen[1] - 1].join(","), "pawnsB");
    if (problem === "outcome") game.outcome = { result: "draw", reason: "fifty-move" };
    const before = game.snapshot();
    await assert.rejects(ComponentPlayback.attach(game, instance, { stateQueen: queen }));
    assert.deepEqual(game.snapshot(), before);
    assert.equal(game.history.length, 0);
  }
});

test("repeated synchronization reuses a matched gate prefix and recognizes a replacement at the same ply", async t => {
  const {game,playback} = await createGateDemo(templates);
  for(let step=0;step<3;step++)assert.ok((await playback.next()).ok);
  const before = playback.actors.stateQueen;
  const resolve = t.mock.method(playback,"resolve");
  for(let frame=0;frame<5;frame++){playback.sync(); assert.equal(playback.complete,false);}
  assert.equal(resolve.mock.callCount(),0);
  const move = playback.choices[0];
  assert.ok((await game.move(move.from,move.to)).ok);
  const priorCalls = resolve.mock.callCount();
  playback.sync();
  assert.equal(resolve.mock.callCount(),priorCalls+1);
  assert.ok(playback.complete);
  game.undo();
  const earlier=game.history.at(-1);game.undo();
  assert.deepEqual(earlier.to,before);
  const elsewhere=[earlier.from[0],earlier.from[1]-10];
  assert.ok(game.recordedMove(earlier.from,elsewhere,earlier.piece).ok);
  playback.sync();
  assert.equal(playback.deviation.move,game.history.at(-1));
  assert.equal(playback.deviation.index,2);
  const checked = resolve.mock.callCount();
  playback.sync();
  assert.equal(resolve.mock.callCount(),checked);
  game.undo();
  assert.ok((await game.move(earlier.from,earlier.to)).ok);
  playback.sync();
  assert.equal(playback.paused,null);
  assert.deepEqual(playback.actors.stateQueen,before);
});

test("playback cannot rewind the game's history before attachment", async () => {
  const { game, playback } = await createGateDemo(templates);
  const from = playback.actors.stateQueen;
  const to = [from[0], from[1] - 1];
  await game.move(from, to);
  // The bishop in the other gate supplies a real preceding Black move.
  assert.equal((await game.move([58, 17], [62, 13])).ok, true);
  const session = await ComponentPlayback.attach(game, playback.instance, { stateQueen: to });
  assert.equal(session.previous(), false);
  await session.next();
  assert.equal(session.previous(), true);
  assert.equal(game.history.length, 2);
  assert.equal(session.previous(), false);
  game.undo(); session.sync();
  assert.match(session.paused, /before this line/);
});

test("instances are discovered only among supplied local components and use template sources, not ids", () => {
  const middle = templates.findIndex(({ source }) => source === componentLineBindings[0].source);
  const other = templates.findIndex(({ source }) => source === "state_caps/halt_state_bottom.txt");
  const components = [[7, middle, 100000000, -100000000], [8, other, 0, 0]];
  const lines = linesForComponents(components, templates);
  assert.equal(lines.length, 4);
  assert.notEqual(lines[0].key, lines[1].key);
  assert.deepEqual(lines[0].square("1"), [100000154, -99999983]);
  assert.equal(linesForComponents([], templates).length, 0);
  assert.throws(() => bindComponentLine(components[1], templates, componentLineBindings[0]), /does not match/);
});

test("a sandbox preserves a separate live game's full state and uses independent mutable containers", async () => {
  const live = await createGateDemo(templates);
  await live.playback.next();
  const before = live.game.snapshot();
  const history = [...live.game.history];
  const demo = await createGateDemo(templates);
  await demo.playback.next(); await demo.playback.next(); demo.playback.previous();
  assert.deepEqual(live.game.snapshot(), before);
  assert.deepEqual(live.game.history, history);
  assert.notEqual(live.game.dynamic, demo.game.dynamic);
  assert.notEqual(live.store.chunkCache, demo.store.chunkCache);
});

test("overlapping Next requests cannot execute the same half-move twice", async (t) => {
  const { game, playback } = await createGateDemo(templates);
  const original = game.move.bind(game);
  let release;
  const wait = new Promise((resolve) => { release = resolve; });
  t.mock.method(game, "move", async (...args) => { await wait; return original(...args); });
  const first = playback.next();
  const second = await playback.next();
  assert.equal(second.ok, false);
  release();
  assert.equal((await first).ok, true);
  assert.equal(game.history.length, 1);
});

test("an engine-rejected move leaves the tutorial and board unchanged", async () => {
  const { game, playback } = await createGateDemo(templates);
  const from = playback.actors.stateQueen;
  game.dynamic.set([from[0], from[1] - 1].join(","), "pawnsB");
  const before = game.snapshot();
  const result = await playback.next();
  assert.equal(result.ok, false);
  assert.equal(playback.steps, 0);
  assert.equal(playback.node, "enter");
  assert.deepEqual(game.snapshot(), before);
  assert.equal(game.history.length, 0);
});

test("the variation graph requires explicit selection when main-line choices branch", async () => {
  const { game, playback } = await createGateDemo(templates);
  const instance = playback.instance;
  const line = structuredClone(instance.line);
  line.nodes.enter.edges.push({ ...line.nodes.enter.edges[0], id: "equivalent-entry" });
  const session = await ComponentPlayback.attach(game, { ...instance, line }, playback.initialActors);
  assert.equal((await session.next()).ok, false);
  assert.equal(game.history.length, 0);
  assert.equal((await session.next("equivalent-entry")).ok, true);
  assert.equal(session.node, "defend-right");
});

test("recorded bishop replies guard the pawns threatened by the state queen", async () => {
  const { game, playback } = await createGateDemo(templates);
  const instance = playback.instance;
  const rightPawn = [instance.origin[0] + 19, instance.origin[1] + 14];
  const leftPawn = [instance.origin[0] + 11, instance.origin[1] + 14];
  assert.equal(await game.pieceAt(...rightPawn), "pawnsB");
  assert.equal(await game.pieceAt(...leftPawn), "pawnsB");
  assert.equal(await game.validatePattern("queensW", instance.square("1"), rightPawn, "pawnsB"), true);
  assert.equal(await game.validatePattern("bishopsB", instance.square("alpha"), rightPawn, "pawnsB"), true);
  assert.equal(await game.validatePattern("queensW", instance.square("2"), leftPawn, "pawnsB"), true);
  assert.equal(await game.validatePattern("bishopsB", instance.square("beta"), leftPawn, "pawnsB"), true);
});

for (const id of ["small-inc", "universal"]) {
  test(`${id} live-board entry fixture runs the gate without expanding the rest of the machine`, async (t) => {
    const root = new URL(`../../src/data/positions/${id}/`, import.meta.url);
    const manifest = JSON.parse(await readFile(new URL("manifest.json", root)));
    t.mock.method(globalThis, "fetch", async (url) => ({ ok: true, json: async () => JSON.parse(await readFile(new URL(url))) }));
    const store = new PositionStore(manifest, templates, root.href.replace(/\/$/, ""));
    const game = new SparseGame(store);
    const overview = manifest.overview.components.find(([template]) => templates[template].source === componentLineBindings[0].source);
    const instance = bindComponentLine([0, overview[0], overview[1], overview[2]], templates, componentLineBindings[0]);
    const queen = demoQueenPosition(instance);
    // Test-only entry setup on the real immutable machine, not a UI teleport.
    assert.equal(await game.pieceAt(...queen), null);
    game.removed.add(manifest.markers.whiteQueenStart.join(","));
    game.dynamic.set(queen.join(","), "queensW");
    const playback = await ComponentPlayback.attach(game, instance, { stateQueen: queen });
    for (let i = 0; i < 4; i++) assert.equal((await playback.next()).ok, true);
    assert.equal(playback.complete, true);
    assert.equal(await game.pieceAt(...instance.square("beta")), "bishopsB");
    for (const queen of manifest.markers.registerQueens) assert.equal(await game.pieceAt(...queen), "queensB");
    if (id === "universal") assert.ok(store.chunkCache.size < Object.keys(manifest.chunks).length / 2);
  });
}
