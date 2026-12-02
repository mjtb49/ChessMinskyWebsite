import {loadReviewTemplates} from "../../component-templates.js";
import {SparseGame} from "../../../chess/game.js";
import {PositionStore} from "../../../chess/position-store.js";

export const gateWitnessTarget=[51,-1356];
export const conditionalGateId="small-dec-gate-interception";
// Conditional starting position on the complete stock board. Move two
// already released middle-wall queens to their arrival squares above the
// bottom wall, preserving the original White material count.
export async function gateWitnessArrival(store){
  const game=new SparseGame(store),parts=store.manifest.overview.components;
  const [,mx,my]=parts.find(([id])=>store.templates[id].source.endsWith("jzdec_state_middle.txt"));
  const [id,x,y]=parts.find(([i])=>store.templates[i].source.endsWith("jzdec_state_bottom.txt"));
  const pair=[[x+29,y+53],[x+29,y+54]];
  for(const [i,at] of pair.entries()){
    const origin=[mx+1+i,my+22];
    if(await game.pieceAt(...origin)!=="queensW" || await game.pieceAt(...at))throw Error("The conditional JZDEC arrival differs from the stock board.");
    game.removed.add(origin.join());game.dynamic.set(at.join(),"queensW");
  }
  return {game,pair,part:[null,id,x,y],roof:[x+29,y+51]};
}

const json=async path=>{
  const r=await fetch(new URL(path,import.meta.url));
  if(!r.ok)throw Error("Could not load the Small JZDEC gate witness.");
  return r.json();
};

export async function prepareMarchGateWitness(store,record){
  record??=await json("../../../data/march-gate-witness.json");
  const {readMarchReplay}=await import("../march-physical-replay.js");
  const {game}=await gateWitnessArrival(store),replay=await readMarchReplay(store,{mainline:[]},record,game);
  if(!record.synthetic)replay.target=gateWitnessTarget;
  return {store,record,replay,game};
}

export async function stockGateStore(){
  const [manifest,templates]=await Promise.all([json("../../../data/positions/small-dec/manifest.json"),loadReviewTemplates()]);
  return new PositionStore(manifest,templates,new URL("../../../data/positions/small-dec",import.meta.url).href);
}

export function gateRecords(manifest,record,stock){
  const definition={name:manifest.label,states:manifest.states.map(s=>({name:String(s[0]),instruction:s[6]})),
    fiftyMoveRule:manifest.fiftyMoveRule};
  return {positions:{[record.position]:{definition,mainline:stock.mainline,stockMachine:"small-dec"}},games:[record,stock.record]};
}

export async function loadMarchGateWitness(){
  const [store,record,stock]=await Promise.all([stockGateStore(),json("../../../data/march-gate-witness.json"),json("../../../data/march-stock-gate.json")]);
  let original;
  return {...gateRecords(store.manifest,record,stock),preparedReplay:async game=>{
    if(game.id!==record.id)return {store};
    if(game.synthetic)return prepareMarchGateWitness(store,game);
    return original??=prepareMarchGateWitness(store,record);
  }};
}
