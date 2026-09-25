import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadPieceLibrary } from "../src/build-chess-machines.js";
import { loadMachine } from "../src/node-machine-data.js";
import { PipeMode, StateMachineBuilder } from "../src/machine-builder.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const quiet = { log() {} };
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const pieces = await loadPieceLibrary();

const exactCases = [
  ["Simple INC", "small_example_inc", true, { parts: 4877, pieces: 62949, width: 548, height: 1234 }],
  ["Simple JZDEC", "small_example_dec", true, { parts: 8288, pieces: 97819, width: 1544, height: 1639 }],
  ["Simple BLACK_IO", "small_example_black_io", true, { parts: 3117, pieces: 45478, width: 512, height: 1124 }],
  ["Simple WHITE_IO", "small_example_white_io", true, { parts: 4879, pieces: 63713, width: 548, height: 1234 }],
  ["Nice machine", "nice_machine", false, { parts: 43668, pieces: 290085, width: 2818, height: 3261 }],
  ["Nice machine small", "nice_machine_small", false, { parts: 27696, pieces: 214158, width: 2378, height: 2711 }],
];

for (const [machineName, outputName, fiftyMoveRule, expected] of exactCases) {
  const machine = await loadMachine(path.join(ROOT, "data", "machines", `${machineName}.json`));
  const builder = new StateMachineBuilder(machine, pieces, quiet).build({ fiftyMoveRule });
  assert.deepEqual(builder.summary(), expected, `${outputName} summary`);
  const actual = builder.toNaviaryString({ onWarning() {} });
  const reference = await readFile(path.join(ROOT, "test", "reference", `${outputName}.txt`), "utf8");
  assert.equal(sha256(actual), sha256(reference), `${outputName} position hash`);
  console.log(`exact ${outputName}: ${sha256(actual)}`);
}

const countCases = [
  ["Collatz true", true, { pieces: 1786557, width: 8802, height: 10240 }],
  ["Collatz false", false, { pieces: 2668580, width: 11354, height: 13227 }],
  ["Number game", false, { pieces: 993028, width: 6426, height: 7309 }],
];

for (const [machineName, fiftyMoveRule, expected] of countCases) {
  const machine = await loadMachine(path.join(ROOT, "data", "machines", `${machineName}.json`));
  const builder = new StateMachineBuilder(machine, pieces, quiet).build({ pipeMode: PipeMode.COUNT, fiftyMoveRule });
  const { pieces: pieceCount, width, height } = builder.summary();
  assert.deepEqual({ pieces: pieceCount, width, height }, expected, `${machineName} count summary`);
  console.log(`count ${machineName}: ${pieceCount}, ${width} x ${height}`);
}

const fourRegisterMachine = await loadMachine(path.join(ROOT, "data", "machines", "Game value omega to the omega.json"));
assert.throws(
  () => new StateMachineBuilder(fourRegisterMachine, pieces, quiet),
  /requires exactly 3 registers/,
  "four-register constructions must be rejected",
);

if (process.argv.includes("--full")) {
  const universal = await loadMachine(path.join(ROOT, "data", "machines", "Universal Minsky Machine.json"));
  const universalBuilder = new StateMachineBuilder(universal, pieces, quiet).build({
    pipeMode: PipeMode.COUNT,
    fiftyMoveRule: true,
  });
  assert.deepEqual(
    (({ pieces: pieceCount, width, height }) => ({ pieces: pieceCount, width, height }))(universalBuilder.summary()),
    { pieces: 1323255064, width: 289434, height: 332474 },
  );
  console.log("count utm: 1323255064, 289434 x 332474");

  const simulator = await loadMachine(path.join(ROOT, "data", "machines", "Halting game simulator.json"));
  const simulatorBuilder = new StateMachineBuilder(simulator.makeChessCompatibleMRegisters(), pieces, quiet).build({
    pipeMode: PipeMode.COUNT,
    fiftyMoveRule: true,
  });
  assert.deepEqual(
    (({ pieces: pieceCount, width, height }) => ({ pieces: pieceCount, width, height }))(simulatorBuilder.summary()),
    { pieces: 2106456195, width: 366186, height: 431783 },
  );
  console.log("count game_simulator: 2106456195, 366186 x 431783");
}

console.log("Verification passed.");
