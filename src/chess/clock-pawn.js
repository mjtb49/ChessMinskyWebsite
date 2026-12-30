// Version-3 bundled positions predate the explicit marker.
const bundledClockPawns={"small-inc":[246,196],"small-dec":[378,218],"small-black-io":[202,167],
  "small-white-io":[246,196],collatz:[3370,1473],universal:[111302,43075],"game-simulator":[143378,65669]};

export function clockPawnStart(manifest){
  if(manifest.fiftyMoveRule===false)return null;
  return manifest.markers && Object.hasOwn(manifest.markers,"clockPawnStart")?manifest.markers.clockPawnStart:bundledClockPawns[manifest.id]??null;
}

function afterMove(target,move){
  if(!target || target.captured)return target;
  const [x,y]=target.position;
  if(move.captured && move.to?.[0]===x && move.to[1]===y)return {position:target.position,captured:true};
  if(move.from?.[0]!==x || move.from[1]!==y)return target;
  return move.piece==="pawnsW"?{position:[...move.to],captured:false}:null;
}

function copyTarget(target){
  return target && {position:[...target.position],captured:target.captured};
}

export function clockPawnTarget(manifest,history=[]){
  const start=clockPawnStart(manifest);
  if(!start)return null;
  let target={position:[...start],captured:false};
  for(const move of history){
    target=afterMove(target,move);
    if(!target || target.captured)break;
  }
  return copyTarget(target);
}

const histories=new WeakMap();
const interval=128;

// A strategy fork owns a copy of the physical prefix. Seed only its
// last known checkpoint, never the source's later moves or live cache.
export function forkClockPawnHistory(history,prefix) {
  const saved=histories.get(history);
  if(!saved || prefix.length<interval)return;
  for(let i=prefix.length-prefix.length%interval;i>0;i-=interval){
    const tail=prefix[i-1];
    if(!saved.checkpoints.has(tail))continue;
    histories.set(prefix,{x:saved.x,y:saved.y,checkpoints:new WeakMap([[tail,saved.checkpoints.get(tail)]])});
    break;
  }
}

// Only cache physical histories. A move at a checkpoint identifies its
// retained prefix after Undo. Arbitrary review iterables use clockPawnTarget.
export function gameClockPawnTarget(game,end){
  const start=clockPawnStart(game.store.manifest);
  if(!start)return null;
  const history=game.history;
  end??=history.length;
  if(!Number.isSafeInteger(end) || end<0 || end>history.length)throw new RangeError("Invalid clock pawn history length.");
  let saved=histories.get(history);
  if(!saved || saved.x!==start[0] || saved.y!==start[1]){
    saved={x:start[0],y:start[1],checkpoints:new WeakMap()};
    histories.set(history,saved);
  }
  let index=end-end%interval;
  while(index && !saved.checkpoints.has(history[index-1]))index-=interval;
  let target=index?saved.checkpoints.get(history[index-1]):{position:start,captured:false};
  for(;index<end;index++){
    const move=history[index];
    target=afterMove(target,move);
    if((index+1)%interval===0)saved.checkpoints.set(move,target);
  }
  return copyTarget(target);
}

function livePosition(target){
  return target&&!target.captured?target.position:null;
}

export function clockPawnPosition(manifest,history=[]){
  return livePosition(clockPawnTarget(manifest,history));
}

export function gameClockPawnPosition(game,end){
  return livePosition(gameClockPawnTarget(game,end));
}
