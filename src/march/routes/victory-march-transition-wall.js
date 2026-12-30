import {activateMarchWall,marchWallSector} from "./victory-march-route.js";
import {whitePieceAttackers,whitePieceAttackersAfter} from "../../strategy/white/white-mainline-continuation.js";
import {marchConfinementCheck} from "../victory-march-history.js";
import {checkedTransitionPath,transitionDetour,verifiedApproach} from "./victory-march-transition-path.js";
import {queenBends} from "../../strategy/black/queen-bends.js";
import {overviewPlacements} from "../../chess/overview-placements.js";
import {rayRange} from "../../chess/position-store.js";
import {diagonalJunction} from "./victory-march-destination.js";
import {SparseGame} from "../../chess/game.js";
import {pieceHistoryTrail} from "../../chess/piece-origins.js";
import {originalMarchSquare,quietQueenVisits} from "../victory-march-state.js";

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
const faceRadius=350,cellWidth=128;
const crossingCells=new WeakMap();
async function crossingFaces(store,points){
  let cells=crossingCells.get(store);if(!cells){cells=new Map();crossingCells.set(store,cells);}
  const result=new Map();
  for(const point of points){
    const x=Math.floor(point[0]/cellWidth)*cellWidth,y=Math.floor(point[1]/cellWidth)*cellWidth,k=[x,y].join();
    let faces=cells.get(k);
    if(!faces){
      faces=[];
      const farEdge=cellWidth-1+faceRadius;
      const bounds={minX:x-faceRadius,minY:y-faceRadius,maxX:x+farEdge,maxY:y+farEdge};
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
  const faces=gateFaces(game.store,active.actors,faceRadius).filter(f=>unopened(f,march));
  const near=f=>Math.min(...active.actors.map(p=>distance(p,f.to)));
  const dest=layout.halt?.[0];
  const candidates=faces.filter(f=>near(f)<=faceRadius && (dest===undefined||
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
  const approachCrossing=async(maxDistance=Infinity)=>{
    const crossing=[],distances=new Map();
    for(const face of await crossingFaces(game.store,active.actors)){
      if(!inside(game.store,face.to)||near(face)>faceRadius)continue;
      if(Number.isFinite(maxDistance)){
        // A crossing can have many roof pawns but only two diagonal lanes.
        // Compare their exits once per placement, without walking the pipes.
        if(!distances.has(face.part)){
          const exit=crossingDiagonals(game.store,face.part,layout.halt).find(exitLane);
          distances.set(face.part,exit?.priority??Infinity);
        }
        if(distances.get(face.part)>=maxDistance)continue;
      }
      if(await game.pieceAt(...face.to)==="pawnsB")crossing.push(face);
    }
    crossing.sort((a,b)=>(distances.get(a.part)??0)-(distances.get(b.part)??0)||near(a)-near(b));
    return crossing.length?detour(crossing):null;
  };
  // A junction's own exit can land thousands of bishop locks away. Prefer
  // a reachable crossing with an exit closer to HALT than both the junction
  // and its own exit. Two defended entrances are never such a shortcut.
  const exit=!faces.length && diagonalJunction(source) &&
    crossingDiagonals(game.store,march.part,layout.halt).find(exitLane);
  if(exit){
    active.approachCrossing=approachCrossing;
    return layout.halt?approachCrossing(Math.min(exit.priority,Math.abs(march.part[2]-dest))):null;
  }
  return approachCrossing();
}

// A closed junction can leave the natives in a long passage between parallel
// diagonals. The first blocker on a descending ray marks the far end. Search
// the same local gate and crossing faces there, without expanding the strip.
export async function distantTransitionFace(game,march,active,firstLegs,ready,isCurrent,inside,acceptOn,lookup){
  const canCross=!(march.activations??[march]).some(a=>game.store.templates[a.part[1]].source==="transitions/crossing.txt");
  for(const from of active.actors){
    if(!isCurrent())return null;
    const rays=firstLegs.get(from)??await game.slidingRayLimits(from,"queensW");
    for(const {dx,dy,blockerSquare:end} of rays){
      if(dy!==-1||!end||distance(end,from)<=faceRadius||!inside(game.store,end))continue;
      const faces=gateFaces(game.store,[end],faceRadius);
      if(canCross)faces.push(...await crossingFaces(game.store,[end]));
      for(const face of faces){
        if(!isCurrent())return null;
        const {to}=face;
        if(distance(end,to)>faceRadius||!inside(game.store,to)||!unopened(face,march))continue;
        const atEnd=same(to,end);
        const bends=atEnd?[]:queenBends(from,to,at=>distance(at,to)<=faceRadius &&
          at[1]>end[1] && at[1]<from[1] && at[0]-from[0]===(from[1]-at[1])*dx);
        if((!atEnd&&!bends.length)||await game.pieceAt(...to)!=="pawnsB")continue;
        if(atEnd){
          const direct=await ready(from,face);
          if(direct)return direct;
        }
        for(const at of bends){
          if(!inside(game.store,at)||!await game.validatePattern("queensW",at,to,"pawnsB"))continue;
          const first=await ready(from,face,at);
          if(first&&await verifiedApproach(game,first,[{to,captured:"pawnsB"}],acceptOn,isCurrent,lookup))return first;
        }
      }
    }
  }
  return null;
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

// Prefer the immediate pawn release. A bishop that covers it in an exit
// gate can open the marked horizontal passage to the central release.
async function entryRoutes(lane){
  const {x,y,t}=lane.gate;
  const {WHITE_RELEASE_ROUTES}=await import("../../strategy/release/white-release-routes.js");
  return (WHITE_RELEASE_ROUTES[t.source]??[]).filter(route=>{
    const [u,v,,,piece,captured]=route[0];
    return piece==="queensW" && (captured==="pawnsB"||!captured&&exitLane(lane)) &&
      lane.landings.some(p=>same(p,[x+u,y+v]));
  }).sort((a,b)=>Number(!a[0][5])-Number(!b[0][5]));
}

// Two successive pawn captures along a band can expose a second file.
// If the original release is covered, keep its pawn in place as a screen
// and step aside above the other file. This alternative needs a physical
// pawn, rook and native queen stack, just like an ordinary roof opening.
function* gateReleases(template,routes){
  yield* routes;
  for(const route of routes){
    const [first,second]=route;
    if(!second||[first,second].some(m=>m[4]!=="queensW"||m[5]!=="pawnsB"))continue;
    const [a,b,x,y]=second;
    if(b!==y||a!==first[2]||b!==first[3]||Math.abs(x-a)<2)continue;
    if(stack.some((p,i)=>template.pieceMap.get([x,y-1-i].join())!==p))continue;
    yield [first,second,[x,y,x+Math.sign(a-x),y,"queensW",null],
      ...stack.map((p,i)=>[x,y-1-i,x,y-i,p,null])];
  }
}

// In a quiet approach the traveller vacates the approach ray to take the
// pawn. This cannot remove an existing defender. Avoid trying every bend
// and every empty landing against the same bishop, especially on tall boards.
async function guardedEntry(game,lane){
  if(!lane.gate.t.source.startsWith("transitions/transition_entrance"))return null;
  const routes=await entryRoutes(lane);
  if(routes.length!==1)return null;
  const [u,v,a,b]=routes[0][0],{x,y}=lane.gate,to=[x+a,y+b];
  if(await game.pieceAt(...to)!=="pawnsB")return null;
  const attacks=await whitePieceAttackers(game,to,"queensW");
  if(!attacks.length)return null;
  // Only an aligned second queen can recapture from the crossing.
  const [p,q]=lane.stages[0];
  return {to,supported:attacks.length===1 && attacks[0].piece==="bishopsB" &&
    Math.abs(u-a)===Math.abs(v-b) && (p-to[0])*(v-b)===(q-to[1])*(u-a)};
}

function project(board,move,lookup){
  const probe=new SparseGame(board.store);
  probe.restore(board);
  probe.applySparseMove(move.from,move.to,move.piece,move.captured);
  // Keep the fixed prefix available to nested checks on this private branch.
  const next=pieceHistoryTrail(board.history,lookup)(move);
  probe.history=next.history;
  return {probe,lookup:next.lookup};
}

// Check the whole remaining release on this board. A supported entry may
// offer its first queen to exactly one bishop. All other landings stay safe.
async function checkRelease(game,steps,visitor,{isCurrent,acceptOn,lookup},guard=null){
  const advance=pieceHistoryTrail(game.history,lookup);
  let board=game,first=null;
  for(const move of steps){
    const travelling=move.piece==="queensW"&&visitor!==null&&same(move.from,visitor);
    if(!isCurrent()||await board.pieceAt(...move.from)!==move.piece || await board.pieceAt(...move.to)!==move.captured ||
        !await board.validatePattern(move.piece,move.from,move.to,move.captured))return null;
    if(move.piece==="queensW"){
      const attacks=await whitePieceAttackersAfter(board,move);
      if(!first&&guard){
        if(attacks.length!==1||!same(attacks[0].from,guard.from)||attacks[0].piece!=="bishopsB")return null;
      }else if(attacks.length)return null;
    }
    if(!await acceptOn(board,move,{travelling,inTransition:true,lookup,followPath:true}))return null;
    first??={ok:true,move,stage:"diagonal-gate-release",travelling,inTransition:true,
      reason:"Use the receiving gate's marked pawn and wall release after descending the diagonal."};
    if(move===steps.at(-1))break;
    if(board===game){board=new SparseGame(game.store);board.restore(game);}
    board.applySparseMove(move.from,move.to,move.piece,move.captured);
    const next=advance(move);
    board.history=next.history;
    lookup=next.lookup;
    if(travelling)visitor=move.to;
  }
  return first;
}

// When both diagonals return to defended entrances, send another native
// queen along the cleared line. Verify the actual guardian, the Black ply
// before recapture and the onward release with either queen surviving.
async function supportEntry(game,march,active,lane,arrival,steps,options){
  const {isCurrent,invariants,checkpoint,guardReply}=options,first=steps[0];
  if(!guardReply||!first||first.piece!=="queensW"||first.captured!=="pawnsB"||
      !active.owns(first.from,game.history,march.sector,options.lookup))return null;
  const guard=await guardedEntry(game,lane);
  if(!guard?.supported||!same(guard.to,first.to))return null;
  const [bishop]=await whitePieceAttackersAfter(game,first);
  if(bishop?.piece!=="bishopsB")return null;
  const ready=async(board,from,_lane,lookup)=>{
    if(!isCurrent()||!await board.validatePattern("queensW",from,first.from,"queensW"))return null;
    const take=project(board,first,lookup);
    const recapture={from,to:first.to,piece:"queensW",captured:"bishopsB"};
    const attack=project(take.probe,bishop,take.lookup);
    if(!await attack.probe.validatePattern("queensW",from,first.to,"bishopsB")||
        (await whitePieceAttackersAfter(attack.probe,recapture)).length)return null;
    const quiet=await checkRelease(board,steps,first.from,{...options,lookup},bishop);
    if(!quiet)return null;
    const changed=[bishop.from,bishop.to];
    // This bishop can threaten an entrance on its next move. Only the
    // normal immediate-interception rule for that actor may defer the threat.
    let threat;
    const confined=marchConfinementCheck(invariants,{checkpoint,onThreatenedEscape:v=>{threat=v;}});
    invariants.inheritCheckedHistory(board,attack.probe);
    if(await invariants.changedPositionViolation(attack.probe,changed,attack.probe.history,isCurrent,true,false,attack.lookup) ||
        await confined(attack.probe,changed,attack.probe.history,isCurrent,{lookup:attack.lookup}) ||
        threat && (threat.piece!==bishop.piece||!same(threat.from,bishop.to)) ||
        !await guardReply(attack.probe,first.to,from,attack.lookup))return null;
    const after=project(attack.probe,recapture,attack.lookup);
    if(!await checkRelease(after.probe,steps.slice(1),first.to,{...options,lookup:after.lookup}))return null;
    return {...quiet,reason:"Take the entrance pawn with an eligible queen ready to recapture the guarding bishop."};
  };
  return stageDiagonal(game,march,active,[lane],options,ready,arrival+1);
}

function betweenOnRank(from,to,point){
  return from[1]===to[1] && point[1]===to[1] &&
    point[0]>Math.min(from[0],to[0]) && point[0]<Math.max(from[0],to[0]);
}

// In an exit, one actor can guard the side pawn while another blocks
// the horizontal passage. Split the marked leg at each such landing.
// checkRelease still verifies every capture and the entire continuation.
function exitPassage(game,step,start,projected){
  let {from,to}=step;
  const steps=[];
  if(!same(from,start)&&!betweenOnRank(start,to,from)){
    // During a lane probe try the marked landing directly. A visitor on
    // the real board may be one square past it when the bishop moves.
    if(projected)return null;
    steps.push({from,to:start,piece:"queensW",captured:null});
    from=start;
  }
  if(from[1]===to[1]){
    const dx=Math.sign(to[0]-from[0]);
    for(let x=from[0]+dx;x!==to[0];x+=dx){
      const at=[x,from[1]],captured=game.dynamic.get(at.join());
      if(captured!=="pawnsB"&&captured!=="bishopsB")continue;
      steps.push({from,to:at,piece:"queensW",captured});
      from=at;
    }
  }
  return [...steps,{...step,from}];
}

// A queen travelling down an open diagonal enters the same marked passage
// as a state queen. The authored moves supply targets only. Each move still
// needs the traveller's own capture permission and the actual gate occupants.
async function receivingGateRelease(game,march,active,lanes,options,projected){
  const {isCurrent,lookup}=options;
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
    for(const route of gateReleases(t,await entryRoutes(lane))){
      if(!isCurrent())return null;
      const steps=route.map(([sx,sy,ex,ey,piece,captured],j)=>({from:j?at(sx,sy):arrival.to,to:at(ex,ey),piece,captured}));
      const inside=p=>p&&p[0]>=x&&p[0]<x+t.width&&p[1]>=y&&p[1]<y+t.height;
      let n=0,visitor=arrival.to,clear,returnTo;
      for(let j=i+1;j<game.history.length && n<steps.length;j++){
        const m=game.history[j],next=steps[n];
        if(!m.piece)continue;
        if(m.piece.endsWith("B")){
          if(m.captured==="queensW"&&same(m.to,visitor)){
            // A staged escort can replace this visitor only by immediately
            // recapturing the attacking bishop on the first critical pawn.
            const reply=game.history[j+1];
            if(returnTo||n!==1||m.piece!=="bishopsB"||reply?.piece!=="queensW"||reply.captured!=="bishopsB"||
                !same(reply.to,visitor)||!lane.stages.some(p=>same(p,reply.from))){n=steps.length;break;}
            j++;
          }
        }else if(inside(m.from)||inside(m.to)){
          if(clear&&m.piece==="queensW"&&m.from&&same(m.from,clear)&&same(m.to,arrival.to)){clear=null;continue;}
          const movedVisitor=m.piece==="queensW"&&m.from&&same(m.from,visitor);
          if(returnTo&&movedVisitor&&same(m.to,returnTo)){visitor=m.to;returnTo=null;continue;}
          // A change of landing on the incoming diagonal does not commit
          // the queen to a route. The gate can close again on Black's turn.
          if(!n&&movedVisitor&&!returnTo&&(
              !m.captured&&lane.landings.some(p=>same(p,m.to)) ||
              !next.captured&&m.captured&&betweenOnRank(next.from,next.to,m.to))){
            visitor=m.to;
            next.from=visitor;
            continue;
          }
          if(m.piece!==next.piece||m.captured!==next.captured||!m.from||!same(m.from,next.from)||!same(m.to,next.to)){
            // The visitor herself may have the compulsory capture. Follow
            // her through any further captures without advancing the route.
            if(movedVisitor&&m.captured&&inside(m.to)){
              returnTo??=visitor;
              visitor=m.to;
              continue;
            }
            // A guardian may have to recapture in this very gate while
            // the visitor is waiting. Keep the route only for the same
            // visitor and revalidate every remaining step below.
            if(m.captured && m.from && !same(m.from,visitor)){
              if(m.piece==="queensW" && m.captured==="bishopsB" && next.piece==="pawnsW" &&
                  same(m.to,next.to) && lane.stages.some(p=>same(p,m.from)))clear=m.to;
              continue;
            }
            n=steps.length;
            break;
          }
          if(movedVisitor)visitor=m.to;
          n++;
        }
      }
      if(n===steps.length||await game.pieceAt(...visitor)!=="queensW")continue;
      if(!projected&&!active.owns(visitor,game.history,march.sector,lookup)){
        const start=game.store.manifest.markers?.whiteQueenStart;
        if(!start||!diagonalJunction(game.store.templates[march.part[1]].source))continue;
        const origin=lookup?.matches(game.history)?lookup.originAt(visitor,"queensW"):originalMarchSquare(game,visitor,"queensW");
        if(!origin||!same(origin,start))continue;
      }
      const remaining=steps.slice(n);
      if(!n&&!remaining[0].captured){
        const opening=exitPassage(game,remaining[0],at(route[0][0],route[0][1]),projected);
        if(!opening)continue;
        remaining.splice(0,1,...opening);
      }
      // The bishop can occupy the breach after the visitor steps aside but
      // before the pawn advances. Clear the recapturer off that file first.
      if(clear&&await game.pieceAt(...clear)==="queensW"&&active.owns(clear,game.history,march.sector,lookup))
        remaining.unshift({from:clear,to:arrival.to,piece:"queensW",captured:null});
      // Rejoin only if the return square, the segment and the whole remaining
      // release still pass their checks with the actual surviving pieces.
      if(returnTo)remaining.unshift({from:visitor,to:returnTo,piece:"queensW",captured:null});
      const next=await checkRelease(game,remaining,visitor,options);
      if(next)return next;
      if(!n&&isCurrent()&&game.store.templates[march.part[1]].source==="transitions/crossing.txt"){
        const supported=await supportEntry(game,march,active,lane,i,remaining,options);
        if(supported)return supported;
      }
    }
  }
  return null;
}

export async function continueDiagonalGate(game,march,active,layout,options){
  const [,id,x,y]=march.part,t=game.store.templates[id];
  if(t.source!=="transitions/crossing.txt"&&!diagonalJunction(t.source))return null;
  let lanes,arrived=false;
  for(let i=game.history.length-1;i>march.ply;i--){
    const m=game.history[i];
    if(!options.isCurrent())return null;
    // An obligatory local recapture can vacate the very square the
    // receiving release would clear. Check the original queen on that
    // lane, even when the visitor is still many moves from the entrance.
    if(m.captured&&m.from&&m.piece?.endsWith("W")&&m.piece!=="queensW"){
      lanes??=crossingDiagonals(game.store,march.part,layout?.halt);
      for(const lane of lanes){
        const {x:ox,y:oy,t:gate}=lane.gate;
        if(m.from[0]<ox||m.from[1]<oy||m.from[0]>=ox+gate.width||m.from[1]>=oy+gate.height)continue;
        for(const route of await entryRoutes(lane)){
          const [sx,sy,ex,ey,piece,captured]=route.at(-1),from=[ox+sx,oy+sy],to=[ox+ex,oy+ey];
          if(piece!=="queensW"||captured||!same(m.from,to)||game.dynamic.has(from.join())||
              gate.pieceMap.get([sx,sy].join())!==piece)continue;
          const release=await checkRelease(game,[{from,to,piece,captured}],null,options);
          if(release)return {...release,reason:"Move the receiving wall queen into the vacancy left by the guardian's capture."};
        }
      }
    }
    if(m.piece==="queensW"&&!m.captured&&m.to[1]<y&&m.from?.[0]>=x&&m.from[0]-x<t.width&&
        m.from[1]>=y&&m.from[1]-y<t.height)arrived=true;
  }
  if(!arrived)return null;
  return receivingGateRelease(game,march,active,lanes??crossingDiagonals(game.store,march.part,layout?.halt),options);
}

async function stageDiagonal(game,march,active,lanes,options,onStage,since=march.ply,allowState=false){
  const {isCurrent,invariants,checkpoint,inside,lookup,acceptOn}=options;
  const context={travelling:true,inTransition:true},stage="diagonal-transit";
  const revisits=quietQueenVisits(game.history,since);
  const step=async(board,from,to,history)=>{
    if(!isCurrent() || !inside(board.store,to) || await board.pieceAt(...to) || !await board.validatePattern("queensW",from,to,null))return null;
    const move={from,to,piece:"queensW",captured:null};
    if((await whitePieceAttackersAfter(board,move)).length)return null;
    if(!await acceptOn(board,move,{...context,lookup:history,followPath:true}))return null;
    return {ok:true,move,stage,...context};
  };
  const ride=(board,from,lane,history)=>onStage(board,from,lane,history,step);
  for(const lane of lanes)for(const from of active.actors){
    if(lane.stages.some(p=>same(p,from))&&active.owns(from,game.history,march.sector,lookup)){
      const direct=await ride(game,from,lane,lookup);
      if(direct||!isCurrent())return direct;
    }
  }
  for(const lane of lanes){
    const goals=[];
    for(const to of lane.stages){
      if(!isCurrent())return null;
      if(active.actors.every(from=>revisits(from,to)) || await game.pieceAt(...to))continue;
      // These routes are quiet; no pawn on either attacking square can move
      // during our projected staging sequence.
      if(await game.pieceAt(to[0]-1,to[1]+1)==="pawnsB" || await game.pieceAt(to[0]+1,to[1]+1)==="pawnsB")continue;
      goals.push({to,stage,reason:"Align with an open diagonal leading to a transition gate.",
        onArrival:async(board,from,history)=>Boolean(await ride(board,from,lane,history))});
    }
    const ready=(from,goal,via)=>revisits(from,goal.to)||via&&revisits(from,via)?null:step(game,from,via??goal.to,lookup);
    // A support queen can have a shorter quiet history than the first
    // traveller. The passage check must use this stage's own start ply.
    const staged=await checkedTransitionPath(game,march,{...active,revisits},goals,ready,isCurrent,inside,invariants,checkpoint,acceptOn,true,lookup);
    if(staged||!isCurrent())return staged;
  }
  // The other critical pawn in a turn can release a native queen behind
  // a solid pawn stack. The original state queen is still in this same
  // junction. Let her return directly to its outgoing diagonal only when
  // the marked passage and the entire receiving release are verified.
  const start=game.store.manifest.markers?.whiteQueenStart;
  const state=allowState&&start&&lookup?.matches(game.history)&&lookup.positionOf(start,"queensW");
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
        if(revisits(state,to))continue;
        const first=await step(game,state,to,lookup);
        if(!first)continue;
        const next=project(game,first.move,lookup);
        if(await ride(next.probe,to,lane,next.lookup))
          return {...first,reason:"Return the state queen to the open diagonal for a release at its exit."};
      }
    }
  }
  return null;
}

export async function resumeTransitionDiagonal(game,march,active,layout,options) {
  const {isCurrent}=options;
  const source=game.store.templates[march.part[1]].source,junction=diagonalJunction(source);
  if(!active.actors.length||source!=="transitions/crossing.txt"&&!junction)return null;
  const single=[],pair=[];
  for(const lane of crossingDiagonals(game.store,march.part,layout?.halt)){
    if(!isCurrent())return null;
    const guard=await guardedEntry(game,lane);
    if(!guard)single.push(lane);
    else if(!junction&&guard.supported)pair.push(lane);
  }
  const ride=async(board,from,lane,history,step)=>{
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
      const next=project(board,move.move,history);
      const release=await receivingGateRelease(next.probe,march,active,[lane],{...options,lookup:next.lookup},move.move);
      if(!release)continue;
      return {...move,reason:"Follow the open transition diagonal down into its gate."};
    }
    return null;
  };
  if(single.length){
    const direct=await stageDiagonal(game,march,active,single,options,ride,march.ply,junction);
    if(direct||!isCurrent())return direct;
  }
  return pair.length?stageDiagonal(game,march,active,pair,options,ride):null;
}

