import {createCustomPosition} from "../../../viewer/custom-position.js";
import {PositionStore} from "../../../chess/position-store.js";
import {WhiteStrategy} from "../../../strategy/white/white-strategy.js";
import {replayOutsideEntry,verifyOutsideExit} from "./march-outside-replay.js";

self.onmessage=async({data:{definition,row}})=>{
  let strategy;
  try{
    const response=await fetch(new URL("../../../data/builder-pieces.json",import.meta.url));
    if(!response.ok)throw Error("Could not load the construction templates.");
    const built=await createCustomPosition(definition,"pair-activation",await response.json());
    const store=new PositionStore(built.manifest,built.templates,"",built.chunks);
    const placed=built.manifest.overview.components.find(([i,x,y])=>built.templates[i].source===row.source&&x===row.origin[0]&&y===row.origin[1]);
    if(!placed)throw Error("The receiving wall is missing from this construction.");
    const target=row.local.map((n,i)=>n+row.origin[i]);
    strategy=new WhiteStrategy(store);
    const [id,x,y]=placed;
    const replay=await replayOutsideEntry(store,strategy,[null,id,x,y],target);
    verifyOutsideExit(row,replay);
    for(const template of built.templates)delete template.pieceMap;
    self.postMessage({built,replay});
  }catch(e){self.postMessage({error:e.message});}finally{strategy?.dispose();}
};
