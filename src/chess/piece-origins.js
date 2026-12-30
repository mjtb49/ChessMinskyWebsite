import {forkMoveHistory,lockedPlaybackMove} from "./game.js";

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
const lockedBases=new WeakMap();
const fixedMove=Symbol("verified playback move");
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
      if(!Object.is(fixed[i],m))return false;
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
    const move=history.at(i);if(!physical(move))return null;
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
  return {rows,fixed,locked:fixed.every(Boolean),origins,positions,lastKing,matching:new Map(),start,quietEnd,firstQueen,queen};
}

// Build at most one complete interval per background checkpoint. Late
// checkpoints may skip an interval. A live decision fills only those gaps.
// The final move identifies a candidate, never the validity of the prefix.
function blockAt(history,start,end){
  if(end-start!==blockLength)return indexInterval(history,start,end);
  const last=history[end-1],saved=recordedBlocks.get(last);
  if(saved&&saved.start===start&&sameRows(saved,history))return saved;
  const block=indexInterval(history,start,end);
  if(block?.locked)recordedBlocks.set(last,block);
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
  const last=history.at(end-1);
  return candidate=>candidate===history&&candidate.length===end&&candidate.at(-1)===last;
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
    base={...compose(blocks),blocks,locked:blocks.every(b=>b.locked),lastKing:blocks.findLast(b=>b.lastKing>=0)?.lastKing??-1};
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
  function blockAtIndex(index){
    return index>=boundary?tail:base.blocks[Math.floor(index/blockLength)];
  }
  const index={
    matches,
    [fixedMove]:base.locked&&tail.locked?index=>{
      const block=blockAtIndex(index);
      return block.fixed[index-block.start];
    }:null,
    // Confinement checks both plies of the last exchange during the same
    // decision. Slice our own verified history, never a caller's branch.
    // If the cut crosses a block boundary the ordinary lookup rebuilds it.
    prefix(length,readOnly=false){
      if(!Number.isInteger(length)||length<boundary||length>=end||!matches(history))return null;
      const read=readOnly&&index[fixedMove];
      const prefix=read?historyView(length,read):Array.isArray(history)?history.slice(0,length):[...history].slice(0,length);
      return {history:prefix,lookup:indexedHistory(prefix,length,base,boundary)};
    },
    // A first march scan can check thousands of pieces after a long
    // opening. Combine the prefix once when walking every block for each
    // query would cost more than reading all their touched squares twice.
    async prepareOrigins(count,isCurrent,checkpoint){
      if(base.origins || count*base.blocks.length<=2*base.blocks.reduce((n,b)=>n+b.origins.size,0))return;
      const origins=new Map();
      for(const block of base.blocks){
        if(checkpoint)await checkpoint();
        if(!isCurrent())return;
        // All translations refer to the board at the start of this block,
        // including swaps and moves onto another actor's departure square.
        const changes=[];
        for(const [square,entry] of block.origins){
          const origin=entry&&originalPieceAt(origins,entry.origin,entry.piece);
          changes.push(square,entry&&origin!==entry.origin?{piece:entry.piece,origin}:entry);
        }
        for(let i=0;i<changes.length;i+=2)origins.set(changes[i],changes[i+1]);
      }
      base.origins=origins;
    },
    // Both endpoints of every physical move are in its block's origin
    // map, even if a piece subsequently returned to its original square.
    // Before the first such block all these actors are still untouched.
    firstTouchBlock(starts){
      const keys=starts.map(at=>at.join(","));
      for(const block of base.blocks)if(keys.some(key=>block.origins.has(key)))return block.start;
      return boundary;
    },
    touched(at){
      const key=at.join(",");
      return tail.origins.has(key)||base.blocks.some(block=>block.origins.has(key));
    },
    quietPrefix:(origin,limit)=>quietPrefix([...base.blocks,tail],origin,limit),
    hasLockedMove(index,move){
      const block=blockAtIndex(index);
      return !!move&&block?.fixed[index-block.start]===move;
    },
    lastKing:Math.max(base.lastKing,tail.lastKing),
    // A gate or wall departure needs the actor *before* that move. Use
    // the same checked blocks as the current board. Only a partial block
    // needs to be walked, including any earlier replacement at the seat.
    originBefore(at,piece,stop=end){
      if(stop===end)return index.originAt(at,piece);
      if(!Number.isInteger(stop)||stop<0||stop>end)return null;
      while(at&&stop>0){
        const {start,rows,origins}=blockAtIndex(stop-1);
        if(stop===start+rows.length)at=originalPieceAt(origins,at,piece);
        else for(let j=stop-start-1;j>=0;j--){
          const m=rows[j];
          if(same(at,m.to.at)){
            if(piece!==m.piece)return null;
            at=m.from.at;
          }else if(same(at,m.from.at))return null;
        }
        stop=start;
      }
      return at&&[...at];
    },
    originAt(at,piece){
      const present=originalPieceAt(tail.origins,at,piece);
      const origin=base.origins?originalPieceAt(base.origins,present,piece):base.origin(present,piece);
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
  if(base.locked)lockedBases.set(index,{base,boundary,history,end});
  return index;
}

// Retain the full tail and every move touching the given squares in a
// verified quiet prefix. A changed slot or any earlier capture, deployment
// or editable interval requires the caller's ordinary history scan.
export function quietHistoryForSquares(history,lookup,squares,end){
  const saved=lockedBases.get(lookup);
  if(!saved||saved.history!==history||saved.boundary>end||end>history.length)return null;
  const keys=squares.map(at=>at.join(",")),wanted=new Set(keys),moves=[];
  for(const block of saved.base.blocks){
    if(block.quietEnd!==block.start+block.rows.length||!sameRows(block,history))return null;
    if(!keys.some(key=>block.origins.has(key)))continue;
    for(let i=0;i<block.rows.length;i++){
      const row=block.rows[i];
      if(wanted.has(row.from.key)||wanted.has(row.to.key))moves.push(block.fixed[i]);
    }
  }
  for(let i=saved.boundary;i<end;i++)moves.push(history[i]);
  return moves;
}

// Only the physical replay that matched every earlier move and Undo board
// may extend its previously verified prefix. Re-index the editable tail
// even on an unchanged board. Forks and new blocks take the ordinary path.
export function extendCheckedPieceHistory(prior,history){
  const saved=lockedBases.get(prior);
  if(!saved || saved.history!==history || history.length<saved.end ||
      history.length>=saved.boundary+prefixInterval)return null;
  return indexedHistory(history,history.length,saved.base,saved.boundary);
}

// A one- or two-ply invariant check needs the last move, the last king
// move and occasionally a full replay. Only share the index's frozen moves,
// never the editable public history array. Normal forks still own an array.
function historyView(length,read){
  return {
    length,
    at(i){
      if(i<0)i+=length;
      return i>=0&&i<length?read(i):undefined;
    },
    *[Symbol.iterator](){
      for(let i=0;i<length;i++)yield read(i);
    },
  };
}

// Append the move here so a lookahead cannot supply another branch with the
// same length and last move. Synthetic deployments retain their direct replay.
export function appendPieceHistory(history,move,lookup,readOnly=false){
  const indexed=lookup?.matches(history)&&physical(move);
  const read=readOnly&&indexed&&lookup[fixedMove];
  // Allocate the full result in one step. Spreading a long history and
  // then adding one move can allocate and copy its prefix twice.
  const length=history.length;
  const next=read?historyView(length+1,i=>i===length?move:read(i)):
    Array.isArray(history)?history.concat([move]):[...history,move];
  const result=appended(next,move,indexed&&lookup,read);
  // A reply to a projected move can need the identity of its victim just
  // before capture. Only share our private read-only view, never the public
  // history or a trail that will be extended in place.
  if(read&&!Array.isArray(history))result.lookup.prefix=(end,readOnly=false)=>
    readOnly&&end===length&&lookup.matches(history)?{history,lookup}:null;
  return result;
}

// A multi-step route advances one private board. Give it one private history
// too. Sibling routes and the live game keep their own arrays. Each new lookup
// is valid only for the current length and last move of this trail.
export function pieceHistoryTrail(history,lookup){
  let trail;
  return move=>{
    const valid=lookup?.matches(history)&&physical(move);
    if(!trail)trail=forkMoveHistory(history);
    trail.push(move);
    history=trail;
    const result=appended(history,move,valid&&lookup,valid&&lookup[fixedMove]);
    lookup=result.lookup;
    return result;
  };
}

function appended(next,move,lookup,read){
  if(!lookup)return {history:next,lookup:null};
  const last=next.length-1;
  const from=[...move.from],to=[...move.to],moved=move.piece,captured=move.captured;
  const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
  return {history:next,lookup:{
    matches:scopeFor(next,next.length),
    [fixedMove]:read?i=>i===last?move:read(i):null,
    touched:lookup.touched?at=>same(at,from)||same(at,to)||lookup.touched(at):undefined,
    prepareOrigins:lookup.prepareOrigins,
    firstTouchBlock:lookup.firstTouchBlock,
    quietPrefix:lookup.quietPrefix,
    lastKing:moved==="kingsB"?last:lookup.lastKing,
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
