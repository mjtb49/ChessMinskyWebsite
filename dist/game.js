import { keyOf } from "./position-store.js";

const colorOf = (piece) => piece?.endsWith("W") ? "W" : piece?.endsWith("B") ? "B" : null;
const kindOf = (piece) => piece?.replace(/[WB]$/, "").replace(/s$/, "");
const other = (color) => color === "W" ? "B" : "W";

export class SparseGame {
  constructor(store) {
    this.store = store;
    this.removed = new Set();
    this.dynamic = new Map();
    this.history = [];
    this.turn = "W";
    this.halfmoves = 0;
    this.outcome = null;
    this.rayCache = new Map();
  }

  async pieceAt(x, y) {
    const key = keyOf(x, y);
    if (this.dynamic.has(key)) return this.dynamic.get(key);
    if (this.removed.has(key)) return null;
    return this.store.staticPieceAt(x, y);
  }

  snapshot() {
    return {
      removed: new Set(this.removed),
      dynamic: new Map(this.dynamic),
      turn: this.turn,
      halfmoves: this.halfmoves,
      outcome: this.outcome,
    };
  }

  restore(snapshot) {
    this.removed = snapshot.removed;
    this.dynamic = snapshot.dynamic;
    this.turn = snapshot.turn;
    this.halfmoves = snapshot.halfmoves;
    this.outcome = snapshot.outcome;
  }

  async validatePattern(piece, from, to, target) {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    const distance = Math.max(ax, ay);
    const kind = kindOf(piece);
    if (kind === "pawn") {
      const direction = colorOf(piece) === "W" ? 1 : -1;
      const unmoved = !this.dynamic.has(keyOf(...from));
      const clearDoubleStep = dx === 0 && dy === direction * 2 && unmoved
        && !target && !await this.pieceAt(from[0], from[1] + direction);
      return (dx === 0 && dy === direction && !target)
        || clearDoubleStep
        || (ax === 1 && dy === direction && target && colorOf(target) !== colorOf(piece));
    }
    if (kind === "knight") return (ax === 1 && ay === 2) || (ax === 2 && ay === 1);
    if (kind === "king") return Math.max(ax, ay) === 1;
    const diagonal = ax === ay && ax > 0;
    const cardinal = (dx === 0) !== (dy === 0);
    if (kind === "bishop" && !diagonal) return false;
    if (kind === "rook" && !cardinal) return false;
    if (kind === "queen" && !(diagonal || cardinal)) return false;
    if (!["bishop", "rook", "queen"].includes(kind)) return false;
    if (this.store.firstOccupiedOnSegment) {
      const cacheKey = `${from[0]},${from[1]}:${Math.sign(dx)},${Math.sign(dy)}`;
      const cached = this.rayCache.get(cacheKey);
      if (cached) return !cached.blocker || cached.blocker.distance >= distance;
      return !await this.store.firstOccupiedOnSegment(from, to, this.removed, this.dynamic);
    }
    const stepX = Math.sign(dx);
    const stepY = Math.sign(dy);
    for (let step = 1; step < distance; step += 1) {
      if (await this.pieceAt(from[0] + stepX * step, from[1] + stepY * step)) return false;
    }
    return true;
  }

  async slidingRayLimits(from, piece = null) {
    const movingPiece = piece ?? await this.pieceAt(...from);
    const kind = kindOf(movingPiece);
    const directions = kind === "bishop" ? [[1,1],[1,-1],[-1,1],[-1,-1]]
      : kind === "rook" ? [[1,0],[-1,0],[0,1],[0,-1]]
        : kind === "queen" ? [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]] : [];
    const bounds = this.store.manifest.bounds;
    return Promise.all(directions.map(async ([dx, dy]) => {
      const axisDistances = [];
      if (dx > 0) axisDistances.push(bounds.maxX - from[0]);
      if (dx < 0) axisDistances.push(from[0] - bounds.minX);
      if (dy > 0) axisDistances.push(bounds.maxY - from[1]);
      if (dy < 0) axisDistances.push(from[1] - bounds.minY);
      const extent = Math.max(1, Math.min(...axisDistances) + 2);
      const to = [from[0] + dx * extent, from[1] + dy * extent];
      const cacheKey = `${from[0]},${from[1]}:${dx},${dy}`;
      const cached = this.rayCache.get(cacheKey);
      const blocker = cached ? cached.blocker
        : await this.store.firstOccupiedOnSegment(from, to, this.removed, this.dynamic);
      if (!cached) this.rayCache.set(cacheKey, { blocker });
      const friendly = blocker && colorOf(blocker.piece) === colorOf(movingPiece);
      return { dx, dy, distance: blocker ? blocker.distance - (friendly ? 1 : 0) : Infinity,
        capture: Boolean(blocker && !friendly), infinite: !blocker };
    }));
  }

  async currentKing(color) {
    for (const [key, piece] of this.dynamic) if (piece === `kings${color}`) return key.split(",").map(Number);
    const candidates = this.store.manifest.kings[color === "W" ? "white" : "black"] ?? [];
    for (const coordinate of candidates) if (await this.pieceAt(...coordinate) === `kings${color}`) return coordinate;
    return null;
  }

  async isInCheck(color) {
    const king = await this.currentKing(color);
    if (!king) return false;
    const enemy = other(color);
    const enemyPawnDirection = enemy === "W" ? 1 : -1;
    for (const dx of [-1, 1]) {
      const piece = await this.pieceAt(king[0] - dx, king[1] - enemyPawnDirection);
      if (piece === `pawns${enemy}`) return true;
    }
    for (const [dx, dy] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]) {
      if (await this.pieceAt(king[0] + dx, king[1] + dy) === `knights${enemy}`) return true;
    }
    const bounds = this.store.manifest.bounds;
    const directions = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    for (const [dx, dy] of directions) {
      let x = king[0] + dx;
      let y = king[1] + dy;
      let distance = 1;
      while (x >= bounds.minX - 2 && x <= bounds.maxX + 2 && y >= bounds.minY - 2 && y <= bounds.maxY + 2) {
        const piece = await this.pieceAt(x, y);
        if (piece) {
          if (colorOf(piece) === enemy) {
            const kind = kindOf(piece);
            if (distance === 1 && kind === "king") return true;
            if ((dx === 0 || dy === 0) && (kind === "rook" || kind === "queen")) return true;
            if (dx !== 0 && dy !== 0 && (kind === "bishop" || kind === "queen")) return true;
          }
          break;
        }
        x += dx; y += dy; distance += 1;
      }
    }
    return false;
  }

  applySparseMove(from, to, piece, captured) {
    const fromKey = keyOf(...from);
    const toKey = keyOf(...to);
    if (this.dynamic.has(fromKey)) this.dynamic.delete(fromKey);
    else this.removed.add(fromKey);
    if (this.dynamic.has(toKey)) this.dynamic.delete(toKey);
    else if (captured) this.removed.add(toKey);
    this.dynamic.set(toKey, piece);
  }

  async legalMovesInBounds(from, bounds, { analysis = false } = {}) {
    const piece = await this.pieceAt(...from);
    const movingColor = colorOf(piece);
    if (!piece || (!analysis && (this.outcome || movingColor !== this.turn))) return [];
    if (this.store.ensureBounds) await this.store.ensureBounds(bounds);

    const occupancy = new Map();
    const hasVisibleIndex = Boolean(this.store.visiblePieces);
    if (hasVisibleIndex) {
      const visible = this.store.visiblePieces(bounds, this.removed, this.dynamic);
      for (const [x, y, occupant] of visible.pieces) occupancy.set(keyOf(x, y), occupant);
    }
    const inside = (x, y) => x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY;
    const occupantAt = async (x, y) => hasVisibleIndex
      ? (occupancy.get(keyOf(x, y)) ?? null) : this.pieceAt(x, y);
    const candidates = [];
    const add = async (x, y) => {
      if (!inside(x, y)) return false;
      const target = await occupantAt(x, y);
      if (target && colorOf(target) === movingColor) return false;
      candidates.push({ x, y, capture: Boolean(target) });
      return !target;
    };

    const [x, y] = from;
    const kind = kindOf(piece);
    if (["bishop", "rook", "queen"].includes(kind)) {
      const directions = kind === "bishop" ? [[1,1],[1,-1],[-1,1],[-1,-1]]
        : kind === "rook" ? [[1,0],[-1,0],[0,1],[0,-1]]
          : [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
      for (const [dx, dy] of directions) {
        for (let distance = 1; ; distance += 1) {
          const nx = x + dx * distance;
          const ny = y + dy * distance;
          if (!inside(nx, ny) || !await add(nx, ny)) break;
        }
      }
    } else if (kind === "knight") {
      for (const [dx, dy] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]) await add(x + dx, y + dy);
    } else if (kind === "king") {
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) await add(x + dx, y + dy);
    } else if (kind === "pawn") {
      const direction = colorOf(piece) === "W" ? 1 : -1;
      const one = await occupantAt(x, y + direction);
      if (!one && inside(x, y + direction)) candidates.push({ x, y: y + direction, capture: false });
      const two = await occupantAt(x, y + direction * 2);
      if (!one && !two && !this.dynamic.has(keyOf(...from)) && inside(x, y + direction * 2)) {
        candidates.push({ x, y: y + direction * 2, capture: false });
      }
      for (const dx of [-1, 1]) {
        const target = await occupantAt(x + dx, y + direction);
        if (target && colorOf(target) !== movingColor && inside(x + dx, y + direction)) {
          candidates.push({ x: x + dx, y: y + direction, capture: true });
        }
      }
    }

    const king = await this.currentKing(movingColor);
    if (!king) return candidates;
    const currentlyInCheck = await this.isInCheck(movingColor);
    if (!currentlyInCheck && kind !== "king") {
      const kingDx = from[0] - king[0];
      const kingDy = from[1] - king[1];
      const alignedWithKing = kingDx === 0 || kingDy === 0 || Math.abs(kingDx) === Math.abs(kingDy);
      if (!alignedWithKing) return candidates;

      const beforeRemoval = this.snapshot();
      const fromKey = keyOf(...from);
      if (this.dynamic.has(fromKey)) this.dynamic.delete(fromKey);
      else this.removed.add(fromKey);
      const exposesAttack = await this.isInCheck(movingColor);
      this.restore(beforeRemoval);
      if (!exposesAttack) return candidates;
    }
    const legal = [];
    for (const candidate of candidates) {
      const to = [candidate.x, candidate.y];
      const captured = await this.pieceAt(...to);
      const before = this.snapshot();
      this.applySparseMove(from, to, piece, captured);
      const inCheck = await this.isInCheck(movingColor);
      this.restore(before);
      if (!inCheck) legal.push(candidate);
    }
    return legal;
  }

  async move(from, to) {
    if (this.outcome) return { ok: false, gameOver: true, message: "The game is already drawn by the 50-move rule." };
    const piece = await this.pieceAt(...from);
    if (!piece) return { ok: false, message: "There is no piece on that square." };
    if (colorOf(piece) !== this.turn) return { ok: false, message: `${this.turn === "W" ? "White" : "Black"} is to move.` };
    if (from[0] === to[0] && from[1] === to[1]) return { ok: false, message: "Choose a different destination." };
    const captured = await this.pieceAt(...to);
    if (captured && colorOf(captured) === this.turn) return { ok: false, message: "That square contains a friendly piece." };
    if (!await this.validatePattern(piece, from, to, captured)) return { ok: false, message: "That piece cannot move there." };

    const before = this.snapshot();
    this.applySparseMove(from, to, piece, captured);
    this.halfmoves = kindOf(piece) === "pawn" || captured ? 0 : this.halfmoves + 1;
    if (await this.isInCheck(this.turn)) {
      this.restore(before);
      return { ok: false, message: "That move leaves the king in check." };
    }
    this.history.push({ from, to, piece, captured, before });
    this.turn = other(this.turn);
    if (this.store.manifest.fiftyMoveRule === true && this.halfmoves >= 100) {
      this.outcome = { result: "draw", reason: "fifty-move" };
    }
    this.rayCache.clear();
    if (this.outcome) {
      return { ok: true, draw: true, gameOver: true, message: "Draw by the 50-move rule (100 halfmoves without a pawn move or capture)." };
    }
    return { ok: true, draw: false, gameOver: false, message: captured ? "Piece captured." : "Move recorded." };
  }

  undo() {
    const move = this.history.pop();
    if (!move) return false;
    this.restore(move.before);
    this.rayCache.clear();
    return true;
  }

  reset() {
    this.removed.clear();
    this.dynamic.clear();
    this.history = [];
    this.turn = "W";
    this.halfmoves = 0;
    this.outcome = null;
    this.rayCache.clear();
  }
}

export { colorOf, kindOf };
