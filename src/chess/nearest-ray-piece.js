import {sameDiagonal} from "./board-geometry.js";

// Keep the first physical occupant in each of the eight board directions.
// Comparing coordinates along that ray also orders adjacent remote squares
// whose distances from the origin round to the same Number.
export function considerRayPiece(nearest, from, piece, to) {
  const dx=from[0]-to[0],dy=from[1]-to[1];
  if ((!dx && !dy) || (dx && dy && !sameDiagonal(to,from,dx,dy))) return;
  const direction=`${Math.sign(dx)},${Math.sign(dy)}`,old=nearest.get(direction);
  const axis=dx?0:1,step=Math.sign(dx || dy);
  if (!old || (from[axis]-old.from[axis])*step < 0)
    nearest.set(direction,{from,piece,distance:Math.max(Math.abs(dx),Math.abs(dy))});
}
