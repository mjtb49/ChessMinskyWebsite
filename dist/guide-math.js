export function registerNumber(rayIndex, registerCount) {
  return registerCount - rayIndex;
}

export function repeatsValueAcrossSquares(name) {
  return name === "R1" || name === "S";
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
