import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {compileBlackComponentBoundary} from "../../../src/analysis/components/black-component-boundary.js";
import {compileBlackInteriorPartition} from "../../../src/analysis/components/black-interior-partition.js";
import {finiteBlackReplies} from "../../../src/chess/finite-review-board.js";
import {piecesInBounds} from "../../../src/chess/position-store.js";
import {preparePieceHistory} from "../../../src/chess/piece-origins.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {marchTravellingSquares} from "../../../src/march/routes/victory-march-route.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {registerThreats} from "./register-threats.js";

const templates = new WeakMap();
const same = (a,b) => a && b && a[0] === b[0] && a[1] === b[1];
const distance = (a,b) => Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const moveKey = m => m.from + ">" + m.to;

export function interiorActors(template) {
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
  let lookup;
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
    // Untouched actors retain their original order. Replay from the
    // first block touching this placement's actors so moves back home,
    // replacements and captures keep their exact ordering as well.
    if(lookup===undefined)lookup=game.history.length>=2048?preparePieceHistory(game.history):null;
    const start=lookup?.firstTouchBlock(locals.map(({origin:[x,y]})=>[ox+x,oy+y]))??0;
    let minX=ox,minY=oy,maxX=ox+template.width-1,maxY=oy+template.height-1;
    const inside=([x,y])=>x>=minX&&x<=maxX&&y>=minY&&y<=maxY;
    for(let i=start;i<game.history.length;i++){
      const move=game.history[i];
      if(!inside(move.from)&&!inside(move.to))continue;
      const from = move.from.join(), to = move.to.join(), actor = actors.get(from);
      actors.delete(to);
      if (actor) {
        if (actor.piece !== move.piece) throw Error("Local actor changed at " + from);
        actors.delete(from);
        actors.set(to,actor);
        // Keep tracking an escaping actor when testing a failed line.
        if(!inside(move.to)){
          minX=Math.min(minX,move.to[0]);maxX=Math.max(maxX,move.to[0]);
          minY=Math.min(minY,move.to[1]);maxY=Math.max(maxY,move.to[1]);
        }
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

const min = (a,b) => a < b ? a : b;
const max = (a,b) => a > b ? a : b;
const cross = (a,b) => a[0]*b[1]-a[1]*b[0];

function registerRay(from,ray) {
  const origin=from.map(BigInt), dir=[ray.dx,ray.dy].map(BigInt), axis=ray.dx?0:1;
  const end=ray.blockerSquare
    ? (BigInt(ray.blockerSquare[axis])-origin[axis])*dir[axis]-(ray.capture?0n:1n)
    : Number.isFinite(ray.distance)?BigInt(ray.distance):2n*BigInt(Number.MAX_SAFE_INTEGER);
  const square=n=>origin.map((v,i)=>Number(v+n*dir[i]));
  return {origin,dir,end,square};
}

// Positive integral intersections of a register ray with a finite open
// White move segment. Collinear overlaps are emitted in travel order.
export function* interpositionSquares(from,ray,leg) {
  if (!leg) return;
  const {origin,dir,end,square}=registerRay(from,ray), a=leg.from.map(BigInt), b=leg.to.map(BigInt);
  const v=b.map((x,i)=>BigInt(Math.sign(Number(x-a[i]))));
  const axis=v[0]?0:1, length=(b[axis]-a[axis])*v[axis];
  if (length<2n) return;
  const offset=a.map((x,i)=>x-origin[i]), det=cross(dir,v);
  if (det) {
    const u=cross(offset,v), w=cross(offset,dir);
    if (u%det || w%det) return;
    const n=u/det, m=w/det;
    if (n>0n && n<=end && m>0n && m<length) yield square(n);
  } else if (!cross(offset,dir)) {
    const start=offset[axis]*dir[axis], last=(b[axis]-origin[axis])*dir[axis];
    const high=min(end,max(start,last)-1n);
    for (let n=max(1n,min(start,last)+1n);n<=high;n++) yield square(n);
  }
}

export async function registerCandidates(game,targets,radius,leg,travellers) {
  const registers = machineSnapshot(game.store.manifest,game.history).positions.slice(1);
  const moves = new Map();
  for (const [register,from] of registers.entries()) {
    if (!from) continue;
    for (const ray of await game.slidingRayLimits(from,"queensB")) {
      const add = async (to,interposition=false) => {
        const key = from + ">" + to;
        if (moves.has(key)) {
          if (interposition) moves.get(key).interposition=true;
          return;
        }
        const captured = await game.pieceAt(...to);
        if (captured?.endsWith("B") || !await game.validatePattern("queensB",from,to,captured)) return;
        moves.set(key,{family:"register",register,from,to,piece:"queensB",captured,...(interposition?{interposition:true}:{})});
      };
      if (ray.capture) await add(ray.blockerSquare);
      for (const to of interpositionSquares(from,ray,leg)) await add(to,true);
      // Intersect each ray with the small squares around the recent arrival
      // and vacancy. Never scan a long or infinite section of empty board.
      const {origin,dir,end,square}=registerRay(from,ray), r=BigInt(radius);
      for (const target of targets) {
        let lo=1n,hi=end;
        for (const [i,d] of dir.entries()) {
          const delta=BigInt(target[i])-origin[i];
          if (!d && (delta < -r || delta > r)) { hi=0n; break; }
          if (d) {
            lo=max(lo,delta*d-r);
            hi=min(hi,delta*d+r);
          }
        }
        for (let n=lo;n<=hi;n++) {
          const to=square(n);
          if(to.every(Number.isSafeInteger))await add(to);
        }
      }
    }
  }
  if (travellers.length) {
    // Two queens attack along the same lines in either direction. On the
    // board after the register arrives, the first White queen on each ray
    // can take it, even through the square the register just vacated.
    const targets = travellers.map(at => ({at,piece:"queensW"}));
    for (const move of await registerThreats(game,registers,targets,{arrivals:[...moves.values()]})) {
      if (!move.threats.length) continue;
      const {from,to,piece,captured,register} = move, id = moveKey(move);
      const offer = moves.get(id) ?? {family:"register",register,from,to,piece,captured};
      offer.offeredTo = move.threats.map(target => target.at);
      moves.set(id,offer);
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
    add(march?.part);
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
  const preparing=new Set(["shift-vacancy","clear-floor-rook","open-wall","open-upper-wall","open-side-wall"]);
  const opening=new Set(["open-wall","open-upper-wall","open-side-wall","leave-wall","leave-upper-wall","leave-side-wall",
    "clock-exit","exterior","escort-wall","breach-wall","bishop-lock","halt-lock","halt-clock-entry"]);
  let count=0,last;
  for(let i=game.history.length-1;i>march.ply;i--){
    const m=game.history[i];
    if(!m.piece.endsWith("W"))continue;
    const stage=i<start?source[i].stage:m.whiteResponse?.marchStage;
    count++;
    if(count===1){
      if(!preparing.has(stage))return false;
      last=stage;
    }else if((i<start&&!source[i].role)||opening.has(stage)||m.whiteResponse?.marchTravel)return false;
  }
  return count>40 && !(count===41 && opening.has(last));
}
