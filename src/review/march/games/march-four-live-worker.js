import {createCustomPosition} from "../../../viewer/custom-position.js";
import {PositionStore} from "../../../chess/position-store.js";
import {playFourStateSeed} from "./march-four-live.js";

self.onmessage=async({data:{position,seed}})=>{
  try{
    const response=await fetch("../../../data/builder-pieces.json");
    if(!response.ok)throw Error("Could not load construction pieces.");
    const built=await createCustomPosition(position.definition,seed.position,await response.json());
    const store=new PositionStore(built.manifest,built.templates,"",built.chunks);
    const branch=await playFourStateSeed(store,position,seed);
    self.postMessage({branch});
  }catch(error){self.postMessage({error:error.message});}
};
