import {componentName} from "../../../ui/component-names.js";
import {releaseInteriorLabel} from "../../../ui/interior-area-view.js";
import {prepareWorkerReplay} from "../march-replay-worker-client.js";
import {expandExitSeeds} from "./march-exit-seeds.js";

function fixtureTitle(row){
  const setup=row.id.split(":").find(field=>field.startsWith("release-"));
  const release=setup?.replace(/^release-/,"Release ").replaceAll("-"," ")??row.id;
  const scope=releaseInteriorLabel(row.scope??"before-capture",{source:row.source});
  const endpoint=row.id.endsWith(":first-non-state-queen-move")?"queen moved":"queen gained a move";
  return [componentName(row.source),scope,release,endpoint].join(" · ");
}

export function firstExitLibrary(wire){
  const data=expandExitSeeds(wire);
  const positions=data.positions.map(definition=>({definition}));
  const games=data.cases.map(row=>({
    id:row.id,title:fixtureTitle(row),
    row,position:data.starts[row.start][0],prefix:0,activationPly:1,moves:[],activations:[],outcome:row.outcome,
    detail:row.reason??(row.outcome==="White captured the king"?"White captured the king before a native departure.":"A native queen physically passed the opening on White turn "+row.white+"."),
    conditional:"The original release prefix is reconstructed on its assembled fixture. Playback starts at the first physical native-queen move."
  }));
  return {positions,games,preparedReplay(record,signal){
    const row=record.row,[board,marker,removed,dynamic]=data.starts[row.start];
    const seed={row,marker,removed,dynamic,prefix:row.prefix.map(i=>data.plies[i])};
    return prepareWorkerReplay(new URL("./march-first-exit-worker.js",import.meta.url),
      {seed,definition:positions[board].definition,limit:data.whiteTurnLimit},record,signal);
  }};
}
