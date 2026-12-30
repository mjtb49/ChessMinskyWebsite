import {mayMarchSolo} from "../victory-march-escort.js";
import {approachLowerWall,nativeMarchQueen,trackMarchVisitors} from "./victory-march-route.js";
import {continueOutside} from "./victory-march-exterior.js";
import {exitsWallHole,outwardWallFace,wallHoleBreach} from "./victory-march-edge.js";

const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];

// A register diagonal cuts through the perimeter between two queen bands.
// The upper band ends in a sloping row of rooks. When a native queen takes
// the register on the end rook's square, the next rook can use her vacancy.
export async function marchFromWallHole(game,march,options,offer){
  const {part,ply}=march,t=game.store.templates[part[1]];
  const breach=wallHoleBreach(t,part,game.history[ply]);
  if(!breach)return null;
  const {d,front,flank,foot,back,vacancy,mouth,outside}=breach;
  const history=game.history.slice(ply+1);
  const native=(at,index)=>nativeMarchQueen(game,march,at,index,options.originBefore);
  const atSeat=async at=>await game.pieceAt(...at)==="queensW" && native(at);
  const ready=trackMarchVisitors(history,(m,i)=>exitsWallHole(m,breach)&&native(m.from,ply+1+i),options.exchange);
  if(ready.length>=2 || ready.length===1&&mayMarchSolo(game,ready[0],options.exchange)){
    if(!game.store.manifest.overview?.walls?.some(w=>w[0]==="v"))return null;
    if(outwardWallFace(game.store,part,d))return continueOutside(game,march,{...options,hole:mouth,travellers:ready,sideExit:d});
    return approachLowerWall(game,march,mouth,ready,history,options);
  }
  if(!ready.length && await atSeat(front)){
    const leave=await offer(game,front,outside,options,"leave-side-wall","Lead a guarded queen out along the open register diagonal.",true);
    if(leave)return leave;
  }
  if(ready.length===1 && await atSeat(back)){
    const escort=await offer(game,back,mouth,options,"leave-side-wall","Bring the second queen through the same perimeter opening.",true);
    if(escort)return escort;
  }
  if(!ready.length && !await game.pieceAt(...front)){
    // A native queen can recapture a second register on the flank after
    // the corner rook has moved. Use the actual occupants of both seats
    // even if the lead was replaced before she first left the wall.
    for(const from of [flank,foot,back])if(await atSeat(from)){
      const lead=await offer(game,from,front,options,"guard-side-wall","Move the native lead queen to the breach so a second native queen can guard her.");
      if(lead)return lead;
    }
  }
  if(await game.pieceAt(...back)==="rooksW" && !await game.pieceAt(...vacancy)){
    return offer(game,back,vacancy,options,"clear-guardian","Slide the neighbouring rook into the wall vacancy to clear the escort's diagonal.");
  }
  if(!await game.pieceAt(...back)){
    // A replacement can look further into the same band along the empty
    // squares the previous escorts left. The nearest actual blocker on
    // each ray decides whether there is a queen available to fill the seat.
    const rays=await game.slidingRayLimits(back,"queensB",{captureType:"queensW",maxDistance:Math.max(t.width,t.height)});
    const guards=rays.filter(r=>r.capture&&r.dy>=0).sort((a,b)=>
      a.distance-b.distance || b.dy-a.dy || Math.abs(a.dx)-Math.abs(b.dx) || d*(b.dx-a.dx));
    for(const {blockerSquare:from} of guards){
      if(!native(from) || same(from,front) || ready.some(p=>same(p,from)))continue;
      const guard=await offer(game,from,back,options,"guard-side-wall","Place a native queen behind the register breach to guard the exit.");
      if(guard)return guard;
    }
  }
  return null;
}
