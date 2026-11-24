import {SparseGame} from "./game.js";
import {whiteGuardianException} from "./white-guardian-exceptions.js";
import {whitePieceAttackersAfter} from "./white-mainline-continuation.js";
import {activateMarchWall,chooseMarchHole,chooseVictoryMarchRoute,marchTravellingSquares,marchWallSector,usesForbiddenMarchPipe,pipeCrossing,marchTransitComponent} from "./victory-march-route.js";
import {opensTransitionRoof} from "./victory-march-exterior.js";
import {choosePipeAssault} from "./victory-march-lock.js";
import {activeMarchHalt,nearestMarchHalt,marchDestination,firstMarchLockCapture,lockCaptureReason} from "./victory-march-destination.js";

const same = (a,b) => a && b && a[0]===b[0] && a[1]===b[1];
const distance = (a,b) => Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const aligned = (a,b) => !same(a,b) && (a[0]===b[0] || a[1]===b[1] || Math.abs(a[0]-b[0])===Math.abs(a[1]-b[1]));
const translated = (origin,at) => [origin[0]+at[0],origin[1]+at[1]];
const pointBounds = ([x,y]) => ({minX:x,maxX:x,minY:y,maxY:y});
const stop = reason => ({ok:false,reason});

function originalSquare(game,at,piece) {
  for(let i=game.history.length-1;i>=0;i--) {
    const move=game.history[i];
    if(same(move.to,at)) {
      if(move.piece!==piece || !move.from || move.deploy)return null;
      at=move.from;
    } else if(same(move.from,at))return null;
  }
  return at;
}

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
  after.restore(game.snapshot());
  after.applySparseMove(move.from,move.to,move.piece,move.captured);
  return after;
}

// Stay strictly inside the side walls and below the roof. A queen at an
// exterior corner or on top of the roof still needs a physical partner.
function transitionInterior(store,at) {
  const manifest=store.manifest;
  const roof=manifest.overview?.walls?.find(w=>w[0]==="h");
  if(!roof)return false;
  if(at[1]>roof[2])return false;
  const sides=manifest.overview.walls.filter(w=>w[0]==="v").sort((a,b)=>a[2]-b[2]);
  let state=manifest.states?.find(s=>at[0]>=s[2]&&at[0]<s[3]);
  if(!state && manifest.states?.length && sides.length>=2 && at[0]>=sides[0][2]+store.templates[sides[0][1]].width && at[0]<sides.at(-1)[2]){
    state=at[0]<manifest.states[0][2]?manifest.states[0]:manifest.states.at(-1);
  }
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
  for(const ray of await board.slidingRayLimits(at,"queensB"))if(ray.capture && Number.isFinite(ray.distance)) {
    const from = [at[0]+ray.dx*ray.distance,at[1]+ray.dy*ray.distance];
    if(await board.pieceAt(...from)==="queensW")found.push(from);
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

async function interceptedTraveller(game,march,last,index) {
  if(transitionInterior(game.store,last.to))return false;
  const prior={store:game.store,history:game.history.slice(0,index)},markers=game.store.manifest.markers;
  const origin=originalSquare(prior,last.from,"queensB");
  if(!markers?.registerQueens?.some(at=>same(at,origin)))return false;
  const queen=originalSquare(prior,last.to,"queensW");
  if(!queen || same(queen,markers.whiteQueenStart))return false;
  if(marchTravellingSquares(prior,march).some(at=>same(at,last.to)))return true;
  const part=await originalWall(game.store,queen);
  return Boolean(part && !inPart(game.store,last.to,part));
}

const exchanges=new WeakMap();

// A defender may stand alone on the square where she took an intercepting
// register. Moving again ends that exception. Reconstruct it from physical
// history so the choice of guardian, manual matches and Undo behave alike.
export async function marchExchangeState(game,march) {
  const start=march?.activations?.[0]?.ply??march?.ply??game.history.length;
  const end=game.history.length,last=game.history[end-1],saved=exchanges.get(game);
  const previous=saved?.start===start && saved.length<=end && saved.last===game.history[saved.length-1]?saved:null;
  if(previous?.length===end)return previous;
  const waiting=new Set(previous?.waiting),pending=new Map(previous?.pending),lost=new Set(previous?.lost),
    recaptures=new Set(previous?.recaptures);
  for(let i=previous?.length??start;i<end;i++) {
    const m=game.history[i];
    if(!m?.from || !m.to)continue;
    const from=m.from.join(),to=m.to.join(),wasWaiting=waiting.has(to),wasPending=pending.has(to);
    waiting.delete(from);waiting.delete(to);pending.delete(from);pending.delete(to);
    if(wasWaiting && m.captured==="queensW")lost.add(i);
    else if(m.piece==="queensB" && m.captured==="queensW" && await interceptedTraveller(game,march,m,i))pending.set(to,i);
    if(wasPending && m.piece==="queensW" && m.captured==="queensB"){waiting.add(to);recaptures.add(m);}
  }
  const state={start,length:end,last,waiting,pending,lost,recaptures};
  if(game.history.length===end && game.history[end-1]===last)exchanges.set(game,state);
  return state;
}

async function protectedTravellers(game,move,march,invariants,isCurrent,travelling) {
  const registers=[];
  for(const origin of game.store.manifest.markers?.registerQueens??[]) {
    const at=originalLocation(game,origin,"queensB");
    if(at && !same(at,move.to) && await game.pieceAt(...at)==="queensB")registers.push(at);
  }
  if(!registers.length)return true;
  if(await opensTransitionRoof(game,move))return false;
  const exchange=await marchExchangeState(game,march);
  if(exchange.waiting.has(move.from.join()))travelling=true;
  const recapturing=move.piece==="queensW" && move.captured==="queensB" && exchange.pending.has(move.to.join());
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
    const origin=originalSquare(game,at,piece);
    if(!origin || same(origin,game.store.manifest.markers?.whiteQueenStart))continue;
    const part=await originalWall(game.store,origin);
    if(part && !inPart(game.store,at,part))travellers.set(key,at);
  }
  if(move.piece==="queensW" && !transitionInterior(game.store,move.to)) {
    const origin=originalSquare(game,move.from,move.piece);
    if(origin && !same(origin,game.store.manifest.markers?.whiteQueenStart)) {
      const part=await originalWall(game.store,origin);
      if(travelling || part && !inPart(game.store,move.to,part))travellers.set(move.to.join(),move.to);
    }
  }
  // Every other travelling queen still needs a partner. A waiting
  // recapturer who starts a new move must arrive protected again.
  for(const at of exchange.waiting)if(at!==move.from.join())travellers.delete(at);
  if(recapturing)travellers.delete(move.to.join());
  if(!travellers.size)return true;
  const after=afterMove(game,move);
  for(const at of travellers.values()) {
    if(!isCurrent())return false;
    const defenders=await physicalQueenDefenders(after,at);
    if(!defenders.length)return false;
    // If Black has an actual interception now, verify a physically legal
    // recapture with the exposure, immobility and pawn-blocker rules intact.
    for(const from of registers)if(aligned(from,at) && await after.validatePattern("queensB",from,at,"queensW")) {
      const interception={from,to:at,piece:"queensB",captured:"queensW"};
      const replyBoard=afterMove(after,interception),history=[...game.history,move,interception];
      let canRecapture=false;
      for(const defender of defenders) {
        const reply={from:defender,to:at,piece:"queensW",captured:"queensB"};
        const owner=await newTransitOwner(replyBoard,defender,march);
        if(owner && pipeCrossing(owner) || await usesForbiddenMarchPipe(replyBoard,defender,at) ||
            registers.length>1 && await opensTransitionRoof(replyBoard,reply))continue;
        if(await invariants.captureViolation(replyBoard,reply,history,{isCurrent}))continue;
        const post=afterMove(replyBoard,reply);
        if(registers.length>1) {
          let supported=true;
          for(const traveller of travellers.values()) {
            if(!same(traveller,defender) && !same(traveller,at) && !(await physicalQueenDefenders(post,traveller)).length){supported=false;break;}
          }
          if(!supported)continue;
        }
        if(!await invariants.changedPositionViolation(post,[defender,at],[...history,reply],isCurrent)){
          canRecapture=true;break;
        }
      }
      if(!canRecapture)return false;
    }
  }
  return true;
}

export async function marchMoveAllowed(game,move,march,{invariants,isCurrent=()=>true,travelling=false,prescribedCapture=false}={}) {
  if(!isCurrent() || !move?.from || !move.to || !move.piece?.endsWith("W"))return false;
  const captured=await game.pieceAt(...move.to);
  if(await game.pieceAt(...move.from)!==move.piece || (move.captured??null)!==captured || captured?.endsWith("W")
    || !await game.validatePattern(move.piece,move.from,move.to,captured))return false;
  if(captured==="kingsB")return isCurrent();
  if(!captured && move.piece!=="pawnsW" && game.halfmoves>=98)return false;
  if(move.piece==="queensW") {
    if(await usesForbiddenMarchPipe(game,move.from,move.to))return false;
    const owner=await newTransitOwner(game,move.from,march);
    if(owner && (pipeCrossing(owner) || !captured || !prescribedCapture))return false;
  }
  if(await invariants.staticCaptureRestriction(move.to))return false;
  if(move.piece==="pawnsW" && !captured) {
    const origin=originalSquare(game,move.from,move.piece);
    if(origin)for(const p of await game.store.componentsFor(pointBounds(origin))) {
      if(whiteGuardianException(game.store.templates[p[1]].source,[origin[0]-p[2],origin[1]-p[3]],move.piece))return false;
    }
  }
  if(!(await invariants.inspect(game,{move,isCurrent})).ok)return false;
  if(await invariants.newlyEnabledPawnViolation(game,move,{isCurrent}))return false;
  return await protectedTravellers(game,move,march,invariants,isCurrent,travelling) && isCurrent();
}

// Intersections of ranks, files and diagonals give every two-move queen
// transfer between two fixed squares, independent of exterior board size.
function bends(from,to) {
  const directions=[[1,0],[0,1],[1,1],[1,-1]],result=new Map();
  for(const a of directions)for(const b of directions) {
    const determinant=a[0]*b[1]-a[1]*b[0];
    if(!determinant)continue;
    const n=((to[0]-from[0])*b[1]-(to[1]-from[1])*b[0])/determinant;
    const at=[from[0]+n*a[0],from[1]+n*a[1]];
    if(at.every(Number.isSafeInteger) && !same(at,from) && !same(at,to))result.set(at.join(),at);
  }
  return [...result.values()].sort((a,b)=>distance(from,a)+distance(a,to)-distance(from,b)-distance(b,to));
}

function transitionGoals(store,chamber) {
  const overview=store.manifest.overview?.components??[];
  const parts=overview.map(([index,x,y])=>({source:store.templates[index].source,origin:[x,y]}));
  const {locks:placements}=marchDestination(store);
  if(!chamber) {
    if(!placements.length)return null;
    const goals=placements.flatMap(origin=>[3,5].map(x=>({to:translated(origin,[x,4]),stage:"bishop-lock",
      reason:"Capture a sixth-rank pawn on the flank of a transition bishop lock."})));
    return {goals,halt:null};
  }
  const file=chamber[0]+22;
  const locks=[...placements]
    .sort((a,b)=>Math.abs(a[0]+4-file)-Math.abs(b[0]+4-file));
  const clock=parts.find(p=>p.source.startsWith("transitions/fifty_move_rule_gate") && p.origin[0]+4===file);
  const goals=[];
  const add=(origin,at,stage,reason)=>goals.push({to:translated(origin,at),stage,reason});
  for(const [at,reason] of [[[25,15],"Enter the king’s file in HALT."],[[24,16],"Take the lowest HALT pawn to open the king’s file."],[[22,16],"Descend into the HALT chamber."]])
    add(chamber,at,"halt",reason);
  if(clock)for(const at of [[4,14],[18,14],[22,14],[22,26],[4,26]])
    add(clock.origin,at,"halt-clock-gate","Cross the gate below the HALT bishop lock.");
  for(const lock of locks) {
    const direction=Math.sign(file-lock[0]-4);
    if(!direction)add(lock,[4,3],"halt-lock","Enter the HALT pipe below the lock’s pawn line.");
    for(const x of (direction<0?[3,5]:direction>0?[5,3]:[3,5]))
      add(lock,[x,4],"bishop-lock","Break through the designated sixth-rank pawn line of the bishop lock.");
    add(lock,[4,4],"bishop-lock","Reach the sixth rank in the bishop lock.");
  }
  return {goals,halt:chamber,locks,clock:clock?.origin};
}

const goalCache=new WeakMap();
function transitionQueens(game,march) {
  const queens=[];
  const owns=(at,history,sector=null)=>{
    const origin=originalSquare({history},at,"queensW");
    if(!origin || same(origin,game.store.manifest.markers?.whiteQueenStart) || !inPart(game.store,origin,march.part))return false;
    const template=game.store.templates[march.part[1]],local=[origin[0]-march.part[2],origin[1]-march.part[3]];
    return template.pieceMap.get(local.join())==="queensW" && (!sector || marchWallSector(template,local)===sector);
  };
  for(const [key,piece] of game.dynamic)if(piece==="queensW") {
    const at=key.split(",").map(Number);
    if(!transitionInterior(game.store,at) && !(inPart(game.store,at,march.part)
      && /^(transitions\/|state_caps\/halt_state_top)/.test(game.store.templates[march.part[1]].source)))continue;
    if(owns(at,game.history))queens.push(at);
  }
  return {actors:queens,owns};
}

async function transitionMarch(game,march,accept,isCurrent,queens) {
  if(!queens.length)return null;
  const target=activeMarchHalt(game.store,march);
  const cacheKey=target??game.store;
  let layout=goalCache.get(cacheKey);
  if(layout===undefined){layout=transitionGoals(game.store,target);goalCache.set(cacheKey,layout);}
  if(!layout)return null;
  const recent=new Set();
  for(let i=game.history.length-1;i>=march.ply;i--) {
    const m=game.history[i];
    if(m.captured || m.piece==="pawnsW" || m.piece==="pawnsB")break;
    if(m.piece==="queensW")recent.add(m.from.join());
  }
  const ready=async(from,goal,via=null)=>{
    const to=via??goal.to;
    if(!aligned(from,to)|| recent.has(to.join()) || !isCurrent())return null;
    const captured=await game.pieceAt(...to);
    if(captured?.endsWith("W") || via && captured || !await game.validatePattern("queensW",from,to,captured))return null;
    const move={from,to,piece:"queensW",captured};
    // The lone queen fighting across a lock cannot offer herself to Black.
    if((await whitePieceAttackersAfter(game,move)).length)return null;
    if(!await accept(move,{travelling:true,inTransition:true}))return null;
    return {ok:true,move,stage:goal.stage,reason:via?"Align the queen with her next transition waypoint.":goal.reason,travelling:true,inTransition:true};
  };
  const source=game.store.templates[march.part[1]].source;
  const clock=layout.clock, halt=layout.halt;
  const locally=(from,origin)=>[from[0]-origin[0],from[1]-origin[1]];
  const options={accept,isCurrent,inTransition:true};
  for(const goal of layout.goals.filter(g=>g.stage==="halt"))
    for(const from of queens){const direct=await ready(from,goal);if(direct)return direct;}
  // In a fifty-move position the extra gate occupies the file below
  // the lock. Its central wall has a horizontal pawn immediately above
  // the outgoing file. A second entry uses the upper face of HALT itself.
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
      if(!transitionInterior(game.store,bend) || await game.pieceAt(...bend) || recent.has(bend.join()))continue;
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
  const goals=layout.halt?layout.goals:[...layout.goals].sort((a,b)=>
    Math.min(...queens.map(from=>distance(from,a.to)))-Math.min(...queens.map(from=>distance(from,b.to))));
  if(!layout.halt)for(const goal of goals) {
    if(await game.pieceAt(...goal.to)!=="pawnsB")continue;
    for(const from of queens){const direct=await ready(from,goal);if(direct)return direct;}
  }
  for(const goal of goals) {
    if(!isCurrent())return null;
    if(!layout.halt && await game.pieceAt(...goal.to)!=="pawnsB")continue;
    if(await game.pieceAt(...goal.to)==="queensW")continue;
    for(const from of queens){const direct=await ready(from,goal);if(direct)return direct;}
    for(const from of queens)for(const at of bends(from,goal.to)) {
      if(!transitionInterior(game.store,at) || recent.has(at.join()) || await game.pieceAt(...at))continue;
      if(!await game.validatePattern("queensW",at,goal.to,await game.pieceAt(...goal.to)))continue;
      const reply=await ready(from,goal,at);if(reply)return reply;
    }
  }
  return null;
}

export async function proposeVictoryMarch(game,march,{invariants,isCurrent=()=>true,checkpoint}={}) {
  if(!march?.part)return stop("The released queen has no recorded construction component.");
  const destination=marchDestination(game.store);
  if(!destination.halts.length && !destination.locks.length)return stop("This machine has no transition bishop lock for the march to reach.");
  const milestone=firstMarchLockCapture(game,march);
  if(milestone)return {ok:false,marchMilestone:milestone,reason:lockCaptureReason(milestone)};
  const acceptOn=async(board,move,context={})=>{
    if(checkpoint)await checkpoint();
    if(!isCurrent())return false;
    if(board!==game)invariants.inheritCheckedHistory(game,board);
    return marchMoveAllowed(board,move,march,{...context,invariants,isCurrent});
  };
  const accept=(move,context)=>acceptOn(game,move,context);
  const exchange=await marchExchangeState(game,march);
  for(const [key,index] of [...exchange.pending].reverse()) {
    const to=key.split(",").map(Number);
    const defenders=await physicalQueenDefenders(game,to);
    const ordered=await Promise.all(defenders.map(async from=>({from,newBlock:await activatesMarchBlock(game,from,march)})));
    for(const {from} of ordered.sort((a,b)=>Number(a.newBlock)-Number(b.newBlock))) {
      const move={from,to,piece:"queensW",captured:"queensB"};
      if(await accept(move,{prescribedCapture:true}))return {ok:true,...move,role:"victory-march",marchStage:"escort-recapture",marchTravel:true,
        reason:"Recapture the register queen that intercepted the travelling queen."};
    }
    if(index===game.history.length-1)return stop("The register queen took a White queen and no safe physical queen recapture is available.");
  }
  const clock=game.store.manifest.markers?.clockPawnStart;
  if(game.halfmoves>=96 && clock) {
    const from=originalLocation(game,clock,"pawnsW");
    if(from && await game.pieceAt(...from)==="pawnsW") {
      const move={from,to:[from[0],from[1]+1],piece:"pawnsW",captured:null};
      if(await accept(move))return {ok:true,...move,role:"victory-march",marchStage:"clock-pawn",reason:"Advance the outside clock pawn before the next pair of quiet moves."};
    }
  }
  const active=transitionQueens(game,march);
  const assault=committed=>choosePipeAssault(game,march,{...active,isCurrent,
    check:(board,move)=>acceptOn(board,move,{travelling:true})},committed);
  const ongoing=await assault(true);
  const endgame=ongoing??await transitionMarch(game,march,accept,isCurrent,active.actors);
  let result=endgame??(isCurrent()?await chooseVictoryMarchRoute(game,march,{accept,acceptOn,isCurrent,exchange,checkpoint}):null);
  if(!result?.ok && isCurrent() && active.actors.length && game.store.templates[march.part[1]].source.startsWith("transitions/")){
    const {leaveTransitionGate}=await import("./victory-march-gate-exit.js");
    result=await leaveTransitionGate(game,march,active,{accept,isCurrent})??result;
  }
  if(!result?.ok && isCurrent())result=await assault(false)??result;
  if(!isCurrent())return {ok:false,cancelled:true,reason:"Position changed."};
  if(game.halfmoves>=96 && !result?.move?.captured && result?.move?.piece!=="pawnsW") {
    // Clockless constructions still follow the requested quiet-move bound.
    // Prefer an already liberated pawn in the latest wall. Keep the intact
    // wall and its intended hole available for the next physical turn.
    for(const [square,piece] of game.dynamic) {
      if(piece!=="pawnsW")continue;
      const from=square.split(",").map(Number);
      const origin=originalSquare(game,from,piece);
      if(!origin || same(from,origin) || !inPart(game.store,origin,march.part))continue;
      const move={from,to:[from[0],from[1]+1],piece,captured:null};
      if(await accept(move))return {ok:true,...move,role:"victory-march",marchStage:"clock-pawn",
        reason:"Push the freed pawn in the active wall to reset the halfmove clock."};
    }
  }
  if(!result?.ok)return result??stop("No checked route from the current wall to the transition locks is available.");
  return {ok:true,...result.move,role:"victory-march",marchStage:result.stage,marchTravel:Boolean(result.travelling),reason:result.reason};
}
