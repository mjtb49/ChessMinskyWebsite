import {SparseGame} from "../../chess/game.js";
import {kingCandidates} from "../../chess/sparse-lines.js";
import {findBlackKingCapture, originalKingSquares, trackedKingSquare} from "../../chess/king-squares.js";

// The viewer can spread a proposal into its action. Preserve its originating
// board through that copy without including a game in the serialized move.
export const blackProposalGame = Symbol("Black proposal game");

export async function enclosedBlackKingWait(game,accept=null) {
  for (const start of await originalKingSquares(game.store, "B")) {
    const home = game.removed?.has(start.join()) === false && !game.dynamic?.has(start.join())
      && await game.pieceAt(...start) === "kingsB";
    const at = home ? start : trackedKingSquare(start, "kingsB", game.history);
    if (!at || at[0] !== start[0] || Math.abs(at[1] - start[1]) > 1
      || !home && await game.pieceAt(...at) !== "kingsB") continue;
    for (const dy of [1, -1]) {
      const to = [at[0], at[1] + dy];
      if (Math.abs(to[1] - start[1]) > 1 || !Number.isSafeInteger(to[1]) || await game.pieceAt(...to)) continue;
      const move = {ok:true, from:at, to, reason:"The next lock is closed; wait with the black king."};
      if (!accept || await accept(move)) return move;
    }
  }
  return null;
}

export async function canWaitWithRegister(game) {
  if ((game.store.manifest.states ?? []).some(state => state[6]?.[0] === "halt")) return false;
  if ((await originalKingSquares(game.store, "B")).length) return false;
  for (const [,piece] of kingCandidates(game.dynamic)) if (piece === "kingsB") return false;
  return Boolean(game.store.manifest.markers?.registerQueens?.length && game.store.manifest.registerRays);
}

export async function immediateBlackDraw(game, isCurrent = () => true) {
  if (game.store.manifest.fiftyMoveRule !== true || game.halfmoves < 99 || game.turn !== "B" || game.outcome || !isCurrent()) return null;
  const king = await enclosedBlackKingWait(game);
  let candidates;
  if (king) candidates = [king];
  else if (await canWaitWithRegister(game)) {
    const {registerWaitCandidates} = await import("./register-wait.js");
    candidates = registerWaitCandidates(game.store.manifest, game.history);
  } else return null;
  for (const {from, to} of candidates) {
    if (!isCurrent()) return null;
    const piece = await game.pieceAt(...from);
    if (!["kingsB","queensB"].includes(piece) || await game.pieceAt(...to)) continue;
    const probe = new SparseGame(game.store);
    probe.restore(game);
    probe.rayCache = new Map(game.rayCache);
    if ((await probe.move(from, to, {isCurrent})).ok && probe.outcome?.reason === "fifty-move" && isCurrent())
      return {ok:true, from, to, piece, captured:null, reason:"Play a waiting move to draw immediately by the 50-move rule."};
  }
  return null;
}

// Also used before the viewer reads a main-line input or requests approval data.
export async function proposeBlackTerminal(game, {isCurrent = () => true} = {}) {
  if (game.turn !== "B" || game.outcome) return null;
  const version = game.positionVersion;
  const current = () => isCurrent() && game.positionVersion === version;
  const result = await findBlackKingCapture(game, current) ?? await immediateBlackDraw(game, current);
  return result && current() ? {...result, version, [blackProposalGame]:game} : null;
}
