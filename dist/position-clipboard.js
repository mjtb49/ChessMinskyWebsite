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
  return clipboardBlob(store, snapshot, signal);
}

export function gameClipboardBlob(store, game, signal) {
  checkCopyLimit(store.manifest);
  // Each history entry also contains a board snapshot. Send only coordinates,
  // keeping the move payload linear in the number of moves.
  const snapshot = game.history[0]?.before ?? game.snapshot();
  const moves = game.history.map(({ from, to }) => [from, to]);
  return clipboardBlob(store, snapshot, signal, moves);
}

function clipboardBlob(store, snapshot, signal, moves = null) {
  checkCopyLimit(store.manifest);
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./position-export-worker.js", import.meta.url), { type: "module" });
    const finish = (error, blob) => {
      worker.terminate();
      signal?.removeEventListener("abort", abort);
      if (error) reject(error); else resolve(blob);
    };
    const abort = () => finish(new DOMException("Copy cancelled", "AbortError"));
    worker.onmessage = ({ data }) => finish(data.error ? new Error(data.error) : null, data.blob);
    worker.onerror = (event) => finish(new Error(event.message || "Could not start position export"));
    worker.onmessageerror = () => finish(new Error("Could not receive the exported position"));
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) { abort(); return; }
    try {
      worker.postMessage({
        manifest: store.manifest,
        chunks: store.chunks,
        templates: store.templates.map(({ width, height, pieces }) => ({ width, height, pieces })),
        baseUrl: new URL(store.baseUrl, globalThis.location?.href ?? import.meta.url).href,
        snapshot,
        moves,
      });
    } catch (error) { finish(error); }
  });
}
