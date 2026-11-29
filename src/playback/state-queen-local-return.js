import {queenBends} from "../strategy/black/queen-bends.js";

const radius=12,maxExpanded=96,maxMoves=6;
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const step=to=>({to,captured:null,reason:"Take a safe detour back to a reachable main-line mark."});

// Intersect one unobstructed ray with a bounded window directly, including
// when the two windows are separated by a long pipe.
function* landings(from,ray,center){
  // Valid board coordinates can be more than MAX_SAFE_INTEGER apart. In
  // that case intersect the ray at the far window using exact offsets.
  if(from.some((v,i)=>Math.abs(center[i]-v)>Number.MAX_SAFE_INTEGER-2*radius)){
    const r=BigInt(radius),dir=[ray.dx,ray.dy].map(BigInt);
    let low=1n,high=null;
    if (ray.blockerSquare) {
      const axis = ray.dx ? 0 : 1;
      high = (BigInt(ray.blockerSquare[axis]) - BigInt(from[axis])) * dir[axis] - 1n;
    }
    for(let i=0;i<2;i++){
      const d=BigInt(center[i])-BigInt(from[i]);
      if(!dir[i]){if(d < -r||d>r)return;}
      else{
        const mid=dir[i]*d;
        if(mid-r>low)low=mid-r;
        if(high===null||high>mid+r)high=mid+r;
      }
    }
    for(let n=low;n<=high;n++){
      const p=from.map((v,i)=>Number(BigInt(v)+dir[i]*n));
      if(p.every(Number.isSafeInteger))yield p;
    }
    return;
  }
  let low=1,high=ray.distance-(ray.capture?1:0);
  const dir=[ray.dx,ray.dy];
  for(let i=0;i<2;i++){
    const d=center[i]-from[i];
    if(dir[i]===0){if(Math.abs(d)>radius)return;}
    else{
      low=Math.max(low,dir[i]*d-radius);
      high=Math.min(high,dir[i]*d+radius);
    }
  }
  for(let n=low;n<=high;n++){
    const p=[from[0]+n*ray.dx,from[1]+n*ray.dy];
    if(p.every(Number.isSafeInteger))yield p;
  }
}

async function boundedRoute(game,from,target,safe,queenAfter,isCurrent){
  // All intermediate steps are quiet, so the arrival position is known
  // even before finding a path. An occupied or attacked mark costs one test.
  if(!await safe(game,from,target.to,target.captured,false))return null;
  const queue=[{at:from,depth:0,parent:null}],visited=new Map([[from.join(),0]]);
  for(let expanded=0;expanded<maxExpanded&&queue.length&&isCurrent();expanded++){
    const node=queue.shift();
    const board=node.parent?queenAfter(game,from,node.at):game;
    if(node.depth){
      let finish=null;
      if(await safe(board,node.at,target.to,target.captured))finish=[target];
      else if(node.depth+2<=maxMoves){
        for(const bend of queenBends(node.at,target.to)){
          if(!isCurrent())return null;
          if(visited.get(bend.join())<=node.depth)continue;
          if(await safe(board,node.at,bend,null)&&await safe(queenAfter(board,node.at,bend),bend,target.to,target.captured)){
            finish=[step(bend),target];break;
          }
        }
      }
      if(finish){
        for(let n=node;n.parent;n=n.parent)finish.unshift(step(n.at));
        return finish;
      }
    }
    if(node.depth+1>=maxMoves-1)continue;
    const depth=node.depth+1;
    for(const ray of await board.slidingRayLimits(node.at,"queensW")){
      for(const center of [from,target.to])for(const p of landings(node.at,ray,center)){
        if(!isCurrent())return null;
        if(same(p,target.to)||visited.get(p.join())<=depth)continue;
        if(await safe(board,node.at,p,null,false)){
          visited.set(p.join(),depth);
          queue.push({at:p,depth,parent:node});
        }
      }
    }
    queue.sort((a,b)=>a.depth-b.depth||distance(a.at,target.to)-distance(b.at,target.to));
  }
  return null;
}

export async function localQueenReturn(game,from,targets,safe,queenAfter,reader,isCurrent){
  // Waiting kings often reproduce precisely the same sparse position. A
  // quiet recovery depends only on this board and these marked destinations.
  const quiet=targets.every(target=>!target.captured);
  const layout=quiet?JSON.stringify([from,targets.map(t=>t.to),[...game.dynamic].sort(),[...game.removed].sort()]):null;
  if(quiet&&reader.failedReturns?.has(layout))return null;
  const saved=reader.localReturn;
  if(saved&&targets.some(t=>same(t.to,saved.target.to)&&t.captured===saved.target.captured)){
    const i=saved.path.findIndex(move=>same(move.to,from));
    if(i>=0&&i+1<saved.path.length){
      let board=game,at=from,valid=true;
      for(const move of saved.path.slice(i+1)){
        if(!await safe(board,at,move.to,move.captured)){valid=false;break;}
        board=queenAfter(board,at,move.to,move.captured);at=move.to;
      }
      if(valid)return saved.path[i+1];
    }
  }
  for(const target of targets){
    const path=await boundedRoute(game,from,target,safe,queenAfter,isCurrent);
    if(path&&isCurrent()){
      reader.localReturn={target,path};
      return path[0];
    }
    if(!isCurrent())return null;
  }
  if(quiet&&isCurrent()){
    reader.failedReturns??=new Set();
    reader.failedReturns.add(layout);
    if(reader.failedReturns.size>4)reader.failedReturns.delete(reader.failedReturns.values().next().value);
  }
  return null;
}
