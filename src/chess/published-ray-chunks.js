import {digestText, placementDigest} from "./placement-digest.js";
import {expandManifestTable} from "./viewer-manifest.js";

const indexes = new WeakMap();
async function loadIndex(store) {
  const {manifest} = store;
  const hash = /^ray-chunks-([a-f0-9]{64})\.json$/.exec(manifest.rayChunkIndex)?.[1];
  if (!hash || !globalThis.crypto?.subtle) return null;
  const response = await fetch(store.baseUrl + "/" + manifest.rayChunkIndex);
  if (!response.ok) return null;
  const text = await response.text();
  if (await digestText(text) !== hash) return null;
  const [format,id,geometry,table] = JSON.parse(text);
  const keys = Object.keys(manifest.chunks).sort();
  const identity = keys.map(key => [key,manifest.chunks[key].placementHash]);
  if (format !== "ray-chunks/1" || id !== manifest.id || await placementDigest(identity) !== geometry) return null;
  const groups = new Map();
  for (const [i,t,x,y,u,v] of expandManifestTable(table,6)) {
    const key = keys[i];
    if (!key || !store.templates[t] || ![x,y,u,v].every(Number.isSafeInteger) || x>u || y>v) return null;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push([t,x,y,u,v]);
  }
  return groups;
}

export async function publishedRayChunkKeys(store,keys,from,direction,distance,withPipes,rayBoxRange) {
  if (store.chunks || !store.manifest.rayChunkIndex) return keys;
  if (!indexes.has(store)) indexes.set(store,loadIndex(store).catch(() => null));
  const groups = await indexes.get(store);
  if (!groups) return keys;
  const pad = store.lineReach;
  return keys.filter(key => {
    const boxes = groups.get(key);
    if (!boxes) return true;
    for (const [id,x,y,u,v] of boxes) {
      const t = store.templates[id];
      let left, bottom, right, top;
      if (withPipes) {
        // A rectangle can mask a displaced pipe piece even on an empty
        // edge of a template. Include every possible generating anchor.
        left=x-pad; bottom=y-pad; right=u+(t.width-1)+pad; top=v+(t.height-1)+pad;
      } else {
        const material = store.templateOccupiedBounds(id);
        if (material.left>material.right) continue;
        left=x+material.left; bottom=y+material.bottom; right=u+material.right; top=v+material.top;
      }
      if (![left,bottom,right,top,left-from[0],right-from[0],bottom-from[1],top-from[1]].every(Number.isSafeInteger)
          || rayBoxRange(from,direction,0,distance,left,bottom,right,top)) return true;
    }
    return false;
  });
}
