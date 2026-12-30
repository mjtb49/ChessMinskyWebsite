import {SparseGame,kindOf} from "../chess/game.js";
import {appendPieceHistory,originalPieceAt,preparePieceHistoryForDecision,recordPieceOrigin} from "../chess/piece-origins.js";
import {authoredDeviationGeometry,BLACK_DEVIATION_REGION_VERSION,BLACK_INPUT_VERTICAL_ENTRANCE,originalDeviationRegions,originalDeviationRegionSteps} from "../analysis/components/black-deviation-regions.js";
import {compileBlackComponentBoundary} from "../analysis/components/black-component-boundary.js";
import {BLACK_INTERIOR_PARTITION_VERSION,compileBlackInteriorPartition} from "../analysis/components/black-interior-partition.js";
import {currentBlackComponentCriteriaMetadata} from "../analysis/components/black-component-criteria.js";
import {authoredGateBishopGroups} from "../strategy/white/white-strategy.js";
import {finiteMoves} from "../chess/finite-review-board.js";

const straight=[[1,0],[-1,0],[0,1],[0,-1]],diagonal=[[1,1],[1,-1],[-1,1],[-1,-1]];
const adjacent=[...straight,...diagonal],knights=[[1,2],[1,-2],[-1,2],[-1,-2],[2,1],[2,-1],[-2,1],[-2,-1]];
const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];
const key=p=>p.join(","),plus=([x,y],[u,v])=>[x+u,y+v];
const geometry=new WeakMap(),worlds=new WeakMap(),setupIndexes=new WeakMap();
export function originalLockApproachLimits(store){
  return worlds.get(store)?.setup?.approachLimits;
}
const directions=piece=>piece==="bishopsB"?diagonal:piece==="rooksB"?straight:piece==="knightsB"?knights:adjacent;
const slider=piece=>["bishopsB","rooksB","queensB"].includes(piece);

function localBoundary(t){
  const boundary=compileBlackComponentBoundary(t,{board:t.pieceMap});
  // The local audit abstracts register queens. In the assembled machine only
  // the three marked originals are registers; preserve a native black queen.
  for(const [x,y,piece] of t.pieces)if(piece==="queensB"){
    const origin=[x,y],id="at:"+key(origin);
    boundary.actors.push({id,piece,origin,owner:boundary.components[0]});
  }
  return boundary;
}

function relativeModel(t,regions=null,boundary=null){
  if(geometry.has(t))return geometry.get(t);
  regions??=originalDeviationRegions(t);
  if(!regions.interiorAreas.length&&!regions.corridors.size){geometry.set(t,null);return null;}
  boundary??=localBoundary(t);
  const areas=compileBlackInteriorPartition({boundary,regions});
  const actors=new Map(boundary.actors.map(a=>[key(a.origin),a]));
  const model={regions,areas,actors};
  geometry.set(t,model);return model;
}

async function prepareLocalModel(t,checkpoint){
  if(!checkpoint||geometry.has(t))return relativeModel(t);
  await checkpoint();
  const stages=originalDeviationRegionSteps(t);
  let step=stages.next();
  while(!step.done){await checkpoint();step=stages.next();}
  const regions=step.value;
  if(!regions.interiorAreas.length&&!regions.corridors.size)return relativeModel(t,regions);
  await checkpoint();
  const boundary=localBoundary(t);
  await checkpoint();
  return relativeModel(t,regions,boundary);
}
function forbiddenEntrance(actor,regions,local){
  return !actor.blueEntranceExempt&&!actor.blueEntranceAllowedSquares?.some(p=>same(p,local))&&regions.corridors.has(key(local));
}

function escaped(actor,t,[x,y]){
  return y<0||y>=t.height||actor.piece!=="pawnsB"&&(x<0||x>=t.width);
}

// Enumerate possible hazardous lines, including those whose local blocker
// could be masked at an assembly join. An indexed line is checked against
// live pieces before the ordinary confinement rule adjudicates the actor.
export function buildMarchSetupWitnesses(t){
  const model=relativeModel(t);
  const witnesses=[],arrivals=new Set(),sides=[];
  const bounds=squares=>{
    if(!squares?.size)return null;
    const box=[Infinity,-Infinity,Infinity,-Infinity];
    for(const at of squares){
      const [x,y]=at.split(",").map(Number);
      box[0]=Math.min(box[0],x);box[1]=Math.max(box[1],x);box[2]=Math.min(box[2],y);box[3]=Math.max(box[3],y);
    }
    return box;
  };
  if(model)for(const actor of model.actors.values()){
    const {origin,piece}=actor,fromArea=model.areas.actorAreas.get(actor.id);
    const hazard=to=>{
      const next=model.areas.areaAt(to);
      return escaped(actor,t,to)||forbiddenEntrance(actor,model.regions,to)||fromArea&&next&&next!==fromArea;
    };
    const targets=[];
    if(hazard(origin))targets.push(origin);
    else for(const dest of finiteMoves(origin,piece,t.pieceMap,model.regions.bounds,true)){
      const to=dest.split(",").map(Number);if(hazard(to))targets.push(to);
    }
    if(targets.length)witnesses.push([origin,piece,targets]);
    if(piece!=="pawnsB")continue;
    for(const dx of [-1,1]){
      const to=[origin[0]+dx,origin[1]-1],at=key(to);
      if(to[1]>=0&&(to[0]<0||to[0]>=t.width)){
        sides.push([to[0],to[1],Number(!actor.blueEntranceExempt&&!actor.blueEntranceAllowedSquares?.some(p=>same(p,to)))]);
      }else if(!t.pieceMap.get(at)?.endsWith("W")&&hazard(to))arrivals.add(at);
    }
  }
  return {witnesses,arrivals:[...arrivals].map(at=>at.split(",").map(Number)),sides,
    interior:bounds(model?.regions.interior),blue:bounds(model?.regions.corridors)};
}
// A custom board or a changed construction can always use the direct model.
// The generated index is an optimization for byte-identical rule inputs.
export async function marchSetupSignature(t){
  if(!globalThis.crypto?.subtle)return null;
  const rules=[BLACK_DEVIATION_REGION_VERSION,BLACK_INPUT_VERTICAL_ENTRANCE,BLACK_INTERIOR_PARTITION_VERSION,currentBlackComponentCriteriaMetadata(),
    authoredDeviationGeometry[t.source],authoredGateBishopGroups(t.source)];
  const bytes=new TextEncoder().encode(JSON.stringify([t.source,t.width,t.height,t.flags,t.gateBishopGroups,t.pieces,rules]));
  const digest=await globalThis.crypto.subtle.digest("SHA-256",bytes);
  return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,"0")).join("");
}

let indexLibrary;
async function setupWitnesses(t){
  if(!setupIndexes.has(t)){
    const entry=(async()=>{
      try{
        indexLibrary??=import("../review/march/departures/march-setup-witnesses.js");
        const {marchSetupWitnesses}=await indexLibrary,row=marchSetupWitnesses[t.source];
        if(row&&await marchSetupSignature(t)===row[0])return row[1];
      }catch{ /* Reconstruct the exact geometry if optional data is unavailable. */ }
      return null;
    })();
    setupIndexes.set(t,entry);
  }
  return setupIndexes.get(t);
}

function contains(box,x,y){
  return box&&x>=box[0]&&x<=box[1]&&y>=box[2]&&y<=box[3];
}

// Relative offsets repeat across the machine. An original Black blocker
// turning White can give a slider, knight or king a capture. An empty
// square turning White can give a pawn a new diagonal capture. For a
// lateral pawn crossing, also inspect the neighbouring original pocket.
function contactTargets(a,ai,b,bi,dx,dy){
  const out=[];
  for(const [x,y] of ai.arrivals)if(b.pieceMap.get(key([x-dx,y-dy]))?.endsWith("W"))out.push([x,y]);
  for(const [x,y,blue] of ai.sides)if(contains(bi.interior,x-dx,y-dy)||blue&&contains(bi.blue,x-dx,y-dy))out.push([x,y]);
  const x0=Math.max(0,dx),x1=Math.min(a.width,dx+b.width),y0=Math.max(0,dy),y1=Math.min(a.height,dy+b.height);
  if(x0>=x1||y0>=y1)return out;
  function inspect(x,y){
    if((contains(ai.interior,x,y)||contains(ai.blue,x,y))&&a.pieceMap.get(key([x,y]))?.endsWith("B")&&
        b.pieceMap.get(key([x-dx,y-dy]))?.endsWith("W"))out.push([x,y]);
  }
  if((x1-x0)*(y1-y0)<b.pieces.length){
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)inspect(x,y);
  }else for(const [u,v,piece] of b.pieces)if(piece.endsWith("W")&&u+dx>=x0&&u+dx<x1&&v+dy>=y0&&v+dy<y1)inspect(u+dx,v+dy);
  return out;
}

function finiteOccupant(store,nearby,x,y){
  for(const [,i,ox,oy] of nearby){
    const t=store.templates[i],u=x-ox,v=y-oy;
    if(u>=0&&u<t.width&&v>=0&&v<t.height){
      const p=t.pieceMap.get(key([u,v]));if(p)return p;
    }
  }
  return null;
}

const whitePipeIndexes=new WeakMap();

// Fixed placements can expose a White pipe piece at a fringe square. Index
// the finite segments occupied by those pieces by file, rank or diagonal.
// Several distant pieces can be collinear without reaching the square.
function indexWhitePipeSegments(store){
  const maps=[new Map(),new Map(),new Map(),new Map()];
  for(const [id,sx,sy,dx,dy,end,ax,ay] of store.manifest.lines??[]){
    if(![-1,0,1].includes(dx)||![-1,0,1].includes(dy)||!Number.isSafeInteger(end)||end<0)return null;
    for(const [px,py,piece] of store.templates[id].pieces){
      if(!piece.endsWith("W"))continue;
      const x=sx+(px-ax),y=sy+(py-ay),axis=dx===0?0:dy===0?1:dx===dy?2:3;
      const lineKey=axis===0?x:axis===1?y:axis===2?y-x:y+x;
      const start=axis===0?y:x,stop=start+end*(axis===0?dy:dx);
      if(![x,y,lineKey,stop,x+end*dx,y+end*dy].every(Number.isSafeInteger))return null;
      let ranges=maps[axis].get(lineKey);
      if(!ranges){ranges=[];maps[axis].set(lineKey,ranges);}
      ranges.push([Math.min(start,stop),Math.max(start,stop)]);
    }
  }
  for(const map of maps)for(const [key,ranges] of map){
    ranges.sort((a,b)=>a[0]-b[0]);
    const merged=[];
    for(const range of ranges){
      const previous=merged.at(-1);
      if(previous&&range[0]<=previous[1])previous[1]=Math.max(previous[1],range[1]);
      else merged.push(range);
    }
    map.set(key,merged);
  }
  return maps;
}

function reaches(ranges,point){
  if(!ranges)return false;
  let lo=0,hi=ranges.length;
  while(lo<hi){
    const mid=Math.floor((lo+hi)/2),[start,end]=ranges[mid];
    if(point<start)hi=mid;
    else if(point>end)lo=mid+1;
    else return true;
  }
  return false;
}

export function possiblePipeOccupant(store,x,y){
  if(!whitePipeIndexes.has(store))whitePipeIndexes.set(store,indexWhitePipeSegments(store));
  const maps=whitePipeIndexes.get(store);
  if(maps&&Number.isSafeInteger(y-x)&&Number.isSafeInteger(y+x)){
    return reaches(maps[0].get(x),y)||reaches(maps[1].get(y),x)||
      reaches(maps[2].get(y-x),x)||reaches(maps[3].get(y+x),x);
  }
  // Unusual custom directions or extreme coordinate arithmetic retain the
  // original finite-line predicate.
  for(const i of store.linesForBounds({minX:x,maxX:x,minY:y,maxY:y})){
    const [t,sx,sy,dx,dy,end,ax,ay]=store.manifest.lines[i];
    for(const [px,py,piece] of store.templates[t].pieces)if(piece.endsWith("W")){
      const u=(x-(px-ax))-sx,v=(y-(py-ay))-sy,n=Math.max(Math.abs(u),Math.abs(v));
      if(n<=end && dx*n===u && dy*n===v)return true;
    }
  }
  return false;
}

export const minimumIndexedPlacements=100000;

export async function buildMarchAssemblySetup(store,isCurrent=()=>true,checkpoint){
  const index=[],fringes=[],seenShapes=new Set(),reach=[0,0,0,0];
  for(const [i,,,,,,ax,ay] of store.manifest.lines??[]){
    const shape=[i,ax,ay].join();if(seenShapes.has(shape))continue;seenShapes.add(shape);
    for(const [x,y,piece] of store.templates[i].pieces)if(piece.endsWith("W")){
      reach[0]=Math.max(reach[0],x-ax);reach[1]=Math.max(reach[1],ax-x);
      reach[2]=Math.max(reach[2],y-ay);reach[3]=Math.max(reach[3],ay-y);
    }
  }
  for(const t of store.templates){
    if(checkpoint)await checkpoint();if(!isCurrent())return null;
    let row=await setupWitnesses(t);
    if(!row){await prepareLocalModel(t,checkpoint);row=buildMarchSetupWitnesses(t);}
    index.push(row);
    // An exterior pipe anchor can project one of its White pieces across
    // the boundary. Finite component material takes precedence in that cell.
    fringes.push(row.arrivals.filter(([x,y])=>!t.pieceMap.has(key([x,y]))&&
      (x<reach[0]||x>=t.width-reach[1]||y<reach[2]||y>=t.height-reach[3])));
  }
  const contacts=new Map(),origins=new Map(),changes=new Map(),lockTargets=[];
  const {visitMarchPlacements}=await import("../review/march/departures/march-setup-placements.js");
  const complete=await visitMarchPlacements(store,{isCurrent,checkpoint,
    isRecipient:i=>Boolean(index[i].interior||index[i].blue||index[i].witnesses.length||index[i].sides.length),
    inspect:(p,nearby)=>{
      const [,i,ox,oy]=p,t=store.templates[i],row=index[i];
      if(t.source==="transitions/bishop_lock.txt")for(const rank of [4,12])
        lockTargets.push({target:key([ox+4,oy+rank]),pawn:[ox+5,oy+rank+1]});
      for(const [origin,,targets] of row.witnesses){
        // A knight can jump beyond the one-cell neighbourhood used to locate
        // suppliers. Retain that candidate for the exact assembled check.
        if(targets.some(([x,y])=>x< -1||y< -1||x>t.width||y>t.height||
            same(origin,[x,y])||!finiteOccupant(store,nearby,ox+x,oy+y)?.endsWith("B"))){
          const at=plus(origin,[ox,oy]);origins.set(key(at),at);
        }
      }
      const add=(x,y)=>{
        const wx=ox+x,wy=oy+y,piece=finiteOccupant(store,nearby,wx,wy);
        // A nonempty finite occupant is final. Empty sites need the real
        // generated-pipe lookup only if a White wall could reach the site.
        if(piece?.endsWith("W")||!piece&&(x<reach[0]||x>=t.width-reach[1]||y<reach[2]||y>=t.height-reach[3])&&
            possiblePipeOccupant(store,wx,wy))
          changes.set(key([wx,wy]),[wx,wy]);
      };
      for(const [x,y] of fringes[i])add(x,y);
      for(const other of nearby){
        const [,j,u,v]=other;if(i===j&&ox===u&&oy===v)continue;
        const k=[i,j,u-ox,v-oy].join();
        let hits=contacts.get(k);
        if(!hits){hits=contactTargets(t,row,store.templates[j],index[j],u-ox,v-oy);contacts.set(k,hits);}
        for(const [x,y] of hits)add(x,y);
      }
    }});
  if(!complete||!isCurrent())return null;
  return {origins:[...origins.values()],changes:[...changes.values()],lockTargets};
}
function originalAt(history,at,piece){
  for(let i=history.length-1;i>=0;i--){
    const m=history[i];
    if(same(at,m.to)){
      if(m.piece!==piece||!m.from||m.deploy)return null;
      at=m.from;
    }else if(same(at,m.from))return null;
  }
  return at;
}

async function neighbours(board,at,piece){
  const offsets=piece==="pawnsB"?[[0,-1],[-1,-1],[1,-1]]:directions(piece);
  const points=offsets.map(delta=>plus(at,delta)),occupants=await Promise.all(points.map(p=>board.pieceAt(...p)));
  return points.filter((p,n)=>piece==="pawnsB"?(n===0?!occupants[n]:occupants[n]?.endsWith("W")):!occupants[n]?.endsWith("B"));
}

async function originalActor(state,origin,piece,checkpoint){
  const id=piece+"@"+key(origin);
  if(state.origins.has(id))return state.origins.get(id);
  let found=null;
  const marked=(state.store.manifest.markers?.registerQueens??[]).some(p=>same(p,origin));
  if(!marked && (piece==="pawnsB" || (await neighbours(state.initial,origin,piece)).length)){
    const [x,y]=origin,parts=await state.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y});
    for(const [,i,ox,oy] of parts){
      const t=state.store.templates[i],local=[x-ox,y-oy];
      if(t.pieceMap.get(key(local))!==piece)continue;
      const model=await prepareLocalModel(t,checkpoint),actor=model?.actors.get(key(local));
      if(actor){found={t,model,actor,ox,oy};break;}
    }
  }
  if(state.origins.size>=12288)state.origins.clear();
  state.origins.set(id,found);return found;
}

// Pockets have placement identities. Two identical adjacent templates can
// share coordinates along their join without sharing either pocket.
async function adjoining(state,original){
  const {t,ox,oy}=original,id=t.source+"@"+[ox,oy];
  if(state.joins.has(id))return state.joins.get(id);
  const bounds={minX:ox-1,maxX:ox+t.width,minY:oy-1,maxY:oy+t.height};
  const parts=await state.store.componentsFor(bounds),joins=[];
  for(const [,i,x,y] of parts){
    const other=state.store.templates[i];
    if(other===t&&x===ox&&y===oy||x>bounds.maxX||y>bounds.maxY||x+other.width<=bounds.minX||y+other.height<=bounds.minY)continue;
    joins.push({t:other,x,y});
  }
  state.joins.set(id,joins);return joins;
}

const lockBeingVerified=Symbol("physical bishop-lock pawn reply");

// Only the manuscript's two central challenges involve a pawn taking the
// lead queen on blue. The next, upper flank exchange is on an interior square.
export function isMarchLockExchangeWitness(v){
  if(v?.kind!=="march-black-entrance"||v.source!=="transitions/bishop_lock.txt"||v.piece!=="pawnsB")return false;
  const o=v.componentOrigin;if(!o)return false;
  return [4,12].some(y=>same(v.origin,plus(o,[5,y+1]))&&same(v.to,plus(o,[4,y]))&&
    same(v.from,v.occupied?v.to:v.origin));
}

export async function verifiedMarchLockRecapture(board,v,history,{isCurrent=()=>true,checkRecapture,lookup}={}){
  if(!isMarchLockExchangeWitness(v)||typeof checkRecapture!=="function"||!isCurrent())return null;
  if(!lookup?.matches(history))lookup=null;
  if(!lookup&&!Array.isArray(history))history=[...history];
  const target=v.to,last=history.at(-1);
  if(v.occupied&&(last?.piece!=="pawnsB"||last.captured!=="queensW"||!same(last.from,v.origin)||!same(last.to,target)))return null;
  const prior=v.occupied?lookup?.prefix?.(history.length-1,true):{history,lookup};
  const beforeCapture=prior?.history??(Array.isArray(history)?history:[...history]).slice(0,-1);
  // Black can decline the invitation more than once. Other pieces may move
  // while the same lead queen holds the square, including her escorts.
  let lead;
  for(let i=beforeCapture.length-1;i>=0;i--){
    const move=beforeCapture.at(i);
    if(same(move.to,target)||same(move.from,target)){lead=move;break;}
  }
  const upper=target[1]-v.componentOrigin[1]===12;
  if(lead?.piece!=="queensW"||!same(lead.to,target)||lead.from?.[0]!==target[0]||
    Math.sign(lead.from[1]-target[1])!==(upper?1:-1))return null;
  const native=prior?.lookup?prior.lookup.originAt(target,"queensW"):originalAt(beforeCapture,target,"queensW");
  if(!native||same(native,board.store.manifest.markers?.whiteQueenStart))return null;
  const pawn=v.occupied?target:v.origin;
  if(await board.pieceAt(...pawn)!=="pawnsB"||!same(lookup?lookup.originAt(pawn,"pawnsB"):originalAt(history,pawn,"pawnsB"),v.origin))return null;
  const parts=await board.store.componentsFor({minX:pawn[0],maxX:pawn[0],minY:pawn[1],maxY:pawn[1]});
  if(!parts.some(([,i,x,y])=>x===v.componentOrigin[0]&&y===v.componentOrigin[1]&&
    board.store.templates[i].source===v.source&&board.store.templates[i].pieceMap.get(key([5,upper?13:5]))==="pawnsB"))return null;
  const probe=new SparseGame(board.store);probe.restore(board);
  if(!v.occupied){
    if(await board.pieceAt(...target)!=="queensW"||!await board.validatePattern("pawnsB",v.origin,target,"queensW"))return null;
    probe.applySparseMove(v.origin,target,"pawnsB","queensW");
  }
  // Start with the same verified identities for an offer and for the
  // actual exchange. Check Black's arrival before simulating a recapture.
  const capture=v.occupied?last:{from:v.origin,to:target,piece:"pawnsB",captured:"queensW"};
  const next=appendPieceHistory(beforeCapture,capture,prior?.lookup,true),arrival=next.lookup;
  probe.history=next.history;
  probe.turn="W";
  if(!v.occupied&&await marchConfinementViolation(probe,[v.origin,target],probe.history,isCurrent,{[lockBeingVerified]:v,lookup:arrival}))return null;
  const guards=[];
  for(const ray of await probe.slidingRayLimits(target,"queensB"))if(ray.capture&&Number.isFinite(ray.distance)){
    const from=ray.blockerSquare;
    const piece=await probe.pieceAt(...from);
    if(piece==="queensW"||piece===(ray.dx&&ray.dy?"bishopsW":"rooksW"))guards.push([from,piece]);
  }
  for(const delta of [...adjacent,...knights]){
    const from=plus(target,delta),piece=await probe.pieceAt(...from);
    if(["pawnsW","kingsW","knightsW"].includes(piece))guards.push([from,piece]);
  }
  for(const [from,piece] of guards){
    if(!isCurrent())return null;
    const move={from,to:target,piece,captured:"pawnsB"};
    if(await probe.validatePattern(piece,from,target,"pawnsB")&&await checkRecapture(probe,move,arrival))return move;
  }
  return null;
}

function confinementTargets(original,joins,at,piece,origin){
  const {actor,t,model,ox,oy}=original,fromArea=model.areas.actorAreas.get(actor.id);
  const placed=area=>area?.replace("@0,0/",`@${ox},${oy}/`)??null;
  return function check(to,occupied=false){
    const local=[to[0]-ox,to[1]-oy],toArea=model.areas.areaAt(local);
    let kind,label,foreignArea;
    // At a sloping join, bounding rectangles overlap. The native template
    // keeps its own physical wall and uncoloured squares inside its footprint.
    const outside=local[0]<0||local[1]<0||local[0]>=t.width||local[1]>=t.height;
    if(outside)for(const join of joins){
      const [x,y]=[to[0]-join.x,to[1]-join.y];
      if(x<0||y<0||x>=join.t.width||y>=join.t.height)continue;
      const other=relativeModel(join.t);if(!other)continue;
      const area=other.areas.areaAt([x,y]);
      if(area){foreignArea=area.replace("@0,0/",`@${join.x},${join.y}/`);break;}
      if(other.regions.corridors.has(key([x,y]))&&!actor.blueEntranceExempt&&!actor.blueEntranceAllowedSquares?.some(p=>same(p,local))){
        kind="march-black-entrance";label="an entrance of the adjoining component";break;
      }
    }
    if(foreignArea){kind="march-black-other-interior";label="an interior of the adjoining component";}
    else if(kind==="march-black-entrance")label="an entrance of the adjoining component";
    else if(forbiddenEntrance(actor,model.regions,local)){kind="march-black-entrance";label="a protected entrance square";}
    else if(fromArea&&toArea&&toArea!==fromArea){kind="march-black-other-interior";label="another original interior";}
    else if(escaped(actor,t,local)){kind="march-black-component-escape";label="outside its original component";}
    else return null;
    return {kind,source:t.source,componentOrigin:[ox,oy],piece,origin,from:at,to,fromArea:placed(fromArea),toArea:foreignArea??placed(toArea),occupied,
      reason:`The original Black ${kindOf(piece)} from (${origin}) ${occupied?"occupies":"can move to"} (${to}), ${label}.`};
  };
}

function confinementState(store){
  let state=worlds.get(store);
  if(!state){state={store,initial:new SparseGame(store),origins:new Map(),joins:new Map()};worlds.set(store,state);}
  return state;
}

// A quiet bend vacates the push square in front of this pawn. If the
// pawn could then take the queen on a forbidden square, no earlier quiet
// leg can make that turn safe. The original owner and its neighbours are
// exactly the ones used for the full check after the projected pawn push.
export async function forbiddenPawnTurn(game,from,to,lookup,checkpoint){
  if(to[1]!==from[1]-1||Math.abs(to[0]-from[0])!==1)return false;
  const pawn=[from[0],from[1]+1],piece="pawnsB";
  const origin=lookup?.matches(game.history)?lookup.originAt(pawn,piece):originalAt(game.history,pawn,piece);
  if(!origin)return false;
  const state=confinementState(game.store),original=await originalActor(state,origin,piece,checkpoint);
  if(!original)return false;
  const check=confinementTargets(original,await adjoining(state,original),from,piece,origin);
  const bad=check(to);
  return Boolean(bad&&!isMarchLockExchangeWitness(bad));
}

async function violationAt(board,state,history,at,piece,origin,isCurrent,options){
  if(!origin)return null;
  const original=await originalActor(state,origin,piece,options.checkpoint);
  if(!original)return null;
  const check=confinementTargets(original,await adjoining(state,original),at,piece,origin);
  const occupied=check(at,true);
  if(occupied){
    if(!isMarchLockExchangeWitness(occupied))return occupied;
    const verifying=options[lockBeingVerified];
    if(verifying&&same(verifying.origin,occupied.origin)&&same(verifying.to,occupied.to))return null;
    const move=await verifiedMarchLockRecapture(board,occupied,history,{...options,isCurrent});
    if(!move)return occupied;
    options.onPendingRecapture?.(move,occupied);
    // White must immediately capture this pawn. Its second hypothetical
    // turn cannot precede White's required answer.
    return null;
  }
  if(!slider(piece)){
    for(const to of await neighbours(board,at,piece)){
      const bad=check(to);
      if(bad&&!await verifiedMarchLockRecapture(board,bad,history,{...options,isCurrent}))return bad;
    }
    return null;
  }
  // One step past the original rectangle is already a confinement witness.
  // Exact physical ray lengths include pieces in adjoining templates.
  const span=Math.max(original.t.width,original.t.height)+1;
  for(const ray of await board.slidingRayLimits(at,piece,{maxDistance:span})){
    for(let n=1;n<=Math.min(ray.distance,span);n++){
      const bad=check([at[0]+n*ray.dx,at[1]+n*ray.dy]);if(bad)return bad;
    }
  }
  return null;
}

// Use an isolated template only to find potential setup violations; an actual
// neighbouring component can block its edge. The final test is always on the
// assembled sparse board. An original actor's identity follows its history.
export async function marchConfinementViolation(board,changed,history,isCurrent=()=>true,options={}){
  const state=confinementState(board.store);
  const candidates=new Map();
  function add(at,piece){if(piece?.endsWith("B"))candidates.set(key(at),[at,piece]);}
  // Moving a distant escort can revoke the only legal answer. Its changed
  // square need not lie on a ray from the Black pawn which still threatens
  // to take the lead queen. Only an actual moved queen can offer this exchange.
  const setup=!changed.length;
  const pristine=setup&&!history.length&&!board.dynamic.size&&!board.removed.size;
  if(pristine&&"initialViolation" in state)return state.initialViolation;
  // On late activations many affected actors share a long prefix. Follow
  // each physical identity once instead of replaying the prefix per actor.
  const lookup=options.lookup?.matches(history)?options.lookup:
    await preparePieceHistoryForDecision(history,isCurrent,options.checkpoint);
  if(!isCurrent())return null;
  let origins;
  if(!lookup&&history.length>=128){
    origins=new Map();
    for(let i=0;i<history.length;i++){
      if(i%4096===0&&options.checkpoint){await options.checkpoint();if(!isCurrent())return null;}
      recordPieceOrigin(origins,history[i]);
    }
  }
  const originAt=(at,piece)=>lookup?lookup.originAt(at,piece):origins?originalPieceAt(origins,at,piece):originalAt(history,at,piece);
  if(setup){
    if(!state.setup){
      let indexed;
      const count=Object.values(board.store.manifest.chunks??{}).reduce((n,c)=>n+(c.components??0),0);
      if(count>=minimumIndexedPlacements&&globalThis.crypto?.subtle){
        try{
          const {readIndexedAssembly}=await import("./victory-march-assembly-index.js");
          indexed=await readIndexedAssembly(board.store,marchSetupSignature,isCurrent,options.checkpoint);
        }catch{ /* Rebuild when optional index data or its signature is unavailable. */ }
      }
      if(!isCurrent())return null;
      const result=indexed??await buildMarchAssemblySetup(board.store,isCurrent,options.checkpoint);
      if(!result||!isCurrent())return null;
      state.setup=result;
      state.indexedSetup=Boolean(indexed);
    }
    // Recorded shuttles leave sparse entries even after original pieces
    // return home. Only a physical change to occupancy or identity can
    // affect the original confinement geometry. Check same-kind swaps too.
    if(lookup?.prepareOrigins)await lookup.prepareOrigins(board.dynamic.size,isCurrent,options.checkpoint);
    changed=[...state.setup.changes];
    for(const at of new Set([...board.removed,...board.dynamic.keys()])){
      if(!isCurrent())return null;
      const xy=at.split(",").map(Number),live=board.dynamic.get(at)??null;
      if(live!==await state.initial.pieceAt(...xy)||live&&!same(originAt(xy,live),xy))changed.push(xy);
    }
  }
  if(state.setup?.lockTargets){
    // Both lock bands place the capturing pawn at the same offset from
    // its target. Only moved queens can offer the exchange. Keep placement
    // order when several targets are occupied at once.
    state.targetIndex??=new Map(state.setup.lockTargets.map(({target},index)=>[target,index]));
    const offered=[];
    for(const [at,piece] of board.dynamic)if(piece==="queensW"&&state.targetIndex.has(at))
      offered.push(state.targetIndex.get(at));
    for(const index of offered.sort((a,b)=>a-b)){
      const {pawn}=state.setup.lockTargets[index];
      add(pawn,await board.pieceAt(...pawn));
    }
  }else{
    // On an indexed published board the distant locks need no placement
    // reads. Only a moved White queen can currently offer this exchange.
    // The same lookup handles a changed square before the first full scan.
    state.lockSquares ??= new Map();
    for(const [at,piece] of board.dynamic)if(piece==="queensW"){
      const [x,y]=at.split(",").map(Number);
      if(!state.lockSquares.has(at)){
        const parts=await board.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y});
        if(state.lockSquares.size>=8192)state.lockSquares.clear();
        state.lockSquares.set(at,parts.some(([,i,ox,oy])=>board.store.templates[i].source==="transitions/bishop_lock.txt"
          &&x===ox+4&&(y===oy+4||y===oy+12)));
      }
      if(state.lockSquares.get(at))add([x+1,y+1],await board.pieceAt(x+1,y+1));
    }
  }
  if(setup)for(const at of state.setup.origins)add(at,await board.pieceAt(...at));
  let sliderSearch,sliderBoxes;
  if(setup&&changed.length&&state.indexedSetup&&!board.store.chunks&&board.store.manifest.rayChunkIndex){
    sliderSearch=await import("./victory-march-slider-candidates.js");
    sliderBoxes=await sliderSearch.marchSliderBoxes(board,isCurrent);
  }
  {
    for(const at of changed){
      if(!isCurrent())return null;
      add(at,await board.pieceAt(...at));
      // Pawn, knight and king move lists depend only on these few cells.
      const near=[...adjacent,...knights],squares=near.map(delta=>plus(at,delta));
      const pieces=await Promise.all(squares.map(p=>board.pieceAt(...p)));
      for(let i=0;i<near.length;i++){
        const p=pieces[i], [dx,dy]=near[i];
        if(p==="pawnsB"&&dy===1&&Math.abs(dx)<=1||p==="kingsB"&&i<8||p==="knightsB"&&i>=8)add(squares[i],p);
      }
      // Looking backwards from the changed square finds a distant slider
      // even when the blocker belonged to an adjoining construction part.
      if(sliderBoxes){
        const hits=await sliderSearch.marchSliderCandidates(board,at,sliderBoxes,isCurrent);
        if(!isCurrent())return null;
        if(hits){for(const [from,piece] of hits)add(from,piece);continue;}
      }
      for(const ray of await board.slidingRayLimits(at,"queensW")){
        if(!ray.capture||!Number.isFinite(ray.distance))continue;
        const from=ray.blockerSquare,p=await board.pieceAt(...from);
        if(p==="queensB"||p===(ray.dx&&ray.dy?"bishopsB":"rooksB"))add(from,p);
      }
    }
  }
  let pending;
  const checks={...options,lookup};
  if(options.onPendingRecapture)checks.onPendingRecapture=(move,violation)=>{pending=[move,violation];};
  for(const [at,piece] of candidates.values()){
    if(setup&&options.checkpoint)await options.checkpoint();
    if(!isCurrent())return null;
    const bad=await violationAt(board,state,history,at,piece,originAt(at,piece),isCurrent,checks);
    if(!bad)continue;
    // A Black actor that stayed inside its pocket has used its turn. White
    // can intercept that same actor before it can use its newly opened ray.
    // Keep checking all other actors, including rays uncovered by its move.
    const last=history.at(-1);
    if(options.onThreatenedEscape&&!bad.occupied&&last?.piece===piece&&same(last.to,at)){
      options.onThreatenedEscape(bad);
      continue;
    }
    if(pristine&&isCurrent())state.initialViolation=bad;
    return bad;
  }
  if(pending&&isCurrent())options.onPendingRecapture(...pending);
  if(pristine&&isCurrent())state.initialViolation=null;
  return null;
}
