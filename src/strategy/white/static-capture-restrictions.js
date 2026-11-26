import {compileReleaseInvariants, pieceMobilityOffsets} from "../../analysis/components/release-invariants.js";

const cache = new WeakMap();
const haltSources = new Set(["state_caps/halt_state_top.txt", "misc/halt_state_middle.txt", "state_caps/halt_state_bottom.txt"]);

export function isHaltCaptureRestrictionSource(source) {
  return haltSources.has(source);
}

// Original construction geometry only. A joined fixture includes the neighbors
// which complete its edge blockades, with every coordinate in the fixture frame.
function blockadeGeometry(template, context) {
  const geometry = context ?? template;
  const cacheKey = context ?? template.pieces;
  const source = context?.parts ? null : template.source;
  const cached = cache.get(cacheKey);
  if (cached && cached.source === source) return cached;
  const board = new Map(geometry.pieces.map(([x, y, piece]) => [`${x},${y}`, piece]));
  const baseline = compileReleaseInvariants(template, {initialBoard: board, parts: context?.parts});
  const haltParts = context?.parts?.filter(part => isHaltCaptureRestrictionSource(part.source));
  function belongsToHalt(actor) {
    if (!haltParts) return isHaltCaptureRestrictionSource(template.source);
    const owner = context.blackActorOwners?.[actor.id];
    if (owner) return isHaltCaptureRestrictionSource(owner.source);
    return haltParts.some(({offset, width, height, pieceMap}) => {
      const x = actor.origin[0] - offset[0], y = actor.origin[1] - offset[1];
      if (pieceMap) return pieceMap.get(`${x},${y}`) === actor.piece;
      return x >= 0 && x < width && y >= 0 && y < height;
    });
  }
  const restrictions = {}, pawnPushGuards = {};
  function record(square, actor, blocker, kind) {
    const id = square.join(",");
    const previous = restrictions[id];
    // On a given target the lower blocker gives the shortest witness. A direct
    // capture has distance zero and always takes precedence over a pawn relay.
    if (previous && previous.blocker[1] <= blocker[1]) return;
    restrictions[id] = {square, origin: actor.origin, piece: actor.piece, blocker, kind};
  }
  for (const actor of baseline.immobileActors) {
    if (actor.rookShuffle) continue;
    const haltActor = belongsToHalt(actor);
    const guard = [...actor.origin, actor.piece];
    for (const [dx, dy] of pieceMobilityOffsets(actor.piece)) {
      const x = actor.origin[0] + dx, y = actor.origin[1] + dy;
      const blocker = [x, y];
      // A White piece on the square below may be keeping a Black pawn here.
      // Keep every original protected actor, including at unrestricted targets.
      (pawnPushGuards[[x, y - 1].join(",")] ??= []).push(guard);
      record(blocker, actor, blocker, "direct-blocker");
      // A recapture by any pawn in this uninterrupted file vacates its square.
      // Every pawn behind it can then push once, all the way to the blockade.
      for (let rank = y; board.get(`${x},${rank}`) === "pawnsB"; rank--) {
        for (const file of [x - 1, x + 1]) {
          if (file === actor.origin[0] && rank - 1 === actor.origin[1]) continue;
          record([file, rank - 1], actor, blocker, "pawn-recapture");
        }
        // HALT keeps its direct blockade and the first pawn's recaptures.
        if (haltActor) break;
      }
    }
  }
  for (const square of baseline.unrestrictedCaptureSquares) delete restrictions[square.join(",")];
  const result = {source, restrictions, pawnPushGuards};
  cache.set(cacheKey, result);
  return result;
}

export function staticCaptureRestrictions(template, context = null) {
  return blockadeGeometry(template, context).restrictions;
}

export function pawnPushGuards(template, context = null) {
  return blockadeGeometry(template, context).pawnPushGuards;
}

// The witness explains the permanent designation using the original position,
// even after a capture, replacement or manual edit changes the local pieces.
export function staticCaptureRestrictionReason(restriction) {
  const name = restriction.piece.slice(0, -2);
  const actor = `the originally blockaded Black ${name} on (${restriction.origin})`;
  if (restriction.kind === "direct-blocker")
    return `In the original blockade, a White capture on (${restriction.square}) gives ${actor} a legal capture onto that square.`;
  const [file, lastRank] = restriction.blocker;
  const firstRank = restriction.square[1] + 1;
  if (firstRank < lastRank) {
    const count = lastRank - firstRank;
    const pushes = count === 1 ? `the pawn on (${file},${lastRank}) can push`
      : `the ${count} pawns on file ${file}, from rank ${firstRank + 1} through ${lastRank}, can each push in order`;
    return `In the original blockade, after a White capture on (${restriction.square}), the Black pawn on (${file},${firstRank}) can recapture there. Then ${pushes} one square, freeing ${actor}.`;
  }
  return `In the original blockade, after a White capture on (${restriction.square}), the Black pawn on (${restriction.blocker}) can recapture there and free ${actor}.`;
}
