import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";

import { loadPieceLibrary } from "../../../tools/construction/build-chess-machines.js";
import { N, S, E, PipeMode, StateMachineBuilder } from "../../../src/construction/machine-builder.js";
import { MinskyMachine } from "../../../src/construction/minsky-machine.js";
import { loadMachine } from "../../../tools/construction/node-machine-data.js";
import { State } from "../../../src/construction/state.js";
import { positionManifest, templateCatalog } from "../../../src/construction/web-position.js";
import { PositionStore } from "../../../src/chess/position-store.js";

const library = await loadPieceLibrary();
const entranceTypes = new Set([
  ...library.TRANSITION_ENTRANCES.values(), ...library.TRANSITION_ENTRANCES_WHITE_IO.values(),
]);
const exitTypes = new Set([
  ...library.TRANSITION_EXITS.values(), ...library.TRANSITION_EXITS_WHITE_IO.values(),
]);
const gateTypes = new Set([library.FIFTY_MOVE_RULE, library.FIFTY_MOVE_RULE_START]);
const pointKey = (point) => point.join(",");
const lockPorts = (lock) => lock.getPathStarts("path", N).sort((a, b) => a[1] - b[1]);

// Incoming edges from earlier/later states exercise each of the four regular
// exit variants and each of the four White Input exit variants.
function allDoorVariantsMachine() {
  const inc = (next) => [State.INC, "0", [next]];
  const white = (next) => [State.WHITE_IO, "0", [next]];
  return new MinskyMachine(new Map([
    ["halt", [State.HALT]],
    ["early-r1", inc("r1")], ["early-r3", inc("r3")],
    ["early-w1", inc("w1")], ["early-w3", inc("w3")],
    ["r0", inc("halt")], ["r1", inc("halt")],
    ["r2", inc("halt")], ["r3", inc("halt")], ["late-r2", inc("r2")],
    ["w0", white("r3")], ["w1", white("w3")],
    ["w2", white("halt")], ["w3", white("halt")],
    ["branch", [State.JZ_DEC, "1", ["w3"], ["w2"]]],
    ["black", [State.BLACK_IO, ["halt"]]],
  ]), "w0", new Map([["0", 0], ["1", 0], ["2", 0]]));
}

for (const fiftyMoveRule of [false, true]) {
  test(`only transition doors attach bishop locks (50-move rule ${fiftyMoveRule})`, () => {
    const builder = new StateMachineBuilder(allDoorVariantsMachine(), library, { log() {} });
    builder.fiftyMoveRule = fiftyMoveRule;
    builder.pipeMode = PipeMode.COUNT;
    builder.debugMode = true;
    builder.buildTop();
    builder.addTransitionDoors([], []);

    const doors = builder.parts.filter((part) => entranceTypes.has(part.type) || exitTypes.has(part.type));
    const gates = builder.parts.filter((part) => gateTypes.has(part.type));
    const locks = builder.parts.filter((part) => part.type === library.BISHOP_LOCK);
    assert.deepEqual(new Set(doors.map((part) => part.type)), new Set([...entranceTypes, ...exitTypes]));
    assert.equal(gates.length, fiftyMoveRule ? builder.states.length : 0);
    assert.equal(gates.filter((part) => part.type === library.FIFTY_MOVE_RULE_START).length, fiftyMoveRule ? 1 : 0);
    assert.equal(locks.length, doors.length);
    assert.ok(builder.parts.every((part) => part.type.source !== "transitions/transition_exit_pipe.txt"));

    const locksByUpperPort = new Map(locks.map((lock) => [pointKey(lockPorts(lock)[1]), lock]));
    const attachedLocks = new Set();
    for (const part of doors) {
      const port = entranceTypes.has(part.type)
        ? part.getPath("pathEntrance", N)[1] : part.getPath("pathExit", S)[1];
      const lock = locksByUpperPort.get(pointKey([port[0], port[1] - 1]));
      assert.ok(lock, `${part.type.source} needs a lock directly below its vertical port`);
      assert.ok(!attachedLocks.has(lock), "Each transition door needs its own lock");
      attachedLocks.add(lock);
      assert.equal(lockPorts(lock).length, 2, "The lock connects through its Northern Path flags");
    }
    for (const gate of gates) {
      const entrance = gate.getPath("pathEntrance", S)[1];
      assert.ok(locks.some((lock) => {
        const lower = lockPorts(lock)[0];
        return lower[0] === entrance[0] && lower[1] === entrance[1] + 1;
      }), "The fifty-move component belongs directly beneath its transition exit's lock");
      const exit = gate.getPath("pathExit", S)[1];
      assert.ok(!locks.some((lock) => {
        const upper = lockPorts(lock)[1];
        return upper[0] === exit[0] && upper[1] < exit[1];
      }), "The manuscript has no bishop lock below the fifty-move component");
    }

    for (const input of doors.filter((part) => [...library.TRANSITION_ENTRANCES_WHITE_IO.values()].includes(part.type))) {
      let current = input;
      for (let step = 0; step < 3; step++) {
        const exit = current.getPath("pathExit", E)[1];
        const next = builder.parts.find((part) => part.getPathStarts("pathEntrance", E)
          .some(([x, y]) => x === exit[0] + 1 && y === exit[1]));
        assert.ok(next, "White Input horizontal return paths must remain connected after raising the doors");
        assert.ok(step < 2 ? next.type === library.TRANSITION_HORIZONTAL_WHITE_IO : exitTypes.has(next.type));
        current = next;
      }
    }

    let gaps = 0;
    for (const [stateIndex, top] of builder.topBlocks) {
      const ports = [...top.getPathStarts("pathEntrance", S), ...top.getPathStarts("pathExit", N)];
      for (const port of ports) {
        const lowerPorts = [
          ...locks.map((lock) => lockPorts(lock)[0]),
          ...gates.map((gate) => gate.getPath("pathExit", S)[1]),
        ].filter(([x]) => x === port[0]);
        assert.ok(lowerPorts.length, `State ${stateIndex} has a component on each transition column`);
        const lower = lowerPorts.sort((a, b) => a[1] - b[1])[0];
        assert.ok(lower[1] > port[1], "The lowest transition component must remain above the state top");
        const gap = lower[1] - port[1] - 1;
        if (gap > 0) gaps++;
        for (let y = port[1] + 1; y < lower[1]; y++) {
          assert.ok(builder.pipes.some((pipe) => builder.pipeStates.get(pipe) === stateIndex
            && pipe.containsPoint([port[0], y])), `Unfilled pipe square ${port[0]},${y}`);
        }
      }
    }
    assert.ok(gaps > 0, "Exercise vertical pipe filling below shorter transition stacks");
  });
}

test("the lowest transition component connects directly to a state top when no gap remains", async () => {
  const machine = await loadMachine(path.resolve("data/machines/inc_state.json"));
  for (const fiftyMoveRule of [false, true]) {
    const builder = new StateMachineBuilder(machine, library, { log() {} })
      .build({ pipeMode: PipeMode.COUNT, fiftyMoveRule, debugMode: true });
    const bottomComponents = builder.parts.filter((part) => fiftyMoveRule
      ? gateTypes.has(part.type) : part.type === library.BISHOP_LOCK);
    const topPorts = [...builder.topBlocks.values()].flatMap((top) => [
      ...top.getPathStarts("pathEntrance", S), ...top.getPathStarts("pathExit", N),
    ]);
    assert.ok(bottomComponents.some((part) => {
      const lower = fiftyMoveRule ? part.getPath("pathExit", S)[1] : lockPorts(part)[0];
      return topPorts.some(([x, y]) => x === lower[0] && y + 1 === lower[1]);
    }), "The shortest vertical stack should need no pipe atoms below its last component");
    assert.ok(builder.pipes.every((pipe) => pipe.end > 0), "Direct joins must not create zero-length pipe rays");
  }
});

test("Northern Path flag order does not change bishop-lock placement", async () => {
  const reversedLibrary = await loadPieceLibrary();
  // Change only this test's in-memory library; component files remain untouched.
  reversedLibrary.BISHOP_LOCK.paths.get("path").get("0,1").reverse();
  const doorGeometry = (pieces, fiftyMoveRule) => {
    const builder = new StateMachineBuilder(allDoorVariantsMachine(), pieces, { log() {} });
    builder.fiftyMoveRule = fiftyMoveRule;
    builder.buildTop();
    builder.addTransitionDoors([], []);
    return {
      parts: builder.parts.map((part) => [part.type.source, part.minX, part.minY]),
      pipes: builder.pipes.map((pipe) => [pipe.start, pipe.direction, pipe.end, builder.pipeStates.get(pipe)]),
      queen: builder.whiteQueenStartPos,
    };
  };
  for (const fiftyMoveRule of [false, true]) {
    assert.deepEqual(doorGeometry(reversedLibrary, fiftyMoveRule), doorGeometry(library, fiftyMoveRule));
  }
});

test("NONE mode retains bishop locks and gap descriptors without materializing pipe quanta", async () => {
  const machine = await loadMachine(path.resolve("data/machines/white_state.json"));
  for (const fiftyMoveRule of [false, true]) {
    const build = (pipeMode) => new StateMachineBuilder(machine, library, { log() {} })
      .build({ pipeMode, fiftyMoveRule, debugMode: true });
    const none = build(PipeMode.NONE);
    const counted = build(PipeMode.COUNT);
    const lockLocations = (builder) => builder.parts.filter((part) => part.type === library.BISHOP_LOCK)
      .map((part) => [part.minX, part.minY]);
    assert.deepEqual(lockLocations(none), lockLocations(counted));
    assert.deepEqual(none.toCompactPosition().generatedLines, counted.toCompactPosition().generatedLines);
    assert.ok(none.pipes.some((pipe) => pipe.start[1] > 0 && pipe.getEnd()[1] > 0),
      "Gap pipes above the state tops remain available as finite descriptors");
    assert.ok(none.parts.every((part) => part.type !== library.PIPE_VERTICAL_ATOM
      && part.type !== library.DIAGONAL_PIPE_ATOM));
    assert.equal(none.pieceCount, none.parts.reduce((sum, part) => sum + part.type.pieceCount, 0));
    assert.ok(none.pieceCount < counted.pieceCount);
  }
});

function lazyStore(builder) {
  const templates = templateCatalog(library);
  const maxComponentWidth = Math.max(...builder.parts.map((part) => part.width));
  const maxComponentHeight = Math.max(...builder.parts.map((part) => part.height));
  const chunkSize = Math.max(256, maxComponentWidth, maxComponentHeight);
  const chunks = {};
  builder.parts.forEach((part, id) => {
    const key = `${Math.floor(part.minX / chunkSize)},${Math.floor(part.minY / chunkSize)}`;
    (chunks[key] ??= []).push([id, templates.index.get(part.type), part.minX, part.minY]);
  });
  const metadata = Object.fromEntries(Object.keys(chunks).map((key) => [key, {}]));
  const manifest = positionManifest({ id: "locks", label: "Locks", fifty: builder.fiftyMoveRule },
    builder, library, templates, {
      maxComponentWidth, maxComponentHeight, kings: { white: [], black: [] },
      overviewComponents: [], overviewWalls: new Map(),
    }, metadata, chunkSize);
  return new PositionStore(manifest, templates.data, ".", chunks);
}

for (const fiftyMoveRule of [false, true]) {
  test(`bishop locks and gap pipes have identical built and lazy geometry (50-move rule ${fiftyMoveRule})`, async () => {
    const machine = await loadMachine(path.resolve("data/machines/white_state.json"));
    const build = (pipeMode) => new StateMachineBuilder(machine, library, { log() {} })
      .build({ pipeMode, fiftyMoveRule, debugMode: true });
    const counted = build(PipeMode.COUNT);
    const built = build(PipeMode.BUILD);
    assert.equal(counted.pieceCount, built.pieceCount);
    assert.deepEqual(counted.toCompactPosition(), built.toCompactPosition());
    assert.ok(!counted.parts.some((part) => part.type === library.PIPE_VERTICAL_ATOM));

    const eagerPieces = new Map();
    for (const part of built.parts) for (const [coordinate, piece] of part.type.pieces) {
      const [x, y] = coordinate.split(",").map(Number);
      eagerPieces.set(`${part.minX + x},${part.minY + y}`, piece);
    }
    const store = lazyStore(counted);
    assert.equal(store.chunkCache.size, 0);
    const locks = counted.parts.filter((part) => part.type === library.BISHOP_LOCK);
    assert.ok(locks.length > 0);
    for (const lock of locks) {
      for (let x = lock.minX - 1; x <= lock.maxX; x++) {
        // Include the pipe-filled space and the two joins surrounding each lock.
        for (let y = counted.topBlocks.get(0).maxY; y <= lock.maxY; y++) {
          assert.equal(await store.staticPieceAt(x, y), eagerPieces.get(`${x},${y}`) ?? null,
            `Lazy geometry differs at ${x},${y}`);
        }
      }
    }
    assert.ok(store.chunkCache.size < Object.keys(store.manifest.chunks).length,
      "Inspecting locks and their pipes must leave distant state geometry unloaded");
  });
}
