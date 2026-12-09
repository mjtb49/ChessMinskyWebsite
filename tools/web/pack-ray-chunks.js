import {createHash} from "node:crypto";
import {packManifestTable} from "./pack-viewer-manifest.js";

// Each envelope contains the origins of every instance of one template in
// the chunk. The browser applies the current template's material or masking
// rectangle. Reordering or overlapping the placements cannot narrow it.
export function placementOriginBounds(records) {
  const bounds = new Map();
  for (const [,id,x,y] of records) {
    const box = bounds.get(id);
    if (!box) bounds.set(id,[id,x,y,x,y]);
    else {
      box[1] = Math.min(box[1],x);
      box[2] = Math.min(box[2],y);
      box[3] = Math.max(box[3],x);
      box[4] = Math.max(box[4],y);
    }
  }
  return [...bounds.values()];
}

export function packRayChunkIndex(manifest, bounds) {
  const keys = Object.keys(manifest.chunks).sort();
  const sha = text => createHash("sha256").update(text).digest("hex");
  const geometry = sha(JSON.stringify(keys.map(key => [key,manifest.chunks[key].placementHash])));
  const rows = keys.flatMap((key,i) => bounds.get(key).map(box => [i,...box]));
  const body = JSON.stringify(["ray-chunks/1",manifest.id,geometry,packManifestTable(rows,6)]);
  return {file:"ray-chunks-"+sha(body)+".json",body};
}
