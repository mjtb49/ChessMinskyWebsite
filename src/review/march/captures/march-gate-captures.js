import {machineSnapshot} from "../../../playback/abstract-machine.js";
import {captureBranchPoints} from "./march-capture-branch.js";
import {conditionalGateId,prepareMarchGateWitness} from "./march-gate-witness.js";
import {transitionInterior} from "../../../march/victory-march.js";

export async function gateCapturePoints(store,position,record){
  const markers=store.manifest.markers;
  for(const at of markers.registerQueens)if(await store.staticPieceAt(...at)!=="queensB")
    throw Error("A marked register queen is missing from the Small JZDEC starting board.");
  if(record.id!==conditionalGateId)return captureBranchPoints(store,position,record);
  const {game}=await prepareMarchGateWitness(store,record),points=[];
  // This fixture begins with two visitors already placed. Its actual
  // move history starts there and the receiving wall first activates later.
  const history=[];
  for(const [i,m] of game.history.entries()){
    history.push(m);
    if(i+1<record.activationPly || m.piece!=="queensW")continue;
    const [state,...registers]=machineSnapshot(store.manifest,history).positions;
    if(state?.join()===m.to.join())continue;
    if(transitionInterior(store,m.to))break;
    if(registers.some(Boolean))points.push(i+1);
  }
  return {game,moves:record.moves,points};
}
