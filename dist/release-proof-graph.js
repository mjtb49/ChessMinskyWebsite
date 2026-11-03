// Completion certificates for one immutable release policy and fixture.
// A position closes only after its entire legal Black reply list and every
// successor obligation close. Reaching it through a partially consumed cursor
// never reduces that list. Cycles and unknown replies remain unresolved.
export class ReleaseProofGraph {
  constructor(){this.nodes=new Map();}
  node(key){
    if(typeof key!=="string")throw new Error("Release proof keys must be strings");
    if(!this.nodes.has(key))this.nodes.set(key,{moves:null,edges:new Map(),parents:new Set(),result:null});
    return this.nodes.get(key);
  }
  open(key,fullLegalMoveKeys){
    if(!Array.isArray(fullLegalMoveKeys)||fullLegalMoveKeys.some(move=>typeof move!=="string"))
      throw new Error("A release position needs its full legal move-key list");
    const moves=new Set(fullLegalMoveKeys);
    if(moves.size!==fullLegalMoveKeys.length)throw new Error("Duplicate legal move key in release proof graph");
    const node=this.node(key);
    if(node.moves){
      if(node.moves.size!==moves.size||[...moves].some(move=>!node.moves.has(move)))
        throw new Error("The full legal reply set changed for an exact release position");
    }else node.moves=moves;
    this.propagate(key);return this.get(key);
  }
  record(parent,moveKey,outcome){
    const node=this.node(parent);
    if(!node.moves)throw new Error("Open the full legal reply list before recording a release edge");
    if(!node.moves.has(moveKey))throw new Error("Release edge is absent from the full legal reply list");
    const child=outcome&&Object.hasOwn(outcome,"child"),terminal=outcome?.terminal===true,pending=outcome?.pending===true;
    if(Number(Boolean(child))+Number(terminal)+Number(pending)!==1||terminal&&typeof outcome.success!=="boolean"||child&&typeof outcome.child!=="string")
      throw new Error("Invalid release proof edge outcome");
    const next=child?{kind:"child",key:outcome.child}:terminal?{kind:"terminal",success:outcome.success}:{kind:"pending"};
    const previous=node.edges.get(moveKey);
    if(previous&&previous.kind!=="pending"){
      // A later visit with less remaining ply allowance can stop before an
      // already inspected reply. That adds no evidence and cannot erase it.
      if(next.kind==="pending")return this.get(parent);
      if(previous.kind!==next.kind||previous.key!==next.key||previous.success!==next.success)
        throw new Error("Conflicting repeated release edge; a known obligation cannot be replaced");
      return this.get(parent);
    }
    node.edges.set(moveKey,next);
    if(child)this.node(outcome.child).parents.add(parent);
    this.propagate(parent);return this.get(parent);
  }
  noMoves(key){
    const node=this.node(key);
    if(node.moves?.size||node.edges.size)throw new Error("A release position with legal replies cannot be closed as no-moves context");
    node.moves=new Set();
    if(!node.result){node.result=Object.freeze({success:false,blackTurns:0});for(const parent of node.parents)this.propagate(parent);}
    return this.get(key);
  }
  get(key){return this.nodes.get(key)?.result??undefined;}
  propagate(key){
    const queue=[key];
    while(queue.length){
      const current=queue.pop(),node=this.nodes.get(current);
      // An empty legal list is not a vacuous successful release. The caller
      // records its missing external Black tempo explicitly through noMoves.
      if(node.result||!node.moves?.size||node.edges.size!==node.moves.size)continue;
      let complete=true,success=true,blackTurns=1;
      for(const move of node.moves){
        const edge=node.edges.get(move);
        if(!edge||edge.kind==="pending"){complete=false;break;}
        if(edge.kind==="terminal"){success&&=edge.success;continue;}
        const child=this.nodes.get(edge.key)?.result;
        if(!child){complete=false;break;}
        success&&=child.success;blackTurns=Math.max(blackTurns,1+child.blackTurns);
      }
      if(!complete)continue;
      node.result=Object.freeze({success,blackTurns});queue.push(...node.parents);
    }
  }
}
