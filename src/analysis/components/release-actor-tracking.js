const key=point=>point.join(",");
const same=(a,b)=>a&&b&&(a.length===2&&b.length===2&&a[0]===b[0]&&a[1]===b[1]||key(a)===key(b));

// Replay the history once for all protected identities. Per-square sets also
// preserve conservative behavior for an invalid setup assigning two original
// actors the same location. A replacement never inherits a captured identity.
export function trackReleaseInvariantActors(actors,starts,history=[],{onMove=null,historyOffset=null}={}) {
  const get=id=>starts instanceof Map?starts.get(id):starts[id],locations=new Map();
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  const add=state=>{
    if(!state.at)return;
    const at=key(state.at);if(!locations.has(at))locations.set(at,new Set());locations.get(at).add(state);
    const [x,y]=state.at;
    // Both local and world histories can contain many unrelated moves.
    // Use ordered comparisons so exact BigInt coordinates work too.
    if(x<minX)minX=x;
    if(x>maxX)maxX=x;
    if(y<minY)minY=y;
    if(y>maxY)maxY=y;
  };
  const remove=state=>{const at=key(state.at),entries=locations.get(at);entries.delete(state);if(!entries.size)locations.delete(at);};
  const states=actors.map(actor=>{const at=get(actor.id),state={actor,at:at?[...at]:null,captured:false,
    moved:Boolean(actor.initiallyImmobile&&at&&!same(at,actor.origin))};add(state);return state;});
  // Assembled histories use world coordinates. Most of their moves never
  // touch these identities. The bounds grow whenever a tracked actor moves,
  // including when it leaves the template and later returns or is captured.
  const locate=historyOffset?at=>{
    if(!at)return;
    const x=at[0]-historyOffset[0],y=at[1]-historyOffset[1];
    if(x>=minX&&x<=maxX&&y>=minY&&y<=maxY)return locations.get(x+","+y);
  }:at=>at&&at[0]>=minX&&at[0]<=maxX&&at[1]>=minY&&at[1]<=maxY?locations.get(key(at)):undefined;
  const local=at=>[at[0]-historyOffset[0],at[1]-historyOffset[1]];
  for(let index=0;index<history.length&&locations.size;index++){
    const row=history[index],from=locate(row.from),to=locate(row.to);
    if(!from&&!to)continue;
    const move=from&&historyOffset&&row.to?{...row,from:local(row.from),to:local(row.to)}:row;
    const moving=from?[...from].filter(state=>state.actor.piece===move.piece):[];
    if(to)for(const state of [...to])if(state.actor.piece===move.captured&&!moving.includes(state)){
      remove(state);state.at=null;state.captured=true;
    }
    for(const state of moving){
      onMove?.(state,move,index);
      const squares=state.actor.rookShuffle?.squares;
      if(squares&&(!squares.some(at=>same(at,move.from))||!squares.some(at=>same(at,move.to))))
        state.forbiddenRookMove??={from:[...move.from],to:[...move.to],piece:move.piece,captured:move.captured??null};
      remove(state);state.at=[...move.to];state.moved=true;add(state);
    }
  }
  return states;
}
