import {firstAtLeast,queenLineKey} from "./board-geometry.js";

export function leakSquares(store) {
  const leaks=[];
  for(const part of store.manifest.overview?.components??[]){
    const source=store.templates[part[0]].source;
    const x=source==="misc/pipe_l_leak.txt" ? 11 : source==="misc/pipe_r_leak.txt" ? 19 : null;
    if(x!==null)leaks.push({point:[part[1]+x,part[2]+21],part,source});
  }
  return leaks;
}

// White checks only the file below or above her state queen. Black can
// also need the rank and both diagonals. Build each index on first use and
// restore placement order when several lines supply candidate defenses.
const leakIndexes=new WeakMap();
export function alignedLeakSquares(store,[x,y],{fileOnly=false,rays=null}={}){
  let index=leakIndexes.get(store);
  if(!index){
    index={leaks:leakSquares(store),lines:[],ordered:new Map()};
    leakIndexes.set(store,index);
  }
  const found=[];
  for(let kind=0;kind<(fileOnly?1:4);kind++){
    let lines=index.lines[kind];
    if(!lines){
      lines=index.lines[kind]=new Map();
      for(const [i,{point:[a,b]}] of index.leaks.entries()){
        const key=queenLineKey(a,b,kind);
        if(!lines.has(key))lines.set(key,[]);
        lines.get(key).push(i);
      }
    }
    const key=queenLineKey(x,y,kind),line=lines.get(key);
    if(!line)continue;
    // The state queen's eight rays already identify the first blocker
    // in each direction. Keep the blocker itself for the ordinary target
    // checks. A single diagonal can contain thousands of farther leaks.
    const axis=kind===0?1:0,origin=axis===1?y:x;
    let min=-Infinity,max=Infinity;
    if(rays)for(const {blockerSquare:p} of rays){
      if(!p||queenLineKey(p[0],p[1],kind)!==key)continue;
      if(p[axis]<origin)min=p[axis];
      else max=p[axis];
    }
    if(line.length>16&&(min!==-Infinity||max!==Infinity)){
      let sorted=index.ordered.get(line);
      if(!sorted){
        sorted=line.map(i=>[index.leaks[i].point[axis],i]).sort((a,b)=>a[0]-b[0]);
        index.ordered.set(line,sorted);
      }
      for(let j=firstAtLeast(sorted,0,min);j<sorted.length&&sorted[j][0]<=max;j++)
        if(sorted[j][0]!==origin)found.push(sorted[j][1]);
      continue;
    }
    for(const i of line){
      const {point}=index.leaks[i];
      if(point[axis]!==origin&&point[axis]>=min&&point[axis]<=max)found.push(i);
    }
  }
  if(!fileOnly||rays)found.sort((a,b)=>a-b);
  return found.map(i=>index.leaks[i]);
}

// Query original component rectangles by inclusive square coordinates.
// A stable source predicate shares its indexes across searches on a store.
const indexes = new WeakMap();

export function overviewPlacements(store, accepts, minX, maxX, minY, maxY) {
  let byType = indexes.get(store);
  if (!byType) { byType = new Map(); indexes.set(store, byType); }
  let index = byType.get(accepts);
  if (!index) {
    const rows = [];
    let width = 1, height = 1;
    const components = store.manifest.overview?.components ?? [];
    for (const [order, part] of components.entries()) {
      const [id, x, y] = part;
      const t = store.templates[id];
      if (!accepts(t.source)) continue;
      rows.push({id, x, y, t, part, order});
      width = Math.max(width, t.width);
      height = Math.max(height, t.height);
    }
    index = {x: rows.slice().sort((a,b) => a.x-b.x), y: rows.sort((a,b) => a.y-b.y), width, height};
    byType.set(accepts, index);
  }
  const left = firstAtLeast(index.x, "x", minX - (index.width - 1));
  const right = firstAtLeast(index.x, "x", maxX + 1);
  const bottom = firstAtLeast(index.y, "y", minY - (index.height - 1));
  const top = firstAtLeast(index.y, "y", maxY + 1);
  // Search the narrower set of origins, then check the actual dimensions.
  const alongX = right - left <= top - bottom;
  const axis = alongX ? index.x : index.y;
  const end = alongX ? right : top, result = [];
  for (let i = alongX ? left : bottom; i < end; i++) {
    const row = axis[i];
    if (row.x <= maxX && minX - row.x < row.t.width && row.y <= maxY && minY - row.y < row.t.height) result.push(row);
  }
  return result;
}
