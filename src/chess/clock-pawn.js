// Version-3 bundled positions predate the explicit marker.
const bundledClockPawns={"small-inc":[246,196],"small-dec":[378,218],"small-black-io":[202,167],
  "small-white-io":[246,196],collatz:[3370,1473],universal:[111302,43075],"game-simulator":[143378,65669]};

export function clockPawnStart(manifest){
  if(manifest.fiftyMoveRule===false)return null;
  return manifest.markers && Object.hasOwn(manifest.markers,"clockPawnStart")?manifest.markers.clockPawnStart:bundledClockPawns[manifest.id]??null;
}

export function clockPawnTarget(manifest,history=[]){
  const start=clockPawnStart(manifest);
  if(!start)return null;
  let point=[...start];
  for(const move of history){
    if(move.to?.[0]===point[0] && move.to[1]===point[1] && move.captured)return {position:point,captured:true};
    if(move.from?.[0]!==point[0] || move.from[1]!==point[1])continue;
    if(move.piece!=="pawnsW")return null;
    point=[...move.to];
  }
  return {position:point,captured:false};
}

export function clockPawnPosition(manifest,history=[]){
  const target=clockPawnTarget(manifest,history);
  return target&&!target.captured?target.position:null;
}
