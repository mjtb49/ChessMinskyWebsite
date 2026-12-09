// A map covers only squares touched by the supplied physical history. An
// untouched square still represents its own original occupant. A vacated
// square or a deployment has no original occupant of the requested kind.
export function originalPieceAt(origins,at,piece){
  if(!at)return null;
  const square=at.join(",");
  if(!origins.has(square))return at;
  const entry=origins.get(square);
  return entry&&entry.piece===piece?entry.origin:null;
}

export function recordPieceOrigin(origins,move){
  const origin=move.deploy?null:originalPieceAt(origins,move.from,move.piece);
  if(move.from)origins.set(move.from.join(","),null);
  if(move.to)origins.set(move.to.join(","),{piece:move.piece,origin});
  return origin;
}

// Keep one prefix per game tree. Variations, Undo and lookahead often supply
// fresh arrays with the same physical moves. Validate the actual coordinates
// and actors before reusing a prefix, including after an in-place edit.
const prefixes=new WeakMap();
const prefixInterval=512;
function physical(move) {
  return move && !move.deploy && Array.isArray(move.from) && Array.isArray(move.to)
    && move.from.length===2 && move.to.length===2 && Number.isSafeInteger(move.from[0])
    && Number.isSafeInteger(move.from[1]) && Number.isSafeInteger(move.to[0]) && Number.isSafeInteger(move.to[1])
    && typeof move.piece==="string";
}
function sameRows(rows,history,end) {
  if(rows.length!==end)return false;
  for(let i=0;i<end;i++){
    const m=history[i],r=rows[i];
    if(!m || m.deploy || !Array.isArray(m.from) || !Array.isArray(m.to) || m.from.length!==2 || m.to.length!==2 || m.piece!==r.piece || m.captured!==r.captured
        || m.from[0]!==r.from.at[0] || m.from[1]!==r.from.at[1] || m.to[0]!==r.to.at[0] || m.to[1]!==r.to.at[1])return false;
  }
  return true;
}
function* indexInterval(history,start,end){
  const rows=[],squares=new Map(),origins=new Map(),positions=new Map();
  let lastKing=-1;
  function coordinate(at){
    const key=at[0]+","+at[1];
    let saved=squares.get(key);
    if(!saved){saved={key,at:[...at]};squares.set(key,saved);}
    return saved;
  }
  function lookup(map,point,piece){
    const entry=map.get(point.key);
    return entry===undefined?point.at:entry?.piece===piece?entry.origin:null;
  }
  for(let i=start;i<end;i++){
    if(i>start && (i-start)%4096===0)yield;
    const move=history[i];if(!physical(move))return null;
    if(move.piece==="kingsB")lastKing=i;
    const from=coordinate(move.from),to=coordinate(move.to),piece=move.piece;
    const origin=lookup(origins,from,piece);
    origins.set(from.key,null);origins.set(to.key,{piece,origin});
    rows.push({from,to,piece,captured:move.captured});
  }
  // Follow an original forward by composing each move with the suffix after
  // it. An arrival only removes a prior occupant if a capture was recorded.
  for(let i=rows.length-1;i>=0;i--){
    if(i && i%8192===0)yield;
    const m=rows[i],destination=lookup(positions,m.to,m.piece);
    if(m.captured)positions.set(m.to.key,null);
    positions.set(m.from.key,{piece:m.piece,origin:destination});
  }
  return {rows,origins,positions,lastKing,matching:new Map()};
}

// Some rules track an original piece through matching moves and captures
// only. Preserve that rule even in an edited history with a different piece
// at the same square. Build its reverse transitions once per requested kind.
function followMatching(index,at,piece){
  if(!at)return null;
  let map=index.matching.get(piece);
  if(!map){
    map=new Map();
    for(let i=index.rows.length-1;i>=0;i--){
      const m=index.rows[i];
      const dest=m.piece===piece && (map.has(m.to.key)?map.get(m.to.key):m.to.at);
      if(m.captured===piece)map.set(m.to.key,null);
      if(m.piece===piece)map.set(m.from.key,dest);
    }
    index.matching.set(piece,map);
  }
  const key=at.join(",");
  return map.has(key)?map.get(key):at;
}

function scopeFor(history,end){
  const last=history[end-1];
  return candidate=>candidate===history&&candidate.length===end&&candidate[end-1]===last;
}

function* prepareHistory(history,end,cooperative=false){
  if(end<prefixInterval||end>history.length||!Number.isSafeInteger(end)||!physical(history[0]))return null;
  const boundary=end-end%prefixInterval;
  let base=prefixes.get(history[0]);
  if(!base||!sameRows(base.rows,history,boundary)){
    base=yield* indexInterval(history,0,boundary);
    if(!base || cooperative&&!sameRows(base.rows,history,boundary))return null;
    prefixes.set(history[0],base);
  }
  const tail=yield* indexInterval(history,boundary,end);
  if(!tail)return null;
  return {
    matches:scopeFor(history,end),
    lastKing:Math.max(base.lastKing,tail.lastKing),
    originAt(at,piece){
      const origin=originalPieceAt(base.origins,originalPieceAt(tail.origins,at,piece),piece);
      return origin&&[...origin];
    },
    positionOf(origin,piece){
      const at=originalPieceAt(tail.positions,originalPieceAt(base.positions,origin,piece),piece);
      return at&&[...at];
    },
    matchingPositionOf(origin,piece){
      const at=followMatching(tail,followMatching(base,origin,piece),piece);
      return at&&[...at];
    },
  };
}

// Append the move here so a lookahead cannot supply another branch with the
// same length and last move. Synthetic deployments retain their direct replay.
export function appendPieceHistory(history,move,lookup){
  const next=[...history,move];
  if(!lookup?.matches(history)||!physical(move))return {history:next,lookup:null};
  const from=[...move.from],to=[...move.to],moved=move.piece,captured=move.captured;
  const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
  return {history:next,lookup:{
    matches:scopeFor(next,next.length),
    lastKing:moved==="kingsB"?history.length:lookup.lastKing,
    originAt(at,piece){
      if(same(at,to))return piece===moved?lookup.originAt(from,piece):null;
      return same(at,from)?null:lookup.originAt(at,piece);
    },
    positionOf(origin,piece){
      const at=lookup.positionOf(origin,piece);
      if(same(at,from))return piece===moved?[...to]:null;
      return same(at,to)&&captured?null:at;
    },
    matchingPositionOf(origin,piece){
      const at=lookup.matchingPositionOf(origin,piece);
      if(same(at,from)&&piece===moved)return [...to];
      return same(at,to)&&captured===piece?null:at;
    },
  }};
}

export function preparePieceHistory(history,end=history.length){
  const steps=prepareHistory(history,end);
  let step=steps.next();
  while(!step.done)step=steps.next();
  return step.value;
}

export async function preparePieceHistoryForDecision(history,isCurrent,checkpoint){
  if(!checkpoint)return preparePieceHistory(history);
  const steps=prepareHistory(history,history.length,true);
  for(let step=steps.next();;step=steps.next()){
    if(step.done)return step.value;
    await checkpoint();
    if(!isCurrent())return null;
  }
}
