import {originalDeviationRegions,originalDeviationRegionSteps,interiorAreaAt} from "../analysis/components/black-deviation-regions.js";
import {overviewPlacements} from "../chess/overview-placements.js";

const masks=new WeakMap();
const isMachineGate=source=>source!=="state_caps/halt_state_top.txt" && (source?.startsWith("state_blocks/") || /_state_(?:top|middle|bottom)\.txt$/.test(source));
function interior(template) {
  if(!isMachineGate(template.source))return null;
  if(!masks.has(template)) {
    const regions=originalDeviationRegions(template),cells=regions.interior;
    const rows=new Map();
    for(const key of cells){
      const [x,y]=key.split(",").map(Number);
      if(!rows.has(y))rows.set(y,[]);
      rows.get(y).push(x);
    }
    masks.set(template,cells.size?{cells,rows,regions,roofColumns:new Map()}:null);
  }
  return masks.get(template);
}

// A march opening must face free space. A cap receiving a pair from above
// must connect to its outward face without dropping the travellers into a
// gate chamber. The original interior stays fixed after its pawns have moved.
export function floorFacesInterior(t,x,y) {
  const cells=interior(t)?.cells;
  return Boolean(cells && [-1,0,1].some(dx=>cells.has([x+dx,y-1].join())));
}

export function roofOverInterior(t,x,y) {
  const model=interior(t);
  if(!model||x<0||x>=t.width||y<=0||y>t.height)return false;
  let column=model.roofColumns.get(x);
  if(!column){
    column=new Uint8Array(t.height+1);
    // Each square inherits the room below a contiguous wall. An interval
    // of exterior air breaks that connection, including between terraces.
    for(let rank=0;rank<t.height;rank++){
      const at=x+","+rank;
      if(model.cells.has(at)||(column[rank]&&t.pieceMap.has(at)))column[rank+1]=1;
    }
    model.roofColumns.set(x,column);
  }
  return column[y]===1;
}

export function directDividerFile(t,x,y) {
  if(!/_state_(?:middle|bottom)\.txt$/.test(t.source))return true;
  if(roofOverInterior(t,x,y))return false;
  const board=t.pieceMap;
  let rank=y-3;
  while(board.get([x,rank].join())==="queensW")rank--;
  if(board.get([x,rank].join())!=="pawnsW")return false;
  for(let v=rank-1;v>=0;v--)if(board.has([x,v].join()))return false;
  return !floorFacesInterior(t,x,rank);
}

// Test just the part of each queen ray inside a placed component. Length
// of the exterior leg never determines the number of squares scanned.
// A local exception identifies one physical placement and one original pocket.
export function marchGateAt(t,part,x,y) {
  const r=interior(t);
  if(!r || !r.cells.has([x,y].join()))return null;
  const id=interiorAreaAt(r.regions,[x,y]);
  return id?[...part.slice(0,4),id]:null;
}

export function marchGateBelow(t,part,x,y) {
  for(let v=y-1;v>=0;v--){
    const gate=marchGateAt(t,part,x,v);
    if(gate)return gate;
    if(!t.pieceMap.has([x,v].join()))break;
  }
  return null;
}

export function besideMarchEntrance(t,x,y) {
  const r=interior(t)?.regions;
  return Boolean(r && [[-1,0],[1,0],[0,-1],[0,1]].some(([dx,dy])=>r.corridors.has([x+dx,y+dy].join())));
}

export function marchRecaptureGate(game,at,march,interception=game.history.length-1) {
  if(!march?.part)return null;
  const square=at.join(),capture=game.history[interception];
  if(capture?.captured!=="queensW" || capture.to?.join()!==square)return null;
  // The visitor can hold the breach while a register is taken elsewhere.
  // Her last arrival, and the interceptor still on that square, identify
  // the pocket where her escort is allowed to make the recapture.
  const start=march.activations?.[0]?.ply??march.ply;
  let index=interception-1;
  for(;index>=start;index--){
    const move=game.history[index];
    if(move.from?.join()===square)return null;
    if(move.to?.join()===square)break;
  }
  if(index<start || game.history[index].piece!=="queensW")return null;
  return marchGateOnBoard(game.store,at);
}

export function marchGateOnBoard(store,at) {
  const owners=overviewPlacements(store,isMachineGate,at[0],at[0],at[1],at[1]).sort((a,b)=>a.order-b.order);
  for(const {id,x,y,t} of owners){
    const gate=marchGateAt(t,[null,id,x,y],at[0]-x,at[1]-y);
    if(gate)return gate;
  }
  return null;
}

export function crossesMarchInterior(store,from,to,localGate=null) {
  return crossingSteps(store,from,to,localGate,false).next().value;
}

// A long register recapture can touch several previously unseen gates.
// Construct each immutable region in slices while the viewer is active.
export async function checkedMarchCrossing(store,from,to,localGate,checkpoint,isCurrent){
  if(!checkpoint)return crossesMarchInterior(store,from,to,localGate);
  const steps=crossingSteps(store,from,to,localGate,true);
  for(let step=steps.next();;step=steps.next()){
    if(step.done)return step.value;
    await checkpoint();
    if(!isCurrent())return true;
  }
}

function* crossingSteps(store,from,to,localGate,cooperative) {
  const dx=Math.sign(to[0]-from[0]),dy=Math.sign(to[1]-from[1]),steps=Math.max(Math.abs(to[0]-from[0]),Math.abs(to[1]-from[1]));
  // The interior scan steps one square at a time inside each gate. Keep
  // those step indices exact, even from the far side of the safe board.
  // Each subsegment includes its arrival square and excludes its departure.
  if(steps>2**52){
    const junction=[from[0]+dx*2**52,from[1]+dy*2**52];
    if(yield* crossingSteps(store,from,junction,localGate,cooperative))return true;
    return yield* crossingSteps(store,junction,to,localGate,cooperative);
  }
  const boxes=overviewPlacements(store,isMachineGate,Math.min(from[0],to[0]),Math.max(from[0],to[0]),
    Math.min(from[1],to[1]),Math.max(from[1],to[1]));
  for(const {id,t,x,y} of boxes){
    const sx=from[0]-x,sy=from[1]-y;
    let start=1,end=steps;
    if(dx>0){start=Math.max(start,-sx);end=Math.min(end,t.width-1-sx);}
    else if(dx<0){start=Math.max(start,sx-t.width+1);end=Math.min(end,sx);}
    else if(sx<0||sx>=t.width)continue;
    if(dy>0){start=Math.max(start,-sy);end=Math.min(end,t.height-1-sy);}
    else if(dy<0){start=Math.max(start,sy-t.height+1);end=Math.min(end,sy);}
    else if(sy<0||sy>=t.height)continue;
    if(start>end)continue;
    if(cooperative&&!masks.has(t))yield* originalDeviationRegionSteps(t);
    const region=interior(t);
    if(!region)continue;
    if(localGate?.[1]===id && localGate[2]===x && localGate[3]===y && localGate[4]){
      for(let i=start;i<=end;i++){
        const p=[sx+i*dx,sy+i*dy];
        if(region.regions.corridors.has(p.join()) && region.regions.entryRays.some(ray=>
          ray.x===p[0] && (p[1]-ray.y)*ray.direction>=0))return true;
        if(region.cells.has(p.join()) && interiorAreaAt(region.regions,p)!==localGate[4])return true;
      }
      continue;
    }
    if(!dy){
      const first=sx+start*dx,last=sx+end*dx;
      if(region.rows.get(sy)?.some(u=>u>=Math.min(first,last)&&u<=Math.max(first,last)))return true;
    }else for(let i=start;i<=end;i++)
      if(region.cells.has([sx+i*dx,sy+i*dy].join()))return true;
  }
  return false;
}
