import {finiteMoves,inBounds} from "../../chess/finite-review-board.js";

// These are the generator's named special rays, in template coordinates.
// The compact browser templates omit flags; review-context tests compare these
// definitions with the source flags so a redesign cannot silently keep old rays.
export const registerGuardRays={
  "state_blocks/jz.txt":{JA:[25,52,-1,1],JB:[77,50,1,-1]},
  "state_blocks/black_input_gate.txt":{S:[35,48,1,-1]},
};

export function externalGuard(source,name,bounds) {
  const ray=registerGuardRays[source]?.[name];
  if(!ray) throw new Error("Unknown register guarding diagonal.");
  const [x,y,dx,dy]=ray;
  let n=0;
  while(inBounds([x+n*dx,y+n*dy],bounds)) n++;
  return {name,from:[x+n*dx,y+n*dy],direction:[-dx,-dy],ray,
    assumption:`When a refutation needs a recapture along ${name}, the register queen must already be able to make it: its approach is clear and moving it abandons no other required defense. This does not assert continuous guarding or grant an extra preparation move.`};
}

// Guard choices belong to physical configurations, not a Cartesian product of
// review scenarios. Unknown/manual configurations receive no remote resource.
export function configurationGuardContext(catalogue,configuration,review) {
  const id=typeof configuration==="string" ? configuration : configuration?.configurationId??configuration?.id;
  const item=catalogue.cases?.find(c=>(c.configurationId??c.id)===id);
  const name=Object.hasOwn(review.configurationGuards??{},id) ? review.configurationGuards[id] : "";
  const localQueen=item?.setup?.some(([,p])=>p==="queensB");
  const allowed=Boolean(item && registerGuardRays[catalogue.componentSource]?.[name] && !localQueen);
  return {...catalogue,externalGuards:allowed ? [externalGuard(catalogue.componentSource,name,catalogue.manifest.bounds)] : []};
}

// The boundary marker is NOT a queen at a guessed finite distance. Until its
// first capture, only the specified incoming ray is available. After entering
// the component, the actual queen occupies its capture square normally.
export function guardAttacks(guard,board,bounds) {
  const result=new Set();
  for(let n=1;;n++) {
    const at=guard.from.map((v,i)=>v+n*guard.direction[i]);
    if(!inBounds(at,bounds)) break;
    const k=at.join(","); result.add(k);
    if(board.has(k)) break;
  }
  return result;
}

export function guardedMoves(from,piece,board,bounds,guards=[],ignoredBlack=new Set()) {
  const guard=guards.find(g=>g.from.join()===from.join() && piece==="queensB");
  if(!guard) return finiteMoves(from,piece,board,bounds,false,ignoredBlack);
  return new Set([...guardAttacks(guard,board,bounds)].filter(k=>!board.get(k)?.endsWith("B")));
}

export function addGuardThreats(threats,pieces,bounds,guards=[]) {
  const result=new Map([...threats].map(([k,v])=>[k,[...v]]));
  const board=new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  for(const guard of guards) for(const square of guardAttacks(guard,board,bounds)) {
    if(!result.has(square)) result.set(square,[]);
    if(!result.get(square).some(p=>p.join()===guard.from.join())) result.get(square).push(guard.from);
  }
  return result;
}
