// The reference also supplies the exact plies for archived interpositions,
// capture audits and links. Build the current games without mutating it.
function referenceMove(moves, index) {
  if (!Number.isSafeInteger(index) || !moves[index]) throw Error("Invalid reference move in the standard march update.");
  return moves[index];
}

export function currentMarchGames(reference, update) {
  if (update.version !== 1) throw Error("Unknown standard march update.");
  const games = [];
  for (const {testedRuntime, resumedAfter, ...game} of reference.games) {
    const change = update.games[game.id];
    if (!change) { games.push(game); continue; }
    const source = change.moveSource === undefined ? game : games[change.moveSource];
    if (!source || source.position !== game.position) throw Error("Invalid move source for " + game.id);
    const {start, end, edits, summary, activationPlies} = change;
    if (![start, end].every(n => Number.isSafeInteger(n) && n >= 0) || start + end > source.moves.length)
      throw Error("Invalid reference span for " + game.id);
    const edited = edits.map(edit => {
      if (!Array.isArray(edit)) return referenceMove(source.moves, edit);
      const [index, fields] = edit;
      return index === null ? fields : {...referenceMove(source.moves, index), ...fields};
    });
    const moves = [...source.moves.slice(0, start), ...edited, ...source.moves.slice(source.moves.length - end)];
    const current = {...game, ...summary, moves};
    if (activationPlies) {
      if (activationPlies.length !== current.activations.length) throw Error("Invalid activation count for " + game.id);
      current.activations = current.activations.map((a, i) => ({...a, ply:activationPlies[i]}));
    }
    games.push(current);
  }
  const {prefixSourceSha256, ...collection} = reference;
  return {...collection, runtime:update.runtime, games};
}
