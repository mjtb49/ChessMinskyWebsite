import {besideMarchEntrance,crossesMarchInterior,directDividerFile,marchGateBelow,roofOverInterior} from "../victory-march-interiors.js";
import {marchSideFaces} from "./victory-march-edge.js";
import {marchExteriorFloors,marchWallSector,marchRoofPawns,pipeCrossing,usesForbiddenMarchPipe} from "./victory-march-route.js";

const key=p=>p.join(",");
const equal=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const middleWall=s=>s.endsWith("_state_middle.txt") || /^misc\/wall_(left|right)_t\.txt$/.test(s);
export const bottomWall=s=>s.endsWith("_state_bottom.txt") || /^misc\/wall_bottom_(left|right)_corner\.txt$/.test(s);
const recent=new WeakMap();
const dividersByStore=new WeakMap();
const onwardByStore=new WeakMap();
const landingFiles=new WeakMap();

function dividerOpenings(tile) {
  if(!landingFiles.has(tile)){
    const files=marchRoofPawns(tile).filter(([u,v])=>!roofOverInterior(tile,u,v))
      .map(([u,v])=>[u,v,directDividerFile(tile,u,v)]);
    for(const {x,y} of marchSideFaces(tile).values())files.push([x,y,false]);
    const exterior=new Set(files.map(([u,v])=>[u,v].join()));
    for(const [u,v] of marchRoofPawns(tile))if(!exterior.has([u,v].join()))files.push([u,v,false,true]);
    // The entrance preference belongs to the template. Thousands of placed
    // copies can expose the same file when an outside queen looks across a row.
    landingFiles.set(tile,files.map(([u,v,direct,gate])=>[u,v,direct,gate,besideMarchEntrance(tile,u,v)]));
  }
  return landingFiles.get(tile);
}

function machineDividers(store){
  if(dividersByStore.has(store))return dividersByStore.get(store);
  const parts=store.manifest.overview?.components??[];
  const middleCaps=parts.filter(([id])=>store.templates[id].source.endsWith("_state_middle.txt"));
  const bottom=parts.filter(([id])=>bottomWall(store.templates[id].source));
  let joinY=null,middle=middleCaps;
  if(middleCaps.length){
    const [id,,y]=middleCaps[0],highest=y+store.templates[id].height-1;
    // The builder attaches identical T pieces at the top and middle walls.
    // Only the side joins overlapping the middle caps belong to this row.
    const joins=parts.filter(([i,,v])=>/^misc\/wall_(left|right)_t\.txt$/.test(store.templates[i].source)
      && v>=y && v<=highest);
    middle=[...middleCaps,...joins];
    joinY=joins[0]?.[2]??y;
  }
  const result={middle,bottom,joinY};
  dividersByStore.set(store,result);return result;
}

// Static first blockers are shared across successive vacancy shuffles.
// Apply the current sparse changes for each ray; an escort in transit is
// excluded only while finding its prospective geometrical route.
function sightLines(game,travellers) {
  const {store}=game;
  let geometry=recent.get(store);
  if(!geometry || geometry.lines.size>16384 || geometry.points.size>32768 || geometry.pipes.size>32768){
    geometry={lines:new Map(),points:new Map(),pipes:new Map()};
    recent.set(store,geometry);
  }
  const removed=new Set(game.removed),live=new Map(game.dynamic);
  for(const p of travellers){removed.add(key(p));live.delete(key(p));}
  const displaced=[...live.keys()].map(k=>k.split(",").map(Number));
  const rays=new Map();
  async function occupant(p) {
    const k=key(p);
    if(live.has(k))return live.get(k);
    if(removed.has(k))return null;
    if(!geometry.points.has(k))geometry.points.set(k,await store.staticPieceAt(...p));
    return geometry.points.get(k);
  }
  async function firstDistance(a,b) {
    const k=[...a,...b].join(),dx=Math.sign(b[0]-a[0]),dy=Math.sign(b[1]-a[1]);
    if(rays.has(k))return rays.get(k);
    const extent=Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
    const lineKey=[dx,dy,dx?a[1]-dx*dy*a[0]:a[0]].join();
    let line=geometry.lines.get(lineKey);
    if(!line){line={empty:[],occupied:new Set()};geometry.lines.set(lineKey,line);}
    // An unsuccessful descent can examine thousands of overlapping portions
    // of the same files and ranks. Share known empty stretches across holes.
    const start=dx?dx*a[0]:dy*a[1];
    let nearest=extent;
    for(const [x,y] of displaced){
      const d=dx?(x-a[0])*dx:(y-a[1])*dy;
      if(d>0 && d<nearest && x===a[0]+dx*d && y===a[1]+dy*d)nearest=d;
    }
    for(let d=1;d<nearest;){
      const pos=start+d;
      if(line.occupied.has(pos)){
        if(!removed.has(key([a[0]+d*dx,a[1]+d*dy]))){nearest=d;break;}
        d++;continue;
      }
      let i=0;
      while(i<line.empty.length && line.empty[i][1]<pos)i++;
      const next=line.empty[i];
      if(next && next[0]<=pos){d=next[1]-start+1;continue;}
      const until=Math.min(nearest,(next?.[0]??Infinity)-start);
      const query=store.firstOccupiedOnRay??store.firstOccupiedOnSegment;
      const origin=[a[0]+(d-1)*dx,a[1]+(d-1)*dy];
      const hit=await query.call(store,origin,[a[0]+until*dx,a[1]+until*dy]);
      const end=hit?d-1+hit.distance:until;
      if(hit)line.occupied.add(start+end);
      if(d<end){
        let lo=pos,hi=start+end-1;
        // A concurrent position query may have recorded another interval
        // while the chunk containing this square was loading.
        i=0;
        while(i<line.empty.length && line.empty[i][1]<lo-1)i++;
        let j=i;
        while(j<line.empty.length && line.empty[j][0]<=hi+1){
          lo=Math.min(lo,line.empty[j][0]);hi=Math.max(hi,line.empty[j++][1]);
        }
        line.empty.splice(i,j-i,[lo,hi]);
      }
      d=end;
    }
    if(nearest===extent)nearest=Infinity;
    rays.set(k,nearest);return nearest;
  }
  async function clear(a,b) {
    if(equal(a,b))return true;
    if(Number.isFinite(await firstDistance(a,b)))return false;
    const k=[...a,...b].join();
    if(!geometry.pipes.has(k))geometry.pipes.set(k,crossesMarchInterior(store,a,b) || await usesForbiddenMarchPipe(game,a,b));
    return !geometry.pipes.get(k);
  }
  return {occupant,firstDistance,clear};
}

// Candidate files come from the actual next horizontal divider. Clip each
// lateral reach at its first physical blocker, or at the edge of the divider
// when the ray is open. A large position need not expand the intervening air.
export function horizontalWallDescent(game,march,travellers=[]) {
  const {store}=game,t=store.templates[march.part[1]],name=t.source;
  const sideWall=name==="misc/wall_vertical.txt"||/^misc\/wall_hole_[lr]\.txt$/.test(name)&&travellers.length>0;
  if(!sideWall&&!pipeCrossing(name)&&!name.startsWith("state_blocks/")&&!middleWall(name)&&!name.endsWith("_state_top.txt"))return null;
  const parts=store.manifest.overview?.components??[];
  const {middle,bottom:lower,joinY}=machineDividers(store);
  const onMiddle=name.endsWith("_state_middle.txt") || (middleWall(name)&&march.part[3]===joinY);
  // A side strip just below the middle T is already in the register block,
  // even on ranks above the bottom of the overlapping state-cap rectangle.
  const originRank=march.origin?.[1]??march.part[3];
  const divider=middle.length&&!onMiddle&&originRank>=joinY?middle:lower;
  const {occupant,firstDistance,clear}=sightLines(game,travellers);
  const cache=new Map();
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
  for(const [i,x,y] of divider){
    const t=store.templates[i];
    left=Math.min(left,x);right=Math.max(right,x+t.width-1);
    bottom=Math.min(bottom,y);top=Math.max(top,y+t.height-1);
  }

  async function departures(hole,extra) {
    const [hx,hy]=hole,starts=[];
    for(const dy of sideWall?[]:[1,2])for(const dx of [-1,1]){
      const launch=[hx+dx*dy,hy-dy];
      if(await occupant(launch))continue;
      if(dy===2 && !await clear(hole,launch))continue;
      starts.push({launch,base:launch});
    }
    for(const at of travellers)if(!starts.some(s=>equal(s.base,at)))starts.push({launch:at,base:at});
    if(!extra)return starts;
    const deeper=[];
    // A close overhead band can obstruct the shallow horizontal ray. First
    // descend alongside it (or to the nearest blocker), then try another
    // rank or a diagonal. Component edges supply finite staging ranks.
    for(const {launch} of starts){
      const d=await firstDistance(launch,[launch[0],bottom]);
      const lowest=Math.max(bottom+1,Number.isFinite(d)?launch[1]-d+1:bottom+1);
      const ranks=new Set([lowest,lowest+1,top+1,top+2]);
      for(const [i,x,y] of parts){
        const tile=store.templates[i];
        if(y>=launch[1]||y+tile.height<lowest || x>right || x+tile.width<left)continue;
        if(pipeCrossing(tile.source)||tile.source.startsWith("state_blocks/")){
          ranks.add(y-1);ranks.add(y+tile.height);
        }
      }
      for(const y of [...ranks].sort((a,b)=>b-a)){
        const base=[launch[0],y];
        if(y>=lowest&&y<launch[1]&&!await occupant(base)&&await clear(launch,base))deeper.push({launch,base});
      }
    }
    return deeper;
  }

  async function raysFrom(starts,diagonal) {
    const ranges=[];
    for(const {launch,base} of starts)for(const dx of [-1,1]) {
      const dy=diagonal?-1:0;
      let extent=dx<0?base[0]-left:right-base[0];
      if(diagonal)extent=Math.min(extent,base[1]-bottom-1);
      if(extent<0)continue;
      const beyond=[base[0]+dx*(extent+1),base[1]+dy*(extent+1)];
      const obstruction=await firstDistance(base,beyond);
      const reach=Math.min(extent,obstruction-1);
      ranges.push({launch,base,dx,dy,lo:base[0]+Math.min(0,dx*reach),hi:base[0]+Math.max(0,dx*reach)});
    }
    return ranges;
  }

  async function onwardFromDivider(c,isCurrent) {
    const [,id,x,y]=c.part,tile=store.templates[id];
    if(!tile.source.endsWith("_state_middle.txt"))return true;
    const edge=marchSideFaces(tile).get([c.to[0]-x,c.to[1]-y].join());
    const origin=edge?[x+edge.x-edge.d,y+edge.row]:[c.to[0],c.to[1]-3];
    const sector=marchWallSector(tile,[origin[0]-x,origin[1]-y]);
    let cache=onwardByStore.get(store);
    if(!cache){cache=new Map();onwardByStore.set(store,cache);}
    const key=[id,x,y,sector].join();
    if(cache.has(key))return cache.get(key);
    // Plan both dividers on the original geometry. A gate can isolate a
    // middle-wall band between two vertical pipes even when its own upper
    // entry is clear. Choose a different band before committing the pair.
    const initial={store,removed:new Set(),dynamic:new Map()};
    const next=horizontalWallDescent(initial,{part:c.part,origin},[]);
    const holes=marchExteriorFloors(tile).filter(([u,v])=>marchWallSector(tile,[u,v+1])===sector)
      .sort((a,b)=>Math.abs(x+a[0]-origin[0])-Math.abs(x+b[0]-origin[0]));
    for(const extra of [false,true])for(const [u,v] of holes){
      if(!isCurrent())return false;
      if((await next([x+u,y+v],true,extra,isCurrent)).length){cache.set(key,true);return true;}
    }
    cache.set(key,false);return false;
  }
  async function* approaches(hole,extra=false,isCurrent=()=>true,gateTier=false,file=null){
    if(!divider.length)return;
    const starts=await departures(hole,extra);
    const horizontal=await raysFrom(starts,false),diagonals=await raysFrom(starts,true);
    const ranges=[...horizontal,...diagonals],targets=[];
    for(const [id,x,y] of divider){
      const tile=store.templates[id];
      if(!ranges.some(r=>r.lo<x+tile.width && r.hi>=x))continue;
      for(const [u,v,direct,throughGate,entrance] of dividerOpenings(tile)){
        if(file!==null&&x+u!==file)continue;
        if(Boolean(throughGate)!==gateTier)continue;
        const part=[null,id,x,y],localGate=throughGate?marchGateBelow(tile,part,u,v):null;
        if(throughGate&&!localGate)continue;
        const to=[x+u,y+v];
        if(to[1]<hole[1]-1 && ranges.some(r=>r.lo<=to[0]&&r.hi>=to[0]))targets.push({to,part,direct,localGate,entrance});
      }
    }
    targets.sort((a,b)=>Number(b.direct)-Number(a.direct)||Number(b.entrance)-Number(a.entrance)||Math.abs(a.to[0]-hole[0])-Math.abs(b.to[0]-hole[0])||b.to[1]-a.to[1]||a.to[0]-b.to[0]);
    for(const c of targets) {
      if(!isCurrent())return;
      const [x,y]=c.to;
      if(!travellers.length&&await occupant(c.to)!=="pawnsB")continue;
      const attempted=new Set();
      for(const r of ranges){
        if(x<r.lo||x>r.hi)continue;
        const bend=[x,r.base[1]+r.dy*Math.abs(x-r.base[0])];
        const shape=[...r.launch,...r.base,...bend].join();
        if(attempted.has(shape))continue;
        attempted.add(shape);
        if(bend[1]<=y||await occupant(bend)||!await clear(bend,c.to)||!await clear(r.base,bend))continue;
        if(!gateTier && !await onwardFromDivider(c,isCurrent))break;
        yield {...c,launch:r.launch,bend,...(!equal(r.base,r.launch)?{preparation:r.base}:{})};
      }
    }
  }
  async function candidates(hole,firstOnly=false,extra=false,isCurrent=()=>true,gateTier=false){
    const k=[...hole,firstOnly,extra,gateTier].join();
    if(cache.has(k))return cache.get(k);
    const result=[],files=new Set();
    for await(const approach of approaches(hole,extra,isCurrent,gateTier)){
      if(files.has(key(approach.to)))continue;
      files.add(key(approach.to));result.push(approach);
      if(firstOnly)break;
    }
    if(isCurrent())cache.set(k,result);
    return result;
  }
  candidates.approaches=approaches;
  // Keep clearing a physically breached receiver even if Black subsequently
  // interposes on the file which originally brought the escort there.
  candidates.breachedReceiver=history=>{
    for(const m of history){
      if(m.piece!=="queensW"||m.captured!=="pawnsB")continue;
      for(const [id,x,y] of divider){
        const t=store.templates[id],u=m.to[0]-x,v=m.to[1]-y;
        if(u<0||v<0||u>=t.width||v>=t.height)continue;
        const file=dividerOpenings(t).find(([a,b])=>u===a&&v===b);
        if(file){
          const part=[null,id,x,y];
          return {to:m.to,part,localGate:file[3]?marchGateBelow(t,part,u,v):null};
        }
      }
    }
    return null;
  };
  return candidates;
}
