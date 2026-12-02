import {SparseGame} from "../../../src/chess/game.js";
import {queenAligned} from "../../../src/chess/board-geometry.js";
import {queenBends} from "../../../src/strategy/black/queen-bends.js";

// Two legs must be legal on successive boards. Once one target suggests a
// station, it can also threaten a target already on that same rank or file.
export async function registerThreats(game, registers, targets, {collinear = false, arrivals = []} = {}) {
  const moves = [], after = new SparseGame(game.store);
  for (const [register, from] of registers.entries()) {
    if (!from) continue;
    const stations = new Map();
    function add(at) {
      if (at.every(Number.isSafeInteger) && at.join() !== from.join()) stations.set(at.join(), at);
    }
    for (const ray of await game.slidingRayLimits(from, "queensB")) if (ray.capture) add(ray.blockerSquare);
    for (const move of arrivals) if (move.register === register) add(move.to);
    for (const {at} of targets) {
      for (const bend of queenBends(from, at)) add(bend);
      if (!collinear || !queenAligned(from, at)) continue;
      const dx = Math.sign(at[0] - from[0]), dy = Math.sign(at[1] - from[1]);
      for (const anchor of [from, at]) for (const step of [-2,-1,1,2]) {
        add([anchor[0] + dx*step, anchor[1] + dy*step]);
      }
    }
    for (const to of stations.values()) {
      const captured = await game.pieceAt(...to);
      if (captured?.endsWith("B") || !await game.validatePattern("queensB", from, to, captured)) continue;
      after.restore(game);
      after.applySparseMove(from, to, "queensB", captured);
      const threats = [];
      for (const target of targets) {
        if (to[0] === target.at[0] && to[1] === target.at[1]) continue;
        if (queenAligned(to, target.at) && await after.validatePattern("queensB", to, target.at, target.piece))
          threats.push(target);
      }
      if (captured || threats.length) moves.push({from, to, piece:"queensB", captured, register, families:["register"], threats});
    }
  }
  return moves;
}
