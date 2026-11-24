const layouts = new WeakMap();
const checkedHistories = new WeakMap();

// These are original placements. A pawn that steps off its lock still belongs to it.
export function marchDestination(store) {
  if (layouts.has(store)) return layouts.get(store);
  const halts = [], locks = [], lockPawns = new Map();
  const kings = store.manifest.kings?.black;
  const indexedKings = kings && new Set(kings.map(at => at.join()));
  for (const [id, x, y] of store.manifest.overview?.components ?? []) {
    const template = store.templates[id];
    if (template.source === "state_caps/halt_state_top.txt") {
      const hasKing = template.pieces.some(([dx, dy, piece]) => piece === "kingsB"
        && (!indexedKings || indexedKings.has([x + dx, y + dy].join())));
      if (hasKing) halts.push([x, y]);
    }
    if (template.source !== "transitions/bishop_lock.txt") continue;
    const lock = [x, y];
    locks.push(lock);
    for (const [dx, dy, piece] of template.pieces) {
      if (piece === "pawnsB") lockPawns.set([x + dx, y + dy].join(), lock);
    }
  }
  halts.sort((a, b) => a[0] - b[0]);
  const layout = {halts, locks, lockPawns};
  layouts.set(store, layout);
  return layout;
}

// HALT chambers share the same template. Choose the closest entry file,
// breaking a tie to the left regardless of component enumeration order.
export function nearestMarchHalt(store, file) {
  const {halts} = marchDestination(store);
  let lo = 0, hi = halts.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (halts[mid][0] + 22 < file) lo = mid + 1;
    else hi = mid;
  }
  const left = halts[lo - 1], right = halts[lo];
  if (!left || !right) return left ?? right ?? null;
  return file - (left[0] + 22) <= right[0] + 22 - file ? left : right;
}

export function activeMarchHalt(store, march) {
  const [,id,x] = march.part;
  const source = store.templates[id].source;
  // An activated clock gate or HALT cap belongs to its own entry file,
  // including queens nearer the opposite end of a wide cap.
  const file = source === "state_caps/halt_state_top.txt" ? x + 22
    : source.startsWith("transitions/fifty_move_rule_gate") ? x + 4 : march.origin[0];
  return nearestMarchHalt(store, file);
}

export function marchLockCapture(game, move, index = game.history.length) {
  if (move.captured !== "pawnsB" || !move.piece.endsWith("W")) return null;
  const {halts, lockPawns} = marchDestination(game.store);
  if (halts.length || !lockPawns.size) return null;
  let origin = move.to;
  for (let i = index - 1; i >= 0; i--) {
    const earlier = game.history[i];
    if (earlier.to?.[0] === origin[0] && earlier.to[1] === origin[1]) {
      if (earlier.piece !== "pawnsB" || !earlier.from || earlier.deploy) return null;
      origin = earlier.from;
    } else if (earlier.from?.[0] === origin[0] && earlier.from[1] === origin[1]) return null;
  }
  const lock = lockPawns.get(origin.join());
  return lock ? {ply:index + 1, lock, pawnOrigin:origin, square:move.to} : null;
}

export function firstMarchLockCapture(game, march) {
  if (!march?.part || marchDestination(game.store).halts.length) return null;
  const start = march.activations?.[0]?.ply ?? march.ply;
  const cached = checkedHistories.get(game);
  const previous = cached && cached.start === start && cached.length <= game.history.length
    && game.history[cached.length - 1] === cached.last ? cached : null;
  if (previous?.capture) return previous.capture;
  let capture = null;
  for (let i = previous?.length ?? start; i < game.history.length; i++) {
    capture = marchLockCapture(game, game.history[i], i);
    if (capture) break;
  }
  checkedHistories.set(game, {start, capture, length:game.history.length, last:game.history.at(-1)});
  return capture;
}

export function lockCaptureReason(capture) {
  return `White captured a Black pawn from the transition bishop lock at (${capture.lock.join(", ")}) on ply ${capture.ply}. The programmed march is complete.`;
}
