// Narration follows the current board, independently of camera/loading notices.
// Keep the first departure's player and half-move while manual play continues.
export function outcomeText(outcome) {
  if (outcome?.reason === "king-capture")
    return `${outcome.winner === "W" ? "White" : "Black"} wins: the opposing king was captured.`;
  if (outcome?.reason === "fifty-move")
    return "Draw: 100 half-moves without a pawn move or capture (the viewer's 50-move rule).";
  return outcome ? "The game has ended." : null;
}

export function deviationText(playback) {
  const deviation = playback.deviation;
  if (!deviation) return playback.paused;
  const { move, index } = deviation;
  const player = move.piece.endsWith("W") ? "White" : "Black";
  let response;
  const history=playback.game?.history;
  if(player==="Black"&&history){
    for(let i=history.length-1;i>index;i--)if(history[i].whiteResponse){response=history[i].whiteResponse;break;}
  }
  if(response) {
    const start=`Black deviated from the main line at half-move ${index+1}.`;
    if(response.marchMilestone)return `${start} White captured a pawn belonging to the first transition bishop lock. The programmed march is complete.`;
    if(response.endpoint)return `${start} White moved the first non-state queen. The victory march starts after Black's reply.`;
    if(response.marchStage)return `${start} White is continuing the victory march. ${response.marchStage}`;
    if(response.release?.pendingContinuation)return `${start} White is capturing the unguarded gate bishop first. The subsequent queen-release route is unresolved and will be rechecked after Black's reply.`;
    const progress=response.release?` White's local release candidate has played ${response.release.cursor} of ${response.release.sequence.length} planned White moves; Black's next reply is checked on the actual board.`
      :response.role==="main-line-continuation"?" White continued with a legal recorded move.":" White played a local response.";
    return `${start}${progress} Use Move or automatic White play after Black moves, or Undo to inspect an earlier position.`;
  }
  return `${player} deviated from the main line at half-move ${index + 1}, moving outside the recorded continuation. Undo to before the deviation to resume the main line, or continue manually.`;
}
