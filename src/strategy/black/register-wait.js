import {registerGuidesFor} from "../../playback/abstract-machine.js";
import {blackInputReservedOffsets,blackInputBlockedOffsets} from "../../playback/instruction-lines.js";

const same=(a,b)=>a && b && a[0]===b[0] && a[1]===b[1];
const onRay=(point,ray)=>{
  const t=(point[0]-ray[0])/ray[2];
  return Number.isSafeInteger(t) && t>=0 && point[1]===ray[1]+t*ray[3];
};

// Transport the R1 value-zero origin and its increasing-residue direction
// through the prescribed horizontal/vertical register route. This preserves
// the within-value coordinate on B/C/A/JA/JB as well as on R1 and S. It does
// not materialize the board or enumerate possible input values.
export function registerWaitCandidates(manifest,history) {
  const guide=registerGuidesFor(manifest)[0],rays=manifest.registerRays;
  let at=manifest.markers.registerQueens?.[0];
  if(!at || !guide?.base || !guide.ray || !Number.isSafeInteger(guide.spacing) || guide.spacing<2)return [];
  const register={name:"R1",ray:guide.ray};
  const diagonals=[register,...(rays.C?.length?[{name:"C1",ray:rays.C.at(-1)}]:[]),
    ...["S","A","B","JA","JB"].flatMap(name=>(rays[name]??[]).map(ray=>({name,ray})))];
  let frame={...register,base:guide.base,direction:guide.ray.slice(2,4)};
  const project=(base,direction,ray,horizontal)=>{
    const fixed=horizontal?1:0,other=1-fixed;
    const t=(base[fixed]-ray[fixed])/ray[fixed+2];
    const nextBase=[...base],nextDirection=[...direction];
    nextBase[other]=ray[other]+t*ray[other+2];
    nextDirection[other]=direction[fixed]*ray[other+2]/ray[fixed+2];
    return {base:nextBase,direction:nextDirection};
  };
  for(const move of history) {
    if(!same(move.from,at)) {
      if(same(move.to,at) && move.captured)return [];
      continue;
    }
    if(move.piece!=="queensB")return [];
    const destination=diagonals.find(d=>onRay(move.to,d.ray));
    if(!destination)frame=null;
    else if(destination===register)frame={...register,base:guide.base,direction:guide.ray.slice(2,4)};
    else if(destination.name==="S")frame={...destination,...project(guide.base,guide.ray.slice(2,4),destination.ray,true)};
    else if(frame) {
      if(move.from[0]===move.to[0] || move.from[1]===move.to[1])
        frame={...destination,...project(frame.base,frame.direction,destination.ray,move.from[1]===move.to[1])};
      else if(!onRay(move.from,destination.ray))frame=null;
      else frame={...frame,...destination};
    }
    at=move.to;
  }
  if(!frame || !onRay(at,frame.ray) || !frame.direction.every(d=>Math.abs(d)===1)
    || !frame.base.every(Number.isSafeInteger))return [];
  const t=(at[0]-frame.base[0])/frame.direction[0];
  if(!Number.isSafeInteger(t) || t<0 || frame.base[1]+t*frame.direction[1]!==at[1])return [];
  const residue=t%guide.spacing,block=t-residue;
  const forbidden=new Set([...blackInputReservedOffsets(manifest),...blackInputBlockedOffsets(manifest)]);
  // Canonical valid residues give a deterministic two-square shuttle (normally
  // 0 <-> 3). If one is blocked in the live board the caller can try another.
  const result=[];
  for(let offset=0;offset<guide.spacing;offset++) {
    if(offset===residue || forbidden.has(offset))continue;
    const distance=block+offset;if(!Number.isSafeInteger(distance))continue;
    const to=frame.base.map((v,i)=>v+distance*frame.direction[i]);
    if(!to.every(Number.isSafeInteger) || !onRay(to,frame.ray))continue;
    if(frame.name==="S" && same(to,frame.ray))continue; // X is not an input residue.
    result.push({from:at,to,fromResidue:residue,toResidue:offset,diagonal:frame.name});
  }
  return result;
}
