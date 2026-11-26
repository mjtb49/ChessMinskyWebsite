import {createCustomPosition} from "../../../viewer/custom-position.js";
import {replayFirstExit} from "./march-first-exit-replay.js";

self.onmessage=async({data:{seed,definition,limit}})=>{
  try{
    const pieces=await fetch("../../../data/builder-pieces.json");
    if(!pieces.ok)throw Error("Could not load the construction templates.");
    const built=await createCustomPosition(definition,"release-escape",await pieces.json());
    const replay=await replayFirstExit(built,seed,limit);
    built.manifest.markers.whiteQueenStart=seed.marker;
    // The receiving PositionStore builds its own occupancy indexes lazily.
    for(const template of built.templates)delete template.pieceMap;
    self.postMessage({built,replay});
  }catch(e){self.postMessage({error:e.message});}
};
