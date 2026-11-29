import { State, formatState } from "./state.js";
import { MinskyMachine } from "./minsky-machine.js";
import { ChessRay, coordEqual, directionKey, segment } from "./chess-ray.js";

export const N = Object.freeze([0, 1]);
export const S = Object.freeze([0, -1]);
export const E = Object.freeze([1, 0]);
export const W = Object.freeze([-1, 0]);
export const NE = Object.freeze([1, 1]);
export const SE = Object.freeze([1, -1]);
export const NW = Object.freeze([-1, 1]);
export const SW = Object.freeze([-1, -1]);
const DIRECTIONS = [N, S, E, W, NE, NW, SE, SW];

const CHUNK_SIZE = 16;
const DIAGONAL_HEIGHT = 40;
const PIPE_GAP = 44;
const PIPE_OFFSET = 22;
const NUM_REGISTER_SQUARES_TO_DRAW = 100;
export const REQUIRED_REGISTERS = 3;

export const DiagonalType = Object.freeze({ S: "S", A: "A", B: "B", JA: "JA", JB: "JB", R: "R", C: "C" });
export const PipeMode = Object.freeze({ NONE: "none", COUNT: "count", BUILD: "build" });

const FIFTY_MOVE_RULE_DELAYS = new Map([
  [State.INC, [3]], [State.HALT, []], [State.JZ_DEC, [1, 2]],
  [State.WHITE_IO, [3]], [State.BLACK_IO, [1]],
]);

function assert(condition, message = "Assertion failed") {
  if (!condition) throw new Error(message);
}

function chunkKey(x, y) {
  return `${x},${y}`;
}

function floorDiv(value, divisor) {
  return Math.floor(value / divisor);
}

function formatValue(value) {
  if (Array.isArray(value)) return `[${value.map(formatValue).join(", ")}]`;
  if (Object.values(State).includes(value)) return formatState(value);
  if (typeof value === "string") return `'${value}'`;
  return String(value);
}

export function formatStates(states) {
  return formatValue(states);
}

export class StateMachineBuilder {
  constructor(machine, pieceLibrary, { log = console.log, onPart = null, retainParts = true } = {}) {
    if (!machine.isChessCompatible) {
      throw new Error("Call makeChessCompatibleMRegisters() before constructing a builder for this machine.");
    }
    if (machine.registers.size !== REQUIRED_REGISTERS) {
      throw new Error(`The chess construction requires exactly ${REQUIRED_REGISTERS} registers; received ${machine.registers.size}`);
    }
    this.p = pieceLibrary;
    this.log = log;
    this.onPart = onPart;
    this.retainParts = retainParts;
    this.numRegisters = machine.registers.size;
    [this.states, this.startIndex, this.initialRegisters] = StateMachineBuilder.relabelMachine(machine);
    this.machine = new MinskyMachine(
      new Map(this.states.map((value, index) => [String(index), value])),
      String(this.startIndex),
      new Map(this.initialRegisters.map((value, index) => [String(index), value])),
    );

    this.parts = [];
    this.sharedBoundaryPieces = new WeakMap();
    this.transitionJunctionTypes = new Set([
      ...pieceLibrary.TRANSITION_ENTRANCES.values(), ...pieceLibrary.TRANSITION_ENTRANCES_WHITE_IO.values(),
      ...pieceLibrary.TRANSITION_EXITS.values(), ...pieceLibrary.TRANSITION_EXITS_WHITE_IO.values(),
      pieceLibrary.CROSSING, pieceLibrary.TURN_LEFT, pieceLibrary.TURN_RIGHT,
      pieceLibrary.MERGE_LEFT, pieceLibrary.MERGE_RIGHT,
    ]);
    this.totalParts = 0;
    this.chunks = new Map();
    this.minX = 0; this.maxX = 0; this.minY = 0; this.maxY = 0;
    this.topBlocks = new Map();
    this.jzdecBricks = new Map();
    this.blackInputBlocks = new Map();
    this.stateEntries = new Map();
    this.middleBlocks = new Map();
    this.bottomBlocks = new Map();
    this.pipes = [];
    this.pipeStates = new Map();
    this.transitionPaths = new Map([[directionKey(NW), []], [directionKey(NE), []], [directionKey(SW), []], [directionKey(SE), []]]);
    this.transitionPathConnections = new Map();
    this.registerDiagonals = new Map(Object.values(DiagonalType).map((type) => [type, []]));
    this.registerDiagonalStates = new Map();
    this.pieceCount = 0;
    this.fiftyMoveRule = false;
    this.pipeMode = PipeMode.BUILD;
    this.debugMode = false;
    this.whiteQueenStartPos = null;
    this.blackQueenStartPositions = Array(REQUIRED_REGISTERS).fill(null);
    this.smallRegisterValueSquares = [];
    this.registerValueSquares = Array.from({ length: REQUIRED_REGISTERS }, () => []);
    this.smallInputSquares = [];
  }

  static relabelMachine(machine) {
    const states = [];
    const initialRegisters = [];
    const stateNames = new Map();
    const registerNames = new Map([[machine.defaultInputRegister, 0]]);
    initialRegisters.push(machine.registers.get(machine.defaultInputRegister));
    for (const [name, value] of machine.registers) {
      if (!registerNames.has(name)) {
        registerNames.set(name, initialRegisters.length);
        initialRegisters.push(value);
      }
    }
    for (const [name, state] of machine.states) {
      stateNames.set(name, states.length);
      states.push(state);
    }
    for (let index = 0; index < states.length; index += 1) {
      const state = states[index];
      switch (state[0]) {
        case State.JZ_DEC:
          states[index] = [state[0], registerNames.get(state[1]), [stateNames.get(state[2][0])], [stateNames.get(state[3][0])]];
          break;
        case State.INC:
        case State.WHITE_IO:
          states[index] = [state[0], registerNames.get(state[1]), [stateNames.get(state[2][0])]];
          break;
        case State.HALT:
          states[index] = [State.HALT];
          break;
        case State.BLACK_IO:
          states[index] = [State.BLACK_IO, [stateNames.get(state[1][0])]];
          break;
        default:
          throw new Error(`Unexpected state ${state[0]}`);
      }
    }
    const startIndex = stateNames.get(machine.currentState);
    let newIndex = 0;
    const reordered = [];
    const oldToNew = new Map();
    for (const stateType of [State.HALT, State.INC, State.WHITE_IO, State.JZ_DEC, State.BLACK_IO]) {
      for (let oldIndex = 0; oldIndex < states.length; oldIndex += 1) {
        if (states[oldIndex][0] === stateType) {
          oldToNew.set(oldIndex, newIndex++);
          reordered.push(states[oldIndex]);
        }
      }
    }
    const result = reordered.map((state) => state.map((value) => Array.isArray(value) ? [oldToNew.get(value[0])] : value));
    return [result, oldToNew.get(startIndex), initialRegisters];
  }

  addTransitionPath(ray, connection) {
    const paths = this.transitionPaths.get(directionKey(ray.direction));
    const connectionKey = connection.join(",");
    for (let index = 0; index < paths.length; index += 1) {
      const path = paths[index];
      assert(!path.isUnbounded());
      if (path.containsPoint(ray.start) && path.containsPoint(ray.getEnd())) {
        this.transitionPathConnections.get(path).add(connectionKey);
        return;
      }
      if (ray.containsPoint(path.start) && ray.containsPoint(path.getEnd())) {
        const connections = this.transitionPathConnections.get(path);
        connections.add(connectionKey);
        this.transitionPathConnections.delete(path);
        paths[index] = ray;
        this.transitionPathConnections.set(ray, connections);
        return;
      }
    }
    paths.push(ray);
    this.transitionPathConnections.set(ray, new Set([connectionKey]));
  }

  addStatePipes(stateIndex, ...pipes) {
    for (const pipe of pipes) {
      this.pipes.push(pipe);
      this.pipeStates.set(pipe, stateIndex);
    }
  }

  addPiece(piece, preciseIntersectionCheck = false, metadata = null) {
    // Transition junctions may share their boundary pawns. Count each physical
    // pawn once without retaining a board-sized set (COUNT builds may be huge).
    const neighbors = this.transitionJunctionTypes.has(piece.type) ? new Set() : null;
    const sharedPieces = neighbors ? new Set() : null;
    this.minX = Math.min(piece.minX, this.minX);
    this.minY = Math.min(piece.minY, this.minY);
    this.maxX = Math.max(piece.maxX, this.maxX);
    this.maxY = Math.max(piece.maxY, this.maxY);
    const partId = this.totalParts++;
    if (this.retainParts) this.parts.push(piece);
    if (this.onPart) this.onPart(piece, partId, metadata);
    this.pieceCount += piece.type.pieceCount;
    for (let x = floorDiv(piece.minX, CHUNK_SIZE); x <= floorDiv(piece.maxX, CHUNK_SIZE); x += 1) {
      for (let y = floorDiv(piece.minY, CHUNK_SIZE); y <= floorDiv(piece.maxY, CHUNK_SIZE); y += 1) {
        const key = chunkKey(x, y);
        const chunk = this.chunks.get(key);
        if (chunk === undefined) this.chunks.set(key, [piece]);
        else {
          if (this.debugMode || neighbors) {
            for (const other of chunk) {
              if (neighbors?.has(other)) continue;
              neighbors?.add(other);
              const intersects = piece.intersects(other, preciseIntersectionCheck);
              const shared = intersects && piece.sharesTransitionBoundary(other);
              if (this.debugMode) assert(!intersects || shared, `Intersection: ${other}\n${piece}`);
              if (shared && sharedPieces) {
                for (const [key, name] of piece.type.pieces) {
                  const [px, py] = key.split(",").map(Number);
                  if (other.type.pieces.get(`${px + piece.minX - other.minX},${py + piece.minY - other.minY}`) === name) {
                    sharedPieces.add(key);
                  }
                }
              }
            }
          }
          chunk.push(piece);
        }
      }
    }
    if (sharedPieces?.size) {
      this.pieceCount -= sharedPieces.size;
      this.sharedBoundaryPieces.set(piece, sharedPieces);
    }
  }

  contains(x, y) {
    const chunk = this.chunks.get(chunkKey(floorDiv(x, CHUNK_SIZE), floorDiv(y, CHUNK_SIZE)));
    return chunk?.some((piece) => piece.contains(x, y)) ?? false;
  }

  canPlace(piece, preciseIntersectionCheck = false) {
    for (let x = floorDiv(piece.minX, CHUNK_SIZE); x <= floorDiv(piece.maxX, CHUNK_SIZE); x += 1) {
      for (let y = floorDiv(piece.minY, CHUNK_SIZE); y <= floorDiv(piece.maxY, CHUNK_SIZE); y += 1) {
        const chunk = this.chunks.get(chunkKey(x, y));
        if (chunk?.some((other) => piece.intersects(other, preciseIntersectionCheck))) return false;
      }
    }
    return true;
  }

  debugPaths() {
    const incomplete = { pathEntrance: 0, pathExit: 0, wall: 0 };
    const valid = { pathEntrance: ["pathExit", "path"], pathExit: ["pathEntrance", "path"], wall: ["wall"] };
    for (const key of Object.keys(incomplete)) {
      for (const part of this.parts) {
        if (!part.type.paths.has(key)) continue;
        for (const direction of DIRECTIONS) {
          for (const rawStart of part.getPathStarts(key, direction)) {
            const multiplier = key === "pathEntrance" ? -1 : 1;
            const start = [rawStart[0] + multiplier * direction[0], rawStart[1] + multiplier * direction[1]];
            const chunk = this.chunks.get(chunkKey(floorDiv(start[0], CHUNK_SIZE), floorDiv(start[1], CHUNK_SIZE)));
            let found = false;
            for (const candidate of chunk ?? []) {
              for (const targetKey of valid[key]) {
                if (candidate.getPathStarts(targetKey).some((point) => coordEqual(start, point))) found = true;
              }
            }
            if (!found && key !== "wall") {
              const shared = this.chunks.get(chunkKey(floorDiv(rawStart[0], CHUNK_SIZE), floorDiv(rawStart[1], CHUNK_SIZE)));
              found = (shared ?? []).some((candidate) => candidate !== part && part.sharesTransitionBoundary(candidate)
                && valid[key].some((targetKey) => candidate.getPathStarts(targetKey).some((point) => coordEqual(rawStart, point))));
            }
            if (!found) incomplete[key] += 1;
          }
        }
      }
    }
    this.log(`Disconnected path counts: {'pathEntrance': ${incomplete.pathEntrance}, 'pathExit': ${incomplete.pathExit}, 'wall': ${incomplete.wall}}`);
    return incomplete;
  }

  buildTop() {
    let last = this.p.TOPS.get(this.states[0][0]).make(0, 0);
    this.addPiece(last, false, { states: [0] });
    this.topBlocks.set(0, last);
    for (let index = 1; index < this.states.length; index += 1) {
      last = last.attachToPath(this.p.TOPS.get(this.states[index][0]), "wall", E);
      this.addPiece(last, false, { states: [index] });
      this.topBlocks.set(index, last);
    }
  }

  buildTransitions() {
    const entrances = [];
    const exits = [];
    this.addTransitionDoors(entrances, exits);
    for (let index = 0; index < entrances.length; index += 1) {
      for (const [entrance, target, pointsEast] of entrances[index]) {
        const ent = entrance.getPath("pathExit", pointsEast ? NE : NW);
        const ex = exits[target].getPath("pathEntrance", pointsEast ? SE : SW);
        const entrancePath = new ChessRay(...ent);
        const intersection = entrancePath.intersectionPoint(new ChessRay([-ex[0][0], -ex[0][1]], ex[1]));
        assert(intersection !== null, "Transition entrance and exit did not intersect");
        entrancePath.setEndpoint(intersection);
        const exitPath = segment(intersection, ex[1]);
        this.addTransitionPath(entrancePath, [index, target]);
        this.addTransitionPath(exitPath, [index, target]);
        if (this.pipeMode === PipeMode.NONE) this.placeTransitionBlock(...intersection);
      }
    }
    if (this.pipeMode !== PipeMode.NONE) {
      const left = [...this.transitionPaths.get(directionKey(NW)), ...this.transitionPaths.get(directionKey(SE))];
      const right = [...this.transitionPaths.get(directionKey(NE)), ...this.transitionPaths.get(directionKey(SW))];
      for (const a of left) for (const b of right) {
        const point = a.intersectionPoint(b);
        if (point !== null) this.placeTransitionBlock(...point);
      }
    }
  }

  placeTransitionBlock(x, y) {
    if (this.contains(x, y)) return true;
    const paths = [];
    for (const candidates of this.transitionPaths.values()) {
      for (const path of candidates) if (path.containsPoint([x, y])) paths.push([path.direction, path]);
    }
    assert(paths.length === 2, `Expected two paths at ${x},${y}; got ${paths.length}`);
    const firstEnds = paths[0][1].hasEndpoint([x, y]);
    const secondEnds = paths[1][1].hasEndpoint([x, y]);
    const pathConnections = paths.map(([, path]) => this.transitionPathConnections.get(path));
    // Shared pipe segments also carry routes that merge farther along. A turn
    // or merger connects only the route present on both incident segments.
    const connectionKeys = firstEnds || secondEnds
      ? new Set([...pathConnections[0]].filter((key) => pathConnections[1].has(key)))
      : new Set(pathConnections.flatMap((connections) => [...connections]));
    const connections = [...connectionKeys].map((key) => key.split(",").map(Number));
    const states = [...new Set(connections.flat())];
    const metadata = { states, connections };
    if (firstEnds && secondEnds) {
      const type = directionKey(paths[0][0]) === directionKey(SE) || directionKey(paths[0][0]) === directionKey(NE)
        ? this.p.TURN_RIGHT : this.p.TURN_LEFT;
      this.addPiece(type.makeWithMarkAtPoint(x, y), false, metadata);
    } else if (!firstEnds && !secondEnds) {
      if (this.pipeMode !== PipeMode.NONE) this.addPiece(this.p.CROSSING.makeWithMarkAtPoint(x, y), false, metadata);
    } else {
      const mergeDirection = firstEnds ? paths[0][0] : paths[1][0];
      if (directionKey(mergeDirection) === directionKey(NW)) this.addPiece(this.p.MERGE_LEFT.makeWithMarkAtPoint(x, y), false, metadata);
      else if (directionKey(mergeDirection) === directionKey(NE)) this.addPiece(this.p.MERGE_RIGHT.makeWithMarkAtPoint(x, y), false, metadata);
      else throw new Error("Illegal merge");
    }
    return true;
  }

  addTransitionDoors(transitionEntrances, transitionExits) {
    // All doors share two elevations. Derive their offset from the horizontal
    // White-input corridor so the shortened templates still meet exactly.
    const whiteEntrance = this.p.TRANSITION_ENTRANCES_WHITE_IO.get(true);
    const whiteExit = this.p.TRANSITION_EXITS_WHITE_IO.get(3);
    const horizontalHeight = whiteEntrance.getPath("pathExit", E)[1][1]
      - whiteEntrance.getPath("pathEntrance", N)[1][1];
    const exitOffset = horizontalHeight - (whiteExit.getPath("pathEntrance", E)[1][1]
      - whiteExit.getPath("pathExit", S)[1][1]);
    const lockPorts = this.p.BISHOP_LOCK.paths.get("path").get(directionKey(N));
    assert(lockPorts.length === 2 && lockPorts[0][0] === lockPorts[1][0], "Expected two vertical Bishop Lock ports");
    const northIndex = lockPorts[0][1] > lockPorts[1][1] ? 0 : 1;
    const southIndex = 1 - northIndex;
    const lockHeight = lockPorts[northIndex][1] - lockPorts[southIndex][1] + 1;
    const gateHeight = Math.max(...[this.p.FIFTY_MOVE_RULE, this.p.FIFTY_MOVE_RULE_START].map((type) =>
      type.getPath("pathEntrance", S)[1][1] - type.getPath("pathExit", S)[1][1] + 1));
    // The fifty-move component is immediately below the transition exit's
    // existing lock. Its bottom joins the state directly; it has no own lock.
    const exitHeight = this.fiftyMoveRule ? lockHeight + gateHeight : lockHeight;
    const corridorClearance = this.states.some(([type]) => type === State.WHITE_IO)
      ? this.p.TRANSITION_HORIZONTAL_WHITE_IO.getPath("pathEntrance", E)[1][1] - horizontalHeight : 0;
    const entranceY = Math.max(...[...this.topBlocks.values()].map((top) => top.maxY))
      + Math.max(lockHeight, exitHeight - exitOffset, corridorClearance);

    const addLock = (part, pathType, direction, metadata) => {
      const [x, y] = part.getPath(pathType, direction)[1];
      const lock = this.p.BISHOP_LOCK.makeWithPathAtPoint(x, y - 1, "path", N, northIndex);
      this.addPiece(lock, false, metadata);
      return lock.getPath("path", N, southIndex)[1];
    };
    const addDoor = (index, type, direction, pathIndex, connections = null) => {
      const upward = direction === N;
      const pathType = upward ? "pathEntrance" : "pathExit";
      const top = this.topBlocks.get(index);
      const topPort = top.getPath(upward ? "pathExit" : "pathEntrance", direction, pathIndex)[1];
      const metadata = { states: [index], ...(connections ? { connections } : {}) };
      const door = type.makeWithPathAtPoint(topPort[0], entranceY + (upward ? 0 : exitOffset), pathType, direction);
      this.addPiece(door, false, metadata);
      let southPort = addLock(door, pathType, direction, metadata);
      if (!upward && this.fiftyMoveRule) {
        const gateType = index === this.startIndex ? this.p.FIFTY_MOVE_RULE_START : this.p.FIFTY_MOVE_RULE;
        const gate = gateType.makeWithPathAtPoint(southPort[0], southPort[1] - 1, "pathEntrance", S);
        this.addPiece(gate, false, { states: [index] });
        if (index === this.startIndex) this.whiteQueenStartPos = gate.getMark();
        southPort = gate.getPath("pathExit", S)[1];
      }
      assert(southPort[0] === topPort[0] && southPort[1] > topPort[1], "Transition column overlaps its state top");
      // Use the same finite rays as every other vertical pipe. COUNT builds and
      // browser queries never need to allocate the repeated pipe quanta.
      if (southPort[1] > topPort[1] + 1) {
        this.addStatePipes(index, upward ? segment(topPort, southPort) : segment(southPort, topPort));
      }
      return door;
    };
    const exitTypes = new Array(this.states.length).fill(0);
    for (let index = 0; index < this.states.length; index += 1) {
      const state = this.states[index];
      switch (state[0]) {
        case State.JZ_DEC:
          exitTypes[state[2][0]] |= index < state[2][0] ? 1 : 2;
          exitTypes[state[3][0]] |= index <= state[3][0] ? 1 : 2;
          break;
        case State.INC:
        case State.WHITE_IO:
          exitTypes[state[2][0]] |= index <= state[2][0] ? 1 : 2;
          break;
        case State.BLACK_IO:
          exitTypes[state[1][0]] |= index <= state[1][0] ? 1 : 2;
          break;
        case State.HALT:
          break;
        default:
          throw new Error(`Unexpected state ${state[0]}`);
      }
    }

    for (let index = 0; index < this.states.length; index += 1) {
      const state = this.states[index];
      let output;
      switch (state[0]) {
        case State.WHITE_IO: {
          const next = state[2][0];
          output = addDoor(index, this.p.TRANSITION_EXITS_WHITE_IO.get(exitTypes[index]), S, null, [[index, next]]);
          const input = addDoor(index, this.p.TRANSITION_ENTRANCES_WHITE_IO.get(next >= index), N, null, [[index, next]]);
          const h1 = input.attachToPath(this.p.TRANSITION_HORIZONTAL_WHITE_IO, "pathExit", E);
          const h2 = h1.attachToPath(this.p.TRANSITION_HORIZONTAL_WHITE_IO, "pathExit", E);
          this.addPiece(h1, false, { states: [index] }); this.addPiece(h2, false, { states: [index] });
          transitionEntrances.push([[input, next, next >= index]]);
          transitionExits.push(output);
          break;
        }
        case State.HALT:
          output = addDoor(index, this.p.TRANSITION_EXITS.get(exitTypes[index]), S, null);
          transitionEntrances.push([]);
          transitionExits.push(output);
          break;
        case State.JZ_DEC: {
          const ifZero = state[2][0];
          const otherwise = state[3][0];
          output = addDoor(index, this.p.TRANSITION_EXITS.get(exitTypes[index]), S, null, [[index, ifZero], [index, otherwise]]);
          const input1 = addDoor(index, this.p.TRANSITION_ENTRANCES.get(ifZero > index), N, 1, [[index, ifZero]]);
          const input2 = addDoor(index, this.p.TRANSITION_ENTRANCES.get(otherwise >= index), N, 0, [[index, otherwise]]);
          transitionEntrances.push([[input1, ifZero, ifZero > index], [input2, otherwise, otherwise >= index]]);
          transitionExits.push(output);
          break;
        }
        case State.INC: {
          const next = state[2][0];
          output = addDoor(index, this.p.TRANSITION_EXITS.get(exitTypes[index]), S, null, [[index, next]]);
          const input = addDoor(index, this.p.TRANSITION_ENTRANCES.get(next >= index), N, null, [[index, next]]);
          transitionEntrances.push([[input, next, next >= index]]);
          transitionExits.push(output);
          break;
        }
        case State.BLACK_IO: {
          const next = state[1][0];
          output = addDoor(index, this.p.TRANSITION_EXITS.get(exitTypes[index]), S, null, [[index, next]]);
          const input = addDoor(index, this.p.TRANSITION_ENTRANCES.get(next >= index), N, null, [[index, next]]);
          transitionEntrances.push([[input, next, next >= index]]);
          transitionExits.push(output);
          break;
        }
        default:
          throw new Error(`Unexpected state ${state[0]}`);
      }
      this.stateEntries.set(index, output);
    }
    if (!this.fiftyMoveRule) {
      this.whiteQueenStartPos = transitionExits[this.startIndex].getMark();
      this.addPiece(this.p.WHITE_QUEEN.make(...this.whiteQueenStartPos), true);
    }
  }

  buildTransitionPaths() {
    if (this.pipeMode === PipeMode.NONE) return;
    for (const paths of this.transitionPaths.values()) {
      for (const path of paths) {
        for (let distance = 0; distance <= path.end; distance += 1) {
          const x = path.start[0] + distance * path.direction[0];
          const y = path.start[1] + distance * path.direction[1];
          if (!this.contains(x, y)) {
            if (this.pipeMode === PipeMode.BUILD) this.addPiece(this.p.DIAGONAL_PIPE_ATOM.makeWithPathAtPoint(x, y, "path", NW));
            else this.pieceCount += this.p.DIAGONAL_PIPE_ATOM.pieceCount;
          }
        }
      }
    }
  }

  buildTransitionWall() {
    const leftT = this.topBlocks.get(0).attachToPath(this.p.WALL_T_LEFT, "wall", W);
    const topLeft = this.p.WALL_UPPER_LEFT.make(leftT.minX, this.maxY);
    const rightT = this.topBlocks.get(this.topBlocks.size - 1).attachToPath(this.p.WALL_T_RIGHT, "wall", E);
    const topRight = this.p.WALL_UPPER_RIGHT.make(rightT.minX, this.maxY);
    this.addPiece(rightT); this.addPiece(topRight); this.addPiece(leftT);

    let last = topLeft;
    while (this.canPlace(last)) {
      this.addPiece(last);
      last = last.attachToPath(this.p.WALL_HORIZONTAL, "wall", E);
    }
    last = leftT.attachToPath(this.p.WALL_VERT, "wall", N);
    while (this.canPlace(last)) {
      this.addPiece(last);
      last = last.attachToPath(this.p.WALL_VERT, "wall", N);
    }
    last = rightT.attachToPath(this.p.WALL_VERT, "wall", N);
    while (this.canPlace(last)) {
      this.addPiece(last);
      last = last.attachToPath(this.p.WALL_VERT, "wall", N);
    }
  }

  buildBottomAndSideWalls(height) {
    const leftGoing = new Set([DiagonalType.A, DiagonalType.JA, DiagonalType.R, DiagonalType.C]);
    const wallHoles = new Map([
      [directionKey(NE), this.p.WALL_HOLE_RIGHT], [directionKey(SW), this.p.WALL_HOLE_RIGHT],
      [directionKey(NW), this.p.WALL_HOLE_LEFT], [directionKey(SE), this.p.WALL_HOLE_LEFT],
    ]);
    this.addPiece(this.middleBlocks.get(0).attachToPath(this.p.WALL_T_LEFT, "wall", W));
    this.addPiece(this.middleBlocks.get(this.states.length - 1).attachToPath(this.p.WALL_T_RIGHT, "wall", E));

    let last = null;
    for (let index = 0; index < this.states.length; index += 1) {
      if (last !== null) {
        last = last.attachToPath(this.p.BOTTOMS.get(this.states[index][0]), "wall", E);
        this.bottomBlocks.set(index, last);
        this.addPiece(last, false, { states: [index] });
      } else {
        last = this.p.BOTTOMS.get(this.states[index][0]).make(this.topBlocks.get(index).minX,
          height - this.p.BOTTOMS.get(this.states[index][0]).height);
        const leftCorner = last.attachToPath(this.p.WALL_BOTTOM_LEFT, "wall", W);
        this.addPiece(last, false, { states: [index] }); this.bottomBlocks.set(index, last); this.addPiece(leftCorner);
        const leftWallX = leftCorner.minX + PIPE_OFFSET;
        const leftWall = segment([leftWallX, leftCorner.maxY], [leftWallX, this.maxY - 1]);
        for (const [type, diagonals] of this.registerDiagonals) if (leftGoing.has(type)) {
          for (const diagonal of diagonals) {
            const point = diagonal.intersectionPoint(leftWall);
            if (point !== null) this.addPiece(wallHoles.get(directionKey(diagonal.direction)).makeWithMarkAtPoint(...point));
          }
        }
        let point = leftWall.start;
        while (leftWall.containsPoint(point)) {
          if (!this.contains(...point)) this.addPiece(this.p.WALL_VERT.makeWithMarkAtPoint(...point));
          point = [point[0], point[1] + 1];
        }
      }
      if (index + 1 === this.states.length) {
        const rightCorner = last.attachToPath(this.p.WALL_BOTTOM_RIGHT, "wall", E);
        this.addPiece(rightCorner);
        const rightWallX = rightCorner.minX + PIPE_OFFSET;
        const rightWall = segment([rightWallX, rightCorner.maxY], [rightWallX, this.maxY - 1]);
        for (const [type, diagonals] of this.registerDiagonals) if (!leftGoing.has(type)) {
          for (const diagonal of diagonals) {
            const point = diagonal.intersectionPoint(rightWall);
            if (point !== null) this.addPiece(wallHoles.get(directionKey(diagonal.direction)).makeWithMarkAtPoint(...point));
          }
        }
        let point = rightWall.start;
        while (rightWall.containsPoint(point)) {
          if (!this.contains(...point)) this.addPiece(this.p.WALL_VERT.makeWithMarkAtPoint(...point));
          point = [point[0], point[1] + 1];
        }
      }
    }
  }

  addStateBlocks() {
    const highestDiagonal = this.minY - DIAGONAL_HEIGHT;
    const leftEdge = new ChessRay(S, [this.topBlocks.get(0).minX - PIPE_GAP, highestDiagonal]);
    const rightEdge = new ChessRay(S, [this.topBlocks.get(this.topBlocks.size - 1).maxX + PIPE_GAP, highestDiagonal]);

    let index = this.states.length - 1;
    while (index >= 0 && this.states[index][0] === State.BLACK_IO) {
      const bio = this.topBlocks.get(index).attachToPath(this.p.BLACK_IO_STATE_BLOCK, "pathExit", S, -1);
      this.addPiece(bio, false, { states: [index] });
      this.blackInputBlocks.set(index, bio);
      const diagonal = new ChessRay(SE, bio.getPath("special")[1]);
      this.registerDiagonals.get(DiagonalType.S).push(diagonal);
      this.registerDiagonalStates.set(diagonal, index);
      index -= 1;
    }

    const aGuide = new ChessRay(SE, [this.minX, highestDiagonal]);
    const aIntersection = aGuide.intersectionPoint(rightEdge);
    const aStart = [aIntersection[0] - PIPE_GAP + PIPE_OFFSET, aIntersection[1] + PIPE_GAP - PIPE_OFFSET];
    this.registerDiagonals.set(DiagonalType.A, [new ChessRay(NW, aStart)]);
    const b = new ChessRay(SE, [this.minX + PIPE_OFFSET, highestDiagonal - DIAGONAL_HEIGHT - PIPE_OFFSET]);
    this.registerDiagonals.set(DiagonalType.B, [b]);
    let middleStart = b.intersectionPoint(rightEdge)[1];

    if (index >= 0 && this.states[index][0] === State.JZ_DEC) {
      const pipe = new ChessRay(S, this.topBlocks.get(index).getPath("pathExit", S, -1)[1]);
      const guide = new ChessRay(SE, [this.minX, highestDiagonal - 2 * DIAGONAL_HEIGHT]);
      const jzdecHeight = guide.intersectionPoint(pipe)[1];
      while (index >= 0 && this.states[index][0] === State.JZ_DEC) {
        const topExitX = this.topBlocks.get(index).getPath("pathExit", S, -1)[1][0];
        const block = this.p.JZDEC_STATE_BLOCK.makeWithPathAtPoint(topExitX, jzdecHeight, "pathEntrance");
        this.addPiece(block, false, { states: [index] });
        this.jzdecBricks.set(index, block);
        const jb = new ChessRay(SE, block.getPath("special", SE)[1]);
        const ja = new ChessRay(NW, block.getPath("special", NW)[1]);
        middleStart = jb.intersectionPoint(rightEdge)[1];
        this.registerDiagonals.get(DiagonalType.JA).push(ja);
        this.registerDiagonals.get(DiagonalType.JB).push(jb);
        this.registerDiagonalStates.set(ja, index);
        this.registerDiagonalStates.set(jb, index);
        index -= 1;
      }
    }

    let middleIndex = this.states.length - 1;
    let middle = null;
    let middleBottomHeight = this.minY;
    while (middleIndex >= 0) {
      if (middle !== null) middle = middle.attachToPath(this.p.MIDDLES.get(this.states[middleIndex][0]), "wall", W);
      else {
        if (this.states[middleIndex][0] === State.HALT) {
          // A HALT-only machine has no north instruction path to align against.
          middle = this.p.HALT_MIDDLE.make(this.topBlocks.get(middleIndex).minX,
            middleStart - this.p.HALT_MIDDLE.height + 1);
        } else {
          const entranceX = this.topBlocks.get(middleIndex).getPath("pathEntrance", N, 0)[1][0];
          middle = this.p.MIDDLES.get(this.states[middleIndex][0]).makeWithPathAtPoint(entranceX, middleStart, "pathExit", N, 0);
        }
        middleBottomHeight = middle.minY;
      }
      this.addPiece(middle, false, { states: [middleIndex] });
      this.middleBlocks.set(middleIndex, middle);
      if (this.fiftyMoveRule) {
        let delayExit = 0;
        for (const delay of FIFTY_MOVE_RULE_DELAYS.get(this.states[middleIndex][0])) {
          let temporary = middle;
          for (let count = 0; count < delay; count += 1) {
            temporary = temporary.attachToPath(this.p.GATE_BOTTOM_TOP, "pathEntrance", N, delayExit);
            this.addPiece(temporary, false, { states: [middleIndex] });
          }
          delayExit -= 1;
        }
      }
      middleIndex -= 1;
    }

    const registerStartX = rightEdge.start[0] - PIPE_GAP + PIPE_OFFSET;
    const registerStartY = middleBottomHeight - PIPE_GAP + PIPE_OFFSET;
    for (let register = 0; register < this.numRegisters; register += 1) {
      this.registerDiagonals.get(DiagonalType.C).push(new ChessRay(SW,
        [registerStartX, registerStartY - 2 * register * DIAGONAL_HEIGHT]));
      this.registerDiagonals.get(DiagonalType.R).push(new ChessRay(SW,
        [registerStartX, registerStartY - (2 * register + 1) * DIAGONAL_HEIGHT]));
    }
    const rDiagonals = this.registerDiagonals.get(DiagonalType.R);
    const bottomHeight = rDiagonals[rDiagonals.length - 1].intersectionPoint(leftEdge)[1] - DIAGONAL_HEIGHT;
    this.buildBottomAndSideWalls(bottomHeight);
  }

  makePipes() {
    const leak = new Map([
      [directionKey(SE), this.p.LEAK_SE_NW], [directionKey(NW), this.p.LEAK_SE_NW],
      [directionKey(SW), this.p.LEAK_SW_NE],
    ]);
    const noLeak = new Map([
      [directionKey(SE), this.p.NO_LEAK_SE_NW], [directionKey(NW), this.p.NO_LEAK_SE_NW],
      [directionKey(SW), this.p.NO_LEAK_SW_NE],
    ]);

    for (let index = 0; index < this.states.length; index += 1) {
      const state = this.states[index];
      const bottom = this.bottomBlocks.get(index);
      const middle = this.middleBlocks.get(index);
      const top = this.topBlocks.get(index);
      const jzdec = this.jzdecBricks.get(index);
      let register = 0;
      let sequence;
      switch (state[0]) {
        case State.HALT: continue;
        case State.INC:
        case State.WHITE_IO:
          register = state[1];
          sequence = [DiagonalType.R, DiagonalType.A, DiagonalType.C, DiagonalType.B];
          break;
        case State.JZ_DEC:
          register = state[1];
          sequence = [DiagonalType.R, DiagonalType.B, DiagonalType.C, DiagonalType.JA, DiagonalType.JB, DiagonalType.R];
          break;
        case State.BLACK_IO:
          sequence = [DiagonalType.R, DiagonalType.S];
          break;
        default:
          throw new Error(`Unexpected state ${state[0]}`);
      }
      let downwardIndex = 0;
      let upwardIndex = 0;
      register = this.numRegisters - 1 - register;

      for (const instruction of sequence) {
        if ([DiagonalType.A, DiagonalType.B, DiagonalType.S].includes(instruction)) {
          const topStart = top.getPath("pathExit", S, downwardIndex)[1];
          const middleTop = middle.getPath("pathEntrance", S, downwardIndex)[1];
          const middleBottom = middle.getPath("pathExit", S, downwardIndex)[1];
          const bottomStop = bottom.getPath("pathEntrance", S, downwardIndex)[1];
          const blackInput = instruction === DiagonalType.S ? this.blackInputBlocks.get(index) : null;
          const topPipes = blackInput ? [
            segment(topStart, blackInput.getPath("pathEntrance", S)[1]),
            segment(blackInput.getPath("pathExit", S)[1], middleTop),
          ] : [segment(topStart, middleTop)];
          const bottomPipe = segment(middleBottom, bottomStop);
          const diagonals = this.registerDiagonals.get(instruction);
          const diagonal = blackInput ? diagonals.find(ray => this.registerDiagonalStates.get(ray) === index) : diagonals[0];
          const intersection = topPipes.map((pipe) => pipe.intersectionPoint(diagonal)).find((point) => point !== null) ?? null;
          if (intersection !== null) this.addPiece(leak.get(directionKey(NW)).makeWithMarkAtPoint(...intersection), false,
            { states: [index], diagonals: [instruction] });
          for (let x = 0; x < this.numRegisters; x += 1) if (x !== register) {
            const point = bottomPipe.intersectionPoint(this.registerDiagonals.get(DiagonalType.R)[x]);
            this.addPiece(leak.get(directionKey(SW)).makeWithMarkAtPoint(...point), false,
              { states: [index], diagonals: [`R${this.numRegisters - x}`] });
          }
          this.addStatePipes(index, ...topPipes, bottomPipe);
          downwardIndex += 1;
        } else if (instruction === DiagonalType.JA) {
          const topStart = jzdec.getPath("pathExit", S, 0)[1];
          const middleTop = middle.getPath("pathEntrance", S, downwardIndex)[1];
          const middleBottom = middle.getPath("pathExit", S, downwardIndex)[1];
          const bottomStop = bottom.getPath("pathEntrance", S, downwardIndex)[1];
          const topPipe = segment(topStart, middleTop);
          const bottomPipe = segment(middleBottom, bottomStop);
          for (let x = 0; x < this.numRegisters; x += 1) if (x !== register) {
            const point = bottomPipe.intersectionPoint(this.registerDiagonals.get(DiagonalType.R)[x]);
            this.addPiece(leak.get(directionKey(SW)).makeWithMarkAtPoint(...point), false,
              { states: [index], diagonals: [`R${this.numRegisters - x}`] });
          }
          this.addStatePipes(index, topPipe, bottomPipe);
          downwardIndex += 1;
        } else if (instruction === DiagonalType.JB) {
          const topStart = top.getPath("pathExit", S, downwardIndex - 1)[1];
          const jzStop = jzdec.getPath("pathEntrance", S)[1];
          const jzStart = jzdec.getPath("pathExit", S, 1)[1];
          const middleTop = middle.getPath("pathEntrance", S, downwardIndex)[1];
          const middleBottom = middle.getPath("pathExit", S, downwardIndex)[1];
          const bottomStop = bottom.getPath("pathEntrance", S, downwardIndex)[1];
          const topPipe = segment(topStart, jzStop);
          const middlePipe = segment(jzStart, middleTop);
          const bottomPipe = segment(middleBottom, bottomStop);
          for (let x = 0; x < this.numRegisters; x += 1) if (x !== register) {
            const point = bottomPipe.intersectionPoint(this.registerDiagonals.get(DiagonalType.R)[x]);
            this.addPiece(leak.get(directionKey(SW)).makeWithMarkAtPoint(...point), false,
              { states: [index], diagonals: [`R${this.numRegisters - x}`] });
          }
          this.addStatePipes(index, topPipe, middlePipe, bottomPipe);
          downwardIndex += 1;
        } else if ([DiagonalType.C, DiagonalType.R].includes(instruction)) {
          const topStart = top.getPath("pathEntrance", N, upwardIndex)[1];
          const middleTop = middle.getPath("pathExit", N, upwardIndex)[1];
          const middleBottom = middle.getPath("pathEntrance", N, upwardIndex)[1];
          const bottomStop = bottom.getPath("pathExit", N, upwardIndex)[1];
          const topPipe = segment(middleTop, topStart);
          const bottomPipe = segment(bottomStop, middleBottom);
          let point = bottomPipe.intersectionPoint(this.registerDiagonals.get(instruction)[register]);
          this.addPiece(leak.get(directionKey(SW)).makeWithMarkAtPoint(...point), false,
            { states: [index], diagonals: [`${instruction}${this.numRegisters - register}`] });
          for (let x = 0; x < this.numRegisters; x += 1) if (x !== register) {
            point = bottomPipe.intersectionPoint(this.registerDiagonals.get(DiagonalType.R)[x]);
            this.addPiece(leak.get(directionKey(SW)).makeWithMarkAtPoint(...point), false,
              { states: [index], diagonals: [`R${this.numRegisters - x}`] });
          }
          this.addStatePipes(index, topPipe, bottomPipe);
          upwardIndex += 1;
        } else throw new Error(`Unexpected diagonal instruction ${instruction}`);
      }
    }

    for (const pipe of this.pipes) {
      for (const diagonals of this.registerDiagonals.values()) {
        for (const diagonal of diagonals) {
          const point = pipe.intersectionPoint(diagonal);
          if (point !== null) {
            const piece = noLeak.get(directionKey(diagonal.direction)).makeWithMarkAtPoint(...point);
            if (this.canPlace(piece)) this.addPiece(piece);
          }
        }
      }
      if (this.pipeMode !== PipeMode.NONE) {
        let point = pipe.start;
        while (pipe.containsPoint(point)) {
          if (!this.contains(...point)) {
            if (this.pipeMode === PipeMode.BUILD) this.addPiece(this.p.PIPE_VERTICAL_ATOM.makeWithPathAtPoint(...point, "path"));
            else this.pieceCount += this.p.PIPE_VERTICAL_ATOM.pieceCount;
          }
          point = [point[0] + pipe.direction[0], point[1] + pipe.direction[1]];
        }
      }
    }
  }

  placeOutlyingParts() {
    if (this.fiftyMoveRule) {
      this.clockPawnStart = [this.maxX,this.maxY];
      this.addPiece(this.p.WHITE_PAWN.make(...this.clockPawnStart));
    }
    const machineBottom = this.minY + 1;
    const barrierTopY = machineBottom - DIAGONAL_HEIGHT + 1;
    const barrierTop = new ChessRay(E, [this.minX, barrierTopY]);
    for (const diagonal of this.registerDiagonals.get(DiagonalType.JB)) {
      const point = diagonal.intersectionPoint(barrierTop);
      const top = this.p.BLACK_PAWN.make(...point);
      diagonal.setEndpoint(point);
      this.addPiece(top);
      this.addPiece(top.attachNextTo(this.p.WHITE_PAWN, S));
    }

    const illegalY = new Set([((barrierTopY % DIAGONAL_HEIGHT) + DIAGONAL_HEIGHT) % DIAGONAL_HEIGHT,
      (((barrierTopY - 1) % DIAGONAL_HEIGHT) + DIAGONAL_HEIGHT) % DIAGONAL_HEIGHT]);
    const illegalX = new Set();
    for (let index = 0; index < this.numRegisters; index += 1) {
      const diagonals = this.registerDiagonals.get(DiagonalType.R);
      const diagonalIndex = this.numRegisters - 1 - index;
      const diagonal = diagonals[diagonalIndex];
      let y = machineBottom - 1;
      while (illegalY.has(((y % DIAGONAL_HEIGHT) + DIAGONAL_HEIGHT) % DIAGONAL_HEIGHT)) y -= 1;
      illegalY.add(((y % DIAGONAL_HEIGHT) + DIAGONAL_HEIGHT) % DIAGONAL_HEIGHT);
      const queenSpot = new ChessRay(W, [this.maxX, y]).intersectionPoint(diagonal);
      const x = queenSpot[0];
      const xResidue = ((x % DIAGONAL_HEIGHT) + DIAGONAL_HEIGHT) % DIAGONAL_HEIGHT;
      assert(!illegalX.has(xResidue));
      illegalX.add(xResidue);
      for (let square = 0; square < NUM_REGISTER_SQUARES_TO_DRAW; square += 1) {
        const registerSquare = [queenSpot[0] - DIAGONAL_HEIGHT * square, queenSpot[1] - DIAGONAL_HEIGHT * square];
        this.smallRegisterValueSquares.push(registerSquare);
        this.registerValueSquares[index].push(registerSquare);
      }
      const blackQueenStart = [
        queenSpot[0] - DIAGONAL_HEIGHT * this.initialRegisters[index],
        queenSpot[1] - DIAGONAL_HEIGHT * this.initialRegisters[index],
      ];
      this.blackQueenStartPositions[index] = blackQueenStart;
      this.addPiece(this.p.BLACK_QUEEN.make(...blackQueenStart));
      if (index === 0) {
        for (const inputDiagonal of this.registerDiagonals.get(DiagonalType.S)) {
          for (const registerSquare of this.smallRegisterValueSquares) {
            this.smallInputSquares.push(new ChessRay(E, registerSquare).intersectionPoint(inputDiagonal));
          }
        }
        for (let height = 0; height < DIAGONAL_HEIGHT; height += 1) {
          this.addPiece(this.p.BLACK_PAWN.make(x - height, machineBottom + DIAGONAL_HEIGHT - height + 1));
          this.addPiece(this.p.WHITE_PAWN.make(x - height, machineBottom + DIAGONAL_HEIGHT - height));
        }
      } else {
        this.addPiece(this.p.BLACK_PAWN.make(x, machineBottom + 1));
        this.addPiece(this.p.WHITE_PAWN.make(x, machineBottom));
      }
    }
  }

  toNaviaryString({ onWarning = console.warn } = {}) {
    assert(this.retainParts, "Naviary output requires retainParts: true");
    const positions = this.parts.map((part) => part.toNaviaryString(this.sharedBoundaryPieces.get(part))).join("|");
    const rays = `Rays:${[...this.registerDiagonals.values()].flat().map((ray) => ray.toNaviaryString(onWarning)).join("|")}`;
    const fifty = this.fiftyMoveRule ? "0/100" : "";
    const squares = [this.whiteQueenStartPos, ...this.smallRegisterValueSquares, ...this.smallInputSquares];
    const squareString = `Squares:${squares.map((square) => square.join(",")).join("|")}`;
    return [fifty, squareString, rays, positions].join(" ");
  }

  build({ debugMode = false, pipeMode = PipeMode.BUILD, fiftyMoveRule = false } = {}) {
    this.debugMode = debugMode;
    this.pipeMode = pipeMode;
    this.fiftyMoveRule = fiftyMoveRule;
    this.log(`Building: ${formatStates(this.states)}`);
    this.buildTop();
    this.buildTransitions();
    this.buildTransitionWall();
    this.addStateBlocks();
    this.placeOutlyingParts();
    this.makePipes();
    this.buildTransitionPaths();
    const width = this.maxX - this.minX;
    const height = this.maxY - this.minY;
    if (this.pipeMode === PipeMode.BUILD) this.log(`Placed ${this.totalParts} parts including pipes. The machine uses ${this.pieceCount} chess pieces with a final width of ${width} and height of ${height}`);
    else if (this.pipeMode === PipeMode.COUNT) this.log(`The machine uses ${this.pieceCount} chess pieces with a final width of ${width} and height of ${height}`);
    else this.log(`The machine has a final width of ${width} and height of ${height}`);
    if (this.debugMode) this.debugPaths();
    return this;
  }

  summary() {
    return {
      parts: this.totalParts,
      pieces: this.pieceCount,
      width: this.maxX - this.minX,
      height: this.maxY - this.minY,
    };
  }

  // High-level representation intended for spatial queries and future game logic.
  // In COUNT mode, pipe atoms are never allocated; their rays remain available here.
  toCompactPosition() {
    assert(this.retainParts, "Compact in-memory output requires retainParts: true; use an onPart sink for streaming output");
    const atomTypes = new Set([this.p.PIPE_VERTICAL_ATOM, this.p.DIAGONAL_PIPE_ATOM]);
    const rayData = (ray) => ({ start: [...ray.start], direction: [...ray.direction], end: ray.end });
    return {
      version: 1,
      bounds: { minX: this.minX, minY: this.minY, maxX: this.maxX, maxY: this.maxY },
      fiftyMoveRule: this.fiftyMoveRule,
      markers: {
        whiteQueenStart: this.whiteQueenStartPos,
        clockPawnStart: this.clockPawnStart ?? null,
        registerQueens: this.blackQueenStartPositions,
        registerSquares: this.smallRegisterValueSquares,
        registerSquaresByRegister: this.registerValueSquares,
        inputSquares: this.smallInputSquares,
      },
      components: this.parts
        .filter((part) => !atomTypes.has(part.type))
        .map((part) => ({ template: part.type.source, x: part.minX, y: part.minY })),
      generatedLines: [
        { template: this.p.PIPE_VERTICAL_ATOM.source, rays: this.pipes.map(rayData) },
        { template: this.p.DIAGONAL_PIPE_ATOM.source, rays: [...this.transitionPaths.values()].flat().map(rayData) },
      ],
      registerRays: Object.fromEntries([...this.registerDiagonals].map(([type, rays]) => [type, rays.map(rayData)])),
    };
  }
}
