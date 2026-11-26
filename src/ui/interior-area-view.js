// One palette and area labels across the component review tools. Historical
// reports without a partition keep their original, single interior overlay.
import {deviationRegions} from "../analysis/components/black-deviation-regions.js";
import {componentName} from "./component-names.js";
const palette=["#e97840","#b777d5","#e5c34e","#54b5aa","#e77caa","#9fb851","#7c92db","#bba17c","#c27663","#b3a5e8","#7cb9ce","#daa76a","#81a67b","#c79bb1","#a8bfa8","#c9ba8d"];
const point=value=>Array.isArray(value)?value:value.split(",").map(Number);

const checkerboards=new WeakMap();
// A repeating two-pixel tile replaces tens of thousands of square draw calls
// at medium zoom. Keep its phase anchored to world square (0,0), even while
// panning through negative coordinates. The caller retains its grid fallback
// for canvas implementations that do not support patterns.
export function paintCheckerboard(doc,ctx,{width,height,scale,origin,light,dark}) {
  if(typeof ctx.createPattern!=="function")return false;
  let patterns=checkerboards.get(ctx);if(!patterns){patterns=new Map();checkerboards.set(ctx,patterns);}
  const colors=`${light}:${dark}`;
  if(!patterns.has(colors)) {
    const tile=doc.createElement("canvas");tile.width=tile.height=2;
    const tileCtx=tile.getContext?.("2d");
    if(!tileCtx){patterns.set(colors,null);return false;}
    tileCtx.fillStyle=light;tileCtx.fillRect(0,0,2,2);tileCtx.fillStyle=dark;
    tileCtx.fillRect(1,0,1,1);tileCtx.fillRect(0,1,1,1);
    patterns.set(colors,ctx.createPattern(tile,"repeat")??null);
  }
  const pattern=patterns.get(colors);if(!pattern)return false;
  const period=2*scale,x=((origin[0]%period)+period)%period,y=((origin[1]%period)+period)%period;
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.imageSmoothingEnabled=false;ctx.fillStyle=pattern;
  ctx.fillRect(-x/scale,-y/scale,width/scale,height/scale);ctx.restore();return true;
}

export function interiorAreaColor(index,alpha="77") {
  return index<palette.length?palette[index]+alpha:`hsl(${Math.round(index*137.508)%360} 64% 62% / ${parseInt(alpha,16)/255})`;
}

// Saved report labels may describe older cuts. Stable IDs/indexes name the
// same colored areas without changing those reports or their ownership data.
export function interiorAreaLabel(area,index=0) {
  const id=area?.localId??area?.areaId??area?.interiorAreaId??area?.id??"";
  const ordinal=/(?:^|\/)interior-([1-9]\d*)$/.exec(id)?.[1];
  return `Interior ${ordinal??((area?.index??index)+1)}`;
}

export function interiorScopeLabel(scope,regions) {
  const id=scope?.areaId??scope?.id;
  const index=regions?.interiorAreas?.findIndex(area=>area.id===id||id?.endsWith(`/${area.id}`))??-1;
  return index>=0?interiorAreaLabel(regions.interiorAreas[index],index):interiorAreaLabel(scope);
}

export function releaseInteriorLabel(areaId,template) {
  if(areaId==="before-capture")return "Before the first pawn capture";
  if(areaId==="no-interior")return "Component without interiors";
  if(areaId==="unknown-owner")return "Critical pawn with unknown interior";
  if(areaId==="unrestricted")return "All local actors";
  const label=interiorScopeLabel({areaId},template?.regions);
  const placement=/^(.*)@(-?\d+,-?\d+)\/interior-\d+$/.exec(areaId);
  if(!placement||placement[1]===template?.source&&placement[2]==="0,0")return label;
  return `${label} of ${componentName(placement[1])} at (${placement[2]})`;
}

export function criticalPawnExplanation(pawn,template) {
  const origin=`(${pawn.origin})`,target=`(${pawn.square})`;
  const capture=pawn.origin.toString()===pawn.square.toString()
    ?`The state queen captured the critical pawn on ${target}.`
    :`The state queen captured the critical pawn on ${target}. The pawn began on ${origin}.`;
  return pawn.areaId?`${capture} Black can now pass or move a piece originally in ${releaseInteriorLabel(pawn.areaId,template)}.`
    :`${capture} The pawn has no assigned original interior.`;
}

export function interiorArrangementLabel(arrangement,regions) {
  const title=arrangement.label??arrangement.id;
  if(!arrangement.interiorAreaId)return title;
  // expandInteriorArrangements appends one area label after the last semicolon.
  const separator=title.lastIndexOf("; "),base=separator>=0?title.slice(0,separator):title;
  return `${base}; ${interiorScopeLabel({areaId:arrangement.interiorAreaId},regions)}`;
}

export function interiorAreaLayers(regions,alpha="77") {
  if(!regions)return [];
  if(regions.interiorAreas?.length)return regions.interiorAreas.map((area,index)=>({
    id:`interior:${area.id}`,areaId:area.id,label:interiorAreaLabel(area,index),
    color:interiorAreaColor(area.index??index,alpha),runs:area.runs??[],
    squares:area.squares?[...area.squares].map(point):null,
  })).sort((a,b)=>Number(a.label.slice(9))-Number(b.label.slice(9)));
  return [{id:"interior",label:"Interior 1",color:interiorAreaColor(0,alpha),
    runs:regions.runs?.interior??[],squares:regions.interior?[...regions.interior].map(point):null}];
}

export function areaLayerSquares(layer) {
  return layer.squares??layer.runs.flatMap(([y,minX,maxX])=>Array.from({length:maxX-minX+1},(_,index)=>[minX+index,y]));
}

const runIndexes=new WeakMap();
function indexedRuns(layer) {
  const source=layer.runs?.length?layer.runs:layer.squares;
  if(!source)return [];
  if(runIndexes.has(source))return runIndexes.get(source);
  let runs;
  if(source===layer.runs)runs=[...source].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  else {
    const rows=new Map();
    for(const at of source){const [x,y]=point(at);if(!rows.has(y))rows.set(y,[]);rows.get(y).push(x);}
    runs=[];
    for(const [y,xs] of [...rows].sort((a,b)=>a[0]-b[0])) {
      xs.sort((a,b)=>a-b);let start=xs[0],end=start;
      for(const x of xs.slice(1)){if(x<=end+1)end=Math.max(end,x);else {runs.push([y,start,end]);start=end=x;}}
      runs.push([y,start,end]);
    }
  }
  runIndexes.set(source,runs);return runs;
}

// Regions are immutable for the lifetime of a loaded fixture. Index their
// compressed rows once, then visit only the rows intersecting the viewport.
// This also supports historical reports that stored individual squares.
export function forEachVisibleRegionRun(layer,bounds,visit) {
  const runs=indexedRuns(layer);let low=0,high=runs.length;
  while(low<high){const mid=(low+high)>>>1;if(runs[mid][0]<bounds.minY)low=mid+1;else high=mid;}
  for(let index=low;index<runs.length&&runs[index][0]<=bounds.maxY;index++) {
    const [y,minX,maxX]=runs[index],left=Math.max(minX,bounds.minX),right=Math.min(maxX,bounds.maxX);
    if(left<=right)visit(y,left,right);
  }
}

const labelIndexes=new WeakMap();
export function interiorAreaLabelAt(regions,at) {
  if(!regions?.interiorAreas)return null;
  let rows=labelIndexes.get(regions);
  if(!rows){rows=new Map();for(const [index,area] of regions.interiorAreas.entries())for(const [y,minX,maxX] of area.runs??[]) {
    if(!rows.has(y))rows.set(y,[]);rows.get(y).push({minX,maxX,label:interiorAreaLabel(area,index)});
  }labelIndexes.set(regions,rows);}
  return rows.get(at[1])?.find(run=>at[0]>=run.minX&&at[0]<=run.maxX)?.label??null;
}

const legends=new WeakMap();
export function renderRegionLegend(doc,node,layers) {
  const signature=JSON.stringify(layers.map(({label,color,swatchClass})=>[label,color,swatchClass]));
  if(legends.get(node)===signature&&node.children.length===layers.length)return;
  node.replaceChildren(...layers.map(layer=>{
    const item=doc.createElement("span"),swatch=doc.createElement("i");
    swatch.setAttribute("style",`background:${/^#[a-f0-9]{8}$/i.test(layer.color)?layer.color.slice(0,7):layer.color}`);swatch.setAttribute("aria-hidden","true");
    if(layer.swatchClass)swatch.className=layer.swatchClass;
    item.append(swatch,doc.createTextNode?doc.createTextNode(layer.label):Object.assign(doc.createElement("span"),{textContent:layer.label}));
    return item;
  }));
  legends.set(node,signature);
}

const reviewLayers=new WeakMap();
export function componentReviewInteriorLayers(catalogue,templates) {
  if(reviewLayers.has(catalogue))return reviewLayers.get(catalogue);
  const template=templates.find(item=>item.source===catalogue.componentSource);
  if(!template)return [];
  const regions=deviationRegions(template),component=catalogue.manifest?.overview?.components?.[0];
  const offset=catalogue.route?.sourceOffset?.map(value=>-value)??component?.slice(1,3)??[0,0];
  const repeat=catalogue.route?.repeat;
  // Through-route review fixtures contain 33 quanta. Their sourceOffset is
  // the original minimum; the separate +32 storage offset is not a board move.
  const layers=interiorAreaLayers(regions).map(layer=>({...layer,runs:Array.from({length:repeat?33:1},(_,index)=>
    layer.runs.map(([y,x1,x2])=>[y+offset[1]+index*(repeat?.[1]??0),x1+offset[0]+index*(repeat?.[0]??0),x2+offset[0]+index*(repeat?.[0]??0)])).flat()}));
  reviewLayers.set(catalogue,layers);return layers;
}
