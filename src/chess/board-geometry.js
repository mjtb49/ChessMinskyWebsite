export function firstAtLeast(values, field, minimum) {
  let low = 0, high = values.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (values[mid][field] < minimum) low = mid + 1;
    else high = mid;
  }
  return low;
}

// Endpoints are safe integers, but the displacement across the board can
// exceed the exact range of Number. Keep the ordinary board on its fast path.
export function sameDiagonal(from, to, dx = to[0] - from[0], dy = to[1] - from[1]) {
  const width = Math.abs(dx);
  if (width !== Math.abs(dy)) return false;
  if (Number.isSafeInteger(width)) return true;
  return (BigInt(to[0]) - BigInt(from[0])) * BigInt(Math.sign(dx))
    === (BigInt(to[1]) - BigInt(from[1])) * BigInt(Math.sign(dy));
}

export function queenAligned(a, b) {
  return a[0] === b[0] || a[1] === b[1] || sameDiagonal(a, b);
}

// Exact file, rank and diagonal keys for sparse queen-line indexes.
export function queenLineKey(x,y,kind) {
  if(kind===0)return x;
  if(kind===1)return y;
  const value=kind===2?x+y:x-y;
  if(Number.isSafeInteger(value))return value;
  return kind===2?BigInt(x)+BigInt(y):BigInt(x)-BigInt(y);
}

// Return the first square on the ray inside a finite viewport and the number
// of steps left in view. Count locally when the origin is on the other side
// of the exact-integer board.
export function clipBoardRay(from, direction, bounds) {
  let first = 1, last = Infinity;
  // Round the viewport locally. Subtracting a remote origin first can round
  // an edge outward by an entire square even for a safe integer distance.
  const limits = [
    [Math.max(Number.MIN_SAFE_INTEGER, Math.ceil(bounds.minX)), Math.min(Number.MAX_SAFE_INTEGER, Math.floor(bounds.maxX))],
    [Math.max(Number.MIN_SAFE_INTEGER, Math.ceil(bounds.minY)), Math.min(Number.MAX_SAFE_INTEGER, Math.floor(bounds.maxY))],
  ];
  for (let i = 0; i < 2; i++) {
    const [min, max] = limits[i], origin = from[i], step = direction[i];
    if (min > max) return null;
    if (!step) {
      if (origin < min || origin > max) return null;
    } else {
      first = Math.max(first, step > 0 ? min - origin : origin - max);
      last = Math.min(last, step > 0 ? max - origin : origin - min);
    }
  }
  if (first > last) return null;
  const [x, y] = from, [dx, dy] = direction;
  if (last <= Number.MAX_SAFE_INTEGER) return [x + first * dx, y + first * dy, last - first];
  let near = 1n, far = null;
  for (let i = 0; i < 2; i++) {
    const step = direction[i];
    if (!step) continue;
    const origin = BigInt(from[i]), lo = BigInt(limits[i][0]), hi = BigInt(limits[i][1]);
    const start = step > 0 ? lo - origin : origin - hi;
    const end = step > 0 ? hi - origin : origin - lo;
    if (start > near) near = start;
    if (far === null || end < far) far = end;
  }
  return near > far ? null : [Number(BigInt(x) + BigInt(dx) * near), Number(BigInt(y) + BigInt(dy) * near), Number(far - near)];
}

export function onBoardSegment(at, from, to) {
  if (at[0] < Math.min(from[0], to[0]) || at[0] > Math.max(from[0], to[0])
    || at[1] < Math.min(from[1], to[1]) || at[1] > Math.max(from[1], to[1])) return false;
  if (from[0] === to[0] || from[1] === to[1]) return true;
  const left = (to[0] - from[0]) * (at[1] - from[1]);
  const right = (to[1] - from[1]) * (at[0] - from[0]);
  if (Number.isSafeInteger(left) && Number.isSafeInteger(right)) return left === right;
  return (BigInt(to[0]) - BigInt(from[0])) * (BigInt(at[1]) - BigInt(from[1]))
    === (BigInt(to[1]) - BigInt(from[1])) * (BigInt(at[0]) - BigInt(from[0]));
}
