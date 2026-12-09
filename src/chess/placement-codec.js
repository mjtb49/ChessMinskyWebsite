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

async function expandPacked(packed,count) {
  if (packed[0] !== "placement-columns/1") return expandPlacementRuns(packed,count);
  const {expandPlacementColumns} = await import("./placement-columns.js");
  return expandPlacementColumns(packed,count);
}

export async function readPlacementChunk(store, key) {
  if (store.chunks) {
    if (!Object.hasOwn(store.chunks, key)) throw new Error(`Could not load position chunk ${key}`);
    return store.chunks[key];
  }
  const metadata = store.manifest.chunks[key];
  const hash = globalThis.crypto?.subtle && metadata.placementHash;
  const verification = hash ? await import("./placement-digest.js") : null;
  const prior = verification?.cachedPlacementBody(store,hash);
  if (prior) {
    const rows = JSON.parse(prior.body);
    return prior.packed ? expandPacked(rows,metadata.components) : rows;
  }
  // Reject mixed deployments before using a chunk from an indexed board.
  // Both the packed and canonical representations describe the same tuples.
  const checked = (records,packed) => verification
    ? verification.verifyPlacementBody(store,key,hash,records,packed) : records;
  if (metadata.packedFile) {
    // A cached manifest may outlive its optimized asset across deployments.
    // The ordinary chunk always remains available at its published URL.
    try {
      const response = await fetch(`${store.baseUrl}/${metadata.packedFile}`);
      if (response.ok) {
        const packed = await response.json();
        return await checked(await expandPacked(packed,metadata.components),packed);
      }
    } catch {
      // Retry the canonical representation below.
    }
  }
  const response = await fetch(`${store.baseUrl}/${metadata.file}`);
  if (!response.ok) throw new Error(`Could not load position chunk ${key}`);
  return checked(await response.json());
}
