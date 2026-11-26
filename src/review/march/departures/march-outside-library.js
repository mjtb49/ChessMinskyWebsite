import {componentName} from "../../../ui/component-names.js";
import {prepareWorkerReplay} from "../march-replay-worker-client.js";

export function outsideMarchLibrary(data){
  if(data.format!=="march-outside-entries/v1")throw Error("Unsupported outside activation collection.");
  const games=data.cases.map(row=>({
    id:row.id,row,position:row.position,title:`${componentName(row.source)} · ${row.position} · local (${row.local})`,
    prefix:0,activationPly:row.activationPly,moves:[],activations:[],outcome:"First native departure",
    detail:`A native queen crossed the hole on White turn ${row.white} after activation, on ply ${row.plies}.`,
    conditional:"Two visiting queens start above an intact receiving wall on the assembled board. Black shuttles the HALT king. All moves through the first native departure are played physically."
  }));
  return {positions:data.positions,games,preparedReplay(record,signal){
    return prepareWorkerReplay(new URL("./march-outside-worker.js",import.meta.url),
      {row:record.row,definition:data.positions[record.position].definition},record,signal);
  }};
}
