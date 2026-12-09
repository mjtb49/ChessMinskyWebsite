import { repeatsValueAcrossSquares, valueAtCoordinate } from "../ui/guide-math.js";

const sameSquare = (first, second) => first && second
  && first[0] === second[0] && first[1] === second[1];

function registerSpacing(manifest) {
  const group = manifest.markers.registerSquaresByRegister?.find((squares) => squares.length > 1);
  return group ? Math.max(Math.abs(group[1][0] - group[0][0]),
    Math.abs(group[1][1] - group[0][1])) : 40;
}

export function registerGuidesFor(manifest) {
  const rays = manifest.registerRays.R ?? [];
  const groups = manifest.markers.registerSquaresByRegister ?? [];
  const spacing = registerSpacing(manifest);
  return groups.map((squares, machineIndex) => ({
    base: squares[0] ?? null,
    ray: rays[rays.length - 1 - machineIndex] ?? null,
    spacing,
    continuous: repeatsValueAcrossSquares(`R${machineIndex + 1}`),
  }));
}

export function stateAtPosition(states, position) {
  if (!position) return null;
  return states.find((state) => position[0] >= state[2] && position[0] <= state[3])?.[0] ?? null;
}

export function stateEntryAtPosition(entries, position) {
  if (!position) return null;
  return entries?.find((entry) => position[0] >= entry[1] && position[0] < entry[2]
    && position[1] >= entry[3] && position[1] < entry[4])?.[0] ?? null;
}

function valueForGuide(guide, position) {
  if (!guide?.base || !guide.ray || !position) return null;
  return valueAtCoordinate(guide.base, [guide.ray[2], guide.ray[3]], guide.spacing,
    position[0], position[1], guide.continuous);
}

function initialSnapshot(manifest, guides) {
  const positions = [manifest.markers.whiteQueenStart, ...(manifest.markers.registerQueens ?? [])]
    .map((position) => position ? [...position] : null);
  const capturedPositions = positions.map(() => null);
  const registers = guides.map((guide, index) => valueForGuide(guide, positions[index + 1]) ?? 0);
  const stateIndex = manifest.startState
    ?? stateEntryAtPosition(manifest.stateEntries, positions[0])
    ?? stateAtPosition(manifest.states ?? [], positions[0]);
  return { positions, capturedPositions, registers, stateIndex };
}

function readMoves(manifest, guides, history, start, snapshot, end = history.length) {
  const {positions, capturedPositions, registers} = snapshot;
  const hasStateEntries = Array.isArray(manifest.stateEntries);
  for (let i = start; i < end; i++) {
    const move = history[i];
    const movingLandmark = positions.findIndex((position) => sameSquare(position, move.from));
    positions.forEach((position, index) => {
      if (index !== movingLandmark && sameSquare(position, move.to)) {
        capturedPositions[index] = [...move.to];
        positions[index] = null;
      }
    });
    if (movingLandmark < 0) continue;
    positions[movingLandmark] = [...move.to];
    if (movingLandmark === 0) {
      const enteredState = hasStateEntries
        ? stateEntryAtPosition(manifest.stateEntries, move.to)
        : stateAtPosition(manifest.states ?? [], move.to);
      if (enteredState !== null) snapshot.stateIndex = enteredState;
    } else {
      const registerIndex = movingLandmark - 1;
      const value = valueForGuide(guides[registerIndex], move.to);
      if (value !== null) registers[registerIndex] = value;
    }
  }
  return snapshot;
}

export function machineSnapshot(manifest, history = []) {
  const guides = registerGuidesFor(manifest);
  const moves = Array.isArray(history) ? history : Array.from(history);
  return readMoves(manifest, guides, moves, 0, initialSnapshot(manifest, guides));
}

const gameSnapshots = new WeakMap();
const checkpointInterval = 128;

function copySnapshot({positions, capturedPositions, registers, stateIndex}) {
  return {
    positions: positions.map(point => point && [...point]),
    capturedPositions: capturedPositions.map(point => point && [...point]),
    registers: [...registers],
    stateIndex,
  };
}

export function gameMachineSnapshot(game, manifest = game.store.manifest) {
  const history = game.history;
  let saved = gameSnapshots.get(game);
  // Physical move identities distinguish the retained prefix from a branch
  // played after Undo. A detached replay or a replacement game owns its cache.
  if (!saved || saved.manifest !== manifest || saved.history !== history) {
    const guides = registerGuidesFor(manifest);
    saved = {manifest, history, guides, length: 0, snapshot: initialSnapshot(manifest, guides), checkpoints: new WeakMap()};
    gameSnapshots.set(game, saved);
  }
  if (saved.length > history.length || (saved.length && history[saved.length - 1] !== saved.tail)) {
    // On Undo, resume from an actual move still in this branch. Discarded
    // branches can be collected even after a long editing session.
    let length = history.length - history.length % checkpointInterval;
    while (length && !saved.checkpoints.has(history[length - 1])) length -= checkpointInterval;
    saved.snapshot = length ? copySnapshot(saved.checkpoints.get(history[length - 1])) : initialSnapshot(manifest, saved.guides);
    saved.length = length;
  }
  let boundary = saved.length - saved.length % checkpointInterval + checkpointInterval;
  while (boundary <= history.length) {
    readMoves(manifest, saved.guides, history, saved.length, saved.snapshot, boundary);
    saved.checkpoints.set(history[boundary - 1], copySnapshot(saved.snapshot));
    saved.length = boundary;
    boundary += checkpointInterval;
  }
  readMoves(manifest, saved.guides, history, saved.length, saved.snapshot);
  saved.length = history.length;
  saved.tail = history.at(-1);
  // Consumers can keep or edit a decoded position. Its arrays must stay
  // independent of the next played move and of other consumers.
  return copySnapshot(saved.snapshot);
}

export function displayState(manifest, internalIndex, states) {
  const state = states ? states.get(internalIndex) : manifest.states?.find(row => row[0] === internalIndex);
  return state?.[1] ?? internalIndex;
}

export const stateLabel = (manifest, internalIndex, states) => manifest.stateNames?.[internalIndex] ?? `Z${displayState(manifest, internalIndex, states)}`;
const registerLabel = (index) => `R${Number(index) + 1}`;

export function instructionText(manifest, instruction = [], states) {
  const target = (link) => link?.[0] == null ? "?" : stateLabel(manifest, link[0], states);
  switch (instruction[0]) {
    case "halt":
      return "HALT";
    case "increment":
      return `INC(${registerLabel(instruction[1])}, ${target(instruction[2])})`;
    case "jump if zero & decrement":
      return `JZDEC(${registerLabel(instruction[1])}, ${target(instruction[2])}, ${target(instruction[3])})`;
    case "readwhite":
      return Number(instruction[1]) === 0 ? `WHITE(${target(instruction[2])})`
        : `WHITE(${registerLabel(instruction[1])}, ${target(instruction[2])})`;
    case "readblack":
      return `BLACK(${target(instruction[1])})`;
    default:
      return instruction.length ? instruction.join(" ") : "Unknown instruction";
  }
}

export function programStates(manifest) {
  return [...(manifest.states ?? [])].sort((first, second) => first[1] - second[1]);
}

export function stateTopCamera(state, viewportWidth) {
  const width = Math.max(1, state[3] - state[2]);
  const availableWidth = Math.max(160, viewportWidth - 500);
  return {
    x: (state[2] + state[3]) / 2,
    y: state[5],
    // Stay below the viewer's 1.6 detail threshold to show the component overview.
    scale: Math.max(.12, Math.min(1.3, availableWidth / width * .82)),
  };
}

export function programWindow(manifest, activeInternalIndex, radius = 4) {
  const states = programStates(manifest);
  if (!states.length) return [];
  const activePosition = Math.max(0, states.findIndex((state) => state[0] === activeInternalIndex));
  const length = Math.min(states.length, radius * 2 + 1);
  const start = Math.max(0, Math.min(states.length - length, activePosition - radius));
  return states.slice(start, start + length);
}
