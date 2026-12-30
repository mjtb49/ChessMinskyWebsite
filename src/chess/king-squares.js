import {kingCandidates} from "./sparse-lines.js";
import {lockedPlaybackMove} from "./game.js";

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

const kingHistories = new WeakMap();

export function trackedKingSquare(start, piece, history, end) {
  if (!start) return start;
  if (!Array.isArray(history)) history = Array.from(history);
  const length = end ?? history.length;
  let index = 0, at = start, prefix;
  if (length >= 128 && lockedPlaybackMove(history[0])) {
    // Forks often share the whole recorded opening. A surviving last move
    // alone cannot establish that the earlier moves still match.
    let kings = kingHistories.get(history[0]);
    if (!kings) kingHistories.set(history[0], kings = new Map());
    const key = piece + ":" + start.join();
    prefix = kings.get(key);
    if (prefix && prefix.refs.length <= length) {
      while (index < prefix.refs.length && Object.is(history[index], prefix.refs[index])) index++;
    }
    if (prefix && index === prefix.refs.length) at = prefix.at;
    else {
      index = 0;
      kings.set(key, prefix = {refs:[], at:[...start]});
      at = prefix.at;
    }
  }
  for (; at && index < length; index++) {
    const move = history[index];
    if (move.from?.[0] === at[0] && move.from[1] === at[1] && move.piece === piece) at = move.to;
    else if (move.to?.[0] === at[0] && move.to[1] === at[1] && move.captured) at = null;
    if (prefix) {
      if (!lockedPlaybackMove(move)) prefix = null;
      else { prefix.refs.push(move); prefix.at = at; }
    }
  }
  return at && [...at];
}

async function kingTargets(game, side, preserveOriginalOrder = false, lookup) {
  const piece = "kings" + side, targets = new Map();
  function add(at) {
    if (Array.isArray(at) && at.length === 2 && at.every(Number.isSafeInteger)) targets.set(at.join(), at);
  }
  // A moved king is always on the live board, including one originally
  // placed by an editor. Replay its identity only to preserve Black's order.
  const moved = [];
  for (const [at, occupant] of kingCandidates(game.dynamic)) if (occupant === piece) moved.push(at.split(",").map(Number));
  for (const origin of await originalKingSquares(game.store, side)) {
    if (preserveOriginalOrder && game.history.length && (moved.length || !game.dynamic)) add(lookup?.matches(game.history)
      ? lookup.positionOf(origin,piece) : trackedKingSquare(origin, piece, game.history));
    if (!game.removed?.has(origin.join())) add(origin);
  }
  for (const at of moved) add(at);
  return [...targets.values()];
}

export async function findBlackKingCapture(game, isCurrent = () => true) {
  return game.turn === "B" ? findAttackOnWhiteKing(game, isCurrent) : null;
}

export async function firstBlackCaptureOn(game, to, victim, current, screeningSquares) {
  for (const [dx, dy] of knightOffsets) {
    const from = [to[0] + dx, to[1] + dy];
    if (from.every(Number.isSafeInteger) && await game.pieceAt(...from) === "knightsB" && current())
      return {from, to, piece:"knightsB", captured:victim};
  }
  for (const ray of await game.slidingRayLimits(to, "queensW")) {
    if (!ray.capture && ray.blockerSquare) screeningSquares?.add(ray.blockerSquare.join());
    if (!ray.capture || !Number.isFinite(ray.distance)) continue;
    const from = ray.blockerSquare, piece = await game.pieceAt(...from);
    if (piece?.endsWith("B") && await game.validatePattern(piece, from, to, victim) && current())
      return {from, to, piece, captured:victim};
  }
  return null;
}

export async function findAttackOnWhiteKing(game, isCurrent = () => true, screeningSquares, lookup) {
  if (game.outcome || !isCurrent()) return null;
  const version = game.positionVersion;
  const current = () => isCurrent() && game.positionVersion === version;
  for (const to of await kingTargets(game, "W", true, lookup)) {
    if (!current()) return null;
    if (await game.pieceAt(...to) !== "kingsW") continue;
    const capture = await firstBlackCaptureOn(game, to, "kingsW", current, screeningSquares);
    if (capture) return {ok:true, ...capture, reason:"Capture White's king."};
  }
  return null;
}

// Query the board around each actual king, including sparse relocations.
// This also lets recorded playback check for a win before loading the march.
export async function findWhiteKingCapture(game, isCurrent = () => true) {
  if (game.turn !== "W" || game.outcome) return null;
  const version = game.positionVersion;
  const current = () => isCurrent() && game.positionVersion === version;
  const targets = await kingTargets(game, "B");
  for (const to of targets.sort((a, b) => a[1]-b[1] || a[0]-b[0])) {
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
