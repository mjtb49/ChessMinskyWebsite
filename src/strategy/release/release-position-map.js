// Release positions share a large fixed board and usually change only a few
// squares. Fork the edits, while retaining exactly Map's insertion order.
// The baseline is privately copied once; callers may mutate their input later.
export class ReleasePositionMap {
  constructor(entries=[],{trackOccupancy=false}={}){
    this.base=new Map(entries);this.hidden=new Set();this.overrides=new Map();this.added=new Map();this.count=this.base.size;
    if(trackOccupancy){
      this.blackKingAbsent=true;this.blackQueenAbsent=true;this.occupiedBounds=null;
      for(const [key,piece]of this.base)this.includeOccupant(key,piece);
    }
  }
  includeOccupant(key,piece){
    if(piece==="kingsB")this.blackKingAbsent=false;
    if(piece==="queensB")this.blackQueenAbsent=false;
    const comma=key.indexOf(","),x=Number(key.slice(0,comma)),y=Number(key.slice(comma+1)),b=this.occupiedBounds;
    if(!b)this.occupiedBounds={minX:x,maxX:x,minY:y,maxY:y};
    else if(x<b.minX||x>b.maxX||y<b.minY||y>b.maxY)
      this.occupiedBounds={minX:Math.min(x,b.minX),maxX:Math.max(x,b.maxX),minY:Math.min(y,b.minY),maxY:Math.max(y,b.maxY)};
  }
  get size(){return this.count;}
  has(key){return this.added.has(key)||!this.hidden.has(key)&&this.base.has(key);}
  get(key){return this.added.has(key)?this.added.get(key):this.hidden.has(key)?undefined:
    this.overrides.has(key)?this.overrides.get(key):this.base.get(key);}
  set(key,value){
    if(this.blackKingAbsent!==undefined)this.includeOccupant(key,value);
    if(!this.has(key))this.count++;
    if(!this.hidden.has(key)&&this.base.has(key))this.overrides.set(key,value);
    else this.added.set(key,value);
    return this;
  }
  delete(key){
    if(!this.has(key))return false;
    this.added.delete(key);this.overrides.delete(key);
    if(this.base.has(key))this.hidden.add(key);
    this.count--;return true;
  }
  clear(){
    this.hidden=new Set(this.base.keys());this.overrides.clear();this.added.clear();this.count=0;
    if(this.blackKingAbsent!==undefined){this.blackKingAbsent=true;this.blackQueenAbsent=true;this.occupiedBounds=null;}
  }
  *entries(){
    for(const [key,value]of this.base)if(!this.hidden.has(key))yield [key,this.overrides.has(key)?this.overrides.get(key):value];
    yield* this.added;
  }
  *keys(){for(const [key]of this.entries())yield key;}
  *values(){for(const [,value]of this.entries())yield value;}
  [Symbol.iterator](){return this.entries();}
  forEach(callback,thisArg){for(const [key,value]of this.entries())callback.call(thisArg,value,key,this);}
  fork(){
    const next=Object.create(ReleasePositionMap.prototype);
    next.base=this.base;next.hidden=new Set(this.hidden);next.overrides=new Map(this.overrides);next.added=new Map(this.added);next.count=this.count;
    // Deletions may leave a larger envelope or a conservative king or register scan.
    // Adding an occupant replaces the envelope only in the affected fork.
    if(this.blackKingAbsent!==undefined){
      next.blackKingAbsent=this.blackKingAbsent;next.blackQueenAbsent=this.blackQueenAbsent;next.occupiedBounds=this.occupiedBounds;
    }
    return next;
  }
}

export const forkReleaseMap=map=>map instanceof ReleasePositionMap?map.fork():new Map(map);

// Board iteration order determines the order of safety diagnostics. Scan
// original Black squares, any White squares now occupied by Black, then
// insertions (including actors that returned to a previously vacated square).
const blackOccupantIndexes = new WeakMap();
export function *blackReleaseOccupants(board) {
  if (!(board instanceof ReleasePositionMap)) {
    for (const entry of board) if (entry[1]?.endsWith("B")) yield entry;
    return;
  }
  let index = blackOccupantIndexes.get(board.base);
  if (!index) {
    const order = new Map(), squares = [];
    for (const [square, piece] of board.base) {
      order.set(square, order.size);
      if (piece?.endsWith("B")) squares.push(square);
    }
    index = {order, squares};
    blackOccupantIndexes.set(board.base, index);
  }
  const replacements = [];
  for (const [square, piece] of board.overrides)
    if (piece?.endsWith("B") && !board.base.get(square)?.endsWith("B")) replacements.push(square);
  const squares = replacements.length
    ? [...index.squares, ...replacements].sort((a, b) => index.order.get(a) - index.order.get(b))
    : index.squares;
  for (const square of squares) {
    if (board.hidden.has(square)) continue;
    const piece = board.get(square);
    if (piece?.endsWith("B")) yield [square, piece];
  }
  for (const entry of board.added) if (entry[1]?.endsWith("B")) yield entry;
}

export function releaseBoardMove(board,from,to){
  const next=forkReleaseMap(board),fromKey=from.join(","),toKey=to.join(","),piece=next.get(fromKey);
  const move={from,to,piece,captured:next.get(toKey)??null};
  next.delete(fromKey);next.set(toKey,piece);
  return {board:next,move};
}
