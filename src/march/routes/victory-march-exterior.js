import {mayMarchSolo,findEscortedMove,loneTravellerOptions} from "../victory-march-escort.js";
import {queenAligned,onBoardSegment} from "../../chess/board-geometry.js";
import {withoutPieces} from "../../chess/sparse-lines.js";
import {activateMarchWall} from "./victory-march-route.js";
import {marchDestination,nearestMarchHalt} from "./victory-march-destination.js";

const same = (a,b) => a[0]===b[0] && a[1]===b[1];
const roofByStore = new WeakMap();

function roofGeometry(store) {
  if (roofByStore.has(store)) return roofByStore.get(store);
  const overview = store.manifest.overview;
  const strip = overview?.walls?.find(([orientation])=>orientation==="h");
  if (!strip) return null;
  const [,template,y,x1,x2] = strip;
  const info = store.templates[template];
  const corners = overview.components.filter(([i])=>/wall_top_(left|right)_corner/.test(store.templates[i].source));
  const left = Math.min(x1,...corners.map(([,x])=>x));
  const right = Math.max(x2,...corners.map(([i,x])=>x+store.templates[i].width));
  let interiorLeft=x1, interiorRight=x2;
  for (const [i,x] of corners) {
    const corner=store.templates[i];
    const side=corner.pieces.filter(([,rank])=>rank===0).map(([file])=>x+file);
    if (!side.length) continue;
    if (corner.source.includes("top_left")) interiorLeft=Math.max(...side)+1;
    else interiorRight=Math.min(...side);
  }
  // The foot of a side wall can be well below the opening. The occupied
  // board bounds also include outside register stations beyond the floor.
  let base=Infinity;
  for(const [id,,rank] of overview.components)
    if(/wall_bottom_(left|right)_corner/.test(store.templates[id].source))base=Math.min(base,rank);
  const roof = {left,right,x1,x2,interiorLeft,interiorRight,bottom:y+1,top:y+info.height-1,template,
    base:base===Infinity?-Infinity:base};
  roofByStore.set(store,roof);
  return roof;
}

// Only vacating a roof square can create a new through-ray. Test the entire
// wall thickness in all three downward directions, including diagonal seams.
export async function opensTransitionRoof(game, move) {
  const roof = roofGeometry(game.store);
  const [x,y] = move.from;
  if (!roof || x<roof.left || x>=roof.right || y<roof.bottom || y>roof.top) return false;
  for (const dx of [-1,0,1]) {
    const entryX = x+dx*(y-roof.bottom+1);
    if (entryX<roof.interiorLeft || entryX>=roof.interiorRight) continue;
    let blocked = false;
    for (let rank=roof.top; rank>=roof.bottom; rank--) {
      const at=[x+dx*(y-rank),rank];
      if (same(at,move.to) || !same(at,move.from) && await game.pieceAt(...at)) {
        blocked=true;
        break;
      }
    }
    if (!blocked) return true;
  }
  return false;
}

function inExterior(a,b,roof,floor) {
  return Math.max(a[1],b[1])<floor || Math.min(a[1],b[1])>=roof.top
    || Math.max(a[0],b[0])<roof.left || Math.min(a[0],b[0])>roof.right;
}

export function outsideBottomOpening(store,hole,at){
  const roof=roofGeometry(store);
  return roof && (same(at,hole)||inExterior(at,at,roof,hole[1]));
}

// Finite waypoints provide places for two queens to turn a corner while
// retaining an actual guard ray. Edges can span the full height of a machine.
function exteriorGeometry(hole,roof,sideExit) {
  const goLeft=sideExit?sideExit<0:hole[0]-roof.left < roof.right-hole[0];
  const side = goLeft ? roof.left-3 : roof.right+3;
  const floor = hole[1], low=floor-4, high=roof.top+4;
  const outside = (a,b) => sideExit
    ? (a[0]-hole[0])*sideExit>=0 && (b[0]-hole[0])*sideExit>=0 || inExterior(a,b,roof,roof.base)
    : floor===roof.top ? inExterior(a,b,roof,roof.base)
    : inExterior(a,b,roof,floor) || (same(a,hole) && b[1]<floor || same(b,hole) && a[1]<floor);
  return {side,low,high,outside};
}

function visitWaypoints(pair,hole,target,{side,low,high},visit) {
  const fixed=[...pair,[hole[0],low],[side,low],[side,high]];
  const centers=[...fixed,[target[0],high],target];
  for (const [i,center] of centers.entries()) {
    for (const dx of [-1,0,1]) for (const dy of [-1,0,1])
      visit([center[0]+dx,center[1]+dy],i>=fixed.length?dx:null);
  }
  for (const [x,y] of pair) {
    for (const row of [low,high]) for (const step of [-1,0,1]) visit([x+step,row],null);
    for (const [i,file] of [side,target[0]].entries()) for (const step of [-1,0,1]) visit([file,y+step],i?0:null);
  }
}

async function escortRoute(game,pair,hole,target,geometry,options,turns=false) {
  const points=new Map();
  visitWaypoints(pair,hole,target,geometry,at=>{
    if(same(at,hole)||geometry.outside(at,at))points.set(at.join(),at);
  });
  // A distant capture can leave an escort on a file far from the usual
  // corner. Allow the same guarded turn there as on the perimeter file.
  if(turns)for(const [x] of pair)for(const dx of [-1,0,1])for(const dy of [-1,1]){
    const at=[x+dx,geometry.high+dy];
    if(geometry.outside(at,at))points.set(at.join(),at);
  }
  return findEscortedMove(game,pair,points.values(),target,{...options,allowedSegment:geometry.outside});
}

// Before an unaligned pair can make any progress, its first landing must
// be on rays from both queens. When no fixed waypoint admits that first
// step, only a finite set of roof files can supply it. Preserve the normal
// BFS, target order and actual acceptance checks at each possible file.
async function rendezvousFiles(game,pair,hole,target,geometry) {
  if(pair.length!==2||queenAligned(...pair))return null;
  const files=new Set(),fixed=new Map(),variable=new Map();
  const {removed,dynamic}=withoutPieces(game,pair);
  visitWaypoints(pair,hole,target,geometry,(at,offset)=>{
    if(offset===null){fixed.set(at.join(),at);return;}
    const rank=at[1],offsets=variable.get(rank)??new Set();
    offsets.add(offset);variable.set(rank,offsets);
  });
  const aligned=at=>pair.every(p=>!same(p,at)&&queenAligned(p,at));
  for(const at of fixed.values()){
    if(!aligned(at)||!geometry.outside(at,at)&&!same(at,hole))continue;
    if(!pair.some((p,i)=>geometry.outside(p,at)&&!onBoardSegment(pair[1-i],p,at)))continue;
    const piece=await game.pieceAt(...at);
    if(piece){if(at[1]===target[1]&&piece.endsWith("B"))files.add(at[0]);continue;}
    if(!await game.store.firstOccupiedOnSegment(pair[0],at,removed,dynamic)&&
       !await game.store.firstOccupiedOnSegment(pair[1],at,removed,dynamic))return null;
  }
  for(const [rank,offsets] of variable){
    // At least one queen is off this rank because the pair is unaligned.
    const [x,y]=pair.find(p=>p[1]!==rank),dy=rank-y;
    if(!Number.isSafeInteger(dy))return null;
    for(const file of [x,x+dy,x-dy]){
      if(!Number.isSafeInteger(file))return null;
      if(aligned([file,rank]))for(const offset of offsets)files.add(file-offset);
    }
  }
  return files;
}

// Above the roof a visitor can also open a file without an escorted
// waypoint. In an intact pawn/pawn/rook stack the only possible first step
// is a direct capture. Retain every changed stack for the other wall steps.
async function addBreachFiles(game,travellers,roof,files) {
  const {top,template,x1,x2}=roof,wall=game.store.templates[template];
  for(const [x,y,piece] of wall.pieces){
    if(y===wall.height-1 && piece==="pawnsB" &&
        (wall.pieceMap.get([x,y-1].join())!=="pawnsW" || wall.pieceMap.get([x,y-2].join())!=="rooksW"))return false;
  }
  for(const keys of [game.removed,game.dynamic.keys()])for(const key of keys){
    const [x,y]=key.split(",").map(Number);
    if(y>=top-2&&y<=top)files.add(x);
  }
  for(const from of travellers){
    const [x,y]=from,dy=top-y;
    if(!dy){
      // Only the first occupied square in either direction can be captured.
      for(const end of [x1-1,x2]){
        const hit=await game.store.firstOccupiedOnSegment(from,[end,top],game.removed,game.dynamic);
        if(hit)files.add(hit.x);
      }
    }else{
      if(![dy,x+dy,x-dy].every(Number.isSafeInteger))return false;
      files.add(x);files.add(x+dy);files.add(x-dy);
    }
  }
  return true;
}

function* nearestRoofFiles(preferred,left,right){
  for(let distance=0;distance<=right-left;distance+=2){
    if(preferred-distance>=left&&preferred-distance<right)yield preferred-distance;
    if(distance&&preferred+distance<right&&preferred+distance>=left)yield preferred+distance;
  }
}

export async function continueOutside(game, march, {hole,travellers,accept,isCurrent,sideExit=0,loneChecked=false,exchange,checkpoint,blocksSoloRoute}) {
  const roof=roofGeometry(game.store);
  const {locks}=marchDestination(game.store),halt=nearestMarchHalt(game.store,hole[0]);
  const fail = reason=>({ok:false,reason});
  if (!roof || !halt && !locks.length) return fail("The assembled march needs a transition roof and a bishop-lock destination.");
  // Choose the roof above the outer side of the HALT lock. Every ordinary
  // horizontal section has isolated Black pawns on the odd local files.
  const lock=halt?null:locks.reduce((near,at)=>Math.abs(at[0]+4-hole[0])<Math.abs(near[0]+4-hole[0])?at:near);
  const fileBesideLock=halt?halt[0]+3:lock[0]+4-19;
  const x=Math.max(roof.x1,Math.min(roof.x2-1,fileBesideLock)),y=roof.top;
  // A second pair can arrive after a previous incursion emptied a roof file.
  // Try its unfinished handoff first. An already activated section cannot
  // become the latest activation again by moving another of its queens.
  const oldSections=new Set((march.activations??[]).filter(a=>a.part[1]===roof.template).map(a=>a.part[2]));
  const section=async file=>(await game.store.componentsFor({minX:file,maxX:file,minY:y,maxY:y}))
    .find(([,i,dx,dy])=>i===roof.template && file>=dx && file<dx+game.store.templates[i].width && dy<y && y<dy+game.store.templates[i].height);
  const initial=await section(x);
  if(!initial)return fail("The roof section beside the chosen lock cannot be located on this board.");
  const preferred=initial[2]+2*Math.floor((x-initial[2])/2)+1;
  if (!travellers.length || travellers.length===1 && !mayMarchSolo(game,travellers[0],exchange)) return fail("The exterior rendezvous needs two surviving escorts while a register queen remains.");
  let options={accept,isCurrent,sideExit,inTransition:false,loneChecked,exchange,checkpoint,blocksSoloRoute};
  if(travellers.length===1)options=loneTravellerOptions(game,options);
  const aboveRoof=travellers.some(at=>at[1]>=roof.top);
  const pair=travellers.slice(0,2),geometry=exteriorGeometry(hole,roof,sideExit);
  // A register exchange may finish beyond the opposite corner. Use that
  // side's vertical leg without changing what counts as an exterior move.
  if(sideExit && !aboveRoof){
    if(pair.every(at=>at[0]<roof.left))geometry.side=roof.left-3;
    if(pair.every(at=>at[0]>roof.right))geometry.side=roof.right+3;
  }
  // If neither traveller starts in any admitted half-plane or the opening,
  // no roof file can supply a legal first leg. Let the caller try clearance.
  if(!aboveRoof && pair.every(at=>!same(at,hole)&&!geometry.outside(at,at)))
    return fail("No surviving traveller can start an exterior move here.");
  let candidates=nearestRoofFiles(preferred,roof.x1,roof.x2),attempts=0;
  for(let next=candidates.next();!next.done;next=candidates.next()){
    const file=next.value;
    if(!isCurrent())return fail("Position changed.");
    const part=file>=initial[2]&&file<initial[2]+game.store.templates[initial[1]].width?initial:await section(file);
    if(!part||oldSections.has(part[2]))continue;
    const target=[file,y];
    if(game.store.templates[part[1]].pieceMap.get([file-part[2],y-part[3]].join())!=="pawnsB")continue;
    if(aboveRoof){
      const opening=await activateMarchWall(game,part,target,travellers,{...options,march});
      if(opening?.ok)return opening;
    }
    if(travellers.length===1&&await blocksSoloRoute?.(game,travellers[0],target))continue;
    if(await game.pieceAt(...target)!=="pawnsB")continue;
    let move=await escortRoute(game,pair,hole,target,geometry,options);
    if(!move && !attempts && pair.length===2 && isCurrent())
      move=await escortRoute(game,pair,hole,target,geometry,options,true);
    if(move)return {ok:true,move,stage:"exterior",travelling:true,reason:travellers.length===1
      ?"Continue with the surviving queen around the machine to the isolated roof pawn."
      :"Escort the queens around the machine to the isolated roof pawn beside the chosen lock."};
    if(++attempts===2){
      const files=await rendezvousFiles(game,pair,hole,target,geometry);
      if(files&&(!aboveRoof||await addBreachFiles(game,travellers,roof,files))){
        const compare=(a,b)=>Math.abs(a-preferred)-Math.abs(b-preferred)||a-b;
        candidates=[...files].filter(f=>f>=roof.x1&&f<roof.x2&&(f-preferred)%2===0&&compare(f,file)>0)
          .sort(compare).values();
      }
    }
  }
  return fail("No unused roof section offers a safe handoff from the current exterior position.");
}
