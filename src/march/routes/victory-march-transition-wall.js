import {activateMarchWall,marchWallSector} from "./victory-march-route.js";
import {whitePieceAttackersAfter} from "../../strategy/white/white-mainline-continuation.js";
import {transitionDetour} from "./victory-march-transition-path.js";
import {overviewPlacements} from "../../chess/overview-placements.js";

const facesByPlacement=new WeakMap();
const isTransitionGate=source=>/^transitions\/transition_(?:entrance|exit)/.test(source);
const stack=["pawnsW","rooksW","queensW"];
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));

function roofFaces(store,part,crossing=false){
  const [,id,ox,oy]=part,t=store.templates[id],faces=[];
  for(const [x,y,p] of t.pieces){
    if(p!=="pawnsB"||stack.some((piece,d)=>t.pieceMap.get([x,y-d-1].join())!==piece))continue;
    faces.push({to:[ox+x,oy+y],part,sector:marchWallSector(t,[x,y-3]),
      stage:crossing?"transition-crossing":"gate-wall",reason:crossing?
        "Breach the queen wall of the transition crossing at the bottom of the enclosed passage.":
        "Take the exposed pawn above the next transition gate and release its queen band."});
  }
  return faces;
}

// Small diagonal crossings are omitted from the machine overview. Read their
// actual sparse placements only if an ordinary transition gate cannot be
// reached. No logic/register pipe template participates in this search.
const crossingCells=new WeakMap();
async function crossingFaces(store,points){
  let cells=crossingCells.get(store);if(!cells){cells=new Map();crossingCells.set(store,cells);}
  const result=new Map();
  for(const point of points){
    const x=Math.floor(point[0]/128)*128,y=Math.floor(point[1]/128)*128,k=[x,y].join();
    let faces=cells.get(k);
    if(!faces){
      faces=[];const bounds={minX:x-350,minY:y-350,maxX:x+477,maxY:y+477};
      for(const part of await store.componentsFor(bounds)){
        const [,i,ox,oy]=part,t=store.templates[i];
        if(t.source==="transitions/crossing.txt"&&ox<=bounds.maxX&&oy<=bounds.maxY&&ox+t.width>bounds.minX&&oy+t.height>bounds.minY)
          faces.push(...roofFaces(store,part,true));
      }
      cells.set(k,faces);
    }
    for(const face of faces)result.set(face.to.join(),face);
  }
  return [...result.values()];
}

function unopenedFaces(game,march,points,radius) {
  const placements=new Set();
  for(const [x,y] of points){
    for(const row of overviewPlacements(game.store,isTransitionGate,x-radius,x+radius,y-radius,y+radius))placements.add(row);
  }
  // Preserve the original placement order when two faces are equally near.
  const faces=[];
  const visited=march.activations??[march];
  for(const row of [...placements].sort((a,b)=>a.order-b.order)){
    let local=facesByPlacement.get(row);
    if(!local){
      local=roofFaces(game.store,[null,row.id,row.x,row.y]);
      facesByPlacement.set(row,local);
    }
    for(const face of local){
      if(!visited.some(a=>a.part[1]===row.id && a.part[2]===row.x && a.part[3]===row.y && a.sector===face.sector))faces.push(face);
    }
  }
  return faces;
}

// The side wall in the WHITE-input entrance has a bishop directly
// behind its rook. The native queen gains the vacancy diagonally.
function whiteEntranceFlank(game,march){
  const part=march.part,[,id,x,y]=part,t=game.store.templates[id];
  if(!/^transitions\/transition_entrance_[lr]_with_white_input\.txt$/.test(t.source))return null;
  const sector=marchWallSector(t,[40,21]);
  if(!sector||t.pieceMap.get("39,24")!=="pawnsB"||t.pieceMap.get("39,23")!=="pawnsW"||
      t.pieceMap.get("39,22")!=="rooksW"||t.pieceMap.get("40,21")!=="queensW"||
      (march.activations??[march]).some(a=>a.part[2]===x&&a.part[3]===y&&a.sector===sector))return null;
  return {to:[x+39,y+24],part,sector,stage:"gate-wall",reason:"Breach the flank above the rook and its diagonal queen in the WHITE-input entrance."};
}

// Once the pawn is taken, four local plies finish the breach. The capture
// square identifies this sequence even when the user entered it by hand.
export async function finishTransitionGate(game,march,active,accept,isCurrent) {
  const captures=[];
  for(let i=game.history.length-1;i>march.ply;i--){
    const m=game.history[i];
    if(m.piece==="queensW"&&m.captured==="pawnsB")captures.push(m.to);
  }
  if(!captures.length)return null;
  const faces=unopenedFaces(game,march,captures,0);
  const flank=whiteEntranceFlank(game,march);if(flank)faces.push(flank);
  for(const at of captures){
    let face=faces.find(f=>same(f.to,at));
    if(!face&&!march.activations?.some(a=>game.store.templates[a.part[1]].source==="transitions/crossing.txt"))
      face=(await crossingFaces(game.store,[at])).find(f=>same(f.to,at));
    if(!face)continue;
    const safe=async(move,context)=>await accept(move,context) &&
      (move.piece!=="queensW" || !(await whitePieceAttackersAfter(game,move)).length);
    const next=await activateMarchWall(game,face.part,face.to,active.actors,{accept:safe,isCurrent,inTransition:true,march});
    if(next?.ok)return next;
  }
  return null;
}

// The diagonal transition pipes can enclose a traveller in a triangle
// with no open line to any lock. A neighbouring gate is vulnerable from
// its upper face. Its new native queen can open the other side of the band.
export async function approachTransitionGate(game,march,active,layout,ready,isCurrent,inside,accept,invariants,checkpoint,acceptOn) {
  const source=game.store.templates[march.part[1]].source;
  if(!source.startsWith("transitions/")||!active.actors.length)return null;
  const faces=unopenedFaces(game,march,active.actors,350);
  const near=f=>Math.min(...active.actors.map(p=>distance(p,f.to)));
  const dest=layout.halt?.[0];
  const candidates=faces.filter(f=>near(f)<=350 && (dest===undefined||
    Math.abs(f.to[0]-dest)<Math.max(...active.actors.map(p=>Math.abs(p[0]-dest)))+65))
    .sort((a,b)=>near(a)-near(b));
  const goals=[];
  for(const face of candidates){
    if(!isCurrent())return null;
    if(await game.pieceAt(...face.to)!=="pawnsB")continue;
    for(const from of active.actors){const direct=await ready(from,face);if(direct)return direct;}
    goals.push(face);
  }
  // Prefer one nearby access to each band, then try its alternate pawn files.
  const seen=new Set(),later=[],first=[];
  for(const goal of goals){
    const band=[goal.part[2],goal.part[3],goal.sector].join();
    (seen.has(band)?later:first).push(goal);seen.add(band);
  }
  const detour=goals=>transitionDetour(game,march,active,layout,ready,isCurrent,inside,accept,invariants,checkpoint,acceptOn,goals);
  const ordinary=await detour([...first,...later]);
  if(ordinary||!isCurrent())return ordinary;
  const flank=whiteEntranceFlank(game,march);
  if(flank&&await game.pieceAt(...flank.to)==="pawnsB"){
    const turn=await detour([flank]);if(turn||!isCurrent())return turn;
  }
  if(march.activations?.some(a=>game.store.templates[a.part[1]].source==="transitions/crossing.txt"))return null;
  const crossing=[];
  for(const face of await crossingFaces(game.store,active.actors)){
    if(inside(game.store,face.to)&&near(face)<=350&&await game.pieceAt(...face.to)==="pawnsB")crossing.push(face);
  }
  crossing.sort((a,b)=>near(a)-near(b));
  return crossing.length?detour(crossing):null;
}

