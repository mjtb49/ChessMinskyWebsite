import {expandPlacementRuns} from "./placement-codec.js";

// Compress only adjacent tuples with the same template, consecutive IDs,
// and a constant coordinate stride. Singletons and pairs keep their old shape.
export function packPlacements(placements) {
  const result = [];
  let index = 0;
  while (index < placements.length) {
    const first = placements[index];
    const [id, template, x, y] = first;
    const next = placements[index + 1];
    let end = index + 1;
    if (first.length===4 && next?.length===4 && next[0] === id + 1 && next[1] === template) {
      const dx = next[2] - x, dy = next[3] - y;
      end++;
      while (end < placements.length) {
        const candidate = placements[end], offset = end - index;
        if (candidate.length!==4 || candidate[0] !== id + offset || candidate[1] !== template ||
            candidate[2] !== x + offset * dx || candidate[3] !== y + offset * dy) break;
        end++;
      }
      if (end - index >= 3 && [dx,dy,(end-index-1)*dx,(end-index-1)*dy].every(Number.isSafeInteger)) {
        result.push([...first, end - index, dx, dy]);
        index = end;
        continue;
      }
    }
    result.push(first);
    index++;
  }
  return result;
}

// On indexed boards the digest covers these exact records. An ordinary
// download and a column-encoded one both reconstruct the same ordered runs.
export function readPlacementRuns(records, expectedCount, compact) {
  if(!compact || expectedCount<32 || records.length===expectedCount)
    return expandPlacementRuns(records,expectedCount);
  let length=0;
  for(const record of records){
    if(record.length===4){length++;continue;}
    const [id,,x,y,count,dx,dy]=record;
    if(record.length!==7 || count<3 || !record.every(Number.isSafeInteger) ||
        ![id+count-1,(count-1)*dx,(count-1)*dy,x+(count-1)*dx,y+(count-1)*dy,length+count]
          .every(Number.isSafeInteger) || length+count>expectedCount)
      throw Error("Invalid position placement run");
    length+=count;
  }
  if(length!==expectedCount)throw Error("Incomplete position chunk");
  let expanded;
  return {length,records,collect:collectRun,expand:()=>expanded??=expandPlacementRuns(records,length)};
}

// Descend only into portions of a stride whose rectangles can participate
// in this point, viewport or ray. Visiting the earlier half first preserves
// the precedence of overlapping components, even with negative strides.
function collectRun(record,box,intersects,result,ray) {
  const [id,t,x,y,count,dx,dy]=record;
  const {left,right,bottom,top}=box;
  if(right<left||top<bottom)return;
  // Along a parallel ray every complete repetition has the same pattern.
  // Inspect the clipped starts, one repetition per sparse edit and one
  // unedited repetition. Even if boxes overlap, any one local blocker has
  // a distinct position in each copy. Later copies cannot put it earlier.
  // A reverse search restores placement order for ties at joins.
  const [u,v]=ray?.direction??[];
  const parallel=ray?.direction && u*dy===v*dx;
  const reverse=parallel && (u*dx<0||v*dy<0);
  const stride=Math.max(Math.abs(dx),Math.abs(dy));
  const span=Math.min(u?right-left:Infinity,v?top-bottom:Infinity);
  let remaining=ray?.masks?1:!parallel?Infinity:!stride?1:ray.limit+Math.floor(span/stride);
  const found=reverse?[]:result;
  function collect(lo,hi) {
    if(!remaining)return;
    const x0=x+lo*dx,x1=x+hi*dx,y0=y+lo*dy,y1=y+hi*dy;
    const minX=Math.min(x0,x1)+left,maxX=Math.max(x0,x1)+right;
    const minY=Math.min(y0,y1)+bottom,maxY=Math.max(y0,y1)+top;
    if(!intersects({minX,minY,maxX,maxY,
      minDifference:Math.min((x0+left)-(y0+top),(x1+left)-(y1+top)),
      maxDifference:Math.max((x0+right)-(y0+bottom),(x1+right)-(y1+bottom)),
      minSum:Math.min((x0+left)+(y0+bottom),(x1+left)+(y1+bottom)),
      maxSum:Math.max((x0+right)+(y0+top),(x1+right)+(y1+top))}))return;
    if(lo===hi){
      const placement=[id+lo,t,x0,y0];
      ray?.masks?.set(placement,record);
      found.push(placement);remaining--;return;
    }
    const mid=lo+Math.floor((hi-lo)/2);
    if(reverse){collect(mid+1,hi);collect(lo,mid);}
    else {collect(lo,mid);collect(mid+1,hi);}
  }
  collect(0,count-1);
  if(reverse)for(let i=found.length-1;i>=0;i--)result.push(found[i]);
}
