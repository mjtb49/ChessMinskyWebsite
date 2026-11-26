import {finiteMoves} from "../../chess/finite-review-board.js";

// Register play starts with Black. Pushes and captures both lower a pawn by
// exactly one rank. A blocked pawn must also spend the first Black tempo on
// another actor (or a pass), even if White's reply immediately frees it.
export function registerPawnHorizonCertificate(model,rootBoard){
  if(model.root.history.length || model.regions.interior.size || model.protectedActors.length ||
      !model.eligiblePawns.length || model.policy.captureExceptions.length)return null;
  const blackTurns=Math.ceil(model.settings.maxPlies/2),bottomRank=model.regions.bounds.minY;
  let earliestPossibleArrival=Infinity;
  for(const pawn of model.eligiblePawns){
    const occupant=rootBoard.actorAt(pawn.origin.join(","));
    if(occupant?.id!==pawn.id || occupant.piece!=="pawnsB")return null;
    const ranksToDescend=Math.max(1,pawn.origin[1]-bottomRank);
    const openingTempo=finiteMoves(pawn.origin,pawn.piece,rootBoard,model.bounds,true).size?0:1;
    earliestPossibleArrival=Math.min(earliestPossibleArrival,ranksToDescend+openingTempo);
    if(earliestPossibleArrival<=blackTurns)return null;
  }
  return {kind:"pawn-distance-beyond-horizon",method:"structural-criterion-discharge",originalRootOnly:true,
    forbiddenInteriorSquares:0,protectedOriginalNonpawns:0,mandatoryCaptureExceptions:0,eligibleOriginalPawns:model.eligiblePawns.length,
    bottomRank,halfMoveHorizon:model.settings.maxPlies,availableBlackTurns:blackTurns,earliestPossibleBlackTurn:earliestPossibleArrival,
    reason:`Any eligible pawn would need at least ${earliestPossibleArrival} Black turns to reach the bottom, including any required opening tempo. Only ${blackTurns} are available through half-move ${model.settings.maxPlies}. Every push or capture descends one rank. There are no forbidden interiors, protected non-pawns or mandatory capture exceptions.`};
}
