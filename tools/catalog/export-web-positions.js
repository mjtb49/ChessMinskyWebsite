import { appendFileSync, createReadStream, createWriteStream } from "node:fs";
import { once } from "node:events";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { loadPieceLibrary } from "../construction/build-chess-machines.js";
import { bundledMachineUrl, loadMachine } from "../construction/node-machine-data.js";
import { PipeMode, StateMachineBuilder } from "../../src/construction/machine-builder.js";
import { templateCatalog, addOverview, positionManifest } from "../../src/construction/web-position.js";
import { packPlacements } from "../../src/chess/placement-runs.js";
import { createPlacementIndex } from "../web/pack-ray-chunks.js";
import { prepareBrowserBuilder } from "./prepare-browser-builder.js";
import { packViewerTemplate } from "./pack-viewer-templates.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUTPUT = path.join(ROOT, "src", "data");
const CHUNK_SIZE = 16384;

const CASES = [
  { id: "small-inc", file: "inc_state", machine: "Simple INC", label: "INC state", fifty: true },
  { id: "small-dec", file: "jzdec_state", machine: "Simple JZDEC", label: "JZDEC state", fifty: true },
  { id: "small-black-io", file: "black_state", machine: "Simple BLACK_IO", label: "BLACK state", fifty: true },
  { id: "small-white-io", file: "white_state", machine: "Simple WHITE_IO", label: "WHITE state", fifty: true },
  { id: "four-state-machine", file: "four_state_machine", machine: "Four state machine", label: "Four-state machine", fifty: false },
  { id: "four-state-machine-fifty", file: "four_state_machine", machine: "Four state machine", label: "Four-state machine", fifty: true },
  { id: "collatz", file: "collatz_true", machine: "Collatz true", label: "Collatz · true", fifty: true },
  { id: "collatz-false", file: "collatz_false", machine: "Collatz false", label: "Collatz · false", fifty: false },
  { id: "universal", file: "universal_minsky_machine", machine: "Universal Minsky Machine", label: "Universal Minsky Machine", fifty: true },
  { id: "game-simulator", file: "halting_game_simulator", machine: "Halting Game Simulator", label: "Halting Game Simulator", fifty: true, reduceRegisters: true },
];

const floorDiv = (value, divisor) => Math.floor(value / divisor);

// Buffers only a few thousand component tuples and writes newline-delimited spool
// files as the builder emits parts. Final JSON chunks are assembled one at a time.
class ChunkSpooler {
  constructor(target, templates, chunkSize) {
    this.target = target;
    this.templates = templates;
    this.chunkSize = chunkSize;
    this.buffers = new Map();
    this.buffered = 0;
    this.metadata = new Map();
    this.overviewComponents = [];
    this.overviewWalls = new Map();
    this.kings = { white: [], black: [] };
    this.maxComponentWidth = 0;
    this.maxComponentHeight = 0;
  }

  add(part, id, semantic = null) {
    const template = this.templates.index.get(part.type);
    const key = `${floorDiv(part.minX, this.chunkSize)},${floorDiv(part.minY, this.chunkSize)}`;
    const tuple = [id, template, part.minX, part.minY];
    if (!this.buffers.has(key)) this.buffers.set(key, []);
    this.buffers.get(key).push(JSON.stringify(tuple));
    this.buffered += 1;

    const metadata = this.metadata.get(key) ?? { components: 0, approximatePieces: 0 };
    metadata.components += 1;
    metadata.approximatePieces += part.type.pieceCount;
    this.metadata.set(key, metadata);
    this.maxComponentWidth = Math.max(this.maxComponentWidth, part.type.width);
    this.maxComponentHeight = Math.max(this.maxComponentHeight, part.type.height);

    for (const [coordinate, piece] of part.type.pieces) {
      if (piece !== "kingsW" && piece !== "kingsB") continue;
      const [x, y] = coordinate.split(",").map(Number);
      this.kings[piece === "kingsW" ? "white" : "black"].push([part.minX + x, part.minY + y]);
    }
    addOverview.call(this, part, template, semantic);

    if (this.buffers.get(key).length >= 1024) this.flush(key);
    while (this.buffered > 8192) {
      let largestKey = null;
      for (const [candidate, entries] of this.buffers) {
        if (largestKey === null || entries.length > this.buffers.get(largestKey).length) largestKey = candidate;
      }
      this.flush(largestKey);
    }
  }


  spoolPath(key) {
    return path.join(this.target, "chunks", `${key.replace(",", "_")}.ndjson`);
  }

  flush(key) {
    if (key === null) return;
    const entries = this.buffers.get(key);
    if (!entries?.length) return;
    this.buffers.delete(key);
    this.buffered -= entries.length;
    appendFileSync(this.spoolPath(key), `${entries.join("\n")}\n`);
  }

  async finish() {
    for (const key of [...this.buffers.keys()]) this.flush(key);
    const manifest = {};
    for (const [key, metadata] of this.metadata) {
      const filename = `${key.replace(",", "_")}.json`;
      const source = this.spoolPath(key);
      const destination = path.join(this.target, "chunks", filename);
      const output = createWriteStream(destination);
      output.write("[");
      let first = true;
      const lines = readline.createInterface({ input: createReadStream(source), crlfDelay: Infinity });
      for await (const line of lines) {
        if (!line) continue;
        if (!output.write(`${first ? "" : ","}${line}`)) await once(output, "drain");
        first = false;
      }
      output.end("]");
      await once(output, "finish");
      await rm(source);
      manifest[key] = { file: `chunks/${filename}`, ...metadata };
    }
    return manifest;
  }
}

async function exportPosition(item, library, templates) {
  console.log(`Preparing ${item.label}`);
  const positionsRoot = path.resolve(OUTPUT, "positions");
  const target = path.resolve(positionsRoot, item.id);
  if (path.dirname(target) !== positionsRoot) throw new Error(`Invalid position directory: ${item.id}`);
  // Windows can briefly hold a chunk open while the viewer finishes reading it.
  await rm(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  await mkdir(path.join(target, "chunks"), { recursive: true });
  const spooler = new ChunkSpooler(target, templates, CHUNK_SIZE);
  const sourceMachine = await loadMachine(bundledMachineUrl(item.file));
  const machine = item.reduceRegisters ? sourceMachine.makeChessCompatibleMRegisters() : sourceMachine;
  const builder = new StateMachineBuilder(machine, library, {
    log() {},
    retainParts: false,
    onPart: (part, id, semantic) => spooler.add(part, id, semantic),
  }).build({ pipeMode: PipeMode.COUNT, fiftyMoveRule: item.fifty });
  const chunkManifest = await spooler.finish();

  const manifest = positionManifest(item, builder, library, templates, spooler, chunkManifest, CHUNK_SIZE);
  // The unbundled viewer can verify the same assembly as Pages without
  // downloading every distant placement at the first queen release.
  const index = createPlacementIndex(manifest);
  if (index) {
    for (const [key, chunk] of Object.entries(chunkManifest)) {
      const placements = JSON.parse(await readFile(path.join(target, chunk.file), "utf8"));
      index.add(key, placements, packPlacements(placements));
    }
    const {file, body} = index.finish();
    await writeFile(path.join(target, file), body);
  }
  const summary = builder.summary();
  const bounds = manifest.bounds;
  await writeFile(path.join(target, "manifest.json"), JSON.stringify(manifest));
  console.log(`${item.label}: ${summary.pieces.toLocaleString()} pieces, ${Object.keys(chunkManifest).length} spatial chunks`);
  return { id: item.id, label: item.label, fiftyMoveRule: item.fifty, pieceCount: summary.pieces, bounds };
}

async function main() {
  const onlyIndex = process.argv.indexOf("--only");
  const only = onlyIndex >= 0 ? new Set((process.argv[onlyIndex + 1] ?? "").split(",")) : null;
  if (only && [...only].some((id) => !CASES.some((item) => item.id === id))) {
    throw new Error(`--only expects comma-separated position IDs: ${CASES.map(({ id }) => id).join(", ")}`);
  }
  // Preserve the remaining examples when rebuilding just a subset.
  const previous = only ? JSON.parse(await readFile(path.join(OUTPUT, "positions.json"), "utf8")).positions : [];
  if (only && CASES.some(({ id }) => !only.has(id) && !previous.some((entry) => entry.id === id))) {
    throw new Error("Generate the full browser catalog before using --only.");
  }
  const library = await loadPieceLibrary();
  const templates = templateCatalog(library);
  const templateData = JSON.stringify({ version: 2, templates: templates.data });
  if (only && templateData !== JSON.stringify(JSON.parse(await readFile(path.join(OUTPUT, "templates.json"), "utf8")))) {
    throw new Error("Construction templates changed; regenerate the full browser catalog without --only.");
  }
  await prepareBrowserBuilder();
  await mkdir(path.join(OUTPUT, "positions"), { recursive: true });
  await writeFile(path.join(OUTPUT, "templates.json"), templateData);
  await writeFile(path.join(OUTPUT, "viewer-templates.json"), JSON.stringify(templates.data.map(packViewerTemplate)));
  const catalog = [];
  for (const item of CASES) catalog.push(!only || only.has(item.id)
    ? await exportPosition(item, library, templates) : previous.find(({ id }) => id === item.id));
  await writeFile(path.join(OUTPUT, "positions.json"), JSON.stringify({ version: 2, positions: catalog }));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
