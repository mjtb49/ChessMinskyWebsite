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

export async function readPlacementChunk(store, key) {
  if (store.chunks) {
    if (!Object.hasOwn(store.chunks, key)) throw new Error(`Could not load position chunk ${key}`);
    return store.chunks[key];
  }
  const metadata = store.manifest.chunks[key];
  if (metadata.packedFile) {
    // A cached manifest may outlive its optimized asset across deployments.
    // The ordinary chunk always remains available at its published URL.
    try {
      const response = await fetch(`${store.baseUrl}/${metadata.packedFile}`);
      if (response.ok) {
        const packed = await response.json();
        if (packed[0] === "placement-columns/1") {
          const {expandPlacementColumns} = await import("./placement-columns.js");
          return expandPlacementColumns(packed, metadata.components);
        }
        return expandPlacementRuns(packed, metadata.components);
      }
    } catch {
      // Retry the canonical representation below.
    }
  }
  const response = await fetch(`${store.baseUrl}/${metadata.file}`);
  if (!response.ok) throw new Error(`Could not load position chunk ${key}`);
  return response.json();
}
