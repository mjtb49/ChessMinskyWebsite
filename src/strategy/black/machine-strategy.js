import {parseReviewBundle,blackThreats,classifyQueenCapturesCooperatively,trackWhitePawns,ignoredPawnSquares} from "../../review/components/capture-review.js";
import {reviewEntries,reviewPolicySignature} from "../../review/components/review-navigation.js";
import {reviewFingerprint,configurationKey} from "../../review/components/review-configurations.js";
import {componentLineBindings} from "../../playback/component-lines.js";
import {throughRouteBindings,createThroughRouteCatalogue} from "../../review/components/through-route-review.js";
import {createPhaseCatalogue} from "../../review/components/strategy-review.js";
import {additionalReviewEntries,instructionReviewArrangements,createAdditionalReviewCatalogue} from "../../review/components/additional-review.js";
import {configurationGuardContext,externalGuard,registerGuardRays} from "../../review/components/external-review-guards.js";
import {captureReviewOptions,diagonalPawnPorts,lowerDiagonalPorts} from "./pawn-chain-ports.js";
import {CapturePreview} from "../../review/components/capture-preview.js";
import {SparseGame,lockedPlaybackMove} from "../../chess/game.js";
import {findBlackKingCapture,findWhiteKingCapture,firstBlackCaptureOn,originalKingSquares,trackedKingSquare} from "../../chess/king-squares.js";
import {blackProposalGame,canWaitWithRegister,enclosedBlackKingWait,immediateBlackDraw,proposeBlackTerminal} from "./terminal.js";
import {piecesInBounds,rayContains} from "../../chess/position-store.js";
import {alignedLeakSquares,overviewPlacements} from "../../chess/overview-placements.js";
import {gameMachineSnapshot} from "../../playback/abstract-machine.js";
import {forkAtDeviation} from "../../playback/playback-fork.js";
import {MachinePlayback} from "../../playback/machine-line.js";
import {gameClockPawnPosition} from "../../chess/clock-pawn.js";
import {blackInputDestination,isBlackInputSquare} from "../../playback/instruction-lines.js";
import {finiteMoves,boardMove} from "../../chess/finite-review-board.js";
import {analyzePawnChain} from "./pawn-chain-review.js";
import {captureOverlayKey,captureOverlayRows,compactCaptureClasses} from "../../viewer/capture-overlay-cache.js";
import {liveDefenseRules,prepareLiveDefenseRules,applicableDefenseRules,bishopThreatRules,bishopRulesForTargets,
  bishopRulesFrom,registerRulesForPawn,registerRulesForQueen,registerThreatRules,trackedActor} from "./main-line-defense.js";
import {registerWaitCandidates} from "./register-wait.js";
import {HORIZONTAL_CONNECTOR} from "../../review/components/connector-review-context.js";
import {componentName} from "../../ui/component-names.js";

const key=p=>p[0]+","+p[1],point=k=>k.split(",").map(Number);
const same=(a,b)=>a && b && a[0]===b[0] && a[1]===b[1];
const inside=(p,b)=>p[0]>=b.minX && p[0]<=b.maxX && p[1]>=b.minY && p[1]<=b.maxY;
const shift=(p,o)=>[p[0]+o[0],p[1]+o[1]];
const boundsAt=(b,o)=>({minX:b.minX+o[0],maxX:b.maxX+o[0],minY:b.minY+o[1],maxY:b.maxY+o[1]});
const including=(bounds,...points)=>points.reduce(({minX,maxX,minY,maxY},[x,y])=>({
  minX:Math.min(minX,x),maxX:Math.max(maxX,x),minY:Math.min(minY,y),maxY:Math.max(maxY,y),
}),bounds);
const cloneGame=(game,{rays=false}={})=>{
  const g=new SparseGame(game.store);g.restore(game);g.history=[...game.history];
  // Only use for probes changed through move(), which invalidates affected
  // rays. Hypothetical captures that edit dynamic/removed directly must not
  // inherit these board-dependent answers. Never share pending visual work.
  if(rays)g.rayCache=new Map(game.rayCache);
  return g;
};
const stop=reason=>({ok:false,reason});
function externalGuardPosition(context,name,history) {
  let at=context.guards.find(g=>g.name===name)?.actualFrom;
  if(Number.isInteger(context.historyLength))for(const move of history.slice(context.historyLength)) {
    if(same(move.from,at))at=move.piece==="queensB" ? move.to : null;
    else if(same(move.to,at) && move.captured)at=null;
  }
  return at;
}

export const fiftySources=new Set(["transitions/fifty_move_rule_gate.txt","transitions/fifty_move_rule_gate_start.txt"]);
function equivalentFiftyTemplates(templates) {
  const [ordinary,start]=[...fiftySources].map(source=>templates.find(t=>t.source===source));
  if(!ordinary || !start || ordinary.width!==start.width || ordinary.height!==start.height)return false;
  const board=t=>new Map(t.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  const a=board(ordinary),b=board(start);
  if(b.get("4,26")!=="queensW" || b.get("8,22")!=="bishopsB" || b.get("30,18")!=="bishopsB"
    || b.has("12,26") || b.has("24,12"))return false;
  b.delete("4,26");b.delete("8,22");b.delete("30,18");b.set("12,26","bishopsB");b.set("24,12","bishopsB");
  return a.size===b.size && [...a].every(([k,p])=>b.get(k)===p);
}
// Reactive defenses, not a sequence: a queen can traverse these gates backwards
// repeatedly. Each critical pawn names its own bishop's required endpoint.
export const fiftyDefenses=[
  {pawn:[7,23],to:[8,22],other:[12,26]},
  {pawn:[17,21],to:[12,26],other:[8,22]},
  {pawn:[23,25],to:[30,18],other:[24,12]},
  {pawn:[23,13],to:[24,12],other:[30,18]},
  {pawn:[15,11],to:[14,10],other:[10,14]},
  {pawn:[7,11],to:[10,14],other:[14,10]},
];

const isLock=source=>source==="transitions/bishop_lock.txt";
const isConnector=source=>source===HORIZONTAL_CONNECTOR;
function locksBetween(store,from,to) {
  return overviewPlacements(store,isLock,Math.min(from[0],to[0]),Math.max(from[0],to[0]),
    Math.min(from[1],to[1]),Math.max(from[1],to[1])).sort((a,b)=>a.order-b.order).map(row=>row.part);
}

function crossedLocks(locks,from,to,rows) {
  const dx=to[0]-from[0],dy=to[1]-from[1],length=Math.max(Math.abs(dx),Math.abs(dy));
  if(!length || !rows.length || (dx && dy && Math.abs(dx)!==Math.abs(dy)))return [];
  const sx=Math.sign(dx),sy=Math.sign(dy),hits=[];
  for(const lock of typeof locks==="function"?locks(from,to):locks) {
    if(lock[1]+4<Math.min(from[0],to[0]) || lock[1]+4>Math.max(from[0],to[0])
      || lock[2]+rows[0]>Math.max(from[1],to[1]) || lock[2]+rows.at(-1)<Math.min(from[1],to[1]))continue;
    let distance=Infinity;
    for(const y of rows) {
      const xDelta=lock[1]+4-from[0],yDelta=lock[2]+y-from[1],t=sx?xDelta/sx:yDelta/sy;
      if(t>=0 && t<=length && xDelta===sx*t && yDelta===sy*t)distance=Math.min(distance,t);
    }
    if(Number.isFinite(distance))hits.push({lock,distance});
  }
  return hits.sort((a,b)=>a.distance-b.distance).map(hit=>hit.lock);
}
const lockMove=p=>({from:[p[1]+5,p[2]+9],to:[p[1]+4,p[2]+8]});

async function lockBishopAt(game,lock,at) {
  if(await game.pieceAt(...at)!=="bishopsB")return false;
  // An isolated position may begin with its lock already closed. In either
  // layout the obligation belongs to the original bishop through captures,
  // departures and Undo.
  const start=await game.store.staticPieceAt(...lock.from)==="bishopsB"?lock.from:lock.to;
  if(!game.dynamic.has(key(at)))return same(start,at);
  if(await game.store.staticPieceAt(...start)!=="bishopsB")return false;
  return same(trackedActor({start,actor:{piece:"bishopsB"}},game),at);
}

// BLACK chooses a register value, not a route through its state. Read only the
// fixed state-queen edges, without inventing or executing a numerical input.
function blackInputRouteLock(playback,ahead) {
  const active=playback.active,instance=active?.instance;
  if(instance?.line.id!=="black-input-traversal")return null;
  let node=active.node,queen=active.actors.stateQueen;
  const visited=new Set();
  while(!visited.has(node)) {
    visited.add(node);
    const edges=instance.line.nodes[node]?.edges;if(!edges)return null;
    if(!edges.length) {
      const state=playback.chapters.at(-1)?.context.state;
      const departure=playback.choose((playback.parts.get(state)??[])
        .filter(p=>p.binding.id.startsWith("transition-depart-")),queen);
      if(!departure)return null;
      const to=departure.square(departure.line.firstSquare??"1");
      return ahead(queen,to)[0]??null;
    }
    if(edges.length!==1)return null;
    const edge=edges[0];
    if(edge.actor==="stateQueen") {
      if(typeof edge.to!=="string")return null;
      const to=instance.square(edge.to),hit=ahead(queen,to)[0];
      if(hit)return hit;
      queen=to;
    }
    node=edge.next;
  }
  return null;
}

const passedInDirection=(lock,from,to,passed)=>passed.has(lock)
  && (passed.get(lock)===0 || passed.get(lock)===Math.sign(to[1]-from[1]));

// The bishop's actual blocking square is the route checkpoint. A queen can
// enter the surrounding guarded corridor without yet passing that square.
// Retain their latest direction: a forward crossing advances past that lock,
// whereas reversing through it makes it the closure target again. Replaying
// actual history makes this independent of state labels, cached lookahead and
// whether the queen stopped in the lock. No pipe squares are enumerated.
function lockProgress(game,deviationIndex,locks,rows) {
  let queen=game.store.manifest.markers.whiteQueenStart,retreated=null,lastMove=null,latest=null;
  const forward=new Map(),passed=new Map();
  // An earlier crossing only matters if a queen has reached the same lock
  // since the deviation. Most first deviations stay inside their gate.
  const crossings=new Map(),reached=new Set();
  for(let i=Math.max(0,deviationIndex);i<game.history.length;i++) {
    const move=game.history[i];
    if(move.piece!=="queensW")continue;
    const hits=crossedLocks(locks,move.from,move.to,rows);
    if(hits.length) {
      crossings.set(move,hits);
      for(const lock of hits)reached.add(lock);
    }
  }
  if(!reached.size)return {retreated,passed,lastMove,latest};
  for(const [i,move] of game.history.entries()) {
    if(same(move.from,queen) && move.piece==="queensW") {
      const direction=Math.sign(move.to[1]-move.from[1]);
      const hits=i<deviationIndex?crossedLocks(reached,move.from,move.to,rows):crossings.get(move)??[];
      for(const lock of hits) {
        if(i>=deviationIndex) {
          passed.set(lock,direction);lastMove=move;latest=lock;
          retreated=direction && forward.get(lock)===-direction ? lock : null;
        }
        if(!forward.has(lock) || i<deviationIndex)forward.set(lock,direction);
      }
      queen=move.to;
    } else if(same(move.to,queen) && move.captured)queen=null;
  }
  return {retreated,passed,lastMove,latest};
}

// Follow only authored moves, stopping at the first blocking square on each
// WHITE route. A branch is counterfactual route metadata, never a live move or
// an invented numerical input. The shared budget bounds all branch lookahead.
async function recordedRouteLocks(line,locks,rows,progress,budget={left:512},sawLatest=!progress.latest,depth=0) {
  const segments=[];
  const ahead=(from,to)=>crossedLocks(locks,from,to,rows).filter(p=>{
    if(p===progress.latest)sawLatest=true;
    return !passedInDirection(p,from,to,progress.passed);
  });
  // Retain the reached component too: an off-line stop inside its rectangle
  // still belongs to this corridor. Do not include a component beyond a lock.
  const segment=(from,to,lock)=>[from,lock?lockMove(lock).to:to,lock?null:line.active.instance];
  const result=lock=>({locks:[sawLatest?lock:progress.latest],segments});
  while(budget.left-->0 && !line.paused && !line.complete) {
    const choices=line.choices;
    if(line.needsInput) {
      const fixed=blackInputRouteLock(line,ahead);if(fixed)return result(fixed);
    }
    if(choices.length===2 && choices.every(c=>["white-repeat","white-continue"].includes(c.edge.id))) {
      if(depth>=4)return {issue:"WHITE route lookahead exceeded its branch limit."};
      const found=[],branches={},paths={};const whiteState=line.chapters.at(-1)?.context.state;
      const instance=line.active.instance;
      const originalSawLatest=sawLatest;
      // Entering this state's horizontal connector commits White to repeat.
      // Do not resurrect the earlier continue option at the deviation anchor.
      const routes=progress.connectorState===whiteState ? choices.filter(c=>c.edge.id==="white-repeat") : choices;
      for(const choice of routes) {
        sawLatest=originalSawLatest;
        const hit=ahead(choice.from,choice.to)[0];
        paths[choice.edge.id]=[segment(choice.from,choice.to,hit)];
        if(hit){branches[choice.edge.id]=result(hit).locks;found.push(...branches[choice.edge.id]);continue;}
        const fork=await MachinePlayback.attach(cloneGame(line.game),{validateMoves:false});
        const step=await fork.next(choice.edge.id);
        if(!step.ok)return {issue:`Cannot follow the recorded WHITE route: ${step.message}`};
        const next=await recordedRouteLocks(fork,locks,rows,progress,budget,sawLatest,depth+1);
        if(!next.locks?.length)return next;
        paths[choice.edge.id].push(...(next.segments??[]));
        branches[choice.edge.id]=next.locks;found.push(...next.locks);
      }
      return {locks:[...new Set(found)],whiteState,whiteChoice:{instance,branches,paths},segments:[...segments,...Object.values(paths).flat()]};
    }
    if(!choices.length || (choices.length!==1 && !choices.every(m=>m.edge.equivalent)) || line.needsInput)
      return {issue:`Route lookahead stopped at ${line.active?.instance.line.title??"an unknown component"}: ${line.needsInput?"Black input is required":choices.length>1?"an unresolved route choice":"no recorded continuation"}.`};
    const move=choices[0];
    if(move.piece==="queensW") {
      const hit=ahead(move.from,move.to)[0];segments.push(segment(move.from,move.to,hit));
      if(hit)return result(hit);
    }
    const step=await line.next();if(!step.ok)return {issue:step.message};
  }
  return {issue:"No next bishop lock was found within the recorded route lookahead."};
}

// A recorded 1 -> 2 or 1 -> 2' is not a lasting route commitment. Recover
// both routes from the entrance before that choice, until a lock was passed.
// This changes only the counterfactual replay, never the live game or input.
async function reopenWhiteLockChoice(line,locks,rows) {
  const chapter=line.chapters.findLast(c=>c.playback.instance.line.repeatResumption);
  if(!chapter?.playback.selectedBranch)return line;
  const instance=chapter.playback.instance,game=line.game;
  const index=game.history.findIndex((move,i)=>i>=chapter.playback.baseLength && move.piece==="queensW"
    && same(move.from,instance.square("1")) && ["repeat","2"].some(name=>same(move.to,instance.square(name))));
  const entry=game.history[index];
  if(!entry || game.history.slice(index+1).some(move=>move.piece==="queensW"
    && crossedLocks(locks,move.from,move.to,rows).length))return line;
  game.restore(structuredClone(entry.before));game.history=game.history.slice(0,index);
  return MachinePlayback.attach(game,{validateMoves:false});
}

function liveWhiteRouteLocks(route,queen,templates) {
  const choice=route.whiteChoice;
  if(!queen || !choice)return route.locks;
  const inComponent=instance=>{
    if(!instance)return false;
    const template=templates[instance.component[1]];
    return inside(queen,boundsAt({minX:0,minY:0,maxX:template.width-1,maxY:template.height-1},instance.component.slice(2,4)));
  };
  if(inComponent(choice.instance))return route.locks;
  // Once outside the entrance, the current point on an authored corridor
  // identifies its route, including the repeat arrival beyond the connector.
  const matches=Object.entries(choice.paths).filter(([,segments])=>segments.some(([from,to,instance])=>{
    if(inComponent(instance))return true;
    const dx=to[0]-from[0],dy=to[1]-from[1],qx=queen[0]-from[0],qy=queen[1]-from[1];
    const distance=dx ? qx/Math.sign(dx) : qy/Math.sign(dy);
    return distance>=0 && distance<=Math.max(Math.abs(dx),Math.abs(dy))
      && qx===Math.sign(dx)*distance && qy===Math.sign(dy)*distance;
  }));
  return matches.length===1 ? choice.branches[matches[0][0]] : route.locks;
}

// A quiet bishop shuttle can visit the same two squares thousands of
// times. Keep all departures from the immutable recorded prefix once.
// Check every reference before extending it and re-read any editable tail
// and the actual occupancy on every call, including after Undo.
const recordedDepartures=new WeakMap();
function vacatedBishopSquares({history,dynamic}){
  let saved=recordedDepartures.get(history);
  if(saved){
    for(let i=0;i<saved.refs.length;i++)if(history[i]!==saved.refs[i]){saved=null;break;}
  }
  if(!saved){
    saved={refs:[],starts:new Set()};
    recordedDepartures.set(history,saved);
  }
  let i=saved.refs.length;
  for(;i<history.length&&lockedPlaybackMove(history[i]);i++){
    const m=history[i];
    if(m.piece==="bishopsB")saved.starts.add(key(m.from));
    saved.refs.push(m);
  }
  const result=new Set();
  for(const start of saved.starts)if(!dynamic.has(start))result.add(start);
  for(;i<history.length;i++){
    const m=history[i];
    if(m.piece!=="bishopsB")continue;
    const start=key(m.from);
    if(!dynamic.has(start))result.add(start);
  }
  return result;
}

function gateRestorationReady(game,{start,to:blocking,cue}) {
  if(!cue || same(cue,blocking))return false;
  const direction=cue.map((n,i)=>Math.sign(n-blocking[i]));
  const length=Math.max(...cue.map((n,i)=>Math.abs(n-blocking[i])));
  if(!cue.every((n,i)=>n-blocking[i]===direction[i]*length))return false;
  const axis=direction.findIndex(n=>n!==0);
  const distance=p=>(p[axis]-blocking[axis])/direction[axis];
  const along=p=>p.every((n,i)=>n-blocking[i]===direction[i]*distance(p));
  let bishop=start,queen=game.store.manifest.markers.whiteQueenStart,passed=false;
  // Restoration on a free tempo is justified only after this opening's
  // forward passage through the bishop's return square. Entrance-pipe moves,
  // stops on that square, and moves on its near side instead give Black time
  // to close the next lock. The authored return cue supplies the orientation;
  // the same test covers horizontal, vertical and diagonal gates.
  for(const move of game.history) {
    if(move.piece==="bishopsB" && same(move.from,bishop)) {
      if(same(move.from,blocking) || same(move.to,blocking))passed=false;
      bishop=move.to;
    } else if(move.captured && same(move.to,bishop)){bishop=null;passed=false;}
    if(move.piece==="queensW" && same(move.from,queen)) {
      if(bishop && !same(bishop,blocking) && along(queen) && along(move.to)) {
        if(distance(queen)<=0 && distance(move.to)>0)passed=true;
        else if(distance(queen)>=0 && distance(move.to)<0)passed=false;
      }
      queen=move.to;
    } else if(move.captured && same(move.to,queen))queen=null;
  }
  return passed;
}

function classifyLocal(args,isCurrent) {
  if(typeof Worker==="undefined") return classifyQueenCapturesCooperatively(args,{isCurrent});
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL("./machine-strategy-worker.js",import.meta.url),{type:"module"});
    const finish=(value,error)=>{clearInterval(poll);worker.terminate();error ? reject(error) : resolve(value);};
    const poll=setInterval(()=>{if(!isCurrent())finish(null);},30);
    worker.onmessage=({data})=>finish(isCurrent()?data.classes:null,data.error ? new Error(data.error) : null);
    worker.onerror=event=>finish(null,new Error(event.message || "Local capture analysis failed."));
    worker.postMessage(args);
  });
}

// Only the catalogue is fixed. Each comparison applies the saved setup and
// prefix to a private board, then checks current pieces and the live approval.
const catalogueBoards=new WeakMap();
function reviewField(cat,core) {
  let fields=catalogueBoards.get(cat);
  if(!fields){fields=new Map();catalogueBoards.set(cat,fields);}
  const fieldKey=[core.minX,core.minY,core.maxX,core.maxY].join();
  const queen=cat.manifest.markers.whiteQueenStart;
  if(fields.has(fieldKey))return fields.get(fieldKey);
  const field={base:new Map(),whitePawns:new Set()};
  for(const [x,storedY,piece] of cat.geometry.pieces) {
    const y=storedY-32,square=`${x},${y}`;
    if(piece==="pawnsW")field.whitePawns.add(square);
    if(x<core.minX || x>core.maxX || y<core.minY || y>core.maxY)continue;
    if(piece!=="queensW" || x!==queen?.[0] || y!==queen?.[1])field.base.set(square,piece);
  }
  fields.set(fieldKey,field);
  return field;
}

function expectedReviewBoard(base,item,core,queen) {
  const board=new Map(base);
  for(const [square,piece] of item.setup??[]) {
    const at=point(square);
    if(!inside(at,core))continue;
    if(piece===null || (piece==="queensW" && same(at,queen)))board.delete(square);
    else board.set(square,piece);
  }
  for(const move of item.prefix) {
    board.delete(key(move.from));
    if(!inside(move.to,core))continue;
    if(move.piece==="queensW")board.delete(key(move.to));
    else board.set(key(move.to),move.piece);
  }
  return board;
}

// Lazy bridge between the approved finite review diagrams and a sparse live
// machine. No board-wide piece enumeration; catalogues are built per source.
export class MachineStrategy {
  constructor(store,raw,overlay=null) {
    this.store=store;
    this.reviews=typeof raw?.get === "function" ? raw : new Map(parseReviewBundle(raw).map(r=>[r.fingerprint,r]));
    this.entries=[...additionalReviewEntries(store.templates),...reviewEntries(componentLineBindings,throughRouteBindings)];
    this.equivalentFifty=equivalentFiftyTemplates(store.templates);
    this.catalogues=new Map();this.recipes=null;
    this.useOverlay(overlay);
    this.overlayCache=new Map();
    this.detailCache=new Map();
  }
  useOverlay(overlay) {this.overlay=overlay;}
  async catalogue(entry) {
    if(!this.catalogues.has(entry.id)) this.catalogues.set(entry.id,(async()=>{
      // Live sign-offs identify complete geometries and configurations. The
      // separate per-probe fingerprint is used when recording manual reviews.
      const options={fingerprintProbes:false};
      if(entry.id.startsWith("inventory:")) {
        this.recipes??=instructionReviewArrangements(this.store.templates);
        return createAdditionalReviewCatalogue(this.store.templates,entry,this.recipes,options);
      }
      return entry.through ? createThroughRouteCatalogue(this.store.templates,entry.binding,options) : createPhaseCatalogue(this.store.templates,entry.binding,options);
    })());
    return this.catalogues.get(entry.id);
  }
  entriesFor(source) {
    const entries=this.entries.filter(e=>(e.source??e.binding?.source)===source);
    // START is an initial snapshot of the same component, not a different
    // strategy. Prefer its own annotations, then an already signed equivalent
    // arrangement from the other template. Never manufacture an approval.
    if(this.equivalentFifty && fiftySources.has(source))return [...entries,...this.entries.filter(e=>{
      const other=e.source??e.binding?.source;return other!==source && fiftySources.has(other);
    })];
    // Inventory includes every instruction arrangement, unlike a single route.
    return entries.some(e=>e.source) ? entries.filter(e=>e.source) : entries;
  }
  async placements(bounds) {
    const parts=await this.store.componentsFor(bounds),result=[];
    for(const part of parts) {
      const t=this.store.templates[part[1]];
      if(part[2]>bounds.maxX || part[2]+t.width<=bounds.minX || part[3]>bounds.maxY || part[3]+t.height<=bounds.minY) {
        // The last pawn of a diagonal can take on the first square beyond
        // its own port. Include that owner even for a one-square query.
        if(!diagonalPawnPorts[t.source]?.some(({at,direction})=>
          inside([part[2]+at[0]+direction[0],part[3]+at[1]+1],bounds)))continue;
      }
      if(this.entriesFor(t.source).length) result.push({part,source:t.source,origin:part.slice(2,4)});
    }
    // A placed component owns its whole rectangle, including empty squares.
    // Point lookups (captures and ignorable-pawn identities) must not fall
    // through to a generic pipe review inside that component.
    if(bounds.minX===bounds.maxX && bounds.minY===bounds.maxY
      && this.store.componentContainsPoint(parts,bounds.minX,bounds.minY))return result;
    for(const i of this.store.visibleLineIndices(bounds)) {
      const line=this.store.manifest.lines[i],t=this.store.templates[line[0]];
      if(!["misc/pipe_quantum.txt","transitions/diagonal_pipe_quantum.txt"].includes(t.source) || Math.abs(line[4])!==1 || line[5]<32)continue;
      let lo=0,hi=line[5];
      for(const [start,d,min,max] of [[line[1]-line[6],line[3],bounds.minX-t.width,bounds.maxX],[line[2]-line[7],line[4],bounds.minY-t.height,bounds.maxY]]) {
        if(!d){if(start<min||start>max)hi=-1;}
        else {lo=Math.max(lo,Math.ceil(Math.min((min-start)/d,(max-start)/d)));hi=Math.min(hi,Math.floor(Math.max((min-start)/d,(max-start)/d)));}
      }
      if(lo>hi)continue;
      const repeat=[line[3]*Math.sign(line[4]),1];
      // Keep point lookups centered. For a wider diagonal view, overlap
      // adjacent 33-quantum reviews by one so every attacking pawn and
      // landing occur together. Only visit windows intersecting this view.
      // The viewer caps the field at 50,000 squares before rounding each
      // edge to eight. Wider overview queries must stay constant per line.
      const tiled=repeat[0] && hi-lo>30 && hi-lo<=256;
      const first=tiled ? Math.floor(Math.max(0,lo-1)/32)*32 : Math.max(0,Math.floor((lo+hi)/2)-16);
      for(let start=first;;start+=32) {
        const n=Math.min(line[5]-32,start),anchor=line[4]>0?n:n+32;
        const origin=[line[1]+anchor*line[3]-line[6],line[2]+anchor*line[4]-line[7]];
        result.push({part:[`pipe:${i}:${anchor}`,line[0],...origin],source:t.source,origin,repeat});
        if(!tiled || n+32>=line[5] || n+32>hi)break;
      }
    }
    return result;
  }
  async isIgnorablePawn(game,position,isCurrent=()=>true) {
    if(!isCurrent() || await game.pieceAt(...position)!=="pawnsW")return false;
    // Reverse the actual pawn's moves, not changes to the square it occupies.
    // A replacement pawn therefore cannot inherit a captured pawn's marking.
    let origin=position;
    for(let i=game.history.length-1;i>=0;i--) {
      const move=game.history[i];
      if(same(move.to,origin)) {
        if(move.piece!=="pawnsW")return false;
        origin=move.from;
      } else if(same(move.from,origin))return false;
    }
    if(await this.store.staticPieceAt(...origin)!=="pawnsW")return false;
    for(const placement of await this.placements({minX:origin[0],maxX:origin[0],minY:origin[1],maxY:origin[1]})) {
      for(const entry of this.entriesFor(placement.source)) {
        if(!isCurrent())return false;
        const cat=await this.catalogue(entry);
        if((cat.route?.repeat?.join()??"")!==(placement.repeat?.join()??""))continue;
        // The annotation is tied to the ORIGINAL geometry, not a live bishop
        // arrangement or capture certificate. Captures elsewhere, bishop
        // moves and a departed state queen cannot revoke a pawn's identity.
        const review=await this.reviews.get(await reviewFingerprint(cat));if(!review)continue;
        const worldOrigin=shift(placement.origin,cat.route?.sourceOffset??[0,0]);
        const local=origin.map((v,i)=>v-worldOrigin[i]);
        if(review.ignoredPawns.has(key(local))
          && cat.geometry.pieces.some(([x,y,p])=>p==="pawnsW" && x===local[0] && y-32===local[1]))return isCurrent();
      }
    }
    return false;
  }
  async context(game,placement,isCurrent=()=>true,{reactiveFifty=false,capturePolicy=false,mobilePawnsOnly=false}={},windows=new Map()) {
    if(capturePolicy) {
      // Some fixtures also encode a local register queen (e.g. BLACK's X).
      // Prefer their exact signed configuration before using a reusable policy
      // from another snapshot with the same bishop arrangement.
      const exact=await this.context(game,placement,isCurrent,{reactiveFifty},windows);
      if(exact || !isCurrent())return exact;
    }
    const {source,origin}=placement;
    // Ordinary placements review pawns inside the template. Include the
    // three possible landing squares across a join before deciding whether
    // any pawn could need an identity or approval lookup.
    if(mobilePawnsOnly && !placement.repeat && source!==HORIZONTAL_CONNECTOR) {
      const {width,height}=this.store.templates[placement.part[1]];
      const bounds={minX:origin[0],maxX:origin[0]+width-1,minY:origin[1],maxY:origin[1]+height-1};
      const window={...bounds,minX:bounds.minX-1,maxX:bounds.maxX+1,maxY:bounds.maxY+1};
      const view=await piecesInBounds(this.store,window,game.removed,game.dynamic,30000);
      if(!view.truncated) {
        const board=new Map(view.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
        if(!view.pieces.some(([x,y,piece])=>piece==="pawnsW" && inside([x,y],bounds)
          && finiteMoves([x,y],piece,board,window).size))return null;
      }
    }
    reactiveFifty=reactiveFifty && fiftySources.has(source) && this.store.manifest.fiftyMoveRule!==false;
    const queen=gameMachineSnapshot(game,this.store.manifest).positions[0];
    for(const entry of this.entriesFor(source)) {
      if(!isCurrent()) return null;
      const cat=await this.catalogue(entry);
      if((cat.route?.repeat?.join()??"")!==(placement.repeat?.join()??"")) continue;
      const review=await this.reviews.get(await reviewFingerprint(cat));if(!review) continue;
      const offset=cat.route?.sourceOffset??[0,0],worldOrigin=shift(origin,offset);
      const local=p=>[p[0]-worldOrigin[0],p[1]-worldOrigin[1]],world=p=>shift(p,worldOrigin);
      const template=this.store.templates[placement.part[1]];
      const core=cat.sequenceBounds??cat.contextBoundary??{minX:Math.min(0,32*(placement.repeat?.[0]??0))-offset[0],minY:-offset[1],
        maxX:template.width-1+Math.max(0,32*(placement.repeat?.[0]??0))-offset[0],maxY:template.height-1+(placement.repeat?32:0)-offset[1]};
      const bounds=boundsAt(core,worldOrigin);
      // Several authored routes compare different approvals against the same
      // physical window. Read its pieces once for this call and its exact pass.
      const windowKey=[game.positionVersion,bounds.minX,bounds.maxX,bounds.minY,bounds.maxY,...worldOrigin].join();
      let window=windows.get(windowKey);
      if(!window) {
        const visible=await piecesInBounds(this.store,bounds,game.removed,game.dynamic,30000);
        if(visible.truncated) return null;
        const actual=new Map(visible.pieces.map(([x,y,p])=>[`${x-worldOrigin[0]},${y-worldOrigin[1]}`,p]));
        if(queen)actual.delete(key(local(queen)));
        window={visible,actual};windows.set(windowKey,window);
      }
      const {visible,actual}=window;
      // Include the whole finite preview, even beyond the visible core. A pipe
      // review cannot own component pawns or carry its annotations onto them.
      const pipeBounds=boundsAt(cat.manifest.bounds,worldOrigin);
      const pipeComponents=placement.repeat ? (await this.store.componentsFor(pipeBounds)).filter(part=>{
        const t=this.store.templates[part[1]];
        return part[2]<=pipeBounds.maxX && part[2]+t.width>pipeBounds.minX
          && part[3]<=pipeBounds.maxY && part[3]+t.height>pipeBounds.minY;
      }) : [];
      const field=reviewField(cat,core),initial=[];
      for(const square of review.ignoredPawns) {
        if(!field.whitePawns.has(square))continue;
        const [x,y]=world(point(square));
        if(!this.store.componentContainsPoint(pipeComponents,x,y))initial.push([x,y,"pawnsW"]);
      }
      const ignoredWorld=new Set(initial.length ? trackWhitePawns(initial,game.history).keys() : []);
      const ignored=new Set([...ignoredWorld].map(k=>key(local(point(k)))));
      for(const configuration of cat.configurations??[]) {
        if(!review.phaseReviews[configuration.id])continue;
        const item=cat.cases.find(c=>c.id===configuration.representative);
        const expected=expectedReviewBoard(field.base,item,core,cat.manifest.markers.whiteQueenStart);
        const observed=new Map(actual);
        if(reactiveFifty) {
          // Preserve the signed walls/pawns and ignorable-pawn identities, but
          // permit the three named bishops to independently use either endpoint.
          // This exemption is ONLY for the explicit defense rules, never green
          // capture classification or automatic approval of new arrangements.
          let valid=true;
          for(const {to,other} of fiftyDefenses.filter((_,i)=>i%2===0)) {
            const occupants=[observed.get(key(to)),observed.get(key(other))];
            if(occupants.filter(p=>p==="bishopsB").length!==1 || occupants.some(p=>p && p!=="bishopsB")){valid=false;break;}
            for(const p of [to,other]){expected.delete(key(p));observed.delete(key(p));}
          }
          if(!valid)continue;
        }
        for(const k of ignored) observed.delete(k);
        for(const k of review.ignoredPawns) if(expected.get(k)==="pawnsW") expected.delete(k);
        // White may just have sacrificed on (and captured) one template piece.
        const last=game.history.at(-1),target=queen && key(local(queen));
        if(last?.piece==="queensW" && same(last.to,queen) && last.captured===expected.get(target)) expected.delete(target);
        const exact=expected.size===observed.size && [...expected].every(([k,p])=>observed.get(k)===p);
        if(!exact) {
          if(!capturePolicy)continue;
          // Sign-off is a policy for this bishop arrangement, not a demand
          // that every pawn still occupy its demonstration square. Keep the
          // immutable template/signature and bishop configuration checks;
          // verify the approved response's moves on the actual board later.
          // A turn's bishops can lie in the rectangular 33-quantum window
          // without belonging to the pipe. Its own review still owns them.
          const bishops=board=>[...board].filter(([k,p])=>p==="bishopsB"
            && !(placement.repeat?.[0] && this.store.componentContainsPoint(pipeComponents,...world(point(k)))))
            .map(([k])=>k).sort().join(";");
          // The sacrifice itself may have captured a configuration bishop.
          // `expected` already accounts for that exact last queen capture;
          // comparing the untouched reference board would reject its own
          // approved sacrifice square. Other missing bishops still mismatch.
          if(bishops(expected)!==bishops(actual))continue;
        }
        if(review.phaseReviews[configuration.id]!==await reviewPolicySignature(cat,item,review))continue;
        const pieces=visible.pieces.map(([x,y,p])=>[...local([x,y]),p]);
        const probe=queen && inside(local(queen),core) ? local(queen) : cat.manifest.markers.whiteQueenStart;
        if(!pieces.some(p=>same(p,probe) && p[2]==="queensW")) {
          if(pieces.some(p=>same(p,probe))) continue;
          pieces.push([...probe,"queensW"]);
        }
        let policy=null;
        if(!exact) {
          // Reuse the approved geometry to recover its response, rather than
          // searching for a newly safe line in an unreviewed live position.
          // The probe is illustrative only; classification places the queen
          // on the queried sacrifice square in this reference board.
          const policyProbe=cat.manifest.markers.whiteQueenStart;
          const approvedBoard=expectedReviewBoard(field.base,item,core,policyProbe);
          if(approvedBoard.has(key(policyProbe)))continue;
          policy={approvedBoard,actual,pieces:[...[...approvedBoard].map(([k,p])=>[...point(k),p]),[...policyProbe,"queensW"]],
            probe:policyProbe,ignored:new Set(review.ignoredPawns)};
        }
        const guardContext=configurationGuardContext(cat,item,review);
        // Keep the signed assumption, but enable it only for a real register
        // queen on the correct incoming half-ray with a clear external path.
        const guards=[];
        for(const guard of guardContext.externalGuards) {
          const boundary=world(guard.from),out=guard.direction.map(v=>-v);
          for(const q of gameMachineSnapshot(game,this.store.manifest).positions.slice(1).filter(Boolean)) {
            const d=out[0] ? (q[0]-boundary[0])/out[0] : (q[1]-boundary[1])/out[1];
            if(d<0 || !Number.isSafeInteger(d) || q.some((v,i)=>v!==boundary[i]+d*out[i])) continue;
            if(await game.pieceAt(...q)!=="queensB") continue;
            if(d && !await game.validatePattern("queensB",q,boundary,null)) continue;
            if(d && await game.pieceAt(...boundary)) continue;
            guards.push({...guard,actualFrom:q});break;
          }
        }
        if(policy)policy.options=captureReviewOptions({...cat,externalGuards:guards},policy.pieces,review.ignoredBlackPawns);
        return {cat,item,review,placement,world,local,worldOrigin,core,bounds,pieces,probe,ignored,ignoredWorld,policy,pipeComponents,
          approvedPolicy:true,
          options:captureReviewOptions({...cat,externalGuards:guards},pieces,review.ignoredBlackPawns),guards,version:game.positionVersion,historyLength:game.history.length};
      }
    }
    return null;
  }
  async analyze(game,placement,{isCurrent=()=>true,target=null,overlay=false}={}) {
    const authorized=await this.guardedJzCaptures(game,placement,isCurrent,target);
    const context=await this.context(game,placement,isCurrent,{capturePolicy:true});
    if(!isCurrent())return null;
    if(!context)return authorized.size ? {...authorized.values().next().value.context,green:authorized} : null;
    // Overlay queries can span both a real pipe and its receiving component.
    // Mask the complete window, not just the discovery viewport: these results
    // are cached across pans, and even cached pipe approvals stop at components.
    const maskedComponents=context.pipeComponents;
    const {cat,review}=context,{pieces,probe,ignored,options}=context.policy??context;
    const cacheKey=await captureOverlayKey({...context,pieces,probe,ignored,options});
    const detailKey=JSON.stringify([cacheKey,target?context.local(target):null]);
    const saved=overlay ? (this.overlayCache.get(cacheKey)??captureOverlayRows(this.overlay,cacheKey)) : this.detailCache.get(detailKey);
    let classes;
    if(saved)classes=new Map(saved);
    else {
      let threats=blackThreats(pieces.filter(p=>!same(p,probe)),cat.manifest.bounds,review.ignoredBlackPawns);
      // Detailed inspection/opponent analysis is limited to its target square.
      if(target)threats=new Map([...threats].filter(([k])=>k===key(context.local(target))));
      classes=await classifyLocal([pieces,cat.manifest.bounds,probe,threats,ignored,options,target?{target:key(context.local(target))}:{}],isCurrent);
      if(classes && isCurrent() && !overlay) {
        this.detailCache.set(detailKey,[...classes]);
        if(this.detailCache.size>64)this.detailCache.delete(this.detailCache.keys().next().value);
      }
    }
    if(!classes || !isCurrent()) return null;
    const marks=review.effectiveMarks(configurationKey(context.item),classes),green=new Map();
    if(overlay && !saved && !target) {
      this.overlayCache.set(cacheKey,compactCaptureClasses(classes,marks));
      if(this.overlayCache.size>64)this.overlayCache.delete(this.overlayCache.keys().next().value);
    }
    const hypothetical=overlay && !context.policy?null:cloneGame(game),queen=gameMachineSnapshot(game,this.store.manifest).positions[0];
    if(hypothetical && queen){hypothetical.dynamic.delete(key(queen));hypothetical.removed.add(key(queen));}
    for(const [k,c] of classes) {
      if(!inside(point(k),cat.captureBounds??context.core) || (target && k!==key(context.local(target))) || marks.get(k)==="unsafe") continue;
      // A reference arrangement omits later moves. Its target must still
      // accept the state queen and its local capturer must retain its role.
      if(context.policy?.actual.get(k)?.endsWith("W"))continue;
      if(this.store.componentContainsPoint(maskedComponents,...context.world(point(k))))continue;
      const captures=[];
      for(const capture of c.captures.filter(c=>c.safe)) {
        if(!isCurrent()) return null;
        // The finite preview retains a structured pipe handoff; the opponent
        // executes the repeating pipe rule lazily when that frontier is reached.
        const from=capture.externalGuard ? context.guards.find(g=>g.name===capture.externalGuard)?.actualFrom : context.world(capture.from);
        const to=context.world(point(k));
        if(!from)continue;
        if(this.store.componentContainsPoint(maskedComponents,...from))continue;
        if(hypothetical) {
          const p=await game.pieceAt(...from);
          if(context.policy && !capture.externalGuard && p!==context.policy.approvedBoard.get(key(capture.from)))continue;
          if(!p?.endsWith("B") || !await hypothetical.validatePattern(p,from,to,"queensW"))continue;
        }
        captures.push({...capture,worldFrom:from});
      }
      if(captures.length) green.set(key(context.world(point(k))),{...c,captures,context,target:point(k),summaryOnly:overlay});
    }
    await this.diagonalCaptures(game,context,cacheKey,green,{queen,target,overlay,isCurrent});
    const leak=await this.guardedLeak(game,context,isCurrent,target);
    if(leak)green.set(key(context.world(leak.target)),leak);
    for(const [k,c] of authorized)green.set(k,c);
    return {...context,green};
  }
  // An incoming capture uses the receiver's signed board plus the preceding
  // pawn pair. A capture out into a pipe uses the departing board's handoff.
  async diagonalCaptures(game,c,cacheKey,green,{queen,target,overlay,isCurrent}) {
    const {source,origin}=c.placement;
    if(!diagonalPawnPorts[source] && !lowerDiagonalPorts[source])return;
    const policy=c.policy??c;
    const joins=policy.options.handoffs.map(h=>({to:c.world([h.from[0]+h.direction[0],h.from[1]]),dx:h.direction[0],handoff:h}));
    for(const {at,dx} of lowerDiagonalPorts[source]??[])joins.push({to:shift(at,origin),dx});
    for(const {to,dx,handoff} of joins) {
      if(!isCurrent() || (target && !same(to,target)) || green.has(key(to)))continue;
      const from=[to[0]-dx,to[1]+1],white=[from[0],to[1]],prev=[from[0],to[1]-1];
      // Check the actual finite path, including short pipes and rays stored
      // in reverse. A similar-looking pawn beside an arbitrary edge won't do.
      if(!this.store.pipeLinesNear(prev,to).some(i=>{
        const line=this.store.manifest.lines[i];
        return this.store.templates[line[0]].source==="transitions/diagonal_pipe_quantum.txt"
          && rayContains(line,...prev) && rayContains(line,...to);
      }))continue;
      const parts=await this.store.componentsFor({minX:Math.min(from[0],to[0]),maxX:Math.max(from[0],to[0]),minY:prev[1],maxY:from[1]});
      if(handoff && this.store.componentContainsPoint(parts,...to))continue;
      const owner=this.store.componentAtPoint(parts,...from);
      if([white,prev].some(p=>this.store.componentAtPoint(parts,...p)!==owner))continue;
      const occupant=await game.pieceAt(...to);
      if(occupant && (occupant!=="queensW" || !same(to,queen)))continue;
      if(await game.pieceAt(...from)!=="pawnsB" || await game.pieceAt(...white)!=="pawnsW")continue;
      const local=c.local(to),attacker=c.local(from),pawn=c.local(white),k=key(local);
      // A direct join needs the departing component's approval too.
      if(!handoff && owner) {
        const placement={part:owner,source:this.store.templates[owner[1]].source,origin:owner.slice(2,4)};
        const departure=await this.context(game,placement,isCurrent,{capturePolicy:true});
        if(!departure?.options?.handoffs.some(h=>same(departure.world(h.to),from) && h.direction[0]===dx)
          || departure.review.ignoredBlackPawns.has(key(departure.local(from)))
          || departure.review.effectiveMarks(configurationKey(departure.item)).get(key(departure.local(to)))==="unsafe")continue;
      }
      const pieces=handoff?policy.pieces:[...policy.pieces,[...attacker,"pawnsB"],[...pawn,"pawnsW"]];
      const bounds=including(c.cat.manifest.bounds,local,attacker,pawn);
      // Cache only the local classification. Path, owners and live pieces
      // above still have to match at each translated instance.
      const detailKey=JSON.stringify([cacheKey,local,attacker]);
      let classes=this.detailCache.get(detailKey);
      if(!classes) {
        classes=await classifyLocal([pieces,bounds,policy.probe,new Map([[k,[attacker]]]),policy.ignored,policy.options,{target:k}],isCurrent);
        if(!classes || !isCurrent())return;
        this.detailCache.set(detailKey,classes);
        if(this.detailCache.size>64)this.detailCache.delete(this.detailCache.keys().next().value);
      }
      const capture=classes.get(k)?.captures[0];
      if(!capture?.safe || !capture.chain || (handoff && capture.chain.handoff?.id!==handoff.id)
        || c.review.effectiveMarks(configurationKey(c.item),classes).get(k)==="unsafe")continue;
      const context={...c,previewBounds:bounds,...(c.policy?{policy:{...policy,pieces}}:{pieces})};
      green.set(key(to),{safe:true,context,target:local,summaryOnly:overlay,captures:[{...capture,worldFrom:from}]});
    }
  }
  async guardedJzCaptures(game,placement,isCurrent=()=>true,target=null) {
    const green=new Map();
    if(placement.source!=="state_blocks/jz.txt" || !isCurrent())return green;
    const world=p=>shift(p,placement.origin),local=p=>p.map((v,i)=>v-placement.origin[i]);
    const snapshot=gameMachineSnapshot(game,this.store.manifest),probe=cloneGame(game);
    if(snapshot.positions[0]){probe.dynamic.delete(key(snapshot.positions[0]));probe.removed.add(key(snapshot.positions[0]));}
    // Explicit author approval, independent of bishop configuration, saved
    // guard selections, and automatic amber exclusions. Only these two pawn
    // squares and real register queens on their corresponding rays qualify.
    for(const [name,square] of [["JA",[26,51]],["JB",[76,51]]]) {
      const to=world(square);
      if(target && !same(target,to))continue;
      const occupant=await game.pieceAt(...to);
      if(occupant?.endsWith("W") && !same(snapshot.positions[0],to))continue;
      const ray=registerGuardRays[placement.source][name],origin=world(ray.slice(0,2));
      for(const from of snapshot.positions.slice(1).filter(Boolean)) {
        const distance=(from[0]-origin[0])/ray[2];
        if(!Number.isSafeInteger(distance) || distance<0 || from.some((v,i)=>v!==origin[i]+distance*ray[i+2]))continue;
        if(await game.pieceAt(...from)!=="queensB" || !await probe.validatePattern("queensB",from,to,"queensW"))continue;
        const cat=await this.catalogue(this.entriesFor(placement.source)[0]);
        const bounds=boundsAt(cat.manifest.bounds,placement.origin);
        const visible=await piecesInBounds(this.store,bounds,game.removed,game.dynamic,30000);
        if(visible.truncated || !isCurrent())return new Map();
        const queen=cat.manifest.markers.whiteQueenStart;
        const pieces=visible.pieces.filter(p=>!same(p,snapshot.positions[0]) && !same(p,world(queen)))
          .map(([x,y,p])=>[...local([x,y]),p]);
        pieces.push([...queen,"queensW"]);
        const guard=externalGuard(placement.source,name,cat.manifest.bounds);
        if(inside(local(from),cat.manifest.bounds))guard.from=local(from);
        guard.actualFrom=from;
        const context={cat,placement,world,local,pieces,probe:queen,guards:[guard],historyLength:game.history.length,
          authorApprovedJz:true,approvedPolicy:true};
        const capture={from:guard.from,worldFrom:from,externalGuard:name,externalGuards:[guard],safe:true,
          chain:{status:"contained",moves:[],reason:`Author-approved ${name} critical-pawn recapture, valid in every JZDEC configuration when the real register queen can legally capture.`}};
        green.set(key(to),{safe:true,captures:[capture],context,target:square,summaryOnly:false});
        break;
      }
    }
    return isCurrent()?green:new Map();
  }
  async guardedLeak(game,context,isCurrent,target=null) {
    const source=context.placement.source;
    const x=source==="misc/pipe_l_leak.txt"?11:source==="misc/pipe_r_leak.txt"?19:null;
    if(x===null)return null;
    const world=shift([x,21],context.placement.origin),local=context.local(world);
    if(target && !same(target,world))return null;
    if(context.policy?.actual.get(key(local))?.endsWith("W"))return null;
    const snapshot=gameMachineSnapshot(game),probe=cloneGame(game);
    if(snapshot.positions[0]){probe.dynamic.delete(key(snapshot.positions[0]));probe.removed.add(key(snapshot.positions[0]));}
    for(const queen of snapshot.positions.slice(1).filter(Boolean)) {
      const delta=queen.map((v,i)=>v-world[i]),distance=Math.abs(delta[0]);
      if(!distance || distance!==Math.abs(delta[1]) || await game.pieceAt(...queen)!=="queensB")continue;
      if(!await probe.validatePattern("queensB",queen,world,"queensW"))continue;
      const out=delta.map(Math.sign),bounds=context.cat.manifest.bounds;
      const steps=1+Math.min(out[0]>0?bounds.maxX-local[0]:local[0]-bounds.minX,
        out[1]>0?bounds.maxY-local[1]:local[1]-bounds.minY);
      if(distance<steps)continue;
      const guard={name:"guarded-leak",from:local.map((v,i)=>v+steps*out[i]),direction:out.map(v=>-v),actualFrom:queen,
        assumption:"The designated register queen can capture on this leak square along its unobstructed diagonal."};
      const policy=context.policy??context,options={...policy.options,externalGuards:[guard]};
      const c={...context,guards:[guard],options,policy:context.policy?{...policy,options}:null};
      const classes=await classifyLocal([policy.pieces,c.cat.manifest.bounds,policy.probe,new Map([[key(local),[guard.from]]]),policy.ignored,options,{target:key(local)}],isCurrent);
      if(!classes || !isCurrent())return null;
      const entry=classes.get(key(local));
      const captures=(entry?.captures??[]).filter(c=>c.safe && c.externalGuard===guard.name).map(c=>({...c,worldFrom:queen}));
      // Explicit global approval from the construction's author, limited to
      // the leak centre and the real guarding register queen. This grants no
      // permission for other squares or other capturers in the component.
      if(captures.length)return {...entry,captures,context:c,target:local,summaryOnly:false};
    }
    return null;
  }
  async at(game,point,options={}) {
    const bounds={minX:point[0],maxX:point[0],minY:point[1],maxY:point[1]};
    for(const placement of await this.placements(bounds)) {
      const authorized=await this.guardedJzCaptures(game,placement,options.isCurrent??(()=>true),point);
      if(authorized.has(key(point)))return authorized.get(key(point));
      const result=await this.analyze(game,placement,{...options,target:point});
      if(result?.green.has(key(point))) return result.green.get(key(point));
    }
    return null;
  }
  preview(square,capture=square.captures[0]) {
    if(square.summaryOnly)throw new Error("Load the square's detailed certificate before previewing its refutation.");
    const c=square.context;
    const policy=c.policy??c;
    const preview=new CapturePreview(policy.pieces,c.previewBounds??c.cat.manifest.bounds,policy.probe,square.target,capture);
    if(c.placement?.repeat?.[0] && c.pipeComponents.length) {
      const dx=c.placement.repeat[0],owns=p=>this.store.componentContainsPoint(c.pipeComponents,...c.world(p));
      // A finite generic certificate may reach a component before its usual
      // window-end handoff. Stop at that first boundary, retaining a checked
      // collar so the receiving review takes over after White's advance.
      const visit=id=>{
        const node=preview.nodes[id];
        for(const child of [...node.children]) {
          const m=preview.nodes[child].move;
          if(m.piece==="pawnsW" && !m.captured && same(m.to,[m.from[0],m.from[1]+1])
            && [m.from,m.to,[m.to[0]+dx,m.to[1]+1]].some(owns)) {
            node.children=node.children.filter(n=>n!==child);
            node.handoff={from:m.from,to:m.to,direction:[dx,1],
              required:[1,2].flatMap(n=>[[m.from[0]+n*dx,m.from[1]+n,"pawnsW"],[m.from[0]+n*dx,m.from[1]+n+1,"pawnsB"]])};
          } else visit(child);
        }
      };
      visit(0);
      // Remove unreachable moves as well as their edges: preview navigation
      // and certificate inspection both use this flat node array.
      const nodes=[];
      const copy=(id,parent)=>{
        const old=preview.nodes[id],node={...old,id:nodes.length,parent,children:[]};nodes.push(node);
        node.children=old.children.map(child=>copy(child,node.id));return node.id;
      };
      copy(0,null);preview.nodes=nodes;
    }
    if(c.policy)preview.nodes[0].text+=" Approved reference position: earlier captures and pawn moves are not shown here. The opponent checks the prescribed moves on the live board before accepting the sacrifice.";
    for(const node of preview.nodes)if(node.handoff)
      node.endpoint="Continue the forced pawn chain along the real diagonal pipe. Black recaptures each advance; the receiving component's reviewed continuation is checked on arrival.";
    return preview;
  }
}

// Live opponent owns certificates, not the game: proposals are stamped with a
// position version and executed only via SparseGame.move. Undo/branching clears
// certificates rather than applying a continuation to a different history.
export class ReviewedBlackOpponent {
  constructor(strategy,{yieldControl=null}={}) {this.strategy=strategy;this.yieldControl=yieldControl;this.certificates=[];this.lock=null;this.anchor=null;this.playedMoves=new WeakSet();}
  captureKing(game,isCurrent=()=>true) {return findBlackKingCapture(game,isCurrent);}
  async nextLock(game,playback) {
    const index=playback?.deviation?.index;
    const locks=(from,to)=>locksBetween(game.store,from,to);
    this.lockIssue=null;
    const rows=[8],progress=Number.isInteger(index)
      ? lockProgress(game,index,locks,rows) : {retreated:null,passed:new Map(),lastMove:null};
    if(progress.retreated)return lockMove(progress.retreated);
    const snapshot=gameMachineSnapshot(game),queen=snapshot.positions[0];
    const connector=queen && overviewPlacements(game.store,isConnector,queen[0],queen[0],queen[1],queen[1])
      .sort((a,b)=>a.order-b.order)[0]?.part;
    if(connector?.[3]?.length===1)progress.connectorState=connector[3][0];
    // Clock components sit below the preceding transition-exit lock. They
    // have no enclosing lock of their own: after a quiet clock deviation,
    // follow the state's route to its next transition-entrance lock. A real
    // retreat through the preceding lock is already handled above.
    if(!Number.isInteger(index) || game.history[index]?.piece?.at(-1)!=="W") return null;
    const move=game.history[index];
    let route=this.lockRoute;
    if(this.anchor!==move || this.lockCheckpoint!==progress.lastMove || this.lockConnector!==connector || !route) {
      let before;
      if(playback.machine && playback.game===game) {
        before=forkAtDeviation(game,playback);
        // Lock selection explores both physical WHITE choices at a fork.
        // It must not prompt for input while reading the recorded approach.
        before.requireWhiteInput=false;
      } else {
        // A saved deviation anchor may have no live playback chapters.
        const probe=new SparseGame(game.store);
        probe.restore(move.before);probe.history=game.history.slice(0,index);
        before=await MachinePlayback.attach(probe,{validateMoves:false});
      }
      const line=await reopenWhiteLockChoice(before,locks,rows);
      route=await recordedRouteLocks(line,locks,rows,progress);
      this.anchor=move;this.lockCheckpoint=progress.lastMove;this.lockConnector=connector;this.lockRoute=route;
    }
    if(!route.locks?.length){this.lockIssue=route.issue;return null;}
    // Cache route metadata, not the selected move: a bishop closure (or Undo)
    // changes the remaining route, and the queen/bishop positions determine
    // which still-open WHITE route can be resumed without losing a tempo.
    const liveLocks=liveWhiteRouteLocks(route,queen,game.store.templates),remaining=[];
    for(const p of liveLocks) {
      const move=lockMove(p);
      if(!await lockBishopAt(game,move,move.to))remaining.push(p);
    }
    const candidates=remaining.length?remaining:liveLocks.slice(0,1);
    let lock=candidates[0];
    if(candidates.length>1) {
      const lower=await this.canResumeWhiteRepeat(game,queen,route.whiteChoice?.instance);
      const branch=route.whiteChoice?.branches[lower?"white-repeat":"white-continue"]??[];
      const selected=candidates.filter(p=>branch.includes(p));
      if(selected.length!==1){this.lockIssue="The recorded WHITE route does not identify its next bishop lock.";return null;}
      [lock]=selected;
    }
    return lockMove(lock);
  }
  async closeRetreatedLock(game,playback) {
    const index=playback?.deviation?.index;
    if(!Number.isInteger(index))return null;
    const locks=(from,to)=>locksBetween(game.store,from,to);
    const {retreated}=lockProgress(game,index,locks,[8]);
    if(!retreated)return null;
    const move=lockMove(retreated);
    // Only an open lock needs this priority. Once closed, ordinary defenses
    // and waiting policy may resume on later turns.
    if(!await lockBishopAt(game,move,move.from) || await game.pieceAt(...move.to))return null;
    if(!await game.validatePattern("bishopsB",move.from,move.to,null))return null;
    return {ok:true,...move,reason:"Close the bishop lock White retreated through."};
  }
  async canResumeWhiteRepeat(game,queen,instance) {
    if(!queen || !instance)return false;
    for(const {cue,pawn,guard} of instance.line.repeatResumption??[]) {
      const to=instance.square(cue),target=shift(pawn,instance.origin),defender=instance.square(guard);
      if(await game.pieceAt(...target)!=="pawnsB")continue;
      const occupant=await game.pieceAt(...to);
      if(!same(queen,to) && (occupant?.endsWith("W") || !await game.validatePattern("queensW",queen,to,occupant)))continue;
      // Evaluate the threat after resuming: vacating the queen's old square
      // must not uncover a bishop defense and manufacture a forcing tempo.
      const probe=cloneGame(game);
      if(!same(queen,to))probe.applySparseMove(queen,to,"queensW",occupant);
      if(await probe.pieceAt(...defender)==="bishopsB"
        && await probe.validatePattern("bishopsB",defender,target,"queensW"))continue;
      return true;
    }
    return false;
  }
  async wait(game,playback) {
    const lock=await this.nextLock(game,playback);
    if(!lock) return stop(this.lockIssue ?? "No next bishop lock was identified on the recorded route. No waiting move was invented.");
    if(await lockBishopAt(game,lock,lock.from) && !await game.pieceAt(...lock.to))
      return {ok:true,...lock,reason:`Close the next bishop lock: (${lock.from}) → (${lock.to}).`};
    if(!await lockBishopAt(game,lock,lock.to)) return stop("The expected bishop lock is neither open nor verifiably closed.");
    const king=await this.kingWait(game);if(king)return king;
    if(await canWaitWithRegister(game))return this.waitWithRegister(game);
    return stop("No concrete enclosed-king waiting move is available.");
  }
  kingWait(game,accept) {
    return enclosedBlackKingWait(game,accept??(async move=>{
      const probe=cloneGame(game,{rays:true});
      return (await probe.move(move.from,move.to)).ok && await this.guarded(probe) && !await findWhiteKingCapture(probe);
    }));
  }
  immediateFiftyMoveDraw(game,isCurrent=()=>true) {return immediateBlackDraw(game,isCurrent);}
  async waitWithRegister(game,accept=null) {
    const queen=gameMachineSnapshot(game).positions[0];
    let leaks;
    for(const candidate of registerWaitCandidates(game.store.manifest,game.history)) {
      const {from,to}=candidate;
      if(await game.pieceAt(...from)!=="queensB" || await game.pieceAt(...to))continue;
      const probe=cloneGame(game,{rays:true});
      if(!(await probe.move(from,to)).ok || !await this.guarded(probe))continue;
      // Staying on the same diagonal must also retain any accessible leak
      // that this queen currently guards, and must not offer the queen itself.
      if(queen) {
        if(await probe.validatePattern("queensW",queen,to,"queensB"))continue;
        let lostGuard=false;
        leaks??=alignedLeakSquares(game.store,queen,{rays:await game.slidingRayLimits(queen,"queensW")});
        for(const leak of leaks) {
          if(!await game.validatePattern("queensW",queen,leak.point,await game.pieceAt(...leak.point)))continue;
          if(await game.validatePattern("queensB",from,leak.point,"queensW")
            && !await probe.validatePattern("queensB",to,leak.point,"queensW")){lostGuard=true;break;}
        }
        if(lostGuard)continue;
      }
      const move={ok:true,...candidate,reason:`No HALT king: wait with R1 on ${candidate.diagonal}, changing residue ${candidate.fromResidue} → ${candidate.toResidue} without changing its encoded value.`};
      if(!accept || await accept(move))return move;
    }
    return stop("No HALT king is available, and R1 has no legal same-value residue waiting move that preserves its required defenses.");
  }
  async safeWait(game,playback) {
    const response=await this.wait(game,playback);
    if(response.ok) {
      const probe=cloneGame(game,{rays:true});
      if(!(await probe.move(response.from,response.to)).ok || !await this.guarded(probe,game))
        return stop("The proposed lock/king wait would not preserve the required defenses.");
      if(await findWhiteKingCapture(probe))
        return stop("The proposed wait would allow White to capture a Black king immediately.");
    }
    return response;
  }
  async harmlessWhiteMove(game,isCurrent=()=>true) {
    const history=game.history, end=history.length-1, move=history[end];
    if(!move)return false;
    // Only the tracked clock pawn and quiet shuffles inside the original king
    // enclosure are intrinsic passes. Captures/escaped kings are not exempt.
    if(move.piece==="pawnsW" && !move.captured && same(move.from,gameClockPawnPosition(game,end))
      && same(move.to,[move.from[0],move.from[1]+1]))return true;
    if(move.piece==="kingsW" && !move.captured)for(const start of await originalKingSquares(game.store,"W")) {
      const at=trackedKingSquare(start,"kingsW",history,end);
      if(same(move.from,at) && move.from[0]===start[0] && move.to[0]===start[0]
        && Math.abs(move.from[1]-start[1])<=1 && Math.abs(move.to[1]-start[1])<=1)return true;
    }
    if(move.piece!=="pawnsW")return false;
    // A sacrifice disturbs the component geometry. Preserve its already signed
    // ignored identities, including across later pipe certificates, not squares.
    for(const certificate of this.certificates) {
      if(game.history[certificate.index]!==certificate.move)continue;
      const c=certificate.context;
      // Geometry-independent register approvals carry no local pawn markings.
      // Those pawns still use their original signed annotations below.
      if(!c.ignored?.size)continue;
      const origins=trackWhitePawns(c.pieces.map(([x,y,p])=>[...c.world([x,y]),p]),history.slice(certificate.index,end));
      const ignored=new Set([...c.ignored].map(k=>key(c.world(point(k)))));
      if(ignoredPawnSquares(origins,ignored).has(key(move.from)))return true;
    }
    return this.strategy.isIgnorablePawn ? this.strategy.isIgnorablePawn(game,move.to,isCurrent) : false;
  }
  async certificateWait(game,playback,certificate,nodes,whitePass,complete,isCurrent) {
    const preserves=async wait=>{
      if(!wait?.ok || !isCurrent())return false;
      const probe=cloneGame(game,{rays:true});
      if(!(await probe.move(wait.from,wait.to,{isCurrent})).ok || !isCurrent()
        || !await this.guarded(probe) || await findWhiteKingCapture(probe,isCurrent) || !isCurrent())return false;
      if(probe.outcome || nodes.every(n=>!n.children.length && !n.handoff))return true;
      return this.verifyCertificate(probe,certificate.preview,certificate.context,playback,isCurrent,
        {afterNodes:nodes,historyStart:certificate.index});
    };
    let response=await this.wait(game,playback);
    if(!await preserves(response) && isCurrent()) {
      // A certified pawn branch can still require the forward lock bishop on
      // its original square. Try an independent physical wait on this board.
      if(response.ok)response=stop("The usual waiting move would disturb the remaining certified refutation.");
      const king=await this.kingWait(game,preserves);
      const spare=king ?? (await canWaitWithRegister(game) ? await this.waitWithRegister(game,preserves) : null);
      if(spare?.ok)response={...spare,reason:king?"Wait with the enclosed Black king and preserve the approved refutation.":spare.reason};
    }
    return {...response,passCertificate:certificate,whitePass,
      ...(response.ok && complete ? {reason:`The approved refutation is complete. ${response.reason}`} : {})};
  }
  async criticalThreats(game,queen,rays=null) {
    if(!queen)return [];
    const targets=[],kings=[];
    for(const ray of rays??await game.slidingRayLimits(queen,"queensW")) if(ray.capture && Number.isFinite(ray.distance)) {
      const to=ray.blockerSquare;
      const piece=await game.pieceAt(...to);
      if(piece==="kingsB")kings.push(to);
      if(piece==="pawnsB")targets.push(to);
    }
    if(!targets.length)return kings;
    const rules=this.defenseRules??=liveDefenseRules(this.defensePlayback);
    if(this.registerPawnRules!==rules) {
      // A component names the same original pawn on many authored edges.
      this.registerPawnTargets=rules.pawnTargets??new Set(rules.flatMap(({instance})=>{
        const pawn=instance.defenseTargets?.registerPawn;
        return pawn?[key(pawn)]:[];
      }));
      this.registerPawnRules=rules;
    }
    const bishops=await bishopThreatRules(game,bishopRulesForTargets(rules,targets),queen,targets,{identify:true});
    const result=[...kings];
    // Only pawns referenced by the main line need a reactive defense. Other
    // pawns are harmless or have the author's approved static recapture; a
    // missing green mark for them is not a new guard obligation.
    for(const p of targets)if(this.registerPawnTargets.has(key(p)) || bishops.some(rule=>same(rule.target,p))
      || await this.fiftyRule(game,p,{requireContext:false}))result.push(p);
    return result;
  }
  async pawnGuarded(game,to,isCurrent=()=>true) {
    if(await game.pieceAt(...to)!=="pawnsB")return false;
    // A main-line pairing is independent of the whole-component capture
    // snapshot. Harmless captures and ignorable-pawn moves must not erase an
    // already satisfied defense. Still require the original actor, its named
    // endpoint, and a clear live capture line (not merely any nearby bishop).
    for(const pair of await bishopThreatRules(game,bishopRulesForTargets(this.defenseRules??[],[to]),null,[to],{identify:true})) {
      if(same(trackedActor(pair,game),pair.to)
        && await game.pieceAt(...pair.to)==="bishopsB"
        && await game.validatePattern("bishopsB",pair.to,to,"queensW"))return true;
    }
    // Register defenses are the same kind of named pairing. Recognizing a
    // queen already on JA/JB or X must not depend on a separate capture-policy
    // approval for the entire component (especially during a redesign audit).
    // This confirms only the critical pawn's guard; it approves no sacrifice.
    const matching=registerRulesForPawn(liveDefenseRules(this.defensePlayback),to);
    for(const pair of applicableDefenseRules(this.defensePlayback,game,matching)) {
      const from=trackedActor(pair,game);
      if(!from || await game.pieceAt(...from)!=="queensB")continue;
      const type=pair.edge.to?.ray;
      let prescribed=pair.edge.to==="X" && same(from,pair.to);
      if(["JA","JB"].includes(type)) {
        const ray=pair.instance.manifest.registerRays?.[type]?.find(r=>r[5]===pair.instance.state?.[0]);
        if(ray) {
          const distance=ray[2]?(from[0]-ray[0])/ray[2]:(from[1]-ray[1])/ray[3];
          prescribed=Number.isSafeInteger(distance) && distance>=0 && from.every((v,i)=>v===ray[i]+distance*ray[i+2]);
        }
      }
      if(prescribed && await game.validatePattern("queensB",from,to,"queensW"))return true;
    }
    const rule=await this.fiftyRule(game,to);
    if(rule && same(rule.at,rule.to) && await game.pieceAt(...rule.to)==="bishopsB" && await game.validatePattern("bishopsB",rule.to,to,"queensW"))return true;
    return Boolean(await this.strategy.at(game,to,{isCurrent}));
  }
  async guarded(game,beforeWait=null) {
    if(!game.store.manifest.markers?.whiteQueenStart)return true;
    // A single, noncapturing Black wait cannot move the White queen.
    // Reuse her position but check all new sight lines on the probe.
    const prior=beforeWait&&game.history.length===beforeWait.history.length+1&&
      game.history.at(-2)===beforeWait.history.at(-1)&&!game.history.at(-1).captured;
    const queen=gameMachineSnapshot(prior?beforeWait:game).positions[0];
    for(const to of await this.criticalThreats(game,queen))if(!await this.pawnGuarded(game,to))return false;
    return true;
  }
  async fiftyRule(game,pawn,{requireContext=true}={}) {
    if(game.store.manifest.fiftyMoveRule===false)return null;
    for(const p of await this.strategy.placements({minX:pawn[0],maxX:pawn[0],minY:pawn[1],maxY:pawn[1]})) {
      if(!fiftySources.has(p.source))continue;
      const local=pawn.map((v,i)=>v-p.origin[i]),rule=fiftyDefenses.find(r=>same(r.pawn,local));
      if(!rule)continue;
      const from=shift(rule.other,p.origin),to=shift(rule.to,p.origin);
      // Defense is a pairing from the construction, not capture-policy
      // approval. Track the named bishop independently of other pawn changes.
      const start=await game.store.staticPieceAt(...from)==="bishopsB"?from:to;
      const at=trackedActor({start,actor:{piece:"bishopsB"}},game);
      if(requireContext && (!at || ![from,to].some(p=>same(p,at)) || await game.pieceAt(...at)!=="bishopsB"))continue;
      return {from,to,pawn,at};
    }
    return null;
  }
  async defendFifty(game,queen,isCurrent) {
    if(!queen || game.store.manifest.fiftyMoveRule===false)return null;
    for(const ray of await game.slidingRayLimits(queen,"queensW")) {
      if(!ray.capture || !Number.isFinite(ray.distance))continue;
      const pawn=ray.blockerSquare;
      if(await game.pieceAt(...pawn)!=="pawnsB")continue;
      const rule=await this.fiftyRule(game,pawn);
      if(!rule || !isCurrent() || await game.pieceAt(...rule.from)!=="bishopsB" || await game.pieceAt(...rule.to))continue;
      const probe=cloneGame(game,{rays:true});
      if(!(await probe.move(rule.from,rule.to)).ok || !await this.guarded(probe))continue;
      return {ok:true,from:rule.from,to:rule.to,reason:`Guard the 50-move gate pawn at (${pawn}) with the bishop on (${rule.to}). Repeated backtracking does not reset the 50-move clock.`};
    }
    return null;
  }
  async hasLoosePawn(game,queen,isCurrent=()=>true) {
    if(!queen)return false;
    for(const placement of await this.strategy.placements({minX:queen[0]-2,maxX:queen[0]+2,minY:queen[1]-2,maxY:queen[1]+2})) {
      const c=await this.strategy.context(game,placement,isCurrent,{mobilePawnsOnly:true});if(!c)continue;
      const board=new Map(c.pieces.map(p=>[key(p),p[2]]));
      for(const p of c.pieces) {
        if(p[2]!=="pawnsW" || c.ignored.has(key(p)))continue;
        for(const k of finiteMoves(p.slice(0,2),p[2],board,c.cat.manifest.bounds,true)) {
          const from=c.world(p),to=c.world(point(k)),target=await game.pieceAt(...to);
          if(!target?.endsWith("W") && await game.validatePattern("pawnsW",from,to,target))return true;
        }
      }
    }
    return false;
  }
  async closeFiftyGate(game,isCurrent=()=>true) {
    if(game.store.manifest.fiftyMoveRule===false)return null;
    if(this.fiftyGateIndex?.store!==game.store) {
      const byOpen=new Map(),initial=[];
      for(const part of game.store.manifest.overview?.components??[]) {
        const source=game.store.templates[part[0]].source;
        if(!fiftySources.has(source))continue;
        const origin=part.slice(1,3),isStart=source.endsWith("gate_start.txt");
        // Upper/lower are gates. The right bishop is the alternating fork
        // defender, not a gate to restore opportunistically.
        for(const [open,closed,cue,startsOpen] of [[[8,22],[12,26],[22,26],isStart],[[14,10],[10,14],[4,14],false]]) {
          const from=shift(open,origin),to=shift(closed,origin);
          const rule={from,to,cue:shift(cue,origin),start:startsOpen?from:to,actor:{piece:"bishopsB"}};
          byOpen.set(key(from),rule);if(startsOpen)initial.push(rule);
        }
      }
      this.fiftyGateIndex={store:game.store,byOpen,initial};
    }
    const {byOpen,initial}=this.fiftyGateIndex,candidates=new Set(initial);
    // Only displaced bishops and the initially open START gate can need
    // closure. Do not load every clock component in a large machine.
    for(const [square,piece] of game.dynamic)if(piece==="bishopsB" && byOpen.has(square))candidates.add(byOpen.get(square));
    for(const rule of candidates) {
      if(!isCurrent())return stop("Position changed.");
      if(game.dynamic.has(key(rule.to)))continue;
      if(!gateRestorationReady(game,rule))continue;
      if(!same(trackedActor(rule,game),rule.from) || await game.pieceAt(...rule.from)!=="bishopsB" || await game.pieceAt(...rule.to))continue;
      const probe=cloneGame(game,{rays:true});
      if(!(await probe.move(rule.from,rule.to)).ok || !await this.guarded(probe))continue;
      if(!isCurrent())return stop("Position changed.");
      return {ok:true,from:rule.from,to:rule.to,reason:"Close the 50-move component's bishop gate without abandoning a threatened critical square."};
    }
    return null;
  }
  async prescribedDefense(game,playback,queen,isCurrent) {
    if(!queen)return null;
    this.defensePlayback=playback;
    const rules=liveDefenseRules(playback),targets=[];
    this.defenseRules=rules;
    const rays=await game.slidingRayLimits(queen,"queensW");
    for(const target of await this.criticalThreats(game,queen,rays))if(!await this.pawnGuarded(game,target,isCurrent))targets.push(target);
    const applicable=candidates=>applicableDefenseRules(playback,game,candidates);
    const bishops=await bishopThreatRules(game,applicable(bishopRulesForTargets(rules,targets)),queen,targets);
    const leaks=alignedLeakSquares(game.store,queen,{rays});
    const registers=await registerThreatRules(game,applicable(registerRulesForQueen(rules,queen,leaks,game)),queen,leaks);
    // Once White has crossed the return square, restore an ordinary gate
    // before taking an otherwise free tempo. An unpassed opening must instead
    // cost White the next lock. Actual pawn threats below remain reactive;
    // never spend a required register-preparation tempo on restoration.
    if(!registers.length) {
      const fiftyGate=await this.closeFiftyGate(game,isCurrent);if(fiftyGate)return fiftyGate;
      const seen=new Set();
      // Only a bishop that left its original square can need restoration.
      // Test the possible origins together before tracing any identity.
      const departures=vacatedBishopSquares(game);
      const departedRules=applicable(bishopRulesFrom(rules,departures));
      for(const rule of departedRules) {
        if(rule.actor.piece!=="bishopsB" || !same(rule.to,rule.start) || !departures.has(key(rule.start)))continue;
        const from=trackedActor(rule,game),to=rule.start;
        if(!from || same(from,to))continue;
        const signature=JSON.stringify([from,to]);
        if(seen.has(signature))continue;seen.add(signature);
        if(!gateRestorationReady(game,rule))continue;
        if(!departedRules.some(r=>same(r.start,rule.start) && same(r.to,from)))continue;
        if(await game.pieceAt(...from)!=="bishopsB" || await game.pieceAt(...to))continue;
        const probe=cloneGame(game,{rays:true});
        if(!(await probe.move(from,to)).ok || !await this.guarded(probe))continue;
        if(!isCurrent())return stop("Position changed.");
        return {ok:true,from,to,reason:"Close the ordinary bishop gate without abandoning a threatened critical square."};
      }
    }
    const selected=new Map();
    for(const rule of [...bishops,...registers])selected.set(JSON.stringify([rule.from,rule.to]),rule);
    for(const rule of selected.values()) {
      if(!isCurrent())return stop("Position changed.");
      if(rule.needsInput) {
        if(!same(rule.from,rule.instance.square("X")) || await game.pieceAt(...rule.from)!=="queensB")
          return stop("The original input queen is unavailable on X.");
        return {ok:false,input:true,reason:"The prescribed defense requires Black's numerical input. Choose a value and S-square offset.",
          blackInput:{game,instance:rule.instance,from:rule.from},version:game.positionVersion};
      }
      if(!rule.to || same(rule.from,rule.to))continue;
      const probe=cloneGame(game,{rays:true});
      if(!(await probe.move(rule.from,rule.to)).ok || !await this.guarded(probe))continue;
      return {ok:true,from:rule.from,to:rule.to,reason:`Play the main-line defense for (${rule.target}): ${rule.edge.text ?? "restore its designated guard"}`};
    }
    if(targets.length || registers.length || !await this.guarded(game))return stop("The threatened critical square has no applicable live main-line response. No alternative defender or destination was searched for.");
    return null;
  }
  async resolveInput(game,proposal,input,{isCurrent=()=>true}={}) {
    const request=proposal?.blackInput;
    const current=()=>isCurrent() && request?.game===game && game.positionVersion===proposal.version && game.turn==="B" && !game.outcome;
    const retry=reason=>({ok:false,input:true,reason});
    if(!current())return {ok:false,cancelled:true,reason:"The input position changed."};
    const {instance,from}=request;
    let to=input?.to;
    if(to===undefined) {
      try {to=blackInputDestination(instance,input);}
      catch(error){return retry(error.message);}
    }
    if(!Array.isArray(to) || to.length!==2 || !to.every(Number.isSafeInteger) || !isBlackInputSquare(instance,to))
      return retry("Choose a permitted outward S square for the input queen.");
    if(await game.pieceAt(...from)!=="queensB" || await game.pieceAt(...to))
      return retry("The input queen needs an empty destination on S.");
    const probe=cloneGame(game,{rays:true});
    const moved=await probe.move(from,to,{isCurrent:current});
    if(!current())return {ok:false,cancelled:true,reason:"The input position changed."};
    if(!moved.ok)return retry(moved.message);
    const queen=gameMachineSnapshot(game).positions[0];
    if(queen && await probe.validatePattern("queensW",queen,to,"queensB") || !await this.guarded(probe))
      return retry("That input move would expose the register queen or leave a critical square undefended.");
    if(!current())return {ok:false,cancelled:true,reason:"The input position changed."};
    return {ok:true,from,to:[...to],version:proposal.version,[blackProposalGame]:game,reason:"Move the input queen from X onto the selected S square."};
  }
  async concreteMove(game,node,context,playback) {
    if(node.move.kind==="wait") return this.safeWait(game,playback);
    const m=node.move;
    const from=m.externalGuard ? externalGuardPosition(context,m.externalGuard,game.history) : context.world(m.from);
    if(!from) return stop("The required register queen is unavailable.");
    return {ok:true,from,to:context.world(m.to),reason:node.text};
  }
  async validHandoff(game,h,context) {
    if(!h || h.direction?.[1]!==1 || Math.abs(h.direction[0])!==1
      || !same(h.to,[h.from[0],h.from[1]+1]))return false;
    const collar=[1,2].flatMap(n=>[[h.from[0]+n*h.direction[0],h.from[1]+n,"pawnsW"],[h.from[0]+n*h.direction[0],h.from[1]+n+1,"pawnsB"]]);
    if(JSON.stringify(h.required)!==JSON.stringify(collar))return false;
    if(await game.pieceAt(...context.world(h.from))!=="pawnsW" || await game.pieceAt(...context.world(h.to)))return false;
    for(const [x,y,p] of h.required) if(await game.pieceAt(...context.world([x,y]))!==p)return false;
    return true;
  }
  // Only the current frontier is materialized. The tail consists of already
  // captured pawns; untouched quanta ahead remain in PositionStore's lazy rays.
  async continuePipe(game,certificate,node,playback,isCurrent) {
    const h=node.handoff,c=certificate.context,last=game.history.at(-1);
    const from=c.world(h.from),to=c.world(h.to),dx=h.direction[0];
    if(last?.piece!=="pawnsW" || last.captured || !same(last.from,from) || !same(last.to,to))
      return stop("White did not play the certified pipe-pawn advance.");
    for(const [x,y,p] of h.required) if(await game.pieceAt(...c.world([x,y]))!==p)
      return stop("The live pipe collar has changed since the approved handoff.");
    const attacker=[to[0]+dx,to[1]+1];
    const bounds={minX:Math.min(from[0],to[0],attacker[0]),maxX:Math.max(from[0],to[0],attacker[0]),
      minY:Math.min(from[1],to[1],attacker[1]),maxY:Math.max(from[1],to[1],attacker[1])};
    const parts=await game.store.componentsFor(bounds);
    // A real component's signed outgoing handoff authorizes leaving that
    // placement. Its last pawn squares can still be inside its rectangle.
    const departing=c.placement && !c.placement.repeat ? c.placement.part : null;
    const ownsFrontier=part=>!(departing && part.slice(0,4).every((v,i)=>v===departing[i]))
      && [from,to,attacker].some(p=>game.store.componentContainsPoint([part],...p));
    const receivers=(await this.strategy.placements(bounds)).filter(p=>!p.repeat && ownsFrontier(p.part));
    // A component can own the recapturing pawn before White enters its bounds.
    // Missing reviews must stop here, never fall through to a generic pipe rule.
    if(parts.some(ownsFrontier)) {
      // Match the signed arrangement before the chain disturbed its pawns,
      // retaining real bishop closures made while the chain was in flight.
      const reference=cloneGame(certificate.baseline);
      for(const m of game.history.slice(certificate.flowIndex)) if(!m.captured && m.piece.endsWith("B") && m.piece!=="pawnsB") {
        reference.dynamic.delete(key(m.from));reference.removed.add(key(m.from));
        reference.dynamic.set(key(m.to),m.piece);
        reference.history.push(m);
      }
      for(const placement of receivers) {
        const base=await this.strategy.context(reference,placement,isCurrent,{capturePolicy:true});if(!base?.options)continue;
        const visible=await piecesInBounds(game.store,base.bounds,game.removed,game.dynamic,30000);if(visible.truncated)continue;
        const pieces=visible.pieces.map(([x,y,p])=>[...base.local([x,y]),p]);
        const before=new Map(base.pieces.filter(p=>!same(p,base.probe)).map(p=>[key(p),p[2]]));
        // The arriving pawn can still be just outside the receiving component.
        // Include only its two squares; widening the rectangle would pull in
        // unrelated outgoing pipe collars that the local model already supplies.
        for(const p of [from,to])if(!inside(p,base.bounds)) {
          const local=base.local(p),original=await reference.pieceAt(...p),live=await game.pieceAt(...p);
          if(original)before.set(key(local),original);
          if(live)pieces.push([...local,live]);
        }
        const board=new Map(pieces.map(p=>[key(p),p[2]])),target=base.local(to);
        // The arriving pawn can be on local file -1. Use the same physical
        // extent for detecting the attack, checking the chain and replaying it.
        const bounds=including(base.cat.manifest.bounds,base.local(from),target);
        const origins=trackWhitePawns(base.cat.geometry.pieces.map(([x,y,p])=>[...base.world([x,y-32]),p]),game.history);
        const ignoredWorld=ignoredPawnSquares(origins,new Set([...base.review.ignoredPawns].map(k=>key(base.world(point(k))))));
        const ignored=new Set([...ignoredWorld].map(k=>key(base.local(point(k)))));
        const ignoredBlack=new Set(base.options.ignoredBlackPawns??[]);
        const context={...base,pieces,ignored,ignoredWorld,historyLength:game.history.length};
        // White's advance must not have freed a non-pawn even if the proposed
        // recapture would subsequently block it again.
        if(pieces.some(p=>p[2].endsWith("W") && p[2]!=="pawnsW" && [...finiteMoves(p,p[2],board,bounds,true,ignoredBlack)]
          .some(k=>!finiteMoves(p,p[2],before,bounds,true).has(k))))continue;
        for(const attacker of blackThreats(pieces,bounds,ignoredBlack).get(key(target))??[]) {
          const piece=board.get(key(attacker));
          if(!finiteMoves(attacker,piece,board,bounds).has(key(target)))continue;
          const chain=analyzePawnChain(before,boardMove(board,attacker,target).board,bounds,ignored,base.options);
          if(!["contained","pipe-handoff"].includes(chain.status))continue;
          const capture={from:attacker,safe:true,chain,ignoredBlackPawns:[...ignoredBlack]};
          const classes=new Map([[key(target),{captures:[capture]}]]);
          if(base.review.effectiveMarks(configurationKey(base.item),classes).get(key(target))==="unsafe")continue;
          const preview=new CapturePreview(pieces,bounds,null,target,capture,{victim:"pawnsW"});
          if(!await this.verifyCertificate(game,preview,context,playback,isCurrent))continue;
          return {ok:true,from:base.world(attacker),to,reason:`Continue the pipe pawn chain through ${componentName(placement.source)}.`,
            startCertificate:{preview,context,baseline:certificate.baseline,flowIndex:certificate.flowIndex}};
        }
      }
      return stop(`The incoming pawn chain at (${to}) did not match an executable reviewed receiving-component response.`);
    }
    const nextFrom=[to[0]+dx,to[1]],nextTo=[to[0]+dx,to[1]+1];
    if(await game.pieceAt(...attacker)!=="pawnsB")return stop("The next pipe pawn is missing.");
    const probe=cloneGame(game);if(!(await probe.move(attacker,to)).ok)return stop("The next pipe recapture is not legal in the live position.");
    const required=[1,2].flatMap(n=>[[nextFrom[0]+n*dx,nextFrom[1]+n,"pawnsW"],[nextFrom[0]+n*dx,nextFrom[1]+n+1,"pawnsB"]]);
    const handoff={...h,from:nextFrom,to:nextTo,required};
    const identity={world:p=>p.slice(0,2),guards:[],pieces:[],ignored:new Set()};
    if(!await this.validHandoff(probe,handoff,identity))return stop("The next pipe quantum does not have the required continuation collar.");
    // A fixed neighbourhood checks newly enabled captures and pushes. Never
    // apply the straight-pipe rule to a nearby second active pawn or non-pawn.
    const frontierBounds={minX:Math.min(from[0],attacker[0])-2,maxX:Math.max(from[0],attacker[0])+2,minY:from[1]-2,maxY:attacker[1]+2};
    const local=await piecesInBounds(game.store,frontierBounds,probe.removed,probe.dynamic,1000);
    if(local.truncated)return stop("The pipe frontier is not a simple local pipe.");
    for(const p of local.pieces.filter(p=>p[2].endsWith("W"))) {
      if(p[2]!=="pawnsW")return stop("The pipe frontier touches a non-pawn component piece.");
      for(const target of [[p[0],p[1]+1],[p[0]-1,p[1]+1],[p[0]+1,p[1]+1]]) {
        const occupant=await probe.pieceAt(...target);
        if(!occupant?.endsWith("W") && await probe.validatePattern("pawnsW",p,target,occupant)
          && !(same(p,nextFrom) && same(target,nextTo)))return stop("The pipe frontier has an additional White pawn choice.");
      }
    }
    const move={from:attacker,to,piece:"pawnsB",captured:"pawnsW"};
    const preview={nodes:[{id:0,children:[1]},{id:1,move,children:[],handoff,text:"Continue the forced pipe pawn chain."}]};
    return {ok:true,from:attacker,to,reason:"Recapture with the next pipe pawn.",
      startCertificate:{preview,context:identity,baseline:certificate.baseline,flowIndex:certificate.flowIndex}};
  }
  async verifyCertificate(game,preview,context,playback,isCurrent,{afterNodes=null,historyStart=game.history.length}={}) {
    this.verificationIssue=null;
    this.verificationKind=null;
    const invalid=(reason,kind="live-verification")=>{this.verificationIssue??=reason;this.verificationKind??=kind;return false;};
    let visited=0;
    const walk=async(probe,id,alreadyPlayed=false)=>{
      if(!isCurrent() || ++visited>4098) return invalid("The position changed or certificate verification exceeded its size limit.");
      const node=preview.nodes[id];
      const sequenceBounds=context.cat?.sequenceBounds;
      if(sequenceBounds && (node.handoff || (node.move && node.move.kind!=="wait"
        && [node.move.from,node.move.to].some(p=>!inside(p,sequenceBounds)))))
        return invalid("The connector refutation leaves its approved bounds.");
      if(node.move && !alreadyPlayed) {
        const move=await this.concreteMove(probe,node,context,playback);
        if(!move.ok) return invalid(move.reason,node.move.externalGuard?"inactive-resource":"live-verification");
        const mismatch=async reason=>{
          const m=node.move;
          // Named bishop/queen resources are applicability conditions, not a
          // refutation of the author's approval. Do not silently prune an
          // impossible White branch when those resources DO match.
          const resource=p=>["bishopsB","queensB"].includes(p);
          const target=await probe.pieceAt(...move.to);
          let blockedByResource=false;
          if(m.piece==="queensW" || m.piece==="bishopsW" || m.piece==="rooksW") {
            const blocker=await probe.store.firstOccupiedOnSegment(move.from,move.to,probe.removed,probe.dynamic);
            blockedByResource=resource(blocker?.piece);
          }
          if(m.externalGuard || resource(m.piece) || (resource(m.captured) && target!==m.captured)
            || (resource(target) && target!==m.captured) || blockedByResource)
            return invalid(`Temporarily inactive bishop/register-queen condition: ${reason}`,"inactive-resource");
          if(context.approvedPolicy && m.piece?.endsWith("W"))
            return invalid(`Approved strategy inconsistency: recorded White move (${move.from}) → (${move.to}) is no longer legal. ${reason} Review this approval; no White branch was discarded.`,"approval-inconsistency");
          return invalid(reason);
        };
        if(node.move.kind!=="wait" && (await probe.pieceAt(...move.from)!==node.move.piece
          || (await probe.pieceAt(...move.to)??null)!==node.move.captured)) return mismatch(`The recorded pieces for (${move.from}) → (${move.to}) do not match the live board.`);
        const result=await probe.move(move.from,move.to);
        if(!result.ok)return mismatch(`(${move.from}) → (${move.to}): ${result.message}`);
        if(probe.outcome)return probe.outcome.result==="draw" || probe.outcome.winner==="B";
      }
      // A signed policy already asserts coverage of White's alternatives;
      // do not re-prove that assertion by requiring its demonstration layout.
      // Unapproved diagnostic previews still need the completeness check.
      // Pipe handoffs additionally require their actual continuation collar.
      if(probe.turn==="W") {
        if(node.handoff && !await this.validHandoff(probe,node.handoff,context))
          return invalid(`The outgoing pipe collar at (${context.world(node.handoff.from)}) does not match the live board.`);
      }
      if(probe.turn==="W" && !context.approvedPolicy) {
        const origins=trackWhitePawns(context.pieces.map(([x,y,p])=>[...context.world([x,y]),p]),probe.history.slice(historyStart));
        const ignored=new Set([...context.ignored].map(k=>key(context.world(point(k)))));
        const ignoreNow=ignoredPawnSquares(origins,ignored);
        const options=node.children.map(n=>preview.nodes[n].move).filter(m=>m?.piece?.endsWith("W"));
        if(node.handoff) {
          options.push({from:node.handoff.from,to:node.handoff.to,piece:"pawnsW"});
        }
        for(const k of origins.keys()) {
          const from=point(k);if(ignoreNow.has(k) || await probe.pieceAt(...from)!=="pawnsW") continue;
          for(const to of [[from[0],from[1]+1],[from[0]-1,from[1]+1],[from[0]+1,from[1]+1]]) {
            const target=await probe.pieceAt(...to);
            if(target?.endsWith("W") || !await probe.validatePattern("pawnsW",from,to,target))continue;
            if(!options.some(m=>same(context.world(m.from),from) && same(context.world(m.to),to)))return invalid(`White's live pawn move (${from}) → (${to}) is missing from the local certificate.`);
          }
        }
      }
      if(node.endpoint?.includes("not yet certified") && !node.handoff) return invalid("The certificate has an unstructured external obligation.");
      for(const child of node.children)if(!await walk(cloneGame(probe),child))return false;
      if(visited%16===0)await new Promise(resolve=>setTimeout(resolve,0));
      return true;
    };
    if(!afterNodes)return walk(cloneGame(game),1);
    for(const node of afterNodes)if(!await walk(cloneGame(game),node.id,true))return false;
    return true;
  }
  async propose(game,playback,{isCurrent=()=>true}={}) {
    const version=game.positionVersion,current=()=>isCurrent() && game.positionVersion===version;
    const stamped=result=>current()?{...result,version,[blackProposalGame]:game}:{ok:false,cancelled:true,reason:"Position changed.",version};
    if(game.turn!=="B" || game.outcome) return stamped(stop("Black must be to move in an unfinished game."));
    const terminal=await proposeBlackTerminal(game,{isCurrent:current});
    if(!current())return stamped(stop("Position changed."));
    if(terminal)return terminal;
    await playback?.prepare?.();
    if(!current())return stamped(stop("Position changed."));
    playback?.sync();
    if(playback && !playback.paused && !playback.complete) {
      if(playback.needsInput)return stamped({...stop("Black input needs a value and S-square offset. Enter them in the input controls and submit the move."),input:true});
      const choices=playback.choices;
      if(choices?.length && (choices.length===1 || choices.every(m=>m.edge.equivalent))) {
        const move=choices[0];
        if(move.piece?.endsWith("B"))return stamped({ok:true,from:move.from,to:move.to,reason:move.edge.text || "Play Black's recorded main-line response."});
      }
    }
    if(!playback?.paused || playback.deviation?.move?.piece?.at(-1)!=="W") return stamped(stop("This position does not match an attached programmed line. Attach the machine main line or undo the unsupported move."));
    const deviationIndex=playback.deviation.index;
    if(Number.isInteger(deviationIndex) && game.history.slice(deviationIndex+1).some(m=>m.piece.endsWith("B") && !this.playedMoves.has(m)))
      return stamped(stop("Black has also deviated from this opponent's responses. Undo the manual Black move before resuming."));
    if(this.defensePlayback!==playback) {
      this.defensePlayback=playback;
      this.defenseRules=null;
    }
    const last=game.history.at(-1),queen=gameMachineSnapshot(game).positions[0];
    // Resume only a certificate whose actual capture and every later move still
    // match. White branches are selected by the move actually played.
    for(const certificate of [...this.certificates].reverse()) {
      if(game.history[certificate.index]!==certificate.move) continue;
      let nodes=[certificate.preview.nodes[1]],valid=true;
      for(const [offset,actual] of game.history.slice(certificate.index+1).entries()) {
        // These are exact White-pass/Black-wait history objects, committed only
        // after Black's legal reply. Undo or a new branch cannot inherit them.
        if(actual!==last && certificate.passMoves?.has(actual))continue;
        const handoff=nodes.find(n=>n.handoff);
        if(handoff && actual===last && actual.piece==="pawnsW"
          && same(actual.from,certificate.context.world(handoff.handoff.from))
          && same(actual.to,certificate.context.world(handoff.handoff.to)))
          return stamped(await this.continuePipe(game,certificate,handoff,playback,current));
        const choices=nodes.flatMap(n=>n.children.map(id=>certificate.preview.nodes[id]));
        const matching=choices.filter(n=>n.move.kind==="wait" ? certificate.waits.get(actual)===n.id
          : same(n.move.externalGuard ? externalGuardPosition(certificate.context,n.move.externalGuard,game.history.slice(0,certificate.index+1+offset))
            : certificate.context.world(n.move.from),actual.from)
            && same(certificate.context.world(n.move.to),actual.to) && n.move.piece===actual.piece && n.move.captured===actual.captured);
        if(!matching.length) {
          if(actual===last && !nodes.some(n=>n.endpoint?.includes("not yet certified") && !n.handoff)
            && await this.harmlessWhiteMove(game,current))
            return stamped(await this.certificateWait(game,playback,certificate,nodes,last,!handoff && !choices.length,current));
          valid=false;break;
        }
        nodes=matching;
      }
      if(!valid) return stamped(stop("Play left the certified pawn-refutation tree. No unreviewed response is guessed."));
      const replies=nodes.flatMap(n=>n.children.map(id=>certificate.preview.nodes[id]))
        .filter(n=>n.move.kind==="wait" || n.move.piece?.endsWith("B"));
      let blocked;
      for(const next of replies) {
        const result=await this.concreteMove(game,next,certificate.context,playback);
        if(!result.ok){blocked??=result;continue;}
        if(next.move.kind!=="wait") {
          // A permitted intervening pawn move can take the named defender or
          // block its path since the certificate was checked at the sacrifice.
          const piece=await game.pieceAt(...result.from),victim=await game.pieceAt(...result.to);
          if(piece!==next.move.piece || (victim??null)!==next.move.captured
            || !await game.validatePattern(piece,result.from,result.to,victim)) {
            blocked??=stop(`The certified Black reply (${result.from}) → (${result.to}) is no longer available on this board.`);
            continue;
          }
        }
        return stamped({...result,certificate,node:next.id});
      }
      if(blocked)return stamped(blocked);
      if(nodes.some(n=>n.endpoint?.includes("not yet certified"))) return stamped(stop("The approved chain reaches a pipe handoff; its receiving-component continuation is not yet implemented."));
      if(nodes.every(n=>!n.children.length && !n.handoff))
        return stamped(await this.certificateWait(game,playback,certificate,nodes,null,true,current));
      break;
    }
    // A live sacrifice needs a physical capturer before its certificate or
    // local review geometry can matter. Hypothetical overlay targets and
    // critical-pawn defense lookups still inspect their approved policies.
    if(queen && await game.pieceAt(...queen)==="queensW" && await firstBlackCaptureOn(game,queen,"queensW",current)) {
      const square=await this.strategy.at(game,queen,{isCurrent:current});
      const blockedCaptures=[];
      for(const capture of square?.captures??[]) {
        // Do not start a chain whose future external resources are unresolved.
        const preview=this.strategy.preview(square,capture);
        const blocked=(kind,reason)=>blockedCaptures.push({from:capture.worldFrom,to:queen,kind,reason});
        if(preview.nodes.some(n=>n.endpoint?.includes("not yet certified") && !n.handoff)) {
          blocked("pipe-handoff","the approved pawn chain reaches a pipe handoff whose receiving-component continuation is not yet implemented in the live opponent");continue;
        }
        // Verify future waits on the post-capture board, not while White's
        // still-living queen makes the original route appear ambiguous.
        if(!await this.verifyCertificate(game,preview,square.context,playback,current)) {
          if(this.verificationKind==="inactive-resource")continue;
          if(this.verificationKind==="approval-inconsistency")
            return stamped({...stop(this.verificationIssue),approvalWarning:true});
          blocked("live-verification",this.verificationIssue ?? "the approved local continuation did not pass verification against the current full position");continue;
        }
        return stamped({ok:true,from:capture.worldFrom,to:queen,reason:"Accept the queen sacrifice using the approved local refutation.",startCertificate:{preview,context:square.context}});
      }
      // An approved sacrifice with an unsupported continuation is not a missing
      // pawn defense. Preserve the capture priority and explain the real gap.
      // All approved capturers were tried above before reporting this failure.
      if(blockedCaptures.length) {
        const first=blockedCaptures[0];
        return stamped({...stop(`Approved queen capture (${first.from}) → (${first.to}) exists, but cannot be played automatically: ${first.reason}. No new review is required.`),blockedCaptures});
      }
    }
    // Reversing through a crossed lock gives closure priority throughout the
    // machine. Captures and sacrifice certificates above still take precedence.
    const retreat=await this.closeRetreatedLock(game,playback);
    if(retreat)return stamped(retreat);
    if(await this.hasLoosePawn(game,queen,current)) return stamped(stop("A non-ignorable White pawn is free outside an active certified refutation. No generic waiting/defense move is assumed."));
    // Ignorable identifies the pawn, not the consequences of moving it. After
    // this check, recompute all queen threats on the resulting board, including
    // discovered attacks, before considering a lock closure or waiting move.
    // Non-ignorable released pieces instead require a certificate.
    const stateQueenMoved=last?.piece==="queensW" && same(last.to,queen);
    if(!stateQueenMoved && !await this.harmlessWhiteMove(game,current))
      return stamped(stop("This White piece is not covered by an active refutation or an ignorable-pawn approval."));
    // A verified sacrifice removes the state queen before her critical-pawn
    // threats need an index. A certified physical wait still checks its board.
    if(queen && !this.defenseRules) {
      const rules=this.yieldControl?await prepareLiveDefenseRules(playback,this.yieldControl,current):liveDefenseRules(playback);
      if(!current())return stamped(stop("Position changed."));
      this.defenseRules=rules;
    }
    const fifty=await this.defendFifty(game,queen,current);
    if(fifty)return stamped(fifty);
    const defense=await this.prescribedDefense(game,playback,queen,current);
    if(defense)return stamped(defense);
    return stamped(await this.safeWait(game,playback));
  }
  async play(game,proposal,{isCurrent=()=>true}={}) {
    if(!isCurrent())return {ok:false,cancelled:true,message:"Opponent response cancelled."};
    if(!proposal?.ok || proposal.version!==game.positionVersion || (proposal[blackProposalGame] && proposal[blackProposalGame]!==game)
      || game.turn!=="B" || (this.strategy.store && game.store!==this.strategy.store)) return {ok:false,message:"Opponent proposal is stale or unsupported."};
    // Ignore the main-line legality toggle: opponent moves are always checked.
    const result=await game.move(proposal.from,proposal.to,{isCurrent});
    if(result.ok) {
      const move=game.history.at(-1);
      this.playedMoves.add(move);
      if(proposal.startCertificate) {
        const entry={...proposal.startCertificate,index:game.history.length-1,move,waits:new Map(),passMoves:new WeakSet()};
        if(!entry.baseline) {
          const sacrifice=game.history.at(-2);
          entry.baseline=new SparseGame(game.store);entry.baseline.restore(structuredClone(sacrifice.before));
          entry.baseline.history=game.history.slice(0,-2);entry.flowIndex=game.history.length-1;
        }
        this.certificates.push(entry);
      }
      if(proposal.certificate && proposal.certificate.preview.nodes[proposal.node].move.kind==="wait") proposal.certificate.waits.set(move,proposal.node);
      if(proposal.passCertificate) {
        const passes=proposal.passCertificate.passMoves??=new WeakSet();
        if(proposal.whitePass)passes.add(proposal.whitePass);
        passes.add(move);
      }
    }
    return {...result,message:result.ok ? proposal.reason : result.message};
  }
}
