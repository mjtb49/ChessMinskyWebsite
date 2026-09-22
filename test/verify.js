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
  ["Simple INC", "small_example_inc", true, { parts: 4892, pieces: 63666, width: 550, height: 1250 }],
  ["Simple JZDEC", "small_example_dec", true, { parts: 8331, pieces: 98834, width: 1554, height: 1659 }],
  ["Simple BLACK_IO", "small_example_black_io", true, { parts: 3139, pieces: 46161, width: 514, height: 1141 }],
  ["Simple WHITE_IO", "small_example_white_io", true, { parts: 4894, pieces: 64438, width: 550, height: 1250 }],
  ["Nice machine", "nice_machine", false, { parts: 43699, pieces: 291953, width: 2824, height: 3275 }],
  ["Nice machine small", "nice_machine_small", false, { parts: 27721, pieces: 215662, width: 2384, height: 2725 }],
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
  ["Collatz true", true, { pieces: 1794122, width: 8808, height: 10258 }],
  ["Collatz false", false, { pieces: 2675772, width: 11360, height: 13241 }],
  ["Number game", false, { pieces: 996976, width: 6432, height: 7323 }],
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
    { pieces: 1323803641, width: 289440, height: 332492 },
  );
  console.log("count utm: 1323803641, 289440 x 332492");

  const simulator = await loadMachine(path.join(ROOT, "data", "machines", "Halting game simulator.json"));
  const simulatorBuilder = new StateMachineBuilder(simulator.makeChessCompatibleMRegisters(), pieces, quiet).build({
    pipeMode: PipeMode.COUNT,
    fiftyMoveRule: true,
  });
  assert.deepEqual(
    (({ pieces: pieceCount, width, height }) => ({ pieces: pieceCount, width, height }))(simulatorBuilder.summary()),
    { pieces: 2107020695, width: 366192, height: 431801 },
  );
  console.log("count game_simulator: 2107020695, 366192 x 431801");
}

console.log("Verification passed.");
