import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {compileBlackComponentBoundary} from "../../../src/analysis/components/black-component-boundary.js";
import {compileBlackInteriorPartition} from "../../../src/analysis/components/black-interior-partition.js";
import {finiteBlackReplies} from "../../../src/chess/finite-review-board.js";
import {piecesInBounds} from "../../../src/chess/position-store.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {marchTravellingSquares} from "../../../src/march/routes/victory-march-route.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {queenBends} from "../../../src/strategy/black/queen-bends.js";

const templates = new WeakMap();
const same = (a,b) => a && b && a[0] === b[0] && a[1] === b[1];
const distance = (a,b) => Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const moveKey = m => m.from + ">" + m.to;

function interiorActors(template) {
  if (!templates.has(template)) {
    const boundary = compileBlackComponentBoundary(template);
    const partition = compileBlackInteriorPartition({boundary,regions:deviationRegions(template)});
    const actors = boundary.actors.map(({id,origin,piece}) =>
      ({origin,piece,interior:partition.actorAreas.get(id)?.split("/").at(-1)}));
    templates.set(template,actors.filter(a => a.interior));
  }
  return templates.get(template);
}

export async function localCandidates(game,parts) {
  const candidates = [];
  for (const [,id,ox,oy] of parts) {
    const template = game.store.templates[id], locals = interiorActors(template);
    if (!locals.length) continue;
    const actors = new Map(locals.map(a => [[ox+a.origin[0],oy+a.origin[1]].join(),a]));
    // Conditional release fixtures can start after an original pawn was
    // removed. Only sparse overrides present before the very first ply may
    // retire such an actor without a physical capture in the stored history.
    const setup=game.history[0]?.before;
    for (const square of setup?.removed??[]) {
      const actor=actors.get(square);
      if (actor && setup.dynamic.get(square)!==actor.piece) actors.delete(square);
    }
    for (const move of game.history) {
      const from = move.from.join(), to = move.to.join(), actor = actors.get(from);
      actors.delete(to);
      if (actor) {
        if (actor.piece !== move.piece) throw Error("Local actor changed at " + from);
        actors.delete(from);
        actors.set(to,actor);
      }
    }
    const bounds = {minX:ox,minY:oy,maxX:ox+template.width-1,maxY:oy+template.height-1};
    const padded = {minX:ox-2,minY:oy-2,maxX:bounds.maxX+2,maxY:bounds.maxY+2};
    const limit = (template.width+4)*(template.height+4)+1;
    const {pieces,truncated} = await piecesInBounds(game.store,padded,game.removed,game.dynamic,limit);
    if (truncated) throw Error("Incomplete local board for " + template.source);
    const board = new Map(pieces.map(([x,y,p]) => [[x,y].join(),p]));
    for (const [from,actor] of actors) {
      if (board.get(from) !== actor.piece) throw Error("Missing original actor at " + from);
    }
    for (const move of finiteBlackReplies(board,bounds,actors.keys())) {
      const actor = actors.get(move.from.join());
      candidates.push({...move,family:"local",component:template.source,placement:[ox,oy],interior:actor.interior,origin:actor.origin});
    }
  }
  return candidates;
}

// Positive integral intersections of a register ray with a finite open
// White move segment. Collinear overlaps include every legal interposition.
export function interpositionDistances(from,ray,leg) {
  if (!leg) return [];
  const [a,b]=[leg.from,leg.to], length=distance(a,b);
  if (length<2) return [];
  const ux=ray.dx,uy=ray.dy,vx=(b[0]-a[0])/length,vy=(b[1]-a[1])/length;
  const dx=a[0]-from[0],dy=a[1]-from[1],det=ux*vy-uy*vx;
  if (det) {
    const n=(dx*vy-dy*vx)/det, m=(dx*uy-dy*ux)/det;
    return Number.isInteger(n) && Number.isInteger(m) && n>0 && n<=ray.distance && m>0 && m<length?[n]:[];
  }
  if (dx*uy!==dy*ux) return [];
  const start=ux?dx*ux:dy*uy, end=start+length*(ux?vx*ux:vy*uy);
  const lo=Math.max(1,Math.min(start,end)+1),hi=Math.min(ray.distance,Math.max(start,end)-1);
  return Array.from({length:Math.max(0,hi-lo+1)},(_,i)=>lo+i);
}

export async function registerCandidates(game,targets,radius,leg,travellers) {
  const registers = machineSnapshot(game.store.manifest,game.history).positions.slice(1);
  const moves = new Map();
  for (const [register,from] of registers.entries()) {
    if (!from) continue;
    for (const ray of await game.slidingRayLimits(from,"queensB")) {
      const add = async (n,interposition=false) => {
        const to = [from[0]+n*ray.dx,from[1]+n*ray.dy], key = from + ">" + to;
        if (moves.has(key)) {
          if (interposition) moves.get(key).interposition=true;
          return;
        }
        const captured = await game.pieceAt(...to);
        if (captured?.endsWith("B") || !await game.validatePattern("queensB",from,to,captured)) return;
        moves.set(key,{family:"register",register,from,to,piece:"queensB",captured,...(interposition?{interposition:true}:{})});
      };
      if (ray.capture && Number.isFinite(ray.distance)) await add(ray.distance);
      for (const n of interpositionDistances(from,ray,leg)) await add(n,true);
      // Intersect each ray with the small squares around the recent arrival
      // and vacancy. Never scan a long or infinite section of empty board.
      for (const target of targets) {
        let lo = 1, hi = ray.distance;
        for (const [i,d] of [ray.dx,ray.dy].entries()) {
          const delta = target[i]-from[i];
          if (!d && Math.abs(delta)>radius) { hi=0; break; }
          if (d) {
            lo = Math.max(lo,delta*d-radius);
            hi = Math.min(hi,delta*d+radius);
          }
        }
        for (let n=lo;n<=hi;n++) await add(n);
      }
    }
    // Where the two rays run in different directions there is only one
    // intersection. The register leaving its origin cannot unblock the
    // traveller's ray to that intersection. Check both actual paths.
    for (const queen of travellers) {
      for (const to of queenBends(from,queen)) {
        const id=moveKey({from,to}), existing=moves.get(id);
        const captured=await game.pieceAt(...to);
        if (captured?.endsWith("B") || !await game.validatePattern("queensW",queen,to,"queensB")) continue;
        if (!existing && !await game.validatePattern("queensB",from,to,captured)) continue;
        const offer=existing??{family:"register",register,from,to,piece:"queensB",captured};
        (offer.offeredTo??=[]).push(queen);
        moves.set(id,offer);
      }
    }
  }
  return [...moves.values()];
}

// Every selected family is represented even if many more local quiet moves
// exist. Identical physical choices shared with the reference or wait control
// fork once. Store the entire eligible list to reproduce all omissions.
export function selectCandidates(candidates,width,last) {
  const unique = new Map(), selected = new Set();
  const score = m => m.captured==="kingsW" ? 0 : m.captured==="queensW" ? 1 : m.captured ? 2 : 3;
  for (const m of candidates) {
    const key = moveKey(m), old = unique.get(key);
    if (old) old.families.push(m.family);
    else unique.set(key,{...m,families:[m.family]});
  }
  const groups = new Map();
  for (const m of unique.values()) for (const family of m.families) {
    const id = family==="register" ? (m.interposition?"interposition":m.captured?"register capture":"register arrival") : family;
    if (!groups.has(id)) groups.set(id,[]);
    groups.get(id).push(m);
    if (family==="register" && m.offeredTo?.length) {
      if (!groups.has("register offer")) groups.set("register offer",[]);
      groups.get("register offer").push(m);
    }
  }
  for (const group of groups.values()) {
    group.sort((a,b) => score(a)-score(b) ||
      Math.min(distance(a.to,last.to),distance(a.to,last.from))-Math.min(distance(b.to,last.to),distance(b.to,last.from)) ||
      moveKey(a).localeCompare(moveKey(b),"en"));
    for (const m of group.slice(0,width)) selected.add(moveKey(m));
  }
  const eligible=[...unique.values()];
  return {eligible,selected:eligible.filter(m=>selected.has(moveKey(m)))};
}

export async function choicesAfterWhite(game,reference,{radius,width,scope,offers,localOnly},leg,wait) {
  const last = game.history.at(-1), march = await victoryMarchState(game);
  const parts = new Map();
  const add = p => { if (p) parts.set(p.slice(1,4).join(),p); };
  if (scope==="all") {
    for (const p of game.store.manifest.overview.components) add([null,...p]);
  } else {
    add(march.part);
    for (const [x,y] of [last.from,last.to]) {
      for (const p of await game.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y})) {
        const t=game.store.templates[p[1]];
        if (x>=p[2] && x<p[2]+t.width && y>=p[3] && y<p[3]+t.height) add(p);
      }
    }
  }
  const candidates = await localCandidates(game,parts.values());
  if(!localOnly){
    const travellers=offers==="travellers"?marchTravellingSquares(game,march):[];
    candidates.push(...await registerCandidates(game,[last.from,last.to],radius,leg,travellers));
  }
  if (reference) candidates.push({...reference,family:"reference"});
  if (wait?.from) candidates.push({...wait,piece:await game.pieceAt(...wait.from),family:"wait"});
  return selectCandidates(candidates,width,last);
}

export function followsReference(game,moves,start) {
  return game.history.slice(start).every((m,i) => same(m.from,moves[start+i]?.from) && same(m.to,moves[start+i]?.to));
}

// Exact physical occupancy relative to the root. Distinguish a new native
// activation on the same board. Clock and move history remain in the trace,
// so a repetition is observable without treating it as a chess draw.
export function progressKey(plies,activationPly) {
  const original=new Map(), changed=new Map();
  function replace(square,before,after) {
    const k=square.join();
    if (!original.has(k)) original.set(k,before??null);
    if (original.get(k)===(after??null)) changed.delete(k);
    else changed.set(k,after??null);
  }
  for (const m of plies) {
    replace(m.from,m.piece,null);
    replace(m.to,m.captured,m.piece);
  }
  return JSON.stringify([activationPly,[...changed].sort(([a],[b])=>a<b?-1:a>b?1:0)]);
}

// A complete stage-labelled prefix identifies when a band has already made
// an opening or commenced its onward travel. Raw author transcripts do not
// carry stages: treat their unannotated part as unknown for this extra test.
export function lateFirstVacancy(game,march,source,start) {
  const white=game.history.map((m,i)=>({m,i})).slice(march.ply+1).filter(({m})=>m.piece.endsWith("W"));
  if (white.length<=40) return false;
  const preparing=new Set(["shift-vacancy","clear-floor-rook","open-wall","open-upper-wall","open-side-wall"]);
  const opening=new Set(["open-wall","open-upper-wall","open-side-wall","leave-wall","leave-upper-wall","leave-side-wall",
    "clock-exit","exterior","escort-wall","breach-wall","bishop-lock","halt-lock","halt-clock-entry"]);
  const stage=({m,i})=>i<start?source[i].stage:m.whiteResponse?.marchStage;
  const last=stage(white.at(-1));
  if (!preparing.has(last) || (white.length===41 && opening.has(last))) return false;
  return !white.slice(0,-1).some(row=>(row.i<start&&!source[row.i].role)||opening.has(stage(row))||row.m.whiteResponse?.marchTravel);
}
