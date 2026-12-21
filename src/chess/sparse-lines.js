import {queenLineKey} from "./board-geometry.js";

// Long games can leave thousands of moved pieces on unrelated files. Keep
// candidate keys by queen line. A fork may share this superset with its
// parent: every answer still uses the querying board's own occupancy.
const lines=new WeakMap();
const empty=[];

// The compact Undo log describes the live board until another write.
// Track both collections independently, including edits that preserve size
// or only change insertion order. Snapshots and untracked maps never inherit
// this mark, even when a fork shares the candidate lines.
const recorded=new WeakMap();
export function markRecordedBoard({removed,dynamic},group){
  if(removed instanceof VacatedSquares && dynamic instanceof MovedPieces){
    recorded.set(removed,group);
    recorded.set(dynamic,group);
  }
}
export function stillRecorded({removed,dynamic},group){
  return recorded.get(removed)===group && recorded.get(dynamic)===group;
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
  recorded.delete(collection);
  const index=lines.get(collection);
  if(!index)return;
  // Avoid retaining every key from a sequence of abandoned branches.
  if(index.keys.size>=index.limit)lines.delete(collection);
  else remember(index,key);
}

export class MovedPieces extends Map {
  constructor(source){
    super();
    if(source)for(const [key,piece] of source)super.set(key,piece);
    const index=lines.get(source);
    if(index)lines.set(this,index);
  }
  set(key,piece){
    added(this,key);
    return super.set(key,piece);
  }
  delete(key){
    recorded.delete(this);
    return super.delete(key);
  }
  clear(){
    recorded.delete(this);
    lines.delete(this);
    super.clear();
  }
}

// Recent browsers also have two insertion methods that bypass Map.set.
for(const name of ["getOrInsert","getOrInsertComputed"]){
  if(Map.prototype[name])Object.defineProperty(MovedPieces.prototype,name,{
    configurable:true,writable:true,value(key,value){
      const result=Map.prototype[name].call(this,key,value);
      added(this,key);
      return result;
    },
  });
}

export class VacatedSquares extends Set {
  constructor(source){
    super();
    if(source)for(const key of source)super.add(key);
    const index=lines.get(source);
    if(index)lines.set(this,index);
  }
  add(key){
    added(this,key);
    return super.add(key);
  }
  delete(key){
    recorded.delete(this);
    return super.delete(key);
  }
  clear(){
    recorded.delete(this);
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
export function editKeysOnLine(collection,[x,y],[dx,dy]){
  if(collection.size<256 || !(collection instanceof MovedPieces || collection instanceof VacatedSquares))return null;
  let index=lines.get(collection);
  if(!index){
    index={keys:new Set(),limit:collection.size*2,axes:[new Map(),new Map(),new Map(),new Map()]};
    for(const key of collection.keys())remember(index,key);
    lines.set(collection,index);
  }
  const kind=!dx?0:!dy?1:dx===dy?3:2;
  return index.axes[kind].get(queenLineKey(x,y,kind))??empty;
}

// Each square other than the target belongs to at most one of these
// four lines. Verify membership on this board before returning an edit.
export function* possibleRayEdits(pieces,at){
  const file=editKeysOnLine(pieces,at,[0,1]);
  if(!file){yield* pieces;return;}
  for(const keys of [file,editKeysOnLine(pieces,at,[1,0]),editKeysOnLine(pieces,at,[1,1]),editKeysOnLine(pieces,at,[1,-1])]){
    for(const key of keys){
      const piece=pieces.get(key);
      if(piece)yield [key,piece];
    }
  }
}
