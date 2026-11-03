import {ReleasePositionMap} from "./release-position-map.js";

const indexes=new WeakMap();
// Keeping sums and differences exact also makes rank/diagonal membership agree
// with the ordinary scan. Extremely large or noncanonical coordinates use that
// scan instead; exterior squares themselves are never clipped or discarded.
const exact=p=>p.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER/4);
const point=s=>s.split(",").map(Number);

function baselineIndex(base){
  if(indexes.has(base))return indexes.get(base);
  const lines=[new Map(),new Map(),new Map(),new Map()];
  for(const [square]of base){
    const from=point(square);
    if(from.length!==2||!exact(from)||from.join(",")!==square){indexes.set(base,null);return null;}
    const [x,y]=from,keys=[y,x,x-y,x+y];
    for(let axis=0;axis<4;axis++){
      const map=lines[axis];let line=map.get(keys[axis]);if(!line){line=[];map.set(keys[axis],line);}
      line.push({square,from,coordinate:axis===1?y:x});
    }
  }
  for(const map of lines)for(const line of map.values())line.sort((a,b)=>a.coordinate-b.coordinate);
  indexes.set(base,lines);return lines;
}

function lowerBound(line,coordinate){
  let start=0,end=line.length;
  while(start<end){const middle=(start+end)>>>1;if(line[middle].coordinate<coordinate)start=middle+1;else end=middle;}
  return start;
}

function consider(nearest,from,piece,to){
  const dx=from[0]-to[0],dy=from[1]-to[1],distance=Math.max(Math.abs(dx),Math.abs(dy));
  if(!distance||dx!==0&&dy!==0&&Math.abs(dx)!==Math.abs(dy))return;
  const direction=`${Math.sign(dx)},${Math.sign(dy)}`,old=nearest.get(direction);
  if(!old||distance<old.distance)nearest.set(direction,{from,piece,distance});
}

export function nearestReleaseRayPieces(board,to,coordinates=null){
  const nearest=new Map(),index=board instanceof ReleasePositionMap&&exact(to)?baselineIndex(board.base):null;
  if(!index){
    for(const [square,piece]of board)consider(nearest,coordinates?.get(square)??point(square),piece,to);
    return nearest;
  }
  const [x,y]=to,keys=[y,x,x-y,x+y];
  for(let axis=0;axis<4;axis++){
    const line=index[axis].get(keys[axis]);if(!line)continue;
    const coordinate=axis===1?y:x,split=lowerBound(line,coordinate);
    // Skip captured/vacated baseline squares, but keep their original rank.
    // A returned piece lives in added and is considered separately below.
    for(let i=split-1;i>=0;i--){
      const entry=line[i];if(board.hidden.has(entry.square))continue;
      consider(nearest,[...entry.from],board.get(entry.square),to);break;
    }
    for(let i=split;i<line.length;i++){
      const entry=line[i];if(entry.coordinate===coordinate||board.hidden.has(entry.square))continue;
      consider(nearest,[...entry.from],board.get(entry.square),to);break;
    }
  }
  for(const [square,piece]of board.added)consider(nearest,coordinates?.get(square)??point(square),piece,to);
  return nearest;
}
