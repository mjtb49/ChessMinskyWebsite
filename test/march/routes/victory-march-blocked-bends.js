import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {SparseGame,historicalOccupancyFollows,readHistoricalPosition} from "../../../src/chess/game.js";
import {marchHistoryFailure} from "../../../src/march/victory-march-history.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {presetStore} from "../../helpers/march-replay.js";

test("the Simulator reuses blocked rays and compact history across repeated bishop locks", async t => {
  const store = await presetStore("game-simulator");
  const game = new SparseGame(store);
  const playback = await MachinePlayback.attach(game, {requireWhiteInput: true});
  for (let ply = 0; ply < 91; ply++) {
    if (playback.needsWhiteInput) assert.ok(playback.confirmWhiteInput(1).ok);
    const step = await playback.next();
    assert.ok(step.ok, step.message);
  }

  // The ply-16,005 fork occurs in a later copy of this diagonal turn.
  // The stock main line reaches the same local setup for the first time at 91.
  const world = ([x, y]) => [66065 + x, 272 + y];
  assert.deepEqual(game.history.at(-1).to, world([29, 15]));
  const move = async (from, to) => {
    const result = await game.move(from, to);
    assert.ok(result.ok, result.message);
  };
  await move([-175, -364054], [-173, -364054]);

  const kings = [[25, 19], [25, 18]];
  const release = [
    [[29, 15], [24, 10]], [[24, 10], [26, 12]], [[24, 9], [24, 10]],
    [[24, 8], [24, 9]], [[24, 7], [24, 8]], [[23, 6], [24, 7]],
  ];
  for (const [i, [from, to]] of release.entries()) {
    await move(world(from), world(to));
    await move(kings[i % 2], kings[(i + 1) % 2]);
  }

  const white = new WhiteStrategy(store);
  t.after(() => white.dispose());
  const segment = store.firstOccupiedOnSegment;
  let longSegments = 0;
  const firstLegProbe = t.mock.method(store, "firstOccupiedOnSegment", function(from, to, ...args) {
    if (Math.max(Math.abs(from[0] - to[0]), Math.abs(from[1] - to[1])) > 256) {
      assert.ok(++longSegments <= 512, "Probed distant legs behind an obstructed first leg");
    }
    return segment.call(this, from, to, ...args);
  });

  for (const [i, rank] of [5, 4].entries()) {
    longSegments = 0;
    const reply = await white.propose(game);
    assert.ok(reply.ok, reply.reason);
    assert.equal(reply.marchStage, "shift-vacancy");
    assert.deepEqual([reply.from, reply.to], [world([23, rank]), world([23, rank + 1])]);
    assert.ok((await white.play(game, reply)).ok);
    await move(kings[i % 2], kings[(i + 1) % 2]);
  }
  firstLegProbe.mock.restore();

  // With the turn open, many candidate lock waypoints share a blocked ray
  // from a reachable bend. Replay the physical White plies and Black king
  // waits that led to the first long horizontal approach.
  const approachFile = new URL("../../fixtures/simulator-diagonal-turn-lock-approach.txt", import.meta.url);
  const whiteMoves = (await readFile(approachFile, "utf8")).trim().split(/\s+/);
  for (const [i, coordinates] of whiteMoves.entries()) {
    const [from, to] = coordinates.split(">").map(square => square.split(",").map(Number));
    await move(from, to);
    await move(kings[i % 2], kings[(i + 1) % 2]);
  }
  assert.equal(game.history.length, 172);
  const distantRays = new Map();
  const secondLegProbe = t.mock.method(store, "firstOccupiedOnSegment", function(from, to, ...args) {
    const dx = to[0] - from[0], dy = to[1] - from[1];
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 256) {
      const key = [from[0], from[1], Math.sign(dx), Math.sign(dy)].join(",");
      const count = (distantRays.get(key) ?? 0) + 1;
      assert.ok(count <= 64, `Repeated distant probes from the same bend and direction: ${key}`);
      distantRays.set(key, count);
    }
    return segment.call(this, from, to, ...args);
  });
  const approach = await white.propose(game);
  assert.ok(approach.ok, approach.reason);
  assert.equal(approach.marchStage, "bishop-lock");
  assert.deepEqual([approach.from, approach.to], [[66019, 78], [65989, 48]]);
  secondLegProbe.mock.restore();

  // Eight copies of the same seven physical White moves reach ply 284.
  // The actual changes are now large enough to have compact Undo positions.
  const lockSteps = [[-30,-30], [-98,0], [-2,0], [-28,28], [-58,0], [-2,0], [-2,2]];
  let queen = approach.from;
  for (let i = 0; i < 8 * lockSteps.length; i++) {
    const [dx, dy] = lockSteps[i % lockSteps.length];
    const to = [queen[0] + dx, queen[1] + dy];
    await move(queen, to);
    await move(kings[i % 2], kings[(i + 1) % 2]);
    queen = to;
  }
  const [earlier, later] = game.history.slice(-4, -2);
  assert.ok(historicalOccupancyFollows(earlier, later));
  assert.equal(await marchHistoryFailure(game, await victoryMarchState(game)), null);
  assert.ok(historicalOccupancyFollows(earlier, later), "Internal march replay exposed a public Undo board");
  earlier.before.dynamic.set("0,0", "queensW");
  assert.ok(!historicalOccupancyFollows(earlier, later));
  assert.equal(readHistoricalPosition(earlier).dynamic.get("0,0"), "queensW");
});
