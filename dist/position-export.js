const PIECE_CODES = {
  pawnsW: "P",
  pawnsB: "p",
  knightsW: "N",
  knightsB: "n",
  bishopsW: "B",
  bishopsB: "b",
  rooksW: "R",
  rooksB: "r",
  queensW: "Q",
  queensB: "q",
  kingsW: "K",
  kingsB: "k",
};
const COPY_PIECE_LIMIT = 3_000_000;
const BATCH_SIZE = 8192;

export function canCopyPosition(manifest) {
  return (
    Number.isSafeInteger(manifest?.pieceCount) &&
    manifest.pieceCount > 0 &&
    manifest.pieceCount < COPY_PIECE_LIMIT
  );
}

function checkCopyLimit(manifest) {
  if (!canCopyPosition(manifest))
    throw new Error(
      "Copying is available for positions below 3,000,000 pieces.",
    );
}

// Inclusive integer distances whose anchor lies in this rectangle. Computing
// these once per component avoids testing every pipe atom against every component.
function lineBoxRange(line, minX, minY, maxX, maxY) {
  let low = 0;
  let high = line[5];
  for (let axis = 0; axis < 2; axis += 1) {
    const start = line[axis + 1];
    const step = line[axis + 3];
    const min = axis === 0 ? minX : minY;
    const max = axis === 0 ? maxX : maxY;
    if (step === 0) {
      if (start < min || start > max) return null;
    } else {
      const first = (min - start) / step;
      const last = (max - start) / step;
      low = Math.max(low, Math.ceil(Math.min(first, last)));
      high = Math.min(high, Math.floor(Math.max(first, last)));
      if (low > high) return null;
    }
  }
  return low <= high ? [low, high] : null;
}

// Text batches keep memory proportional to the final output rather than holding
// millions of [x, y, piece] arrays and individual strings at the same time.
export async function positionClipboardParts(store, snapshot, moves = null) {
  const { manifest } = store;
  checkCopyLimit(manifest);
  const templates = store.templates.map((template) => ({
    width: template.width, height: template.height,
    pieces: template.pieces.map(([x, y, piece]) => {
      const code = PIECE_CODES[piece];
      if (!code) throw new Error(`Cannot export piece ${piece}.`);
      const boundaryPawn = /^pawns[WB]$/.test(piece)
        && (x === 0 || y === 0 || x === template.width - 1 || y === template.height - 1);
      return [x, y, code, boundaryPawn];
    }),
  }));
  const groups = await Promise.all(Object.entries(manifest.chunks).map(async ([key, { file }]) => {
    if (store.chunks) {
      if (!Object.hasOwn(store.chunks, key)) throw new Error(`Could not load position chunk ${key}`);
      return store.chunks[key];
    }
    const response = await fetch(`${store.baseUrl}/${file}`);
    if (!response.ok) throw new Error(`Could not load position chunk ${file}`);
    return response.json();
  }));
  const components = groups.flat();
  const boxes = components.map(([, templateIndex, x, y]) => {
    const template = templates[templateIndex];
    return [x, y, x + template.width - 1, y + template.height - 1];
  });
  const removed = new Set([...snapshot.removed, ...snapshot.dynamic.keys()]);
  const bounds = manifest.bounds;
  const markers = manifest.markers;
  const squares = [
    markers.whiteQueenStart,
    ...(markers.registerSquares ?? []),
    ...(markers.inputSquares ?? []),
  ]
    .filter(Boolean)
    .map((square) => square.join(","))
    .join("|");
  const rays = Object.values(manifest.registerRays)
    .flat()
    .map(([x, y, dx, dy]) => `${x},${y}>${dx},${dy}`)
    .join("|");
  const clock = manifest.fiftyMoveRule ? `${snapshot.halfmoves}/100` : "";
  const parts = [[clock, `Squares:${squares}`, `Rays:${rays}`, ""].join(" ")];
  let batch = [];
  let count = 0;
  let hasBatch = false;
  function flush() {
    if (!batch.length) return;
    parts.push((hasBatch ? "|" : "") + batch.join("|"));
    batch = [];
    hasBatch = true;
  }
  function append(x, y, code) {
    if (++count >= COPY_PIECE_LIMIT) throw new Error("The position is too large to copy.");
    batch.push(`${code}${x},${y}`);
    if (batch.length === BATCH_SIZE) flush();
  }
  function appendStatic(x, y, code) {
    if (x < bounds.minX || x > bounds.maxX || y < bounds.minY || y > bounds.maxY) return;
    if (removed.size && removed.has(`${x},${y}`)) return;
    append(x, y, code);
  }
  // Joined transition components share a one-square pawn seam. Track only
  // component boundary pawns, keeping the millions of generated pipe pieces
  // out of this index while emitting each physical seam pawn exactly once.
  const boundaryPawns = new Map();
  for (const [, templateIndex, x, y] of components) {
    for (const [pieceX, pieceY, code, boundaryPawn] of templates[templateIndex].pieces) {
      if (boundaryPawn) {
        const key = `${x + pieceX},${y + pieceY}`;
        if (boundaryPawns.has(key)) {
          if (boundaryPawns.get(key) !== code) throw new Error(`Conflicting boundary pawns at ${key}.`);
          continue;
        }
        boundaryPawns.set(key, code);
      }
      appendStatic(x + pieceX, y + pieceY, code);
    }
  }
  for (const line of manifest.lines) {
    const template = templates[line[0]];
    const range = lineBoxRange(line, bounds.minX - template.width, bounds.minY - template.height,
      bounds.maxX + template.width, bounds.maxY + template.height);
    if (!range) continue;
    const blocked = [];
    for (const [minX, minY, maxX, maxY] of boxes) {
      const interval = lineBoxRange(line, minX, minY, maxX, maxY);
      if (interval && interval[1] >= range[0] && interval[0] <= range[1]) blocked.push(interval);
    }
    blocked.sort((a, b) => a[0] - b[0]);
    function emitRange(first, last) {
      for (let distance = first; distance <= last; distance += 1) {
        const x = line[1] + distance * line[3] - line[6];
        const y = line[2] + distance * line[4] - line[7];
        for (const [pieceX, pieceY, code] of template.pieces) appendStatic(x + pieceX, y + pieceY, code);
      }
    }
    let next = range[0];
    // Advancing next coalesces overlapping/adjacent intervals without allocating
    // another array, and skips even very long occupied sections in one step.
    for (const [first, last] of blocked) {
      emitRange(next, Math.min(first - 1, range[1]));
      next = Math.max(next, last + 1);
      if (next > range[1]) break;
    }
    emitRange(next, range[1]);
  }
  // Moved pieces can be arbitrarily far outside the original machine bounds.
  for (const [key, piece] of snapshot.dynamic) {
    const code = PIECE_CODES[piece];
    if (!code) throw new Error(`Cannot export piece ${piece}.`);
    const [x, y] = key.split(",").map(Number);
    append(x, y, code);
  }
  flush();
  if (moves !== null) {
    parts.push(" ");
    for (let start = 0; start < moves.length; start += BATCH_SIZE) {
      const batch = moves.slice(start, start + BATCH_SIZE)
        .map(([from, to]) => `${from[0]},${from[1]}>${to[0]},${to[1]}`);
      parts.push((start ? "|" : "") + batch.join("|"));
    }
  }
  return parts;
}

export async function positionClipboardText(store, snapshot) {
  return (await positionClipboardParts(store, snapshot)).join("");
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
