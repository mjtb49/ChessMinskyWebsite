import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadPieceLibrary } from "../src/build-chess-machines.js";
import { loadMachine } from "../src/node-machine-data.js";
import { PipeMode, StateMachineBuilder } from "../src/machine-builder.js";
import { MachinePieceType } from "../src/machine-pieces.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT = path.join(ROOT, "dist", "data");
const MACHINES = path.join(ROOT, "data", "machines");
const CHUNK_SIZE = 16384;

const CASES = [
  { id: "small-inc", file: "Simple INC", label: "Small · Increment", fifty: true },
  { id: "small-dec", file: "Simple JZDEC", label: "Small · JZ/DEC", fifty: true },
  { id: "small-black-io", file: "Simple BLACK_IO", label: "Small · Black input", fifty: true },
  { id: "small-white-io", file: "Simple WHITE_IO", label: "Small · White input", fifty: true },
  { id: "nice-small", file: "Nice machine small", label: "Four-state machine", fifty: false },
  { id: "collatz", file: "Collatz true", label: "Collatz machine", fifty: true },
  { id: "universal", file: "Universal Minsky Machine", label: "Universal machine", fifty: true },
];

function templateCatalog(library) {
  const types = [];
  const seen = new Set();
  const visit = (value) => {
    if (value instanceof MachinePieceType && !seen.has(value)) {
      seen.add(value);
      types.push(value);
    } else if (value instanceof Map) for (const nested of value.values()) visit(nested);
  };
  for (const value of Object.values(library)) visit(value);
  const index = new Map(types.map((type, position) => [type, position]));
  const data = types.map((type, position) => ({
    id: position,
    source: type.source,
    width: type.width,
    height: type.height,
    minPieceX: type.minPieceX,
    minPieceY: type.minPieceY,
    pieceCount: type.pieceCount,
    pieces: [...type.pieces].map(([coordinate, piece]) => [...coordinate.split(",").map(Number), piece]),
  }));
  return { types, index, data };
}

const floorDiv = (value, divisor) => Math.floor(value / divisor);

async function exportPosition(item, library, templates) {
  console.log(`Preparing ${item.label}`);
  const machine = await loadMachine(path.join(MACHINES, `${item.file}.json`));
  const builder = new StateMachineBuilder(machine, library, { log() {} }).build({
    pipeMode: PipeMode.COUNT,
    fiftyMoveRule: item.fifty,
  });
  const compact = builder.toCompactPosition();
  const chunks = new Map();
  let maxComponentWidth = 0;
  let maxComponentHeight = 0;
  const kings = { white: [], black: [] };

  for (let id = 0; id < builder.parts.length; id += 1) {
    const part = builder.parts[id];
    const template = templates.index.get(part.type);
    maxComponentWidth = Math.max(maxComponentWidth, part.type.width);
    maxComponentHeight = Math.max(maxComponentHeight, part.type.height);
    const key = `${floorDiv(part.minX, CHUNK_SIZE)},${floorDiv(part.minY, CHUNK_SIZE)}`;
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key).push([id, template, part.minX, part.minY]);
    for (const [coordinate, piece] of part.type.pieces) {
      if (piece !== "kingsW" && piece !== "kingsB") continue;
      const [x, y] = coordinate.split(",").map(Number);
      kings[piece === "kingsW" ? "white" : "black"].push([part.minX + x, part.minY + y]);
    }
  }

  const lines = [];
  const addLines = (rays, type, anchor) => {
    const template = templates.index.get(type);
    for (const ray of rays) lines.push([template, ray.start[0], ray.start[1], ray.direction[0], ray.direction[1], ray.end, anchor[0], anchor[1]]);
  };
  addLines(builder.pipes, library.PIPE_VERTICAL_ATOM, library.PIPE_VERTICAL_ATOM.getPath("path")[1]);
  addLines([...builder.transitionPaths.values()].flat(), library.DIAGONAL_PIPE_ATOM,
    library.DIAGONAL_PIPE_ATOM.getPath("path", [-1, 1])[1]);

  const target = path.join(OUTPUT, "positions", item.id);
  await mkdir(path.join(target, "chunks"), { recursive: true });
  const chunkManifest = {};
  for (const [key, components] of chunks) {
    const filename = `${key.replace(",", "_")}.json`;
    let approximatePieces = 0;
    for (const component of components) approximatePieces += templates.data[component[1]].pieceCount;
    chunkManifest[key] = { file: `chunks/${filename}`, components: components.length, approximatePieces };
    await writeFile(path.join(target, "chunks", filename), JSON.stringify(components));
  }

  const registerRays = {};
  for (const [type, rays] of builder.registerDiagonals) {
    registerRays[type] = rays.map((ray) => [ray.start[0], ray.start[1], ray.direction[0], ray.direction[1], ray.end]);
  }
  const summary = builder.summary();
  const manifest = {
    version: 1,
    id: item.id,
    label: item.label,
    machine: item.file,
    pieceCount: summary.pieces,
    partCount: summary.parts,
    bounds: compact.bounds,
    chunkSize: CHUNK_SIZE,
    maxComponentWidth,
    maxComponentHeight,
    fiftyMoveRule: item.fifty,
    markers: compact.markers,
    kings,
    lines,
    registerRays,
    chunks: chunkManifest,
  };
  await writeFile(path.join(target, "manifest.json"), JSON.stringify(manifest));
  console.log(`${item.label}: ${summary.pieces.toLocaleString()} pieces, ${chunks.size} spatial chunks`);
  return { id: item.id, label: item.label, pieceCount: summary.pieces, bounds: compact.bounds };
}

async function main() {
  await mkdir(path.join(OUTPUT, "positions"), { recursive: true });
  const library = await loadPieceLibrary();
  const templates = templateCatalog(library);
  await writeFile(path.join(OUTPUT, "templates.json"), JSON.stringify({ version: 1, templates: templates.data }));
  const catalog = [];
  for (const item of CASES) catalog.push(await exportPosition(item, library, templates));
  await writeFile(path.join(OUTPUT, "positions.json"), JSON.stringify({ version: 1, positions: catalog }));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
