import {queenLineKey} from "./board-geometry.js";

// Long games can leave thousands of moved pieces on unrelated files. Keep
// candidate keys by queen line. A fork may share this superset with its
// parent: every answer still uses the querying board's own occupancy.
const lines=new WeakMap();
const empty=[];

// Editable collections can share candidate lines, never a live game's
// invalidation callback. This also covers writes that preserve size.
const edits=new WeakMap();
function changed(collection) {
  edits.get(collection)?.(collection);
}

function remember(index,key) {
  if(index.keys.has(key))return;
  const [x,y]=key.split(",").map(Number);
  if(!Number.isSafeInteger(x)||!Number.isSafeInteger(y))return;
  index.keys.add(key);
  for(let i=0;i<4;i++){
    const name=queenLineKey(x,y,i),map=index.axes[i];
    let row=map.get(name);
    if(!row)map.set(name,row=[]);
    row.push(key);
  }
}

function added(collection,key) {
  changed(collection);
  const index=lines.get(collection);
  if(!index)return;
  // Avoid retaining every key from a sequence of abandoned branches.
  if(index.keys.size>=index.limit)lines.delete(collection);
  else remember(index,key);
}

// Terminal checks run before every programmed move. Retain the kings in
// Map insertion order, including any additional kings placed by an editor.
const kings=new WeakMap();
const isKing=piece=>piece==="kingsB"||piece==="kingsW";
export function kingCandidates(pieces){
  if(!(pieces instanceof MovedPieces)||pieces.size<128)return pieces??empty;
  let found=kings.get(pieces);
  if(!found){
    found=new Map();
    for(const [key,piece] of pieces)if(isKing(piece))found.set(key,piece);
    kings.set(pieces,found);
  }
  return found.entries();
}

export class MovedPieces extends Map {
  constructor(source,onEdit){
    super();
    if(onEdit)edits.set(this,onEdit);
    if(source)for(const [key,piece] of source)super.set(key,piece);
    const found=kings.get(source);
    if(found)kings.set(this,new Map(found));
    const index=lines.get(source);
    if(index)lines.set(this,index);
  }
  set(key,piece){
    added(this,key);
    const found=kings.get(this);
    if(found){
      if(!isKing(piece))found.delete(key);
      // A replacement may precede the other kings in the full map.
      else if(this.has(key))kings.delete(this);
      else found.set(key,piece);
    }
    return super.set(key,piece);
  }
  delete(key){
    if(!super.delete(key))return false;
    kings.get(this)?.delete(key);
    changed(this);
    return true;
  }
  clear(){
    if(this.size)changed(this);
    kings.delete(this);
    lines.delete(this);
    super.clear();
  }
}

// Recent browsers also have two insertion methods that bypass Map.set.
for(const name of ["getOrInsert","getOrInsertComputed"]){
  if(Map.prototype[name])Object.defineProperty(MovedPieces.prototype,name,{
    configurable:true,writable:true,value(key,value){
      if(this.has(key))return Map.prototype[name].call(this,key,value);
      const result=Map.prototype[name].call(this,key,value);
      kings.delete(this);
      added(this,key);
      return result;
    },
  });
}

export class VacatedSquares extends Set {
  constructor(source,onEdit){
    super();
    if(onEdit)edits.set(this,onEdit);
    if(source)for(const key of source)super.add(key);
    const index=lines.get(source);
    if(index)lines.set(this,index);
  }
  add(key){
    added(this,key);
    return super.add(key);
  }
  delete(key){
    if(!super.delete(key))return false;
    changed(this);
    return true;
  }
  clear(){
    if(this.size)changed(this);
    lines.delete(this);
    super.clear();
  }
}

// Movement and guard rays ignore the same travellers throughout a search.
// Keep any existing line indexes on the private boards that omit them.
export function withoutPieces(board,squares){
  if(!squares.length)return board;
  const removed=new VacatedSquares(board.removed),dynamic=new MovedPieces(board.dynamic);
  for(const at of squares){
    const key=at.join(",");
    removed.add(key);
    dynamic.delete(key);
  }
  return {removed,dynamic};
}

// Only owned collections report additions. Ordinary editable maps supplied
// to a store by a caller or a review retain the direct scan.
function editIndex(collection){
  if(collection.size<256 || !(collection instanceof MovedPieces || collection instanceof VacatedSquares))return null;
  let index=lines.get(collection);
  if(!index){
    index={keys:new Set(),limit:collection.size*2,axes:[new Map(),new Map(),new Map(),new Map()]};
    for(const key of collection.keys())remember(index,key);
    lines.set(collection,index);
  }
  return index;
}

export function editKeysOnLine(collection,[x,y],[dx,dy]){
  const index=editIndex(collection);
  if(!index)return null;
  const kind=!dx?0:!dy?1:dx===dy?3:2;
  return index.axes[kind].get(queenLineKey(x,y,kind))??empty;
}

// Only visit the files or ranks crossing a local component. As with ray
// lookups, siblings can share candidate keys but have different occupants.
export function* editKeysInBand(collection,axis,low,high){
  const index=Number.isSafeInteger(low)&&Number.isSafeInteger(high)&&high-low<collection.size
    ? editIndex(collection) : null;
  if(!index){yield* collection.keys();return;}
  for(let i=low;i<=high;i++)for(const key of index.axes[axis].get(i)??empty)
    if(collection.has(key))yield key;
}

// A projected attack needs every blocker and vacancy on the four complete
// lines, plus the eight knight origins. The index is shared across branches,
// so check membership in this particular collection before yielding.
export function* possibleRayEdits(pieces,at,offsets=[]){
  const file=editKeysOnLine(pieces,at,[0,1]);
  if(!file){yield* pieces;return;}
  const map=pieces instanceof Map;
  for(const keys of [file,editKeysOnLine(pieces,at,[1,0]),editKeysOnLine(pieces,at,[1,1]),editKeysOnLine(pieces,at,[1,-1])]){
    for(const key of keys)if(pieces.has(key))yield map?[key,pieces.get(key)]:key;
  }
  for(const [dx,dy] of offsets){
    const key=(at[0]+dx)+","+(at[1]+dy);
    if(pieces.has(key))yield map?[key,pieces.get(key)]:key;
  }
}
