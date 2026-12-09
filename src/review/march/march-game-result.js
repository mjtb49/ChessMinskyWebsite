// Review labels are also used as keys in the saved game collections.
export function marchGameResult(game) {
  const outcome = game.outcome;
  if (!outcome) return null;
  if (outcome.reason === "fifty-move") return "Fifty-move draw";
  const captured = game.history.at(-1)?.captured;
  if (outcome.reason === "king-capture") {
    if (outcome.winner === "W" && captured === "kingsB") return "White captured the king";
    if (outcome.winner === "B" && captured === "kingsW") return "Black captured the king";
  }
  throw new Error("The recorded game result does not match the final physical move.");
}
