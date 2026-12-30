import { colorOf, kindOf } from "./game.js";

export const squareKey = p => p.join(",");
const parsedSquares=new Map();
export function squarePoint(k) {
  const saved=parsedSquares.get(k);if(saved)return [...saved];
  const value=k.split(",").map(Number);
  if(typeof k==="string"){
    if(parsedSquares.size>=32768)parsedSquares.delete(parsedSquares.keys().next().value);
    parsedSquares.set(k,[...value]);
  }
  return value;
}
export const inBounds = ([x,y], b) => x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY;

// Occupancy of an intact upward vertical pipe wall, without enumerating it.
// This view adds blockers only, never actors to the finite review position.
export function withPawnWallContinuations(board, walls = []) {
  if (!walls.length) return board;
  const onWall = k => { const [x,y]=squarePoint(k); return walls.some(w=>x===w.x && y>=w.startY); };
  return {has:k=>board.has(k)||onWall(k),get:k=>board.get(k) ?? (onWall(k) ? "pawnsW" : undefined)};
}
const diagonal = [[1,1],[1,-1],[-1,1],[-1,-1]];
const straight = [[1,0],[-1,0],[0,1],[0,-1]];

// King-capture chess, one-step pawns. Optionally include the first square
// outside the fixture so a truncated ray cannot masquerade as containment.
export function finiteMoves(from, piece, board, bounds, boundary = false, ignoredBlack) {
  const found = new Set(), [x,y] = from, color = colorOf(piece);
  const kind = piece==="pawnsW" || piece==="pawnsB" ? "pawn" : kindOf(piece);
  // Review-only asymmetric resource: an expendable pawn cannot act for Black
  // or shield Black from White, but still obstructs Black's own sliding pieces.
  if (piece === "pawnsB" && ignoredBlack?.has(squareKey(from))) return found;
  const inside = (u,v) => u>=bounds.minX && u<=bounds.maxX && v>=bounds.minY && v<=bounds.maxY;
  const add = (u,v) => {
    const within = inside(u,v);
    if (!within && !boundary) return false;
    const k=u+","+v, occupant=board.get(k);
    if (colorOf(occupant) === color) return false;
    found.add(k);
    return within && (!occupant || (color==="W" && occupant==="pawnsB" && ignoredBlack?.has(k)));
  };
  if (kind === "pawn") {
    const v=y+(color==="W" ? 1 : -1), ahead=x+","+v;
    if ((boundary || inside(x,v)) && !board.has(ahead)) found.add(ahead);
    for (const u of [x-1,x+1]) {
      if (!boundary && !inside(u,v)) continue;
      const k=u+","+v, occupant=board.get(k);
      if (occupant && colorOf(occupant) !== color) found.add(k);
    }
  } else if (kind === "knight") {
    for (const [dx,dy] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]) add(x+dx,y+dy);
  } else {
    const directions = kind === "bishop" ? diagonal : kind === "rook" ? straight : [...straight,...diagonal];
    for (const [dx,dy] of directions) for (let n=1;;n++) {
      if (!add(x+n*dx,y+n*dy) || kind === "king") break;
    }
  }
  return found;
}

export function boardMove(board, from, to) {
  const next = new Map(board), piece = next.get(squareKey(from));
  const move = {from, to, piece, captured:next.get(squareKey(to)) ?? null};
  next.delete(squareKey(from)); next.set(squareKey(to),piece);
  return {board:next,move};
}

// Stable move order lets a saved pending cursor be reconstructed from its
// witness without storing a duplicate list of every untested Black reply.
// This enumerates legal local moves only; it does not search continuations.
export function finiteBlackReplies(board,bounds,origins=null) {
  const moves=[];
  const actors=origins?Array.from(origins,square=>[square,board.get(square)]):board;
  for(const [square,piece]of actors)if(piece?.endsWith("B")) {
    const from=squarePoint(square);
    for(const target of finiteMoves(from,piece,board,bounds,true))moves.push({from:[...from],to:squarePoint(target),piece,captured:board.get(target)??null,side:"B"});
  }
  return moves.sort((a,b)=>a.from[1]-b.from[1]||a.from[0]-b.from[0]
    ||(a.piece<b.piece?-1:a.piece>b.piece?1:0)||a.to[1]-b.to[1]||a.to[0]-b.to[0]);
}
