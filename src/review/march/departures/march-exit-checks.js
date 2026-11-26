import {crossesMarchInterior} from "../../../march/victory-march-interiors.js";
import {usesForbiddenMarchPipe} from "../../../march/routes/victory-march-route.js";

// The wall face is the original square of the pawn pushed upward or of the
// rook pulled down from an upper face. Landing on the face is still inside
// the opening. Require a physical queen ray with squares on both sides.
export function crossedOpening(move, {square, direction}, history=[]) {
  if (move.piece !== "queensW" || !move.from || !move.to) return false;
  const [x, y] = square;
  const [dx, dy] = [move.to[0] - move.from[0], move.to[1] - move.from[1]];
  if (Math.sign(dy) !== direction || (dx && Math.abs(dx) !== Math.abs(dy))) return false;
  const distance = (y - move.from[1]) * direction;
  if(distance>0)return distance<Math.abs(dy) && move.from[0]+distance*Math.sign(dx)===x;
  if(distance!==0 || move.from[0]!==x)return false;
  // A queen may first land on the empty pawn square and then leave it on a
  // later move. Follow its actual occupant back to the arrival from inside.
  for(let i=history.length-2;i>=0;i--){
    const previous=history[i];
    if(previous.to?.[0]===x&&previous.to[1]===y)
      return previous.piece==="queensW" && (y-previous.from[1])*direction>0;
    if(previous.from?.[0]===x&&previous.from[1]===y)break;
  }
  return false;
}

// An outward or sideways physical ray after the exit. Inspect the next
// square without playing another ply or sending the queen into a pipe.
export async function canContinue(game,move,localGate=null){
  const dx=Math.sign(move.to[0]-move.from[0]),dy=Math.sign(move.to[1]-move.from[1]);
  for(const u of [-1,0,1])for(const v of [-1,0,1]){
    if(!(u||v)||dx*u+dy*v<0)continue;
    const landing=[move.to[0]+u,move.to[1]+v];
    if(crossesMarchInterior(game.store,move.to,landing,localGate) || await game.pieceAt(...landing) || await usesForbiddenMarchPipe(game,move.to,landing))continue;
    if(await game.validatePattern("queensW",move.to,landing,null))return true;
  }
  return false;
}

export async function hasQueenGuard(game,square){
  for(const {dx,dy,distance,capture} of await game.slidingRayLimits(square,"queensB")){
    if(capture && Number.isFinite(distance) &&
      await game.pieceAt(square[0]+dx*distance,square[1]+dy*distance)==="queensW")return true;
  }
  return false;
}
