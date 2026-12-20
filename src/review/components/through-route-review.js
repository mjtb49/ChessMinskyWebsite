import { componentLineBindings } from "../../playback/component-lines.js";
import { geometryFingerprint } from "./capture-review.js";
import { PositionStore } from "../../chess/position-store.js";
import { SparseGame } from "../../chess/game.js";
import { groupBishopConfigurations } from "./review-configurations.js";
import { BISHOP_LOCK_SOURCE, reviewBishopLock } from "../../strategy/black/pawn-chain-ports.js";

// Ports copied from the source component flags; mergers already carry their
// straight-through path in the main-line metadata. No paths inferred from hulls.
const routes = [
  {id:"crossing-nw",source:"transitions/crossing.txt",label:"Transition crossing · NW diagonal",from:[43,1],to:[0,44]},
  {id:"crossing-ne",source:"transitions/crossing.txt",label:"Transition crossing · NE diagonal",from:[0,0],to:[43,43]},
  ...componentLineBindings.filter(b=>b.line.passThrough).map(b=>({id:`${b.id}-straight`,source:b.source,label:`${b.label} · straight through`,...b.line.passThrough})),
  ...[["l_leak","L (leak)",11],["l_no_leak","L (no leak)",11],["r_leak","R (leak)",19],["r_no_leak","R (no leak)",11]].map(([stem,name,x])=>({id:`pipe-${name.replace(/[^a-z0-9]/gi,"-")}`,source:`misc/pipe_${stem}.txt`,label:`Pipe crossing ${name}`,from:[x,0],to:[x,37]})),
  {id:"bishop-lock-through",source:"transitions/bishop_lock.txt",label:"Open bishop lock · through pipe",from:[4,0],to:[4,17]},
  {id:"vertical-pipe-through",source:"misc/pipe_quantum.txt",label:"Repeated vertical pipe · 33 quanta",repeat:[0,1],from:[1,0],to:[1,32]},
  {id:"diagonal-pipe-ne-through",source:"transitions/diagonal_pipe_quantum.txt",label:"Repeated diagonal pipe · NE · 33 quanta",repeat:[1,1],from:[0,0],to:[32,32]},
  {id:"diagonal-pipe-nw-through",source:"transitions/diagonal_pipe_quantum.txt",label:"Repeated diagonal pipe · NW · 33 quanta",repeat:[-1,1],from:[0,0],to:[-32,32]},
];
export const throughRouteBindings = routes.flatMap(route=>[
  {...route,label:`Through-route · ${route.label}`},
  {...route,id:`${route.id}-reverse`,label:`Through-route · ${route.label} · reverse`,from:route.to,to:route.from},
]);

export async function createThroughRouteCatalogue(templates, binding, {fingerprintProbes=true}={}) {
  const template=templates.find(t=>t.source===binding.source);
  if(!template) throw new Error(`Missing through-route template: ${binding.source}`);
  const pieces=[];
  for(let n=0;n<(binding.repeat ? 33 : 1);n++) for(const [x,y,p] of template.pieces)
    pieces.push([x+n*(binding.repeat?.[0]??0),y+n*(binding.repeat?.[1]??0),p]);
  const direction=binding.to.map((v,i)=>Math.sign(v-binding.from[i]));
  const start=binding.from.map((v,i)=>v-direction[i]), exit=binding.to.map((v,i)=>v+direction[i]);
  // Use one coordinate frame for every path through the same component so
  // annotations remain meaningful when the entry direction is changed.
  const ports=binding.repeat ? [] : throughRouteBindings.filter(r=>r.source===binding.source).flatMap(r=>{
    const d=r.to.map((v,i)=>Math.sign(v-r.from[i]));
    return [r.from.map((v,i)=>v-d[i]),r.to.map((v,i)=>v+d[i])];
  });
  const repeatEnds=binding.repeat ? throughRouteBindings.filter(r=>r.source===binding.source && r.repeat?.join()===binding.repeat.join()).flatMap(r=>{
    const d=r.to.map((v,i)=>Math.sign(v-r.from[i]));
    return [r.from.map((v,i)=>v-d[i]),r.to.map((v,i)=>v+d[i])];
  }) : [];
  const coords=[...pieces,start,exit,...ports,...repeatEnds], minX=Math.min(...coords.map(p=>p[0]))-2,minY=Math.min(...coords.map(p=>p[1]))-2;
  const shift=p=>[p[0]-minX,p[1]-minY];
  const queen=shift(start), endpoint=shift(exit), from=shift(binding.from), to=shift(binding.to);
  const board=pieces.map(([x,y,p])=>[x-minX,y-minY,p]);
  if(board.some(([x,y])=>x===queen[0] && y===queen[1])) throw new Error("Through-route entry is occupied.");
  board.push([...queen,"queensW"]);
  if(new Set(board.map(([x,y])=>`${x},${y}`)).size!==board.length) throw new Error("Repeated route has overlapping pieces.");
  const bounds={minX:0,minY:0,maxX:Math.max(...coords.map(p=>p[0]-minX))+2,maxY:Math.max(...coords.map(p=>p[1]-minY))+2};
  const geometry={source:`Through-route review: ${binding.id} / ${binding.source}`,width:bounds.maxX+1,height:bounds.maxY+33,pieceCount:board.length,
    pieces:board.map(([x,y,p])=>[x,y+32,p])};
  const manifest={id:`review-${binding.id}`,label:binding.label,tutorial:true,pieceCount:board.length,bounds,chunkSize:16384,
    maxComponentWidth:geometry.width,maxComponentHeight:geometry.height,chunks:{"0,-1":{file:"in-memory"}},
    lines:[],registerRays:{},states:[],stateEntries:[],startState:null,fiftyMoveRule:false,
    markers:{whiteQueenStart:queen,registerQueens:[]},kings:{white:[],black:[]},overview:{components:[],walls:[]}};
  const game=new SparseGame(new PositionStore(manifest,[geometry],"",{"0,-1":[[0,0,0,-32]]}));
  if(await game.pieceAt(...endpoint) || !await game.validatePattern("queensW",queen,endpoint,null))
    throw new Error(`Recorded through-route is blocked: ${binding.label}`);
  const exception="Approval covers this finite piece arrangement for ALL approaches, not a particular route or queen position. The displayed entry/exit is only an optional probe. External guards, joins and arbitrary pipe lengths need separate review; no automatic opponent is enabled.";
  const cases=[{id:`${binding.id}:route`,scope:"through-route",title:"Through-route · approve deviations along the route",prefix:[],steps:[],effect:null,
    conditions:`Review sacrifices and ignorable pawns anywhere in this piece arrangement, regardless of approach direction. The illustrative route passes from (${from}) to (${to}) without a main-line stop.`,exceptions:exception}];
  const distance=Math.max(...to.map((v,i)=>Math.abs(v-from[i])));
  for(let n=0;n<=distance;n++) {
    const square=from.map((v,i)=>v+n*direction[i]);
    cases.push({id:`${binding.id}:stop-${n}`,scope:"deviation-probe",title:`Optional deviation: stop at (${square})`,
      prefix:[{from:queen,to:square,piece:"queensW",captured:null,phase:"deviation",text:"Hypothetical premature stop, not a main-line node."}],steps:[],effect:null,
      conditions:`Black to respond to an early stop at (${square}). No Black waiting move or remote guard is invented.`,exceptions:exception});
  }
  const route={from,to,entry:queen,exit:endpoint,repeat:binding.repeat??null,sourceOffset:[minX,minY]};
  if(binding.source===BISHOP_LOCK_SOURCE) {
    const lock=reviewBishopLock({route});
    cases.push({id:`${binding.id}:locked`,scope:"post-lock",title:"Locked bishop lock · after down-left closure",prefix:[
      {from:queen,to:endpoint,piece:"queensW",captured:null,phase:"setup",text:"Place the queen outside the lock; its location does not restrict this review."},
      {from:lock.from,to:lock.to,piece:"bishopsB",captured:null,phase:"setup",text:"Close the bishop lock diagonally down-left (existing convention)."}
    ],steps:[],effect:null,
    conditions:"Review the closed lock for all queen approaches and sacrifices. This is the post-closure defensive arrangement, not a new main-line stop. King waiting moves and required external guards remain obligations.",exceptions:exception});
  }
  if(fingerprintProbes)for(const item of cases) item.fingerprint=await geometryFingerprint({geometry,route:{from,to},item});
  const catalogue=await groupBishopConfigurations({geometry,manifest,cases,generic:true,bindingId:binding.id,transit:true,componentSource:binding.source,
    route,reviewBounds:bounds,landmarks:{}},`${binding.source}:through:${binding.repeat?.join(",")??"component"}`);
  if(binding.source===BISHOP_LOCK_SOURCE) {
    const closed=reviewBishopLock(catalogue).to.join(",");
    for(const configuration of catalogue.configurations)
      configuration.label=configuration.bishops.includes(closed) ? "Locked bishop lock · down-left" : "Open bishop lock";
  }
  return catalogue;
}
