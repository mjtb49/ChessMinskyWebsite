import {createCustomPosition} from "../../../viewer/custom-position.js";
import {PositionStore} from "../../../chess/position-store.js";
import {captureBranchPoints,runCaptureBranch} from "./march-capture-branch.js";

async function prepareBase(position,record){
  if(position.stockMachine==="small-black-io"){
    const {stockBlackSacrificeStore}=await import("./march-sacrifice-games.js");
    return captureBranchPoints(await stockBlackSacrificeStore(),position,record);
  }
  if(position.stockMachine==="small-dec"){
    const {stockGateStore}=await import("./march-gate-witness.js");
    const {gateCapturePoints}=await import("./march-gate-captures.js");
    return gateCapturePoints(await stockGateStore(),position,record);
  }
  const response=await fetch("../../../data/builder-pieces.json");
  if(!response.ok)throw Error("Could not load construction pieces.");
  const built=await createCustomPosition(position.definition,"victory-march-probe",await response.json());
  return captureBranchPoints(new PositionStore(built.manifest,built.templates,"",built.chunks),position,record);
}

self.onmessage=async({data:{position,record,point}})=>{
  try{
    const base=await prepareBase(position,record);
    if(!point){
      const breach=base.points.find(p=>base.moves[p-1].stage==="breach-wall")??base.points[0];
      self.postMessage({points:base.points.flatMap(ply=>ply===breach?[{ply},{ply,chain:true}]:[{ply}])});
      return;
    }
    if(!base.points.includes(point.ply))throw Error("The base game no longer has this capture point.");
    const trial=await runCaptureBranch(base.game,record,point.ply,{chain:point.chain===true});
    const changed=point.outcome && (trial.outcome!==point.outcome||trial.moves.length!==point.plies||trial.simulated!==point.registers);
    const moves=[...record.moves.slice(0,point.ply-record.prefix),...trial.moves];
    const branch={...record,...trial,moves,activationPly:trial.activations[0]?.ply??null,synthetic:true};
    if(changed)branch.detail=`The published run ended with “${point.outcome}” after ${point.plies} continuation plies (${point.registers} simulated captures). This live run ended with “${trial.outcome}” after ${trial.moves.length} plies (${trial.simulated} simulated captures). ${trial.detail}`;
    if(!trial.milestone)delete branch.milestone;
    if(!trial.invariantFailure)delete branch.invariantFailure;
    self.postMessage({branch});
  }catch(error){self.postMessage({error:error.message});}
};
