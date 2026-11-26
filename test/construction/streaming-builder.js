import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";

import { loadPieceLibrary } from "../../tools/construction/build-chess-machines.js";
import { PipeMode, StateMachineBuilder } from "../../src/construction/machine-builder.js";
import { loadMachine } from "../../tools/construction/node-machine-data.js";

test("a part sink can export a build without retaining the position list", async () => {
  const library = await loadPieceLibrary();
  const machine = await loadMachine(path.resolve("data/machines/inc_state.json"));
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
  const retained = new StateMachineBuilder(machine, library, { log() {} })
    .build({ pipeMode: PipeMode.COUNT, fiftyMoveRule: true });
  assert.deepEqual(builder.summary(), retained.summary(),
    "Streaming and retained builds must count the current components identically");
  assert.throws(() => builder.toCompactPosition(), /onPart sink/);
});

test("black-input pipes stop at the input block instead of crossing through it", async () => {
  const library = await loadPieceLibrary();
  const machine = await loadMachine(path.resolve("data/machines/black_state.json"));
  const builder = new StateMachineBuilder(machine, library, { log() {} })
    .build({ pipeMode: PipeMode.COUNT, fiftyMoveRule: true });
  const stateIndex = builder.states.findIndex((state) => state[0] === "readblack");
  const block = builder.blackInputBlocks.get(stateIndex);
  const entrance = block.getPath("pathEntrance", [0, -1])[1];
  const exit = block.getPath("pathExit", [0, -1])[1];
  const pipes = builder.pipes.filter((pipe) => builder.pipeStates.get(pipe) === stateIndex);

  assert.ok(pipes.some((pipe) => pipe.getEnd()[0] === entrance[0] && pipe.getEnd()[1] === entrance[1]));
  assert.ok(pipes.some((pipe) => pipe.start[0] === exit[0] && pipe.start[1] === exit[1]));
  assert.ok(pipes.every((pipe) => {
    if (pipe.start[0] !== entrance[0]) return true;
    const end = pipe.getEnd();
    const low = Math.min(pipe.start[1], end[1]);
    const high = Math.max(pipe.start[1], end[1]);
    return !(low <= block.minY && high >= block.maxY);
  }));
});
