import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";

import { loadPieceLibrary } from "../src/build-chess-machines.js";
import { PipeMode, StateMachineBuilder } from "../src/machine-builder.js";
import { loadMachine } from "../src/node-machine-data.js";

test("a part sink can export a build without retaining the position list", async () => {
  const library = await loadPieceLibrary();
  const machine = await loadMachine(path.resolve("data/machines/Simple INC.json"));
  let emitted = 0;
  const builder = new StateMachineBuilder(machine, library, {
    log() {},
    retainParts: false,
    onPart(part, id) {
      assert.equal(id, emitted);
      assert.ok(part.type.pieceCount > 0);
      emitted += 1;
    },
  }).build({ pipeMode: PipeMode.COUNT, fiftyMoveRule: true });

  assert.equal(builder.parts.length, 0);
  assert.equal(builder.summary().parts, emitted);
  assert.equal(builder.summary().pieces, 63169);
  assert.throws(() => builder.toCompactPosition(), /onPart sink/);
});
