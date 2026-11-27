import {expandMarchGames} from "../march-game-library.js";
import {currentMarchGames} from "../games/march-current-games.js";
import {PositionStore} from "../../../chess/position-store.js";

export function expandMarchSacrifices(standard,wire,update){
  const reference=expandMarchGames(wire),data=update?currentMarchGames(reference,update):reference;
  if(data.standardRuntime!==standard.runtime.sha256)throw Error("The register sacrifices use a different physical source.");
  const games=data.games.map(record=>{
    if(!record.base)return {...record,moves:record.moves.map(m=>m.role==="Register shuttle"?
      {...m,role:"Black wait",reason:"An original Black register shuttles between its two recorded waiting squares."}:m)};
    const base=standard.games.find(g=>g.id===record.base),n=record.startPly-record.prefix;
    if(!base||record.prefix!==base.prefix||record.position!==base.position||n<0||n>base.moves.length)
      throw Error("The register sacrifice has no matching physical prefix.");
    return {...record,moves:[...base.moves.slice(0,n),...record.moves]};
  });
  return {positions:{...standard.positions,...data.positions},games};
}

export async function stockBlackSacrificeStore(){
  const path="../../../data/positions/small-black-io";
  const load=async name=>{
    const response=await fetch(new URL(name,import.meta.url));
    if(!response.ok)throw Error("Could not load the original Small BLACK I/O board.");
    return response.json();
  };
  const [manifest,{templates}]=await Promise.all([load(path+"/manifest.json"),load("../../../data/templates.json")]);
  return new PositionStore(manifest,templates,new URL(path,import.meta.url).href);
}

export function sacrificeReviewLibrary(standard,wire,update){
  const library=expandMarchSacrifices(standard,wire,update);
  let stock;
  return {...library,async preparedReplay(record){
    if(record.position!=="small-black-io")return null;
    return {store:await(stock??=stockBlackSacrificeStore().catch(e=>{stock=null;throw e;}))};
  }};
}
