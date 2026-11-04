// Original component ownership is fixed at setup, then follows each Black
// identity through actual moves and captures. All queensB in this model are
// register resources; their excursions are deliberately exempt.
import {trackReleaseInvariantActors} from "./release-actor-tracking.js";
import {BLUE_ENTRANCE_EXEMPT_ACTORS,BLUE_ENTRANCE_EXEMPT_PAWN_SOURCES,BLUE_ENTRANCE_EXEMPT_ARRIVALS,BLUE_ENTRANCE_EXEMPT_PAWN_SQUARES} from "./black-component-criteria.js";

const key=p=>p.join(","),point=at=>at.split(",").map(Number);
const straight=[[1,0],[-1,0],[0,1],[0,-1]],diagonal=[[1,1],[1,-1],[-1,1],[-1,-1]];
const around=[...straight,...diagonal],knights=[[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
const inside=([x,y],b)=>x>=b.minX&&x<=b.maxX&&y>=b.minY&&y<=b.maxY;
const atBoundary=([x,y],b)=>x<=b.minX||x>=b.maxX||y<=b.minY||y>=b.maxY;
const pawnBoundary=([,y],b)=>y<=b.minY||y>=b.maxY;
const actorBoundary=(at,actor)=>actor.piece==="pawnsB"?pawnBoundary(at,actor.owner):atBoundary(at,actor.owner);
const outsideActorBounds=([x,y],actor)=>y<actor.owner.minY||y>actor.owner.maxY
  ||actor.piece!=="pawnsB"&&(x<actor.owner.minX||x>actor.owner.maxX);
const black=piece=>piece?.endsWith("B"),white=piece=>piece?.endsWith("W");
const get=(collection,id)=>collection instanceof Map?collection.get(id):collection?.[id];
function validBounds(b){return b&&[b.minX,b.maxX,b.minY,b.maxY].every(Number.isSafeInteger)&&b.minX<=b.maxX&&b.minY<=b.maxY;}
function component(part){
  const offset=part.offset??[0,0],local=part.regions?.bounds??part.bounds??{minX:0,minY:0,maxX:part.width-1,maxY:part.height-1};
  if(!validBounds(local)||!Array.isArray(offset)||offset.length!==2||!offset.every(Number.isSafeInteger))
    throw new Error("Black component boundaries need finite integer component dimensions and offsets.");
  const bounds={source:part.source??null,offset:[...offset],minX:local.minX+offset[0],maxX:local.maxX+offset[0],minY:local.minY+offset[1],maxY:local.maxY+offset[1]};
  if(!validBounds(bounds))throw new Error("Black component boundaries exceed exact integer coordinates.");
  return bounds;
}

// Supply the actual phase/setup board, but the original protected actors and
// their setup locations when available: an authored beta bishop or HALT rook
// keeps the owner of its original square. Ordinary pawns use their setup owner.
// ownerBySquare is the original context's global-coordinate ownership map.
export function compileBlackComponentBoundary(template,{board=null,parts=null,ownerBySquare=null,originalActors=[],actorLocations=null,bounds=null}={}) {
  board??=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  const components=(parts?.length?parts:[{...template,...(bounds?{bounds}:{}),offset:[0,0]}]).map(component);
  const originals=new Map();
  for(const actor of originalActors){const at=get(actorLocations,actor.id);if(at)originals.set(key(at),actor);}
  const actors=[],starts=new Map(),registerQueenOrigins=[];
  for(const [square,piece]of board){
    if(!black(piece))continue;
    const at=point(square);if(at.length!==2||!at.every(Number.isSafeInteger))throw new Error("Black boundary actors need exact integer coordinates.");
    if(piece==="queensB"){registerQueenOrigins.push(at);continue;}
    if(!["pawnsB","rooksB","bishopsB","knightsB","kingsB"].includes(piece))throw new Error(`Unsupported Black boundary actor ${piece}`);
    const original=originals.get(square),origin=original?.piece===piece?[...original.origin]:at;
    const owner=get(ownerBySquare,key(origin))??get(ownerBySquare,square)??components.find(b=>inside(origin,b))??components.find(b=>inside(at,b))??null;
    if(owner&&!validBounds(owner))throw new Error("Invalid original Black component owner bounds.");
    const actor={id:`at:${square}`,piece,origin:[...origin],owner:owner?{source:owner.source??template.source??null,minX:owner.minX,maxX:owner.maxX,minY:owner.minY,maxY:owner.maxY}:null,
      ...(original?.piece===piece?{originalId:original.id}:{})};
    // Exempt the original identity, never whichever piece later occupies its
    // named square. Component offsets, not rectangle minima, translate the
    // authored coordinates (a supplied rectangle can include local padding).
    if(actor.owner){
      if(piece==="pawnsB"&&BLUE_ENTRANCE_EXEMPT_PAWN_SOURCES.includes(actor.owner.source))actor.blueEntranceExempt=true;
      else for(const rule of BLUE_ENTRANCE_EXEMPT_ACTORS){
        if(piece!==rule.piece||actor.owner.source!==rule.source)continue;
        if(components.some(part=>part.source===rule.source&&["minX","maxX","minY","maxY"].every(field=>part[field]===actor.owner[field])
          &&rule.localOrigin.every((n,i)=>origin[i]===n+part.offset[i])))actor.blueEntranceExempt=true;
      }
      for(const rule of BLUE_ENTRANCE_EXEMPT_ARRIVALS){
        if(piece!==rule.piece||actor.owner.source!==rule.source)continue;
        const part=components.find(part=>part.source===rule.source&&["minX","maxX","minY","maxY"].every(field=>part[field]===actor.owner[field])
          &&rule.localOrigin.every((n,i)=>origin[i]===n+part.offset[i]));
        if(part)(actor.blueEntranceAllowedSquares??=[]).push(rule.localDestination.map((n,i)=>n+part.offset[i]));
      }
      if(piece==="pawnsB")for(const rule of BLUE_ENTRANCE_EXEMPT_PAWN_SQUARES){
        if(actor.owner.source!==rule.source)continue;
        const part=components.find(part=>part.source===rule.source&&["minX","maxX","minY","maxY"].every(field=>part[field]===actor.owner[field]));
        if(part)(actor.blueEntranceAllowedSquares??=[]).push(rule.localDestination.map((n,i)=>n+part.offset[i]));
      }
    }
    actors.push(actor);starts.set(actor.id,[...at]);
  }
  actors.sort((a,b)=>a.origin[1]-b.origin[1]||a.origin[0]-b.origin[0]||a.id.localeCompare(b.id));
  return {version:1,source:template.source??null,actors,actorLocations:starts,components,registerQueenOrigins,
    registerQueenExemption:"all-queensB-register-resources",scope:"supplied-component-geometry"};
}

function sliderTarget(from,direction,owner){
  const first=from.map((n,i)=>n+direction[i]);
  if(atBoundary(first,owner))return {to:first,distance:1};
  let distance=Infinity;
  for(let i=0;i<2;i++)if(direction[i])distance=Math.min(distance,direction[i]>0?(i?owner.maxY:owner.maxX)-from[i]:from[i]-(i?owner.minY:owner.minX));
  return {to:from.map((n,i)=>n+distance*direction[i]),distance};
}

// Only the first boundary square on each ray is needed. A slider cannot jump
// over an occupied edge; walking to the first blocker avoids board copies and
// usually stops after one lookup in intact pawn walls. Remote geometry uses a
// single sparse scan instead of walking an unbounded number of empty squares.
function boundaryMoves(board,from,piece,owner){
  const moves=[],add=to=>{if(atBoundary(to,owner)&&!black(board.get(key(to))))moves.push({from:[...from],to,piece,captured:board.get(key(to))??null,side:"B"});};
  if(piece==="queensB")return moves;
  const radius=piece==="knightsB"?2:piece==="pawnsB"||piece==="kingsB"?1:0;
  if(radius&&from[0]>owner.minX+radius&&from[0]<owner.maxX-radius&&from[1]>owner.minY+radius&&from[1]<owner.maxY-radius)return moves;
  if(piece==="pawnsB"){
    const forward=[from[0],from[1]-1];if(!board.get(key(forward)))add(forward);
    for(const dx of [-1,1]){const to=[from[0]+dx,from[1]-1];if(white(board.get(key(to))))add(to);}
    return moves;
  }
  if(piece==="knightsB"||piece==="kingsB"){
    for(const direction of piece==="knightsB"?knights:around)add(from.map((n,i)=>n+direction[i]));return moves;
  }
  const distant=[];
  for(const direction of piece==="bishopsB"?diagonal:straight){
    const candidate=sliderTarget(from,direction,owner),limit=candidate.distance>4096?1:candidate.distance;let blocked=false;
    for(let n=1;n<=limit;n++){
      const occupant=board.get(key(from.map((v,i)=>v+n*direction[i])));
      if(occupant){blocked=n<candidate.distance||black(occupant);break;}
    }
    if(blocked)continue;
    if(candidate.distance>4096)distant.push({...candidate,direction});else add(candidate.to);
  }
  if(distant.length){
    const blocked=new Set();
    for(const [square,occupant]of board){
      const at=point(square),dx=at[0]-from[0],dy=at[1]-from[1];if(!dx&&!dy)continue;
      for(const candidate of distant){
        const [sx,sy]=candidate.direction,distance=sx?dx/sx:dy/sy;
        if(distance<1||distance>candidate.distance||dx!==distance*sx||dy!==distance*sy)continue;
        if(distance<candidate.distance||black(occupant))blocked.add(candidate);
      }
    }
    for(const candidate of distant)if(!blocked.has(candidate))add(candidate.to);
  }
  return moves;
}

// Historical diagnostic only: a hypothetical legal edge target. The current
// rule below checks actual moves; this availability helper does not enforce it.
export function blackComponentBoundaryMove(board,from,piece,owner){
  if(!validBounds(owner))throw new Error("A Black boundary move needs its original component bounds.");
  return boundaryMoves(board,from,piece,owner)[0]??null;
}

function suppliedPath(move,components){
  if(move.piece==="knightsB"||move.piece==="kingsB"||move.piece==="pawnsB")
    return Boolean(move.captured)||components.some(b=>inside(move.to,b));
  const distance=Math.max(Math.abs(move.to[0]-move.from[0]),Math.abs(move.to[1]-move.from[1]));
  const direction=move.to.map((n,i)=>Math.sign(n-move.from[i])),intervals=[[0,0],...(move.captured?[[distance,distance]]:[])];
  for(const b of components){
    let low=0,high=distance;
    for(let i=0;i<2;i++){
      const min=i?b.minY:b.minX,max=i?b.maxY:b.maxX;
      if(!direction[i]){if(move.from[i]<min||move.from[i]>max){high=-1;break;}}
      else {low=Math.max(low,direction[i]>0?min-move.from[i]:move.from[i]-max);high=Math.min(high,direction[i]>0?max-move.from[i]:move.from[i]-min);}
    }
    if(low<=high)intervals.push([low,high]);
  }
  intervals.sort((a,b)=>a[0]-b[0]);let covered=-1;
  for(const [low,high]of intervals){if(low>covered+1)return false;covered=Math.max(covered,high);if(covered>=distance)return true;}
  return false;
}

// One replay serves the actual-blue and actual-edge checks. The first original
// actor arrival is retained even if a later capture or return removes it.
export function trackBlackComponentActors(baseline,actorLocations=baseline.actorLocations,history=[],interiorPartition=null){
  return trackReleaseInvariantActors(baseline.actors,actorLocations,history,{onMove:(state,move,index)=>{
    if(state.actor.owner&&actorBoundary(move.to,state.actor))state.firstBoundaryArrival??={recordedPly:index+1,
      move:{from:[...move.from],to:[...move.to],piece:move.piece,captured:move.captured??null,side:"B"}};
    if(interiorPartition){
      const fromArea=interiorPartition.actorAreas.get(state.actor.id),toArea=interiorPartition.areaAt(move.to);
      if(fromArea&&toArea&&fromArea!==toArea)state.firstInteriorCrossing??={recordedPly:index+1,fromArea,toArea,
        move:{from:[...move.from],to:[...move.to],piece:move.piece,captured:move.captured??null,side:"B"}};
    }
  }});
}

// Check setup and every actual ply, immediately after Black arrives and before
// a White recapture. An untouched original edge occupant is allowed. A supplied
// conditional setup may not relocate an interior identity onto/outside its
// original forbidden edge, or place an actor beyond it. Pawns are restricted
// only by their original top/bottom rows; non-pawns retain all four edges.
export function checkBlackComponentBoundary(board,{baseline,actorLocations=baseline?.actorLocations,history=[],trackedStates=null}={}){
  if(!baseline?.actors||!baseline?.components||!actorLocations)throw new Error("Black boundary checking needs a compiled setup baseline.");
  const violations=[];
  for(const {actor,at:from,captured,firstBoundaryArrival}of trackedStates??trackBlackComponentActors(baseline,actorLocations,history)){
    const details={origin:[...actor.origin],from:from?[...from]:null,piece:actor.piece,actorId:actor.id,owner:actor.owner};
    const start=get(actorLocations,actor.id),relocated=start&&key(start)!==key(actor.origin);
    if(start&&actor.owner&&(outsideActorBounds(start,actor)||relocated&&actorBoundary(start,actor)&&!actorBoundary(actor.origin,actor))){
      violations.push({kind:"black-piece-reached-component-boundary",...details,from:[...start],to:[...start],setup:true,actualMovePlayed:false,
        requiresAdjoiningGeometry:false,reason:actor.piece==="pawnsB"?"The conditional setup places an original Black pawn onto or beyond its component's top or bottom row.":
          "The conditional setup places an original Black actor onto or beyond its own component edge."});continue;
    }
    if(firstBoundaryArrival){const {move,recordedPly}=firstBoundaryArrival;
      violations.push({kind:"black-piece-reached-component-boundary",...details,from:[...move.from],to:[...move.to],move,recordedPly,
        actualMovePlayed:true,requiresAdjoiningGeometry:!suppliedPath(move,baseline.components),
        reason:actor.piece==="pawnsB"?"An original Black pawn actually moved onto or beyond its component's top or bottom row.":
          "An original Black piece actually moved onto or beyond its component edge."});continue;
    }
    if(captured)continue;
    if(!from||board.get(key(from))!==actor.piece){violations.push({kind:"black-component-actor-identity-unknown",...details,requiresAdjoiningGeometry:true});continue;}
    if(!actor.owner){violations.push({kind:"black-component-owner-unknown",...details,requiresAdjoiningGeometry:true});continue;}
  }
  return {ok:violations.length===0,violations,scope:baseline.scope};
}
