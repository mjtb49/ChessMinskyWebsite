// A literal is [part ID, template ID, x, y]. A run appends its length and
// x/y strides. IDs in a run increase by one in the original placement order.
export function expandPlacementRuns(records, expectedCount) {
  const placements = [];
  for (const record of records) {
    if (record.length === 4) {
      placements.push(record);
      continue;
    }
    const [id, template, x, y, count, dx, dy] = record;
    if (record.length !== 7 || !Number.isSafeInteger(count) || count < 3
        || placements.length + count > expectedCount) {
      throw new Error("Invalid position placement run");
    }
    for (let offset = 0; offset < count; offset++) {
      placements.push([id + offset, template, x + offset * dx, y + offset * dy]);
    }
  }
  if (placements.length !== expectedCount) throw new Error("Incomplete position chunk");
  return placements;
}

async function packedRecords(packed,count) {
  if (packed[0] !== "placement-columns/1") return packed;
  const {placementColumnRecords} = await import("./viewer-manifest.js");
  return placementColumnRecords(packed,count);
}

function placementCodecs(check, runs) {
  return Promise.all([
    check ? import("./placement-digest.js") : null,
    runs ? import("./placement-runs.js") : null,
  ]);
}

export async function readViewerManifest(entry,{signal}={}) {
  signal?.throwIfAborted();
  const directory = "./data/positions/"+entry.id+"/";
  if (entry.viewerManifest) {
    try {
      // On indexed boards the opening also needs the placement codecs.
      // Start them alongside the manifest. The chunk loader checks actual
      // metadata and reports any missing module if it is needed.
      if (entry.placementEncoding === "placement-runs/1") placementCodecs(true, true).catch(() => {});
      const [response,{expandViewerManifest}] = await Promise.all([
        fetch(directory+entry.viewerManifest,{signal}), import("./viewer-manifest.js"),
      ]);
      if (response.ok) {
        const packed = await response.json();
        signal?.throwIfAborted();
        return expandViewerManifest(packed,entry.id);
      }
    } catch (error) {
      if (signal?.aborted || error?.name === "AbortError") throw error;
    }
  }
  signal?.throwIfAborted();
  const response = await fetch(directory+"manifest.json",{signal});
  if (!response.ok) throw Error("Could not load position "+entry.id);
  const manifest = await response.json();
  signal?.throwIfAborted();
  return manifest;
}

export async function readPlacementChunk(store, key, compact=false) {
  if (store.chunks) {
    if (!Object.hasOwn(store.chunks, key)) throw new Error(`Could not load position chunk ${key}`);
    return store.chunks[key];
  }
  const metadata = store.manifest.chunks[key];
  const hash = globalThis.crypto?.subtle && metadata.placementHash;
  const source=store.manifest.partCount>=65536&&!store.manifest.placementEncoding&&!metadata.placementHash&&!metadata.packedFile;
  const [verification,runs] = await placementCodecs(hash||source,
    source||store.manifest.placementEncoding==="placement-runs/1");
  const count=metadata.components;
  const url=store.baseUrl+"/"+metadata.file;
  if(source){
    const saved=verification.cachedSourceRecords(store,url);
    if(saved)return runs.readPlacementRuns(JSON.parse(saved),count,compact);
    const response=await fetch(url);
    if(!response.ok)throw new Error(`Could not load position chunk ${key}`);
    const rows=await response.json();
    if(rows.length!==count||rows.some(row=>row.length!==4))throw Error("Invalid position placement");
    const records=runs.packPlacements(rows);
    const result=runs.readPlacementRuns(records,count,compact);
    verification.rememberSourceRecords(store,url,records);
    return result;
  }
  const decode=async (body,packed,verified=false)=>{
    if(runs){
      if(!packed && body.some(row=>row.length!==4))throw Error("Invalid position placement");
      const records=packed?await packedRecords(body,count):runs.packPlacements(body);
      if(verification&&!verified)await verification.verifyPlacementBody(store,key,hash,records,packed?body:records);
      return runs.readPlacementRuns(records,count,compact);
    }
    const records=packed?expandPlacementRuns(await packedRecords(body,count),count):body;
    return verification&&!verified?verification.verifyPlacementBody(store,key,hash,records,packed?body:null):records;
  };
  const prior = verification?.cachedPlacementBody(store,hash);
  if (prior) return decode(JSON.parse(prior.body),prior.packed,true);
  const bundled=runs&&verification?.bundledRuns.get(metadata);
  const inline=store.manifest.openingPlacements?.[key]??(bundled&&[[...bundled]]);
  if(inline){
    try{return await decode(inline,true);}
    catch{ /* Fall back to the standalone asset. */ }
  }
  // Reject mixed deployments before using a chunk from an indexed board.
  // Both the packed and canonical representations describe the same tuples.
  if (metadata.packedFile) {
    // A cached manifest may outlive its optimized asset across deployments.
    // The ordinary chunk always remains available at its published URL.
    try {
      const response = await fetch(`${store.baseUrl}/${metadata.packedFile}`);
      if (response.ok) {
        return await decode(await response.json(),true);
      }
    } catch {
      // Retry the canonical representation below.
    }
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load position chunk ${key}`);
  return decode(await response.json(),false);
}
