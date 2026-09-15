import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPieceLibrary } from "./machine-pieces.js";
import { loadMachine } from "./node-machine-data.js";
import { PipeMode, StateMachineBuilder } from "./machine-builder.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MACHINE_DIR = path.join(ROOT, "data", "machines");
const PIECE_DIR = path.join(ROOT, "data", "piece-positions", "Piece Positions");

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
  outputDirectory = path.join(ROOT, "Chess Machines"),
} = {}) {
  console.log(`Building ${name}`);
  const machine = await loadMachine(path.join(MACHINE_DIR, `${machineFile}.json`));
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
  { machine: "Simple INC", name: "small_example_inc", fiftyMoveRule: true },
  { machine: "Simple JZDEC", name: "small_example_dec", fiftyMoveRule: true },
  { machine: "Simple BLACK_IO", name: "small_example_black_io", fiftyMoveRule: true },
  { machine: "Simple WHITE_IO", name: "small_example_white_io", fiftyMoveRule: true },
  { machine: "Nice machine", name: "nice_machine" },
  { machine: "Nice machine small", name: "nice_machine_small" },
  { machine: "Collatz true", name: "white_wins_iff_collatz_true", fiftyMoveRule: true },
  { machine: "Collatz false", name: "white_wins_iff_collatz_false" },
  { machine: "Number game", name: "number_game" },
  { machine: "Game value omega to the omega", name: "omega_to_the_omega", fiftyMoveRule: true },
  { machine: "Universal Minsky Machine", name: "utm", debugMode: false, fiftyMoveRule: true, pipeMode: PipeMode.COUNT, save: false },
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
    const source = await loadMachine(path.join(MACHINE_DIR, "Halting game simulator.json"));
    const reduced = source.makeChessCompatibleMRegisters();
    const builder = new StateMachineBuilder(reduced, pieceLibrary).build({
      pipeMode: PipeMode.COUNT,
      fiftyMoveRule: true,
    });
    console.log("Done Building game_simulator");
    if (compact) {
      const outputDirectory = path.join(ROOT, "Chess Machines");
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
