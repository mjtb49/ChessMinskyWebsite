// The release audit alternates shallow coverage with short finishing lines.
// Independent indexes preserve its array-scan order without examining the
// entire pending frontier for every Black reply. Nodes must not be mutated
// while queued; remove a cursor and push its updated replacement instead.
class Heap {
  constructor(compare){this.compare=compare;this.entries=[];}
  push(value){
    const entries=this.entries;let index=entries.length;entries.push(value);
    while(index){const parent=(index-1)>>1;if(this.compare(entries[parent],value)<=0)break;
      entries[index]=entries[parent];index=parent;}
    entries[index]=value;
  }
  peek(){return this.entries[0];}
  pop(){
    const entries=this.entries,first=entries[0],last=entries.pop();
    if(entries.length){let index=0;
      while(index*2+1<entries.length){let child=index*2+1;
        if(child+1<entries.length&&this.compare(entries[child+1],entries[child])<0)child++;
        if(this.compare(last,entries[child])<=0)break;
        entries[index]=entries[child];index=child;
      }
      entries[index]=last;
    }
    return first;
  }
}

const ascending=(a,b)=>a<b?-1:a>b?1:0;
const orders={
  shallow:(a,b)=>a.depth-b.depth||a.order-b.order,
  shortest:(a,b)=>ascending(a.distance,b.distance)||b.order-a.order,
  newest:(a,b)=>b.order-a.order,
};

class IndexGroup {
  constructor(){this.active=new Map();this.rebuild();}
  rebuild(){
    this.heaps=Object.fromEntries(Object.entries(orders).map(([name,compare])=>[name,new Heap(compare)]));
    for(const entry of this.active.values())for(const heap of Object.values(this.heaps))heap.push(entry);
  }
  push(entry){this.active.set(entry.order,entry);for(const heap of Object.values(this.heaps))heap.push(entry);}
  remove(entry){
    this.active.delete(entry.order);entry.active=false;
    // Lazy deletion makes a removal O(1), with occasional index rebuilding.
    // Bound stale storage even if one ordering is never selected again.
    if(Object.values(this.heaps).some(heap=>heap.entries.length>Math.max(64,2*this.active.size)))this.rebuild();
  }
  peek(order){const heap=this.heaps[order];while(heap.peek()&&!heap.peek().active)heap.pop();return heap.peek();}
}

export class ReleaseSearchQueue {
  constructor(){this.entries=new Map();this.groups=[new IndexGroup(),new IndexGroup(),new IndexGroup()];this.nextOrder=0;}
  get length(){return this.entries.size;}
  push(node){
    const group=node.pendingMoves?0:node.tailCandidate?1:2;
    const entry={node,group,order:this.nextOrder++,depth:node.history.length,distance:node.releaseDistance??Infinity,active:true};
    this.entries.set(entry.order,entry);this.groups[group].push(entry);
  }
  take({shallowest=false,shortestFirst=true,allowUnopened=true,allowTail=true}={}){
    const order=shallowest?"shallow":shortestFirst?"shortest":"newest";
    let best=null;
    for(let group=0;group<this.groups.length;group++){
      if(group!==0&&!allowUnopened&&!(group===1&&allowTail))continue;
      const candidate=this.groups[group].peek(order);
      if(candidate&&(!best||orders[order](candidate,best)<0))best=candidate;
    }
    if(!best)return null;
    this.remove(best);return best.node;
  }
  remove(entry){this.entries.delete(entry.order);this.groups[entry.group].remove(entry);}
  removeIf(predicate){
    let removed=0;
    for(const entry of this.entries.values())if(predicate(entry.node)){this.remove(entry);removed++;}
    return removed;
  }
  // Insertion order matches the former array, including requeued cursors.
  snapshot(){return [...this.entries.values()].map(entry=>entry.node);}
}
