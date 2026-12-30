import {placementDigest as digest} from "../chess/placement-digest.js";
import {packPlacements} from "../chess/placement-runs.js";

// Bump this when changing the interpretation of placements at a join.
// Template signatures separately cover material, entrances and actor roles.
const format = "march-assembly/3";

// Each group stores one conservative upper bound for the non-horizontal
// approaches to all three target squares of each lock. Bind their ordering
// to the same geometry and placement checks as the original join scan.
export const locksPerGroup = 16;
export function orderedLocks(store) {
  return (store.manifest.overview?.components ?? [])
    .filter(([id]) => store.templates[id].source === "transitions/bishop_lock.txt")
    .map(([,x,y]) => [x,y]).sort(([x,y],[u,v]) => x-u || y-v);
}

function approachLimits(locks, groups) {
  if (!groups || groups.length !== Math.ceil(locks.length / locksPerGroup)) return {};
  const limits = new Map();
  for (const [i,[x,y]] of locks.entries()) {
    const distance = groups[Math.floor(i/locksPerGroup)];
    if (Number.isSafeInteger(distance) && distance>0)
      for (const dx of [3,4,5]) limits.set((x+dx)+","+(y+4),distance);
  }
  return {approachLimits:limits};
}

function orderedChunks(store) {
  return Object.keys(store.manifest.chunks).map(key => [...key.split(",").map(Number),key])
    .sort((a,b) => a[0]-b[0] || a[1]-b[1]);
}

export async function assemblyLayoutKey(store, signatureFor, checkpoint, isCurrent=()=>true, locks=orderedLocks(store)) {
  const {chunkSize, chunks, lines} = store.manifest;
  const signatures = [];
  for (const template of store.templates) {
    if (checkpoint) await checkpoint();
    if (!isCurrent()) return null;
    signatures.push(await signatureFor(template));
  }
  const groups = Object.keys(chunks).sort().map(key => [key,chunks[key].components]);
  return digest([format,chunkSize,groups,lines,signatures,locksPerGroup,locks]);
}

// The same lossless canonical run encoding is hashed at publication and
// here from the live tuples. Small batches bound memory and overlap I/O.
// Keep the same x/y chunk and in-chunk order as the full placement scan.
export async function assemblyPlacementKey(store, isCurrent, checkpoint) {
  const groups = orderedChunks(store);
  const lockTypes = new Set(store.templates.flatMap((t,i) => t.source === "transitions/bishop_lock.txt" ? [i] : []));
  const hashes = [], lockTargets = [];
  for (let i=0; i<groups.length; i+=4) {
    if (checkpoint) await checkpoint();
    if (!isCurrent()) return null;
    const batch = await Promise.all(groups.slice(i,i+4).map(([, ,key]) => store.loadChunk(key)));
    for (const records of batch) {
      if (checkpoint) await checkpoint();
      if (!isCurrent()) return null;
      // An expanded editor component must not impersonate a compressed
      // run by appending a count and two strides to its own tuple.
      if(records.some(record=>record.length!==4))return null;
      hashes.push(await digest(packPlacements(records)));
      for (const [,id,x,y] of records) if (lockTypes.has(id)) {
        for (const rank of [4,12]) lockTargets.push({target:[x+4,y+rank].join(), pawn:[x+5,y+rank+1]});
      }
    }
    store.evict?.();
  }
  return {hash:await digest(hashes),lockTargets};
}

// A lane records the fixed occupants at both ends and at the original
// register square. The open intervals contain no placement or pipe piece.
// The caller bounds this search at the closest dynamic occupant. The
// generator searches past the entire drawing in both directions. A null
// end is therefore open even for a register moved arbitrarily far away.
// Never extrapolate past an actual blocker, even after it was removed.
export function fixedLaneBlocker(lanes,[x,y],[u,v],distance,removed){
  for(const [a,b,dx,dy,low,high,left,center,right] of lanes){
    if(dx*v!==dy*u)continue;
    const position=dx?x-a:y-b,sign=dx?u:v;
    const min=left===null?-Infinity:low,max=right===null?Infinity:high;
    if(!Number.isSafeInteger(position)||position<min||position>max||a+position*dx!==x||b+position*dy!==y)continue;
    const end=sign>0?max:min;
    for(const n of [0,end]){
      const step=(n-position)*sign, piece=n===0?center:sign>0?right:left;
      if(step<=0||step>=distance||!piece)continue;
      const px=a+n*dx,py=b+n*dy;
      if(!removed.has(px+","+py))return {x:px,y:py,piece,distance:step};
    }
    if(distance-1<=(end-position)*sign)return null;
  }
}

export async function readIndexedAssembly(store, signatureFor, isCurrent, checkpoint) {
  const locks = orderedLocks(store);
  const layout = await assemblyLayoutKey(store,signatureFor,checkpoint,isCurrent,locks);
  if (!layout || !isCurrent()) return null;
  const {marchAssemblyIndex} = await import("../review/march/departures/march-assembly-index.js");
  const row = marchAssemblyIndex[layout];
  if (!row) return null;
  // Published chunks are checked against these digests on every load. The
  // root binds their order to the original join scan. An in-memory editor
  // or replay can replace records and therefore needs the live-tuple check.
  if (!store.chunks && store.manifest.placementEncoding==="placement-runs/1") {
    const hashes = orderedChunks(store).map(([, ,key]) => store.manifest.chunks[key].placementHash);
    if (hashes.every(hash => /^[a-f0-9]{64}$/.test(hash)) && await digest(hashes) === row[0]){
      if(!isCurrent())return null;
      // Only a published, verified immutable assembly has these lanes.
      // In-memory construction edits keep using the normal board query.
      if(row[4])store.indexedBlocker=(...args)=>fixedLaneBlocker(row[4],...args);
      return {origins:row[1], changes:row[2], ...approachLimits(locks,row[3])};
    }
  }
  const actual = await assemblyPlacementKey(store,isCurrent,checkpoint);
  if (!actual || actual.hash !== row[0] || !isCurrent()) return null;
  return {origins:row[1], changes:row[2], lockTargets:actual.lockTargets, ...approachLimits(locks,row[3])};
}
