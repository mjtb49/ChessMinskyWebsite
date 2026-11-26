// Supplied register queens are interchangeable resources in the finite
// deviation audit. Their serial number records deployment order only: every
// one has the same legal moves, component ownership and capture treatment.
// Canonicalize just those IDs. Original/resident Black actors and every White
// guardian retain identity, even when a replacement has the same piece code.
// queensUsed includes captured supplies, so equal occupancy with a different
// remaining reserve is never merged. Real node IDs and witnesses stay intact.
export function deviationStateKey(node,{canonicalReserveQueens=true}={}) {
  return JSON.stringify([node.queensUsed,[...node.delta].sort(([a],[b])=>a.localeCompare(b)).map(([at,actor])=>[
    at,actor?.piece??null,canonicalReserveQueens&&actor?.piece==="queensB"&&/^reserve:\d+$/.test(actor.id)
      ?"reserve-queen":actor?.id??null,
  ])]);
}
