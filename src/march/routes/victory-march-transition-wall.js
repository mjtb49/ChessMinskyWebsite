import {activateMarchWall,marchWallSector} from "./victory-march-route.js";
import {whitePieceAttackersAfter} from "../../strategy/white/white-mainline-continuation.js";
import {checkedTransitionPath,transitionDetour} from "./victory-march-transition-path.js";
import {overviewPlacements} from "../../chess/overview-placements.js";
import {rayRange} from "../../chess/position-store.js";
import {diagonalJunction} from "./victory-march-destination.js";
import {SparseGame} from "../../chess/game.js";
import {appendPieceHistory} from "../../chess/piece-origins.js";
import {originalMarchSquare} from "../victory-march-state.js";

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

function gateFaces(store,points,radius) {
  const placements=new Set();
  for(const [x,y] of points){
    for(const row of overviewPlacements(store,isTransitionGate,x-radius,x+radius,y-radius,y+radius))placements.add(row);
  }
  // Preserve the original placement order when two faces are equally near.
  const faces=[];
  for(const row of [...placements].sort((a,b)=>a.order-b.order)){
    let local=facesByPlacement.get(row);
    if(!local){
      local=roofFaces(store,[null,row.id,row.x,row.y]);
      facesByPlacement.set(row,local);
    }
    faces.push(...local);
  }
  return faces;
}
function unopened(face,march) {
  const [,id,x,y]=face.part;
  return !(march.activations??[march]).some(a=>a.part[1]===id&&a.part[2]===x&&a.part[3]===y&&a.sector===face.sector);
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

// Only the original geometry is reusable. A long march takes hundreds of
// lock pawns. A capture can belong to a gate only at that exact square, so
// it need not rediscover all the nearby crossings on every later White turn.
const captureFaces=new WeakMap();
async function capturedFace(store,move,march,flank,crossingAllowed){
  const [x,y]=move.to;
  let cell=captureFaces.get(move);
  if(!cell || cell.store!==store || cell.x!==x || cell.y!==y){
    const gates=gateFaces(store,[move.to],0).filter(f=>same(f.to,move.to));
    cell={store,x,y,gates};
    captureFaces.set(move,cell);
  }
  const gate=cell.gates.find(f=>unopened(f,march));
  if(gate)return gate;
  if(flank&&same(flank.to,move.to))return flank;
  if(!crossingAllowed)return null;
  if(cell.crossing===undefined){
    const parts=await store.componentsFor({minX:x,maxX:x,minY:y,maxY:y});
    cell.crossing=null;
    for(const part of parts){
      if(store.templates[part[1]].source!=="transitions/crossing.txt")continue;
      const face=roofFaces(store,part,true).find(f=>same(f.to,[x,y]));
      if(face){cell.crossing=face;break;}
    }
  }
  return cell.crossing;
}

// Once the pawn is taken, four local plies finish the breach. The capture
// square identifies this sequence even when the user entered it by hand.
export async function finishTransitionGate(game,march,active,accept,isCurrent) {
  const flank=whiteEntranceFlank(game,march);
  const crossingAllowed=!march.activations?.some(a=>game.store.templates[a.part[1]].source==="transitions/crossing.txt");
  for(let i=game.history.length-1;i>march.ply;i--){
    const m=game.history[i];
    if(m.piece!=="queensW"||m.captured!=="pawnsB")continue;
    const face=await capturedFace(game.store,m,march,flank,crossingAllowed);
    if(!isCurrent())return null;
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
export async function approachTransitionGate(game,march,active,layout,ready,isCurrent,inside,accept,invariants,checkpoint,acceptOn,lookup) {
  const source=game.store.templates[march.part[1]].source;
  if(!source.startsWith("transitions/")||!active.actors.length)return null;
  const faces=gateFaces(game.store,active.actors,350).filter(f=>unopened(f,march));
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
  const detour=goals=>transitionDetour(game,march,active,layout,ready,isCurrent,inside,accept,invariants,checkpoint,acceptOn,goals,lookup);
  const ordinary=await detour([...first,...later]);
  if(ordinary||!isCurrent())return ordinary;
  const flank=whiteEntranceFlank(game,march);
  if(flank&&await game.pieceAt(...flank.to)==="pawnsB"){
    const turn=await detour([flank]);if(turn||!isCurrent())return turn;
  }
  if(march.activations?.some(a=>game.store.templates[a.part[1]].source==="transitions/crossing.txt"))return null;
  const approachCrossing=async()=>{
    const crossing=[];
    for(const face of await crossingFaces(game.store,active.actors)){
      if(inside(game.store,face.to)&&near(face)<=350&&await game.pieceAt(...face.to)==="pawnsB")crossing.push(face);
    }
    crossing.sort((a,b)=>near(a)-near(b));
    return crossing.length?detour(crossing):null;
  };
  // High in a network of diagonals, both lanes from the next crossing
  // can lead into defended entrances with no onward gate. Give the
  // source's own exit a chance before committing to that crossing.
  if(!faces.length && diagonalJunction(source) &&
      crossingDiagonals(game.store,march.part,layout.halt).some(exitLane)){
    active.approachCrossing=approachCrossing;
    return null;
  }
  return approachCrossing();
}

// Two long pawn diagonals pass through each crossing. Their lengths are encoded
// as runs. Inspect only the part inside the source and the actual gate rectangle
// at the lower end; validate the entire intervening segment on the live board.
const exitLane=lane=>lane.gate.t.source.startsWith("transitions/transition_exit");
function crossingDiagonals(store,part,halt) {
  const [,id,x,y]=part,t=store.templates[id],bounds={minX:x,maxX:x+t.width-1,minY:y,maxY:y+t.height-1};
  const lanes=[];
  for(const index of store.visibleLineIndices(bounds)){
    const line=store.manifest.lines[index],[tid,sx,sy,dx,dy,end]=line;
    if(store.templates[tid].source!=="transitions/diagonal_pipe_quantum.txt" || Math.abs(dx)!==1 || Math.abs(dy)!==1)continue;
    const range=rayRange(line,bounds);
    if(!range)continue;
    const last=dy<0?end:0,ex=sx+dx*last,ey=sy+dy*last;
    if(ey>=y)continue;
    for(const gate of overviewPlacements(store,isTransitionGate,ex-1,ex+1,ey-1,ey+1)){
      const landings=[];
      for(let gy=gate.y+gate.t.height-1;gy>=gate.y;gy--){
        const gx=ex+(gy-ey)*dx*dy;
        if(gx>=gate.x&&gx<gate.x+gate.t.width)landings.push([gx,gy]);
      }
      if(!landings.length)continue;
      const stages=[];
      for(let i=range[0];i<=range[1];i++)stages.push([sx+i*dx,sy+i*dy]);
      const middle=[x+(t.width-1)/2,y+(t.height-1)/2];
      stages.sort((a,b)=>distance(a,middle)-distance(b,middle));
      lanes.push({stages,landings,gate,priority:halt?Math.abs(ex-halt[0]):ey});
    }
  }
  // The nearer lane can point back at an entrance. Its bishop may
  // already guard the pawn, including beyond a diagonal crossing.
  // Prefer an exit and check the receiving position before committing.
  return lanes.sort((a,b)=>Number(exitLane(b))-Number(exitLane(a)) || a.priority-b.priority);
}

// A queen travelling down an open diagonal enters the same marked passage
// as a state queen. The authored moves supply targets only. Each move still
// needs the traveller's own capture permission and the actual gate occupants.
async function receivingGateRelease(game,march,active,lanes,{accept,acceptOn,isCurrent,lookup},projected){
  // During a lane probe the traveller has already been checked at its
  // departure. Only this exact, newly appended flight may justify it.
  const firstArrival=projected?game.history.length-1:march.ply+1;
  for(let i=game.history.length-1;i>=firstArrival;i--){
    const arrival=game.history[i];
    if(projected && arrival!==projected)return null;
    if(arrival.piece!=="queensW" || arrival.captured || !arrival.from)continue;
    const lane=lanes.find(l=>l.landings.some(p=>same(p,arrival.to))&&l.stages.some(p=>same(p,arrival.from)));
    if(!lane)continue;
    const {x,y,t}=lane.gate;
    const at=(u,v)=>[u+x,v+y];
    const {WHITE_RELEASE_ROUTES}=await import("../../strategy/release/white-release-routes.js");
    for(const route of WHITE_RELEASE_ROUTES[t.source]??[]){
      if(!isCurrent())return null;
      // Start with an authored pawn capture from the end of the diagonal.
      // The visitor may stop one square short of the published staging square.
      const [u,v,,,piece,captured]=route[0];
      if(piece!=="queensW"||captured!=="pawnsB"||!lane.landings.some(p=>same(p,at(u,v))))continue;
      const steps=route.map(([sx,sy,ex,ey,piece,captured],j)=>({from:j?at(sx,sy):arrival.to,to:at(ex,ey),piece,captured}));
      const inside=p=>p&&p[0]>=x&&p[0]<x+t.width&&p[1]>=y&&p[1]<y+t.height;
      let n=0,visitor=arrival.to;
      for(let j=i+1;j<game.history.length && n<steps.length;j++){
        const m=game.history[j],next=steps[n];
        if(!m.piece)continue;
        if(m.piece.endsWith("B")){
          if(m.captured==="queensW"&&same(m.to,visitor)){n=steps.length;break;}
        }else if(inside(m.from)||inside(m.to)){
          if(m.piece!==next.piece||m.captured!==next.captured||!m.from||!same(m.from,next.from)||!same(m.to,next.to)){
            // A guardian may have to recapture in this very gate while
            // the visitor is waiting. Keep the route only for the same
            // visitor and revalidate every remaining step below.
            if(m.captured && m.from && !same(m.from,visitor))continue;
            n=steps.length;
            break;
          }
          if(m.piece==="queensW"&&same(m.from,visitor))visitor=m.to;
          n++;
        }
      }
      if(n===steps.length||await game.pieceAt(...visitor)!=="queensW")continue;
      if(!projected&&!active.owns(visitor,game.history,march.sector)){
        const start=game.store.manifest.markers?.whiteQueenStart;
        if(!start||!diagonalJunction(game.store.templates[march.part[1]].source))continue;
        const origin=lookup?.matches(game.history)?lookup.originAt(visitor,"queensW"):originalMarchSquare(game,visitor,"queensW");
        if(!origin||!same(origin,start))continue;
      }
      const probe=new SparseGame(game.store);probe.restore(game);
      let trail=lookup?.matches(game.history)?lookup:null;
      probe.history=trail?game.history:[...game.history];
      let first=null;
      for(const move of steps.slice(n)){
        const board=first?probe:game,travelling=move.piece==="queensW"&&same(move.from,visitor);
        const context={travelling,inTransition:true,lookup:trail};
        if(!isCurrent()||await board.pieceAt(...move.from)!==move.piece || await board.pieceAt(...move.to)!==move.captured ||
          !await board.validatePattern(move.piece,move.from,move.to,move.captured) ||
          move.piece==="queensW"&&(await whitePieceAttackersAfter(board,move)).length ||
          !(first?await acceptOn(board,move,context):await accept(move,context))){first=null;break;}
        first??={ok:true,move,stage:"diagonal-gate-release",travelling,inTransition:true,
          reason:"Use the receiving gate's marked pawn and wall release after descending the diagonal."};
        probe.applySparseMove(move.from,move.to,move.piece,move.captured);
        if(trail){const next=appendPieceHistory(probe.history,move,trail);probe.history=next.history;trail=next.lookup;}
        else probe.history.push(move);
        if(travelling)visitor=move.to;
      }
      if(first)return first;
    }
  }
  return null;
}

export async function continueDiagonalGate(game,march,active,layout,options){
  const [,id,x,y]=march.part,t=game.store.templates[id];
  if(t.source!=="transitions/crossing.txt"&&!diagonalJunction(t.source))return null;
  for(let i=game.history.length-1;i>march.ply;i--){
    const m=game.history[i];
    if(m.piece==="queensW"&&!m.captured&&m.to[1]<y&&m.from?.[0]>=x&&m.from[0]-x<t.width&&
        m.from[1]>=y&&m.from[1]-y<t.height){
      const lanes=crossingDiagonals(game.store,march.part,layout?.halt);
      return receivingGateRelease(game,march,active,lanes,options);
    }
  }
  return null;
}

export async function resumeTransitionDiagonal(game,march,active,layout,{accept,acceptOn,isCurrent,invariants,checkpoint,inside,lookup}) {
  const source=game.store.templates[march.part[1]].source,junction=diagonalJunction(source);
  if(!active.actors.length||source!=="transitions/crossing.txt"&&!junction)return null;
  const context={travelling:true,inTransition:true},stage="diagonal-transit",lanes=crossingDiagonals(game.store,march.part,layout?.halt);
  const recent=new Set();
  for(let i=game.history.length-1;i>=march.ply;i--){
    const m=game.history[i];
    if(m.captured||m.piece==="pawnsW"||m.piece==="pawnsB")break;
    if(m.piece==="queensW")recent.add(m.from.join());
  }
  const step=async(board,from,to,history)=>{
    if(!isCurrent() || !inside(board.store,to) || await board.pieceAt(...to) || !await board.validatePattern("queensW",from,to,null))return null;
    const move={from,to,piece:"queensW",captured:null};
    if((await whitePieceAttackersAfter(board,move)).length)return null;
    if(!(board===game?await accept(move,context):await acceptOn(board,move,{...context,lookup:history})))return null;
    return {ok:true,move,stage,...context};
  };
  const ride=async(board,from,lane,history)=>{
    // Consecutive squares in this gate lie on the same ray. An occupied one
    // also blocks every deeper quiet landing. Prefer the lowest reachable one.
    const empty=[];
    for(const to of lane.landings){
      if(await board.pieceAt(...to))break;
      empty.push(to);
    }
    for(const to of empty.reverse()){
      if(!isCurrent())return null;
      const move=await step(board,from,to,history);
      if(!move)continue;
      const probe=new SparseGame(board.store);
      probe.restore(board);
      probe.applySparseMove(from,to,"queensW",null);
      const next=appendPieceHistory(board.history,move.move,history);
      probe.history=next.history;
      const release=await receivingGateRelease(probe,march,active,[lane],{
        accept:(candidate,context)=>acceptOn(probe,candidate,context),acceptOn,isCurrent,lookup:next.lookup
      },move.move);
      if(!release)continue;
      return {...move,reason:"Follow the open transition diagonal down into its gate."};
    }
    return null;
  };
  for(const lane of lanes)for(const from of active.actors){
    if(lane.stages.some(p=>same(p,from))&&active.owns(from,game.history,march.sector)){
      const direct=await ride(game,from,lane,lookup);
      if(direct||!isCurrent())return direct;
    }
  }
  for(const lane of lanes){
    const goals=[];
    for(const to of lane.stages){
      if(!isCurrent())return null;
      if(recent.has(to.join()) || await game.pieceAt(...to))continue;
      // These routes are quiet; no pawn on either attacking square can move
      // during our projected staging sequence.
      if(await game.pieceAt(to[0]-1,to[1]+1)==="pawnsB" || await game.pieceAt(to[0]+1,to[1]+1)==="pawnsB")continue;
      goals.push({to,stage,reason:"Align with an open diagonal leading to a transition gate.",
        onArrival:async(board,from,history)=>Boolean(await ride(board,from,lane,history))});
    }
    const ready=(from,goal,via)=>recent.has((via??goal.to).join())?null:step(game,from,via??goal.to,lookup);
    const staged=await checkedTransitionPath(game,march,active,goals,ready,isCurrent,inside,invariants,checkpoint,acceptOn,true,lookup);
    if(staged||!isCurrent())return staged;
  }
  // The other critical pawn in a turn can release a native queen behind
  // a solid pawn stack. The original state queen is still in this same
  // junction. Let her return directly to its outgoing diagonal only when
  // the marked passage and the entire receiving release are verified.
  const start=game.store.manifest.markers?.whiteQueenStart;
  const state=junction&&start&&lookup?.matches(game.history)&&lookup.positionOf(start,"queensW");
  if(state){
    const [,id,x,y]=march.part,t=game.store.templates[id];
    if(state[0]<x||state[0]>=x+t.width||state[1]<y||state[1]>=y+t.height)return null;
    for(const lane of lanes){
      if(!isCurrent())return null;
      if(lane.stages.some(p=>same(p,state))){
        const direct=await ride(game,state,lane,lookup);
        if(direct)return direct;
      }
      for(const to of lane.stages){
        if(recent.has(to.join()))continue;
        const first=await step(game,state,to,lookup);
        if(!first)continue;
        const probe=new SparseGame(game.store);
        probe.restore(game);
        probe.applySparseMove(state,to,"queensW",null);
        const next=appendPieceHistory(game.history,first.move,lookup);
        probe.history=next.history;
        if(await ride(probe,to,lane,next.lookup))
          return {...first,reason:"Return the state queen to the open diagonal for a release at its exit."};
      }
    }
  }
  return null;
}

