import {placementDigest as digest} from "../chess/placement-digest.js";

// Bump this when changing the interpretation of placements at a join.
// Template signatures separately cover material, entrances and actor roles.
const format = "march-assembly/1";

function orderedChunks(store) {
  return Object.keys(store.manifest.chunks).map(key => [...key.split(",").map(Number),key])
    .sort((a,b) => a[0]-b[0] || a[1]-b[1]);
}

export async function assemblyLayoutKey(store, signatureFor, checkpoint, isCurrent=()=>true) {
  const {chunkSize, chunks, lines} = store.manifest;
  const signatures = [];
  for (const template of store.templates) {
    if (checkpoint) await checkpoint();
    if (!isCurrent()) return null;
    signatures.push(await signatureFor(template));
  }
  const groups = Object.keys(chunks).sort().map(key => [key,chunks[key].components]);
  return digest([format,chunkSize,groups,lines,signatures]);
}

// Hash the actual decoded placements so packed and ordinary chunks are
// equivalent. Small batches bound memory and let HTTP requests overlap.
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
      hashes.push(await digest(records));
      for (const [,id,x,y] of records) if (lockTypes.has(id)) {
        for (const rank of [4,12]) lockTargets.push({target:[x+4,y+rank].join(), pawn:[x+5,y+rank+1]});
      }
    }
    store.evict?.();
  }
  return {hash:await digest(hashes),lockTargets};
}

export async function readIndexedAssembly(store, signatureFor, isCurrent, checkpoint) {
  const layout = await assemblyLayoutKey(store,signatureFor,checkpoint,isCurrent);
  if (!layout || !isCurrent()) return null;
  const {marchAssemblyIndex} = await import("../review/march/departures/march-assembly-index.js");
  const row = marchAssemblyIndex[layout];
  if (!row) return null;
  // Published chunks are checked against these digests on every load. The
  // root binds their order to the original join scan. An in-memory editor
  // or replay can replace records and therefore needs the live-tuple check.
  if (!store.chunks) {
    const hashes = orderedChunks(store).map(([, ,key]) => store.manifest.chunks[key].placementHash);
    if (hashes.every(hash => /^[a-f0-9]{64}$/.test(hash)) && await digest(hashes) === row[0])
      return isCurrent() ? {origins:row[1], changes:row[2]} : null;
  }
  const actual = await assemblyPlacementKey(store,isCurrent,checkpoint);
  if (!actual || actual.hash !== row[0] || !isCurrent()) return null;
  return {origins:row[1], changes:row[2], lockTargets:actual.lockTargets};
}
