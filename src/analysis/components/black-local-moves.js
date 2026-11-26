import { finiteMoves, squarePoint } from "../../chess/finite-review-board.js";
import { ABSTRACT_BLACK_PASS } from "./interior-analysis.js";

// Generate the identical ordered candidate list as a full scan of this setup.
// An actor's original moves can change only if its identity or one of the
// occupancy reads made by finiteMoves changes. Rays include the first blocker.
export function localBlackMoveGenerator({initial, initialBlack, searchBounds, interiorScope, areaByActor, allowBlackPass}) {
  const originalOrder = new Map([...initialBlack].map((at, index) => [at, index]));
  const originalMoves = new Map(), readers = new Map();
  function eligible(piece, id) {
    const area = areaByActor.get(id);
    return !interiorScope || piece === "queensB" || area == null || area === interiorScope.areaId;
  }
  function movesFrom(at, piece, board) {
    const from = squarePoint(at);
    return [...finiteMoves(from, piece, board, searchBounds)].map(to => ({
      from, to: squarePoint(to), piece, captured: board.get(to) ?? null, role: "local-piece",
    }));
  }
  for (const at of initialBlack) {
    const piece = initial.get(at);
    if (!eligible(piece, `at:${at}`)) continue;
    const reads = new Set();
    const watched = {
      get(key) { reads.add(key); return initial.get(key); },
      has(key) { reads.add(key); return initial.has(key); },
    };
    const moves = movesFrom(at, piece, watched);
    if (moves.length) originalMoves.set(at, moves);
    for (const key of reads) {
      if (!readers.has(key)) readers.set(key, []);
      readers.get(key).push(at);
    }
  }
  return (node, board) => {
    const changed = new Set(), arrivals = [];
    for (const [key, actor] of node.delta) {
      if (initialBlack.has(key)) changed.add(key);
      else if (actor?.piece.endsWith("B")) arrivals.push(key);
      for (const at of readers.get(key) ?? []) changed.add(at);
    }
    const originalSquares = [...new Set([...originalMoves.keys(), ...changed])]
      .sort((a, b) => originalOrder.get(a) - originalOrder.get(b));
    const moves = [];
    for (const at of [...originalSquares, ...arrivals]) {
      if (originalMoves.has(at) && !changed.has(at)) {
        moves.push(...originalMoves.get(at));
        continue;
      }
      const actor = board.actorAt(at);
      if (actor?.piece.endsWith("B") && eligible(actor.piece, actor.id))
        moves.push(...movesFrom(at, actor.piece, board));
    }
    if (allowBlackPass) moves.push({...ABSTRACT_BLACK_PASS});
    return moves;
  };
}
