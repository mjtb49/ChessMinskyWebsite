export function startExportWorker(store, snapshot, signal, moves) {
  if (signal?.aborted) throw new DOMException("Copy cancelled", "AbortError");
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

    try {
      worker.postMessage({
        manifest: store.manifest,
        chunks: store.chunks,
        templates: store.packedTemplates ?? store.templates.map(({width, height, pieces}) => ({width, height, pieces})),
        baseUrl: new URL(store.baseUrl, globalThis.location?.href ?? import.meta.url).href,
        snapshot,
        moves,
      });
    } catch (error) { finish(error); }
  });
}
