import {besideMarchEntrance,crossesMarchInterior,floorFacesInterior,marchGateAt,marchGateBelow,roofOverInterior} from "../victory-march-interiors.js";
import {BLACK_INPUT_VERTICAL_ENTRANCE} from "../../analysis/components/black-deviation-regions.js";
import {firstAtLeast,queenAligned} from "../../chess/board-geometry.js";
import {queenBends} from "../../strategy/black/queen-bends.js";
import {withoutPieces} from "../../chess/sparse-lines.js";
import {overviewPlacements} from "../../chess/overview-placements.js";
import {SparseGame,forkMoveHistory} from "../../chess/game.js";
import {marchSideFaces,activateMarchSide,exitsWallHole,outwardWallFace,perimeterPawnFace,wallHoleBreach} from "./victory-march-edge.js";
import {bottomWall,horizontalWallDescent} from "./victory-march-descent.js";
export {horizontalWallDescent} from "./victory-march-descent.js";
import {allRegistersGone,findEscortedMove,liveMarchRegisters,loneTravellerOptions} from "../victory-march-escort.js";
import {marchHistoryRevision,marchOriginLookup,originalMarchSquare,unmovedWallQueen} from "../victory-march-state.js";
import {whiteGuardianException} from "../../strategy/white/white-guardian-exceptions.js";

// All coordinates in this module are physical world squares. Templates describe
// useful wall faces. Occupancy and the move policy still decide every actual ply.
const adjacent = [[0,-1],[-1,-1],[1,-1],[-1,0],[1,0],[-1,1],[1,1],[0,1]];
const key = p => p[0]+","+p[1];
const equal = (a,b) => a?.[0] === b?.[0] && a?.[1] === b?.[1];
const world = (part,x,y) => [part[2]+x,part[3]+y];
const local = (part,at) => [at[0]-part[2],at[1]-part[3]];
const geometry = new WeakMap();
const islands = new WeakMap();
const stop = reason => ({ok:false,reason});
export const pipeCrossing = source => /^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(source);
export const marchTransitComponent = source => pipeCrossing(source) || source==="state_blocks/jz.txt" || source==="state_blocks/black_input_gate.txt";

function wallFaces(template) {
  if (geometry.has(template)) return geometry.get(template);
  const board = template.pieceMap ?? new Map(template.pieces.map(([x,y,p])=>[[x,y].join(),p]));
  const at = (x,y) => board.get([x,y].join());
  const floors = [], roofs = [], gateTargets=[], columns=[];
  for (const [x,y,p] of template.pieces) {
    if (p === "pawnsW" && at(x,y+1) === "queensW" && !at(x,y-1) && !at(x,y-2)
      && [1,-1].some(d=>at(x+d,y) === "pawnsW" && at(x+d,y+1) === "queensW" && at(x+2*d,y+2) === "queensW"))
      floors.push([x,y]);
    if (p === "pawnsB" && at(x,y-1) === "pawnsW") {
      let rook=y-2;
      while(at(x,rook)==="pawnsW")rook--;
      if(at(x,rook)!=="rooksW" || at(x,rook-1)!=="queensW")continue;
      if(rook<y-2)columns.push([x,y,rook]);
      else if(adjacent.every(([dx,dy])=>at(x+dx,y+dy) !== "pawnsB") && !at(x,y+1))roofs.push([x,y]);
      else gateTargets.push([x,y]);
    }
  }
  const roofKeys = new Set(roofs.map(key));
  const exteriorFloors = floors.filter(([x,y]) => !floorFacesInterior(template,x,y) && [-1,0,1].some(dx => {
    for (let row=y-1; row>=0; row--) if (at(x+dx,row))
      return y-row>5 && (roofKeys.has([x+dx,row].join()) || [-1,1].some(s=>roofKeys.has([x+dx+s,row+2].join())));
    return true;
  }));
  const internalFloors=floors.filter(([x,y])=>!floorFacesInterior(template,x,y) && !exteriorFloors.some(q=>q[0]===x&&q[1]===y)
    && gateTargets.some(([u,v])=>Math.abs(u-x)<=4&&v<y-1&&v>=y-20));
  const gateFloors=floors.filter(([x,y])=>floorFacesInterior(template,x,y));
  const result = {template,board,floors:exteriorFloors,internalFloors,gateFloors,gateTargets,roofs,columns};
  geometry.set(template,result);
  return result;
}
export function marchExteriorFloors(template) {return wallFaces(template).floors;}
export function marchRoofPawns(template) {return wallFaces(template).roofs;}

// When a gate bishop takes a pawn on the floor and a native queen takes it
// back there, that queen is already standing on a physical opening.
function releaseFloor(part,faces,move,attack,localGate=null) {
  if(move?.piece!=="queensW" || !move.captured || attack?.captured!=="pawnsW" || !equal(attack.to,move.to))return null;
  const [x,y]=local(part,move.to), at=(u,v)=>faces.board.get(key([u,v]));
  return (localGate || !floorFacesInterior(faces.template,x,y)) && at(x,y)==="pawnsW" && at(x,y+1)==="queensW" && (at(x-1,y)==="pawnsW" || at(x+1,y)==="pawnsW")
    && !at(x,y-1) ? move.to : null;
}

// Thick bands in a single placement may be separated by an entire local
// gate (the critical crossings and JZDEC bottom are concrete examples).
// A native queen moving in a fresh band starts its own vacancy budget.
export function marchWallSector(template,localOrigin) {
  let sectors=islands.get(template);
  if(!sectors) {
    sectors=new Map();
    const queens=new Set(template.pieces.filter(p=>p[2]==="queensW").map(([x,y])=>[x,y].join()));
    for(const cell of queens) {
      if(sectors.has(cell))continue;
      const queue=[cell.split(",").map(Number)];sectors.set(cell,cell);
      for(let i=0;i<queue.length;i++) for(const [dx,dy] of adjacent) {
        const p=[queue[i][0]+dx,queue[i][1]+dy],k=key(p);
        if(queens.has(k)&&!sectors.has(k)){sectors.set(k,cell);queue.push(p);}
      }
    }
    islands.set(template,sectors);
  }
  return sectors.get(key(localOrigin))??null;
}

// A stepped JZDEC wall can be connected around a long detour. A visitor can
// instead open a lower roof from above. The actual pawn/rook/queen history
// distinguishes this fresh activation from merely moving another wall queen.
// A mandatory capture can activate the roof while the HALT clock gate is
// already open. Its original foot pawn cannot be taken twice. Recognise an
// actual return through its upper port before another native queen can move.
export function returnedClockGate(store,latest,earlier,history,end=history.length){
  if(!latest || !earlier || equal(latest.part.slice(2,4),earlier.part.slice(2,4)))return null;
  const [,id,x,y]=earlier.part;
  if(!store.templates[id].source.startsWith("transitions/fifty_move_rule_gate") ||
      !store.manifest.overview.components.some(([i,ox])=>store.templates[i].source==="state_caps/halt_state_top.txt"&&ox+22===x+4))return null;
  const port=[x+4,y+26];
  function lastTouch(at,start){
    for(let i=end-1;i>=start;i--)if(equal(history[i].to,at)||equal(history[i].from,at))return i;
    return -1;
  }
  let arrival=-1,visitor=null;
  for(let i=latest.ply+1;i<end;i++){
    const m=history[i];
    if(m.piece==="queensW" && equal(m.to,port) && m.from[0]===port[0] && m.from[1]>port[1]){arrival=i;visitor=m.to;}
    else if(visitor&&equal(m.from,visitor)&&m.piece==="queensW")visitor=m.to;
    else if(visitor&&equal(m.to,visitor))visitor=null;
  }
  if(!visitor || visitor[0]<x+4||visitor[0]>x+22||visitor[1]<y+14||visitor[1]>y+26)return null;
  const landing=history[arrival];
  const opened=[0,-1,1].some(dx=>{
    const foot=[history[earlier.ply].to[0]+dx,y+21],pushed=history[lastTouch(foot,0)];
    return store.templates[id].pieceMap.get(local(earlier.part,foot).join())==="pawnsB" &&
      pushed?.piece==="pawnsW"&&equal(pushed.to,foot)&&equal(pushed.from,[foot[0],foot[1]-1]);
  });
  if(!opened)return null;
  let original=landing.from;
  for(let i=arrival-1;i>=0;i--){
    const m=history[i];
    if(equal(m.to,original)){
      if(m.piece!=="queensW"||!m.from||m.deploy)return null;
      original=m.from;
    }else if(equal(m.from,original))return null;
  }
  const [,other,ox,oy]=latest.part;
  const native=[original[0]-ox,original[1]-oy];
  return !equal(original,store.manifest.markers?.whiteQueenStart) && store.templates[other].pieceMap.get(native.join())==="queensW" &&
    marchWallSector(store.templates[other],native)===latest.sector?arrival:null;
}

export function marchReentryTarget(template,part,move,history,start,end) {
  const side=sideActivation(template,part,move,history,start,end);
  if(side)return [side.x,side.y];
  const [x,y]=move.to,target=[x,y+2];
  if(move.from[1]!==y-1 || Math.abs(move.from[0]-x)>1)return null;
  const faces=wallFaces(template);
  const column=faces.columns.find(([u,,rook])=>part[2]+u===x && part[3]+rook===y);
  if(!column && ![...faces.roofs,...faces.gateTargets].some(([u,v])=>equal(world(part,u,v),target)))return null;
  // A native queen entering the receiving rook's square proves that it
  // is free. Black can move the roof pawn away or take the rook before
  // this handoff. The physical boundary pawn advance still opens the band.
  for(let i=start;i<end;i++) {
    const ply=history[i];
    if(ply.piece==="pawnsW"&&equal(ply.from,[x,y+1])&&equal(ply.to,target))
      return column?world(part,...column):target;
  }
  return null;
}

// A generated pipe can extend through a physical component in the compact
// manifest. Only the unsuppressed sections and the actual pipe-crossing
// channels are forbidden. Queen shuffles elsewhere in a crossing stay legal.
const pipeMasks=new WeakMap();
function rankAtFile(from,to,x) {
  if(from[1]===to[1])return from[1];
  const dx=to[0]-from[0],dy=to[1]-from[1];
  if(Number.isSafeInteger(dx) && Math.abs(dx)===Math.abs(dy))
    return from[1]+(x-from[0])*Math.sign(dx)*Math.sign(dy);
  // Both endpoints can be exact even when the displacement between them
  // is too long for Number. Preserve integral crossings for any segment.
  const width=BigInt(to[0])-BigInt(from[0]);
  const rise=(BigInt(x)-BigInt(from[0]))*(BigInt(to[1])-BigInt(from[1]));
  return rise%width===0n?Number(BigInt(from[1])+rise/width):null;
}

function marchPipeMask(store){
  const {manifest}=store;
  let mask=pipeMasks.get(store);
  if(!mask || mask.source!==manifest.lines){
    const top=manifest.overview?.components?.find(([i])=>/_state_top\.txt$/.test(store.templates[i].source));
    const lines=[];
    for(const line of manifest.lines??[]){
      if(line[8]!=="pipe" || line[3]!==0)continue;
      const end=line[2]+line[4]*line[5],lo=Math.min(line[2],end),hi=Math.max(line[2],end);
      if(!top || lo<top[2] || hi<=top[2])lines.push([line[1],lo,hi]);
    }
    const {file,lower,upper}=BLACK_INPUT_VERTICAL_ENTRANCE;
    const finite=new Map();
    for(const [id,x,y] of manifest.overview?.components??[]){
      if(store.templates[id]?.source!=="state_blocks/black_input_gate.txt")continue;
      if(!finite.has(x+file))finite.set(x+file,[]);
      finite.get(x+file).push([y+lower,y+upper]);
    }
    lines.sort((a,b)=>a[0]-b[0]);
    mask={source:manifest.lines,lines,finite,tiles:new Map()};pipeMasks.set(store,mask);
  }
  return mask;
}

async function pipeSpans(store,mask,x,base,size,k){
  const parts=await store.componentsFor({minX:x,maxX:x,minY:base,maxY:base+size-1});
  const spans=[];
  for(const [,id,px,py] of parts){
    const t=store.templates[id];
    if(x<px || x>=px+t.width || py>=base+size || py+t.height<=base || t.source.startsWith("single_pieces/"))continue;
    const channel=/misc\/pipe_[lr]_/.test(t.source) && x-px===(t.source.endsWith("/pipe_r_leak.txt")?19:11);
    spans.push([py,py+t.height-1,channel]);
  }
  if(mask.tiles.size>=4096)mask.tiles.clear();
  mask.tiles.set(k,spans);
  return spans;
}

// Candidate ranks run from the highest departure down to the divider.
export function firstRankBelow(ranks,level){
  let low=0,high=ranks.length;
  while(low<high){
    const mid=Math.floor((low+high)/2);
    if(ranks[mid]>=level)low=mid+1;
    else high=mid;
  }
  return low;
}

// Bound many parallel staging rays at once. The nearest vertical pipe
// stops each ray except beyond its ends or inside a possible component
// opening. Keep those ranks for ordinary physical obstruction checks.
export async function marchPipeBarrier(store,file,dx,dy,extent,ranks){
  const mask=marchPipeMask(store),size=store.manifest.chunkSize??128;
  const start=firstAtLeast(mask.lines,0,file+(dx>0?1:0));
  for(let i=dx>0?start:start-1;i>=0&&i<mask.lines.length;i+=dx){
    const [x,lo,hi]=mask.lines[i],distance=Math.abs(x-file);
    if(distance>extent)break;
    const shift=dy*distance;
    if(ranks[0]+shift<lo||ranks.at(-1)+shift>hi)continue;
    let cursor=firstRankBelow(ranks,hi-shift+1);
    const end=firstRankBelow(ranks,lo-shift);
    const outside=ranks.slice(0,cursor).concat(ranks.slice(end));
    while(cursor<end){
      const base=Math.floor((ranks[cursor]+shift)/size)*size,k=[x,base].join();
      const spans=mask.tiles.get(k)??await pipeSpans(store,mask,x,base,size,k);
      const next=Math.min(end,firstRankBelow(ranks,base-shift));
      if(next<=cursor)return null;
      for(const [a,b,channel] of spans){
        if(channel)continue;
        const stop=Math.min(next,firstRankBelow(ranks,a-shift));
        for(let j=Math.max(cursor,firstRankBelow(ranks,b-shift+1));j<stop;j++)outside.push(ranks[j]);
      }
      cursor=next;
    }
    return {reach:distance-1,outside:outside.sort((a,b)=>b-a)};
  }
  return null;
}

export async function usesForbiddenMarchPipe(game,from,to) {
  const {store}=game,manifest=store.manifest,mask=marchPipeMask(store);
  // This finite blue channel is wholly inside the BLACK input template.
  // A lateral challenge at its mouth does not travel along its file.
  if(from[0]===to[0])for(const [lo,hi] of mask.finite.get(from[0])??[]){
    if(Math.max(lo,Math.min(from[1],to[1]))<Math.min(hi,Math.max(from[1],to[1])))return true;
  }
  const minX=Math.min(from[0],to[0]), maxX=Math.max(from[0],to[0]);
  for(let i=firstAtLeast(mask.lines,0,minX);i<mask.lines.length;i++){
    const [x,lo,hi]=mask.lines[i];
    if(x>maxX)break;
    let low,high;
    if (from[0] === to[0]) {
      low = Math.max(lo,Math.min(from[1],to[1])); high = Math.min(hi,Math.max(from[1],to[1]));
    } else {
      const y=rankAtFile(from,to,x);
      if (y===null) continue;
      low = Math.max(lo,y); high = Math.min(hi,y);
    }
    if (high < low) continue;
    // Jump across genuine component rectangles. The first unowned point is
    // already conclusive, even for a pipe a billion squares long.
    for (let y=low;y<=high;) {
      const size=manifest.chunkSize??128,base=Math.floor(y/size)*size,k=[x,base].join();
      const spans=mask.tiles.get(k)??await pipeSpans(store,mask,x,base,size,k);
      let coveredUntil=y-1;
      const tileEnd=Math.min(high,base+size-1);
      for(const [first,last,channel] of spans){
        if(channel && first<=tileEnd && last>=y)return true;
        if(first<=y && y<=last)coveredUntil=Math.max(coveredUntil,last);
      }
      if (coveredUntil < y) return true;
      // Exceptionally tall custom placements can cover many empty chunks.
      // Check possible overlapping crossing channels once over the whole span.
      if(Math.min(coveredUntil,high)-y>size*8){
        const end=Math.min(coveredUntil,high);
        const parts=await store.componentsFor({minX:x,maxX:x,minY:y,maxY:end});
        for(const [,id,px,py] of parts){
          const t=store.templates[id];
          if(/misc\/pipe_[lr]_/.test(t.source) && py<=end && py+t.height>y &&
              x-px===(t.source.endsWith("/pipe_r_leak.txt")?19:11))return true;
        }
        y=end+1;continue;
      }
      y=Math.min(tileEnd,coveredUntil)+1;
    }
  }
  return false;
}

async function offer(game,from,to,options,stage,reason,travelling=false) {
  if (!options.isCurrent() || equal(from,to)) return null;
  const piece = await game.pieceAt(...from), captured = await game.pieceAt(...to) ?? null;
  if (!piece?.endsWith("W") || captured?.endsWith("W") || !await game.validatePattern(piece,from,to,captured)) return null;
  const move = {from,to,piece,captured};
  const context = {travelling,inTransition:options.inTransition === true,stage,...(options.localGate?{localGate:options.localGate}:{})};
  if (!await options.accept(move,context) || !options.isCurrent()) return null;
  return {ok:true,move,reason,...context};
}

function gateOptions(options,gate) {
  return {...options,localGate:gate,
    accept:(move,context)=>options.accept(move,{...context,localGate:gate}),
    ...(options.acceptOn?{acceptOn:(game,move,context)=>options.acceptOn(game,move,{...context,localGate:gate})}:{})};
}

function gateBelowFloor(t,part,x,y) {
  for(const dx of [0,-1,1]){
    const gate=marchGateAt(t,part,x+dx,y-1);
    if(gate)return gate;
  }
  return null;
}

function currentLocal(game,part,board,at) {
  const k = key(at);
  return game.dynamic.get(k) ?? (game.removed.has(k) ? null : board.get(key(local(part,at))));
}

// Filling an empty original queen square transports a vacancy. Filling a
// guardian or pawn square opens another gap in the band. Try the first kind
// all the way to a usable opening before resorting to the second.
async function shortestVacancy(game,march,faces,holes,refused,allowance,viableHole,options) {
  const {part}=march;
  const queenGaps=[],boundaryGaps=[],goals=new Map();
  const template = game.store.templates[part[1]];
  const sector=march.origin && marchWallSector(template,local(part,march.origin));
  // Sparse occupancy also reflects a projected capture, recapture or Undo.
  for (const cell of game.removed) {
    if(game.dynamic.has(cell))continue;
    const at=game.store.coordinatesOf?.(cell)??cell.split(",").map(Number),origin=local(part,at);
    if(origin[0]<0 || origin[1]<0 || origin[0]>=template.width || origin[1]>=template.height)continue;
    const original=faces.board.get(key(origin));
    if(original==="queensW"){
      if(!sector||marchWallSector(template,origin)===sector)queenGaps.push([...at]);
    }else if(["rooksW","bishopsW","pawnsW"].includes(original)&&
      adjacent.some(([dx,dy])=>marchWallSector(template,[origin[0]+dx,origin[1]+dy])===sector))boundaryGaps.push([...at]);
  }
  // Every shuffle follows contiguous original queen squares. A goal in
  // another band is unreachable unless it is already a boundary vacancy.
  let connected=!sector;
  for (const at of holes) {
    const target=[at[0],at[1]+1];
    goals.set(key(target),at);
    if(!connected && marchWallSector(template,local(part,target))===sector)connected=true;
  }
  if(!connected && !boundaryGaps.some(at=>goals.has(key(at))))return null;
  for(const starts of [queenGaps,boundaryGaps]){
    const queue=starts.map(at=>({at,depth:0,first:null})),seen=new Set(starts.map(key));
    for (let i=0;i<queue.length;i++) {
      if(options.checkpoint)await options.checkpoint();
      if(!options.isCurrent())return null;
      const {at,depth,first} = queue[i], hole = goals.get(key(at));
      if (hole) {
        const step = first ?? [hole,at];
        if (!refused.has(step.map(key).join("/")) && (!viableHole || await viableHole(hole))) return {step,hole,depth};
      }
      if (depth >= allowance) continue;
      directions: for (const [dx,dy] of adjacent) {
        let x=at[0]+dx,y=at[1]+dy,square;
        // Moving a queen across a run of empty wall squares costs one move.
        // Check each original and current occupant just once per direction.
        for(;;x+=dx,y+=dy){
          if(faces.board.get((x-part[2])+","+(y-part[3]))!=="queensW")continue directions;
          square=x+","+y;
          const occupant=game.dynamic.get(square)??(game.removed.has(square)?null:"queensW");
          if(!occupant)continue;
          if(occupant!=="queensW"||seen.has(square))continue directions;
          break;
        }
        const q=[x,y],step = first ?? [q,at];
        if (!first && (sector && marchWallSector(template,local(part,q))!==sector ||
          refused.size && refused.has(step.map(key).join("/")))) continue;
        seen.add(square);
        queue.push({at:q,depth:depth+1,first:step});
      }
    }
  }
  return null;
}

// Follow physical identities from the gate-opening pawn push. A replacement
// can leave through the opening on a later turn after an actual queen trade.
function trackVisitorDepartures(history,exits,exchange,initial=[],guardians) {
  const seen=new Map(initial.map((square,index)=>[key(square),{square,departure:index}]));
  const intercepted=new Map();
  for (let i=0;i<history.length;i++) {
    const move=history[i];
    if (!move.from || !move.to) continue;
    const from=key(move.from),to=key(move.to);
    const prior=seen.get(from),victim=seen.get(to);
    seen.delete(from);seen.delete(to);
    intercepted.delete(from);
    const recaptured=intercepted.get(to);
    intercepted.delete(to);
    const inherited=recaptured && exchange?.recaptures.has(move)?recaptured:null;
    if(victim&&["queensB","pawnsB","bishopsB"].includes(move.piece)&&move.captured==="queensW")intercepted.set(to,victim);
    if(move.piece==="queensW" && (prior || inherited || exits(move,i)))
      seen.set(to,{square:move.to,departure:prior?.departure??initial.length+i,exit:(prior??inherited)?.exit??move});
  }
  if(guardians)for(const square of guardians.keys())seen.delete(square);
  const visitors=[...seen.values()];
  // A third queen can use the opening to take a register. Keep the original
  // pair together while both survive, even as they trade places in move order.
  if(visitors.length>2)visitors.sort((a,b)=>a.departure-b.departure);
  return visitors;
}

export function trackMarchVisitors(history,exits,exchange,initial,guardians) {
  return trackVisitorDepartures(history,exits,exchange,initial,guardians).map(visitor=>visitor.square);
}

const knownTravellers = new WeakMap();

export function nativeMarchQueen(game,{part,sector},at,ply=game.history.length,lookup){
  const origin=lookup?lookup(at,"queensW",ply):originalMarchSquare(game,at,"queensW",ply);
  return Boolean(origin && sector && !equal(origin,game.store.manifest.markers?.whiteQueenStart) &&
    marchWallSector(game.store.templates[part[1]],local(part,origin))===sector);
}

export function insideMarchPocket(store,pocket,at) {
  const gate=marchGateAt(store.templates[pocket[1]],pocket,...local(pocket,at));
  return gate?.[4]===pocket[4];
}

// A native wall queen can use an open floor to capture a local Black actor
// in its own pocket. The geometry of this compulsory reply can coincide with
// the escorts' departure diagonal. Check the physical identities, including
// in saved games where the move carries no strategy annotation.
function nativeGuardianPocket(game,ply,activations,count,lookup) {
  const move=game.history[ply],arrival=game.history[ply-1];
  if(!["queensB","rooksB","bishopsB","pawnsB"].includes(move.captured) || !arrival?.from ||
      arrival.piece!==move.captured || !equal(arrival.to,move.to))return null;
  const native=lookup(move.from,move.piece,ply);
  const actor=lookup(move.to,move.captured,ply);
  if(!native || !actor || equal(native,game.store.manifest.markers?.whiteQueenStart))return null;
  for(let i=count-1;i>=0;i--){
    const {part}=activations[i],template=game.store.templates[part[1]],origin=local(part,native);
    if(template.pieceMap.get(key(origin))!=="queensW" || whiteGuardianException(template.source,origin,"queensW") ||
       template.pieceMap.get(key(local(part,actor)))!==move.captured)continue;
    const pocket=marchGateAt(template,part,...local(part,move.to));
    if(!pocket || !insideMarchPocket(game.store,pocket,actor) || !insideMarchPocket(game.store,pocket,arrival.from))continue;
    if(template.pieceMap.get(key(local(part,move.from)))?.endsWith("W") ||
        insideMarchPocket(game.store,pocket,move.from))return pocket;
  }
  return null;
}

// Track actual passage across a pawn opening, including holes inside a
// stepped template's rectangle. Reconstructible from physical history alone,
// so a manually matched move and an Undo use the same protection policy.
export function marchTravellingSquares(game,march) {
  return marchTravelState(game,march).squares;
}

// Extend a physical prefix only within one activation. Keep the openings,
// guardian identities and pending interceptions together so an Undo,
// an alternative reply and a projected follow-up can branch independently.
export function marchTravelState(game,march,end=game.history.length,original) {
  const {history}=game,last=history[end-1];
  if(!last || !march?.part)return {squares:[],travellers:new Map(),guardians:new Map(),guardianMoves:new WeakSet()};
  const release=march.ply<end?history[march.ply]:undefined,activations=march.activations??[march];
  const first=activations[0].ply,lookup=original??marchOriginLookup(game,first);
  const revision=marchHistoryRevision(game);
  let previous;
  for(let n=end;n>march.ply&&n>=end-2;n--){
    const cached=knownTravellers.get(history[n-1]);
    if(!cached || cached.revision!==revision || cached.length!==n || cached.release!==release ||
        cached.state.store!==game.store || cached.state.ply!==march.ply)continue;
    if(n===end)return cached.state;
    if(cached.index===activations.length)previous=cached;
    break;
  }
  const holes=previous?[...previous.holes]:[],upperGates=previous?[...previous.upperGates]:[];
  const trackers=new Map(previous?.state.travellers),guardians=new Map(previous?.state.guardians);
  const guardianMoves=new Set(previous?.state.guardianMoves);
  const registers=game.store.manifest.markers?.registerQueens??[],intercepted=new Map(previous?.intercepted);
  let index=previous?.index??0,floorKeys=previous?.floorKeys??new Set(),roofKeys=previous?.roofKeys??new Set();
  const sideGates=previous?.sideGates??[],wallHoles=previous?.wallHoles??[];
  for(let i=previous?.length??first;i<end;i++) {
    const m=game.history[i];
    if(!m.from||!m.to)continue;
    const from=key(m.from),to=key(m.to);
    const activation=i===activations[index]?.ply;
    if(activation) {
      const owner=activations[index++],{part}=owner;
      const template=game.store.templates[part[1]],faces=wallFaces(template);
      const edge=sideActivation(template,part,m,game.history,0,i);
      if(edge)sideGates.push(edge);
      const breach=wallHoleBreach(template,part,m);
      if(breach)wallHoles.push({breach,owner});
      floorKeys=new Set([...faces.floors,...faces.internalFloors,...faces.gateFloors].map(([x,y])=>key(world(part,x,y))));
      roofKeys=new Set(faces.roofs.map(([x,y])=>key(world(part,x,y-2))));
      const released=releaseFloor(part,faces,m,game.history[i-1],true);
      if(released)holes.push(released);
    }
    if(m.piece==="pawnsW" && floorKeys.has(key(m.from)) && equal(m.to,[m.from[0],m.from[1]+1]))holes.push(m.from);
    if(activation&&m.piece==="queensW"&&roofKeys.has(key(m.to))) upperGates.push(m.to);
    if(m.piece==="rooksW"&&roofKeys.has(key(m.from))&&equal(m.to,[m.from[0],m.from[1]-1]))upperGates.push(m.from);
    const prior=trackers.get(from),victim=trackers.get(to),pocket=guardians.get(from);
    trackers.delete(from);trackers.delete(to);
    guardians.delete(from);guardians.delete(to);
    intercepted.delete(from);
    const capturedEscort=intercepted.get(to);
    intercepted.delete(to);
    if(victim&&m.captured==="queensW"){
      const origin=m.piece==="queensB"?lookup(m.from,m.piece,i):null;
      if(m.piece==="pawnsB"||m.piece==="bishopsB"||origin&&registers.some(at=>equal(at,origin)))intercepted.set(to,victim);
    }
    if(m.piece!=="queensW")continue;
    const recaptured=capturedEscort&&["queensB","pawnsB","bishopsB"].includes(m.captured);
    const departure=prior??(recaptured?capturedEscort:null);
    const releasePly=departure?.releasePly??activations[index-1].ply;
    const traveller={square:m.to,releasePly,wallExit:departure?.wallExit??!m.captured};
    if(prior || recaptured){trackers.set(to,traveller);continue;}
    if(pocket){
      if(insideMarchPocket(game.store,pocket,m.to)){
        guardians.set(to,pocket);
        guardianMoves.add(m);
      }
      else trackers.set(to,traveller);
      continue;
    }
    const [x,y]=m.from,dx=m.to[0]-x,dy=m.to[1]-y;
    const exiting=!activation && dy<0 && holes.some(([hx,hy])=>y>=hy && m.to[1]<=hy && x+(y-hy)*Math.sign(dx)===hx);
    const ascending=dy>0 && Math.abs(dx)===dy && upperGates.some(([gx,gy])=>
      y<=gy && m.to[1]>=gy+2 && x+(gy-y)*Math.sign(dx)===gx);
    // Taking the flank pawn beyond a prepared upper rook vacancy also
    // completes the exit. A compulsory capture in the pocket does not.
    if(ascending && m.captured==="pawnsB" && upperGates.some(([hx,hy])=>
        m.to[1]===hy+2 && Math.abs(m.to[0]-hx)===2 && exitsUpperFace(m,[hx,hy+2])))traveller.wallExit=true;
    if(exiting||ascending||sideGates.some(edge=>sidePassage(m,edge))||
        wallHoles.some(({breach,owner})=>exitsWallHole(m,breach)&&nativeMarchQueen(game,owner,m.from,i,lookup))){
      const guard=nativeGuardianPocket(game,i,activations,index,lookup);
      if(guard){guardians.set(to,guard);guardianMoves.add(m);}
      else trackers.set(to,traveller);
    }
  }
  const state={store:game.store,ply:march.ply,squares:[...trackers.values()].map(item=>item.square),travellers:trackers,guardians,guardianMoves};
  knownTravellers.set(last,{length:end,release,revision,state,index,holes,upperGates,floorKeys,roofKeys,sideGates,wallHoles,intercepted});
  return state;
}

// Only a travelling queen commits White to an opening. A local guardian
// can recapture along exactly the same ray while the vacancy is elsewhere.
function departedOpening(game,march,after,crossed) {
  for (let i=after+1;i<game.history.length;i++) {
    const move=game.history[i];
    if (move.piece==="queensW" && crossed(move) && !marchTravelState(game,march).guardianMoves.has(move)) return true;
  }
  return false;
}

const possibleReceiver=source=>!marchTransitComponent(source);
async function roofTargets(game,part,hole,travellers,localShelf=false,localGate=null) {
  const {store} = game, [hx,hy] = hole;
  const placements = [[part[1],part[2],part[3]]];
  if(!localShelf&&!localGate){
    const near=overviewPlacements(store,possibleReceiver,hx-4,hx+4,-Infinity,hy-1);
    for(const row of near.sort((a,b)=>a.order-b.order))placements.push(row.part);
  }
  // Compact overviews deliberately omit ordinary pipe crossings. The first
  // physical obstacle on each candidate approach file identifies such a wall
  // without loading a rectangle the height of the machine.
  const {removed,dynamic}=withoutPieces(game,travellers);
  const floor=store.manifest.bounds.minY-2;
  for(let x=hx-4;x<=hx+4;x++) {
    const hit=await store.firstOccupiedOnSegment([x,hy-1],[x,floor],removed,dynamic);
    if(!hit)continue;
    const parts=await store.componentsFor({minX:x,maxX:x,minY:hit.y,maxY:hit.y});
    for(const p of parts) {
      const t=store.templates[p[1]];
      if(x>=p[2]&&x<p[2]+t.width&&hit.y>=p[3]&&hit.y<p[3]+t.height)placements.push(p.slice(1,4));
    }
  }
  const candidates = new Map();
  for (const [id,x,y] of placements) {
    const t = store.templates[id];
    const own=id===part[1]&&x===part[2]&&y===part[3];
    if(localShelf && !own || marchTransitComponent(t.source) && !own)continue;
    if (hx < x-4 || hx >= x+t.width+4 || y >= hy) continue;
    const faces=wallFaces(t);
    // A subordinate gate can require taking its critical pawn and then
    // advancing the pawn/rook below, as in the original release. It is a
    // choice only from inside that gate's own wall. Every candidate must
    // pass the same actual capture restrictions and immobility tests.
    const sides=marchSideFaces(t);
    const openings=[...faces.roofs,...(own?faces.gateTargets:[]),...[...sides.values()].map(f=>[f.x,f.y])];
    for (const [px,py] of openings) {
      if(localGate){
        const area=marchGateAt(t,part,px,py);
        if(!own || area?.[4]!==localGate[4])continue;
      }else if(!sides.has(key([px,py])) && roofOverInterior(t,px,py))continue;
      const to = [x+px,y+py];
      if ((localGate || Math.abs(to[0]-hx)<=4) && to[1]<hy-1)
        candidates.set(key(to),{to,part:[null,id,x,y],entrance:besideMarchEntrance(t,px,py)});
    }
  }
  return [...candidates.values()].sort((a,b)=>Number(b.entrance)-Number(a.entrance) || b.to[1]-a.to[1] || Math.abs(a.to[0]-hx)-Math.abs(b.to[0]-hx) || a.to[0]-b.to[0]);
}

export async function activateMarchWall(game,part,target,travellers,options,rookRank=target[1]-2) {
  options = {isCurrent:()=>true,...options};
  const [x,y] = target, pawn = [x,rookRank+1], guardian = [x,rookRank], queen = [x,rookRank-1];
  const template=game.store.templates[part[1]],relative=local(part,target);
  const side=marchSideFaces(template).get(key(relative));
  if(side)return activateMarchSide(game,part,side,travellers,options,offer);
  const scope=options.localGate;
  if(roofOverInterior(template,...relative) && (!scope || !part.slice(1,4).every((v,i)=>scope[i+1]===v) ||
      ![marchGateAt(template,part,...relative),marchGateBelow(template,part,...relative)].some(g=>g?.[4]===scope[4])))return null;
  const at = p => game.pieceAt(...p);
  const propose = (from,to,stage,reason,travel=false) => offer(game,from,to,options,stage,reason,travel);
  const occupant = await at(target);
  // A local gate can have several White pawns above the receiving rook.
  // Follow the physical vacancy down the file, including after interruptions.
  for(let rank=y;rank>rookRank+1;rank--){
    if(rank===y?occupant:await at([x,rank]))continue;
    const from=[x,rank-1];
    if(await at(from)!=="pawnsW")continue;
    const result=await propose(from,[x,rank],"push-wall-pawn","Advance the unblocked wall pawn to clear its guardian.");
    if(result)return result;
  }
  async function fillVacancy(board,rules) {
    for (const dx of [0,-1,1]) {
      const from = [queen[0]+dx,queen[1]];
      if (await board.pieceAt(...from) !== "queensW" || !unmovedWallQueen(game,part,from,options.lookup)) continue;
      const result = await offer(board,from,guardian,rules,"activate-wall","Move an original wall queen into the guardian's vacancy to activate this wall.");
      if (result) return result;
    }
  }
  const holder=await at(guardian);
  if (!holder?.endsWith("W")) {
    const fill=await fillVacancy(game,options);
    if(fill)return fill;
  }
  if (!await at(pawn) && holder === "rooksW") {
    const result = await propose(guardian,pawn,"clear-guardian","Lift the wall rook into the pawn's old square, freeing the queen behind it.");
    if (result) return result;
  }
  if (holder==="queensW" && occupant==="pawnsW" && !await at(pawn) && options.acceptOn &&
      game.history.some(m=>m.piece==="pawnsW" && equal(m.from,pawn) && equal(m.to,target))) {
    // A queen that recaptured on the lost rook's square may need to move
    // aside. Check that a fresh native can use her vacancy before committing
    // the clearance. Black's actual reply will be checked on the next ply.
    const clear=await propose(guardian,pawn,"clear-guardian",
      "Move the recapturing queen into the pawn's old square so another native queen can take over.");
    if(clear){
      const board=new SparseGame(game.store);
      board.restore(game);board.history=forkMoveHistory(game.history);
      board.commitMove(guardian,pawn,"queensW",null);board.turn="W";
      const checked={...options,accept:(move,context)=>options.acceptOn(board,move,context)};
      if(await fillVacancy(board,checked))return clear;
    }
  }
  if (occupant === "queensW" && (travellers.some(at=>equal(at,target)) ||
      options.march && marchTravellingSquares(game,options.march).some(at=>equal(at,target)))) {
    for (const [dx,dy] of [[0,1],[-1,1],[1,1],[-1,0],[1,0],[0,2],[-2,2],[2,2],[-2,0],[2,0]]) {
      const result = await propose(target,[x+dx,y+dy],"clear-pawn-file","Move the visiting queen aside so the wall pawn can advance.",true);
      if (result) return result;
    }
  }
  if (occupant === "pawnsB") for (const from of travellers) {
    const result = await propose(from,target,"breach-wall","Capture the Black pawn above the next wall.",true);
    if (result) return result;
  }
  return null;
}

// The pair only needs a small number of staging squares at each end of
// the long free file. Search their JOINT positions: a move which would
// temporarily separate the queens cannot be part of the route.
async function navigatePair(game,travellers,hole,target,options,above=false,approach=null) {
  if (!travellers.length) return null;
  const pair = travellers.slice(0,2), sites = new Map();
  const add = p => sites.set(key(p),p);
  add(target); pair.forEach(add);
  for(const square of approach?.previousStops??[])add(square);
  for (const x of new Set([hole[0],target[0],...pair.map(p=>p[0]),target[0]-1,target[0]+1])) {
    for (const dy of [1,2,3,4]) {add([x,hole[1]+(above?dy:-dy)]); add([x,target[1]+dy]);}
  }
  if(approach)for(const center of [approach.launch,approach.preparation,approach.bend]){
    if(!center)continue;
    // At a diagonal turn the other queen needs a nearby square from
    // which to guard the lead queen's first move down the clear file.
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)add([center[0]+dx,center[1]+dy]);
  }
  const allowedSegment=async (from,to)=>!crossesMarchInterior(game.store,from,to,options.localGate) && !await usesForbiddenMarchPipe(game,from,to);
  const move=await findEscortedMove(game,pair,sites.values(),target,{...options,allowedSegment});
  if (!move) return null;
  return {ok:true,move,stage:"escort-wall",travelling:true,inTransition:false,localGate:options.localGate,
    reason:pair.length===1?"Continue with the surviving queen toward the next wall."
      :equal(move.to,target)?"Take the wall pawn with a protected queen.":"Lead the protected pair toward the pawn on the next wall."};
}

function roofGate(t,part,x,y) {
  return marchGateAt(t,part,x,y)??marchGateAt(t,part,x,y+1)??marchGateBelow(t,part,x,y);
}

function permittedRoof(t,part,x,y,gate) {
  return gate ? roofGate(t,part,x,y)?.[4]===gate[4] : !roofOverInterior(t,x,y);
}

function preparedRoof(game,march,faces,gateScope=null) {
  const {part,ply}=march;
  for(let i=ply;i<game.history.length;i++) {
    const m=game.history[i];
    if(!m.from||!m.to)continue;
    const startup=i===ply && m.piece==="queensW";
    const drop=m.piece==="rooksW" && equal(m.to,[m.from[0],m.from[1]-1]);
    if(!startup&&!drop)continue;
    const gate=startup?m.to:m.from, target=[gate[0],gate[1]+2];
    if(faces.roofs.some(([x,y])=>equal(world(part,x,y),target) && permittedRoof(faces.template,part,x,y,gateScope)))return {target,index:i};
  }
  return null;
}

function exitsUpperFace(m,target) {
  const [x,y]=target;
  const dy=m.to[1]-m.from[1],dx=m.to[0]-m.from[0];
  return dy>0 && m.from[1]<=y-2 && m.to[1]>=y && Math.abs(dx)===dy
    && m.from[0]+(y-2-m.from[1])*Math.sign(dx)===x;
}

async function upperStaging(game,x,y,d,replacement=false) {
  const landing=[x+2*d,y];
  const sites=[[landing[0]+2*d,y+2],[landing[0]+d,y+1]];
  if(replacement)sites.push([landing[0],y+2],[landing[0],y+1]);
  for(const square of sites){
    if(!await game.pieceAt(...square) && await game.validatePattern("queensW",landing,square,null)
        && !await usesForbiddenMarchPipe(game,landing,square))return square;
  }
  return null;
}

async function upperLaunchDirections(game,part,faces,x,y,scope=null) {
  const directions=[];
  for(const d of [-1,1]) {
    const landing=[x+2*d,y];
    const occupant=await game.pieceAt(...landing);
    if(crossesMarchInterior(game.store,[x,y-2],landing,scope) || faces.board.get(key(local(part,landing)))!=="pawnsB"
      || await game.pieceAt(x+d,y-1) || !await upperStaging(game,x,y,d))continue;
    if(occupant!=="pawnsB"){
      // A capture during release may already have removed the roof pawn.
      // A friendly recapturing pawn can clear this launch by advancing.
      if(!game.history.some(m=>m.piece==="pawnsB"&&equal(m.from,landing)||m.captured==="pawnsB"&&equal(m.to,landing)))continue;
      if(occupant && (occupant!=="pawnsW" || await game.pieceAt(landing[0],y+1)))continue;
    }
    let isolated=true;
    for(const [dx,dy] of adjacent)if(await game.pieceAt(landing[0]+dx,landing[1]+dy)==="pawnsB"){isolated=false;break;}
    if(isolated)directions.push(d);
  }
  return directions;
}

async function refillWallDiagonal(game,march,square,d,options,upper){
  const template=game.store.templates[march.part[1]];
  for(const [dx,dy] of adjacent){
    const from=[square[0]+dx,square[1]+dy];
    if(dx===d*dy||marchWallSector(template,local(march.part,from))!==march.sector||
        await game.pieceAt(...from)!=="queensW")continue;
    const refill=await offer(game,from,square,options,upper?"refill-upper-diagonal":"refill-floor-diagonal",
      upper?"Bring a guarded wall queen onto the diagonal serving the upper exit.":
        "Move a guarded native queen onto the open diagonal so she can escort the waiting traveller.",true);
    if(refill)return refill;
  }
  return null;
}

// A stepped wall can have a short route to its exposed *upper* face while
// its next usable bottom face lies more than forty shuffles away. In the
// actual templates a rook stands between the wall queen and the pawn above.
// Pull that rook into the vacancy, or use the gap left by an arriving pair.
// The neighbouring isolated roof pawn can then be taken through the gap.
async function upperFaceRoute(game,march,faces,allowance,options,toDivider=false) {
  const {part}=march;
  const entry=preparedRoof(game,march,faces,options.localGate);
  if(!entry) {
    const goals=faces.roofs.filter(([x,y])=>permittedRoof(faces.template,part,x,y,options.localGate)).map(([x,y])=>world(part,x,y-4));
    const rejected=new Set();
    for(;;) {
      const p=await shortestVacancy(game,march,faces,goals,rejected,allowance,async ([x,y])=>
        (await upperLaunchDirections(game,part,faces,x,y+4,options.localGate)).length>0,options);
      if(!p||!options.isCurrent())return null;
      const [x,y]=p.hole;
      const [from,to]=p.depth?p.step:[[x,y+2],[x,y+1]];
      // Before filling the last vacancy with the rook, verify an actual
      // permitted first queen capture on the resulting board. A geometrically
      // isolated pawn can still be a restricted blockade target.
      if(!p.depth && options.acceptOn) {
        const after=new SparseGame(game.store);
        after.restore(game);
        const moved=await after.move(from,to);
        if(moved.ok) {
          after.history=[...game.history,after.history[0]];
          const ready=await upperFaceRoute(after,march,faces,allowance,{
            ...options,accept:(move,context)=>options.acceptOn(after,move,context)
          },toDivider);
          if(ready?.stage!=="leave-upper-wall" && ready?.stage!=="clear-roof-pawn"){rejected.add(p.step.map(key).join("/"));continue;}
        }
      }
      const result=await offer(game,from,to,options,p.depth?"shift-vacancy":"open-upper-wall",
        p.depth?"Shift the vacancy toward the upper wall guardian.":"Draw the wall rook into the vacancy below the isolated pawn.");
      if(result)return result;
      rejected.add(p.step.map(key).join("/"));
    }
  }
  const {target:[x,y],index}=entry;
  const history=game.history.slice(index+1);
  const visitors=trackVisitorDepartures(history,m=>exitsUpperFace(m,[x,y]),options.exchange,[],marchTravelState(game,march).guardians);
  const travellers=visitors.map(visitor=>visitor.square);
  // An upper exit inside a local gate can face another pawn on the same
  // stepped wall. Once the pair starts opening that file, finish the
  // handoff even if the first visitor has since cleared the opening.
  const capturedRoof=toDivider && history.find(m=>m.piece==="queensW" && m.captured==="pawnsB"
    && m.to[1]===y && Math.abs(m.to[0]-x)===2 && faces.roofs.some(p=>equal(world(part,...p),m.to)));
  const handoff=capturedRoof && history.some(m=>m.piece==="pawnsW" && equal(m.to,capturedRoof.to));
  if(handoff){
    const continuation=await activateMarchWall(game,part,capturedRoof.to,travellers,options);
    if(continuation)return continuation;
  }
  const blackUpper=toDivider&&faces.template.source==="state_blocks/black_input_gate.txt"&&equal(local(part,[x,y]),[32,72]);
  const survivor=travellers.length===1&&options.exchange?.survivors.has(key(travellers[0]));
  const replace=history.some(m=>m.captured==="queensW");
  // The diagonal from the rook vacancy through the isolated roof pawn
  // also serves its escort. A forced capture can block the staging square
  // before either queen leaves. Clear the actual lane before dispatching
  // another queen into it, on either side of any prepared upper face.
  if(travellers.length<2 && options.acceptOn && !options.checkingClearance &&
      history.some(m=>m.captured && ["pawnsW","rooksW","bishopsW","knightsW"].includes(m.piece))){
    const rays=[-1,1].filter(d=>faces.board.get(key(local(part,[x+2*d,y])))==="pawnsB" &&
        !crossesMarchInterior(game.store,[x,y-2],[x+2*d,y],options.localGate))
      .map(d=>[[x,y-2],[x+4*d,y+2]]);
    if(rays.length){
      const {clearMarchCaptureObstruction}=await import("../victory-march-clearance.js");
      const nextOn=board=>upperFaceRoute(board,march,faces,allowance,{...options,checkingClearance:true,
        accept:(move,context)=>options.acceptOn(board,move,context)},toDivider);
      const clear=await clearMarchCaptureObstruction(game,march,{...options,nextOn},rays);
      if(clear)return clear;
    }
  }
  if(survivor&&blackUpper){
    const scope=options.localGate??roofGate(faces.template,part,32,72);
    if(scope){
      const {blackInputUpperHandoff}=await import("./victory-march-black-input.js");
      const scoped=gateOptions(options,scope);
      const join=await blackInputUpperHandoff(game,march,[x,y],travellers,loneTravellerOptions(game,scoped));
      if(join)return {...join,localGate:scope};
    }
  }
  if(survivor&&!blackUpper)options=loneTravellerOptions(game,options);
  else if(travellers.length<2) {
    const soloAvailable=allRegistersGone(game,options.exchange);
    const departing=soloAvailable||survivor?loneTravellerOptions(game,options):options;
    if(travellers.length===1 && travellers[0][1]===y) {
      const first=travellers[0],d=Math.sign(first[0]-x);
      const staging=await upperStaging(game,x,y,d,replace);
      const result=staging && await offer(game,first,staging,departing,"clear-upper-exit",
        "Extend the protected diagonal so the escort can follow the first queen outside.",true);
      if(result)return result;
    }
    const directions=travellers.length?[Math.sign(travellers[0][0]-x)]:await upperLaunchDirections(game,part,faces,x,y,options.localGate);
    if(!travellers.length && replace){
      // An earlier pair took this roof pawn before being intercepted. Its
      // opening is still usable by the next native queens on the diagonal.
      for(const m of history){
        if(m.piece!=="queensW" || m.captured!=="pawnsB" || m.to[1]!==y || Math.abs(m.to[0]-x)!==2 || !exitsUpperFace(m,entry.target))continue;
        const d=Math.sign(m.to[0]-x);
        if(!directions.includes(d) && !await game.pieceAt(...m.to) && await upperStaging(game,x,y,d,true))directions.push(d);
      }
    }
    for(const d of directions) {
      const breach=[x+2*d,y],landings=travellers.length?[[travellers[0][0]-d,travellers[0][1]-1]]:[breach];
      if(!travellers.length && await game.pieceAt(...breach)==="pawnsW"){
        const clear=await offer(game,breach,[breach[0],y+1],options,"clear-roof-pawn",
          "Advance the pawn that took the roof guard so the pair can use its diagonal.");
        if(clear&&options.acceptOn){
          const board=new SparseGame(game.store);
          board.restore(game);board.history=forkMoveHistory(game.history);board.turn="W";
          board.commitMove(clear.move.from,clear.move.to,"pawnsW",null);board.turn="W";
          const ready=await upperFaceRoute(board,march,faces,allowance-1,
            {...options,accept:(move,context)=>options.acceptOn(board,move,context)},toDivider);
          if(ready?.stage==="leave-upper-wall"&&equal(ready.move.to,breach))return clear;
        }
        continue;
      }
      if(replace&&travellers.length&&!equal(landings[0],breach)&&!equal(travellers[0],breach))landings.push(breach);
      for(const landing of landings)for(let n=0;n<=4;n++) {
        const from=[x-n*d,y-2-n];
        if(await game.pieceAt(...from)!=="queensW")continue;
        const result=await offer(game,from,landing,travellers.length?options:departing,"leave-upper-wall",
          travellers.length?"Follow through the upper opening while maintaining mutual protection.":
            await game.pieceAt(...landing)?"Take the isolated pawn on the adjoining file pair to open the upper face.":"Send the next wall queen through the vacated upper opening.",true);
        if(result)return result;
      }
    }
    const awaitingEscort=travellers.length===1&&travellers[0][1]>y&&travellers[0][1]<=y+2;
    if((!travellers.length||awaitingEscort)&&replace){
      for(const d of [-1,1]){
        if(awaitingEscort&&Math.sign(travellers[0][0]-x)!==d)continue;
        const target=[x+d*2,y];
        const occupant=await game.pieceAt(...target);
        const originalBreach=history.some(m=>m.piece==="queensW"&&m.captured==="pawnsB"&&equal(m.to,target)&&exitsUpperFace(m,entry.target));
        if(!originalBreach||occupant&&!(occupant==="queensB"&&liveMarchRegisters(game,options.exchange)?.has(key(target))))continue;
        // After an exchange, an empty diagonal may need another escort.
        // A remaining register can also occupy the original breach. Add
        // a native queen from a different ray so the departure gains a
        // real guard, or can answer a further capture on the same line.
        for(let n=0;n<=4;n++){
          const square=[x-n*d,y-2-n],cell=local(part,square);
          if(faces.board.get(key(cell))!=="queensW"||await game.pieceAt(...square))continue;
          const obstruction=await game.store.firstOccupiedOnSegment(square,target,game.removed,game.dynamic);
          if(obstruction&&(obstruction.piece!=="queensW"||obstruction.y>=y-1||
              !await game.validatePattern("queensW",[obstruction.x,obstruction.y],target,occupant)))continue;
          const refill=await refillWallDiagonal(game,march,square,d,options,true);
          if(refill)return refill;
        }
      }
    }
    if(travellers.length!==1 || !soloAvailable)return null;
    options=departing;
  }
  // A corner opens above the transition roof itself. Its visitors can
  // reach a horizontal section even if a register took one of the pair.
  if(/^misc\/wall_top_(left|right)_corner\.txt$/.test(faces.template.source)){
    const {continueOutside}=await import("./victory-march-exterior.js");
    return continueOutside(game,march,{...options,hole:[x,y],travellers});
  }
  // A stepped upper face in a vertical wall can open directly through its
  // perimeter. Follow the exit of a surviving visitor. If a register took
  // an earlier pair, its replacements may have used the opposite diagonal.
  if(/^misc\/wall_hole_[lr]\.txt$/.test(faces.template.source)){
    const exit=visitors[0]?.exit;
    if(exit){
      const d=Math.sign(exit.to[0]-exit.from[0]),mouth=[x+2*d,y];
      if(outwardWallFace(game.store,part,d)){
        const {continueOutside}=await import("./victory-march-exterior.js");
        return continueOutside(game,march,{...options,hole:mouth,travellers,sideExit:d});
      }
      return approachLowerWall(game,march,mouth,travellers,history,options);
    }
  }
  // The high queen bands of a JZ block can lack a connected exterior floor.
  // From their opened roof the pair can pass around the block to the divider.
  if(toDivider){
    if(blackUpper){
      const staged=travellers.some(p=>equal(local(part,p),[35,80]));
      const scope=options.localGate??(staged&&roofGate(faces.template,part,32,72));
      if(scope){
        const {blackInputUpperHandoff}=await import("./victory-march-black-input.js");
        const scoped=options.localGate?options:gateOptions(options,scope);
        const join=await blackInputUpperHandoff(game,march,[x,y],travellers,scoped);
        if(join)return {...join,localGate:scope};
      }
    }
    const descent=await approachLowerWall(game,march,[x,y],travellers,history,options);
    if(descent?.ok || !options.isCurrent())return descent;
    // A recapture on the first roof pawn can leave the survivor level with
    // the wall. Follow the original outward diagonal before turning toward
    // the divider, just as the lead queen did while she had her escort.
    if(travellers.length===1 && options.exchange?.survivors.has(key(travellers[0]))){
      const [at]=travellers,d=Math.sign(at[0]-x);
      if(at[1]===y && Math.abs(at[0]-x)===2){
        const staging=await upperStaging(game,x,y,d);
        const outside=staging&&await offer(game,at,staging,options,"clear-upper-exit",
          "Clear the upper wall with the surviving visitor before turning toward the divider.",true);
        if(outside)return outside;
      }
    }
    // The pair already took an isolated pawn on the adjoining file. In an
    // enclosed gate that file can give a fresh native queen a much shorter
    // route to the exterior floor, counted from the new physical activation.
    if(capturedRoof){
      const next=await activateMarchWall(game,part,capturedRoof.to,travellers,options);
      if(next)return next;
    }
    return descent;
  }
  const candidates=faces.roofs.map(([px,py])=>world(part,px,py)).filter(to=>to[1]<y-4 && Math.abs(to[0]-x)<=64)
    .sort((a,b)=>b[1]-a[1]||Math.abs(a[0]-x)-Math.abs(b[0]-x));
  const committed=candidates.find(to=>history.some(m=>m.piece==="queensW"&&m.captured==="pawnsB"&&equal(m.to,to)));
  for(const to of committed?[committed]:candidates) {
    if(!options.isCurrent())return null;
    const open=await activateMarchWall(game,part,to,travellers,options);
    if(open)return open;
    if(committed)return null;
    // The visitor can descend from the upper staging rank. Ignore the
    // visitors themselves in this lookahead about the original shelf.
    const {removed,dynamic}=withoutPieces(game,travellers);
    if(await game.store.firstOccupiedOnSegment([to[0],y+4],to,removed,dynamic))continue;
    const r=await navigatePair(game,travellers,[x,y],to,options,true);
    if(r)return r;
  }
  return null;
}

export function sidePassage(m,{x,y,d}) {
  if(m.piece!=="queensW" || (m.from[0]-x)*d>0 || (m.to[0]-x)*d<0)return false;
  const horizontal=(x-m.from[0])*d;
  return horizontal>=0 && m.from[1]+horizontal*Math.sign(m.to[1]-m.from[1])===y;
}

function sideActivation(template,part,move,history,start,end,lookup) {
  if(!move?.from)return null;
  if(/^misc\/wall_hole_[lr]\.txt$/.test(template.source) && !wallHoleBreach(template,part,move)){
    const face=perimeterPawnFace(template,part,move);
    // The pawn can leave its file to take a register outside. A second
    // register taking that pawn opens exactly the same diagonal for the
    // native queen as a direct capture of the pawn on the perimeter.
    if(face)for(let i=end-1,first=lookup?.firstTouchBlock?.([[face.x,face.y]])??0;i>=first;i--){
      const m=history[i];
      if(m.captured==="pawnsW" && m.to[0]===face.x && m.to[1]===face.y ||
          m.piece==="pawnsW" && m.from[0]===face.x && m.from[1]===face.y)return {...face,perimeter:true};
    }
  }
  for(const f of marchSideFaces(template).values()){
    const edge={x:part[2]+f.x,y:part[3]+f.row,d:f.d};
    if(!sidePassage(move,edge))continue;
    // Before the first touch the original pawn cannot have opened this face.
    const first=lookup?.firstTouchBlock?.([[edge.x,edge.y]])??0;
    for(let i=Math.max(first,start);i<end;i++){
      const m=history[i];
      if(m.piece==="pawnsW" && equal(m.from,[edge.x,edge.y]) && equal(m.to,[edge.x,edge.y+1]))return edge;
    }
  }
  return null;
}

async function followSideActivation(game,march,edge,options) {
  const {x,y,d}=edge,hole=[x,y],history=game.history.slice(march.ply);
  const travellers=trackMarchVisitors(history,m=>sidePassage(m,edge),options.exchange,[],marchTravelState(game,march).guardians);
  const solo=travellers.length===1 && (allRegistersGone(game,options.exchange)||options.exchange?.survivors.has(key(travellers[0])));
  if(travellers.length<2 && !solo){
    for(const distance of [1,2,3])for(const dy of [0,1,-1]){
      const from=[x-d*distance,y+dy*distance],to=travellers.length?hole:[x+d,y-dy];
      if(await game.pieceAt(...from)!=="queensW")continue;
      const next=await offer(game,from,to,options,"leave-side-wall","Bring a protected queen through the exterior side opening.",true);
      if(!next)continue;
      if(travellers.length===1){
        // A side opening can face an entirely inaccessible lower shelf.
        // Only leave a second native vacancy to form an escort that can
        // actually advance from this opening on the resulting board.
        const after=new SparseGame(game.store);
        after.restore(game);
        after.history=forkMoveHistory(game.history);
        after.commitMove(from,to,next.move.piece,next.move.captured);
        // Standalone geometry callers can omit a projected-board policy. The
        // live strategy also checks its actual safeguards on this projection.
        const accept=options.acceptOn?(move,context)=>options.acceptOn(after,move,context):()=>true;
        const onward=await approachLowerWall(after,march,hole,[...travellers,to],after.history.slice(march.ply),{...options,accept});
        if(!onward.ok)continue;
      }
      return next;
    }
    return stop("The exterior side is open, but a protected queen cannot currently follow.");
  }
  return approachLowerWall(game,march,hole,travellers,history,solo?loneTravellerOptions(game,options):options);
}

function goesOutsideBottom(game,march,hole) {
  const t = game.store.templates[march.part[1]];
  return bottomWall(t.source) && hole[1]-march.part[3]===1;
}

function insideTransition(game,march) {
  const t = game.store.templates[march.part[1]];
  if (t.source.startsWith("transitions/")) return true;
  const topWall = game.store.manifest.overview?.walls?.find(w=>w[0]==="h" && w[1]===march.part[1] && w[2]===march.part[3]);
  return Boolean(topWall && t.source.endsWith("wall_horizontal.txt"));
}

// A clear square below a prospective opening is useful only if a queen on
// the opposite diagonal can actually reach it through the hole. In
// particular, at the side of a pipe one diagonal may end at a pipe pawn
// and the other may approach from inside that pipe's solid wall.
async function wallDepartures(game,[x,y],ontoHole=false,localGate=null) {
  const candidates=[];
  for(const d of [-1,1]) {
    const to=ontoHole?[x,y]:[x-d,y-1];
    if((await game.pieceAt(...to))?.endsWith("W"))continue;
    for(let n=1;n<=4;n++) {
      const from=[x+n*d,y+n],piece=await game.pieceAt(...from);
      if(!piece)continue;
      if(piece==="queensW" && !crossesMarchInterior(game.store,from,to,localGate) && !await usesForbiddenMarchPipe(game,from,to))candidates.push({from,to});
      break;
    }
  }
  return candidates;
}

function throughFloor(m,[x,y],release=false){
  return m.to[1]<m.from[1]&&(m.from[1]>y||release&&m.from[0]===x&&m.from[1]===y)&&m.to[1]<=y&&
    m.from[0]+(m.from[1]-y)*Math.sign(m.to[0]-m.from[0])===x;
}

// A floor pawn that recaptures on the old exit leaves its first traveller
// outside. Recover only a queen that actually passed through that opening
// from the latest active band and still guards the new neighbouring file.
function waitingAtNextOpening(game,march,[x,y],pushIndex,exchange){
  let blocked=null;
  for(let i=pushIndex-1;i>march.ply;i--){
    const m=game.history[i];
    if(m.piece!=="pawnsW")continue;
    if(!blocked){
      if(m.captured==="queensB"&&m.to[1]===y&&Math.abs(m.to[0]-x)===1)blocked=m.to;
    }else if(equal(m.from,blocked)&&m.to[0]===blocked[0]&&m.to[1]===y+1){
      const before={store:game.store,history:game.history.slice(0,pushIndex)};
      const visitors=trackMarchVisitors(before.history.slice(i+1),q=>throughFloor(q,blocked),exchange,[],marchTravelState(before,march).guardians);
      return visitors.filter(at=>at[1]===y-1&&Math.abs(at[0]-x)<=1).slice(0,1);
    }
  }
  return [];
}

async function leaveHole(game,march,hole,pushIndex,options,release=false) {
  const [x,y]=hole,history=game.history.slice(pushIndex+1);
  const waiting=waitingAtNextOpening(game,march,hole,pushIndex,options.exchange);
  let travellers=trackMarchVisitors(history,m=>throughFloor(m,hole,release),options.exchange,waiting,marchTravelState(game,march).guardians);
  let parked=false;
  if(travellers.length>=2 && options.exchange?.separatedPairs?.length && goesOutsideBottom(game,march,hole)){
    // A compulsory register capture can carry a visitor back inside the
    // machine. Once another queen guards her there, the exterior escort
    // can use the same physical opening with a fresh native partner.
    const {outsideBottomOpening}=await import("./victory-march-exterior.js");
    const outside=travellers.filter(at=>outsideBottomOpening(game.store,hole,at));
    if(outside.length && outside.length<travellers.length){
      for(const at of travellers.filter(at=>!outside.includes(at))){
        if(!options.exchange.separatedPairs.some(pair=>pair.some(member=>equal(member,at))))continue;
        const guards=await game.slidingRayLimits(at,"queensB",{captureType:"queensW"});
        if(guards.some(ray=>ray.capture)){travellers=travellers.filter(member=>member!==at);parked=true;}
      }
    }
  }
  // A register can take both visitors after the pawn was removed. The
  // vacant file already permits the receiving wall itself to finish.
  if(!travellers.length && options.exchange?.lost.size){
    const breached=horizontalWallDescent(game,march)?.breachedReceiver?.(history);
    if(breached){
      const next=await activateMarchWall(game,breached.part,breached.to,travellers,options);
      if(next)return next;
    }
  }
  const limit = options.inTransition?1:2;
  if(travellers.length===1 && options.exchange?.survivors.has(key(travellers[0])))options=loneTravellerOptions(game,options);
  else if (travellers.length < limit) {
    const soloAvailable=!options.inTransition&&allRegistersGone(game,options.exchange);
    const departing=soloAvailable?loneTravellerOptions(game,options):options;
    if(parked && travellers.length===1 && equal(travellers[0],hole) && options.acceptOn){
      for(const dx of [-1,1]){
        const exit=await offer(game,hole,[x+dx,y-1],options,"leave-wall",
          "Clear the bottom opening so a new escort can join the queen outside.",true);
        if(!exit)continue;
        const after=new SparseGame(game.store);
        after.restore(game);after.history=forkMoveHistory(game.history);
        after.commitMove(hole,exit.move.to,"queensW",exit.move.captured);after.turn="W";
        for(const {from,to} of await wallDepartures(after,hole,true)){
          if(await options.acceptOn(after,{from,to,piece:"queensW",captured:null},{travelling:true}))return exit;
        }
      }
    }
    if(release && !travellers.length && await game.pieceAt(...hole)==="queensW"){
      for(const dx of [-1,1,0]){
        const result=await offer(game,hole,[x+dx,y-1],departing,"leave-wall",
          "Leave through the floor pawn that the gate bishop captured before activation.",true);
        if(result)return result;
      }
    }
    for (const {from,to} of await wallDepartures(game,hole,travellers.length>0,options.localGate)) {
      // The first queen clears the hole. The following one keeps a physical
      // line through it, allowing the leader to turn onto the open file.
      const result=await offer(game,from,to,travellers.length?options:departing,"leave-wall",
        soloAvailable?"Bring a wall queen safely through the pawn opening.":"Bring a wall queen through the pawn opening with a queen guarding the route.",true);
      if (result) return result;
    }
    // A guardian who took a bishop on the floor can leave from the hole
    // itself, vacating the only native diagonal. A lost earlier pair can
    // exhaust that same diagonal. Refill it while the lead remains guarded.
    if(travellers.length===1&&travellers[0][1]===y-1&&(release||options.exchange?.lost.size)&&!await game.pieceAt(x,y)){
      const template=game.store.templates[march.part[1]];
      for(const d of [-1,1]){
        const square=[x+d,y+1];
        if(marchWallSector(template,local(march.part,square))!==march.sector||await game.pieceAt(...square))continue;
        const refill=await refillWallDiagonal(game,march,square,d,options,false);
        if(refill)return refill;
      }
    }
    // A Black reply or a manually opened edge can leave the first queen
    // unable to clear the hole. Moving onto it may free the pawn beside it
    // instead. She stays physically guarded while a new pair uses that exit.
    if(!travellers.length && game.history.slice(march.ply+1).filter(m=>m.piece?.endsWith("W")).length<40) {
      const faces=wallFaces(game.store.templates[march.part[1]]);
      for(const {from} of await wallDepartures(game,hole,true)) {
        const other=[from[0],from[1]-1],cell=local(march.part,other);
        if(![...faces.floors,...faces.internalFloors].some(p=>equal(p,cell)) ||
          await game.pieceAt(...other)!=="pawnsW" || !(await wallDepartures(game,other)).length)continue;
        const result=await offer(game,from,hole,departing,"shift-vacancy",
          "Guard the blocked opening and free the pawn beside it for a second exit.",true);
        if(result)return result;
      }
    }
    // Once the alternate exit has been prepared, let the usual vacancy
    // search choose the new hole, retaining the original activation clock.
    if(!soloAvailable && travellers.length===1 && equal(travellers[0],hole))return null;
    // Exchanges can exhaust both diagonals feeding a particular opening.
    // A pawn or rook that recaptures the third attacker does not become an
    // escort. Use the remaining vacancies in this same wall to open a new
    // exit, retaining the original activation and its 40-move allowance.
    if(!travellers.length && history.some(m=>m.piece?.endsWith("B") && m.captured==="queensW"))return null;
    // The floor pawn beside a hole can recapture a register that took the
    // second visitor on the opening itself. Its own file is now open and
    // the first visitor remains outside. Let the same band find a new
    // escorted departure instead of waiting for the occupied square.
    if(travellers.length===1 && await game.pieceAt(...hole)==="pawnsW" &&
        history.some(m=>m.piece==="pawnsW" && m.captured==="queensB" && equal(m.to,hole)))return null;
    if(travellers.length!==1 || !soloAvailable)return stop("The open wall has no safe queen exit with the required protection.");
    options=departing;
  }
  if (goesOutsideBottom(game,march,hole)) {
    const {continueOutside}=await import("./victory-march-exterior.js");
    return continueOutside(game,march,{...options,hole,travellers});
  }
  if (options.inTransition)
    return {...stop("A wall queen has reached the transition area. No safe bishop-lock approach is currently available."),noLockApproach:true};
  return approachLowerWall(game,march,hole,travellers,history,options);
}

export async function approachLowerWall(game,march,hole,travellers,history,options) {
  const template=game.store.templates[march.part[1]];
  const faces=wallFaces(template), localHole=local(march.part,hole);
  const released=releaseFloor(march.part,faces,game.history[march.ply],game.history[march.ply-1]);
  const localShelf=Boolean(options.localGate) || template.source.startsWith("state_blocks/") &&
    (faces.internalFloors.some(at=>equal(at,localHole)) || equal(hole,released));
  if(localShelf && released && equal(hole,released)){
    // A bishop sacrifice can activate the shelf after the state queen has
    // already captured the lower gate pawn and White has pushed into its
    // square. The receiving rook can then lift immediately.
    const prior=game.history.slice(0,march.ply);
    for(const at of faces.gateTargets){
      const target=world(march.part,...at);
      if(target[1]>=hole[1] || hole[1]-target[1]>20 || Math.abs(target[0]-hole[0])>20
        || !prior.some(m=>m.piece==="pawnsW" && equal(m.to,target))
        || !prior.some(m=>m.piece==="queensW" && m.captured==="pawnsB" && equal(m.to,target)))continue;
      const ready=await activateMarchWall(game,march.part,target,travellers,options);
      if(ready?.stage==="clear-guardian" || ready?.stage==="activate-wall")return ready;
    }
  }
  const descent=!localShelf&&horizontalWallDescent(game,march,travellers);
  // A new visitor may need the diagonal turning squares of the pair that
  // reached this pawn. Reroute through those actual previous stops only if
  // the short approach fails. Every step is checked against the live board.
  async function retakeBreach(target,routing){
    const direct=await navigatePair(game,travellers,hole,target,routing);
    if(direct || !routing.isCurrent())return direct;
    if(travellers.some(at=>at[1]>hole[1])){
      const above=await navigatePair(game,travellers,hole,target,routing,true);
      if(above || !routing.isCurrent())return above;
    }
    const previousStops=[];
    for(const m of history){
      if(m.piece!=="queensW")continue;
      previousStops.push(m.from,m.to);
      if(m.captured==="pawnsB" && equal(m.to,target))break;
    }
    return navigatePair(game,travellers,hole,target,routing,false,{previousStops});
  }
  const breached=descent?.breachedReceiver?.(history);
  if(breached){
    if(breached.localGate)options=gateOptions(options,breached.localGate);
    const continuation=await activateMarchWall(game,breached.part,breached.to,travellers,options);
    if(continuation)return continuation;
    if(["queensB","pawnsB","bishopsB"].includes(await game.pieceAt(...breached.to))){
      const recapture=await retakeBreach(breached.to,options);
      if(recapture)return recapture;
    }
    return stop("The visiting queens breached the next wall, but its pawn or guardian cannot safely clear the wall queen.");
  }
  // Two newly released queens can be ready to descend, with an earlier
  // visitor immediately below their opening. Test clearing that particular
  // file before examining every other file on a wide divider.
  if(descent && options.acceptOn && options.exchange && travellers.length===2 && travellers.some(p=>equal(p,hole))){
    const blocker=[hole[0],hole[1]-1];
    const visitor=marchTravelState(game,march).travellers.get(key(blocker));
    if(visitor&&visitor.releasePly<march.ply&&!travellers.some(p=>equal(p,blocker))){
      const {clearMarchObstruction}=await import("../victory-march-clearance.js");
      const nextOn=async board=>{
        const next=horizontalWallDescent(board,march,travellers);
        const checked={...options,accept:(move,context)=>options.acceptOn(board,move,context)};
        // The hole may face solid wall. In that case the first usable
        // receiving file is offset. Try its alternate launch squares
        // before searching every possible descent around the blocker.
        for(const file of [hole[0],null]){
          let first;
          for await(const target of next.approaches(hole,false,options.isCurrent,false,file)){
            if(first&&!equal(first,target.to))break;
            if(await board.pieceAt(...target.to)!=="pawnsB")continue;
            first=target.to;
            const route=await navigatePair(board,travellers,hole,target.to,checked,false,target);
            if(route)return route;
          }
          if(first || !options.isCurrent())break;
        }
        return null;
      };
      const clear=await clearMarchObstruction(game,march,options.exchange,{...options,nextOn,blockedFileSquare:blocker});
      if(clear||!options.isCurrent())return clear;
    }
  }
  const targets=descent?descent.approaches(hole,false,options.isCurrent):await roofTargets(game,march.part,hole,travellers,localShelf,options.localGate);
  // A previous release can have used the ordinary receiving pawn. Try
  // direct captures above longer pawn files in this same pocket last.
  if(!descent && options.localGate){
    for(const [x,y,rook] of faces.columns){
      const to=world(march.part,x,y);
      if(to[1]>=hole[1]-1 || marchGateAt(template,march.part,x,y)?.[4]!==options.localGate[4] ||
          marchWallSector(template,[x,rook-1])===march.sector)continue;
      targets.push({part:march.part,to,rookRank:march.part[3]+rook});
    }
  }
  // A state queen that has just taken the entrance pawn might no longer
  // guard the other column. Bring the escort into line first, checking
  // the capture on that board before committing to the waiting square.
  async function alignColumnEscort(){
    for(const {to,rookRank} of targets){
      if(rookRank==null || await game.pieceAt(...to)!=="pawnsB")continue;
      for(const lead of travellers){
        if(!await game.validatePattern("queensW",lead,to,"pawnsB") || await options.invariants?.staticCaptureRestriction(to))continue;
        for(const escort of travellers){
          if(equal(lead,escort))continue;
          for(const at of queenBends(escort,to,p=>queenAligned(lead,p)&&insideMarchPocket(game.store,options.localGate,p))){
            if(!options.isCurrent())return null;
            if(await game.pieceAt(...at))continue;
            const result=await offer(game,escort,at,options,"escort-wall","Line up both queens for a guarded capture on the receiving wall.",true);
            if(!result)continue;
            const board=new SparseGame(game.store);
            board.restore(game);board.history=forkMoveHistory(game.history);
            board.commitMove(escort,at,"queensW",null);board.turn="W";
            const checked={...options,accept:(move,context)=>options.acceptOn(board,move,context)};
            if(await activateMarchWall(board,march.part,to,[at,lead],checked,rookRank))return {...result,columnStart:true};
          }
        }
      }
    }
  }
  // Stick to the first roof already physically breached by one of the
  // visitors. Its pawn may have moved on the intervening Black turn.
  async function tryTargets(candidates){
    const committed=!descent&&candidates.find(({to})=>history.some(m=>m.piece==="queensW"&&m.captured==="pawnsB"&&equal(m.to,to)));
    let lastTarget=null,canBreach=false;
    for await (const target of committed?[committed]:candidates) {
      if (!options.isCurrent()) return stop("Position changed.");
      const routing=target.localGate?gateOptions(options,target.localGate):options;
      if(!equal(lastTarget,target.to)){
        lastTarget=target.to;
        const result=await activateMarchWall(game,target.part,target.to,travellers,routing,target.rookRank);
        if(result)return target.rookRank!=null && !committed?{...result,columnStart:true}:result;
        if(committed && ["queensB","pawnsB","bishopsB"].includes(await game.pieceAt(...target.to))){
          const retake=await retakeBreach(target.to,routing);
          if(retake)return retake;
        }
        if(committed)return stop("The visiting queens breached the next wall, but its pawn or guardian cannot safely clear the wall queen.");
        canBreach=await game.pieceAt(...target.to)==="pawnsB";
      }
      if(!canBreach || target.rookRank!=null)continue;
      const route=await navigatePair(game,travellers,hole,target.to,routing,false,target.launch?target:null);
      if(route)return route;
    }
    return null;
  }
  const primary=await tryTargets(targets);
  if(primary)return primary;
  if(!descent && options.localGate && options.acceptOn && travellers.length>1){
    const guard=await alignColumnEscort();
    if(guard)return guard;
  }
  if(descent){
    const staged=await tryTargets(descent.approaches(hole,true,options.isCurrent));
    if(staged)return staged;
    for(const extra of [false,true]){
      const gate=await tryTargets(descent.approaches(hole,extra,options.isCurrent,true));
      if(gate)return gate;
    }
  }
  return {...stop("No protected route to an isolated pawn on a lower wall is available from this opening."),noWallApproach:true};
}

const historyApproaches=new WeakMap();

function clearFileFrom(game,march,descent,isCurrent){
  const activation=game.history[march.ply]??game;
  const revision=marchHistoryRevision(game),restore=game.historyRestoreVersion;
  let cached=historyApproaches.get(game);
  if(!cached || cached.activation!==activation || cached.revision!==revision || cached.restore!==restore){
    cached={activation,revision,restore,cache:new Map()};
    historyApproaches.set(game,cached);
  }
  const {cache}=cached;
  return async (hole,staged,gateTier=false)=>{
    const signature=[...hole,staged,gateTier].join(),prior=cache.get(signature);
    // All departure rays for a prospective floor start below its rank.
    // A vacancy shuffle above the floor leaves its clear files unchanged.
    if(prior && game.history[prior.length-1]===prior.last &&
        game.history.slice(prior.length).every(m=>m.from?.[1]>hole[1]&&m.to?.[1]>hole[1]))return prior.open;
    const open=(await descent(hole,true,staged,isCurrent,gateTier)).length>0;
    if(isCurrent())cache.set(signature,{open,length:game.history.length,last:game.history.at(-1)});
    return open;
  };
}

async function departureRoom(game,hole){
  for(const {from,to} of await wallDepartures(game,hole)){
    const dx=Math.sign(to[0]-hole[0]);
    // The first queen must be able to turn or advance while her partner
    // still controls the opening. Do not commit to a one-square cavity.
    for(const [u,v] of [[dx,0],[0,-1],[dx,-1],[-dx,-1]]){
      const next=[to[0]+u,to[1]+v];
      if(await game.pieceAt(...next) || crossesMarchInterior(game.store,to,next) || await usesForbiddenMarchPipe(game,to,next))continue;
      const second=[from[0]-dx,from[1]+1];
      if(await game.pieceAt(...second)==="queensW" || (await wallDepartures(game,hole)).some(q=>!equal(q.from,from)))return true;
    }
  }
  return false;
}

export async function chooseVictoryMarchRoute(game,march,{accept,acceptOn,isCurrent=()=>true,exchange,checkpoint,blocksSoloRoute,resumeOpening=false,lookup,invariants}={}) {
  if (!march?.part || !Number.isInteger(march.ply) || !accept) return stop("The activated queen wall has no recorded owner or move policy.");
  const {part,ply}=march, template=game.store.templates[part[1]], faces=wallFaces(template);
  const checked=lookup?.matches(game.history)?lookup:null;
  const options={accept,acceptOn,isCurrent,inTransition:insideTransition(game,march),exchange,checkpoint,blocksSoloRoute,march,resumeOpening,invariants,
    originBefore:checked?.originBefore};
  const edge=sideActivation(template,part,game.history[ply],game.history,0,ply,checked);

  if(template.source==="misc/wall_vertical.txt") {
    const {marchFromSideWall}=await import("./victory-march-side.js");
    return marchFromSideWall(game,march,options);
  }
  if(/^misc\/wall_hole_[lr]\.txt$/.test(template.source)){
    const {marchFromWallHole}=await import("./victory-march-wall-hole.js");
    const exit=await marchFromWallHole(game,march,options,offer);
    if(exit || !isCurrent())return exit;
    if(edge && game.history.slice(ply+1).some(m=>sidePassage(m,edge))){
      const {marchFromSideWall}=await import("./victory-march-side.js");
      return marchFromSideWall(game,march,options);
    }
  }
  const openedAtRelease=releaseFloor(part,faces,game.history[ply],game.history[ply-1]);
  if(openedAtRelease && departedOpening(game,march,ply,m=>equal(m.from,openedAtRelease) && m.to[1]<openedAtRelease[1])){
    const route=await leaveHole(game,march,openedAtRelease,ply,options,true);
    // A compulsory capture can cross the floor into a pocket without
    // reaching an open transition passage. Keep using the wall vacancy
    // when the queen there cannot approach a lock from her actual square.
    if(route && (!resumeOpening || !route.noLockApproach || !isCurrent()))return route;
  }
  for(let i=game.history.length-1;i>ply;i--){
    const m=game.history[i];
    if(m.piece!=="pawnsW" || !equal(m.to,[m.from[0],m.from[1]+1]))continue;
    const point=local(part,m.from);
    if(!faces.gateFloors.some(p=>equal(p,point)))continue;
    const gate=gateBelowFloor(template,part,...point);
    if(gate){
      const route=await leaveHole(game,march,m.from,i,gateOptions(options,gate));
      if(!route?.noWallApproach || !isCurrent())return route;
    }
  }
  if(edge && !edge.perimeter){
    const last=game.history.slice(ply+1).findLast(m=>m.piece?.endsWith("W"));
    // Once a queen has carried the vacancy into this wall, continue that
    // route while it works. A new escort at the side would reopen it.
    if(march.sector && last?.piece==="queensW" && !last.captured && [last.from,last.to].every(at=>
        at && marchWallSector(template,local(part,at))===march.sector)){
      const wall=await routeFromActiveWall(game,march,faces,options,openedAtRelease);
      if(wall?.ok||!isCurrent())return wall;
      const side=await followSideActivation(game,march,edge,options);
      return side?.ok?side:wall;
    }
    const side=await followSideActivation(game,march,edge,options);
    if(side?.ok||!isCurrent())return side;
  }
  const wall=await routeFromActiveWall(game,march,faces,options,openedAtRelease,!edge);
  if(edge?.perimeter && isCurrent()){
    // The projected launch can fail at the last rook vacancy. Before
    // reversing a shuffle between such roof openings, try the guarded
    // exit through the existing side breach.
    const last=game.history.at(-2);
    if(!wall?.ok || wall.stage==="shift-vacancy" && last?.piece==="queensW" && !last.captured &&
        equal(last.from,wall.move.to) && equal(last.to,wall.move.from)){
      const {marchFromSideWall}=await import("./victory-march-side.js");
      const side=await marchFromSideWall(game,march,options);
      if(side?.ok || !wall?.ok)return side;
    }
  }
  return wall;
}

async function routeFromActiveWall(game,march,faces,options,openedAtRelease,noSideExit=false) {
  const {part,ply}=march,{template}=faces,{isCurrent}=options;
  const floors=faces.floors.map(([x,y])=>world(part,x,y)),internal=faces.internalFloors.map(([x,y])=>world(part,x,y));
  const early=releaseFloor(part,faces,game.history[ply],game.history[ply-1],true);
  if(early && !openedAtRelease && departedOpening(game,march,ply,m=>equal(m.from,early) && m.to[1]<early[1])){
    const gate=gateBelowFloor(template,part,...local(part,early));
    if(gate){
      const exit=await leaveHole(game,march,early,ply,gateOptions(options,gate),true);
      // Another band may already have used this gate's receiving pawn.
      // Keep the first pair guarded while the same wall tries a new opening.
      if(exit?.columnStart)options={...options,columnStart:exit};
      else if(!exit?.noWallApproach || !isCurrent())return exit;
    }
  }
  const floorKeys=new Set([...floors,...internal].map(key));
  let played=0,firstFloor=noSideExit&&!early&&!openedAtRelease;
  for(let i=game.history.length-1;i>ply;i--) {
    const m=game.history[i];
    if(m.piece==="pawnsW" && m.from && floorKeys.has(key(m.from)) && equal(m.to,[m.from[0],m.from[1]+1])){
      const departure=await leaveHole(game,march,m.from,i,options);
      // One surviving visitor commits a transition opening. Moving an
      // earlier queen quietly cannot undo that departure or the pawn push.
      // With no earlier exit to unblock the ordinary wall route will
      // therefore give the same answer on every such clearance board.
      if(firstFloor && departure?.noLockApproach && !options.resumeOpening)
        return {...departure,committedExit:true};
      firstFloor=false;
      if(departure && (!options.resumeOpening || !departure.noLockApproach || !isCurrent()))return departure;
    }
    if(m.piece?.endsWith("W")) played++;
  }
  const allFloors=floors.filter(p=>currentLocal(game,part,faces.board,p)==="pawnsW");
  const holes=allFloors.filter(p=>!march.origin || p[1]<march.origin[1]);
  const allowance=40-played;
  const descent=horizontalWallDescent(game,march);
  // Once the first queen has left through a prepared upper face, follow that
  // pair. Subsequent departures can create incidental vacancies in the wall.
  const block=template.source.startsWith("state_blocks/");
  if(!descent || block){
    const upper=preparedRoof(game,march,faces);
    const committed=upper && departedOpening(game,march,upper.index,m=>exitsUpperFace(m,upper.target));
    if(committed){
      const outward=await upperFaceRoute(game,march,faces,allowance,options,Boolean(descent));
      if(outward?.ok)return outward;
      // The lead can stand outside the room while the following queen's
      // longer diagonal still crosses it. Keep the original opening's gate.
      const gate=roofGate(template,part,...local(part,upper.target));
      if(gate){
        const escort=await upperFaceRoute(game,march,faces,allowance,gateOptions(options,gate),Boolean(descent));
        if(escort?.ok)return escort;
      }
      return outward??stop("The upper-face escort has no safe onward route.");
    }
  }
  if(descent){
    const clear=clearFileFrom(game,march,descent,isCurrent);
    const direct=await chooseHole(game,march,holes,faces,allowance,options,p=>clear(p,false));
    if(direct.ok||!isCurrent())return direct;
    const staged=await chooseHole(game,march,holes,faces,allowance,options,p=>clear(p,true));
    if(staged.ok||!isCurrent())return staged;
    // The connected spine of a stepped cap can have an exterior floor
    // above the first queen's rank, on the far side of a gate.
    const higher=floors.filter(p=>march.origin && p[1]>=march.origin[1] && currentLocal(game,part,faces.board,p)==="pawnsW");
    if(higher.length)for(const extra of [false,true]){
      const route=await chooseHole(game,march,higher,faces,allowance,options,p=>clear(p,extra));
      if(route.ok||!isCurrent())return route;
    }
    const upper=block && await upperFaceRoute(game,march,faces,allowance,options,true);
    if(upper?.ok)return upper;
    const shelf=block && await localShelfOpening(game,march,faces,internal,allowance,options);
    if(shelf?.ok)return shelf;
    if(openedAtRelease){
      const exit=await leaveHole(game,march,openedAtRelease,ply,options,true);
      if(exit?.ok || !isCurrent())return exit;
    }
    // A closed gate or register interception can rule out the tested long
    // files from the initial board. Free a native queen through an actual
    // exterior floor; then re-evaluate from her physical landing square.
    for(const extra of [false,true]){
      const towardGate=await chooseHole(game,march,allFloors,faces,allowance,options,p=>clear(p,extra,true));
      if(towardGate.ok||!isCurrent())return towardGate;
    }
    const exterior=await chooseHole(game,march,allFloors,faces,allowance,options,p=>departureRoom(game,p));
    if(exterior.ok)return exterior;
    return await confinedShelf(game,march,faces,allowance,options)??staged;
  }
  const lower=await chooseHole(game,march,holes,faces,allowance,options);
  if(lower.ok)return lower;
  if(bottomWall(template.source)) {
    const gate=await localShelfOpening(game,march,faces,internal,allowance,options);
    if(gate?.ok)return gate;
  }
  const upper=await upperFaceRoute(game,march,faces,allowance,options);
  if(upper?.ok || !isCurrent())return upper??lower;
  if(allFloors.length!==holes.length){
    // There is no receiving divider here. A stepped exterior floor above
    // the original vacancy can still let both queens out onto open squares.
    const exterior=await chooseHole(game,march,allFloors.filter(p=>p[1]>=march.origin[1]),faces,allowance,options,p=>departureRoom(game,p));
    if(exterior.ok)return exterior;
  }
  return await confinedShelf(game,march,faces,allowance,options)??lower;
}

async function confinedShelf(game,march,faces,allowance,options){
  const {part}=march,t=faces.template,groups=new Map();
  for(const [x,y] of faces.gateFloors){
    if(currentLocal(game,part,faces.board,world(part,x,y))!=="pawnsW" ||
        marchWallSector(t,[x,y+1])!==march.sector)continue;
    const gate=gateBelowFloor(t,part,x,y);
    if(!gate)continue;
    if(!groups.has(gate[4]))groups.set(gate[4],{gate,holes:[]});
    groups.get(gate[4]).holes.push(world(part,x,y));
  }
  const upperGates=new Map();
  if(t.source.startsWith("state_blocks/") || bottomWall(t.source)){
    for(const [x,y] of faces.roofs){
      if(marchWallSector(t,[x,y-3])!==march.sector)continue;
      const g=roofGate(t,part,x,y);
      if(g)upperGates.set(g[4],g);
    }
    for(const g of upperGates.values()){
      const upper=preparedRoof(game,march,faces,g);
      if(upper && departedOpening(game,march,upper.index,m=>exitsUpperFace(m,upper.target)))
        return upperFaceRoute(game,march,faces,allowance,gateOptions(options,g),t.source.startsWith("state_blocks/"));
    }
  }
  const fronts=[...faces.gateTargets,...faces.roofs].filter(([x,y])=>marchWallSector(t,[x,y-3])!==march.sector &&
    currentLocal(game,part,faces.board,world(part,x,y))==="pawnsB")
    .sort((a,b)=>Number(besideMarchEntrance(t,...b))-Number(besideMarchEntrance(t,...a)));
  const initial=game.history[march.ply],released=releaseFloor(part,faces,initial,game.history[march.ply-1],true);
  if(released && !options.columnStart){
    const [x,y]=local(part,released),gate=gateBelowFloor(t,part,x,y);
    if(gate){
      const exit=await leaveHole(game,march,released,march.ply,gateOptions(options,gate),true);
      if(exit?.ok)return exit;
    }
  }
  for(const near of [true,false])for(const {gate,holes} of groups.values()){
    if(!options.isCurrent())return null;
    const targets=fronts.filter(([u,v])=>marchGateAt(t,part,u,v)?.[4]===gate[4] &&
      (!near || besideMarchEntrance(t,u,v)));
    if(!targets.length)continue;
    const inside=gateOptions(options,gate);
    const route=await chooseHole(game,march,holes,faces,allowance,inside,async h=>{
      for(const [u,v] of targets){
        const target=world(part,u,v);
        if(target[1]>=h[1]-1 || Math.abs(target[0]-h[0])>4)continue;
        if(!await game.store.firstOccupiedOnSegment([target[0],h[1]-1],target,game.removed,game.dynamic))return true;
      }
      return false;
    });
    if(route.ok)return route;
  }
  // A block can use a roof opening to reach the next divider, including
  // a handoff at its upper gate. At the bottom a roof can lead back into
  // the same wall. Prefer the lower pawn file there.
  const toDivider=t.source.startsWith("state_blocks/");
  async function upperExit(){
    for(const g of upperGates.values()){
      const route=await upperFaceRoute(game,march,faces,allowance,gateOptions(options,g),toDivider);
      if(route?.ok)return route;
    }
    return null;
  }
  if(toDivider){
    const upper=await upperExit();
    if(upper || !options.isCurrent())return upper;
  }
  if(options.columnStart)return options.columnStart;
  // A bishop may have taken a guardian instead of a floor pawn. Open
  // a fresh hole only if the first departure can reach a lower column
  // directly in this pocket. Its file can be blocked above the pawn.
  for(const {gate,holes} of groups.values()){
    const targets=faces.columns.filter(([x,y,r])=>marchGateAt(t,part,x,y)?.[4]===gate[4] &&
      marchWallSector(t,[x,r-1])!==march.sector && currentLocal(game,part,faces.board,world(part,x,y))==="pawnsB");
    if(!targets.length)continue;
    const route=await chooseHole(game,march,holes,faces,allowance,gateOptions(options,gate),async (hole,[exit])=>{
      for(const [x,y] of targets){
        const to=world(part,x,y);
        if(to[1]>=hole[1]-1 || !queenAligned(exit.to,to) || crossesMarchInterior(game.store,exit.to,to,gate))continue;
        if(!await game.store.firstOccupiedOnSegment(exit.to,to,game.removed,game.dynamic) &&
            !await usesForbiddenMarchPipe(game,exit.to,to) && !await options.invariants?.staticCaptureRestriction(to))return true;
      }
      return false;
    });
    if(route.ok)return route;
  }
  return toDivider?null:upperExit();
}

async function localShelfOpening(game,march,faces,internal,allowance,options) {
  const {part}=march;
  const available=internal.filter(p=>p[1]<march.origin[1]&&currentLocal(game,part,faces.board,p)==="pawnsW");
  // Open the shelf on the side of the gate with a clear file to a receiving pawn.
  return chooseHole(game,march,available,faces,allowance,options,async hole=>{
    for(const [x,y] of faces.gateTargets) {
      const target=world(part,x,y),height=hole[1]-target[1];
      if(Math.abs(target[0]-hole[0])>4 || height<2 || height>20 || await game.pieceAt(...target)!=="pawnsB")continue;
      if(!await game.store.firstOccupiedOnSegment([target[0],hole[1]],target,game.removed,game.dynamic))return true;
    }
    return false;
  });
}

// Some interior-facing transition floors have a rook directly above the
// pawn. Bring the vacancy above that rook before trying to raise the pawn.
export async function liftMarchFloorRook(game,march,rook,options) {
  const template=game.store.templates[march.part[1]];
  const used=game.history.slice(march.ply+1).filter(m=>m.piece?.endsWith("W")).length;
  if(used>=40||await game.pieceAt(...rook)!=="rooksW")return null;
  const refused=new Set();
  while(options.isCurrent()){
    const path=await shortestVacancy(game,march,wallFaces(template),[rook],refused,39-used,null,options);
    if(!path)return null;
    const [from,to]=path.step,isLift=equal(from,rook);
    const next=await offer(game,from,to,options,isLift?"clear-floor-rook":"shift-vacancy",
      isLift?"Lift the floor rook into the vacancy to free the pawn below it.":"Move the vacancy above the rook guarding the transition floor.");
    if(next)return next;
    refused.add(path.step.map(key).join("/"));
  }
  return null;
}

export async function chooseMarchHole(game,march,hole,options) {
  return chooseMarchHoles(game,march,[hole],options);
}

export async function chooseMarchHoles(game,march,holes,options) {
  const template=game.store.templates[march.part[1]], faces=wallFaces(template);
  const available=[];
  for(const hole of holes)if(faces.board.get(key(local(march.part,hole)))==="pawnsW" && await game.pieceAt(...hole)==="pawnsW")available.push(hole);
  if(!available.length)return null;
  const played=game.history.slice(march.ply+1).filter(m=>m.piece?.endsWith("W")).length;
  const choice=await chooseHole(game,march,available,faces,40-played,{isCurrent:()=>true,...options});
  return choice.ok?choice:null;
}

async function chooseHole(game,march,holes,faces,allowance,options,viableHole=null) {
  if(!holes.length)return stop("This wall has no horizontal pawn face below the activated queen band.");
  const refused=new Set();
  for (;;) {
    if (!options.isCurrent()) return stop("Position changed.");
    const path=await shortestVacancy(game,march,faces,holes,refused,allowance,async hole=>{
      const exits=await wallDepartures(game,hole,false,options.localGate);
      return exits.length>0 && (!viableHole || await viableHole(hole,exits));
    },options);
    if(!path) return stop(`No safe wall-vacancy route fits the remaining ${Math.max(0,allowance)} of 40 White moves from activation.`);
    const [from,to]=path.step, pushing=equal(from,path.hole);
    const stage=pushing?"open-wall":"shift-vacancy";
    const reason=pushing?"Push the boundary pawn into the vacancy, opening the wall for the travelling queens."
      :`Shift a wall queen along a shortest vacancy route. The pawn opening at (${path.hole.join(", ")}) is ${path.depth} shuffle${path.depth===1?"":"s"} away.`;
    const result=await offer(game,from,to,options,stage,reason);
    if(result)return result;
    refused.add(path.step.map(key).join("/"));
  }
}
