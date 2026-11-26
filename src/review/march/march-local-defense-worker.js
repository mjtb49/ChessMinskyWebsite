import {createCustomPosition} from "../../viewer/custom-position.js";
import {PositionStore} from "../../chess/position-store.js";
import {localReviewBranch,localReviewChoices,localReviewNextPosition} from "./march-local-defense-review.js";

self.onmessage=async({data:{position,record,choice,action}})=>{
  try{
    const pieces=await fetch("../../data/builder-pieces.json");
    if(!pieces.ok)throw Error("Could not load construction pieces.");
    const built=await createCustomPosition(position.definition,"local-defense",await pieces.json());
    const store=new PositionStore(built.manifest,built.templates,"",built.chunks);
    if(action==="nextChoices")self.postMessage(await localReviewNextPosition(store,position,record,choice));
    else self.postMessage(choice?{branch:await localReviewBranch(store,position,record,choice)}:{choices:await localReviewChoices(store,position,record)});
  }catch(error){self.postMessage({error:error.message});}
};
