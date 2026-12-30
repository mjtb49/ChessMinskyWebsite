import {createHash} from "node:crypto";
import {minimumIndexedPlacements} from "../../src/march/victory-march-confinement.js";
import {packManifestTable} from "./pack-viewer-manifest.js";

// Both viewers need the same verifiable geometry. Keep this streaming so
// exporting a large preset never has to retain all its placements at once.
export function createPlacementIndex(manifest) {
  const count=Object.values(manifest.chunks).reduce((n,chunk)=>n+chunk.components,0);
  if(count<minimumIndexedPlacements)return null;
  const bounds=new Map(),short=new Map();
  manifest.placementEncoding="placement-runs/1";
  return {
    add(key,placements,runs) {
      manifest.chunks[key].placementHash=createHash("sha256").update(JSON.stringify(runs)).digest("hex");
      bounds.set(key,placementOriginBounds(placements));
      if(runs.length===1)short.set(key,runs[0]);
    },
    finish() {
      const index=packRayChunkIndex(manifest,bounds,short);
      manifest.rayChunkIndex=index.file;
      return index;
    },
  };
}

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

export function packRayChunkIndex(manifest, bounds, short) {
  const keys = Object.keys(manifest.chunks).sort();
  const sha = text => createHash("sha256").update(text).digest("hex");
  const geometry = sha(JSON.stringify(keys.map(key => [key,manifest.chunks[key].placementHash])));
  const rows = keys.flatMap((key,i) => bounds.get(key).map(box => [i,...box]));
  // A perimeter wall can span many chunks of just one repeated placement.
  // Include those runs in the lazy index to avoid a request per strip.
  const table = ["ray-chunks/1",manifest.id,geometry,packManifestTable(rows,6)];
  if(short?.size)table.push(keys.flatMap((key,i)=>short.has(key)?[[i,short.get(key)]]:[]));
  const body = JSON.stringify(table);
  return {file:"ray-chunks-"+sha(body)+".json",body};
}
