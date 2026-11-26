import assert from "node:assert/strict";
import test from "node:test";
import { loadPieceLibrary } from "../../tools/construction/build-chess-machines.js";
import { PipeMode, StateMachineBuilder } from "../../src/construction/machine-builder.js";
import { loadMachine } from "../../tools/construction/node-machine-data.js";

const library = await loadPieceLibrary();

test("updated component flags retain connected state, transition, and wall paths", async () => {
  for (const name of ["inc_state", "jzdec_state", "black_state", "white_state", "four_state_machine"]) {
    const machine = await loadMachine(new URL(`../../data/machines/${name}.json`, import.meta.url));
    const builder = new StateMachineBuilder(machine, library, { log() {} })
      .build({ pipeMode: PipeMode.BUILD, fiftyMoveRule: true, debugMode: true });
    assert.deepEqual(builder.debugPaths(), { pathEntrance: 0, pathExit: 0, wall: 0 });
    const [queenX, queenY] = builder.whiteQueenStartPos;
    const queens = builder.parts.filter((part) =>
      part.type.pieces.get(`${queenX - part.minX},${queenY - part.minY}`) === "queensW");
    assert.equal(queens.length, 1, `${name}: the start marker follows the active queen in its component`);
  }
});

test("transition seams allow matching boundary pawns and still reject conflicting pieces", async () => {
  const machine = await loadMachine(new URL("../../data/machines/collatz_true.json", import.meta.url));
  const builder = new StateMachineBuilder(machine, library, { log() {} });
  builder.pipeMode = PipeMode.COUNT;
  builder.debugMode = true;
  builder.fiftyMoveRule = true;
  builder.buildTop();
  builder.buildTransitions();
  const crossing = builder.parts.find((part) => part.type === library.CROSSING
    && builder.parts.some((other) => part.sharesTransitionBoundary(other)));
  assert.ok(crossing, "Exercise a shared boundary between transition junctions");
  const neighbor = builder.parts.find((part) => crossing.sharesTransitionBoundary(part));
  const corruptedType = Object.create(neighbor.type);
  corruptedType.pieces = new Map(neighbor.type.pieces);
  const shared = [...corruptedType.pieces.keys()].find((key) => {
    const [x, y] = key.split(",").map(Number);
    return crossing.type.pieces.has(`${x + neighbor.minX - crossing.minX},${y + neighbor.minY - crossing.minY}`);
  });
  assert.ok(shared);
  corruptedType.pieces.set(shared, "queensB");
  const corrupted = corruptedType.make(neighbor.minX, neighbor.minY);
  assert.equal(crossing.sharesTransitionBoundary(corrupted), false);
  const invalid = new StateMachineBuilder(machine, library, { log() {} });
  invalid.debugMode = true;
  invalid.addPiece(crossing);
  assert.throws(() => invalid.addPiece(corrupted), /Intersection/);
  assert.equal(crossing.sharesTransitionBoundary(crossing), false, "Whole duplicate gadgets are not a boundary join");
});

test("shared transition pawns count and serialize once in built, counted, and streaming positions", async () => {
  const machine = await loadMachine(new URL("../../data/machines/four_state_machine.json", import.meta.url));
  for (const fiftyMoveRule of [false, true]) {
    const build = (pipeMode, retainParts = true) => new StateMachineBuilder(machine, library, { log() {}, retainParts })
      .build({ pipeMode, fiftyMoveRule });
    const built = build(PipeMode.BUILD);
    const occupied = new Map();
    let templateCount = 0;
    for (const part of built.parts) for (const [key, piece] of part.type.pieces) {
      templateCount++;
      const [x, y] = key.split(",").map(Number);
      const square = `${x + part.minX},${y + part.minY}`;
      assert.ok(!occupied.has(square) || occupied.get(square) === piece, `Conflicting pieces at ${square}`);
      occupied.set(square, piece);
    }
    assert.ok(occupied.size < templateCount, "Exercise overlapping transition boundary pawns");
    assert.equal(built.pieceCount, occupied.size);
    const serialized = built.toNaviaryString({ onWarning() {} }).split(" ")[3].split("|");
    assert.equal(serialized.length, occupied.size);
    assert.equal(new Set(serialized.map((piece) => piece.slice(1))).size, occupied.size);
    assert.equal(build(PipeMode.COUNT).pieceCount, occupied.size);
    assert.equal(build(PipeMode.COUNT, false).pieceCount, occupied.size);
  }
});
