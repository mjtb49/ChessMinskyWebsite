// Narration follows the current board, independently of camera/loading notices.
// Keep the first departure's player and half-move while manual play continues.
export function outcomeText(outcome) {
  if (outcome?.reason === "king-capture") return `${outcome.winner === "W" ? "White" : "Black"} wins: the opposing king was captured.`;
  if (outcome?.reason === "fifty-move") return "Draw: 100 half-moves without a pawn move or capture (the viewer's 50-move rule).";
  return outcome ? "The game has ended." : null;
}

export function deviationText(playback) {
  const deviation = playback.deviation;
  if (!deviation) return playback.paused;
  const {move, index} = deviation;
  const player = move.piece.endsWith("W") ? "White" : "Black";
  return `${player} deviated from the main line at half-move ${index + 1}, moving outside the recorded continuation. Undo to before the deviation to resume the main line, or continue manually.`;
}

export function playbackStatus(playback, {demo = false, prompt = null, notice = "", choice = ""} = {}) {
  if (!playback) return {title: demo ? "Separate demo · line detached" : "No main line attached", text: notice || "Attach a recorded line to follow its next move.", kind: "detached"};
  const ended = outcomeText(playback.game.outcome);
  if (ended) return {title: "Game over", text: ended, kind: "complete"};
  if (playback.paused) return {title: playback.deviation ? "Outside the main line" : "Main line unavailable", text: deviationText(playback), kind: "deviation"};
  const active = playback.active ?? playback;
  const lineTitle = active.instance.line.id === "fifty-start" && playback.game.history.length > 0
    ? "50-move-rule gate" : active.instance.line.title;
  const title = `${demo ? "Separate demo" : playback.machine ? "Machine main line" : "Component line"} · ${lineTitle} · ${playback.steps} half-moves`;
  if (playback.stopped) return {title: `${title} · recording stopped`, text: playback.stopped, kind: "stopped"};
  if (playback.complete) return {title: `${title} · complete`, text: active.explanation, kind: "complete"};
  const selected = playback.automaticWhiteChoice?.() ?? choice;
  const moves = playback.choices;
  const next = moves.find(move => move.edge.id === selected) ?? (moves.length === 1 || moves.every(move=>move.edge.equivalent) ? moves[0] : null);
  const text = next ? `Next — ${next.piece.endsWith("W") ? "White" : "Black"}: ${next.edge.text}` : active.explanation;
  if (prompt) return {title: `${title} · ${prompt.title}`, text: `${text} ${prompt.message}${notice ? ` ${notice}` : ""}`, kind: "input"};
  return {title, text: notice ? `${notice} ${text}` : text, kind: "ready"};
}
