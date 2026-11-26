const discovered = new WeakMap();

async function findPlacedKings(store) {
  const kings = {W: [], B: []};
  const localKings = new Map();
  for (const [id, template] of (store.templates ?? []).entries()) {
    const pieces = template.pieces.filter(([, , piece]) => piece === "kingsW" || piece === "kingsB");
    if (pieces.length) localKings.set(id, pieces);
  }
  if (localKings.size) {
    for (const [, id, ox, oy] of await store.componentsFor(store.manifest.bounds)) {
      for (const [x, y, piece] of localKings.get(id) ?? []) kings[piece.at(-1)].push([ox + x, oy + y]);
    }
  }
  return kings;
}

// Shipped machines have a complete index, including an empty array for a
// kingless side. Standalone positions can omit it. Cache only the immutable
// construction origins; each caller checks the live sparse board and edits.
export async function originalKingSquares(store, side) {
  const indexed = store.manifest.kings?.[side === "W" ? "white" : "black"];
  if (indexed) return indexed;
  if (!discovered.has(store)) {
    discovered.set(store, findPlacedKings(store).catch(error => {
      discovered.delete(store);
      throw error;
    }));
  }
  return (await discovered.get(store))[side];
}
