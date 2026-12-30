import {checkedMarchCrossing,crossesMarchInterior,marchGateAt,marchGateOnBoard,marchRecaptureGate} from "./victory-march-interiors.js";
import {MARCH_CLOCK_RESET_HALFMOVES,marchHistoryRevision,marchOriginLookup,originalMarchSquare as originalSquare,quietQueenVisits} from "./victory-march-state.js";
import {liveMarchRegisters,safeSoloLanding} from "./victory-march-escort.js";
import {SparseGame,readHistoricalPosition} from "../chess/game.js";
import {appendPieceHistory,preparePieceHistoryForDecision} from "../chess/piece-origins.js";
import {firstAtLeast,onBoardSegment,queenAligned} from "../chess/board-geometry.js";
import {gameClockPawnPosition} from "../chess/clock-pawn.js";
import {findAttackOnWhiteKing} from "../chess/king-squares.js";
import {queenBends as bends} from "../strategy/black/queen-bends.js";
import {forkMarchGame,marchConfinementCheck,marchHistoryFailure,pendingMarchDefense} from "./victory-march-history.js";
import {whiteGuardianException} from "../strategy/white/white-guardian-exceptions.js";
import {whitePieceAttackers,whitePieceAttackersAfter} from "../strategy/white/white-mainline-continuation.js";
import {activateMarchWall,chooseMarchHole,chooseMarchHoles,chooseVictoryMarchRoute,returnedClockGate,marchTravellingSquares,marchTravelState,insideMarchPocket,marchWallSector,usesForbiddenMarchPipe,pipeCrossing,marchTransitComponent} from "./routes/victory-march-route.js";
import {opensTransitionRoof} from "./routes/victory-march-exterior.js";
import {choosePipeAssault} from "./routes/victory-march-lock.js";
import {reachableTransitionGoals,transitionWindow} from "./routes/transition-goals.js";
import {originalLockApproachLimits} from "./victory-march-confinement.js";
import {activeMarchHalt,nearestMarchHalt,marchDestination,firstMarchLockCapture,lockCaptureReason,finalClockContact,diagonalJunction} from "./routes/victory-march-destination.js";

const same = (a,b) => a && b && a[0]===b[0] && a[1]===b[1];
const distance = (a,b) => Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const aligned = (a,b) => !same(a,b) && queenAligned(a,b);
const translated = (origin,at) => [origin[0]+at[0],origin[1]+at[1]];
const pointBounds = ([x,y]) => ({minX:x,maxX:x,minY:y,maxY:y});
const stop = reason => ({ok:false,reason});
export {MARCH_CLOCK_RESET_HALFMOVES};
// A quiet White move at 98 lets Black complete 100 before White plays again.
const lastResetOpportunity = 98;

function originalLocation(game,start,piece) {
  let at=start;
  for(const move of game.history) {
    if(same(move.from,at) && move.piece===piece)at=move.to;
    else if(same(move.to,at) && move.captured===piece)return null;
  }
  return at;
}

function afterMove(game,move) {
  const after=new SparseGame(game.store);
  after.restore(game);
  after.applySparseMove(move.from,move.to,move.piece,move.captured);
  return after;
}

async function marchKingThreats(game,isCurrent,positions,lookup){
  const previous=positions?.get(game);
  if(previous && previous.version===game.positionVersion)return previous;
  const version=game.positionVersion, screens=new Set();
  const attack=await findAttackOnWhiteKing(game,isCurrent,screens,lookup);
  const result={version,screens,attack};
  if(isCurrent() && game.positionVersion===version)positions?.set(game,result);
  return result;
}

export async function marchKingsSafeAfter(game,move,isCurrent,positions,onUncovered,lookup){
  if(move.captured==="kingsB")return isCurrent();
  const {attack,screens}=await marchKingThreats(game,isCurrent,positions,lookup);
  // A move by another piece can uncover a new attack only by vacating
  // the first friendly blocker on a ray from a king. A capture keeps the
  // landing square occupied. Knights and pawns cannot gain distant attacks.
  if(!attack && move.piece!=="kingsW" && !screens.has(move.from.join()))return isCurrent();
  const after=afterMove(game,move);
  const threat=await findAttackOnWhiteKing(after,isCurrent);
  if(threat&&!attack&&isCurrent())onUncovered?.(threat);
  return !threat && isCurrent();
}

const transitionBounds=new WeakMap();
function transitionState(store,bounds,file) {
  const {states,ordered,left,right}=bounds;
  const previous=bounds.state;
  if(file===bounds.file || (ordered && previous && file>=previous[2] && file<previous[3]))return previous;
  let state;
  if(ordered) {
    let index=firstAtLeast(states,3,file);
    if(states[index]?.[3]===file)index++;
    if(states[index] && file>=states[index][2])state=states[index];
  } else {
    // Overlapping or reordered custom intervals retain the first authored match.
    state=states.find(s=>file>=s[2] && file<s[3]);
  }
  if(!state && states.length && left && file>=left[2]+store.templates[left[1]].width && file<right[2]){
    state=file<states[0][2]?states[0]:states.at(-1);
  }
  bounds.file=file;bounds.state=state;
  return state;
}

// State files and the space between the inner side-wall edges share the
// roof's inclusive rank. The exterior corners still require a partner.
export function transitionInterior(store,at) {
  let bounds=transitionBounds.get(store);
  if(!bounds){
    const walls=store.manifest.overview?.walls??[],states=store.manifest.states??[];
    const roof=walls.find(w=>w[0]==="h"),sides=walls.filter(w=>w[0]==="v").sort((a,b)=>a[2]-b[2]);
    const ordered=states.every((s,i)=>s[2]<s[3] && (!i || states[i-1][3]<=s[2]));
    bounds={roof,left:sides.length>=2?sides[0]:null,right:sides.at(-1),states,ordered};
    transitionBounds.set(store,bounds);
  }
  if(!bounds.roof || at[1]>bounds.roof[2])return false;
  const state=transitionState(store,bounds,at[0]);
  if(!state)return false;
  // The top caps' staggered pawn line is three ranks below the last
  // vertical port. It faces into the transition area. HALT also has a
  // sealed chamber and an entry file continuous with that area.
  if(at[1]>=state[5]-4)return true;
  const halt=nearestMarchHalt(store,at[0]);
  if(!halt)return false;
  const x=at[0]-halt[0],y=at[1]-halt[1];
  return (x===22 && y>=10 && y<=35) || x>=22 && x<=28 && y>=10 && y<=23;
}

function inPart(store,at,part) {
  if(!part)return false;
  const t=store.templates[part[1]];
  return at[0]>=part[2] && at[0]<part[2]+t.width && at[1]>=part[3] && at[1]<part[3]+t.height;
}

async function* freedClockPawns(game,march,isCurrent){
  const opened=[march.part,...(march.activations??[]).map(a=>a.part)],previous=[];
  const owns=(part,[x,y])=>part && game.store.templates[part[1]].pieceMap.get([x-part[2],y-part[3]].join())==="pawnsW";
  for(const [square,piece] of game.dynamic){
    if(piece!=="pawnsW")continue;
    const from=square.split(",").map(Number),origin=originalSquare(game,from,piece);
    if(!origin||same(from,origin))continue;
    if(owns(march.part,origin))yield from;
    else if(opened.some(part=>owns(part,origin)))previous.push(from);
  }
  yield* previous;
  // An opened wall also liberates stationary pawns. A newly available push
  // has an actual vacancy directly ahead that was occupied in the layout.
  for(const square of game.removed){
    if(!isCurrent())return;
    if(game.dynamic.has(square))continue;
    const to=square.split(",").map(Number),from=[to[0],to[1]-1];
    if(opened.some(part=>owns(part,from)) && !game.dynamic.has(from.join()) &&
        await game.pieceAt(...from)==="pawnsW" && await game.store.staticPieceAt(...to))yield from;
  }
}

const wallOwners=new WeakMap();
async function originalWall(store,from) {
  let owners=wallOwners.get(store);
  if(!owners){owners=new Map();wallOwners.set(store,owners);}
  const key=from.join();
  if(!owners.has(key)){
    const parts=await store.componentsFor(pointBounds(from));
    owners.set(key,parts.find(p=>store.templates[p[1]].pieceMap.get([from[0]-p[2],from[1]-p[3]].join())==="queensW"));
  }
  return owners.get(key);
}

async function physicalQueenDefenders(board,at) {
  const found = [];
  for(const ray of await board.slidingRayLimits(at,"queensB",{captureType:"queensW"}))if(ray.capture) {
    found.push(ray.blockerSquare);
  }
  return found;
}

async function newTransitOwner(game,from,march) {
  // A dynamic queen has already left her native square. Only the first
  // physical move of a native, non-state queen can activate a new crossing.
  if(!march?.part || game.dynamic.has(from.join()) || same(from,game.store.manifest.markers?.whiteQueenStart))return null;
  const part=await originalWall(game.store,from);
  if(!part)return null;
  const source=game.store.templates[part[1]].source;
  if(!marchTransitComponent(source))return null;
  const visited=march.activations??[march];
  if(visited.some(({part:p})=>p[1]===part[1] && p[2]===part[2] && p[3]===part[3]))return null;
  if(pipeCrossing(source) && !visited.some(({part:p})=>pipeCrossing(game.store.templates[p[1]].source)))return null;
  return source;
}

// An independently prescribed capture can require an untouched block queen.
// Among equally eligible queens prefer the one already available to the march.
export async function activatesMarchBlock(game,from,march) {
  const source=await newTransitOwner(game,from,march);
  return Boolean(source && !pipeCrossing(source));
}

async function interceptedTraveller(game,march,last,index,original) {
  if(transitionInterior(game.store,last.to))return false;
  const markers=game.store.manifest.markers;
  if(last.piece==="queensB"){
    const origin=original(last.from,"queensB",index);
    if(!markers?.registerQueens?.some(at=>same(at,origin)))return false;
  }else if(!["pawnsB","bishopsB"].includes(last.piece))return false;
  const queen=original(last.to,"queensW",index);
  if(!queen || same(queen,markers.whiteQueenStart))return false;
  if(marchTravelState(game,march,index,original).travellers.has(last.to.join()))return true;
  const part=await originalWall(game.store,queen);
  return Boolean(part && !inPart(game.store,last.to,part));
}

const exchanges=new WeakMap();

// A register capture can separate a pair which already travelled together.
// Record the two physical queens until they reunite or one of them falls.
async function registerCaptureEscort(game,march,index,original,after,separatedPairs,survivors) {
  const move=game.history[index];
  if(transitionInterior(after.store,move.to))return;
  const markers=after.store.manifest.markers,register=original(move.to,"queensB",index);
  if(!markers?.registerQueens?.some(at=>same(at,register)))return;
  const {travellers}=marchTravelState(game,march,index+1,original),capturer=travellers.get(move.to.join());
  if(!capturer){
    // An activated wall guardian can take a register outside her own block
    // without travelling through the pair's opening. She is free to stay.
    const origin=original(move.to,"queensW",index+1);
    if(origin&&!same(origin,markers.whiteQueenStart)){
      const part=await originalWall(after.store,origin);
      if(part&&!inPart(after.store,move.to,part))survivors.add(move.to.join());
    }
    return;
  }
  const before=new SparseGame(after.store);
  before.restore(readHistoricalPosition(move));
  const guards=(await physicalQueenDefenders(before,move.from)).filter(at=>
    !separatedPairs.some(pair=>pair.some(member=>same(at,member))));
  // A parked visitor often relies on a queen in the wall she just reached.
  // Her original travelling companion can be far away by the next exchange.
  const partner=guards.find(at=>travellers.get(at.join())?.releasePly===capturer.releasePly)??guards[0];
  if(!partner){survivors.add(move.to.join());return;}
  if(!await after.validatePattern("queensW",move.to,partner,"queensW"))separatedPairs.push([move.to,partner]);
}

async function survivingEscortGuards(game,march,index,target,original) {
  const after=new SparseGame(game.store);
  after.restore(readHistoricalPosition(game.history[index+1])??game);
  const escorts=marchTravelState(game,march,index+1,original).travellers;
  return (await physicalQueenDefenders(after,target)).some(p=>escorts.has(p.join()));
}

// Follow the surviving defender from the physical recapture through later
// moves until she is captured. Reconstruct the exception from physical
// history so the choice of guardian, manual matches and Undo behave alike.
export async function marchExchangeState(game,march,lookup) {
  const start=march?.activations?.[0]?.ply??march?.ply??game.history.length;
  const end=game.history.length,last=game.history[end-1],saved=exchanges.get(game);
  const revision=marchHistoryRevision(game),restore=game.historyRestoreVersion;
  const previous=saved?.start===start && saved.revision===revision && saved.restore===restore &&
    saved.length<=end && saved.last===game.history[saved.length-1]?saved:null;
  if(previous?.length===end)return previous;
  // A capture needs the intercepted piece just before the move and
  // the capturer just after. Read both from the same verified history.
  const original=lookup?.originBefore&&lookup.matches(game.history)?lookup.originBefore:marchOriginLookup(game,start);
  const survivors=new Set(previous?.survivors),pending=new Map(previous?.pending),lost=new Set(previous?.lost),
    recaptures=new Set(previous?.recaptures);
  let separatedPairs=previous?.separatedPairs??[],movedPawns=previous?.movedPawns??[];
  for(let i=previous?.length??start;i<end;i++) {
    const m=game.history[i];
    if(!m?.from || !m.to)continue;
    const from=m.from.join(),to=m.to.join(),wasSurvivor=survivors.delete(from),victim=survivors.delete(to);
    if(m.piece==="pawnsB")movedPawns=[m.to,...movedPawns.filter(at=>!same(at,m.from))];
    if(m.captured==="pawnsB" && movedPawns.length)movedPawns=movedPawns.filter(at=>!same(at,m.to));
    const attacked=pending.get(to);
    pending.delete(from);pending.delete(to);
    if(victim && m.captured==="queensW")lost.add(i);
    // Taking a lone recapturer ends that sortie. If she has rejoined an
    // escort, the other travelling queen can still take the second register.
    // A gate defender on the breach may need removing to free the wall pawn.
    if(m.captured==="queensW" && (!victim || m.piece!=="queensB" || await survivingEscortGuards(game,march,i,m.to,original)) &&
        await interceptedTraveller(game,march,m,i,original))pending.set(to,i);
    const recapture=attacked!==undefined && m.piece==="queensW" && m.captured===game.history[attacked].piece;
    if(recapture)recaptures.add(m);
    if(m.piece==="queensW" && (recapture || wasSurvivor))survivors.add(to);
    const queenTakesQueen=m.piece==="queensW" && m.captured==="queensB";
    if(separatedPairs.length || queenTakesQueen){
      const after=new SparseGame(game.store);
      after.restore(readHistoricalPosition(game.history[i+1])??game);
      const remaining=[];
      let movedInPair=false;
      for(const pair of separatedPairs){
        if(m.captured==="queensW" && pair.some(at=>same(at,m.to))){
          survivors.add(pair.find(at=>!same(at,m.to)).join());
          continue;
        }
        const moving=pair.some(at=>same(at,m.from));
        movedInPair||=moving;
        const next=moving?pair.map(at=>same(at,m.from)?m.to:at):pair;
        if(!await after.validatePattern("queensW",next[0],next[1],"queensW"))remaining.push(next);
      }
      if(queenTakesQueen && !movedInPair)await registerCaptureEscort(game,march,i,original,after,remaining,survivors);
      separatedPairs=remaining;
    }
  }
  const registers=liveMarchRegisters(game,previous);
  const state={start,length:end,last,revision,restore,survivors,pending,lost,recaptures,separatedPairs,registers,movedPawns};
  if(game.history.length===end && game.history[end-1]===last)exchanges.set(game,state);
  return state;
}

// Interceptions and gate replies use the exact projected history of each
// ply. Share the verified prefix but keep the boards and their checks separate.
function replyHistory(game,move,lookup,reply){
  const first=appendPieceHistory(game.history,move,lookup,true);
  return appendPieceHistory(first.history,reply,first.lookup,true);
}

async function invalidReply(board,move,state,invariants,confinement,isCurrent){
  const changed=[move.from,move.to],{history,lookup}=state;
  return await invariants.changedPositionViolation(board,changed,history,isCurrent,true,false,lookup)
    || await confinement(board,changed,history,isCurrent,{lookup});
}

async function protectedTravellers(game,move,march,invariants,isCurrent,travelling,localGate,confinement,lookup) {
  const registers=[];
  let takesRegister=false;
  for(const origin of game.store.manifest.markers?.registerQueens??[]) {
    const at=lookup?lookup.matchingPositionOf(origin,"queensB"):originalLocation(game,origin,"queensB");
    if(!at || await game.pieceAt(...at)!=="queensB")continue;
    if(same(at,move.to))takesRegister=move.captured==="queensB";
    else registers.push(at);
  }
  if(!registers.length)return true;
  if(await opensTransitionRoof(game,move))return false;
  const exchange=await marchExchangeState(game,march,lookup);
  const survivor=move.piece==="queensW" && exchange.survivors.has(move.from.join());
  if(survivor)travelling=true;
  const attack=exchange.pending.get(move.to.join());
  const recapturing=move.piece==="queensW" && attack!==undefined && move.captured===game.history[attack].piece;
  // Track the live identity even when a manual move matched a proposal and
  // carries no strategy annotation. Check both ends of the formation after
  // the move. A new component's activation cannot remove this obligation.
  const travellers=new Map();
  if(march?.part)for(const at of marchTravellingSquares(game,march)){
    if(same(at,move.from))travelling=true;
    else if(!transitionInterior(game.store,at))travellers.set(at.join(),at);
  }
  for(const [key,piece] of game.dynamic) {
    if(piece!=="queensW")continue;
    const at=key.split(",").map(Number);
    if(same(at,move.from) || transitionInterior(game.store,at))continue;
    const origin=lookup?lookup.originAt(at,piece):originalSquare(game,at,piece);
    if(!origin || same(origin,game.store.manifest.markers?.whiteQueenStart))continue;
    const part=await originalWall(game.store,origin);
    if(part && !inPart(game.store,at,part))travellers.set(key,at);
  }
  if(move.piece==="queensW" && !transitionInterior(game.store,move.to)) {
    const origin=lookup?lookup.originAt(move.from,move.piece):originalSquare(game,move.from,move.piece);
    if(origin && !same(origin,game.store.manifest.markers?.whiteQueenStart)) {
      const part=await originalWall(game.store,origin);
      if(travelling || part && !inPart(game.store,move.to,part))travellers.set(move.to.join(),move.to);
    }
  }
  for(const at of exchange.survivors)travellers.delete(at);
  // A survivor may have rejoined a replacement escort. If her new landing
  // is unsafe alone, it must pass the complete ordinary pair check below.
  if(recapturing || survivor && await safeSoloLanding(game,move,exchange,localGate))travellers.delete(move.to.join());
  if(!travellers.size)return true;
  const after=afterMove(game,move);
  // When two sorties split in separate exchanges, restoring the first guard
  // can leave the second pair waiting for one more White turn.
  const movingPair=exchange.separatedPairs.find(pair=>pair.some(at=>same(at,move.from)));
  const rejoining=movingPair && await after.validatePattern("queensW",move.to,movingPair.find(at=>!same(at,move.from)),"queensW");
  for(const at of travellers.values()) {
    if(!isCurrent())return false;
    const defenders=takesRegister?[]:await physicalQueenDefenders(after,at);
    if(!takesRegister && !defenders.length){
      // A compulsory local capture may intervene before the pair reunites.
      if(!move.captured && !rejoining || !exchange.separatedPairs.some(pair=>
        pair.some(member=>same(member,at) || same(member,move.from)&&same(at,move.to))))return false;
      const attacks=await whitePieceAttackers(after,at,"queensW");
      if(attacks.some(a=>a.piece!=="queensB" || !registers.some(r=>same(r,a.from))))return false;
    }
    // If Black has an actual interception now, verify a physically legal
    // recapture with the exposure, immobility and pawn-blocker rules intact.
    for(const from of registers)if(aligned(from,at) && await after.validatePattern("queensB",from,at,"queensW")) {
      const interception={from,to:at,piece:"queensB",captured:"queensW"};
      const replyBoard=afterMove(after,interception),state=replyHistory(game,move,lookup,interception);
      if(await invalidReply(replyBoard,interception,state,invariants,confinement,isCurrent))return false;
      // An allowed register capture can temporarily break the queen guard.
      // The actual Black reply still has to preserve construction safety.
      if(!defenders.length)continue;
      let canRecapture=false;
      for(const defender of defenders) {
        const reply={from:defender,to:at,piece:"queensW",captured:"queensB"};
        const owner=await newTransitOwner(replyBoard,defender,march);
        if(owner && pipeCrossing(owner) || crossesMarchInterior(game.store,defender,at,localGate) || await usesForbiddenMarchPipe(replyBoard,defender,at) ||
            registers.length>1 && await opensTransitionRoof(replyBoard,reply))continue;
        if(await invariants.captureViolation(replyBoard,reply,state.history,{isCurrent,lookup:state.lookup}))continue;
        const post=afterMove(replyBoard,reply);
        if(registers.length>1) {
          let supported=true;
          for(const traveller of travellers.values()) {
            if(!same(traveller,defender) && !same(traveller,at) && !(await physicalQueenDefenders(post,traveller)).length){supported=false;break;}
          }
          if(!supported)continue;
        }
        const recaptured=appendPieceHistory(state.history,reply,state.lookup,true);
        if(!await invalidReply(post,reply,recaptured,invariants,confinement,isCurrent)){
          canRecapture=true;break;
        }
      }
      if(!canRecapture)return false;
    }
  }
  return true;
}

// The state queen keeps her gate-bishop capture after a native queen moves.
// The eight first occupants include every bishop she could physically take.
export async function marchStateQueenBishopCapture(game,from,{invariants,isCurrent,lookup},accept,defense,threats) {
  if(defense&&(defense.piece!=="bishopsB"||!aligned(from,defense.target)))return null;
  if(await game.pieceAt(...from)!=="queensW")return null;
  const targets=defense?[defense.target]:(await game.slidingRayLimits(from,"queensW",{captureType:"bishopsB"}))
    .filter(ray=>ray.capture).map(ray=>ray.blockerSquare);
  for(const to of targets){
    if(!isCurrent())return null;
    if(!await invariants.mobileGateBishop(to,game.history,lookup))continue;
    const move={ok:true,from:[...from],to,piece:"queensW",captured:"bishopsB",actorOrigin:[...game.store.manifest.markers.whiteQueenStart],
      role:"gate-bishop-capture",reason:"Capture the original mobile gate bishop with the state queen before continuing the march."};
    if(await accept(move))return move;
    if(threats && from[0]!==to[0] && from[1]!==to[1])threats.push(to);
  }
  return null;
}

// A guardian may start a different wall before the state queen completes
// her local release. A defended bishop can return to take her on the
// breached square and then escape. Keep the queen on her approach ray
// where she can take the bishop AFTER it leaves its defender.
async function guardBreach(game,march,from,bishops,{accept,clockGuardReply,invariants,isCurrent,checkpoint}) {
  const entry=game.history.findLast(m=>same(m.to,from));
  if(entry?.piece!=="queensW" || entry.captured!=="pawnsB" || !entry.from || !clockGuardReply)return null;
  let needsGuard=false;
  for(const bishop of bishops){
    const threat=forkMarchGame(game);
    invariants.inheritCheckedHistory(game,threat);
    threat.turn="B";
    if(!(await threat.move(bishop,from,{isCurrent})).ok)continue;
    const failure=await marchHistoryFailure(threat,march,isCurrent,invariants,checkpoint);
    if(!isCurrent())return null;
    if(failure||pendingMarchDefense(threat)&&!await clockGuardReply(threat,from)){
      needsGuard=true;
      break;
    }
  }
  if(!needsGuard)return null;
  const dx=Math.sign(entry.from[0]-from[0]),dy=Math.sign(entry.from[1]-from[1]);
  // The original take may be long. Only consider the finite pocket
  // containing the breach, never a scan back down a remote file.
  const parts=(await game.store.componentsFor(pointBounds(from))).filter(p=>inPart(game.store,from,p));
  // A critical pawn may belong to a different interior from the state
  // queen's approach square. On the way back only the approach pocket
  // is needed. The departure itself is excluded from the segment test.
  const gateAt=at=>parts.filter(p=>inPart(game.store,at,p)).map(p=>
    marchGateAt(game.store.templates[p[1]],p,at[0]-p[2],at[1]-p[3])).find(Boolean);
  const localGate=gateAt(entry.from)??gateAt(from);
  const limit=Math.min(distance(entry.from,from),Math.max(0,...parts.map(([,id])=>{
    const t=game.store.templates[id];return Math.max(t.width,t.height);
  })));
  for(let n=1;n<=limit && isCurrent();n++){
    const to=[from[0]+n*dx,from[1]+n*dy];
    if(await game.pieceAt(...to))break;
    const move={from,to,piece:"queensW",captured:null};
    if(!parts.some(p=>inPart(game.store,to,p)))break;
    if((await whitePieceAttackersAfter(game,move)).length || !await accept(move,{localGate}))continue;
    let safe=true;
    for(const bishop of bishops){
      const branch=forkMarchGame(game);
      invariants.inheritCheckedHistory(game,branch);
      if(!(await branch.move(from,to,{isCurrent})).ok){safe=false;break;}
      if(!await branch.validatePattern("bishopsB",bishop,from,null))continue;
      if(!(await branch.move(bishop,from,{isCurrent})).ok ||
          await marchHistoryFailure(branch,march,isCurrent,invariants,checkpoint) ||
          !await clockGuardReply(branch,from,to)){safe=false;break;}
    }
    if(safe && isCurrent())return {ok:true,...move,role:"victory-march",marchStage:"guard-breach",
      reason:"Keep the state queen in reach of the breached square so she can take the returning gate bishop."};
  }
  return null;
}

export async function marchMoveAllowed(game,move,march,{invariants,isCurrent=()=>true,checkpoint,travelling=false,prescribedCapture=false,localGate=null,kingPositions,blockedTravellers,lookup,decision}={}) {
  if(!isCurrent() || !move?.from || !move.to || !move.piece?.endsWith("W"))return false;
  const captured=await game.pieceAt(...move.to);
  if(await game.pieceAt(...move.from)!==move.piece || (move.captured??null)!==captured || captured?.endsWith("W")
    || !await game.validatePattern(move.piece,move.from,move.to,captured))return false;
  if(captured==="kingsB")return isCurrent();
  if(prescribedCapture && captured && !localGate)localGate=marchRecaptureGate(game,move.to,march);
  if(!captured && move.piece!=="pawnsW" && game.halfmoves>=lastResetOpportunity)return false;
  let pin,pinKey;
  const checkPin=blockedTravellers&&travelling&&move.piece==="queensW";
  if(!await marchKingsSafeAfter(game,move,isCurrent,kingPositions,checkPin?attack=>{pin=attack;}:undefined,lookup)){
    if(!pin)return false;
    pinKey=[move.from,pin.from,pin.to].join(">");
    if(blockedTravellers.has(pinKey))return false;
  }
  if(move.piece==="queensW") {
    const pocket=march?.part && marchTravelState(game,march).guardians.get(move.from.join());
    if(pocket && !insideMarchPocket(game.store,pocket,move.to)){
      travelling=true;
      localGate??=pocket;
    }
    if(await usesForbiddenMarchPipe(game,move.from,move.to))return false;
    // A required capture by a local guardian may originate at the gate.
    // A queen physically travelling between walls must keep her whole ray
    // outside those chambers, including during a register interception.
    const travellingCapture=!prescribedCapture || travelling ||
      march?.part && marchTravellingSquares(game,march).some(p=>same(p,move.from));
    if(travellingCapture && await checkedMarchCrossing(game.store,move.from,move.to,localGate,checkpoint,isCurrent))return false;
    if(!isCurrent())return false;
    const owner=await newTransitOwner(game,move.from,march);
    if(owner && (pipeCrossing(owner) || !captured || !prescribedCapture))return false;
  }
  if(await invariants.staticCaptureRestriction(move.to))return false;
  // A projected route can contain several additional physical plies. Index
  // that board's own history before checking each live traveller and register.
  if(!lookup?.matches(game.history)){
    lookup=await preparePieceHistoryForDecision(game.history,isCurrent,checkpoint);
    if(!isCurrent())return false;
  }
  if(move.piece==="pawnsW" && !captured) {
    const origin=lookup?lookup.originAt(move.from,move.piece):originalSquare(game,move.from,move.piece);
    if(origin)for(const p of await game.store.componentsFor(pointBounds(origin))) {
      if(whiteGuardianException(game.store.templates[p[1]].source,[origin[0]-p[2],origin[1]-p[3]],move.piece))return false;
    }
  }
  const confinement=marchConfinementCheck(invariants,{checkpoint});
  if(!(await invariants.inspect(game,{move,isCurrent,afterCandidate:confinement,lookup,decision})).ok)return false;
  if(await invariants.newlyEnabledPawnViolation(game,move,{isCurrent,afterCandidate:confinement,lookup}))return false;
  if(localGate && move.piece==="queensW"){
    // An immediate capture on the gate pawn can clear another Black
    // actor's ray. White's following recapture would be one ply too late.
    for(const reply of await whitePieceAttackersAfter(game,move)){
      if(!["pawnsB","bishopsB"].includes(reply.piece))continue;
      const after=afterMove(afterMove(game,move),reply),state=replyHistory(game,move,lookup,reply);
      if(await invalidReply(after,reply,state,invariants,confinement,isCurrent))return false;
    }
  }
  if(!await protectedTravellers(game,move,march,invariants,isCurrent,travelling,localGate,confinement,lookup)||!isCurrent())return false;
  // Retain a travelling queen's first otherwise admissible route step.
  // This candidate still fails. Other programmed progress takes priority.
  if(pin){
    blockedTravellers.set(pinKey,{move,attack:pin,context:{travelling,localGate,prescribedCapture}});
    return false;
  }
  return true;
}

function transitionGoals(store,chamber) {
  const overview=store.manifest.overview?.components??[];
  const {locks:placements}=marchDestination(store);
  if(!chamber) {
    if(!placements.length)return null;
    const goals=placements.flatMap(origin=>[3,5].map(x=>({to:translated(origin,[x,4]),stage:"bishop-lock",
      reason:"Capture a sixth-rank pawn on the flank of a transition bishop lock."})));
    return {goals,locks:placements,halt:null};
  }
  const file=chamber[0]+22;
  const locks=[...placements]
    .sort((a,b)=>Math.abs(a[0]+4-file)-Math.abs(b[0]+4-file));
  const clock=overview.find(([id,x,y])=>x+4===file&&y>=chamber[1]&&
    store.templates[id].source.startsWith("transitions/fifty_move_rule_gate"));
  const clockOrigin=clock?.slice(1,3);
  const clockLock=clock&&placements.find(([x,y])=>x===clock[1]&&y===clock[2]+store.templates[clock[0]].height);
  const goals=[];
  const add=(origin,at,stage,reason)=>goals.push({to:translated(origin,at),stage,reason});
  for(const [at,reason] of [[[25,15],"Enter the king’s file in HALT."],[[24,16],"Take the lowest HALT pawn to open the king’s file."],[[22,16],"Descend into the HALT chamber."]])
    add(chamber,at,"halt",reason);
  if(clock)for(const at of [[4,14],[18,14],[22,14],[22,26],[4,26]])
    add(clockOrigin,at,"halt-clock-gate","Cross the gate below the HALT bishop lock.");
  for(const lock of locks) {
    const direction=Math.sign(file-lock[0]-4);
    if(!direction)add(lock,[4,3],"halt-lock","Enter the HALT pipe below the lock’s pawn line.");
    for(const x of (direction<0?[3,5]:direction>0?[5,3]:[3,5]))
      add(lock,[x,4],"bishop-lock","Break through the designated sixth-rank pawn line of the bishop lock.");
    add(lock,[4,4],"bishop-lock","Reach the sixth rank in the bishop lock.");
  }
  return {goals,halt:chamber,locks,clock:clockOrigin,clockLock};
}

const goalCache=new WeakMap();

function marchGoals(store,march) {
  const target=activeMarchHalt(store,march),key=target??store;
  if(!goalCache.has(key))goalCache.set(key,transitionGoals(store,target));
  return goalCache.get(key);
}
function transitionQueens(game,march,lookup) {
  const queens=[];
  const belongs=(origin,sector)=>{
    if(!origin || same(origin,game.store.manifest.markers?.whiteQueenStart) || !inPart(game.store,origin,march.part))return false;
    const template=game.store.templates[march.part[1]],local=[origin[0]-march.part[2],origin[1]-march.part[3]];
    return template.pieceMap.get(local.join())==="queensW" && (!sector || marchWallSector(template,local)===sector);
  };
  const owns=(at,history,sector,trail=lookup)=>belongs(
    trail?.matches(history)?trail.originAt(at,"queensW"):originalSquare({history},at,"queensW"),sector);
  const ownsBefore=(at,index)=>belongs(lookup?.originBefore&&lookup.matches(game.history)
    ?lookup.originBefore(at,"queensW",index):originalSquare(game,at,"queensW",index));
  for(const [key,piece] of game.dynamic)if(piece==="queensW") {
    const at=key.split(",").map(Number);
    if(!transitionInterior(game.store,at) && !(inPart(game.store,at,march.part)
      && /^(transitions\/|state_caps\/halt_state_top)/.test(game.store.templates[march.part[1]].source)))continue;
    if(owns(at,game.history))queens.push(at);
  }
  return {actors:queens,owns,ownsBefore};
}

async function transitionMarch(game,march,accept,isCurrent,active,invariants,checkpoint,acceptOn,clockGuardReply,lookup) {
  const queens=active.actors;
  // A remote compulsory capture can change the latest activation while an
  // earlier queen is still advancing through the breached HALT clock.
  if(!queens.length&&!(march.activations??[march]).some(a=>game.store.templates[a.part[1]].source.startsWith("transitions/")))return null;
  const layout=marchGoals(game.store,march);
  if(!layout)return null;
  const revisits=quietQueenVisits(game.history,march.ply);
  const ready=async(from,goal,via=null,board=game,trail=lookup)=>{
    const to=via??goal.to;
    if(!aligned(from,to)|| revisits(from,to) && goal.stage!=="assemble-lock" || !isCurrent())return null;
    const captured=await board.pieceAt(...to);
    if(captured?.endsWith("W") || via && captured || !await board.validatePattern("queensW",from,to,captured))return null;
    const move={from,to,piece:"queensW",captured};
    // The lone queen fighting across a lock cannot offer herself to Black.
    if(captured!=="kingsB" && (await whitePieceAttackersAfter(board,move)).length)return null;
    const context={travelling:true,inTransition:true,lookup:trail};
    if(!await (board===game?accept(move,context):acceptOn(board,move,context)))return null;
    return {ok:true,move,stage:goal.stage,reason:via?"Align the queen with her next transition waypoint.":goal.reason,travelling:true,inTransition:true};
  };
  const source=game.store.templates[march.part[1]].source;
  const clock=layout.clock, halt=layout.halt;
  if(source==="transitions/crossing.txt"){
    const {coverCrossingRook}=await import("./routes/victory-march-crossing.js");
    const cover=await coverCrossingRook(game,march,active,{accept,isCurrent,lookup});
    if(cover)return cover;
  }
  const contact=finalClockContact(game,march,layout,lookup);
  if(contact){
    const {finalHaltClockMarch}=await import("./clock/victory-march-halt-clock.js");
    const route=await finalHaltClockMarch(game,march,active,contact,{accept,isCurrent,invariants,checkpoint,acceptOn,clockGuardReply,lookup});
    if(route)return route;
  }
  if(!queens.length)return null;
  if(source.startsWith("transitions/fifty_move_rule_gate")){
    const {firstClockExit}=await import("./clock/victory-march-clock-exit.js");
    const exit=await firstClockExit(game,march,active,layout,{accept,ready,isCurrent,inside:transitionInterior,invariants,checkpoint,acceptOn,lookup});
    if(exit)return exit;
  }
  const locally=(from,origin)=>[from[0]-origin[0],from[1]-origin[1]];
  const options={accept,isCurrent,inTransition:true};
  for(const goal of layout.goals){
    if(goal.stage!=="halt")break;
    for(const from of queens){const direct=await ready(from,goal);if(direct)return direct;}
  }
  // In a fifty-move position the extra gate occupies the file below
  // the lock. Its central wall has a horizontal pawn immediately above
  // the outgoing file. A second entry uses the upper face of HALT itself.
  if(source.startsWith("transitions/") && march.activations?.length) {
    const {finishTransitionGate}=await import("./routes/victory-march-transition-wall.js");
    const pending=await finishTransitionGate(game,march,active,accept,isCurrent);
    if(pending)return pending;
  }
  if(source==="transitions/crossing.txt" || diagonalJunction(source)){
    const {continueDiagonalGate}=await import("./routes/victory-march-transition-wall.js");
    const landed=await continueDiagonalGate(game,march,active,layout,{acceptOn,isCurrent,lookup,
      inside:transitionInterior,invariants,checkpoint,guardReply:clockGuardReply});
    if(landed)return landed;
  }
  const inClockWall=clock && source.startsWith("transitions/fifty_move_rule_gate")
    && same(march.part.slice(2,4),clock);
  const inHaltWall=source==="state_caps/halt_state_top.txt";
  if(inClockWall||inHaltWall) {
    const holes=inClockWall?[[4,15]]:[[25,24],[27,24],[24,24],[26,24],[28,24]];
    const origin=inClockWall?clock:halt;
    for(const h of holes) {
      const hole=translated(origin,h);
      if(game.history.slice(march.ply+1).some(m=>m.piece==="pawnsW"&&same(m.from,hole)&&same(m.to,[hole[0],hole[1]+1]))) {
        for(const dx of [-1,1]) {
          const from=[hole[0]+dx,hole[1]+1];
          if(await game.pieceAt(...from)!=="queensW")continue;
          for(const n of [2,1]) {
            const to=[from[0]-n*dx,from[1]-n];
            const move=await ready(from,{to,stage:"halt-wall",reason:"Bring the newly freed wall queen into the HALT approach."});
            if(move)return move;
          }
        }
        break;
      }
      const next=await chooseMarchHole(game,march,hole,options);
      if(next?.ok)return next;
    }
  }
  const breach=[];
  if(clock && !inHaltWall) {
    if(queens.some(at=>{const [x,y]=locally(at,clock);return x>=4 && x<=13 && y>=20 && y<=29;})) {
      // The sloping stack protects the foot pawn. Remove it from its
      // undefended upper end, so each subsequent capture is safe.
      for(const q of [[5,21],[6,22],[7,23]])breach.push({origin:clock,at:q,foot:[5,21]});
    }
    if(inClockWall) {
      const cap=game.store.templates.find(t=>t.source==="state_caps/halt_state_top.txt");
      // A visit further along the same roof still has to leave enough
      // shuffles to bring its vacancy back over the king's chamber.
      for(let x=25;x<=Math.min(cap.width-1,61);x+=2)breach.push({origin:halt,at:[x,32],foot:[x,32]});
    }
  }
  for(const {origin,at,foot} of breach) {
    const target=translated(origin,at);
    if(same(at,foot)) {
      const parts=await game.store.componentsFor(pointBounds(target));
      const part=parts.find(p=>same(p.slice(2,4),origin) &&
        /fifty_move_rule_gate|halt_state_top/.test(game.store.templates[p[1]].source));
      if(!part)continue;
      if(await game.pieceAt(...target)!=="pawnsB" &&
          !game.history.slice(march.ply+1).some(m=>same(m.to,target)&&m.captured==="pawnsB"))continue;
      const safe=async(move,context)=>{
        if(move.piece==="queensW" && (await whitePieceAttackersAfter(game,move)).length)return false;
        return accept(move,context);
      };
      const next=await activateMarchWall(game,part,target,queens,{...options,accept:safe});
      if(next?.ok)return next;
    }
    if(await game.pieceAt(...target)!=="pawnsB")continue;
    const goal={to:target,stage:"halt-wall",reason:"Capture the pawn that blocks the entry to the next HALT wall."};
    for(const from of queens){const next=await ready(from,goal);if(next)return next;}
    for(const from of queens)for(const bend of bends(from,target)) {
      if(!transitionInterior(game.store,bend) || await game.pieceAt(...bend) || revisits(from,bend))continue;
      if(await game.validatePattern("queensW",bend,target,"pawnsB")) {
        // Also check the planned landing on the current board. A defended
        // foot pawn must wait until the upper members have been removed.
        const landing={from:bend,to:target,piece:"queensW",captured:"pawnsB"};
        if((await whitePieceAttackersAfter(game,landing)).length)continue;
        const next=await ready(from,goal,bend);if(next)return next;
      }
    }
  }
  // Prefer the furthest reachable manuscript waypoint. Try a two-leg route
  // only through an empty square inside the transition enclosure. Never
  // infer the legality of the second leg from an unplayed capture.
  // Large assemblies can have thousands of lock waypoints. A queen still
  // enclosed by her native wall has the same eight first-leg limits for all
  // of them. Reject unreachable bends before inspecting their distant legs.
  const firstLegs=new Map();
  if(layout.goals.length>32){
    for(const from of queens){
      if(!isCurrent())return null;
      const rays=await game.slidingRayLimits(from,"queensW");
      firstLegs.set(from,rays);
    }
  }
  const candidates=await reachableTransitionGoals(game,layout.goals,firstLegs,originalLockApproachLimits(game.store));
  const goals=layout.halt?candidates:[...candidates].sort((a,b)=>
    Math.min(...queens.map(from=>distance(from,a.to)))-Math.min(...queens.map(from=>distance(from,b.to))));
  if(!layout.halt)for(const goal of goals) {
    if(await game.pieceAt(...goal.to)!=="pawnsB")continue;
    for(const from of queens){const direct=await ready(from,goal);if(direct)return direct;}
  }
  function reachable(from,to){
    const rays=firstLegs.get(from),length=distance(from,to);
    if(!rays||!Number.isSafeInteger(length))return true;
    const dx=Math.sign(to[0]-from[0]),dy=Math.sign(to[1]-from[1]);
    return rays.some(ray=>dx===ray.dx&&dy===ray.dy&&length<=ray.distance);
  }
  // Many lock pawns lie beyond the same bend. Its first physical blocker
  // obstructs every farther goal on that ray until this decision ends.
  const secondLegBlockers=layout.goals.length>32 && game.store.firstOccupiedOnSegment
    && game.validatePattern===SparseGame.prototype.validatePattern ? new Map() : null;
  async function clearSecondLeg(at,to,target,from){
    if(secondLegBlockers){
      const dx=Math.sign(to[0]-at[0]),dy=Math.sign(to[1]-at[1]);
      const key=`${at[0]},${at[1]}:${dx},${dy}`,axis=dx?0:1;
      const known=secondLegBlockers.get(key);
      if(known!==undefined){
        // Adjacent remote goals can have the same rounded distance from the bend.
        if((dx||dy)>0 ? to[axis]>known : to[axis]<known)return false;
      }else{
        // An open diagonal can reach thousands of remote bends, each aimed
        // back at a different sealed lock. Either of the last two squares
        // on this long leg can rule it out before loading the middle.
        if(distance(from,at)>512 && distance(at,to)>512 &&
            (await game.pieceAt(to[0]-dx,to[1]-dy) || await game.pieceAt(to[0]-2*dx,to[1]-2*dy)))return false;
        const hit=await game.store.firstOccupiedOnSegment(at,to,game.removed,game.dynamic);
        if(hit){
          const coordinate=axis===0?hit.x:hit.y;
          if(Number.isSafeInteger(coordinate))secondLegBlockers.set(key,coordinate);
          return false;
        }
        if(target)secondLegBlockers.set(key,to[axis]);
      }
    }
    return game.validatePattern("queensW",at,to,target);
  }
  // Give the selected HALT lock its normal direct and one-bend approaches
  // first. On a tall roof, a sideways step can expose a clear file to that
  // lock even when it lies beyond the bounded local path search.
  const roof=game.store.manifest.overview?.walls?.find(w=>w[0]==="h");
  const roofLock=roof && march.part[1]===roof[1] && march.part[3]===roof[2] && layout.halt &&
    (layout.clockLock??(layout.locks[0]?.[0]+4===layout.halt[0]+22 && layout.locks[0]));
  const roofTemplate=roofLock && game.store.templates[march.part[1]];
  const roofActors=roofLock && queens.filter(at=>at[1]===roof[2] && at[1]-roofLock[1]-4>transitionWindow(roofTemplate).span);
  let pendingRoof=roofActors?.length;
  const descend=async()=>{
    const {descendFromRoof}=await import("./routes/victory-march-transition-path.js");
    return descendFromRoof(game,roofActors,roofLock,roofTemplate.width,{ready,inside:transitionInterior,acceptOn,isCurrent,checkpoint,lookup});
  };
  const approach=async(from,goal,reply)=>{
    if(layout.halt && goal.stage==="bishop-lock" && Math.abs(goal.to[0]-halt[0]-22)>Math.abs(from[0]-halt[0]-22)+2){
      const {forwardLockPath}=await import("./routes/victory-march-transition-path.js");
      const forward=await forwardLockPath(game,march,from,layout,ready,isCurrent,transitionInterior,invariants,checkpoint,acceptOn,lookup);
      if(forward || !isCurrent())return forward;
    }
    return reply;
  };
  for(const goal of goals) {
    if(!isCurrent())return null;
    if(pendingRoof && goal.stage==="bishop-lock" && Math.abs(goal.to[0]-roofLock[0]-4)>1){
      pendingRoof=false;
      const route=await descend();
      if(route||!isCurrent())return route;
    }
    const target=await game.pieceAt(...goal.to);
    if((!layout.halt || goal.stage==="bishop-lock") && target!=="pawnsB")continue;
    if(target==="queensW")continue;
    for(const from of queens){const direct=await ready(from,goal);if(direct)return approach(from,goal,direct);}
    for(const from of queens)for(const at of bends(from,goal.to,firstLegs.has(from)?at=>reachable(from,at):null)) {
      if(!transitionInterior(game.store,at) || revisits(from,at) || await game.pieceAt(...at))continue;
      if(!await clearSecondLeg(at,goal.to,target,from))continue;
      const reply=await ready(from,goal,at);if(reply)return approach(from,goal,reply);
    }
  }
  if(pendingRoof){
    const route=await descend();
    if(route||!isCurrent())return route;
  }
  active.revisits=revisits;
  const {transitionDetour}=await import("./routes/victory-march-transition-path.js");
  const detour=await transitionDetour(game,march,active,layout,ready,isCurrent,transitionInterior,accept,invariants,checkpoint,acceptOn,null,lookup);
  if(detour||!isCurrent())return detour;
  const {approachTransitionGate,resumeTransitionDiagonal,distantTransitionFace}=await import("./routes/victory-march-transition-wall.js");
  const nearby=await approachTransitionGate(game,march,active,layout,ready,isCurrent,transitionInterior,accept,invariants,checkpoint,acceptOn,lookup);
  if(nearby || !isCurrent() || !diagonalJunction(source))return nearby;
  // A compulsory capture can enter a pocket before the other natives
  // finish moving the wall vacancy. Let them use that opening first.
  const {travellers}=marchTravelState(game,march);
  if(![...travellers.values()].some(t=>t.releasePly===march.ply&&t.wallExit))return null;
  // An open floor can face a sealed triangle of diagonal pipes. Use an
  // actual exit through the junction before opening another floor square.
  const diagonal=await resumeTransitionDiagonal(game,march,active,layout,{accept,acceptOn,inside:transitionInterior,isCurrent,invariants,checkpoint,lookup});
  return diagonal??distantTransitionFace(game,march,active,firstLegs,ready,isCurrent,transitionInterior,acceptOn,lookup);
}

async function evadeMarchKingAttack(game,attack,accept,isCurrent){
  const from=attack.to,steps=[];
  for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
    if(!dx&&!dy)continue;
    const to=[from[0]+dx,from[1]+dy];
    if(!to.every(Number.isSafeInteger))continue;
    const captured=await game.pieceAt(...to);
    if(!captured?.endsWith("W"))steps.push({from,to,piece:"kingsW",captured});
  }
  // Keep register priority among safe evasions, then remove the attacker.
  const registers=liveMarchRegisters(game);
  const register=m=>m.captured==="queensB"&&registers?.has(m.to.join());
  steps.sort((a,b)=>Number(Boolean(register(b)))-Number(Boolean(register(a))) ||
    Number(same(b.to,attack.from))-Number(same(a.to,attack.from)) ||
    Number(Boolean(b.captured))-Number(Boolean(a.captured)));
  for(const move of steps){
    if(!isCurrent())return null;
    if(await accept(move))return {ok:true,...move,role:"victory-march",marchStage:"king-evasion",
      reason:"Move the attacked White king to a safe square."};
  }
  return null;
}

// A restored branch has its own invalidation counters. Its first exchange
// update copies each set and applies only the new plies.
function inheritExchange(board,prior){
  if(!exchanges.has(board))exchanges.set(board,{...prior,
    revision:marchHistoryRevision(board),restore:board.historyRestoreVersion});
}

export async function proposeVictoryMarch(game,march,{invariants,isCurrent=()=>true,checkpoint,clockGuardReply,quietContinuation,kingPositions=new WeakMap(),lookup,decision,stateQueen,bishopThreats}={}) {
  if(!march?.part)return stop("The released queen has no recorded construction component.");
  const destination=marchDestination(game.store);
  if(!destination.halts.length && !destination.locks.length)return stop("This machine has no transition bishop lock for the march to reach.");
  const milestone=firstMarchLockCapture(game,march);
  if(milestone)return {ok:false,marchMilestone:milestone,reason:lockCaptureReason(milestone)};
  const acceptOn=async(board,move,context={},blockedTravellers)=>{
    if(checkpoint)await checkpoint();
    if(!isCurrent())return false;
    const continuation=board!==game && context?.followPath && invariants.pathContinuation?.(game,decision,board,context.lookup);
    if(board!==game&&(continuation||invariants.inheritCheckedHistory(game,board))){
      const prior=exchanges.get(game);
      if(prior&&prior.restore===game.historyRestoreVersion&&prior.revision===marchHistoryRevision(game))inheritExchange(board,prior);
    }
    return marchMoveAllowed(board,move,march,{...context,invariants,isCurrent,checkpoint,kingPositions,blockedTravellers,
      lookup:board===game?lookup:context?.lookup,decision:board===game?decision:continuation});
  };
  const accept=(move,context)=>acceptOn(game,move,context);
  const options={accept,acceptOn,invariants,isCurrent,checkpoint,clockGuardReply,lookup};
  async function progress(board){
    const pins=new Map();
    const check=(position,move,context)=>acceptOn(position,move,context,position===board?pins:undefined);
    const acceptHere=(move,context)=>check(board,move,context);
    const blocksSoloRoute=async(position,from,target)=>{
      for(const {move,attack} of pins.values()){
        if(!same(move.from,from)||same(attack.from,target)||distance(from,attack.to)!==1||
            attack.from[0]-from[0]!==from[0]-attack.to[0]||attack.from[1]-from[1]!==from[1]-attack.to[1])continue;
        // A clearance can change any of the three squares on its projected
        // board. The physical pin must still exist there to rule out a route.
        if(position===board||await position.pieceAt(...from)==="queensW"&&
            await position.pieceAt(...attack.to)==="kingsW"&&await position.pieceAt(...attack.from)===attack.piece)return true;
      }
      return false;
    };
    const guard=bishopThreats?.length && await guardBreach(board,march,stateQueen,bishopThreats,{...options,accept:acceptHere});
    let proposal=guard||await chooseMarchProgress(board,march,{...options,accept:acceptHere,acceptOn:check,blocksSoloRoute});
    if(!proposal.ok && isCurrent()){
      const {attack}=await marchKingThreats(board,isCurrent,kingPositions);
      if(attack)proposal=await evadeMarchKingAttack(board,attack,acceptHere,isCurrent)??proposal;
      else if(pins.size){
        const {freePinnedTraveller}=await import("./routes/victory-march-pin.js");
        proposal=await freePinnedTraveller(board,pins.values(),{acceptOn,isCurrent})??proposal;
      }
    }
    return proposal;
  }
  const deadline=game.halfmoves>=lastResetOpportunity;
  // At the deadline, identify the ordinary move before ruling out quiet
  // routes. Otherwise a long exterior march can try every square along
  // the walls before noticing that the outside pawn can already reset.
  const plan=deadline&&!quietContinuation?forkMarchGame(game):game;
  if(plan!==game)plan.halfmoves=0;
  const result=quietContinuation??await progress(plan);
  if(!isCurrent())return {ok:false,cancelled:true,reason:"Position changed."};
  if(game.halfmoves<MARCH_CLOCK_RESET_HALFMOVES || result.captured || result.piece==="pawnsW")return result;

  // A natural march capture or pawn step already resets the clock. Before
  // spending a quiet turn, try the exterior pawn and then every opened wall.
  const layout=marchGoals(game.store,march),contact=layout&&finalClockContact(game,march,layout,lookup);
  const shield=contact && await (await import("./clock/victory-march-halt-clock.js")).haltClockResetShield(game,march,contact,options);
  const push=async(from,reason)=>{
    const move={from,to:[from[0],from[1]+1],piece:"pawnsW",captured:null};
    if(await accept(move) && (!shield||await shield.safe(move)))return {ok:true,...move,role:"victory-march",marchStage:"clock-pawn",reason};
  };
  const outside=gameClockPawnPosition(game);
  if(outside){
    const reset=await push(outside,"Advance the outside clock pawn to reset the halfmove clock.");
    if(reset)return reset;
  }
  for await(const from of freedClockPawns(game,march,isCurrent)){
    const reset=await push(from,"Push a freed pawn in an opened wall to reset the halfmove clock.");
    if(reset)return reset;
  }
  if(!isCurrent())return {ok:false,cancelled:true,reason:"Position changed."};
  if(!deadline)return result;
  // When the reserves fail, rejecting quiet options can still reveal a
  // different route capture, pawn advance or king capture of its attacker.
  const alternative=await progress(game);
  if(!isCurrent())return {ok:false,cancelled:true,reason:"Position changed."};
  if(alternative.ok && (alternative.captured||alternative.piece==="pawnsW"))return alternative;
  return {ok:false,clockResetUnavailable:true,
    reason:"The victory march found no safe pawn move or capture to reset the halfmove clock before a draw."};
}

export async function marchEscortRecapture(game,march,to,accept) {
  const index=(await marchExchangeState(game,march)).pending.get(to.join());
  if(index===undefined)return null;
  const captured=await game.pieceAt(...to);
  if(captured!==game.history[index].piece)return null;
  const localGate=marchRecaptureGate(game,to,march,index),defenders=await physicalQueenDefenders(game,to);
  const ordered=await Promise.all(defenders.map(async from=>({from,newBlock:await activatesMarchBlock(game,from,march)})));
  for(const {from} of ordered.sort((a,b)=>Number(a.newBlock)-Number(b.newBlock))) {
    if(same(originalSquare(game,from,"queensW"),game.store.manifest.markers?.whiteQueenStart))continue;
    const move={from,to,piece:"queensW",captured};
    if(await accept(move,{prescribedCapture:true,localGate}))return {ok:true,...move,role:"victory-march",marchStage:"escort-recapture",marchTravel:true,
      ...(localGate?{marchGate:localGate}:{}),
      reason:captured==="queensB"?"Recapture the register queen that intercepted the travelling queen.":
        "Recapture the gate defender that took the travelling queen so the opening can be cleared."};
  }
  return null;
}

// A pawn can cut the guard between visitors even after a later band has
// activated. Keep the physical interposition through intervening captures.
async function restoreMarchEscort(game,march,exchange,accept) {
  const queens=marchTravellingSquares(game,march);
  for(const to of exchange.movedPawns)for(const from of queens){
    if(!aligned(from,to))continue;
    for(const other of queens){
      if(!aligned(from,other) || !onBoardSegment(to,from,other))continue;
      const localGate=marchGateOnBoard(game.store,to);
      if(!localGate || !insideMarchPocket(game.store,localGate,from) && !insideMarchPocket(game.store,localGate,other))continue;
      if(!await game.validatePattern("queensW",other,to,"pawnsB") ||
          (await physicalQueenDefenders(game,from)).length && (await physicalQueenDefenders(game,other)).length)continue;
      const move={from,to,piece:"queensW",captured:"pawnsB"};
      if(await accept(move,{travelling:true,localGate}))return {ok:true,...move,role:"victory-march",marchStage:"restore-escort",
        marchTravel:true,marchGate:localGate,reason:"Take the pawn that separated the visiting queens."};
    }
  }
}

async function chooseMarchProgress(game,march,{accept,acceptOn,invariants,isCurrent,checkpoint,clockGuardReply,blocksSoloRoute,lookup}) {
  const exchange=await marchExchangeState(game,march,lookup);
  const route={accept,acceptOn,isCurrent,exchange,checkpoint,blocksSoloRoute,lookup,invariants};
  for(const key of [...exchange.pending.keys()].reverse()) {
    const recapture=await marchEscortRecapture(game,march,key.split(",").map(Number),accept);
    if(recapture)return recapture;
    // A second capture can consume the last survivor. The wall still has
    // its vacancy and can release a replacement pair when no recapture exists.
  }
  if(exchange.movedPawns.length && exchange.registers?.size){
    const restored=await restoreMarchEscort(game,march,exchange,accept);
    if(restored)return restored;
  }
  const active=transitionQueens(game,march,lookup);
  const assault=committed=>choosePipeAssault(game,march,{...active,isCurrent,
    check:(board,move)=>acceptOn(board,move,{travelling:true})},committed);
  const ongoing=await assault(true);
  // Keep the initial vacancy moving in a turn or merger. Searching all
  // nearby walls from inside the band cannot advance a boxed-in helper.
  // Compulsory captures and committed lock assaults still come first.
  const source=game.store.templates[march.part[1]].source;
  let opening,shuffle;
  if(!ongoing && diagonalJunction(source) && march.activations?.length===1 &&
      ![...marchTravelState(game,march).travellers.values()].some(t=>t.wallExit)){
    opening=await chooseVictoryMarchRoute(game,march,route);
    // A compulsory capture can have passed through the floor into a
    // pocket. Check the original vacancy before treating that queen as
    // free to travel through all of the surrounding transition passages.
    const next=opening?.noLockApproach && isCurrent()
      ? await chooseVictoryMarchRoute(game,march,{...route,resumeOpening:true}):opening;
    if(next?.ok && ["shift-vacancy","clear-floor-rook","open-wall","open-upper-wall","leave-upper-wall"].includes(next.stage))shuffle=next;
  }
  const endgame=ongoing??shuffle??await transitionMarch(game,march,accept,isCurrent,active,invariants,checkpoint,acceptOn,clockGuardReply,lookup);
  const nextOn=async board=>{
    // These private clearance boards append quiet moves to this exact
    // position. Defer the full invariant fork until a move needs checking.
    inheritExchange(board,exchange);
    return chooseVictoryMarchRoute(board,march,{
      accept:(move,context)=>acceptOn(board,move,context),acceptOn,isCurrent,checkpoint,blocksSoloRoute,invariants,exchange:await marchExchangeState(board,march)
    });
  };
  const needsEscort=async(board,pairs)=>{
    if(!liveMarchRegisters(board,exchange)?.size)return false;
    for(const pair of pairs)for(const at of pair){
      if(!exchange.survivors.has(at.join()) && !transitionInterior(board.store,at) &&
          !(await physicalQueenDefenders(board,at)).length)return true;
    }
    return false;
  };
  const recovery={march,accept,acceptOn,nextOn,needsEscort,isCurrent,checkpoint};
  const retiredSplit=exchange.separatedPairs.some(([at])=>
    marchTravelState(game,march).travellers.get(at.join())?.releasePly!==march.ply);
  let result=endgame;
  const blockedGate=endgame?.clockExitBlocked || endgame?.haltClockBlocked;
  if(!endgame?.ok && (blockedGate || active.actors.length) && exchange.separatedPairs.length &&
      isCurrent() && await needsEscort(game,exchange.separatedPairs)){
    // A compulsory register capture far from the clock can separate an
    // earlier escort. Even a pawn push inside the gate must wait for the
    // guard to be restored. A local recapture can also activate a clock
    // before contact with its lock. In either case verify the transition
    // after reunion, including the critical pawn's cover, even if the
    // active queen has no ordinary wall opening to continue.
    const {rejoinMarchEscort}=await import("./victory-march-clearance.js");
    const guarded=async(board,move,context)=>{
      if(!await acceptOn(board,move,context))return false;
      const contact=finalClockContact(board,march,marchGoals(board.store,march),lookup);
      if(!contact)return true;
      const {haltClockResetShield}=await import("./clock/victory-march-halt-clock.js");
      const shield=await haltClockResetShield(board,march,contact,{invariants,isCurrent,checkpoint,acceptOn,clockGuardReply,lookup});
      return !shield || shield.safe(move);
    };
    const resume=board=>transitionMarch(board,march,(move,context)=>acceptOn(board,move,context),
      isCurrent,transitionQueens(board,march),invariants,checkpoint,acceptOn,clockGuardReply);
    result=await rejoinMarchEscort(game,exchange.separatedPairs,{...recovery,acceptOn:guarded,nextOn:resume});
  }
  if(blockedGate && !result?.ok)return endgame;
  if(!result&&retiredSplit&&isCurrent()){
    // The active route cannot restore a previous wall's guard. Resolve that
    // separate exchange before searching for another exterior handoff.
    const {rejoinMarchEscort}=await import("./victory-march-clearance.js");
    result=await rejoinMarchEscort(game,exchange.separatedPairs,recovery);
  }
  result??=opening??(isCurrent()?await chooseVictoryMarchRoute(game,march,route):null);
  if(!result?.ok && active.approachCrossing && isCurrent())result=await active.approachCrossing()??result;
  const blockedOpening=result?.noLockApproach,committedExit=result?.committedExit;
  if(!result?.ok && isCurrent() && active.actors.length && game.store.templates[march.part[1]].source.startsWith("transitions/")){
    const {leaveTransitionGate}=await import("./routes/victory-march-gate-exit.js");
    result=await leaveTransitionGate(game,march,active,{accept,isCurrent,lookup})??result;
  }
  if(!result?.ok && isCurrent())result=await assault(false)??result;
  // A queen may have crossed a wall opening during a mandatory capture.
  // First use any formation ready to challenge the lock. Only a queen
  // still stranded in a pocket calls for more work on the wall vacancy.
  if(!result?.ok && blockedOpening && isCurrent()){
    const onward=await chooseVictoryMarchRoute(game,march,{...route,resumeOpening:true});
    if(onward?.ok)result=onward;
  }
  if(!result?.ok && isCurrent() && active.actors.length && march.activations?.length>1){
    // The visiting queen has physically returned to a gate whose original
    // receiving pawn was already removed before a register interrupted play.
    // Make a first move with a fresh native queen to take over from the visitor.
    for(const prior of march.activations.slice(0,-1).reverse()){
      const ply=returnedClockGate(game.store,march,prior,game.history);
      if(ply===null)continue;
      const origin=prior.part.slice(2,4),gate={...prior,ply};
      const options={isCurrent,inTransition:true,accept:(move,context)=>move.piece==="queensW" &&
        !game.history.some(m=>m.piece==="queensW" && same(m.from,move.from)) && accept(move,context)};
      // Separate queen bands face the same outgoing horizontal passage.
      const holes=Array.from({length:18},(_,i)=>translated(origin,[4+i,15]));
      const step=await chooseMarchHole(game,gate,holes[0],options)??await chooseMarchHoles(game,gate,holes.slice(1),options);
      if(step?.ok){result={...step,stage:"reactivate-clock-gate",reason:"Move a fresh queen into the HALT clock gate's existing vacancy after the returning queen reaches its open port."};break;}
    }
  }
  // Detect two physical escorts about to undo both of their last steps.
  // The old visitor who tied them to that rank may still need to be parked.
  const recent=result?.travelling && !result.move.captured
    ? game.history.slice(Math.max(march.ply+1,game.history.length-6)).filter(m=>m.piece?.endsWith("W")) : [];
  const reversing=(a,b)=>a?.piece==="queensW" && b?.piece==="queensW" && !a.captured && !b.captured
    && same(a.from,b.to) && same(a.to,b.from);
  const repeating=recent.length===3 && reversing(recent[0],recent[2]) && reversing(recent[1],result.move);
  if((!result?.ok || repeating) && isCurrent()){
    const {clearMarchCaptureObstruction,clearMarchObstruction,rejoinMarchEscort}=await import("./victory-march-clearance.js");
    let cleared=retiredSplit?null:await rejoinMarchEscort(game,exchange.separatedPairs,recovery);
    cleared??=await clearMarchCaptureObstruction(game,march,recovery);
    if(!cleared && (!committedExit || repeating) && (march.activations?.length>1 || exchange.lost.size))
      cleared=await clearMarchObstruction(game,march,exchange,{...recovery,repeating});
    if(!cleared && repeating && isCurrent()){
      // Even a newly activated band can have two safe ways around a
      // blocker. If its first choice would repeat the previous pair of
      // steps, try the same legal route search with that first move omitted.
      const reverse=result.move;
      const alternative=await chooseVictoryMarchRoute(game,march,{...route,
        accept:(move,context)=>!(same(move.from,reverse.from)&&same(move.to,reverse.to)) && accept(move,context)});
      if(alternative?.ok)cleared=alternative;
    }
    result=cleared??result;
  }
  // A lone visitor may keep the central foot covered by taking a side
  // pawn. Prefer developing another native through the opening first.
  if(!result?.ok&&isCurrent()&&game.store.templates[march.part[1]].source==="transitions/crossing.txt"){
    const {recoverCrossingVisitors}=await import("./routes/victory-march-crossing.js");
    result=await recoverCrossingVisitors(game,march,active,{accept,acceptOn,isCurrent,invariants,checkpoint,lookup})??result;
  }
  let recoverLock;
  if(!result?.ok && blockedOpening && isCurrent() && march.activations?.length>1){
    const {resumeOpenedLock}=await import("./routes/victory-march-transition-path.js");
    const context={accept,acceptOn,inside:transitionInterior,isCurrent,invariants,checkpoint,layout:marchGoals(game.store,march),lookup};
    recoverLock=followVisits=>resumeOpenedLock(game,march,context,followVisits);
    result=await recoverLock(false)??result;
  }
  if(!isCurrent())return {ok:false,cancelled:true,reason:"Position changed."};
  if(!result?.ok && recoverLock && isCurrent())result=await recoverLock(true)??result;
  // An earlier visitor may already be able to take the kingless milestone.
  // A quiet escort reunion elsewhere must not displace that checked capture.
  if((!result?.ok || result.stage==="rejoin-escort") && isCurrent() &&
      march.activations?.length>1 && !marchDestination(game.store).halts.length){
    const {finishReachableLock}=await import("./routes/victory-march-transition-path.js");
    result=await finishReachableLock(game,march,{accept,inside:transitionInterior,isCurrent})??result;
  }
  if(!result?.ok && blockedOpening && isCurrent() && game.store.templates[march.part[1]].source==="transitions/crossing.txt"){
    const {resumeTransitionDiagonal}=await import("./routes/victory-march-transition-wall.js");
    const context={acceptOn,inside:transitionInterior,isCurrent,invariants,checkpoint,lookup,guardReply:clockGuardReply};
    result=await resumeTransitionDiagonal(game,march,active,marchGoals(game.store,march),context)??result;
  }
  if(!isCurrent())return {ok:false,cancelled:true,reason:"Position changed."};
  if(!result?.ok)return result??stop("No checked route from the current wall to the transition locks is available.");
  return {ok:true,...result.move,role:"victory-march",marchStage:result.stage,marchTravel:Boolean(result.travelling),...(result.localGate?{marchGate:result.localGate}:{}),reason:result.reason};
}
