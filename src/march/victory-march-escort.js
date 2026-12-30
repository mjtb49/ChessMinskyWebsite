import {whitePieceAttackersAfter} from "../strategy/white/white-mainline-continuation.js";
import {onBoardSegment,queenAligned} from "../chess/board-geometry.js";
import {withoutPieces} from "../chess/sparse-lines.js";
import {marchGateAt} from "./victory-march-interiors.js";

const key = p => p.join();
const distance = (a,b) => Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));

// Require the actual capture of each marked register identity, even when a
// different queen has subsequently occupied its former square.
export function liveMarchRegisters(game,exchange) {
  const markers=game.store.manifest.markers?.registerQueens;
  if(!Array.isArray(markers))return null;
  // The escort search can test hundreds of destinations in one position.
  // Keep the register locations with the other physical exchange state.
  // A speculative board or Undo must match that prefix before extending it.
  const prior=exchange?.registers && exchange.length<=game.history.length &&
    exchange.last===game.history[exchange.length-1]?exchange:null;
  if(prior?.length===game.history.length)return prior.registers;
  const remaining=new Set(prior?.registers??markers.map(key));
  for(let i=prior?.length??0;i<game.history.length;i++) {
    const move=game.history[i];
    if(move.captured==="queensB"&&move.to)remaining.delete(key(move.to));
    if(move.piece==="queensB"&&move.from&&remaining.delete(key(move.from)))remaining.add(key(move.to));
  }
  return remaining;
}

export function allRegistersGone(game,exchange) {
  return liveMarchRegisters(game,exchange)?.size===0;
}

// An ordinary departing queen needs a partner. A queen who physically
// recaptured an interceptor may complete this sortie alone, even when one
// of the remaining registers could take her on the next turn.
export function mayMarchSolo(game,square,exchange) {
  return Boolean(square && exchange?.survivors?.has(key(square))) || allRegistersGone(game,exchange);
}

export async function safeSoloLanding(game,move,exchange,localGate=null) {
  if(move.captured==="kingsB")return true;
  const attackers=await whitePieceAttackersAfter(game,move);
  if(!attackers.length)return true;
  if(!exchange?.survivors?.has(key(move.from)))return false;
  const registers=liveMarchRegisters(game,exchange);
  // A register exchange can leave just one visitor facing the prescribed
  // gate pawn. Permit the physical challenge by its own pocket's defenders.
  // The actual move still passes the independent local-reply confinement
  // check, and losing this queen releases the next sortie from the same wall.
  // An intercepting register can itself be standing on the gate pawn's
  // square after taking the first two visitors. The same local defender
  // may take the last survivor there, subject to the actual reply checks.
  const occupiedBreach=localGate && move.captured==="queensB" && registers?.has(key(move.to)) &&
    game.history.some(m=>m.piece==="queensW" && m.captured==="pawnsB" && key(m.to)===key(move.to));
  const gate=localGate?.[4]!=null && (move.captured==="pawnsB" || occupiedBreach)?game.store.templates[localGate[1]]:null;
  const inside=p=>gate && marchGateAt(gate,localGate,p[0]-localGate[2],p[1]-localGate[3])?.[4]===localGate[4];
  return attackers.every(a=>a.piece==="queensB" && registers?.has(key(a.from)) ||
    inside(move.to) && ["pawnsB","bishopsB"].includes(a.piece) && inside(a.from));
}

export function loneTravellerOptions(game,options) {
  if(options.loneChecked)return options;
  return {...options,loneChecked:true,accept:async(move,context)=>{
    if(!await options.accept(move,context))return false;
    return !context?.travelling || await safeSoloLanding(game,move,options.exchange,context.localGate??options.localGate);
  }};
}

// A path step moves one actual queen while her partner still guards the
// landing square. Search joint positions only at the caller's finite
// waypoints. Guard rays are physical rays; a travel restriction applies to
// the moving queen. Treat the stationary partner as an intervening blocker.
export async function findEscortedMove(game,pair,sites,target,options) {
  const {isCurrent,allowedSegment=()=>true,loneChecked=false,checkpoint,exchange,localGate,blocksSoloRoute}=options;
  const solo=pair.length===1;
  if (solo && !mayMarchSolo(game,pair[0],exchange) || !solo && pair.length!==2) return null;
  const accept=solo && !loneChecked?loneTravellerOptions(game,options).accept:options.accept;
  const unique=new Map([...pair,target,...sites].map(p=>[key(p),p]));
  async function independentMove(){
    for(const at of [...pair].sort((a,b)=>distance(a,target)-distance(b,target))){
      const move=await findEscortedMove(game,[at],unique.values(),target,options);
      if(move||!isCurrent())return move;
    }
    return null;
  }
  // A capture can separate the pair, in which case seek a reunion. A
  // quiet solo step after the last register fell can also break alignment.
  // Continue that safe route before trying to undo the step to reunite.
  const previous=game.history.at(-2);
  const continuing=!solo && previous?.piece==="queensW" && !previous.captured &&
    !queenAligned(...pair) && pair.some(p=>key(p)===key(previous.to)) && allRegistersGone(game,exchange);
  if(continuing){
    const move=await independentMove();
    if(move||!isCurrent())return move;
  }
  const {removed,dynamic}=withoutPieces(game,pair);
  const squares=[];
  for (const [square,p] of unique) {
    if(checkpoint){await checkpoint();if(!isCurrent())return null;}
    const piece=await game.pieceAt(...p);
    if (!piece || square===key(target) && piece.endsWith("B") || pair.some(at=>key(at)===square)) squares.push(p);
  }
  squares.sort((a,b)=>distance(a,target)-distance(b,target));
  const ids=new Map(squares.map((p,i)=>[key(p),i]));
  const goal=ids.get(key(target)), start=pair.map(p=>ids.get(key(p)));
  if (goal===undefined || start.includes(goal)) return null;
  const index=(a,b)=>Math.min(a,b)*squares.length+Math.max(a,b);
  const rays=new Map(), travel=new Map();
  // All intermediate sites are empty. Before a Black reply changes the
  // board, the lone queen leaves exactly the same original vacancy on every
  // candidate route. Rule out attacked sites even two or more steps ahead.
  const soloLandings=new Map();
  async function safeLanding(id) {
    if(!soloLandings.has(id)) {
      const move={from:pair[0],to:squares[id],piece:"queensW",captured:await game.pieceAt(...squares[id])};
      soloLandings.set(id,await safeSoloLanding(game,move,exchange,localGate));
    }
    return soloLandings.get(id);
  }
  if(solo && !await safeLanding(goal))return null;
  async function visible(a,b) {
    if (a===b || !queenAligned(squares[a],squares[b])) return false;
    const id=index(a,b);
    if (!rays.has(id)) {
      if(checkpoint){await checkpoint();if(!isCurrent())return false;}
      rays.set(id,!await game.store.firstOccupiedOnSegment(squares[a],squares[b],removed,dynamic));
    }
    return rays.get(id);
  }
  async function mayTravel(a,c) {
    // Departing a restricted square can be legal even if returning is not.
    const edge=a*squares.length+c;
    if(!travel.has(edge))travel.set(edge,await allowedSegment(squares[a],squares[c]));
    return travel.get(edge);
  }
  const rejected=new Set();
  // The queens revisit the same waypoints after a blocked ray or a rejected
  // first move. Their geometric neighbors keep the original destination order.
  const neighbors=[];
  function alignedSites(from) {
    if(!neighbors[from]){
      const sites=new Set();
      for(let to=0;to<squares.length;to++){
        if(to!==from&&queenAligned(squares[from],squares[to]))sites.add(to);
      }
      neighbors[from]=sites;
    }
    return neighbors[from];
  }
  // Search in the original waypoint order, then check every physical ray
  // on the selected route. A failed movement or guard ray eliminates that
  // edge from every route that used it on this board.
  search: while (isCurrent()) {
    const queue=[{pair:start,first:null}];
    const seen=new Set([solo?start[0]:index(...start)]);
    let candidate=null;
    for (let head=0; head<queue.length && !candidate; head++) {
      if(checkpoint)await checkpoint();
      if (!isCurrent()) return null;
      const state=queue[head];
      for (let actor=0;actor<state.pair.length;actor++) {
        const a=state.pair[actor],b=state.pair[1-actor];
        const moves=alignedSites(a),guards=solo?null:alignedSites(b);
        const guardFirst=guards&&guards.size<moves.size;
        const candidates=guardFirst?guards:moves,other=guardFirst?moves:guards;
        for (const c of candidates) {
          if(other&&!other.has(c))continue;
          const id=solo?c:index(b,c), edge=a*squares.length+c, first=state.first??edge;
          if (seen.has(id) || rejected.has(first) || travel.get(edge)===false || rays.get(index(a,c))===false) continue;
          if (solo ? soloLandings.get(c)===false : rays.get(id)===false || onBoardSegment(squares[b],squares[a],squares[c])) continue;
          const next={pair:solo?[c]:[b,c],first,previous:state,from:a,guard:b,to:c};
          if (c===goal) {candidate=next;break;}
          seen.add(id);
          queue.push(next);
        }
        if (candidate) break;
      }
    }
    if (!candidate) break;
    const path=[];
    for(let state=candidate;state.previous;state=state.previous)path.push(state);
    for(let i=path.length-1;i>=0;i--){
      const {from,guard,to}=path[i];
      if(!await visible(from,to) || !await mayTravel(from,to))continue search;
      if(solo ? !await safeLanding(to) : !await visible(guard,to))continue search;
    }
    const first=path.at(-1),from=squares[first.from],to=squares[first.to];
    const move={from,to,piece:"queensW",captured:await game.pieceAt(...to)};
    if (await accept(move,{travelling:true}) && isCurrent()) return move;
    // Intermediate waypoints are empty. With a king and its attacking slider
    // immediately to either side, the queen can only capture that attacker.
    if(solo&&await blocksSoloRoute?.(game,from,target))return null;
    rejected.add(candidate.first);
  }
  if(!solo&&!continuing&&isCurrent()&&allRegistersGone(game,exchange))return independentMove();
  return null;
}
