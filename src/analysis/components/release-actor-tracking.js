const key=point=>point.join(",");
const same=(a,b)=>a&&b&&(a.length===2&&b.length===2&&a[0]===b[0]&&a[1]===b[1]||key(a)===key(b));

// Replay the history once for all protected identities. Per-square sets also
// preserve conservative behavior for an invalid setup assigning two original
// actors the same location. A replacement never inherits a captured identity.
export function trackReleaseInvariantActors(actors,starts,history=[],{onMove=null}={}) {
  const get=id=>starts instanceof Map?starts.get(id):starts[id],locations=new Map();
  const add=state=>{if(!state.at)return;const at=key(state.at);if(!locations.has(at))locations.set(at,new Set());locations.get(at).add(state);};
  const remove=state=>{const at=key(state.at),entries=locations.get(at);entries.delete(state);if(!entries.size)locations.delete(at);};
  const states=actors.map(actor=>{const at=get(actor.id),state={actor,at:at?[...at]:null,captured:false,
    moved:Boolean(actor.initiallyImmobile&&at&&!same(at,actor.origin))};add(state);return state;});
  for(const [index,move]of history.entries()){
    const from=move.from?locations.get(key(move.from)):null,to=move.to?locations.get(key(move.to)):null;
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
