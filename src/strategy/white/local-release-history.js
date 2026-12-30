import {lockedPlaybackMove} from "../../chess/game.js";

const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
// Pack ordinary world coordinates without allocating two strings per ply.
// The signed square fits exactly in 52 bits. Keep the whole integer range
// for distant registers by using the ordinary key outside this square.
const half=2**25;
const key=([x,y])=>x>=-half&&x<half&&y>=-half&&y<half?x*(2*half)+y:x+","+y;
const validSquare=at=>Array.isArray(at)&&at.length===2&&Number.isSafeInteger(at[0])&&Number.isSafeInteger(at[1]);

// The site already checks the physical main line in the background.
// Give each original mover and each square it visits a small integer ID.
// A square visited by two different pieces has two different visit IDs.
// The foreground operation still verifies every recorded reference and
// chooses which excursions to remove for the actual adjoining region.
const prepared=new WeakMap();
function tracks(){
  return {refs:[],locations:new Map(),actors:[],movers:[],visits:[],size:0};
}

function extend(index,step){
  const from=key(step.from),to=key(step.to),{locations,actors}=index;
  if(locations.get(to))return false;
  let actor=locations.get(from);
  if(actor===undefined){
    const origin=index.size++;
    actor={piece:step.piece,id:actors.length,start:index.movers.length,from,origin,points:new Map([[from,origin]])};
    actors.push(actor);
  }
  if(!actor||actor.piece!==step.piece)return false;
  locations.set(from,null);locations.set(to,actor);
  let visit=actor.points.get(to);
  if(visit===undefined)actor.points.set(to,visit=index.size++);
  index.movers.push(actor.id);
  index.visits.push(visit);
  return true;
}

export function checkpointReleaseHistory(history,end=history.length){
  if(end<1024||end>history.length)return;
  let index=prepared.get(history);
  if(!index&&!lockedPlaybackMove(history[end-1]))return;
  if(!index || index.refs.length>end || index.refs.at(-1)!==history[index.refs.length-1]){
    index=tracks();prepared.set(history,index);
  }
  // Do not turn a single late background checkpoint into a long task.
  const limit=Math.min(end,index.refs.length+4096);
  for(let i=index.refs.length;i<limit;i++){
    const step=history[i];
    if(!lockedPlaybackMove(step)||step.captured||step.whiteResponse||step.deploy||step.pass||
        !validSquare(step.from)||!validSquare(step.to)||!extend(index,step))return;
    index.refs.push(step);
  }
}

// A release can need the same prefix again on several successive turns.
// Only reuse indices after verifying every move reference and every
// editable field used below. The translated result belongs to the caller.
function matchesPrefix(history,prior){
  if(history.length<prior.refs.length+2)return false;
  for(let i=0;i<prior.refs.length;i++)if(!Object.is(history[i],prior.refs[i]))return false;
  for(const [i,from,to,piece,side] of prior.editable){
    const m=history[i];
    if(!validSquare(m.from)||!validSquare(m.to)||!same(m.from,from)||!same(m.to,to)||
      m.piece!==piece||m.side!==side||m.captured||m.pass||m.deploy||m.whiteResponse)return false;
  }
  return true;
}

// A long playback revisits a small set of squares. Classify each distinct
// visit once so the linear identity check can stay on compact arrays.
function indexedVisits(index,inside,stateOrigin){
  if(!index||index.refs.length<2048||index.size*3>index.refs.length)return null;
  const local=new Uint8Array(index.size),previous=new Int32Array(index.actors.length);
  let queen=-1,limit=index.refs.length;
  for(const actor of index.actors){
    if(actor.piece==="queensW"){
      if(!stateOrigin||actor.from!==key(stateOrigin)){limit=actor.start;break;}
      queen=actor.id;
    }else if(actor.piece!=="pawnsW"&&actor.piece!=="queensB"&&actor.piece!=="bishopsB"){
      limit=actor.start;break;
    }
    previous[actor.id]=actor.origin;
    for(const [square,visit] of actor.points){
      if(typeof square==="string")local[visit]=+inside(square.split(",").map(Number));
      else{
        const x=Math.floor((square+half)/(2*half));
        local[visit]=+inside([x,square-x*(2*half)]);
      }
    }
  }
  return {local,previous,queen,limit};
}

// Remove closed exterior excursions from a quiet main-line prefix. Never
// erase a visit to the fixture or an adjoining placement, the two preceding
// plies, or a pawn move. In editable histories stop at first local contact.
// In recorded playback retain each visit separately and check all surviving
// actor identities in chronological order before accepting the reduction.
export async function localReleaseHistory(history,offset,bounds,setup,stateOrigin,{checkpoint,isCurrent=()=>true,cache,lookup}={}){
  const local=at=>at?at.map((n,i)=>n-offset[i]):null;
  const translate=m=>({from:local(m.from),to:local(m.to),piece:m.piece,captured:m.captured,side:m.side,pass:m.pass});
  const n=history.length;
  if(n<1024)return history.map(translate);
  async function translatedSuffix(start,result=[]){
    for(let i=start;i<n;i++){
      if(checkpoint&&i%2048===0){await checkpoint();if(!isCurrent())return null;}
      result.push(translate(history[i]));
    }
    return result;
  }
  const [ox,oy]=offset,area={...bounds};
  for(const part of setup?.parts??[]){
    if(!validSquare(part.offset)||!Number.isSafeInteger(part.width)||!Number.isSafeInteger(part.height))
      return translatedSuffix(0);
    area.minX=Math.min(area.minX,ox+part.offset[0]);area.minY=Math.min(area.minY,oy+part.offset[1]);
    area.maxX=Math.max(area.maxX,ox+part.offset[0]+part.width-1);area.maxY=Math.max(area.maxY,oy+part.offset[1]+part.height-1);
  }
  const inside=([x,y])=>x>=area.minX&&x<=area.maxX&&y>=area.minY&&y<=area.maxY;
  const signature=cache&&[ox,oy,area.minX,area.maxX,area.minY,area.maxY,stateOrigin].join();
  const prior=cache?.prefix;
  if(prior && prior.signature===signature && matchesPrefix(history,prior)){
    if(checkpoint){await checkpoint();if(!isCurrent())return null;}
    return translatedSuffix(prior.refs.length,prior.shared?.slice()??prior.retained.map(i=>translate(history[i])));
  }
  // The existing origin index already certified the quiet moves and the
  // uninterrupted state-queen path. Check identity at each slot, including
  // after a yield. A replacement invalidates the rest of that shortcut.
  if(prepared.has(history))checkpointReleaseHistory(history);
  let index=prepared.get(history);
  let certified=lookup?.hasLockedMove&&lookup.matches(history)?lookup.quietPrefix(stateOrigin)?.length??0:0;
  const preserve=new Uint8Array(n);
  const editable=[];
  let end=0,queen=stateOrigin;
  const region=indexedVisits(index,inside,stateOrigin);
  if(region){
    let lastQueen;
    for(;end<region.limit&&end<n;end++){
      if(checkpoint&&end%2048===0){await checkpoint();if(!isCurrent())return null;}
      if(index.refs[end]!==history[end])break;
      const actor=index.movers[end],visit=index.visits[end];
      if(region.local[visit]||region.local[region.previous[actor]])preserve.fill(1,Math.max(0,end-2),end+1);
      region.previous[actor]=visit;
      if(actor===region.queen)lastQueen=end;
    }
    if(lastQueen!==undefined)queen=index.refs[lastQueen].to;
  }
  for(;end<n;end++){
    if(checkpoint&&end%2048===0){await checkpoint();if(!isCurrent())return null;}
    const m=history[end];
    if(index && end<index.refs.length && index.refs[end]!==m){
      if(prepared.get(history)===index)prepared.delete(history);
      index=null;
    }
    if(end<certified&&!lookup.hasLockedMove(end,m))certified=end;
    if(end>=certified&&(!validSquare(m.from)||!validSquare(m.to)||m.captured||m.pass||m.deploy||m.whiteResponse))break;
    const fixed=end<certified||lockedPlaybackMove(m);
    if(inside(m.from)||inside(m.to)){
      if(!fixed)break;
      preserve.fill(1,Math.max(0,end-2),end+1);
    }
    if(!fixed)index=null;
    if(!fixed&&cache)editable.push([end,[...m.from],[...m.to],m.piece,m.side]);
    if(m.piece==="queensW"){
      if(end>=certified&&!same(m.from,queen))break;
      queen=m.to;
    }else if(m.piece!=="pawnsW"&&m.piece!=="queensB"&&m.piece!=="bishopsB")break;
  }
  end-=2;
  if(end<512)return translatedSuffix(0);
  // A speculative branch may have a short or edited prefix. Never
  // append its editable tail to the index held by the background job.
  if(!index||index.refs.length<end)index=tracks();
  for(let i=index.movers.length;i<end;i++){
    if(checkpoint&&i%2048===0){await checkpoint();if(!isCurrent())return null;}
    if(!extend(index,history[i]))return translatedSuffix(0);
  }
  const {movers,visits,actors}=index;
  const last=new Int32Array(index.size).fill(-2);
  const top=new Int32Array(actors.length).fill(-1);
  const floor=new Int32Array(actors.length).fill(-1);
  const previous=new Int32Array(end),occupied=new Map();
  for(const actor of actors){
    if(actor.start>=end)break;
    occupied.set(actor.from,actor.id);
    last[actor.origin]=-1;
  }
  // Each actor has a stack of surviving plies, linked by previous.
  // -1 is the original square and -2 is a square not on the stack.
  let dropped=false;
  for(let i=0;i<end;i++){
    if(checkpoint&&i%2048===0){await checkpoint();if(!isCurrent())return null;}
    const actor=movers[i],visit=visits[i],earlier=last[visit];
    if(preserve[i])floor[actor]=i;
    if(earlier<floor[actor]){
      previous[i]=top[actor];
      top[actor]=last[visit]=i;
    }else{
      if(actors[actor].piece==="pawnsW")return translatedSuffix(0);
      dropped=true;
      while(top[actor]!==earlier){
        const j=top[actor];
        last[visits[j]]=-2;
        top[actor]=previous[j];
      }
    }
  }
  if(!dropped)return translatedSuffix(0);
  const retained=new Uint8Array(end),result=[],indices=[];
  for(const head of top)for(let i=head;i>=0;i=previous[i])retained[i]=1;
  for(let i=0;i<end;i++){
    if(checkpoint&&i%2048===0){await checkpoint();if(!isCurrent())return null;}
    if(!retained[i])continue;
    const actor=movers[i];
    const from=key(history[i].from),to=key(history[i].to);
    // Two excursions can temporarily exchange squares. Only use the
    // reduced prefix when every retained mover has its original identity.
    if(occupied.get(from)!==actor||occupied.has(to))return translatedSuffix(0);
    occupied.delete(from);occupied.set(to,actor);result.push(translate(history[i]));indices.push(i);
  }
  if(cache && lockedPlaybackMove(history[end-1])){
    const refs=history.slice(0,end);
    while(editable.length&&editable.at(-1)[0]>=end)editable.pop();
    // The viewer may share immutable translated moves with its worker.
    // Other callers continue to receive their own editable copies.
    const shared=cache.share&&result.length>=128?Object.freeze(result.map(move=>{
      Object.freeze(move.from);Object.freeze(move.to);return Object.freeze(move);
    })):null;
    cache.prefix={signature,refs,editable,retained:indices,shared};
  }
  return translatedSuffix(end,result);
}
