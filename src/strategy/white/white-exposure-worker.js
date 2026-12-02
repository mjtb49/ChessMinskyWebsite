import {readPublishedExposure} from "./exposure-asset.js";

if(typeof WorkerGlobalScope!=="undefined" && self instanceof WorkerGlobalScope)
  self.onmessage=async({data})=>{
    try {
      // The Pages build supplies the index for this worker's classifier.
      // Source checkouts and edited geometries compute their own chains.
      const assets = typeof PUBLISHED_EXPOSURES === "undefined" ? null : PUBLISHED_EXPOSURES;
      const published = await readPublishedExposure(data, assets).catch(() => null);
      if (published) self.postMessage(published);
      else {
        const {originalExposureForPlay} = await import("./exposed-squares.js");
        self.postMessage(originalExposureForPlay(data));
      }
    }
    catch(error){self.postMessage({error:error.message});}
  };
