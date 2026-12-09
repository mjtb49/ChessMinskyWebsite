// Original interior ownership. A region partition is a test obligation, not a
// certificate that arbitrary changes to its White walls preserve independence.
import {authoredGateBishopGroups} from "../../strategy/white/white-strategy.js";
import {finiteMoves} from "../../chess/finite-review-board.js";
import {trackBlackComponentActors} from "./black-component-boundary.js";

export const BLACK_INTERIOR_PARTITION_VERSION=3;
const key=p=>p.join(","),point=s=>s.split(",").map(Number);
const diagonal=[[1,1],[1,-1],[-1,1],[-1,-1]],around=[...diagonal,[1,0],[-1,0],[0,1],[0,-1]];
const compare=(a,b)=>a[1]-b[1]||a[0]-b[0];
const inBoardOrder=squares=>Array.from(squares,point).sort(compare).map(key);
const runsOf=squares=>{
  const rows=new Map();for(const s of squares){const [x,y]=point(s);if(!rows.has(y))rows.set(y,[]);rows.get(y).push(x);}
  const runs=[];for(const [y,row]of [...rows].sort((a,b)=>a[0]-b[0])){
    row.sort((a,b)=>a-b);let first=row[0],last=first;
    for(const x of row.slice(1))if(x>last+1){runs.push([y,first,last]);first=last=x;}else last=x;
    if(row.length)runs.push([y,first,last]);
  }return runs;
};
const has=(area,p)=>area.squares?.has(key(p))??area.runs.some(([y,x1,x2])=>p[1]===y&&p[0]>=x1&&p[0]<=x2);
const wallOwnerMaps=new WeakMap();

// Reserve quiet bishop domains and the interior targets exposed immediately
// after one original White capture before filling queen-only route squares.
// This keeps a gate's cross-under rays with that gate even when nearest-seed
// distance would put them on the other side. It is an ownership definition,
// not a certificate for later White wall changes: those are checked each ply.
export function buildInteriorAreas(template,interior){
  const stages=interiorAreaSteps(template,interior);
  let step=stages.next();
  while(!step.done)step=stages.next();
  return step.value;
}

export function* interiorAreaSteps(template,interior){
  let groups=template.gateBishopGroups??authoredGateBishopGroups(template.source);
  if(!interior.size&&!groups.length)return [];
  if(!groups.length)return [{id:"interior-1",index:0,label:"Interior 1",gateBishopGroups:[],runs:runsOf(interior)}];
  if(template.source==="state_blocks/gate_bottom_to_top.txt")return [
    {id:"interior-1",index:0,label:"Interior 1",gateBishopGroups:[groups[0]],runs:runsOf([...interior].filter(at=>point(at)[1]<=21))},
    {id:"interior-2",index:1,label:"Interior 2",gateBishopGroups:[groups[1]],runs:runsOf([...interior].filter(at=>point(at)[1]>=22))},
  ];
  if(/^transitions\/transition_exit(?:_with_white_input|_r_with_white_input)?\.txt$/.test(template.source)){
    if([...interior].some(at=>point(at)[0]===22))throw new Error(`The Exit x22 entrance must remain outside its interior in ${template.source}.`);
    return [
      {id:"interior-1",index:0,label:"Interior 1",gateBishopGroups:[groups[0]],runs:runsOf([...interior].filter(at=>point(at)[0]<22))},
      {id:"interior-2",index:1,label:"Interior 2",gateBishopGroups:[groups[1]],runs:runsOf([...interior].filter(at=>point(at)[0]>22))},
    ];
  }
  // The clock's middle bishop chamber lies outside the queen-route interior.
  // Follow its entire quiet chamber before reserving capture-exposed interior
  // targets. Keep those off-mask seeds while filling the queen-route squares,
  // so normal and START placements give the same gate ownership. The returned
  // colored runs still cover exactly the original interior, never blue entries.
  const wholeQuietChambers=/^transitions\/fifty_move_rule_gate(?:_start)?\.txt$/.test(template.source);
  let gateGroups=groups.map(group=>[group]);
  if(template.source==="state_blocks/jz.txt"){
    const dual=gateGroups.filter(groups=>groups[0].some(p=>key(p)==="62,55"||key(p)==="40,55"));
    gateGroups=gateGroups.filter(groups=>!dual.includes(groups));if(dual.length)gateGroups.push(dual.flat());
  }
  const areas=gateGroups.map(gateBishopGroups=>({gateBishopGroups:gateBishopGroups.map(group=>group.map(p=>[...p])),
    seed:gateBishopGroups.flat().sort(compare)[0],squares:new Set()})).sort((a,b)=>compare(a.seed,b.seed));
  const gateSquares=new Set(groups.flat().map(key));
  const board=new Map(template.pieces.filter(([x,y,piece])=>piece!=="bishopsB"||!gateSquares.has(`${x},${y}`)).map(([x,y,piece])=>[`${x},${y}`,piece]));
  const bounds={minX:0,minY:0,maxX:template.width-1,maxY:template.height-1};
  const owner=new Map();
  for(const [index,area]of areas.entries()){
    yield;
    area.id=`interior-${index+1}`;area.index=index;area.label=`Interior ${index+1}`;
    const queue=area.gateBishopGroups.flat().map(key),seen=new Set(queue),captures=new Set();
    for(const at of queue)if(wholeQuietChambers||interior.has(at))area.squares.add(at);
    for(let cursor=0;cursor<queue.length;cursor++){
      if(cursor && cursor%128===0)yield;
      for(const at of finiteMoves(point(queue[cursor]),"bishopsB",board,bounds)){
        if(board.get(at)?.endsWith("W")){captures.add(at);continue;}
        if((wholeQuietChambers||interior.has(at))&&!seen.has(at)){area.squares.add(at);seen.add(at);queue.push(at);}
      }
    }
    if(wholeQuietChambers)area.gateQuietRuns=runsOf(seen);
    for(const capture of captures){
      const after={get:at=>at===capture?undefined:board.get(at),has:at=>at!==capture&&board.has(at)};
      for(const at of finiteMoves(point(capture),"bishopsB",after,bounds))if(interior.has(at))area.squares.add(at);
    }
    for(const at of area.squares){
      if(owner.has(at))throw new Error(`Interior bishop domains overlap in ${template.source} at ${at}.`);
      owner.set(at,area);
    }
  }
  const queue=inBoardOrder(owner.keys());
  for(let cursor=0;cursor<queue.length;cursor++){
    if(cursor && cursor%256===0)yield;
    const at=queue[cursor],from=point(at),area=owner.get(at);
    for(const [dx,dy]of around){const next=key([from[0]+dx,from[1]+dy]);
      if(interior.has(next)&&!owner.has(next)){owner.set(next,area);area.squares.add(next);queue.push(next);}}
  }
  // Authored entrance corridors cut some queen-only scraps off the gate
  // chamber. Attach each whole scrap to the nearest gate; it is not another
  // independently mobile bishop and must not introduce a fictitious gate.
  for(const start of inBoardOrder([...interior].filter(at=>!owner.has(at))))if(!owner.has(start)){
    const pending=[start],seen=new Set(pending);
    for(let cursor=0;cursor<pending.length;cursor++){
      const from=point(pending[cursor]);for(const [dx,dy]of around){const at=key([from[0]+dx,from[1]+dy]);
        if(interior.has(at)&&!owner.has(at)&&!seen.has(at)){seen.add(at);pending.push(at);}}
    }
    const distance=area=>Math.min(...pending.flatMap(at=>area.gateBishopGroups.flat().map(seed=>Math.max(...point(at).map((n,i)=>Math.abs(n-seed[i]))))));
    const area=[...areas].sort((a,b)=>distance(a)-distance(b)||a.index-b.index)[0];
    for(const at of pending){owner.set(at,area);area.squares.add(at);}
  }
  // The author places the right side of both clock components in Interior 3,
  // including six squares west of file 18. The upper-left gate keeps
  // (18,20). Restrict the transfer to the existing colored squares.
  if(wholeQuietChambers){
    for(const area of areas){
      const right=area.gateBishopGroups.some(group=>group.some(at=>key(at)==="30,18"));
      const upper=area.gateBishopGroups.some(group=>group.some(at=>key(at)==="8,22"));
      area.index=right?2:upper?1:0;area.id=`interior-${area.index+1}`;area.label=`Interior ${area.index+1}`;
    }
    areas.sort((a,b)=>a.index-b.index);
    const rightGate=areas[2],extraSquares=new Set(["15,26","16,26","17,26","16,25","17,25","17,24"]);
    for(const area of areas.slice(0,2)){
      for(const at of area.squares){
        if(interior.has(at)&&at!=="18,20"&&(point(at)[0]>=18||extraSquares.has(at))){
          area.squares.delete(at);
          rightGate.squares.add(at);
        }
      }
    }
  }
  const partition=areas.map(({squares,seed,...area})=>({...area,runs:runsOf([...squares].filter(at=>interior.has(at)))}));
  if(template.source==="state_blocks/jz.txt"){
    // The author separates the JA/JB side chambers from the central dual gate.
    // Both gate bishops stay in the center; neither side chamber acquires a
    // duplicate bishop identity. Other IDs and their geometry remain intact.
    const parent=partition.find(area=>area.id==="interior-5");
    const band=(id,index,label,xBand,gateBishopGroups)=>({...parent,id,index,label,gateBishopGroups,parentInteriorId:parent.id,xBand,
      runs:parent.runs.flatMap(([y,x1,x2])=>{
        const first=Math.max(x1,xBand[0]??-Infinity),last=Math.min(x2,xBand[1]??Infinity);
        return first<=last?[[y,first,last]]:[];
      })});
    const center=band(parent.id,parent.index,"Interior 5",[37,65],parent.gateBishopGroups);
    return [...partition.map(area=>area===parent?center:area),
      band("interior-7",6,"Interior 7",[null,36],[]),
      band("interior-8",7,"Interior 8",[66,null],[])];
  }
  if(template.source!=="state_blocks/black_input_gate.txt")return partition;
  // Keep existing IDs/colors and nearest-wall ownership tie order. The author
  // separates this gate's lower chamber from its upper chamber at y=67/68.
  return partition.flatMap(area=>area.id!=="interior-4"?[area]:[
    {...area,label:"Interior 4",runs:area.runs.filter(([y])=>y<=67)},
    {...area,id:"interior-7",index:6,label:"Interior 7",gateBishopGroups:[],runs:area.runs.filter(([y])=>y>=68)},
  ]);
}

export function interiorAreaAt(regions,square){
  return regions?.interiorAreas?.find(area=>has(area,square))?.id??null;
}

function wallOwnerAt(regions){
  if(wallOwnerMaps.has(regions))return wallOwnerMaps.get(regions);
  const groups=new Map(),split=regions.interiorAreas.some(area=>area.parentInteriorId);
  for(const area of regions.interiorAreas){
    const id=area.parentInteriorId??area.id;
    if(!groups.has(id))groups.set(id,[]);
    for(const run of area.runs)groups.get(id).push(run);
  }
  const seeds=[],b=regions.bounds;
  for(const [id,runs] of groups){
    // A subdivided parent originally seeded the queue in row/file order.
    if(split)runs.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    for(const [y,left,right] of runs){
      if(y<b.minY-1||y>b.maxY+1)continue;
      const x1=Math.max(left,b.minX-1),x2=Math.min(right,b.maxX+1);
      if(x1<=x2)seeds.push({id,y,x1,x2});
    }
  }
  // With all eight neighbours open, the length of the shortest path to a
  // seed is its Chebyshev distance. The first seed in queue order wins a
  // tie. Each horizontal run supplies that distance without flooding empty
  // positions or allocating a rectangle, even on a very large component.
  function nearest(x,y){
    if(groups.size<=1)return seeds[0]?.id??null;
    let best=Infinity,first=-1,seedX;
    for(let i=0;i<seeds.length;i++){
      const s=seeds[i],distance=Math.max(Math.abs(y-s.y),s.x1-x,x-s.x2);
      if(distance>=best)continue;
      best=distance;first=i;seedX=Math.max(s.x1,x-distance);
    }
    if(first<0)return null;
    const winner=seeds[first];
    // Repeated seeds retain their first queue position and last assigned
    // owner. Authored partitions are disjoint; joined/imported runs can
    // still present the same square more than once.
    for(let j=seeds.length-1;j>first;j--){
      const s=seeds[j];
      if(s.y===winner.y && seedX>=s.x1 && seedX<=s.x2)return s.id;
    }
    return winner.id;
  }
  wallOwnerMaps.set(regions,nearest);
  return nearest;
}

// IDs include the original placement, so equally named regions in joined
// components stay distinct. Wall actors inherit the nearest original interior
// of their component. This is an immutable assignment, not a safety claim:
// all their legal destinations are checked on Black turns. Actual crossings
// and occupancy are checked after every ply. Queens are exempt.
export function compileBlackInteriorPartition({boundary,regions,parts=null}={}){
  if(!boundary?.actors)throw new Error("Interior ownership needs original Black component actors.");
  const components=(parts?.length?parts:[{source:boundary.source,offset:[0,0],regions}]).filter(part=>part.regions?.interiorAreas?.length);
  const areas=components.flatMap(part=>(part.regions.interiorAreas??[]).map(area=>({...area,localId:area.id,
    id:`${part.source??part.regions.source}@${(part.offset??[0,0]).join(",")}/${area.id}`,source:part.source??part.regions.source,offset:part.offset??[0,0]})));
  const rows=new Map(),gates=new Map();
  for(const area of areas){
    const [ox,oy]=area.offset;
    for(const [y,x1,x2] of area.runs){
      const rank=y+oy;
      if(!rows.has(rank))rows.set(rank,[]);
      rows.get(rank).push([x1+ox,x2+ox,area.id]);
    }
    for(const group of area.gateBishopGroups??[])for(const [x,y] of group){
      const at=`${x+ox},${y+oy}`;
      if(!gates.has(at))gates.set(at,area.id);
    }
  }
  const areaAt=([x,y])=>{
    if(!Number.isInteger(x))return null;
    const row=rows.get(y);
    for(let i=(row?.length??0)-1;i>=0;i--){
      const [left,right,id]=row[i];
      if(x>=left&&x<=right)return id;
    }
    return null;
  };
  const actorAreas=new Map(boundary.actors.map(actor=>{
    const gate=gates.get(key(actor.origin));
    const part=components.find(part=>{
      const o=part.offset??[0,0],b=part.regions.bounds;
      return (part.source??part.regions.source)===actor.owner?.source&&actor.origin[0]>=b.minX+o[0]&&actor.origin[0]<=b.maxX+o[0]
        &&actor.origin[1]>=b.minY+o[1]&&actor.origin[1]<=b.maxY+o[1];
    });
    const authored=part?.source==="state_blocks/gate_bottom_to_top.txt"?areas.find(area=>area.source===part.source&&key(area.offset)===key(part.offset??[0,0])
      &&area.localId===(actor.origin[1]-(part.offset??[0,0])[1]<=21?"interior-1":"interior-2"))?.id:null;
    const direct=authored??gate??areaAt(actor.origin);
    if(direct || !part)return [actor.id,direct??null];
    const localOrigin=actor.origin.map((n,i)=>n-(part.offset??[0,0])[i]);
    let wallLocal=wallOwnerAt(part.regions)(...localOrigin);
    if(wallLocal){const band=part.regions.interiorAreas.find(area=>area.parentInteriorId===wallLocal
      &&localOrigin[0]>=(area.xBand[0]??-Infinity)&&localOrigin[0]<=(area.xBand[1]??Infinity));if(band)wallLocal=band.id;}
    const wall=wallLocal?`${part.source??part.regions.source}@${(part.offset??[0,0]).join(",")}/${wallLocal}`:null;
    return [actor.id,wall];
  }));
  const bounds=boundary.components.reduce((out,c)=>({minX:Math.min(out.minX,c.minX),maxX:Math.max(out.maxX,c.maxX),
    minY:Math.min(out.minY,c.minY),maxY:Math.max(out.maxY,c.maxY)}),{minX:Infinity,maxX:-Infinity,minY:Infinity,maxY:-Infinity});
  return {version:BLACK_INTERIOR_PARTITION_VERSION,areas,actorAreas,bounds,areaAt};
}

export function checkBlackInteriorPartition(board,{baseline,boundary,history=[],trackedStates=null,blackToMove=true}={}){
  const violations=[];
  if(!baseline||baseline.areas.length<2)return {ok:true,violations};
  const states=trackedStates??trackBlackComponentActors(boundary,boundary.actorLocations,history,baseline);
  for(const {actor,at,captured,firstInteriorCrossing}of states){
    const fromArea=baseline.actorAreas.get(actor.id);if(!fromArea)continue;
    const details={actorId:actor.id,piece:actor.piece,origin:[...actor.origin],from:at?[...at]:null,fromArea};
    // History is checked too: an immediate recapture cannot erase a played
    // crossing imported from a saved witness or a manually edited history.
    if(firstInteriorCrossing){const {move,toArea,recordedPly}=firstInteriorCrossing;
      violations.push({kind:"black-piece-crossed-interior",...details,from:[...move.from],to:[...move.to],toArea,move,recordedPly,actualMovePlayed:true});}
    if(captured||!at||board.get(key(at))!==actor.piece)continue;
    const currentArea=baseline.areaAt(at);
    if(currentArea&&currentArea!==fromArea){violations.push({kind:"black-piece-in-other-interior",...details,to:[...at],toArea:currentArea,actualMovePlayed:false});continue;}
    // An available target is a threat only on Black's next turn. White may
    // remove an off-turn threat before it can be played; actual crossings and
    // wrong-area occupancy above remain forbidden after every single ply.
    if(!blackToMove)continue;
    for(const target of finiteMoves(at,actor.piece,board,baseline.bounds,true)){
      const to=point(target),toArea=baseline.areaAt(to);if(!toArea||toArea===fromArea)continue;
      violations.push({kind:"black-piece-can-reach-other-interior",...details,to,toArea,actualMovePlayed:false});
    }
  }
  return {ok:violations.length===0,violations};
}
