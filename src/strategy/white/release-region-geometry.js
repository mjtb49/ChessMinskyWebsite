import {originalDeviationRegions} from "../../analysis/components/black-deviation-regions.js";
import {exposureDigest} from "./exposure-asset.js";

// These fields determine the original region partition. The moving state
// queen, occupancy overrides and the release history are separate inputs.
export function releaseGeometryKey(template) {
  return JSON.stringify([template.source,template.width,template.height,template.flags??null,
    template.gateBishopGroups??null,template.pieces]);
}

export function portableReleaseRegions(regions) {
  const {bounds,entryRays,interiorAreas,runs}=regions;
  return {bounds,entryRays,interiorAreas,runs};
}

const prepared=new WeakMap();
async function prepare(template) {
  const assets=typeof PUBLISHED_RELEASE_REGIONS==="undefined"?null:PUBLISHED_RELEASE_REGIONS;
  if(assets&&globalThis.crypto?.subtle){
    try {
      const digest=assets[await exposureDigest(new TextEncoder().encode(releaseGeometryKey(template)))];
      if(digest){
        const response=await fetch(new URL("../../data/release-regions/"+digest+".json",import.meta.url));
        if(response.ok){
          const bytes=await response.arrayBuffer();
          if(await exposureDigest(bytes)===digest)return JSON.parse(new TextDecoder().decode(bytes));
        }
      }
    }catch{ /* Compute from the supplied board when the published file is unavailable. */ }
  }
  return portableReleaseRegions(originalDeviationRegions(template));
}

export function releaseRegionsForTemplate(template) {
  if(!prepared.has(template))prepared.set(template,prepare(template).catch(error=>{
    prepared.delete(template);
    throw error;
  }));
  return prepared.get(template);
}
