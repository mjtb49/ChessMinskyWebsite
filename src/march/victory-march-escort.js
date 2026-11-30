import {whitePieceAttackersAfter} from "../strategy/white/white-mainline-continuation.js";
import {marchGateAt} from "./victory-march-interiors.js";

const key = p => p.join();
const aligned = (a,b) => a[0]===b[0] || a[1]===b[1] || Math.abs(a[0]-b[0])===Math.abs(a[1]-b[1]);
const distance = (a,b) => Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));

// Require the actual capture of each marked register identity, even when a
// different queen has subsequently occupied its former square.
export function liveMarchRegisters(game) {
  const markers=game.store.manifest.markers?.registerQueens;
  if(!Array.isArray(markers))return null;
  const remaining=new Set(markers.map(key));
  for(const move of game.history) {
    if(move.captured==="queensB"&&move.to)remaining.delete(key(move.to));
    if(move.piece==="queensB"&&move.from&&remaining.delete(key(move.from)))remaining.add(key(move.to));
  }
  return remaining;
}

export function allRegistersGone(game) {
  return liveMarchRegisters(game)?.size===0;
}

// An ordinary departing queen needs a partner. A queen who physically
// recaptured an interceptor may complete this sortie alone, even when one
// of the remaining registers could take her on the next turn.
export function mayMarchSolo(game,square,exchange) {
  return Boolean(square && exchange?.survivors?.has(key(square))) || allRegistersGone(game);
}

export async function safeSoloLanding(game,move,exchange,localGate=null) {
  if(move.captured==="kingsB")return true;
  const attackers=await whitePieceAttackersAfter(game,move);
  if(!attackers.length)return true;
  if(!exchange?.survivors?.has(key(move.from)))return false;
  const registers=liveMarchRegisters(game);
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
export async function findEscortedMove(game,pair,sites,target,{accept,isCurrent,allowedSegment=()=>true,loneChecked=false,checkpoint,exchange,localGate,blocksSoloRoute}) {
  const solo=pair.length===1;
  if (solo && !mayMarchSolo(game,pair[0],exchange) || !solo && pair.length!==2) return null;
  if(solo && !loneChecked)accept=loneTravellerOptions(game,{accept,exchange,localGate}).accept;
  const removed=new Set(game.removed), dynamic=new Map(game.dynamic);
  for (const p of pair) {removed.add(key(p));dynamic.delete(key(p));}
  const unique=new Map([...pair,target,...sites].map(p=>[key(p),p]));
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
    if (a===b || !aligned(squares[a],squares[b])) return false;
    const id=index(a,b);
    if (!rays.has(id)) {
      if(checkpoint){await checkpoint();if(!isCurrent())return false;}
      rays.set(id,!await game.store.firstOccupiedOnSegment(squares[a],squares[b],removed,dynamic));
    }
    return rays.get(id);
  }
  const rejected=new Set();
  // Validate the selected first ply, then reconsider other routes only if
  // the actual capture, blockade or protection policy rejects that move.
  while (isCurrent()) {
    const queue=[{pair:start,first:null}];
    const seen=new Set([solo?start[0]:index(...start)]);
    let candidate=null;
    for (let head=0; head<queue.length && !candidate; head++) {
      if(checkpoint)await checkpoint();
      if (!isCurrent()) return null;
      const state=queue[head];
      for (let actor=0;actor<state.pair.length;actor++) {
        const a=state.pair[actor],b=state.pair[1-actor];
        for (let c=0; c<squares.length; c++) {
          const id=solo?c:index(b,c),first=state.first??[a,c];
          if (c===a || c===b || seen.has(id) || rejected.has(first.join())) continue;
          if (!await visible(a,c) || !solo && !await visible(b,c)) continue;
          const from=squares[a],to=squares[c],guard=squares[b];
          if (!solo && (guard[0]-from[0])*(to[1]-from[1])===(guard[1]-from[1])*(to[0]-from[0])
              && distance(from,guard)+distance(guard,to)===distance(from,to)) continue;
          const edge=index(a,c);
          if (!travel.has(edge)) travel.set(edge,await allowedSegment(from,to));
          if (!travel.get(edge) || solo && !await safeLanding(c)) continue;
          if (c===goal) {candidate=first;break;}
          seen.add(id);
          queue.push({pair:solo?[c]:[b,c],first});
        }
        if (candidate) break;
      }
    }
    if (!candidate) break;
    const [from,to]=candidate.map(id=>squares[id]);
    const move={from,to,piece:"queensW",captured:await game.pieceAt(...to)};
    if (await accept(move,{travelling:true}) && isCurrent()) return move;
    // Intermediate waypoints are empty. With a king and its attacking slider
    // immediately to either side, the queen can only capture that attacker.
    if(solo&&await blocksSoloRoute?.(game,from,target))return null;
    rejected.add(candidate.join());
  }
  // Two surviving queens can end a register exchange so far apart that the
  // next move cannot reunite them on a common guard ray. Once the last
  // register is gone either may continue independently on safe waypoints.
  if(!solo&&isCurrent()&&allRegistersGone(game)){
    for(const at of [...pair].sort((a,b)=>distance(a,target)-distance(b,target))){
      const move=await findEscortedMove(game,[at],unique.values(),target,{accept,isCurrent,allowedSegment,loneChecked,checkpoint,exchange});
      if(move)return move;
    }
  }
  return null;
}
