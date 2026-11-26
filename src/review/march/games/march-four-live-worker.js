import {createCustomPosition} from "../../../viewer/custom-position.js";
import {PositionStore} from "../../../chess/position-store.js";
import {playFourStateSeed,recordedFourStateVariation} from "./march-four-live.js";

self.onmessage=async({data:{position,seed}})=>{
  try{
    const response=await fetch("../../../data/builder-pieces.json");
    if(!response.ok)throw Error("Could not load construction pieces.");
    const built=await createCustomPosition(position.definition,seed.position,await response.json());
    const store=new PositionStore(built.manifest,built.templates,"",built.chunks);
    const branch=await playFourStateSeed(store,position,seed);
    let recorded,recordedError;
    if(seed.hasRecordedVariation){
      try{recorded=await recordedFourStateVariation(store,position,seed,branch);}
      catch(error){recordedError=error.message;}
    }
    self.postMessage({branch,...(recorded?{recorded}:{}),...(recordedError?{recordedError}:{})});
  }catch(error){self.postMessage({error:error.message});}
};
