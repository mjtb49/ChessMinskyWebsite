// The reference also supplies the exact plies for archived interpositions,
// capture audits and links. Build the current games without mutating it.
function referenceMove(moves, index) {
  if (!Number.isSafeInteger(index) || !moves[index]) throw Error("Invalid reference move in the standard march update.");
  return moves[index];
}

export function currentMarchGames(reference, update) {
  if (update.version !== 1) throw Error("Unknown standard march update.");
  const games = reference.games.map(({testedRuntime, resumedAfter, ...game}) => {
    const change = update.games[game.id];
    if (!change) return game;
    const {start, end, edits, summary, activationPlies} = change;
    if (![start, end].every(n => Number.isSafeInteger(n) && n >= 0) || start + end > game.moves.length)
      throw Error("Invalid reference span for " + game.id);
    const edited = edits.map(edit => {
      if (!Array.isArray(edit)) return referenceMove(game.moves, edit);
      const [index, fields] = edit;
      return index === null ? fields : {...referenceMove(game.moves, index), ...fields};
    });
    const moves = [...game.moves.slice(0, start), ...edited, ...game.moves.slice(game.moves.length - end)];
    const current = {...game, ...summary, moves};
    if (activationPlies) {
      if (activationPlies.length !== current.activations.length) throw Error("Invalid activation count for " + game.id);
      current.activations = current.activations.map((a, i) => ({...a, ply:activationPlies[i]}));
    }
    return current;
  });
  return {version:reference.version, runtime:update.runtime, maxPlies:reference.maxPlies, positions:reference.positions, games};
}
