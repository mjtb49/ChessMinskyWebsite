import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPieceLibrary } from "../../src/construction/machine-pieces.js";
import { bundledMachineUrl, loadMachine } from "./node-machine-data.js";
import { PipeMode, StateMachineBuilder } from "../../src/construction/machine-builder.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PIECE_DIR = path.join(ROOT, "data", "components");

export async function loadPieceLibrary() {
  return createPieceLibrary(async (relativePath) =>
    JSON.parse(await readFile(path.join(PIECE_DIR, relativePath), "utf8")));
}

export async function exportMachine(pieceLibrary, machineFile, name, {
  debugMode = true,
  pipeMode = PipeMode.BUILD,
  fiftyMoveRule = false,
  save = true,
  compact = false,
  outputDirectory = path.join(ROOT, "chess_machines"),
} = {}) {
  console.log(`Building ${name}`);
  const machine = await loadMachine(bundledMachineUrl(machineFile));
  const builder = new StateMachineBuilder(machine, pieceLibrary).build({ debugMode, pipeMode, fiftyMoveRule });
  console.log(`Done Building ${name}`);
  await mkdir(outputDirectory, { recursive: true });
  if (save) {
    console.log(`Saving ${name}`);
    await writeFile(path.join(outputDirectory, `${name}.txt`), builder.toNaviaryString({ onWarning: console.log }));
    console.log(`Done Saving ${name}`);
  }
  if (compact) {
    await writeFile(path.join(outputDirectory, `${name}.compact.json`), JSON.stringify(builder.toCompactPosition()));
  }
  console.log();
  return builder;
}

const CASES = Object.freeze([
  { machine: "inc_state", name: "small_example_inc", fiftyMoveRule: true },
  { machine: "jzdec_state", name: "small_example_dec", fiftyMoveRule: true },
  { machine: "black_state", name: "small_example_black_io", fiftyMoveRule: true },
  { machine: "white_state", name: "small_example_white_io", fiftyMoveRule: true },
  { machine: "example_machine_1", name: "example_machine_1" },
  { machine: "example_machine_2", name: "example_machine_2" },
  { machine: "example_machine_3", name: "example_machine_3" },
  { machine: "collatz_true", name: "white_wins_iff_collatz_true", fiftyMoveRule: true },
  { machine: "collatz_false", name: "white_wins_iff_collatz_false" },
  { machine: "number_game", name: "number_game" },
  { machine: "universal_minsky_machine", name: "utm", debugMode: false, fiftyMoveRule: true, pipeMode: PipeMode.COUNT, save: false },
]);

async function main() {
  const onlyIndex = process.argv.indexOf("--only");
  const only = onlyIndex >= 0 ? new Set(process.argv[onlyIndex + 1].split(",")) : null;
  const compactOnly = process.argv.includes("--compact-only");
  const compact = compactOnly || process.argv.includes("--compact");
  const pieceLibrary = await loadPieceLibrary();
  for (const item of CASES) {
    if (only && !only.has(item.name)) continue;
    await exportMachine(pieceLibrary, item.machine, item.name, {
      ...item,
      ...(compactOnly ? { debugMode: false, pipeMode: PipeMode.COUNT, save: false } : {}),
      compact,
    });
  }

  if (!only || only.has("game_simulator")) {
    console.log("Building game_simulator");
    const source = await loadMachine(bundledMachineUrl("halting_game_simulator"));
    const reduced = source.makeChessCompatibleMRegisters();
    const builder = new StateMachineBuilder(reduced, pieceLibrary).build({
      pipeMode: PipeMode.COUNT,
      fiftyMoveRule: true,
    });
    console.log("Done Building game_simulator");
    if (compact) {
      const outputDirectory = path.join(ROOT, "chess_machines");
      await mkdir(outputDirectory, { recursive: true });
      await writeFile(path.join(outputDirectory, "game_simulator.compact.json"), JSON.stringify(builder.toCompactPosition()));
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
