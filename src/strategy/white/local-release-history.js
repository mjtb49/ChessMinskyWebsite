import {lockedPlaybackMove} from "../../chess/game.js";

const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
const key=at=>at[0]+","+at[1];
const validSquare=at=>Array.isArray(at)&&at.length===2&&Number.isSafeInteger(at[0])&&Number.isSafeInteger(at[1]);

// A release can need the same prefix again on several successive turns.
// Only reuse indices after verifying every move reference and every
// editable field used below. The translated result belongs to the caller.
function matchesPrefix(history,prior){
  if(history.length<prior.refs.length+2)return false;
  for(let i=0;i<prior.refs.length;i++)if(history[i]!==prior.refs[i])return false;
  for(const [i,from,to,piece,side] of prior.editable){
    const m=history[i];
    if(!validSquare(m.from)||!validSquare(m.to)||!same(m.from,from)||!same(m.to,to)||
      m.piece!==piece||m.side!==side||m.captured||m.pass||m.deploy||m.whiteResponse)return false;
  }
  return true;
}

// Remove closed exterior excursions from a quiet main-line prefix. Never
// erase a visit to the fixture or an adjoining placement, the two preceding
// plies, or a pawn move. In editable histories stop at first local contact.
// In recorded playback retain each visit separately and check all surviving
// actor identities in chronological order before accepting the reduction.
export async function localReleaseHistory(history,offset,bounds,setup,stateOrigin,{checkpoint,isCurrent=()=>true,cache}={}){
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
  const preserve=new Set();
  let end=0,queen=stateOrigin;
  for(;end<n;end++){
    if(checkpoint&&end%2048===0){await checkpoint();if(!isCurrent())return null;}
    const m=history[end];
    if(!validSquare(m.from)||!validSquare(m.to)||m.captured||m.pass||m.deploy||m.whiteResponse)break;
    if(inside(m.from)||inside(m.to)){
      if(!lockedPlaybackMove(m))break;
      preserve.add(end-2);preserve.add(end-1);preserve.add(end);
    }
    if(m.piece==="queensW"){
      if(!same(m.from,queen))break;
      queen=m.to;
    }else if(m.piece!=="pawnsW"&&m.piece!=="queensB"&&m.piece!=="bishopsB")break;
  }
  end-=2;
  if(end<512)return translatedSuffix(0);
  const locations=new Map(),origins=new Map();
  for(let i=0;i<end;i++){
    if(checkpoint&&i%2048===0){await checkpoint();if(!isCurrent())return null;}
    const m=history[i],from=key(m.from),to=key(m.to);
    let actor=locations.get(from);
    if(!actor){
      if(locations.has(from))return translatedSuffix(0);
      actor={piece:m.piece,path:[],visits:new Map([[from,0]])};origins.set(from,actor);
    }
    if(actor.piece!==m.piece||locations.get(to))return translatedSuffix(0);
    locations.set(from,null);locations.set(to,actor);
    // A later return to an exterior square must not erase a local visit.
    if(preserve.has(i))actor.visits.clear();
    const previous=actor.visits.get(to);
    if(previous===undefined){
      actor.path.push({i,from,to,actor});actor.visits.set(to,actor.path.length);
    }else{
      // Pawn clearances remain explicit even on imported nonstandard lines.
      if(m.piece==="pawnsW")return translatedSuffix(0);
      while(actor.path.length>previous)actor.visits.delete(actor.path.pop().to);
    }
  }
  const retained=new Map();
  for(const actor of origins.values())for(const entry of actor.path)retained.set(entry.i,entry);
  if(retained.size===end)return translatedSuffix(0);
  const occupied=new Map(origins),result=[],indices=[];
  for(let i=0;i<end;i++){
    if(checkpoint&&i%2048===0){await checkpoint();if(!isCurrent())return null;}
    const row=retained.get(i);if(!row)continue;
    const {from,to,actor}=row;
    // Two excursions can temporarily exchange squares. Only use the
    // reduced prefix when every retained mover has its original identity.
    if(occupied.get(from)!==actor||occupied.has(to))return translatedSuffix(0);
    occupied.delete(from);occupied.set(to,actor);result.push(translate(history[i]));indices.push(i);
  }
  if(cache && lockedPlaybackMove(history[end-1])){
    const refs=history.slice(0,end),editable=[];
    for(let i=0;i<end;i++)if(!lockedPlaybackMove(refs[i])){
      const m=refs[i];
      editable.push([i,[...m.from],[...m.to],m.piece,m.side]);
    }
    // The viewer may share immutable translated moves with its worker.
    // Other callers continue to receive their own editable copies.
    const shared=cache.share&&result.length>=128?Object.freeze(result.map(move=>{
      Object.freeze(move.from);Object.freeze(move.to);return Object.freeze(move);
    })):null;
    cache.prefix={signature,refs,editable,retained:indices,shared};
  }
  return translatedSuffix(end,result);
}
