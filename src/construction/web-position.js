import { MachinePieceType } from "./machine-pieces.js";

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

export function templateCatalog(library) {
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

export function addOverview(part, template, semantic) {
    const source = part.type.source ?? "";
    const verticalWall = source.endsWith("wall_vertical.txt");
    const horizontalWall = source.endsWith("wall_horizontal.txt");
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
    if (part.type.isSmall || part.type.leakKind === "no-leak" || source.startsWith("single_pieces/")) return;
    const states = semantic?.states?.length ? [...new Set(semantic.states)].sort((a, b) => a - b) : null;
    const connections = semantic?.connections?.length
      ? [...new Map(semantic.connections.map((edge) => [edge.join(","), edge])).values()] : null;
    const diagonals = semantic?.diagonals?.length ? [...new Set(semantic.diagonals)] : null;
    this.overviewComponents.push([template, part.minX, part.minY, states, connections, diagonals]);
  }

export function positionManifest(item, builder, library, templates, spooler, chunkManifest, chunkSize = 16384) {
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
    machine: item.machine,
    registerCount: builder.numRegisters,
    pieceCount: summary.pieces,
    partCount: summary.parts,
    bounds,
    chunkSize,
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
  return manifest;
}
