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

function currentComponentName(playback) {
  const line = playback.instance.line;
  const block =
    playback.lastEdge?.block ?? playback.choices[0]?.edge.block ?? "";
  if (/^transition-(?:white-)?departure-/.test(line.id))
    return "Transition Entrance";
  if (
    line.id.startsWith("transition-arrival-") ||
    line.id === "transition-white-repeat-arrival"
  )
    return "Transition Exit";
  if (line.id.startsWith("transition-merger-")) return "Transition merger";
  if (["increment", "instruction"].includes(line.entry)) {
    if (block === "entry")
      return line.entry === "increment"
        ? "Tempo-losing downward one-way gate set"
        : "Downward one-way gate set";
    if (block === "exit") return "Upward one-way gate set";
    if (block.startsWith("delay-")) return "50-move rule clock delay gate set";
    if (block.startsWith("input-")) return "Black input block";
    if (block.startsWith("jz-") || block === "dual") return "JZ block";
    if (block.startsWith("down")) return "Downward one-way gate";
    if (block.startsWith("up")) return "Upward one-way gate";
    if (block.startsWith("bottom")) return "Tempo-losing bottom U-turn";
    if (block === "top-turn") return "Tempo-losing top U-turn";
    if (block === "R-return") return "Register return crossing";
    if (block === "king-enclosure") return "King enclosure";
  }
  return line.title.split(" · ")[0];
}

export function playbackStatus(
  playback,
  { game = playback?.game, prompt = null, notice = "", choice = "" } = {},
) {
  const ended = outcomeText(game?.outcome);
  if (ended) return { title: "Game over", text: ended, kind: "complete" };
  if (!playback)
    return {
      title: "No main line attached",
      text: notice || "Attach a recorded line to follow its next move.",
      kind: "detached",
    };
  if (playback.paused)
    return {
      title: playback.deviation
        ? "Outside the main line"
        : "Main line unavailable",
      text: deviationText(playback),
      kind: "deviation",
    };
  const active = playback.active ?? playback;
  const displayed = playback.display ?? active;
  const title = `${playback.machine ? "Machine main line" : "Component line"} · ${currentComponentName(displayed)} · ${playback.steps} half-moves`;
  if (playback.stopped)
    return { title, text: playback.stopped, kind: "stopped" };
  if (playback.complete)
    return { title, text: active.explanation, kind: "complete" };
  const selected = playback.automaticWhiteChoice?.() ?? choice;
  const moves = playback.choices;
  const next =
    moves.find((move) => move.edge.id === selected) ??
    (moves.length === 1 || moves.every((move) => move.edge.equivalent)
      ? moves[0]
      : null);
  const text = next
    ? `Next — ${next.piece.endsWith("W") ? "White" : "Black"}: ${next.edge.text}`
    : active.explanation;
  if (prompt)
    return {
      title,
      text: `${text} ${prompt.message}${notice ? ` ${notice}` : ""}`,
      kind: "input",
    };
  return { title, text: notice ? `${notice} ${text}` : text, kind: "ready" };
}
