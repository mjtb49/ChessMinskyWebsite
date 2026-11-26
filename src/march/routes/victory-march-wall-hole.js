import {mayMarchSolo} from "../victory-march-escort.js";
import {approachLowerWall,nativeMarchQueen,trackMarchVisitors} from "./victory-march-route.js";
import {continueOutside} from "./victory-march-exterior.js";
import {exitsWallHole,wallHoleBreach} from "./victory-march-edge.js";

const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];

// A register diagonal cuts through the perimeter between two queen bands.
// The upper band ends in a sloping row of rooks. When a native queen takes
// the register on the end rook's square, the next rook can use her vacancy.
export async function marchFromWallHole(game,march,options,offer){
  const {part,ply}=march,[,id,ox]=part,t=game.store.templates[id];
  const breach=wallHoleBreach(t,part,game.history[ply]);
  if(!breach)return null;
  const {d,front,back,vacancy,mouth,outside}=breach;
  const history=game.history.slice(ply+1);
  const pair=trackMarchVisitors(history,(m,i)=>same(m.to,back)&&nativeMarchQueen(game,march,m.from,ply+1+i),options.exchange,[front]);
  const ready=trackMarchVisitors(history,(m,i)=>exitsWallHole(m,breach)&&nativeMarchQueen(game,march,m.from,ply+1+i),options.exchange);
  if(ready.length>=2 || ready.length===1&&mayMarchSolo(game,ready[0],options.exchange)){
    const walls=game.store.manifest.overview?.walls?.filter(w=>w[0]==="v")??[];
    if(!walls.length)return null;
    const outer=d<0?Math.min(...walls.map(w=>w[2])):Math.max(...walls.map(w=>w[2]));
    if(ox===outer)return continueOutside(game,march,{...options,hole:mouth,travellers:ready,sideExit:d});
    return approachLowerWall(game,march,mouth,ready,history,options);
  }
  if(!ready.length && pair.some(p=>same(p,front))){
    const leave=await offer(game,front,outside,options,"leave-side-wall","Lead a guarded queen out along the open register diagonal.",true);
    if(leave)return leave;
  }
  if(ready.length===1 && pair.some(p=>same(p,back))){
    const escort=await offer(game,back,mouth,options,"leave-side-wall","Bring the second queen through the same perimeter opening.",true);
    if(escort)return escort;
  }
  if(!ready.length && pair.some(p=>same(p,back)) && !await game.pieceAt(...front)){
    // When both travellers have been taken, the old front rook square
    // is empty. Stage a new lead there before refilling her guard's seat.
    const lead=await offer(game,back,front,options,"guard-side-wall","Move the replacement lead queen to the breach so a second native queen can guard her.");
    if(lead)return lead;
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
    for(const {dx,dy,distance} of guards){
      const from=[back[0]+dx*distance,back[1]+dy*distance];
      if(!nativeMarchQueen(game,march,from) || pair.some(p=>same(p,from)))continue;
      const guard=await offer(game,from,back,options,"guard-side-wall","Place a native queen behind the register breach to guard the exit.");
      if(guard)return guard;
    }
  }
  return null;
}
