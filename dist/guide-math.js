export function registerNumber(rayIndex, registerCount) {
  return registerCount - rayIndex;
}

export function diagonalDisplayName(name) {
  return name.replace(/^C(\d*)$/, "R'$1");
}

export function repeatsValueAcrossSquares(name) {
  return name === "R1" || name === "S";
}

export function componentVisibleInOverview(source = "") {
  return !(/(^|\/)Crossing\.txt$/i.test(source) || /(^|\/)Wall Hole-[LR]\.txt$/i.test(source));
}

export function structuralLineIsActive(line, activeState) {
  if (activeState === null || activeState === undefined) return false;
  if (line[8] === "pipe") return line[9] === activeState;
  if (line[8] === "transition") return (line[10] ?? []).some(([from]) => from === activeState);
  return false;
}

export function guideIsRelevant(type, rayIndex, ray, rayCount, activeState, instruction = []) {
  const operation = instruction[0];
  if (["R", "C", "A", "B"].includes(type)) return true;
  if ((type === "S" || type === "JA" || type === "JB") && ray[5] !== activeState) return false;
  if (type === "S") return operation === "readblack";
  if (type === "JA" || type === "JB") return operation === "jump if zero & decrement";
  return false;
}

export function guideCrossesMove(from, to, guideDirection) {
  const moveDirection = [Math.sign(to[0] - from[0]), Math.sign(to[1] - from[1])];
  return moveDirection[0] * guideDirection[1] !== moveDirection[1] * guideDirection[0];
}

export function coordinateForValue(base, direction, spacing, value) {
  const distance = spacing * value;
  return [base[0] + direction[0] * distance, base[1] + direction[1] * distance];
}

export function valueAtCoordinate(base, direction, spacing, x, y, continuous = false) {
  const dx = x - base[0];
  const dy = y - base[1];
  const distance = direction[0] === 0 ? dy * direction[1] : dx * direction[0];
  if (distance < 0 || base[0] + direction[0] * distance !== x
    || base[1] + direction[1] * distance !== y) return null;
  if (!continuous && distance % spacing !== 0) return null;
  const value = Math.floor(distance / spacing);
  return value === 0 ? 0 : value;
}

export function powerOfTenStride(scale, spacing, targetPixels = 86) {
  const pixelsPerValue = Math.max(Number.MIN_VALUE, scale * spacing * Math.SQRT2);
  return 10 ** Math.max(0, Math.ceil(Math.log10(targetPixels / pixelsPerValue)));
}

export function componentDisplayName(source = "component") {
  return source.split("/").at(-1).replace(/\.txt$/i, "")
    .replace(/^Transition Exit(?:-[LR]|-START)?(?: with White Input)?$/i, "state entry")
    .replace(/^Transition Entrance(?:-[LR])?(?: with White Input)?$/i, "state exit")
    .replace(/^Transition Exit Pipe$/i, "state entry pipe")
    .replace(/^Transition /i, "")
    .replace(/^Diagonal /i, "")
    .replace(/Merger/i, "merge")
    .replace(/Pipe-[LR] \(leak\)/i, "leaky crossing")
    .replace(/State Block/i, "state")
    .replace(/\s+/g, " ")
    .trim();
}
