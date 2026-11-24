import {SparseGame} from "./game.js";
import {bottomWall,horizontalWallDescent} from "./victory-march-descent.js";
export {horizontalWallDescent} from "./victory-march-descent.js";
import {allRegistersGone,findEscortedMove,loneTravellerOptions} from "./victory-march-escort.js";

// All coordinates in this module are physical world squares. Templates describe
// useful wall faces. Occupancy and the move policy still decide every actual ply.
const adjacent = [[0,-1],[-1,-1],[1,-1],[-1,0],[1,0],[-1,1],[1,1],[0,1]];
const key = p => p.join(",");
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
  const floors = [], roofs = [], gateTargets=[];
  for (const [x,y,p] of template.pieces) {
    if (p === "pawnsW" && at(x,y+1) === "queensW" && !at(x,y-1) && !at(x,y-2)
      && [1,-1].some(d=>at(x+d,y) === "pawnsW" && at(x+d,y+1) === "queensW" && at(x+2*d,y+2) === "queensW"))
      floors.push([x,y]);
    if (p === "pawnsB" && at(x,y-1) === "pawnsW" && at(x,y-2) === "rooksW" && at(x,y-3) === "queensW") {
      if(adjacent.every(([dx,dy])=>at(x+dx,y+dy) !== "pawnsB") && !at(x,y+1))roofs.push([x,y]);
      else gateTargets.push([x,y]);
    }
  }
  const roofKeys = new Set(roofs.map(key));
  const exteriorFloors = floors.filter(([x,y]) => [-1,0,1].some(dx => {
    for (let row=y-1; row>=0; row--) if (at(x+dx,row))
      return y-row>5 && (roofKeys.has([x+dx,row].join()) || [-1,1].some(s=>roofKeys.has([x+dx+s,row+2].join())));
    return true;
  }));
  const internalFloors=floors.filter(([x,y])=>!exteriorFloors.some(q=>q[0]===x&&q[1]===y)
    && gateTargets.some(([u,v])=>Math.abs(u-x)<=4&&v<y-1&&v>=y-20));
  const result = {board,floors:exteriorFloors,internalFloors,gateTargets,roofs};
  geometry.set(template,result);
  return result;
}
export function marchRoofPawns(template) {return wallFaces(template).roofs;}

// When a gate bishop takes a pawn on the floor and a native queen takes it
// back there, that queen is already standing on a physical opening.
function releaseFloor(part,faces,move,attack) {
  if(move?.piece!=="queensW" || !move.captured || attack?.captured!=="pawnsW" || !equal(attack.to,move.to))return null;
  const [x,y]=local(part,move.to), at=(u,v)=>faces.board.get(key([u,v]));
  return at(x,y)==="pawnsW" && at(x,y+1)==="queensW" && (at(x-1,y)==="pawnsW" || at(x+1,y)==="pawnsW")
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
export function marchReentryTarget(template,part,move,history,start,end) {
  const [x,y]=move.to,target=[x,y+2];
  const faces=wallFaces(template);
  if(![...faces.roofs,...faces.gateTargets].some(([u,v])=>equal(world(part,u,v),target)))return null;
  let capture=false,advance=false,clear=false;
  for(let i=start;i<end;i++) {
    const ply=history[i];
    if(ply.piece==="queensW"&&ply.captured==="pawnsB"&&equal(ply.to,target))capture=true;
    if(capture&&ply.piece==="pawnsW"&&equal(ply.from,[x,y+1])&&equal(ply.to,target))advance=true;
    if(advance&&ply.piece==="rooksW"&&equal(ply.from,move.to)&&equal(ply.to,[x,y+1]))clear=true;
  }
  return clear?target:null;
}

// A generated pipe can extend through a physical component in the compact
// manifest. Only the unsuppressed sections and the actual pipe-crossing
// channels are forbidden. Queen shuffles elsewhere in a crossing stay legal.
export async function usesForbiddenMarchPipe(game,from,to) {
  const {store} = game, manifest = store.manifest;
  const top = manifest.overview?.components?.find(([i])=>store.templates[i].source.match(/_state_top\.txt$/));
  for (const line of manifest.lines ?? []) {
    if (line[8] !== "pipe" || line[3] !== 0) continue;
    const end = line[2]+line[4]*line[5], lo = Math.min(line[2],end), hi = Math.max(line[2],end);
    if (top && lo >= top[2] && hi > top[2]) continue;
    const x = line[1];
    if (Math.min(from[0],to[0]) > x || Math.max(from[0],to[0]) < x) continue;
    let low,high;
    if (from[0] === to[0]) {
      low = Math.max(lo,Math.min(from[1],to[1])); high = Math.min(hi,Math.max(from[1],to[1]));
    } else {
      const y = from[1]+(to[1]-from[1])*(x-from[0])/(to[0]-from[0]);
      if (!Number.isInteger(y)) continue;
      low = Math.max(lo,y); high = Math.min(hi,y);
    }
    if (high < low) continue;
    // Jump across genuine component rectangles. The first unowned point is
    // already conclusive, even for a pipe a billion squares long.
    for (let y=low;y<=high;) {
      const parts = await store.componentsFor({minX:x,maxX:x,minY:y,maxY:y});
      let coveredUntil = y-1;
      for (const part of parts) {
        const t = store.templates[part[1]];
        if (x < part[2] || x >= part[2]+t.width || y < part[3] || y >= part[3]+t.height) continue;
        if (/misc\/pipe_[lr]_/.test(t.source) && x-part[2] === (t.source.endsWith("/pipe_r_leak.txt")?19:11)) return true;
        if (!t.source.startsWith("single_pieces/")) coveredUntil = Math.max(coveredUntil,part[3]+t.height-1);
      }
      if (coveredUntil < y) return true;
      y = coveredUntil+1;
    }
  }
  return false;
}

async function offer(game,from,to,options,stage,reason,travelling=false) {
  if (!options.isCurrent() || equal(from,to)) return null;
  const piece = await game.pieceAt(...from), captured = await game.pieceAt(...to) ?? null;
  if (!piece?.endsWith("W") || captured?.endsWith("W") || !await game.validatePattern(piece,from,to,captured)) return null;
  const move = {from,to,piece,captured};
  const context = {travelling,inTransition:options.inTransition === true,stage};
  if (!await options.accept(move,context) || !options.isCurrent()) return null;
  return {ok:true,move,reason,...context};
}

function currentLocal(game,part,board,at) {
  const k = key(at);
  return game.dynamic.get(k) ?? (game.removed.has(k) ? null : board.get(key(local(part,at))));
}

// Reverse the direction of every adjacent legal queen shuffle: its source is
// the next vacancy. Multi-source BFS gives the shortest vacancy path in the
// current wall; open cells on the same queen ray cost no additional move.
async function shortestVacancy(game,march,faces,holes,refused,allowance,viableHole,options) {
  const {part}=march;
  const vacant = new Map(), goals = new Map(), queue = [];
  const template = game.store.templates[part[1]];
  const sector=march.origin && marchWallSector(template,local(part,march.origin));
  for (const move of game.history.slice(march.ply)) {
    if (move.piece!=="queensW" || !move.from) continue;
    const at=move.from, origin=local(part,at);
    if (faces.board.get(key(origin))!=="queensW" || sector && marchWallSector(template,origin)!==sector) continue;
    if (!vacant.has(key(at))&&!currentLocal(game,part,faces.board,at)) {
      vacant.set(key(at),0); queue.push({at,depth:0,first:null});
    }
  }
  for (const at of holes) goals.set(key([at[0],at[1]+1]),at);
  for (let i=0;i<queue.length;i++) {
    if(options.checkpoint){await options.checkpoint();if(!options.isCurrent())return null;}
    const {at,depth,first} = queue[i], hole = goals.get(key(at));
    if (hole) {
      const step = first ?? [hole,at];
      if (!refused.has(step.map(key).join("/")) && (!viableHole || await viableHole(hole))) return {step,hole,depth};
    }
    if (depth >= allowance) continue;
    for (const [dx,dy] of adjacent) {
      let q = [at[0]+dx,at[1]+dy];
      // Only initial wall cells belong to the vacancy network.
      while (faces.board.get(key(local(part,q))) === "queensW" && !currentLocal(game,part,faces.board,q))
        q = [q[0]+dx,q[1]+dy];
      if (faces.board.get(key(local(part,q))) !== "queensW" || currentLocal(game,part,faces.board,q) !== "queensW" || vacant.has(key(q))) continue;
      const step = first ?? [q,at];
      if (refused.has(step.map(key).join("/"))) continue;
      vacant.set(key(q),depth+1);
      queue.push({at:q,depth:depth+1,first:step});
    }
  }
  return null;
}

// Follow physical identities from the gate-opening pawn push. A replacement
// can leave through the opening on a later turn after an actual queen trade.
export function trackMarchVisitors(history,exits,exchange,initial=[]) {
  const seen=new Map(initial.map(p=>[key(p),p])),intercepted=new Set();
  for (const move of history) {
    if (!move.from || !move.to) continue;
    const from=key(move.from),to=key(move.to);
    const prior=seen.delete(from),victim=seen.delete(to);
    intercepted.delete(from);
    const recaptured=intercepted.delete(to)&&exchange?.recaptures.has(move);
    if(victim&&move.piece==="queensB"&&move.captured==="queensW")intercepted.add(to);
    if(move.piece==="queensW" && (prior || recaptured || exits(move)))seen.set(to,move.to);
  }
  return [...seen.values()];
}

// Leave a stranded recapturer where she is while fresh wall queens leave
// through the opening. If a travelling partner already guards her, they
// can travel together. The move policy still checks every actual landing.
export async function availableMarchVisitors(game,visitors,exchange) {
  if(!exchange?.waiting?.size || allRegistersGone(game))return visitors;
  const active=visitors.filter(p=>!exchange.waiting.has(key(p)));
  for(const waiting of visitors.filter(p=>exchange.waiting.has(key(p)))){
    for(const partner of visitors)if(!equal(waiting,partner)&&await game.validatePattern("queensW",waiting,partner,"queensB")){
      active.push(waiting);break;
    }
  }
  return active;
}

const knownTravellers = new WeakMap();

// Track actual passage across a pawn opening, including holes inside a
// stepped template's rectangle. Reconstructible from physical history alone,
// so a manually matched move and an Undo use the same protection policy.
export function marchTravellingSquares(game,march) {
  const last=game.history.at(-1);
  if(!last || !march?.part)return [];
  const cached=knownTravellers.get(last);
  if(cached?.store===game.store && cached.ply===march.ply)return cached.squares;
  const activations=march.activations??[march], holes=[], upperGates=[], trackers=new Map();
  const registers=new Set((game.store.manifest.markers?.registerQueens??[]).map(key)),intercepted=new Set();
  let index=0, floorKeys=new Set(), roofKeys=new Set();
  for(let i=0;i<game.history.length;i++) {
    const m=game.history[i];
    if(!m.from||!m.to)continue;
    const from=key(m.from),to=key(m.to);
    if(m.captured==="queensB")registers.delete(to);
    const register=m.piece==="queensB"&&registers.delete(from);
    if(register)registers.add(to);
    if(i<activations[0].ply)continue;
    const activation=i===activations[index]?.ply;
    if(activation) {
      const {part}=activations[index++];
      const faces=wallFaces(game.store.templates[part[1]]);
      floorKeys=new Set([...faces.floors,...faces.internalFloors].map(([x,y])=>key(world(part,x,y))));
      roofKeys=new Set(faces.roofs.map(([x,y])=>key(world(part,x,y-2))));
      const released=releaseFloor(part,faces,m,game.history[i-1]);
      if(released)holes.push(released);
    }
    if(m.piece==="pawnsW" && floorKeys.has(key(m.from)) && equal(m.to,[m.from[0],m.from[1]+1]))holes.push(m.from);
    if(activation&&m.piece==="queensW"&&roofKeys.has(key(m.to))) upperGates.push(m.to);
    if(m.piece==="rooksW"&&roofKeys.has(key(m.from))&&equal(m.to,[m.from[0],m.from[1]-1]))upperGates.push(m.from);
    const prior=trackers.delete(from),victim=trackers.delete(to);
    intercepted.delete(from);
    const recaptured=intercepted.delete(to)&&m.piece==="queensW"&&m.captured==="queensB";
    if(register&&victim&&m.captured==="queensW")intercepted.add(to);
    if(m.piece!=="queensW")continue;
    const [x,y]=m.from,dx=m.to[0]-x,dy=m.to[1]-y;
    const exiting=!activation && dy<0 && holes.some(([hx,hy])=>y>=hy && m.to[1]<=hy && x+(y-hy)*Math.sign(dx)===hx);
    const ascending=dy>0 && Math.abs(dx)===dy && upperGates.some(([gx,gy])=>
      y<=gy && m.to[1]>=gy+2 && x+(gy-y)*Math.sign(dx)===gx);
    if(prior||exiting||ascending||recaptured)trackers.set(to,m.to);
  }
  const squares=[...trackers.values()];
  knownTravellers.set(last,{store:game.store,ply:march.ply,squares});
  return squares;
}

async function roofTargets(game,part,hole,travellers,localShelf=false) {
  const {store} = game, [hx,hy] = hole;
  const placements = [[part[1],part[2],part[3]],...(store.manifest.overview?.components ?? [])];
  // Compact overviews deliberately omit ordinary pipe crossings. The first
  // physical obstacle on each candidate approach file identifies such a wall
  // without loading a rectangle the height of the machine.
  const removed=new Set(game.removed), dynamic=new Map(game.dynamic);
  for(const at of travellers){removed.add(key(at));dynamic.delete(key(at));}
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
    const openings=own?[...faces.roofs,...faces.gateTargets]:faces.roofs;
    for (const [px,py] of openings) {
      const to = [x+px,y+py];
      if (Math.abs(to[0]-hx) <= 4 && to[1] < hy-1)
        candidates.set(key(to),{to,part:[null,id,x,y]});
    }
  }
  return [...candidates.values()].sort((a,b)=>b.to[1]-a.to[1] || Math.abs(a.to[0]-hx)-Math.abs(b.to[0]-hx) || a.to[0]-b.to[0]);
}

export async function activateMarchWall(game,part,target,travellers,options) {
  options = {isCurrent:()=>true,...options};
  const [x,y] = target, pawn = [x,y-1], guardian = [x,y-2], queen = [x,y-3];
  const at = p => game.pieceAt(...p);
  const propose = (from,to,stage,reason,travel=false) => offer(game,from,to,options,stage,reason,travel);
  if (await at(guardian) !== "rooksW") {
    for (const dx of [0,-1,1]) {
      const from = [queen[0]+dx,queen[1]];
      if (await at(from) !== "queensW") continue;
      const result = await propose(from,guardian,"activate-wall","Move an original wall queen into the guardian's vacancy to activate this wall.");
      if (result) return result;
    }
  }
  if (!await at(pawn) && await at(guardian) === "rooksW") {
    const result = await propose(guardian,pawn,"clear-guardian","Lift the wall rook into the pawn's old square, freeing the queen behind it.");
    if (result) return result;
  }
  const occupant = await at(target);
  if (!occupant && await at(pawn) === "pawnsW") {
    const result = await propose(pawn,target,"push-wall-pawn","Advance the unblocked wall pawn to clear its guardian.");
    if (result) return result;
  }
  if (occupant === "queensW" && travellers.some(at=>equal(at,target))) {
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
  for (const x of new Set([hole[0],target[0],...pair.map(p=>p[0]),target[0]-1,target[0]+1])) {
    for (const dy of [1,2,3,4]) {add([x,hole[1]+(above?dy:-dy)]); add([x,target[1]+dy]);}
  }
  if(approach)for(const center of [approach.launch,approach.preparation,approach.bend]){
    if(!center)continue;
    // At a diagonal turn the other queen needs a nearby square from
    // which to guard the lead queen's first move down the clear file.
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)add([center[0]+dx,center[1]+dy]);
  }
  const allowedSegment=async (from,to)=>!await usesForbiddenMarchPipe(game,from,to);
  const move=await findEscortedMove(game,pair,sites.values(),target,{...options,allowedSegment});
  if (!move) return null;
  return {ok:true,move,stage:"escort-wall",travelling:true,inTransition:false,
    reason:pair.length===1?"After the last register queen's capture, approach the next wall on a safe square."
      :equal(move.to,target)?"Take the wall pawn with a protected queen.":"Lead the protected pair toward the pawn on the next wall."};
}

function preparedRoof(game,march,faces) {
  const {part,ply}=march;
  for(let i=ply;i<game.history.length;i++) {
    const m=game.history[i];
    if(!m.from||!m.to)continue;
    const startup=i===ply && m.piece==="queensW";
    const drop=m.piece==="rooksW" && equal(m.to,[m.from[0],m.from[1]-1]);
    if(!startup&&!drop)continue;
    const gate=startup?m.to:m.from, target=[gate[0],gate[1]+2];
    if(faces.roofs.some(([x,y])=>equal(world(part,x,y),target)))return {target,index:i};
  }
  return null;
}

function upperTravellers(history,target,exchange) {
  const [x,y]=target;
  return trackMarchVisitors(history,m=>{
    const dy=m.to[1]-m.from[1],dx=m.to[0]-m.from[0];
    return dy>0 && m.from[1]<=y-2 && m.to[1]>=y && Math.abs(dx)===dy
      && m.from[0]+(y-2-m.from[1])*Math.sign(dx)===x;
  },exchange);
}

async function upperStaging(game,x,y,d) {
  const landing=[x+2*d,y];
  for(const n of [2,1]){
    const square=[landing[0]+n*d,y+n];
    if(!await game.pieceAt(...square) && await game.validatePattern("queensW",landing,square,null)
        && !await usesForbiddenMarchPipe(game,landing,square))return square;
  }
  return null;
}

async function upperLaunchDirections(game,part,faces,x,y) {
  const directions=[];
  for(const d of [-1,1]) {
    const landing=[x+2*d,y];
    if(faces.board.get(key(local(part,landing)))!=="pawnsB" || await game.pieceAt(...landing)!=="pawnsB"
      || await game.pieceAt(x+d,y-1) || !await upperStaging(game,x,y,d))continue;
    let isolated=true;
    for(const [dx,dy] of adjacent)if(await game.pieceAt(landing[0]+dx,landing[1]+dy)==="pawnsB"){isolated=false;break;}
    if(isolated)directions.push(d);
  }
  return directions;
}

// A stepped wall can have a short route to its exposed *upper* face while
// its next usable bottom face lies more than forty shuffles away. In the
// actual templates a rook stands between the wall queen and the pawn above.
// Pull that rook into the vacancy, or use the gap left by an arriving pair.
// The neighbouring isolated roof pawn can then be taken through the gap.
async function upperFaceRoute(game,march,faces,allowance,options,toDivider=false) {
  const {part}=march;
  const entry=preparedRoof(game,march,faces);
  if(!entry) {
    const goals=faces.roofs.map(([x,y])=>world(part,x,y-4));
    const rejected=new Set();
    for(;;) {
      const p=await shortestVacancy(game,march,faces,goals,rejected,allowance,async ([x,y])=>
        (await upperLaunchDirections(game,part,faces,x,y+4)).length>0,options);
      if(!p||!options.isCurrent())return null;
      const [x,y]=p.hole;
      const [from,to]=p.depth?p.step:[[x,y+2],[x,y+1]];
      // Before filling the last vacancy with the rook, verify an actual
      // permitted first queen capture on the resulting board. A geometrically
      // isolated pawn can still be a restricted blockade target.
      if(!p.depth && options.acceptOn) {
        const after=new SparseGame(game.store);
        after.restore(game.snapshot());
        const moved=await after.move(from,to);
        if(moved.ok) {
          after.history=[...game.history,after.history[0]];
          const ready=await upperFaceRoute(after,march,faces,allowance,{
            ...options,accept:(move,context)=>options.acceptOn(after,move,context)
          },toDivider);
          if(ready?.stage!=="leave-upper-wall"){rejected.add(p.step.map(key).join("/"));continue;}
        }
      }
      const result=await offer(game,from,to,options,p.depth?"shift-vacancy":"open-upper-wall",
        p.depth?"Shift the vacancy toward the upper wall guardian.":"Draw the wall rook into the vacancy below the isolated pawn.");
      if(result)return result;
      rejected.add(p.step.map(key).join("/"));
    }
  }
  const {target:[x,y],index}=entry;
  const history=game.history.slice(index+1), travellers=await availableMarchVisitors(game,upperTravellers(history,[x,y],options.exchange),options.exchange);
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
  if(travellers.length<2) {
    const soloAvailable=allRegistersGone(game);
    const departing=soloAvailable?loneTravellerOptions(game,options):options;
    if(travellers.length===1 && travellers[0][1]===y) {
      const first=travellers[0],d=Math.sign(first[0]-x);
      const staging=await upperStaging(game,x,y,d);
      const result=staging && await offer(game,first,staging,departing,"clear-upper-exit",
        "Extend the protected diagonal so the escort can follow the first queen outside.",true);
      if(result)return result;
    }
    const directions=travellers.length?[Math.sign(travellers[0][0]-x)]:await upperLaunchDirections(game,part,faces,x,y);
    for(const d of directions) {
      const landing=travellers.length?[travellers[0][0]-d,travellers[0][1]-1]:[x+2*d,y];
      for(let n=0;n<=4;n++) {
        const from=[x-n*d,y-2-n];
        if(await game.pieceAt(...from)!=="queensW")continue;
        const result=await offer(game,from,landing,travellers.length?options:departing,"leave-upper-wall",
          travellers.length?"Follow through the upper opening while maintaining mutual protection.":"Take the isolated pawn on the adjoining file pair to open the upper face.",true);
        if(result)return result;
      }
    }
    if(travellers.length!==1 || !soloAvailable)return null;
    options=departing;
  }
  // The high queen bands of a JZ block can lack a connected exterior floor.
  // From their opened roof the pair can pass around the block to the divider.
  if(toDivider){
    if(game.store.templates[part[1]].source==="state_blocks/black_input_gate.txt" && equal(local(part,[x,y]),[32,72])){
      const {blackInputUpperHandoff}=await import("./victory-march-black-input.js");
      const handoff=await blackInputUpperHandoff(game,march,[x,y],travellers,options);
      if(handoff)return handoff;
    }
    const descent=await approachLowerWall(game,march,[x,y],travellers,history,options);
    if(descent?.ok || !options.isCurrent())return descent;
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
    const removed=new Set(game.removed),dynamic=new Map(game.dynamic);
    for(const at of travellers){removed.add(key(at));dynamic.delete(key(at));}
    if(await game.store.firstOccupiedOnSegment([to[0],y+4],to,removed,dynamic))continue;
    const r=await navigatePair(game,travellers,[x,y],to,options,true);
    if(r)return r;
  }
  return null;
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
async function wallDepartures(game,[x,y],ontoHole=false) {
  const candidates=[];
  for(const d of [-1,1]) {
    const to=ontoHole?[x,y]:[x-d,y-1];
    if((await game.pieceAt(...to))?.endsWith("W"))continue;
    for(let n=1;n<=4;n++) {
      const from=[x+n*d,y+n],piece=await game.pieceAt(...from);
      if(!piece)continue;
      if(piece==="queensW" && !await usesForbiddenMarchPipe(game,from,to))candidates.push({from,to});
      break;
    }
  }
  return candidates;
}

async function leaveHole(game,march,hole,pushIndex,options,release=false) {
  const [x,y]=hole,history=game.history.slice(pushIndex+1);
  const visitors=trackMarchVisitors(history,m=>m.to[1]<m.from[1] && (m.from[1]>y || release && equal(m.from,hole)) && m.to[1]<=y
    && m.from[0]+(m.from[1]-y)*Math.sign(m.to[0]-m.from[0])===x,options.exchange);
  const travellers=await availableMarchVisitors(game,visitors,options.exchange);
  const limit = options.inTransition?1:2;
  if (travellers.length < limit) {
    const soloAvailable=!options.inTransition&&allRegistersGone(game);
    const departing=soloAvailable?loneTravellerOptions(game,options):options;
    if(release && !travellers.length && await game.pieceAt(...hole)==="queensW"){
      for(const dx of [-1,1,0]){
        const result=await offer(game,hole,[x+dx,y-1],departing,"leave-wall",
          "Leave through the floor pawn that the gate bishop captured before activation.",true);
        if(result)return result;
      }
    }
    for (const {from,to} of await wallDepartures(game,hole,travellers.length>0)) {
      // The first queen clears the hole. The following one keeps a physical
      // line through it, allowing the leader to turn onto the open file.
      const result=await offer(game,from,to,travellers.length?options:departing,"leave-wall",
        soloAvailable?"Bring a wall queen safely through the pawn opening.":"Bring a wall queen through the pawn opening with a queen guarding the route.",true);
      if (result) return result;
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
    if(travellers.length!==1 || !soloAvailable)return stop("The open wall has no safe queen exit with the required protection.");
    options=departing;
  }
  if (goesOutsideBottom(game,march,hole)) {
    const {continueOutside}=await import("./victory-march-exterior.js");
    return continueOutside(game,march,{...options,hole,travellers});
  }
  if (options.inTransition)
    return stop("A wall queen has reached the transition area. No safe bishop-lock approach is currently available.");
  return approachLowerWall(game,march,hole,travellers,history,options);
}

export async function approachLowerWall(game,march,hole,travellers,history,options) {
  const template=game.store.templates[march.part[1]];
  const faces=wallFaces(template), localHole=local(march.part,hole);
  const released=releaseFloor(march.part,faces,game.history[march.ply],game.history[march.ply-1]);
  const localShelf=template.source.startsWith("state_blocks/") &&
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
  const breached=descent?.breachedReceiver?.(history);
  if(breached)return await activateMarchWall(game,breached.part,breached.to,travellers,options)
    ??stop("The visiting queens breached the next wall, but its pawn or guardian cannot safely clear the wall queen.");
  const targets=descent?descent.approaches(hole,false,options.isCurrent):await roofTargets(game,march.part,hole,travellers,localShelf);
  // Stick to the first roof already physically breached by one of the
  // visitors. Its pawn may have moved on the intervening Black turn.
  async function tryTargets(candidates){
    const committed=!descent&&candidates.find(({to})=>history.some(m=>m.piece==="queensW"&&m.captured==="pawnsB"&&equal(m.to,to)));
    let lastTarget=null,canBreach=false;
    for await (const target of committed?[committed]:candidates) {
      if (!options.isCurrent()) return stop("Position changed.");
      if(!equal(lastTarget,target.to)){
        lastTarget=target.to;
        const result=await activateMarchWall(game,target.part,target.to,travellers,options);
        if(result)return result;
        if(committed)return stop("The visiting queens breached the next wall, but its pawn or guardian cannot safely clear the wall queen.");
        canBreach=await game.pieceAt(...target.to)==="pawnsB";
      }
      if(!canBreach)continue;
      const route=await navigatePair(game,travellers,hole,target.to,options,false,target.launch?target:null);
      if(route)return route;
    }
    return null;
  }
  const primary=await tryTargets(targets);
  if(primary)return primary;
  if(descent){
    const staged=await tryTargets(descent.approaches(hole,true,options.isCurrent));
    if(staged)return staged;
  }
  return stop("No protected route to an isolated pawn on a lower wall is available from this opening.");
}

export async function chooseVictoryMarchRoute(game,march,{accept,acceptOn,isCurrent=()=>true,exchange,checkpoint}={}) {
  if (!march?.part || !Number.isInteger(march.ply) || !accept) return stop("The activated queen wall has no recorded owner or move policy.");
  const {part,ply}=march, template=game.store.templates[part[1]], faces=wallFaces(template);
  const options={accept,acceptOn,isCurrent,inTransition:insideTransition(game,march),exchange,checkpoint};
  if(template.source==="misc/wall_vertical.txt") {
    const {marchFromSideWall}=await import("./victory-march-side.js");
    return marchFromSideWall(game,march,options);
  }
  const floors=faces.floors.map(([x,y])=>world(part,x,y)),internal=faces.internalFloors.map(([x,y])=>world(part,x,y));
  const openedAtRelease=releaseFloor(part,faces,game.history[ply],game.history[ply-1]);
  if(openedAtRelease && game.history.slice(ply+1).some(m=>m.piece==="queensW" && equal(m.from,openedAtRelease) && m.to[1]<openedAtRelease[1])){
    const route=await leaveHole(game,march,openedAtRelease,ply,options,true);
    if(route)return route;
  }
  const floorKeys=new Set([...floors,...internal].map(key));
  let played=0;
  for(let i=game.history.length-1;i>ply;i--) {
    const m=game.history[i];
    if(m.piece==="pawnsW" && m.from && floorKeys.has(key(m.from)) && equal(m.to,[m.from[0],m.from[1]+1])){
      const departure=await leaveHole(game,march,m.from,i,options);
      if(departure)return departure;
    }
    if(m.piece?.endsWith("W")) played++;
  }
  const holes=floors.filter(p=>(!march.origin || p[1]<march.origin[1]) && currentLocal(game,part,faces.board,p)==="pawnsW");
  const allowance=40-played;
  const descent=horizontalWallDescent(game,march);
  // Once the first queen has left through a prepared upper face, follow that
  // pair. Subsequent departures can create incidental vacancies in the wall.
  const block=template.source.startsWith("state_blocks/");
  if(!descent || block){
    const upper=preparedRoof(game,march,faces);
    const committed=upper && game.history.slice(upper.index+1).some(m=>m.piece==="queensW"
      && m.from?.[1]<=upper.target[1]-2 && m.to?.[1]>=upper.target[1] && Math.abs(m.to[0]-upper.target[0])===2);
    if(committed)return await upperFaceRoute(game,march,faces,allowance,options,block)??stop("The upper-face escort has no safe onward route.");
  }
  if(descent){
    const direct=await chooseHole(game,march,holes,faces,allowance,options,async p=>(await descent(p,true)).length>0);
    if(direct.ok||!isCurrent())return direct;
    const staged=await chooseHole(game,march,holes,faces,allowance,options,async p=>(await descent(p,true,true)).length>0);
    if(staged.ok||!isCurrent()||!block)return staged;
    const upper=await upperFaceRoute(game,march,faces,allowance,options,true);
    if(upper?.ok)return upper;
    const shelf=await localShelfOpening(game,march,faces,internal,allowance,options);
    if(shelf?.ok)return shelf;
    if(openedAtRelease){
      const exit=await leaveHole(game,march,openedAtRelease,ply,options,true);
      if(exit)return exit;
    }
    return staged;
  }
  const lower=await chooseHole(game,march,holes,faces,allowance,options);
  if(lower.ok)return lower;
  if(bottomWall(template.source)) {
    const gate=await localShelfOpening(game,march,faces,internal,allowance,options);
    if(gate?.ok)return gate;
  }
  return await upperFaceRoute(game,march,faces,allowance,options)??lower;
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
    const path=await shortestVacancy(game,march,faces,holes,refused,allowance,async hole=>
      (await wallDepartures(game,hole)).length>0 && (!viableHole || await viableHole(hole)),options);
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
