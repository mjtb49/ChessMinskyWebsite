import { repeatsValueAcrossSquares, valueAtCoordinate } from "./guide-math.js";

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

export function machineSnapshot(manifest, history = []) {
  const positions = [manifest.markers.whiteQueenStart, ...(manifest.markers.registerQueens ?? [])]
    .map((position) => position ? [...position] : null);
  const capturedPositions = positions.map(() => null);
  const guides = registerGuidesFor(manifest);
  const registers = guides.map((guide, index) => valueForGuide(guide, positions[index + 1]) ?? 0);
  const hasStateEntries = Array.isArray(manifest.stateEntries);
  let stateIndex = manifest.startState
    ?? stateEntryAtPosition(manifest.stateEntries, positions[0])
    ?? stateAtPosition(manifest.states ?? [], positions[0]);

  for (const move of history) {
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
      if (enteredState !== null) stateIndex = enteredState;
    } else {
      const registerIndex = movingLandmark - 1;
      const value = valueForGuide(guides[registerIndex], move.to);
      if (value !== null) registers[registerIndex] = value;
    }
  }
  return { positions, capturedPositions, registers, stateIndex };
}

export function displayState(manifest, internalIndex) {
  return manifest.states?.find((state) => state[0] === internalIndex)?.[1] ?? internalIndex;
}

export const stateLabel = (manifest, internalIndex) => manifest.stateNames?.[internalIndex] ?? `Z${displayState(manifest, internalIndex)}`;
const destination = (manifest, link) => stateLabel(manifest, link?.[0]);

export function instructionText(manifest, instruction = []) {
  switch (instruction[0]) {
    case "halt":
      return "HALT";
    case "increment":
      return `R${instruction[1] + 1} ← R${instruction[1] + 1} + 1 · goto ${destination(manifest, instruction[2])}`;
    case "jump if zero & decrement":
      return `if R${instruction[1] + 1} = 0, goto ${destination(manifest, instruction[2])} · otherwise R${instruction[1] + 1} ← R${instruction[1] + 1} - 1; goto ${destination(manifest, instruction[3])}`;
    case "readwhite":
      return `R${instruction[1] + 1} ← R${instruction[1] + 1} + White input (> 0) · goto ${destination(manifest, instruction[2])}`;
    case "readblack":
      return `R1 ← Black input (≥ 0) · goto ${destination(manifest, instruction[1])}`;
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
