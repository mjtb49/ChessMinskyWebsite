import { State } from "./state.js";
import { directionKey } from "./chess-ray.js";

function assert(condition, message = "Assertion failed") {
  if (!condition) throw new Error(message);
}

function parseCoord(value) {
  const result = value.split(",").map(Number);
  assert(result.length === 2 && result.every(Number.isInteger), `Invalid coordinate: ${value}`);
  return result;
}

function itemAt(items, index) {
  const resolved = index < 0 ? items.length + index : index;
  return items[resolved];
}

const DIRECTION_NAMES = Object.freeze({
  north: [0, 1], northwest: [-1, 1], west: [-1, 0], southwest: [-1, -1],
  south: [0, -1], southeast: [1, -1], east: [1, 0], northeast: [1, 1],
});

export class MachinePieceType {
  constructor(width, height, minPieceX, minPieceY, paths, source = null) {
    Object.assign(this, { width, height, minPieceX, minPieceY, paths, source });
    this.mark = null;
    this.fillColor = "gray";
    this.pieces = new Map();
    this.pieceCount = 0;
    this.hasHull = false;
    this.isSmall = false;
    this.isLeak = false;
    this.leakKind = null;
  }

  markPoint(x, y) { this.mark = [x, y]; return this; }
  color(fillColor) { this.fillColor = fillColor; return this; }
  useConvex() { this.hasHull = true; return this; }
  small() { this.isSmall = true; return this; }
  leak(kind = "leak") { this.isLeak = true; this.leakKind = kind; return this; }

  setBuildInstructions(pieces) {
    this.pieces = pieces;
    this.pieceCount = pieces.size;
    return this;
  }

  make(x, y) { return new MachinePiece(x, y, this); }

  makeWithMarkAtPoint(x, y) {
    assert(this.mark !== null, `Piece type ${this.source} has no center mark`);
    return this.make(x - this.mark[0], y - this.mark[1]);
  }

  makeWithPathAtPoint(x, y, pathType, pathDirection = null, pathIndex = null) {
    const [, point] = this.getPath(pathType, pathDirection, pathIndex);
    return this.make(x - point[0], y - point[1]);
  }

  getPath(pathType, pathDirection = null, pathIndex = null) {
    const directions = this.paths.get(pathType);
    assert(directions, `Piece type ${this.source} has no ${pathType} path`);
    if (pathDirection === null) {
      let count = 0;
      for (const [key, locations] of directions) {
        count += locations.length;
        if (locations.length > 0) pathDirection = key.split(",").map(Number);
      }
      assert(count === 1, `Expected one ${pathType} path on ${this.source}; got ${count}`);
    }
    const locations = directions.get(directionKey(pathDirection)) ?? [];
    if (pathIndex === null) {
      assert(locations.length === 1, `Expected one matching ${pathType} path on ${this.source}; got ${locations.length}`);
      pathIndex = 0;
    }
    const point = itemAt(locations, pathIndex);
    assert(point !== undefined, `Bad ${pathType} path index ${pathIndex} on ${this.source}`);
    return [[...pathDirection], point];
  }
}

export class MachinePiece {
  constructor(x, y, type) {
    this.minX = x;
    this.minY = y;
    this.maxX = x + type.width;
    this.maxY = y + type.height;
    this.width = type.width;
    this.height = type.height;
    this.type = type;
  }

  contains(x, y) {
    return this.minX <= x && x < this.maxX && this.minY <= y && y < this.maxY;
  }

  intersects(other, precise = false) {
    if (!precise) {
      return this.minX - other.maxX < 0 && 0 < this.maxX - other.minX
        && this.minY - other.maxY < 0 && 0 < this.maxY - other.minY;
    }
    for (const key of this.type.pieces.keys()) {
      const [x, y] = parseCoord(key);
      const translated = `${x + this.minX - other.minX},${y + this.minY - other.minY}`;
      if (other.type.pieces.has(translated)) return true;
    }
    return false;
  }

  getMark() {
    return [this.type.mark[0] + this.minX, this.type.mark[1] + this.minY];
  }

  getPath(pathType, pathDirection = null, pathIndex = null) {
    const [direction, point] = this.type.getPath(pathType, pathDirection, pathIndex);
    return [direction, [point[0] + this.minX, point[1] + this.minY]];
  }

  getPathStarts(pathType, pathDirection = null) {
    const directions = this.type.paths.get(pathType);
    if (!directions) return [];
    const result = [];
    const entries = pathDirection === null
      ? directions.values()
      : [directions.get(directionKey(pathDirection)) ?? []];
    for (const locations of entries) {
      for (const point of locations) result.push([point[0] + this.minX, point[1] + this.minY]);
    }
    return result;
  }

  sharesTransitionBoundary(other) {
    const transition = /^Transitions\/(Crossing|Diagonal (Turn|Merger)-[LR]|Transition (Entrance|Exit))/;
    if (!transition.test(this.type.source) || !transition.test(other.type.source)) return false;
    const width = Math.min(this.maxX, other.maxX) - Math.max(this.minX, other.minX);
    const height = Math.min(this.maxY, other.maxY) - Math.max(this.minY, other.minY);
    if (width <= 0 || height <= 0 || (width !== 1 && height !== 1)) return false;
    const ports = (part) => ["path", "pathEntrance", "pathExit"].flatMap((key) => part.getPathStarts(key));
    const otherPorts = ports(other);
    if (!ports(this).some(([x, y]) => otherPorts.some(([ox, oy]) => x === ox && y === oy))) return false;
    // The revised transition spacing can join two gadgets on the same port
    // square. Only their matching boundary pawns may occupy the shared seam.
    for (const [key, piece] of this.type.pieces) {
      const [x, y] = parseCoord(key);
      const counterpart = other.type.pieces.get(`${x + this.minX - other.minX},${y + this.minY - other.minY}`);
      if (counterpart !== undefined && (counterpart !== piece || !/^pawns[WB]$/.test(piece))) return false;
    }
    return true;
  }

  attachNextTo(newPieceType, direction, alignToEdge = -1) {
    const offsetsX = alignToEdge === 1
      ? [this.width - newPieceType.width, this.width, -newPieceType.width]
      : [0, this.width, -newPieceType.width];
    const offsetsY = alignToEdge === 1
      ? [this.height - newPieceType.height, this.height, -newPieceType.height]
      : [0, this.height, -newPieceType.height];
    return newPieceType.make(this.minX + itemAt(offsetsX, direction[0]), this.minY + itemAt(offsetsY, direction[1]));
  }

  attachToPath(newPieceType, pathType, pathDirection = null, pathIndex = null) {
    assert(pathDirection !== null, "attachToPath requires a direction");
    const oldPoint = this.type.getPath(pathType, pathDirection, pathIndex)[1];
    let candidateDirection = pathDirection;
    let offset = pathDirection;
    let compatible;
    if (pathType === "pathExit") compatible = ["pathEntrance"];
    else if (pathType === "pathEntrance") {
      compatible = ["pathExit"];
      offset = [-pathDirection[0], -pathDirection[1]];
    } else if (pathType === "wall") {
      compatible = ["wall"];
      candidateDirection = [-pathDirection[0], -pathDirection[1]];
    } else throw new Error(`Unsupported attachment path type: ${pathType}`);

    const candidates = [];
    for (const type of compatible) {
      const pathMap = newPieceType.paths.get(type);
      if (pathMap) candidates.push(...(pathMap.get(directionKey(candidateDirection)) ?? []));
    }
    assert(candidates.length === 1, `Expected one attachment candidate; got ${candidates.length}`);
    const newPoint = candidates[0];
    return newPieceType.make(
      oldPoint[0] + this.minX - newPoint[0] + offset[0],
      oldPoint[1] + this.minY - newPoint[1] + offset[1],
    );
  }

  toNaviaryString(excludedSquares = null) {
    const names = Object.freeze({
      pawnsB: "p", pawnsW: "P", bishopsB: "b", bishopsW: "B",
      knightsB: "n", knightsW: "N", rooksB: "r", rooksW: "R",
      queensB: "q", queensW: "Q", kingsB: "k", kingsW: "K",
    });
    const pieces = [];
    for (const [key, piece] of this.type.pieces) {
      if (excludedSquares?.has(key)) continue;
      const [x, y] = parseCoord(key);
      pieces.push(`${names[piece]}${x + this.minX},${y + this.minY}`);
    }
    return pieces.join("|");
  }

  toString() {
    return `Piece with min coord ${this.minX} ${this.minY} and max coord ${this.maxX} ${this.maxY}`;
  }
}

export async function loadMachinePieceType(path, loadJson) {
  const data = await loadJson(path);
  const entries = Object.entries(data.startingPosition);
  const coordinates = entries.map(([key]) => parseCoord(key));
  const xs = coordinates.map(([x]) => x);
  const ys = coordinates.map(([, y]) => y);
  const pieces = new Map(entries);
  const paths = new Map();
  for (const [pathType, byDirection] of Object.entries(data.flags ?? {})) {
    if (pathType === "center") continue;
    const directionMap = new Map();
    for (const [directionName, locations] of Object.entries(byDirection)) {
      directionMap.set(directionKey(DIRECTION_NAMES[directionName]), locations.map(parseCoord));
    }
    paths.set(pathType, directionMap);
  }
  const type = new MachinePieceType(
    Math.max(...xs) + 1,
    Math.max(...ys) + 1,
    Math.min(...xs),
    Math.min(...ys),
    paths,
    path,
  ).setBuildInstructions(pieces);
  const center = data.flags?.center?.north;
  if (center?.length) type.markPoint(...parseCoord(center[0]));
  return type;
}

export async function createPieceLibrary(loadJson) {
  const load = (path) => loadMachinePieceType(path, loadJson);
  const library = {};
  library.INC_TOP = await load("State Caps/INC State Top.txt");
  library.JZDEC_TOP = await load("State Caps/JZDEC State Top.txt");
  library.BLACK_IO_TOP = await load("State Caps/Black Input State Top.txt");
  library.WHITE_IO_TOP = library.INC_TOP;
  library.HALT_TOP = await load("State Caps/HALT State Top.txt");
  library.TOPS = new Map([[State.INC, library.INC_TOP], [State.JZ_DEC, library.JZDEC_TOP],
    [State.BLACK_IO, library.BLACK_IO_TOP], [State.WHITE_IO, library.WHITE_IO_TOP], [State.HALT, library.HALT_TOP]]);

  library.INC_MIDDLE = await load("Misc/INC State Middle.txt");
  library.JZDEC_MIDDLE = await load("Misc/JZDEC State Middle.txt");
  library.BLACK_IO_MIDDLE = await load("Misc/Black Input State Middle.txt");
  library.WHITE_IO_MIDDLE = library.INC_MIDDLE;
  library.HALT_MIDDLE = await load("Misc/HALT State Middle.txt");
  library.MIDDLES = new Map([[State.INC, library.INC_MIDDLE], [State.JZ_DEC, library.JZDEC_MIDDLE],
    [State.BLACK_IO, library.BLACK_IO_MIDDLE], [State.WHITE_IO, library.WHITE_IO_MIDDLE], [State.HALT, library.HALT_MIDDLE]]);

  library.INC_BOTTOM = await load("State Caps/INC State Bottom.txt");
  library.JZDEC_BOTTOM = await load("State Caps/JZDEC State Bottom.txt");
  library.WHITE_IO_BOTTOM = library.INC_BOTTOM;
  library.BLACK_IO_BOTTOM = await load("State Caps/Black Input State Bottom.txt");
  library.HALT_BOTTOM = await load("State Caps/HALT State Bottom.txt");
  library.BOTTOMS = new Map([[State.WHITE_IO, library.WHITE_IO_BOTTOM], [State.JZ_DEC, library.JZDEC_BOTTOM],
    [State.INC, library.INC_BOTTOM], [State.BLACK_IO, library.BLACK_IO_BOTTOM], [State.HALT, library.HALT_BOTTOM]]);

  library.TRANSITION_ENTRANCES = new Map([
    [true, await load("Transitions/Transition Entrance-R.txt")],
    [false, await load("Transitions/Transition Entrance-L.txt")],
  ]);
  library.TRANSITION_ENTRANCES_WHITE_IO = new Map([
    [true, await load("Transitions/Transition Entrance-R with White Input.txt")],
    [false, await load("Transitions/Transition Entrance-L with White Input.txt")],
  ]);
  library.TRANSITION_EXITS = new Map([
    [3, await load("Transitions/Transition Exit.txt")], [2, await load("Transitions/Transition Exit-R.txt")],
    [1, await load("Transitions/Transition Exit-L.txt")], [0, await load("Transitions/Transition Exit-START.txt")],
  ]);
  library.TRANSITION_EXITS_WHITE_IO = new Map([
    [3, await load("Transitions/Transition Exit with White Input.txt")],
    [2, await load("Transitions/Transition Exit-R with White Input.txt")],
    [1, await load("Transitions/Transition Exit-L with White Input.txt")],
    [0, await load("Transitions/Transition Exit-START with White Input.txt")],
  ]);
  library.TRANSITION_HORIZONTAL_WHITE_IO = await load("Transitions/Horizontal White Input Connector.txt");
  library.TURN_LEFT = (await load("Transitions/Diagonal Turn-L.txt")).useConvex();
  library.TURN_RIGHT = (await load("Transitions/Diagonal Turn-R.txt")).useConvex();
  library.MERGE_LEFT = (await load("Transitions/Diagonal Merger-L.txt")).useConvex();
  library.MERGE_RIGHT = (await load("Transitions/Diagonal Merger-R.txt")).useConvex();
  library.CROSSING = (await load("Transitions/Crossing.txt")).small();
  library.DIAGONAL_PIPE_ATOM = (await load("Transitions/Diagonal Pipe Quantum.txt")).small();

  library.WALL_BOTTOM_RIGHT = await load("Misc/Wall Bottom Right Corner.txt");
  library.WALL_BOTTOM_LEFT = await load("Misc/Wall Bottom Left Corner.txt");
  library.WALL_HOLE_RIGHT = (await load("Misc/Wall Hole-R.txt")).color("white");
  library.WALL_HOLE_LEFT = (await load("Misc/Wall Hole-L.txt")).color("white");
  library.WALL_T_RIGHT = await load("Misc/Wall Right T.txt");
  library.WALL_T_LEFT = await load("Misc/Wall Left T.txt");
  library.WALL_UPPER_RIGHT = await load("Misc/Wall Top Right Corner.txt");
  library.WALL_UPPER_LEFT = await load("Misc/Wall Top Left Corner.txt");
  library.WALL_HORIZONTAL = await load("Misc/Wall horizontal.txt");
  library.WALL_VERT = await load("Misc/Wall vertical.txt");
  library.BLACK_IO_STATE_BLOCK = await load("State Blocks/Black input gate.txt");
  library.JZDEC_STATE_BLOCK = (await load("State Blocks/JZ.txt")).useConvex();
  library.GATE_BOTTOM_TOP = (await load("State Blocks/Gate Bottom to Top.txt")).color("yellow");

  library.LEAK_SE_NW = (await load("Misc/Pipe-L (leak).txt")).color("white").leak("leak");
  library.NO_LEAK_SE_NW = (await load("Misc/Pipe-L (no leak).txt")).color("black").leak("no-leak");
  library.LEAK_SW_NE = (await load("Misc/Pipe-R (leak).txt")).color("white").leak("leak");
  library.NO_LEAK_SW_NE = (await load("Misc/Pipe-R (no leak).txt")).color("black").leak("no-leak");
  library.PIPE_VERTICAL_ATOM = (await load("Misc/Pipe Quantum.txt")).small();
  library.WHITE_PAWN = await load("Single Pieces/White Pawn.txt");
  library.BLACK_PAWN = await load("Single Pieces/Black Pawn.txt");
  library.WHITE_QUEEN = await load("Single Pieces/White Queen.txt");
  library.BLACK_QUEEN = await load("Single Pieces/Black Queen.txt");
  library.FIFTY_MOVE_RULE = (await load("Transitions/50-Move-Rule Gate .txt")).color("yellow");
  library.BISHOP_LOCK = await load("Transitions/Bishop Lock.txt");
  library.FIFTY_MOVE_RULE_START = (await load("Transitions/50-Move-Rule Gate-START.txt")).color("orange");
  if (library.FIFTY_MOVE_RULE_START.mark === null) {
    // The START variant identifies its active queen even without a center flag.
    const starts = [...library.FIFTY_MOVE_RULE_START.pieces].filter(([point, piece]) =>
      piece === "queensW" && library.FIFTY_MOVE_RULE.pieces.get(point) !== "queensW");
    assert(starts.length === 1, "Expected one starting queen in the 50-move START gate");
    library.FIFTY_MOVE_RULE_START.markPoint(...parseCoord(starts[0][0]));
  }
  return Object.freeze(library);
}
