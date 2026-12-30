import {firstAtLeast} from "../../chess/board-geometry.js";
import {marchHistoryRevision} from "../victory-march-state.js";

const layouts = new WeakMap();
const lockIndexes = new WeakMap();
const checkedHistories = new WeakMap();
const flankHistories = new WeakMap();
const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];

export const diagonalJunction=source=>/^transitions\/diagonal_(?:turn|merger)_[lr]\.txt$/.test(source);

// Keep placement order for ties (including two locks on the same file).
// The list of components is fixed. Which flanks are still closed is live.
function lockIndex(locks){
  if(!lockIndexes.has(locks)){
    const entries=locks.map((lock,order)=>({file:lock[0]+4,lock,order}));
    lockIndexes.set(locks,entries.sort((a,b)=>a.file-b.file));
  }
  return lockIndexes.get(locks);
}

// Files below refer to the central pipe, four files into the template.
export function locksInRange(locks,low,high=low){
  const index=lockIndex(locks);
  return index.slice(firstAtLeast(index,"file",low),firstAtLeast(index,"file",high+1)).map(e=>e.lock);
}

// A staggered passage needs only the two extreme flank ranks between
// its endpoints. Build this range tree lazily for machines that use it.
const flankRanges=new WeakMap();
export function lockFlankRange(locks,low,high){
  const entries=lockIndex(locks),n=entries.length;
  let start=n+firstAtLeast(entries,"file",low),end=n+firstAtLeast(entries,"file",high+1);
  if(start>=end)return [];
  let tree=flankRanges.get(locks);
  if(!tree){
    tree=new Array(2*n);
    for(let i=0;i<n;i++){
      const rank=entries[i].lock[1]+4;
      tree[n+i]=[rank,rank];
    }
    for(let i=n-1;i>0;i--){
      const a=tree[2*i],b=tree[2*i+1];
      tree[i]=[Math.min(a[0],b[0]),Math.max(a[1],b[1])];
    }
    flankRanges.set(locks,tree);
  }
  let min=Infinity,max=-Infinity;
  const include=([a,b])=>{min=Math.min(min,a);max=Math.max(max,b);};
  while(start<end){
    if(start%2)include(tree[start++]);
    if(end%2)include(tree[--end]);
    start/=2;end/=2;
  }
  return [min,max];
}

export function locksNear(locks,actors,radius){
  if(!actors.length)return [];
  const index=lockIndex(locks),near=new Set();
  for(const [x] of actors){
    for(let i=firstAtLeast(index,"file",x-radius);i<index.length && index[i].file<=x+radius;i++)
      near.add(index[i]);
  }
  return [...near].sort((a,b)=>a.order-b.order).map(e=>e.lock);
}

// Search outwards from a queen. In the common case only the nearest lock
// is needed, even when there are thousands more between her and HALT.
export function* locksByDistance(locks,file,low=-Infinity,high=Infinity){
  const index=lockIndex(locks);
  const first=firstAtLeast(index,"file",low),end=firstAtLeast(index,"file",high+1);
  let right=Math.max(first,Math.min(end,firstAtLeast(index,"file",file))),left=right-1;
  while(left>=first||right<end){
    const a=left>=first?file-index[left].file:Infinity;
    const b=right<end?index[right].file-file:Infinity;
    const distance=Math.min(a,b);
    const tied=[];
    while(left>=first && file-index[left].file===distance)tied.push(index[left--]);
    while(right<end && index[right].file-file===distance)tied.push(index[right++]);
    for(const entry of tied.sort((a,b)=>a.order-b.order))yield entry.lock;
  }
}

// A flank pawn can move before the approaching queen arrives. Keep the
// original identities even if another pawn later occupies the old square.
// A queen passing below an already open lock can cross the entire port
// in one move without stopping at its central square.
export function lockFlankProgress(game,lock,first,lookup){
  let byLock=flankHistories.get(game);
  if(!byLock){byLock=new Map();flankHistories.set(game,byLock);}
  const k=[...lock,first].join(),h=game.history,center=lock[0]+4,below=lock[1]+3;
  let state=byLock.get(k);
  const revision=marchHistoryRevision(game);
  if(!state||state.revision!==revision||state.length>h.length||state.last!==h[state.length-1]){
    const origin=game.store.manifest.markers?.whiteQueenStart;
    const pawns=[3,5].map(dx=>[lock[0]+dx,lock[1]+4]);
    // A continuous state-queen path cannot enter as a traveller. A quiet
    // Black pawn can still move, so stop before either flank was touched.
    const quiet=lookup?.matches(h)&&lookup.quietPrefix?.(origin,Math.min(first,lookup.firstTouchBlock(pawns)));
    state={revision,length:quiet?.length??0,last:undefined,stateQueen:quiet?.queen??origin,pawns,capture:-1,contact:-1};
    byLock.set(k,state);
  }
  for(let i=state.length;i<h.length;i++){
    const m=h[i];if(!m.from||!m.to)continue;
    const stateMoved=m.piece==="queensW"&&same(state.stateQueen,m.from);
    const traveller=i>=first&&m.piece==="queensW"&&!stateMoved;
    for(let p=0;p<state.pawns.length;p++){
      const at=state.pawns[p];if(!at)continue;
      if(m.captured==="pawnsB"&&same(m.to,at)){
        state.pawns[p]=null;
        if(i>=first&&state.capture<0)state.capture=i;
        if(traveller&&state.contact<0)state.contact=i;
      }else if(m.piece==="pawnsB"&&same(m.from,at))state.pawns[p]=m.to;
    }
    if(traveller&&state.contact<0&&m.to[0]===center&&m.to[1]<=below&&m.from[1]>below&&
        (m.to[1]===below||m.from[0]===center))state.contact=i;
    if(stateMoved)state.stateQueen=m.to;
    else if(m.captured==="queensW"&&same(m.to,state.stateQueen))state.stateQueen=null;
  }
  state.length=h.length;state.last=h.at(-1);
  return state;
}

// A release in an unrelated clock does not commit White to the final gate.
export function finalClockContact(game,march,{clock,halt,clockLock:lock},lookup){
  if(!clock||!halt||!lock)return null;
  const first=march.activations?.[0]?.ply??march.ply,index=lockFlankProgress(game,lock,first,lookup).contact;
  return index<0?null:{clock,halt,lock,index,first,file:clock[0]+4};
}

// These are original placements. A pawn that steps off its lock still belongs to it.
export function marchDestination(store) {
  if (layouts.has(store)) return layouts.get(store);
  const halts = [], locks = [];
  const types = [];
  const kings = store.manifest.kings?.black;
  const indexedKings = kings && new Set(kings.map(at => at.join()));
  for (const [id, x, y] of store.manifest.overview?.components ?? []) {
    const template = store.templates[id];
    if (template.source === "state_caps/halt_state_top.txt") {
      const hasKing = template.pieces.some(([dx, dy, piece]) => piece === "kingsB"
        && (!indexedKings || indexedKings.has([x + dx, y + dy].join())));
      if (hasKing) halts.push([x, y]);
    }
    if (template.source !== "transitions/bishop_lock.txt") continue;
    locks.push([x,y]);
    types.push(template);
  }
  halts.sort((a, b) => a[0] - b[0]);
  // Only kingless play uses the original pawn milestone. Do not expand
  // every pawn of every lock in a physical king-capture game.
  const lockPawns=new Map();
  if(!halts.length)for(const [i,lock] of locks.entries()){
    for (const [dx,dy,piece] of types[i].pieces)
      if(piece==="pawnsB")lockPawns.set([lock[0]+dx,lock[1]+dy].join(),lock);
  }
  const layout = {halts, locks, lockPawns};
  layouts.set(store, layout);
  return layout;
}

// HALT chambers share the same template. Choose the closest entry file,
// breaking a tie to the left regardless of component enumeration order.
export function nearestMarchHalt(store, file) {
  const {halts} = marchDestination(store);
  let lo = 0, hi = halts.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (halts[mid][0] + 22 < file) lo = mid + 1;
    else hi = mid;
  }
  const left = halts[lo - 1], right = halts[lo];
  if (!left || !right) return left ?? right ?? null;
  return file - (left[0] + 22) <= right[0] + 22 - file ? left : right;
}

export function activeMarchHalt(store, march) {
  const [,id,x] = march.part;
  const source = store.templates[id].source;
  // An activated clock gate or HALT cap belongs to its own entry file,
  // including queens nearer the opposite end of a wide cap.
  const file = source === "state_caps/halt_state_top.txt" ? x + 22
    : source.startsWith("transitions/fifty_move_rule_gate") ? x + 4 : march.origin[0];
  return nearestMarchHalt(store, file);
}

export function marchLockCapture(game, move, index = game.history.length) {
  if (move.captured !== "pawnsB" || !move.piece.endsWith("W")) return null;
  const {halts, lockPawns} = marchDestination(game.store);
  if (halts.length || !lockPawns.size) return null;
  let origin = move.to;
  for (let i = index - 1; i >= 0; i--) {
    const earlier = game.history[i];
    if (earlier.to?.[0] === origin[0] && earlier.to[1] === origin[1]) {
      if (earlier.piece !== "pawnsB" || !earlier.from || earlier.deploy) return null;
      origin = earlier.from;
    } else if (earlier.from?.[0] === origin[0] && earlier.from[1] === origin[1]) return null;
  }
  const lock = lockPawns.get(origin.join());
  return lock ? {ply:index + 1, lock, pawnOrigin:origin, square:move.to} : null;
}

export function firstMarchLockCapture(game, march) {
  if (!march?.part || marchDestination(game.store).halts.length) return null;
  const start = march.activations?.[0]?.ply ?? march.ply;
  const cached = checkedHistories.get(game),revision=marchHistoryRevision(game);
  const previous = cached && cached.revision===revision && cached.start === start && cached.length <= game.history.length
    && game.history[cached.length - 1] === cached.last ? cached : null;
  if (previous?.capture) return previous.capture;
  let capture = null;
  for (let i = previous?.length ?? start; i < game.history.length; i++) {
    capture = marchLockCapture(game, game.history[i], i);
    if (capture) break;
  }
  checkedHistories.set(game, {revision, start, capture, length:game.history.length, last:game.history.at(-1)});
  return capture;
}

export function lockCaptureReason(capture) {
  return `White captured a Black pawn from the transition bishop lock at (${capture.lock.join(", ")}) on ply ${capture.ply}. The programmed march is complete.`;
}
