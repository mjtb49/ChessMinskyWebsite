import {createHash} from "node:crypto";

// Identical physical histories may share a synthetic trial only when the
// starting setup and the set/order of subsequent Black waits also match.
export function capturePrefixHash(position,record,stockGate=false){
  const hash=createHash("sha256").update(JSON.stringify(position.definition));
  if(stockGate)hash.update("stock-small-dec/"+record.id);
  else if(position.stockMachine)hash.update("stock/"+position.stockMachine);
  const shuttles=record.moves.filter(m=>["Gate bishop","HALT king","Black wait"].includes(m.role)&&!m.captured)
    .map(m=>JSON.stringify([m.from,m.to,m.piece]));
  return hash.update(JSON.stringify([...new Set(shuttles)]));
}

export function addCapturePly(hash,move){
  return hash.update(JSON.stringify([move.from,move.to,move.piece,move.captured??null]));
}
