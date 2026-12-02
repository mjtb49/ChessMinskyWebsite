export const COPY_PIECE_LIMIT = 3_000_000;

export function canCopyPosition(manifest) {
  return (
    Number.isSafeInteger(manifest?.pieceCount) &&
    manifest.pieceCount > 0 &&
    manifest.pieceCount < COPY_PIECE_LIMIT
  );
}

export function checkCopyLimit(manifest) {
  if (!canCopyPosition(manifest))
    throw new Error(
      "Copying is available for positions below 3,000,000 pieces.",
    );
}

// Fetching, expansion, serialization, and Blob construction all run off the UI
// thread. Returning a Blob also avoids copying a giant string back to the page.
export function positionClipboardBlob(store, snapshot, signal) {
  checkCopyLimit(store.manifest);
  return exportBlob(store, snapshot, signal);
}

export function gameClipboardBlob(store, game, signal) {
  checkCopyLimit(store.manifest);
  // Each history entry also contains a board snapshot. Send only coordinates,
  // keeping the move payload linear in the number of moves.
  const snapshot = game.history[0]?.before ?? game.snapshot();
  const moves = game.history.map(({ from, to }) => [from, to]);
  return exportBlob(store, snapshot, signal, moves);
}

async function exportBlob(store, snapshot, signal, moves = null) {
  const {startExportWorker} = await import("./export-worker-client.js");
  return startExportWorker(store, snapshot, signal, moves);
}
