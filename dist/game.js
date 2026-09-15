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
    };
  }

  restore(snapshot) {
    this.removed = snapshot.removed;
    this.dynamic = snapshot.dynamic;
    this.turn = snapshot.turn;
    this.halfmoves = snapshot.halfmoves;
  }

  async validatePattern(piece, from, to, target) {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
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
    const stepX = Math.sign(dx);
    const stepY = Math.sign(dy);
    const distance = Math.max(ax, ay);
    for (let step = 1; step < distance; step += 1) {
      if (await this.pieceAt(from[0] + stepX * step, from[1] + stepY * step)) return false;
    }
    return true;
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

  async move(from, to) {
    const piece = await this.pieceAt(...from);
    if (!piece) return { ok: false, message: "There is no piece on that square." };
    if (colorOf(piece) !== this.turn) return { ok: false, message: `${this.turn === "W" ? "White" : "Black"} is to move.` };
    if (from[0] === to[0] && from[1] === to[1]) return { ok: false, message: "Choose a different destination." };
    const captured = await this.pieceAt(...to);
    if (captured && colorOf(captured) === this.turn) return { ok: false, message: "That square contains a friendly piece." };
    if (!await this.validatePattern(piece, from, to, captured)) return { ok: false, message: "That piece cannot move there." };

    const before = this.snapshot();
    const fromKey = keyOf(...from);
    const toKey = keyOf(...to);
    if (this.dynamic.has(fromKey)) this.dynamic.delete(fromKey);
    else this.removed.add(fromKey);
    if (this.dynamic.has(toKey)) this.dynamic.delete(toKey);
    else if (captured) this.removed.add(toKey);
    this.dynamic.set(toKey, piece);
    this.halfmoves = kindOf(piece) === "pawn" || captured ? 0 : this.halfmoves + 1;
    if (await this.isInCheck(this.turn)) {
      this.restore(before);
      return { ok: false, message: "That move leaves the king in check." };
    }
    this.history.push({ from, to, piece, captured, before });
    this.turn = other(this.turn);
    return { ok: true, message: captured ? "Piece captured." : "Move recorded." };
  }

  undo() {
    const move = this.history.pop();
    if (!move) return false;
    this.restore(move.before);
    return true;
  }

  reset() {
    this.removed.clear();
    this.dynamic.clear();
    this.history = [];
    this.turn = "W";
    this.halfmoves = 0;
  }
}

export { colorOf, kindOf };
