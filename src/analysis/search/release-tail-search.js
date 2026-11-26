// Exact, bounded completion of a short release tail. Chess legality, policy,
// safety and the actual non-state-queen endpoint belong to the supplied step
// evaluator. No Black move is sampled, omitted or replaced by a pass here.
export function verifyReleaseTail(root,{
  moves,advance,keyOf=()=>null,maxBlackTurns=2,maxEdges=256,
  onLeaf=()=>{},onPending=()=>{},onReuse=()=>{},solved=new Map(),
}={}) {
  if(typeof moves!=="function"||typeof advance!=="function"||typeof keyOf!=="function")
    throw new Error("Tail verification needs move, step and exact-key functions.");
  if(!Number.isSafeInteger(maxBlackTurns)||maxBlackTurns<1||!Number.isSafeInteger(maxEdges)||maxEdges<0)
    throw new Error("Invalid tail verification limits.");
  const counts={closed:false,edges:0,rootRepliesTested:0,positions:0,endpoints:0,terminals:0,
    failures:0,unresolved:0,pending:0,cycles:0,transpositionHits:0,maximumBlackTurns:0};
  // A caller may share positive certificates only within one immutable policy,
  // geometry and identity baseline, using keys that preserve all future play.
  // Unfinished searches and failures never enter this cache.
  const active=new Set();
  const defer=(node,reason,extra={})=>{counts.pending++;onPending(node,{reason,...extra});return null;};
  const visit=(node,depth)=>{
    const signature=keyOf(node),remaining=maxBlackTurns-depth;
    if(signature!==null&&solved.has(signature)&&solved.get(signature)<=remaining){
      counts.transpositionHits++;onReuse(node,{signature,blackTurns:solved.get(signature)});return solved.get(signature);
    }
    if(signature!==null&&active.has(signature)){
      counts.cycles++;return defer(node,"cycle");
    }
    if(remaining===0)return defer(node,"depth-limit");
    if(counts.edges===maxEdges)return defer(node,"edge-limit");
    const candidates=moves(node);
    if(!Array.isArray(candidates))throw new Error("Tail move enumeration must return an array.");
    counts.positions++;
    if(!candidates.length){counts.unresolved++;onLeaf({kind:"unresolved",node,reason:"no-black-moves"});return null;}
    if(signature!==null)active.add(signature);
    let complete=true,required=1;
    try {
      for(let offset=0;offset<candidates.length;offset++){
        if(counts.edges===maxEdges){defer(node,"edge-limit",{moves:candidates,offset});complete=false;break;}
        const move=candidates[offset],outcome=advance(node,move);
        if(!outcome||!["continue","endpoint","terminal","failure","unresolved"].includes(outcome.kind))
          throw new Error("Tail step returned an unknown outcome.");
        counts.edges++;if(depth===0)counts.rootRepliesTested++;
        counts.maximumBlackTurns=Math.max(counts.maximumBlackTurns,depth+1);
        if(outcome.kind==="continue"){
          if(!outcome.node)throw new Error("A continuing tail step needs its actual successor node.");
          const child=visit(outcome.node,depth+1);
          if(child===null)complete=false;else required=Math.max(required,child+1);
        }else{
          const field={endpoint:"endpoints",terminal:"terminals",failure:"failures",unresolved:"unresolved"}[outcome.kind];
          counts[field]++;onLeaf(outcome,{parent:node,move,blackTurns:depth+1});
          if(outcome.kind==="failure"||outcome.kind==="unresolved")complete=false;
        }
      }
    }finally{if(signature!==null)active.delete(signature);}
    if(!complete)return null;
    if(signature!==null)solved.set(signature,Math.min(solved.get(signature)??Infinity,required));
    return required;
  };
  const required=visit(root,0);counts.closed=required!==null;
  if(counts.closed)counts.requiredBlackTurns=required;
  return counts;
}
