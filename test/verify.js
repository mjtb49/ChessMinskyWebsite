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
  ["Simple INC", "small_example_inc", true, { parts: 4813, pieces: 63169, width: 550, height: 1227 }],
  ["Simple JZDEC", "small_example_dec", true, { parts: 8314, pieces: 98908, width: 1554, height: 1650 }],
  ["Simple BLACK_IO", "small_example_black_io", true, { parts: 3060, pieces: 45622, width: 514, height: 1118 }],
  ["Simple WHITE_IO", "small_example_white_io", true, { parts: 4815, pieces: 63928, width: 550, height: 1227 }],
  ["Nice machine", "nice_machine", false, { parts: 43811, pieces: 292296, width: 2824, height: 3296 }],
  ["Nice machine small", "nice_machine_small", false, { parts: 27802, pieces: 215995, width: 2384, height: 2746 }],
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
  ["Collatz true", true, { pieces: 1792779, width: 8808, height: 10249 }],
  ["Collatz false", false, { pieces: 2676337, width: 11360, height: 13262 }],
  ["Number game", false, { pieces: 997934, width: 6432, height: 7344 }],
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
    { pieces: 1321495846, width: 289440, height: 332483 },
  );
  console.log("count utm: 1321495846, 289440 x 332483");

  const simulator = await loadMachine(path.join(ROOT, "data", "machines", "Halting game simulator.json"));
  const simulatorBuilder = new StateMachineBuilder(simulator.makeChessCompatibleMRegisters(), pieces, quiet).build({
    pipeMode: PipeMode.COUNT,
    fiftyMoveRule: true,
  });
  assert.deepEqual(
    (({ pieces: pieceCount, width, height }) => ({ pieces: pieceCount, width, height }))(simulatorBuilder.summary()),
    { pieces: 2105142362, width: 366192, height: 431792 },
  );
  console.log("count game_simulator: 2105142362, 366192 x 431792");
}

console.log("Verification passed.");
