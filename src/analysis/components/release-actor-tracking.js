const key=point=>point.length===2?point[0]+","+point[1]:point.join(",");
const same=(a,b)=>a&&b&&(a.length===2&&b.length===2&&a[0]===b[0]&&a[1]===b[1]||key(a)===key(b));

// The assembled planner reuses its private, translated main-line prefix.
// Compose only quiet moves in reverse. The invariant tracker follows each
// matching piece independently, even for overlapping setup assignments.
// A normal identity query instead stops at the first wrong departure.
const prefixes=new WeakMap();
const point=at=>Array.isArray(at)&&at.length===2&&Number.isSafeInteger(at[0])&&Number.isSafeInteger(at[1]);
export function indexReleasePrefix(rows,repeated=false){
  // A single short request costs less to replay than to index. A repeated
  // request can reuse the index for the rest of the local release.
  if(!rows||rows.length<(repeated?2048:8192)||prefixes.get(rows[0])?.source===rows)return;
  const positions=new Map(),matching=new Map(),starts=new Map(),pawns=[];
  for(let i=rows.length-1;i>=0;i--){
    const move=rows[i],{from,to,piece}=move;
    if(move.pass||move.deploy||move.captured||!point(from)||!point(to)||
        !(piece==="queensW"||piece==="queensB"||piece==="pawnsW"||piece==="bishopsB"))return;
    Object.freeze(from);Object.freeze(to);Object.freeze(move);
    const start=key(from),end=key(to),next=positions.get(end);
    // First touch tells us the setup occupant. Arrivals are always quiet.
    starts.set(end,null);starts.set(start,piece);
    if(piece==="pawnsW")pawns.push(move);
    positions.set(start,{piece,at:!next?to:next.piece===piece?next.at:null});
    if(!matching.has(piece))matching.set(piece,new Map());
    const path=matching.get(piece);
    path.set(start,path.get(end)??to);
  }
  const refs=rows.slice();
  prefixes.set(refs[0],{source:rows,refs,index:Object.freeze({
    length:refs.length,pawns:Object.freeze(pawns.reverse()),
    initial:square=>starts.get(square),
    match:(at,piece)=>matching.get(piece)?.get(key(at)),
    follow(at,piece){
      const step=positions.get(key(at));
      return !step?at:step.piece===piece?step.at:null;
    },
  })});
}
export function releasePrefix(history){
  if(history.length<2048)return null;
  const saved=prefixes.get(history[0]);
  if(!saved||saved.refs.length>history.length)return null;
  // Speculative histories, Undo and edited branches can share the endpoints.
  const refs=saved.refs;
  for(let i=0;i<refs.length;i++)if(history[i]!==refs[i])return null;
  return saved.index;
}

export function releaseActorAt(origin,piece,history){
  const prefix=point(origin)&&releasePrefix(history);
  let at=prefix?prefix.follow(origin,piece):origin;
  for(const move of prefix?history.slice(prefix.length):history){
    if(!at)break;
    if(move.from&&at[0]===move.from[0]&&at[1]===move.from[1])at=move.piece===piece?move.to:null;
    else if(move.captured&&move.to&&at[0]===move.to[0]&&at[1]===move.to[1])at=null;
  }
  return at;
}

// Replay the history once for all protected identities. Per-square sets also
// preserve conservative behavior for an invalid setup assigning two original
// actors the same location. A replacement never inherits a captured identity.
export function trackReleaseInvariantActors(actors,starts,history=[],{onMove=null,historyOffset=null,historyStart=0}={}) {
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
  const prefix=onMove||historyOffset||historyStart||actors.some(actor=>actor.rookShuffle)?null:releasePrefix(history);
  const states=actors.map(actor=>{
    const start=get(actor.id),moved=start&&prefix?.match(start,actor.piece),at=moved??start;
    const state={actor,at:at?[...at]:null,captured:false,
      moved:Boolean(moved||actor.initiallyImmobile&&start&&!same(start,actor.origin))};
    add(state);return state;
  });
  // Assembled histories use world coordinates. Most of their moves never
  // touch these identities. The bounds grow whenever a tracked actor moves,
  // including when it leaves the template and later returns or is captured.
  const locate=historyOffset?at=>{
    if(!at)return;
    const x=at[0]-historyOffset[0],y=at[1]-historyOffset[1];
    if(x>=minX&&x<=maxX&&y>=minY&&y<=maxY)return locations.get(x+","+y);
  }:at=>at&&at[0]>=minX&&at[0]<=maxX&&at[1]>=minY&&at[1]<=maxY?locations.get(key(at)):undefined;
  const local=at=>[at[0]-historyOffset[0],at[1]-historyOffset[1]];
  const array=Array.isArray(history);
  for(let index=prefix?.length??historyStart;index<history.length&&locations.size;index++){
    const row=array?history[index]:history.at(index),from=locate(row.from),to=locate(row.to);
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
