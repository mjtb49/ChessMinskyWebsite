import { positionClipboardParts } from "./position-export.js";

self.onmessage = async ({ data }) => {
  try {
    const parts = await positionClipboardParts(data, data.snapshot, data.moves);
    self.postMessage({ blob: new Blob(parts, { type: "text/plain" }) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
