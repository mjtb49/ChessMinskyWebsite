import { appendFileSync, createReadStream, createWriteStream } from "node:fs";
import { once } from "node:events";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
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
  { id: "collatz", file: "Collatz true", label: "Collatz · true", fifty: true },
  { id: "collatz-false", file: "Collatz false", label: "Collatz · false", fifty: false },
  { id: "universal", file: "Universal Minsky Machine", label: "Universal machine", fifty: true },
  { id: "game-simulator", file: "Halting game simulator", label: "Game simulator", fifty: true, reduceRegisters: true },
];

const floorDiv = (value, divisor) => Math.floor(value / divisor);

function convexHull(points) {
  if (points.length <= 2) return points;
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (origin, a, b) => (a[0] - origin[0]) * (b[1] - origin[1])
    - (a[1] - origin[1]) * (b[0] - origin[0]);
  const half = (items) => {
    const result = [];
    for (const point of items) {
      while (result.length >= 2 && cross(result.at(-2), result.at(-1), point) <= 0) result.pop();
      result.push(point);
    }
    return result;
  };
  return [...half(sorted).slice(0, -1), ...half(sorted.toReversed()).slice(0, -1)];
}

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
  const data = types.map((type, position) => {
    const pieces = [...type.pieces].map(([coordinate, piece]) => [...coordinate.split(",").map(Number), piece]);
    return {
      id: position,
      source: type.source,
      width: type.width,
      height: type.height,
      minPieceX: type.minPieceX,
      minPieceY: type.minPieceY,
      pieceCount: type.pieceCount,
      fillColor: type.fillColor,
      hasHull: type.hasHull,
      isSmall: type.isSmall,
      isLeak: type.isLeak,
      leakKind: type.leakKind,
      hull: type.hasHull ? convexHull(pieces.map(([x, y]) => [x, y])) : null,
      pieces,
    };
  });
  return { types, index, data };
}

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
    this.addOverview(part, template, semantic);

    if (this.buffers.get(key).length >= 1024) this.flush(key);
    while (this.buffered > 8192) {
      let largestKey = null;
      for (const [candidate, entries] of this.buffers) {
        if (largestKey === null || entries.length > this.buffers.get(largestKey).length) largestKey = candidate;
      }
      this.flush(largestKey);
    }
  }

  addOverview(part, template, semantic) {
    const source = part.type.source ?? "";
    const verticalWall = source.endsWith("Wall vertical.txt");
    const horizontalWall = source.endsWith("Wall horizontal.txt");
    if (verticalWall || horizontalWall) {
      const orientation = verticalWall ? "v" : "h";
      const fixed = verticalWall ? part.minX : part.minY;
      const key = `${orientation},${template},${fixed}`;
      const current = this.overviewWalls.get(key);
      const start = verticalWall ? part.minY : part.minX;
      const end = verticalWall ? part.maxY : part.maxX;
      if (current) {
        current[3] = Math.min(current[3], start);
        current[4] = Math.max(current[4], end);
      } else this.overviewWalls.set(key, [orientation, template, fixed, start, end]);
      return;
    }
    if (part.type.isSmall || part.type.leakKind === "no-leak" || source.startsWith("Single Pieces/")) return;
    const states = semantic?.states?.length ? [...new Set(semantic.states)].sort((a, b) => a - b) : null;
    const connections = semantic?.connections?.length
      ? [...new Map(semantic.connections.map((edge) => [edge.join(","), edge])).values()] : null;
    const diagonals = semantic?.diagonals?.length ? [...new Set(semantic.diagonals)] : null;
    this.overviewComponents.push([template, part.minX, part.minY, states, connections, diagonals]);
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
  const target = path.join(OUTPUT, "positions", item.id);
  await rm(target, { recursive: true, force: true });
  await mkdir(path.join(target, "chunks"), { recursive: true });
  const spooler = new ChunkSpooler(target, templates, CHUNK_SIZE);
  const sourceMachine = await loadMachine(path.join(MACHINES, `${item.file}.json`));
  const machine = item.reduceRegisters ? sourceMachine.makeChessCompatibleMRegisters() : sourceMachine;
  const builder = new StateMachineBuilder(machine, library, {
    log() {},
    retainParts: false,
    onPart: (part, id, semantic) => spooler.add(part, id, semantic),
  }).build({ pipeMode: PipeMode.COUNT, fiftyMoveRule: item.fifty });
  const chunkManifest = await spooler.finish();

  const lines = [];
  const addLines = (rays, type, anchor, category, stateMap = null, connectionMap = null) => {
    const template = templates.index.get(type);
    for (const ray of rays) lines.push([
      template, ray.start[0], ray.start[1], ray.direction[0], ray.direction[1], ray.end,
      anchor[0], anchor[1], category, stateMap?.get(ray) ?? null,
      connectionMap?.get(ray) ?? null,
    ]);
  };
  addLines(builder.pipes, library.PIPE_VERTICAL_ATOM, library.PIPE_VERTICAL_ATOM.getPath("path")[1], "pipe", builder.pipeStates);
  const transitionPaths = [...builder.transitionPaths.values()].flat();
  const transitionConnections = new Map(transitionPaths.map((ray) => [ray,
    [...(builder.transitionPathConnections.get(ray) ?? [])].map((connection) => connection.split(",").map(Number))]));
  addLines(transitionPaths, library.DIAGONAL_PIPE_ATOM,
    library.DIAGONAL_PIPE_ATOM.getPath("path", [-1, 1])[1], "transition", null, transitionConnections);

  const registerRays = {};
  for (const [type, rays] of builder.registerDiagonals) {
    registerRays[type] = rays.map((ray) => [
      ray.start[0], ray.start[1], ray.direction[0], ray.direction[1], ray.end,
      builder.registerDiagonalStates.get(ray) ?? null,
    ]);
  }
  const states = builder.states.map((state, index) => {
    const parts = [builder.topBlocks.get(index), builder.middleBlocks.get(index), builder.bottomBlocks.get(index)]
      .filter(Boolean);
    return [index, index + 1,
      Math.min(...parts.map((part) => part.minX)), Math.max(...parts.map((part) => part.maxX)),
      Math.min(...parts.map((part) => part.minY)), Math.max(...parts.map((part) => part.maxY)), state];
  });
  const summary = builder.summary();
  const bounds = { minX: builder.minX, minY: builder.minY, maxX: builder.maxX, maxY: builder.maxY };
  const manifest = {
    version: 3,
    id: item.id,
    label: item.label,
    machine: item.file,
    registerCount: builder.numRegisters,
    pieceCount: summary.pieces,
    partCount: summary.parts,
    bounds,
    chunkSize: CHUNK_SIZE,
    maxComponentWidth: spooler.maxComponentWidth,
    maxComponentHeight: spooler.maxComponentHeight,
    fiftyMoveRule: item.fifty,
    startState: builder.startIndex,
    stateEntries: [...builder.stateEntries].map(([index, entry]) => [
      index, entry.minX, entry.maxX, entry.minY, entry.maxY,
    ]),
    markers: {
      whiteQueenStart: builder.whiteQueenStartPos,
      clockPawnStart: builder.clockPawnStart ?? null,
      registerQueens: builder.blackQueenStartPositions,
      registerSquares: builder.smallRegisterValueSquares,
      registerSquaresByRegister: builder.registerValueSquares,
      inputSquares: builder.smallInputSquares,
    },
    kings: spooler.kings,
    lines,
    registerRays,
    states,
    overview: {
      components: spooler.overviewComponents,
      walls: [...spooler.overviewWalls.values()],
    },
    generation: { components: "streamed-to-chunks", retainedInBuilder: false },
    chunks: chunkManifest,
  };
  await writeFile(path.join(target, "manifest.json"), JSON.stringify(manifest));
  console.log(`${item.label}: ${summary.pieces.toLocaleString()} pieces, ${Object.keys(chunkManifest).length} spatial chunks`);
  return { id: item.id, label: item.label, pieceCount: summary.pieces, bounds };
}

async function main() {
  await mkdir(path.join(OUTPUT, "positions"), { recursive: true });
  const library = await loadPieceLibrary();
  const templates = templateCatalog(library);
  await writeFile(path.join(OUTPUT, "templates.json"), JSON.stringify({ version: 2, templates: templates.data }));
  const catalog = [];
  for (const item of CASES) catalog.push(await exportPosition(item, library, templates));
  await writeFile(path.join(OUTPUT, "positions.json"), JSON.stringify({ version: 2, positions: catalog }));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
