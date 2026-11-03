// Release positions share a large fixed board and usually change only a few
// squares. Fork the edits, while retaining exactly Map's insertion order.
// The baseline is privately copied once; callers may mutate their input later.
export class ReleasePositionMap {
  constructor(entries=[]){
    this.base=new Map(entries);this.hidden=new Set();this.overrides=new Map();this.added=new Map();this.count=this.base.size;
  }
  get size(){return this.count;}
  has(key){return this.added.has(key)||!this.hidden.has(key)&&this.base.has(key);}
  get(key){return this.added.has(key)?this.added.get(key):this.hidden.has(key)?undefined:
    this.overrides.has(key)?this.overrides.get(key):this.base.get(key);}
  set(key,value){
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
  clear(){this.hidden=new Set(this.base.keys());this.overrides.clear();this.added.clear();this.count=0;}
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
    return next;
  }
}

export const forkReleaseMap=map=>map instanceof ReleasePositionMap?map.fork():new Map(map);

export function releaseBoardMove(board,from,to){
  const next=forkReleaseMap(board),fromKey=from.join(","),toKey=to.join(","),piece=next.get(fromKey);
  const move={from,to,piece,captured:next.get(toKey)??null};
  next.delete(fromKey);next.set(toKey,piece);
  return {board:next,move};
}
