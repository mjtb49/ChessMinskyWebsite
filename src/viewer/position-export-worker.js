import { positionClipboardParts } from "./position-export.js";
import { expandViewerTemplate } from "../chess/template-rows.js";

self.onmessage = async ({ data }) => {
  try {
    data.templates = data.templates.map(template => template.bands || template.rows ? expandViewerTemplate(template) : template);
    const parts = await positionClipboardParts(data, data.snapshot, data.moves);
    self.postMessage({ blob: new Blob(parts, { type: "text/plain" }) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
