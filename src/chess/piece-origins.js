import {lockedPlaybackMove} from "./game.js";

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

// The march needs the board at activation and the board at the latest ply.
// Those often straddle a checkpoint. Retain both so asking about one cannot
// force a complete rebuild of the other on every turn. Validate the actual
// coordinates and actors before reuse, including after an in-place edit.
const prefixes=new WeakMap();
const prefixInterval=512;
const blockLength=2048;
const recordedBlocks=new WeakMap();
const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
function physical(move) {
  return move && !move.deploy && Array.isArray(move.from) && Array.isArray(move.to)
    && move.from.length===2 && move.to.length===2 && Number.isSafeInteger(move.from[0])
    && Number.isSafeInteger(move.from[1]) && Number.isSafeInteger(move.to[0]) && Number.isSafeInteger(move.to[1])
    && typeof move.piece==="string";
}
function sameRows({rows,fixed,start},history) {
  for(let i=0;i<rows.length;i++){
    const m=history[i+start];
    if(fixed[i]!==null){
      if(fixed[i]!==m)return false;
      continue;
    }
    const r=rows[i];
    if(!m || m.deploy || !Array.isArray(m.from) || !Array.isArray(m.to) || m.from.length!==2 || m.to.length!==2 || m.piece!==r.piece || m.captured!==r.captured
        || m.from[0]!==r.from.at[0] || m.from[1]!==r.from.at[1] || m.to[0]!==r.to.at[0] || m.to[1]!==r.to.at[1])return false;
  }
  return true;
}
function indexInterval(history,start,end){
  const rows=[],fixed=[],squares=new Map(),origins=new Map(),positions=new Map();
  let lastKing=-1,quietEnd=start,firstQueen,queen;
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
    const move=history[i];if(!physical(move))return null;
    if(move.piece==="kingsB")lastKing=i;
    const from=coordinate(move.from),to=coordinate(move.to),piece=move.piece;
    const origin=lookup(origins,from,piece);
    origins.set(from.key,null);origins.set(to.key,{piece,origin});
    rows.push({from,to,piece,captured:move.captured});
    const locked=lockedPlaybackMove(move);
    fixed.push(locked);
    // A continuous path of a single queen cannot itself activate a wall,
    // commit a JZ capture or contain a pending release. Require a fixed
    // move with no response metadata before skipping any of these checks.
    if(quietEnd===i&&locked&&!move.pass&&!move.captured&&!move.whiteResponse){
      if(piece!=="queensW")quietEnd++;
      else if(!queen||same(queen,move.from)){
        firstQueen??=move.from;
        queen=move.to;
        quietEnd++;
      }
    }
  }
  // Follow an original forward by composing each move with the suffix after
  // it. An arrival only removes a prior occupant if a capture was recorded.
  for(let i=rows.length-1;i>=0;i--){
    const m=rows[i],destination=lookup(positions,m.to,m.piece);
    if(m.captured)positions.set(m.to.key,null);
    positions.set(m.from.key,{piece:m.piece,origin:destination});
  }
  return {rows,fixed,origins,positions,lastKing,matching:new Map(),start,quietEnd,firstQueen,queen};
}

// Build at most one complete interval per background checkpoint. Late
// checkpoints may skip an interval. A live decision fills only those gaps.
// The final move identifies a candidate, never the validity of the prefix.
function blockAt(history,start,end){
  if(end-start!==blockLength)return indexInterval(history,start,end);
  const last=history[end-1],saved=recordedBlocks.get(last);
  if(saved&&saved.start===start&&sameRows(saved,history))return saved;
  const block=indexInterval(history,start,end);
  if(block&&block.fixed.every(Boolean))recordedBlocks.set(last,block);
  return block;
}

export function checkpointPieceHistory(history,end=history.length){
  const limit=end-end%blockLength;
  if(limit<blockLength||limit>history.length||!lockedPlaybackMove(history[limit-1]))return;
  if(!recordedBlocks.has(history[limit-1]))blockAt(history,limit-blockLength,limit);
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

// Compose translations in the direction in which the piece is being
// followed. Memoize queried origins only. This avoids copying every square
// on a long route into each successive checkpoint.
function compose(blocks){
  if(blocks.length===1)return blocks[0];
  const origins=new Map(),positions=new Map(),matching=new Map();
  function resolve(at,piece,cache,operation){
    if(!at)return null;
    const key=at.join(",");
    const saved=cache.get(key);
    if(saved?.piece===piece)return saved.value;
    let value=at;
    if(operation==="origin"){
      // Most blocks never touched this square. Reuse its coordinate key
      // until a move in the block takes us back to a different square.
      let square=key;
      for(let i=blocks.length-1;i>=0;i--){
        const entry=blocks[i].origins.get(square);
        if(entry===undefined)continue;
        value=entry?.piece===piece?entry.origin:null;
        if(!value)break;
        square=value.join(",");
      }
    }else{
      for(const block of blocks){
        if(!value)break;
        value=operation==="position"?originalPieceAt(block.positions,value,piece):followMatching(block,value,piece);
      }
    }
    cache.set(key,{piece,value:value&&[...value]});
    return value;
  }
  return {blocks,origin:(at,piece)=>resolve(at,piece,origins,"origin"),
    position:(at,piece)=>resolve(at,piece,positions,"position"),
    match:(at,piece)=>resolve(at,piece,matching,"match")};
}

function quietPrefix(blocks,origin,limit=Infinity){
  if(!origin)return null;
  let queen=origin,length=0;
  for(const block of blocks){
    if(block.start!==length||block.quietEnd>limit||block.firstQueen&&!same(block.firstQueen,queen))break;
    length=block.quietEnd;
    queen=block.queen??queen;
  }
  return length?{length,queen:[...queen]}:null;
}

function* prepareHistory(history,end,cooperative=false){
  if(end<prefixInterval||end>history.length||!Number.isSafeInteger(end)||!physical(history[0]))return null;
  const boundary=end-end%prefixInterval;
  const root=history[0];
  const cache=prefixes.get(root)??new Map();
  let base=cache.get(boundary);
  if(!base||!base.blocks.every(block=>sameRows(block,history))){
    const blocks=[];
    for(let i=0;i<boundary;i+=blockLength){
      if(i)yield;
      const block=blockAt(history,i,Math.min(boundary,i+blockLength));
      if(!block)return null;
      blocks.push(block);
    }
    if(cooperative&&!blocks.every(block=>sameRows(block,history)))return null;
    base={...compose(blocks),blocks,lastKing:blocks.findLast(b=>b.lastKing>=0)?.lastKing??-1};
    prefixes.set(root,cache);
  }
  cache.delete(boundary);
  cache.set(boundary,base);
  if(cache.size>2)cache.delete(cache.keys().next().value);
  return indexedHistory(history,end,base,boundary);
}

function indexedHistory(history,end,base,boundary){
  const tail=indexInterval(history,boundary,end);
  if(!tail)return null;
  const matches=scopeFor(history,end);
  return {
    matches,
    // Confinement checks both plies of the last exchange during the same
    // decision. Slice our own verified history, never a caller's branch.
    // If the cut crosses a block boundary the ordinary lookup rebuilds it.
    prefix(length){
      if(!Number.isInteger(length)||length<boundary||length>=end||!matches(history))return null;
      const prefix=history.slice(0,length);
      return {history:prefix,lookup:indexedHistory(prefix,length,base,boundary)};
    },
    // Both endpoints of every physical move are in its block's origin
    // map, even if a piece subsequently returned to its original square.
    // Before the first such block all these actors are still untouched.
    firstTouchBlock(starts){
      const keys=starts.map(at=>at.join(","));
      for(const block of base.blocks)if(keys.some(key=>block.origins.has(key)))return block.start;
      return boundary;
    },
    quietPrefix:(origin,limit)=>quietPrefix([...base.blocks,tail],origin,limit),
    hasLockedMove(index,move){
      const block=index>=boundary?tail:base.blocks[Math.floor(index/blockLength)];
      return !!move&&block?.fixed[index-block.start]===move;
    },
    lastKing:Math.max(base.lastKing,tail.lastKing),
    originAt(at,piece){
      const present=originalPieceAt(tail.origins,at,piece);
      const origin=base.origin?base.origin(present,piece):originalPieceAt(base.origins,present,piece);
      return origin&&[...origin];
    },
    positionOf(origin,piece){
      const before=base.position?base.position(origin,piece):originalPieceAt(base.positions,origin,piece);
      const at=originalPieceAt(tail.positions,before,piece);
      return at&&[...at];
    },
    matchingPositionOf(origin,piece){
      const before=base.match?base.match(origin,piece):followMatching(base,origin,piece);
      const at=followMatching(tail,before,piece);
      return at&&[...at];
    },
  };
}

// Append the move here so a lookahead cannot supply another branch with the
// same length and last move. Synthetic deployments retain their direct replay.
export function appendPieceHistory(history,move,lookup){
  // Allocate the full result in one step. Spreading a long history and
  // then adding one move can allocate and copy its prefix twice.
  const next=Array.isArray(history)?history.concat([move]):[...history,move];
  if(!lookup?.matches(history)||!physical(move))return {history:next,lookup:null};
  const from=[...move.from],to=[...move.to],moved=move.piece,captured=move.captured;
  const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
  return {history:next,lookup:{
    matches:scopeFor(next,next.length),
    firstTouchBlock:lookup.firstTouchBlock,
    quietPrefix:lookup.quietPrefix,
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
