const discovered = new WeakMap();

async function findPlacedKings(store) {
  const kings = {W: [], B: []};
  const localKings = new Map();
  for (const [id, template] of (store.templates ?? []).entries()) {
    const pieces = template.pieces.filter(([, , piece]) => piece === "kingsW" || piece === "kingsB");
    if (pieces.length) localKings.set(id, pieces);
  }
  if (localKings.size) {
    // A standalone sparse position may omit its drawing bounds as well as
    // its king index. The store visits only the placement chunks it owns.
    const bounds = store.manifest.bounds ?? {
      minX:Number.MIN_SAFE_INTEGER, minY:Number.MIN_SAFE_INTEGER,
      maxX:Number.MAX_SAFE_INTEGER, maxY:Number.MAX_SAFE_INTEGER,
    };
    for (const [, id, ox, oy] of await store.componentsFor(bounds)) {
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

export const whiteCapturePriority = ["queensW","pawnsW","rooksW","bishopsW","knightsW","kingsW"];
export const knightOffsets = [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];

// Query the board around each actual king, including sparse relocations.
// This also lets recorded playback check for a win before loading the march.
export async function findWhiteKingCapture(game, isCurrent = () => true) {
  if (game.turn !== "W" || game.outcome) return null;
  const version = game.positionVersion;
  const current = () => isCurrent() && game.positionVersion === version;
  const targets = new Map();
  function add(at) {
    if (Array.isArray(at) && at.length === 2 && at.every(Number.isSafeInteger)) targets.set(at.join(), at);
  }
  for (const origin of await originalKingSquares(game.store, "B")) {
    if (!game.removed?.has(origin.join())) add(origin);
  }
  for (const [at, piece] of game.dynamic ?? []) if (piece === "kingsB") add(at.split(",").map(Number));
  for (const to of [...targets.values()].sort((a, b) => a[1]-b[1] || a[0]-b[0])) {
    if (!current()) return null;
    if (await game.pieceAt(...to) !== "kingsB") continue;
    const nearby = [];
    for (const ray of await game.slidingRayLimits(to, "queensB")) {
      if (ray.capture && Number.isFinite(ray.distance)) nearby.push(ray.blockerSquare);
    }
    // Knight origins cannot coincide with any of the eight ray blockers.
    for (const [dx, dy] of knightOffsets) nearby.push([to[0]+dx, to[1]+dy]);
    const actors = [];
    for (const from of nearby) {
      const piece = await game.pieceAt(...from);
      if (piece?.endsWith("W")) actors.push({from, piece});
    }
    actors.sort((a, b) => whiteCapturePriority.indexOf(a.piece)-whiteCapturePriority.indexOf(b.piece)
      || a.from[1]-b.from[1] || a.from[0]-b.from[0]);
    for (const {from, piece} of actors) {
      if (await game.validatePattern(piece, from, to, "kingsB") && current()) return {from, to, piece};
    }
  }
  return null;
}
