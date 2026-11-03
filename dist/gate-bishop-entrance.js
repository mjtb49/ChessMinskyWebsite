// Actual local Black occupancy of the exact blue region shown by the reviewer.
// The older hypothetical gate-bishop target query remains an explicitly
// diagnostic export; it is not the current blue-entrance failure criterion.
// Rays are semi-infinite; intersect them algebraically instead of clipping a
// legal bishop move at the finite-board edge. A witness through unknown space
// is explicitly conditional on adjoining geometry, never a global certificate.
import {trackReleaseInvariantActors} from "./release-actor-tracking.js";

const key=p=>p.join(","),point=at=>at.split(",").map(Number);
const square=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isSafeInteger);
const targetCaches=new WeakMap();
const entranceIndexes=new WeakMap();

export function compileGateBishopEntranceGeometry({regions=null,components=[]}={}) {
  const rows=[],rays=[],bounds=[],seenRows=new Set(),seenRays=new Set();
  for(const part of [...(regions?[{regions,offset:[0,0]}]:[]),...components]) {
    const region=part.regions,offset=part.offset??[0,0];
    if(!region||!square(offset))throw new Error("Gate-bishop entrance geometry needs regions and an integer component offset.");
    const source=part.source??region.source??null,[ox,oy]=offset;
    if(region.bounds)bounds.push({minX:region.bounds.minX+ox,maxX:region.bounds.maxX+ox,minY:region.bounds.minY+oy,maxY:region.bounds.maxY+oy});
    const addRow=(y,minX,maxX)=>{
      if(![y,minX,maxX].every(Number.isSafeInteger)||minX>maxX)throw new Error("Invalid finite blue entrance interval.");
      const row={y:y+oy,minX:minX+ox,maxX:maxX+ox,source},id=JSON.stringify(row);
      if(!seenRows.has(id)){seenRows.add(id);rows.push(row);}
    };
    for(const [y,minX,maxX]of region.runs?.corridors??[])addRow(y,minX,maxX);
    for(const raw of region.entranceCorridors??region.corridors??[]){const at=Array.isArray(raw)?raw:point(raw);addRow(at[1],at[0],at[0]);}
    for(const ray of region.entryRays??[]){
      if(!Number.isSafeInteger(ray.x)||!Number.isSafeInteger(ray.y)||![1,-1].includes(ray.direction))throw new Error("Invalid semi-infinite blue entrance ray.");
      const shifted={x:ray.x+ox,y:ray.y+oy,direction:ray.direction,source},id=JSON.stringify(shifted);
      if(!seenRays.has(id)){seenRays.add(id);rays.push(shifted);}
    }
  }
  return {rows,rays,bounds,scope:"supplied-component-geometry"};
}

function occupiedBlueRegion(from,geometry) {
  let index=entranceIndexes.get(geometry);
  if(!index){
    index={rows:new Map(),rays:new Map()};
    for(const row of geometry.rows){if(!index.rows.has(row.y))index.rows.set(row.y,[]);index.rows.get(row.y).push(row);}
    for(const ray of geometry.rays){if(!index.rays.has(ray.x))index.rays.set(ray.x,[]);index.rays.get(ray.x).push(ray);}
    entranceIndexes.set(geometry,index);
  }
  return index.rows.get(from[1])?.find(row=>from[0]>=row.minX&&from[0]<=row.maxX)
    ??index.rays.get(from[0])?.find(ray=>(from[1]-ray.y)*ray.direction>=0)??null;
}

// Current criterion: restricted local non-pawns may not actually occupy blue.
// Restricted pawns may arrive only if White captures them on the next move.
// Original Crossing-rook/Bishop-Lock-bishop and pipe-pawn exemptions are fixed
// on their original boundary actor, never inferred from a current square.
// A legal move merely targeting blue is allowed. All queensB are register
// resources. A caller checking a White wait must disable the pending allowance.
export function checkBlackPieceEntrances(board,{baseline,actorLocations=baseline?.actorLocations,history=[],geometry,allowPendingPawnCapture=true,trackedStates=null}={}) {
  if(!baseline?.actors||!actorLocations||!geometry?.rows||!geometry?.rays)
    throw new Error("Black entrance checking needs original local actors, setup locations and compiled blue geometry.");
  const violations=[];
  for(const {actor,at:from,captured}of trackedStates??trackReleaseInvariantActors(baseline.actors,actorLocations,history)){
    if(captured||actor.piece==="queensB")continue;
    const details={origin:[...actor.origin],from:from?[...from]:null,piece:actor.piece,actorId:actor.id,...(actor.owner?{owner:actor.owner}:{})};
    if(!from||board.get(key(from))!==actor.piece){violations.push({kind:"black-component-actor-identity-unknown",...details,requiresAdjoiningGeometry:true});continue;}
    if(actor.blueEntranceExempt||actor.blueEntranceAllowedSquares?.some(at=>key(at)===key(from)))continue;
    const region=occupiedBlueRegion(from,geometry);if(!region)continue;
    const pawn=actor.piece==="pawnsB",last=history.at(-1);
    if(pawn&&allowPendingPawnCapture!==false&&last?.side==="B"&&last.piece==="pawnsB"&&key(last.to)===key(from))continue;
    violations.push({kind:pawn?"black-pawn-survived-entrance":"black-piece-on-entrance-ray",...details,to:[...from],onEntrance:true,path:[[...from]],requiresAdjoiningGeometry:false,regionSource:region.source,
      reason:pawn?"A Black pawn occupies a blue entrance square without the required immediate White capture.":
        "A local Black non-pawn actually occupies a blue entrance square. A possible move targeting blue alone is permitted."});
  }
  return {ok:violations.length===0,violations,scope:"supplied-component-geometry"};
}

function blueTargets(from,geometry) {
  let cache=targetCaches.get(geometry);if(!cache){cache=new Map();targetCaches.set(geometry,cache);}
  const cacheKey=key(from);if(cache.has(cacheKey))return cache.get(cacheKey);
  const targets=new Map(),add=(to,source)=>{const at=key(to);if(!targets.has(at))targets.set(at,{to,source});};
  for(const row of geometry.rows){
    const distance=Math.abs(row.y-from[1]);
    for(const x of distance?[from[0]-distance,from[0]+distance]:[from[0]])if(x>=row.minX&&x<=row.maxX)add([x,row.y],row.source);
  }
  for(const ray of geometry.rays){
    const distance=Math.abs(ray.x-from[0]);
    for(const y of distance?[from[1]-distance,from[1]+distance]:[from[1]])if((y-ray.y)*ray.direction>=0)add([ray.x,y],ray.source);
  }
  const result=[...targets.values()];cache.set(cacheKey,result);if(cache.size>512)cache.delete(cache.keys().next().value);
  return result;
}

// Gate pockets usually block every diagonal at its first square. Walk only
// directions containing a blue target, stopping at the first piece. Extremely
// distant ray intersections use a sparse scan instead of a million-square walk.
function nearestBlockers(board,from,targets) {
  const lengths=new Map(),nearest=new Map(),distant=new Set();
  for(const {to}of targets){const distance=Math.abs(to[0]-from[0]);if(!distance)continue;
    const direction=`${Math.sign(to[0]-from[0])},${Math.sign(to[1]-from[1])}`;
    lengths.set(direction,Math.max(lengths.get(direction)??0,distance));
  }
  for(const [direction,length]of lengths){
    const [dx,dy]=point(direction),limit=length>4096?1:length;
    for(let distance=1;distance<=limit;distance++){
      const piece=board.get(key([from[0]+distance*dx,from[1]+distance*dy]));
      if(piece){nearest.set(direction,{distance,piece});break;}
    }
    if(length>4096&&!nearest.has(direction))distant.add(direction);
  }
  if(distant.size)for(const [at,piece]of board){
    const position=point(at),dx=position[0]-from[0],dy=position[1]-from[1],distance=Math.abs(dx);
    if(!distance||distance!==Math.abs(dy))continue;
    const direction=`${Math.sign(dx)},${Math.sign(dy)}`;if(!distant.has(direction))continue;
    const old=nearest.get(direction);if(!old||distance<old.distance)nearest.set(direction,{distance,piece});
  }
  return nearest;
}

// Every empty square along the move must belong to a supplied component
// rectangle. The current actor and an explicitly occupied capture target are
// already known, even outside those rectangles. Adjacent tiles may jointly
// supply one complete line.
function suppliedPath(from,to,bounds,targetKnown=false) {
  const distance=Math.abs(to[0]-from[0]);
  if(!distance)return true;
  const dx=Math.sign(to[0]-from[0]),dy=Math.sign(to[1]-from[1]),intervals=[[0,0],...(targetKnown?[[distance,distance]]:[])];
  for(const bound of bounds){
    const lowX=dx>0?bound.minX-from[0]:from[0]-bound.maxX,highX=dx>0?bound.maxX-from[0]:from[0]-bound.minX;
    const lowY=dy>0?bound.minY-from[1]:from[1]-bound.maxY,highY=dy>0?bound.maxY-from[1]:from[1]-bound.minY;
    const low=Math.max(0,lowX,lowY),high=Math.min(distance,highX,highY);
    if(low<=high)intervals.push([low,high]);
  }
  intervals.sort((a,b)=>a[0]-b[0]);let covered=-1;
  for(const [low,high]of intervals){if(low>covered+1)return false;covered=Math.max(covered,high);if(covered>=distance)return true;}
  return false;
}

// actorLocations names actors at SETUP START, as in checkReleaseInvariants.
// Historical diagnostic ONLY: this tests the superseded hypothetical-target
// rule. Current audits use checkBlackPieceEntrances above. One concrete target
// per original bishop is enough to explain an available move in a saved figure.
export function checkGateBishopEntrances(board,{baseline,actorLocations,history=[],geometry}={}) {
  if(!baseline?.gateActors||!actorLocations||!geometry?.rows||!geometry?.rays)
    throw new Error("Gate-bishop checking needs an original baseline, setup actor locations and compiled blue geometry.");
  const violations=[];
  for(const {actor,at:from,captured}of trackReleaseInvariantActors(baseline.gateActors,actorLocations,history)){
    if(captured)continue;
    if(!from||board.get(key(from))!==actor.piece){violations.push({kind:"release-actor-identity-unknown",origin:[...actor.origin],from:from?[...from]:null,piece:actor.piece});continue;}
    const candidates=blueTargets(from,geometry);if(!candidates.length)continue;
    const occupied=candidates.find(({to})=>key(to)===key(from)),targets=occupied?[occupied]:candidates;
    const nearest=nearestBlockers(board,from,targets);
    const threats=[];
    for(const {to,source}of targets){
      const distance=Math.abs(to[0]-from[0]),onEntrance=distance===0;
      if(!onEntrance){const blocker=nearest.get(`${Math.sign(to[0]-from[0])},${Math.sign(to[1]-from[1])}`);
        if(blocker&&(blocker.distance<distance||blocker.distance===distance&&blocker.piece.endsWith("B")))continue;
      }
      const requiresAdjoiningGeometry=!suppliedPath(from,to,geometry.bounds,Boolean(board.get(key(to))));
      threats.push({kind:"gate-bishop-can-reach-entrance",origin:[...actor.origin],from:[...from],to:[...to],piece:actor.piece,onEntrance,
        path:onEntrance?[[...from]]:[[...from],[...to]],requiresAdjoiningGeometry,regionSource:source,
        ...(!onEntrance?{threatenedMove:{from:[...from],to:[...to],piece:actor.piece,captured:board.get(key(to))??null,side:"B"},threatenedMovePlayed:false}:{}),
        reason:onEntrance?"An original gate bishop occupies a blue entrance square.":"An original gate bishop has a legal move onto a blue entrance square in the supplied geometry."});
    }
    // Prefer an observed occupancy, then a witness entirely inside supplied
    // geometry, then the shortest diagonal; preserve deterministic reports.
    threats.sort((a,b)=>Number(b.onEntrance)-Number(a.onEntrance)||Number(a.requiresAdjoiningGeometry)-Number(b.requiresAdjoiningGeometry)
      ||Math.abs(a.to[0]-from[0])-Math.abs(b.to[0]-from[0])||a.to[1]-b.to[1]||a.to[0]-b.to[0]);
    if(threats.length)violations.push(threats[0]);
  }
  return {ok:violations.length===0,violations,scope:"supplied-component-geometry"};
}

export const diagnoseGateBishopEntranceTargets=checkGateBishopEntrances;
