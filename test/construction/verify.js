import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadPieceLibrary } from "../../tools/construction/build-chess-machines.js";
import { bundledMachineUrl, loadMachine } from "../../tools/construction/node-machine-data.js";
import { PipeMode, StateMachineBuilder } from "../../src/construction/machine-builder.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const quiet = { log() {} };
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const pieces = await loadPieceLibrary();

const exactCases = [
  ["inc_state", "small_example_inc", true, { parts: 4766, pieces: 62604, width: 548, height: 1216 }],
  ["jzdec_state", "small_example_dec", true, { parts: 8153, pieces: 97454, width: 1544, height: 1622 }],
  ["black_state", "small_example_black_io", true, { parts: 2999, pieces: 45131, width: 512, height: 1106 }],
  ["white_state", "small_example_white_io", true, { parts: 4768, pieces: 63368, width: 548, height: 1216 }],
  ["example_machine_1", "example_machine_1", false, { parts: 43609, pieces: 290119, width: 2818, height: 3262 }],
  ["example_machine_2", "example_machine_2", false, { parts: 27633, pieces: 214180, width: 2378, height: 2712 }],
];

for (const [machineName, outputName, fiftyMoveRule, expected] of exactCases) {
  const machine = await loadMachine(bundledMachineUrl(machineName));
  const builder = new StateMachineBuilder(machine, pieces, quiet).build({ fiftyMoveRule });
  assert.deepEqual(builder.summary(), expected, `${outputName} summary`);
  const actual = builder.toNaviaryString({ onWarning() {} });
  const reference = await readFile(path.join(ROOT, "test", "reference", `${outputName}.txt`), "utf8");
  assert.equal(sha256(actual), sha256(reference), `${outputName} position hash`);
  console.log(`exact ${outputName}: ${sha256(actual)}`);
}

const countCases = [
  ["example_machine_3", false, { pieces: 450465, width: 3874, height: 4494 }],
  ["collatz_true", true, { pieces: 1785016, width: 8802, height: 10223 }],
  ["collatz_false", false, { pieces: 3317494, width: 12850, height: 15010 }],
  ["number_game", false, { pieces: 993078, width: 6426, height: 7310 }],
];

if (process.argv.includes("--full")) {
  countCases.push(
    ["collatz_true", false, { pieces: 1747449, width: 8802, height: 10214 }],
    ["collatz_false", true, { pieces: 3371159, width: 12850, height: 15019 }],
    ["universal_minsky_machine", false, { pieces: 1321903054, width: 289434, height: 332448 }],
    ["universal_minsky_machine", true, { pieces: 1323165101, width: 289434, height: 332457 }],
    ["halting_game_simulator", false, { pieces: 2104710455, width: 366186, height: 431757 }],
    ["halting_game_simulator", true, { pieces: 2106382126, width: 366186, height: 431766 }],
  );
}

for (const [machineName, fiftyMoveRule, expected] of countCases) {
  const source = await loadMachine(bundledMachineUrl(machineName));
  const machine = machineName === "halting_game_simulator" ? source.makeChessCompatibleMRegisters() : source;
  const builder = new StateMachineBuilder(machine, pieces, { ...quiet, retainParts: false })
    .build({ pipeMode: PipeMode.COUNT, fiftyMoveRule });
  const { pieces: pieceCount, width, height } = builder.summary();
  const variant = fiftyMoveRule ? "with the fifty-move rule" : "without the fifty-move rule";
  assert.deepEqual({ pieces: pieceCount, width, height }, expected, `${machineName} ${variant}`);
  console.log(`count ${machineName} ${variant}: ${pieceCount}, ${width} x ${height}`);
}

const fourRegisterMachine = await loadMachine(bundledMachineUrl("game_value_omega_to_the_omega"));
assert.throws(
  () => new StateMachineBuilder(fourRegisterMachine, pieces, quiet),
  /requires exactly 3 registers/,
  "four-register constructions must be rejected",
);

console.log("Verification passed.");
