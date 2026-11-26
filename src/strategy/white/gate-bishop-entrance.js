// Physical occupancy of the finite blue corridors and semi-infinite entrance rays.
import {trackReleaseInvariantActors} from "../../analysis/components/release-actor-tracking.js";

const key=p=>p.join(","),point=at=>at.split(",").map(Number);
const square=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isSafeInteger);
const entranceIndexes=new WeakMap();

export function compileGateBishopEntranceGeometry({regions=null,components=[]}={}) {
  const rows=[],rays=[],seenRows=new Set(),seenRays=new Set();
  for(const part of [...(regions?[{regions,offset:[0,0]}]:[]),...components]) {
    const region=part.regions,offset=part.offset??[0,0];
    if(!region||!square(offset))throw new Error("Gate-bishop entrance geometry needs regions and an integer component offset.");
    const source=part.source??region.source??null,[ox,oy]=offset;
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
  return {rows,rays,scope:"supplied-component-geometry"};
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
