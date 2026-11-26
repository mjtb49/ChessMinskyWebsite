function assert(condition, message = "Assertion failed") {
  if (!condition) throw new Error(message);
}

export function coordEqual(a, b) {
  return a !== null && b !== null && a[0] === b[0] && a[1] === b[1];
}

export function directionKey(direction) {
  return `${direction[0]},${direction[1]}`;
}

export function sign(number) {
  return number === 0 ? 0 : Math.sign(number);
}

export function segment(start, end) {
  return new ChessRay([sign(end[0] - start[0]), sign(end[1] - start[1])], start).setEndpoint(end);
}

export class ChessRay {
  constructor(direction, start, end = -1) {
    const magnitudeSquared = direction[0] ** 2 + direction[1] ** 2;
    assert(magnitudeSquared > 0 && magnitudeSquared <= 2, `Invalid ray direction ${direction}`);
    this.start = [...start];
    this.direction = [...direction];
    this.end = end;
  }

  intersectsPath(other) {
    const determinant = this.direction[0] * other.direction[1] - this.direction[1] * other.direction[0];
    if (determinant !== 0) return this.intersectionPoint(other) !== null;
    return this.containsPoint(other.start)
      || other.containsPoint(this.start)
      || this.containsPoint(other.getEnd())
      || other.containsPoint(this.getEnd());
  }

  containsPoint(point) {
    if (point === null) return false;
    const x = point[0] - this.start[0];
    const y = point[1] - this.start[1];
    const distance = Math.max(Math.abs(x), Math.abs(y));
    return distance * this.direction[0] === x
      && distance * this.direction[1] === y
      && (distance <= this.end || this.end === -1);
  }

  intersectionPoint(other) {
    const determinant = this.direction[0] * other.direction[1] - other.direction[0] * this.direction[1];
    if (determinant === 0) return null;
    const x = this.start[0] - other.start[0];
    const y = this.start[1] - other.start[1];
    // Round toward negative infinity for intersections at negative coordinates.
    const distance = Math.floor(-(other.direction[1] * x - other.direction[0] * y) / determinant);
    const result = [
      distance * this.direction[0] + this.start[0],
      distance * this.direction[1] + this.start[1],
    ];
    return other.containsPoint(result) && this.containsPoint(result) ? result : null;
  }

  setEndpoint(point) {
    assert(this.containsPoint(point), `Endpoint ${point} is not on ray ${this}`);
    this.end = Math.max(Math.abs(point[0] - this.start[0]), Math.abs(point[1] - this.start[1]));
    return this;
  }

  getEnd() {
    return [
      this.start[0] + this.end * this.direction[0],
      this.start[1] + this.end * this.direction[1],
    ];
  }

  hasEndpoint(point) {
    return coordEqual(point, this.start) || (!this.isUnbounded() && coordEqual(point, this.getEnd()));
  }

  isUnbounded() {
    return this.end < 0;
  }

  parity() {
    return ((this.start[0] + this.start[1]) % 2 + 2) % 2;
  }

  intersectsBox(minCoord, maxCoord) {
    if ([0, 1].every((i) => minCoord[i] <= this.start[i] && this.start[i] <= maxCoord[i])) return true;
    return [
      segment(minCoord, [maxCoord[0], minCoord[1]]),
      segment(minCoord, [minCoord[0], maxCoord[1]]),
      segment([maxCoord[0], minCoord[1]], maxCoord),
      segment([minCoord[0], maxCoord[1]], maxCoord),
    ].some((edge) => this.intersectsPath(edge));
  }

  toString() {
    return `(${this.direction}) (${this.start}) ${this.end}`;
  }

  toNaviaryString(onWarning = console.warn) {
    if (this.end !== -1) onWarning("Warning, tried to draw a ray of bounded length, but naviary does not yet support this");
    return `${this.start[0]},${this.start[1]}>${this.direction[0]},${this.direction[1]}`;
  }
}
