import { PositionStore } from "./position-store.js";
import { SparseGame } from "./game.js";
import { bindComponentLine, componentLineBindings, ComponentPlayback } from "./component-lines.js";
import { incrementLines } from "./inc-line.js";
import { instructionLines } from "./instruction-lines.js";
import { machineSnapshot, registerGuidesFor } from "./abstract-machine.js";

// Sandbox setup coordinates are separate from the named main-line destinations.
export function demoQueenPosition(instance) {
  if (instance.line.initialQueenSquare) return instance.square(instance.line.initialQueenSquare);
  const position = instance.line.demoQueenStart.map((coordinate, axis) => coordinate + instance.origin[axis]);
  if (!position.every(Number.isSafeInteger)) throw new Error("Demo queen coordinates are outside the exact integer range.");
  return position;
}

// A sandbox shares immutable template geometry, never the live game's overrides
// or history. No manifests, pipes, or other machine components are generated.
export async function createGateDemo(templates, binding = componentLineBindings[0], origin = [0, 0]) {
  const templateIndex = templates.findIndex(({ source }) => source === binding.source);
  if (templateIndex < 0) throw new Error("The gate's starting template is unavailable.");
  const component = [0, templateIndex, ...origin];
  const instance = bindComponentLine(component, templates, binding);
  const queenStart = demoQueenPosition(instance);
  const template = templates[templateIndex];
  const queenIndex = templates.length;
  const demoTemplates = [...templates, { source: "Tutorial state queen", width: 1, height: 1, pieces: [[0, 0, "queensW"]] }];
  const size = 16384;
  const alreadyHasQueen = template.pieces.some(([x,y,piece])=>piece==="queensW" && x+origin[0]===queenStart[0] && y+origin[1]===queenStart[1]);
  const components = [component, ...alreadyHasQueen ? [] : [[1, queenIndex, ...queenStart]]];
  const clockPawn = [origin[0]+template.width+12,origin[1]+template.height+12];
  if (instance.line.actors.clockPawn) {
    const pawnIndex = demoTemplates.length;
    demoTemplates.push({source:"Tutorial clock pawn",width:1,height:1,pieceCount:1,pieces:[[0,0,"pawnsW"]]});
    components.push([2,pawnIndex,...clockPawn]);
  }
  const groups = new Map();
  for (const item of components) {
    const key = `${Math.floor(item[2] / size)},${Math.floor(item[3] / size)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  // Match exported manifests' outer-edge convention for displayed dimensions.
  const bounds = { minX: origin[0], minY: origin[1], maxX: origin[0] + template.width, maxY: origin[1] + template.height };
  const manifest = {
    id: "component-demo", label: `Demo · ${instance.line.title}`, machine: "Component demonstration", tutorial: true,
    pieceCount: template.pieceCount + (alreadyHasQueen?0:1) + (instance.line.actors.clockPawn?1:0), bounds, chunkSize: size,
    maxComponentWidth: template.width, maxComponentHeight: template.height,
    chunks: Object.fromEntries([...groups.keys()].map((key) => [key, { file: "in-memory" }])),
    lines: [], registerRays: {}, states: [], stateEntries: [], startState: null,
    markers: { whiteQueenStart: queenStart, registerQueens: [], clockPawnStart: instance.line.actors.clockPawn ? clockPawn : null },
    kings: { white: [], black: [] }, fiftyMoveRule: instance.line.id.startsWith("fifty-"),
    overview: { components: [[templateIndex, ...origin, null, null, null]], walls: [] },
  };
  class DemoStore extends PositionStore {
    async loadChunk(key) {
      if (!this.chunkCache.has(key) && groups.has(key)) this.chunkCache.set(key, { components: groups.get(key), used: ++this.clock });
      return this.chunkCache.get(key)?.components ?? [];
    }
  }
  const store = new DemoStore(manifest, demoTemplates, "");
  const game = new SparseGame(store);
  const playback = await ComponentPlayback.attach(game, instance, { stateQueen: queenStart,clockPawn });
  return { store, game, playback };
}

// Reuse a machine's immutable geometry lazily, replacing only the four landmark
// starting pieces in private template instances. Reset/Undo remain ordinary game
// operations; no sparse teleports are needed to initialize the sandbox.
export async function createIncrementDemo(sourceStore, stateIndex = null, values = null) {
  const candidates = incrementLines(sourceStore.manifest, sourceStore.templates);
  return createInstructionDemo(sourceStore,stateIndex,values,candidates);
}

export async function createInstructionDemo(sourceStore, stateIndex = null, values = null, candidates = instructionLines(sourceStore.manifest,sourceStore.templates)) {
  candidates=candidates.filter(instance=>!instance.line.branch || instance.line.branch===((values?.[instance.line.registerIndex] ?? machineSnapshot(sourceStore.manifest).registers[instance.line.registerIndex])===0?"zero":"nonzero"));
  const candidate = candidates.find(({ state }) => state[0] === stateIndex) ?? candidates[0];
  if (!candidate) throw new Error("This machine has no recorded instruction matching the demo values.");
  const original = sourceStore.manifest;
  const oldPositions = [original.markers.whiteQueenStart, ...original.markers.registerQueens];
  const guides = registerGuidesFor(original);
  const newPositions = [demoQueenPosition(candidate), ...oldPositions.slice(1).map((point, index) => {
    if (!values) return [...point];
    const value = values[index];
    if (!Number.isSafeInteger(value) || value < 0) throw new Error("Demo register values must be nonnegative exact integers.");
    const guide = guides[index];
    const position = guide.base.map((coordinate, axis) => coordinate + value * guide.spacing * guide.ray[axis + 2]);
    if (!position.every(Number.isSafeInteger)) throw new Error("Demo register coordinates are outside the exact integer range.");
    return position;
  })];
  const demoTemplates = sourceStore.templates.map((template) => ({ ...template }));
  const replacements = new Map();
  const signature = (part) => `${part[0]}:${part[1]}:${part[2]},${part[3]}`;
  for (const point of oldPositions) {
    const bounds = { minX: point[0], maxX: point[0], minY: point[1], maxY: point[1] };
    await sourceStore.ensureBounds(bounds);
    const part = sourceStore.loadedComponents(bounds).find((item) => sourceStore.templates[item[1]].pieceMap.has(`${point[0] - item[2]},${point[1] - item[3]}`));
    if (!part) throw new Error("The demo cannot locate an original landmark queen.");
    const key = signature(part);
    let index = replacements.get(key);
    if (index === undefined) { index = demoTemplates.length; replacements.set(key, index); demoTemplates.push({ ...demoTemplates[part[1]] }); }
    const local = [point[0] - part[2], point[1] - part[3]];
    const template = demoTemplates[index];
    template.pieces = template.pieces.filter(([x, y]) => x !== local[0] || y !== local[1]);
    template.pieceCount = template.pieces.length;
  }
  const memory = new Map(), chunks = { ...original.chunks };
  for (const [index, point] of newPositions.entries()) {
    const templateIndex = demoTemplates.length;
    demoTemplates.push({ source: `Tutorial ${index ? "register" : "state"} queen`, width: 1, height: 1, pieceCount: 1,
      pieces: [[0, 0, index ? "queensB" : "queensW"]] });
    const key = point.map((value) => Math.floor(value / original.chunkSize)).join(",");
    if (!memory.has(key)) memory.set(key, []);
    memory.get(key).push([-1 - index, templateIndex, ...point]);
    chunks[key] ??= { file: "in-memory" };
  }
  const manifest = { ...original, chunks, id: "component-demo", tutorial: true, tutorialKind: "increment",
    label: `Demo · ${candidate.line.title}`, startState: candidate.state[0],
    markers: { ...original.markers, whiteQueenStart: newPositions[0], registerQueens: newPositions.slice(1) } };
  class IncrementDemoStore extends PositionStore {
    async loadChunk(key) {
      if (this.chunkCache.has(key)) return super.loadChunk(key);
      if (this.chunkPromises.has(key)) return this.chunkPromises.get(key);
      const promise = (async () => {
        let parts = [];
        if (original.chunks[key]) {
          const response = sourceStore.chunks
            ? { ok: Object.hasOwn(sourceStore.chunks, key), json: async () => sourceStore.chunks[key] }
            : await fetch(`${this.baseUrl}/${original.chunks[key].file}`);
          if (!response.ok) throw new Error(`Could not load demo chunk ${key}.`);
          parts = (await response.json()).map((part) => replacements.has(signature(part))
            ? [part[0], replacements.get(signature(part)), part[2], part[3]] : part);
        }
        parts.push(...memory.get(key) ?? []);
        this.chunkCache.set(key, { components: parts, used: ++this.clock });
        this.evict(new Set([key]));
        return parts;
      })();
      this.chunkPromises.set(key, promise);
      try { return await promise; } finally { this.chunkPromises.delete(key); }
    }
  }
  const store = new IncrementDemoStore(manifest, demoTemplates, sourceStore.baseUrl);
  const game = new SparseGame(store);
  const instance = instructionLines(manifest, demoTemplates).find(({ state,line }) => state[0] === candidate.state[0] && line.branch===candidate.line.branch);
  const snapshot = machineSnapshot(manifest);
  const playback = await ComponentPlayback.attach(game, instance, {
    stateQueen: snapshot.positions[0], registerQueen: snapshot.positions[instance.line.registerIndex + 1],
  });
  return { store, game, playback };
}
