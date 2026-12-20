const directions = [[1, 0], [0, 1], [1, 1], [1, -1]];
const intersections = [];
for (const [ax, ay] of directions) {
  for (const [bx, by] of directions) {
    const determinant = ax * by - ay * bx;
    if (determinant) intersections.push({ax, ay, bx, by, determinant});
  }
}

// For very distant integer squares even subtracting the endpoints can round.
function distantBends(from, to, accept) {
  const [x, y] = from.map(BigInt);
  const dx = BigInt(to[0]) - x, dy = BigInt(to[1]) - y;
  const bends = [];
  for (const {ax, ay, bx, by, determinant} of intersections) {
    const det = BigInt(determinant);
    const numerator = dx * BigInt(by) - dy * BigInt(bx);
    if (numerator % det) continue;
    const first = numerator / det;
    const second = (dx * BigInt(ay) - dy * BigInt(ax)) / det;
    if (!first || !second) continue;
    const square = [Number(x + first * BigInt(ax)), Number(y + first * BigInt(ay))];
    if (!square.every(Number.isSafeInteger) || (accept && !accept(square))) continue;
    const length = (first < 0n ? -first : first) + (second < 0n ? -second : second);
    bends.push({square, length});
  }
  return bends.sort((a, b) => Number(a.length - b.length)).map(b => b.square);
}

// Intersect the four lines through each endpoint. Away from the endpoints,
// a square determines exactly one line through each, so all bends are unique.
// Stable length order breaks ties in the original direction order.
export function queenBends(from, to, accept = null) {
  const [x, y] = from, [tx, ty] = to;
  if (Math.max(Math.abs(x), Math.abs(y), Math.abs(tx), Math.abs(ty)) > Number.MAX_SAFE_INTEGER / 8) {
    return distantBends(from, to, accept);
  }
  const dx = tx - x, dy = ty - y;
  const bends = [];
  for (const {ax, ay, bx, by, determinant} of intersections) {
    const first = (dx * by - dy * bx) / determinant;
    if (!first || !Number.isInteger(first)) continue;
    const second = (dx * ay - dy * ax) / determinant;
    if (!second) continue;
    const square = [x + first * ax, y + first * ay];
    if (!accept || accept(square)) bends.push({square, length: Math.abs(first) + Math.abs(second)});
  }
  return bends.sort((a, b) => a.length - b.length).map(b => b.square);
}
