import assert from "node:assert/strict";
import test from "node:test";
import { loadPieceLibrary } from "../src/build-chess-machines.js";
import { PipeMode, StateMachineBuilder } from "../src/machine-builder.js";
import { loadMachine } from "../src/node-machine-data.js";

const library = await loadPieceLibrary();

test("resized transition entrances retain connected paths through shared pawn boundaries", async () => {
  for (const name of ["Simple JZDEC", "Simple BLACK_IO"]) {
    const machine = await loadMachine(new URL(`../data/machines/${name}.json`, import.meta.url));
    const builder = new StateMachineBuilder(machine, library, { log() {} })
      .build({ pipeMode: PipeMode.BUILD, fiftyMoveRule: true, debugMode: true });
    assert.deepEqual(builder.debugPaths(), { pathEntrance: 0, pathExit: 0, wall: 0 });
  }
});

test("transition seams allow matching boundary pawns and still reject conflicting pieces", async () => {
  const machine = await loadMachine(new URL("../data/machines/Collatz true.json", import.meta.url));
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
