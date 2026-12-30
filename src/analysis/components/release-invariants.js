// Original-construction invariants shared by the finite strategy, audit and GUI.
// Sliding-piece witnesses stop at one square: a slider has any legal move iff
// an adjacent ray square is empty or occupied by the other colour.
import {authoredWhiteCaptureExceptions,isAuthoredWhiteCapture,unrestrictedWhiteCaptureSquares,isUnrestrictedWhiteCaptureSquare} from "../../strategy/white/white-guardian-exceptions.js";
import {releasePrefix,trackReleaseInvariantActors} from "./release-actor-tracking.js";
import {BLUE_ENTRANCE_EXEMPT_ACTORS} from "./black-component-criteria.js";
const straight=[[1,0],[-1,0],[0,1],[0,-1]];
const diagonal=[[1,1],[1,-1],[-1,1],[-1,-1]];
const around=[...straight,...diagonal];
const knight=[[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
const key=p=>p.join(","),point=k=>k.split(",").map(Number);
const colour=p=>p?.endsWith("B")?"B":p?.endsWith("W")?"W":null;
const add=(v,d)=>typeof v==="bigint"?v+BigInt(d):v+d;
const same=(a,b)=>a&&b&&(a.length===2&&b.length===2&&a[0]===b[0]&&a[1]===b[1]||key(a)===key(b));
const compare=(a,b)=>a.from[1]-b.from[1]||a.from[0]-b.from[0]||a.piece.localeCompare(b.piece);

export function pieceMobilityOffsets(piece) {
  const kind=piece?.replace(/[WB]$/,"");
  return (kind==="rooks"?straight:kind==="bishops"?diagonal:kind==="knights"?knight:
    kind==="queens"||kind==="kings"?around:[]).map(p=>[...p]);
}

// This is an existence certificate, not the full list of a slider's moves.
export function mobilityDestinations(board,from,piece) {
  return pieceMobilityOffsets(piece).map(([dx,dy])=>[add(from[0],dx),add(from[1],dy)])
    .filter(to=>colour(board.get(key(to)))!==colour(piece));
}

export function compileReleaseInvariants(template,{initialBoard=null,gateBishopGroups=[],parts=null}={}) {
  const board=initialBoard??new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  parts??=[{source:template.source,offset:[0,0]}];
  const captureExceptions=parts.flatMap(part=>authoredWhiteCaptureExceptions(part.source,part.offset));
  const blueEntranceExemptActors=parts.flatMap(part=>BLUE_ENTRANCE_EXEMPT_ACTORS.filter(rule=>rule.source===part.source).flatMap(rule=>{
    const origin=rule.localOrigin.map((n,i)=>n+part.offset[i]),id=key(origin);
    return board.get(id)===rule.piece?[{id,origin,piece:rule.piece,source:rule.source}]:[];
  }));
  const kingShuffles=parts.filter(part=>part.source==="state_caps/halt_state_top.txt").map(part=>{
    const shifted=p=>p.map((n,i)=>n+part.offset[i]);
    return {origin:shifted([25,19]),squares:[[25,19],[25,18]].map(shifted),rook:shifted([25,20])};
  });
  const groups=new Map();
  for(const group of gateBishopGroups)for(const origin of group)if(board.get(key(origin))==="bishopsB")
    groups.set(key(origin),group.map(p=>[...p]));
  const actors=[];
  for(const [at,piece]of board)if(colour(piece)==="B"&&piece!=="pawnsB") {
    const origin=point(at),initiallyImmobile=mobilityDestinations(board,origin,piece).length===0,gateBishop=groups.has(at);
    const kingShuffle=piece==="kingsB"?kingShuffles.find(rule=>same(rule.origin,origin)):null;
    const rookRule=piece==="rooksB"?kingShuffles.find(rule=>same(rule.rook,origin)):null;
    const rookShuffle=rookRule?{origin:[...origin],squares:[[...origin],[...rookRule.origin]]}:null;
    if(initiallyImmobile||gateBishop||kingShuffle||rookShuffle)actors.push({id:at,piece,origin,initiallyImmobile,gateBishop,
      ...(kingShuffle?{kingShuffle}:{}),...(rookShuffle?{rookShuffle}:{}),setupSquares:kingShuffle?.squares??rookShuffle?.squares??groups.get(at)??[origin]});
  }
  actors.sort((a,b)=>a.origin[1]-b.origin[1]||a.origin[0]-b.origin[0]);
  return {version:3,source:template.source,actors,captureExceptions,unrestrictedCaptureSquares:unrestrictedWhiteCaptureSquares(template.source,parts),kingShuffles,blueEntranceExemptActors,
    immobileActors:actors.filter(a=>a.initiallyImmobile),gateActors:actors.filter(a=>a.gateBishop)};
}

// The author permits this one original HALT rook to acquire legal moves, but
// its actual movements must stay within its two-square shuttle. All other
// originally immobile actors retain their zero-mobility requirement.
export function allowedInvariantActorMove(actor,move) {
  return Boolean(actor.rookShuffle&&move.piece===actor.piece
    &&actor.rookShuffle.squares.some(at=>same(at,move.from))&&actor.rookShuffle.squares.some(at=>same(at,move.to)));
}
export function invariantMobilityDestinations(board,actor,baseline,at=actor.origin) {
  return actor.rookShuffle?[]:mobilityDestinations(board,at,actor.piece);
}

// Locations refer to SETUP START. Actual history is replayed separately, so
// captures never transfer the original actor's identity to a replacement.
// Only an initially mobile gate bishop may use its authored alpha/beta setup.
export function releaseInvariantActorLocations(board,{baseline}) {
  const locations=new Map(),used=new Set();
  for(const actor of baseline.actors)if(board.get(actor.id)===actor.piece){locations.set(actor.id,[...actor.origin]);used.add(actor.id);}
  for(const actor of baseline.actors)if(!locations.has(actor.id)) {
    const candidates=(actor.rookShuffle||(actor.gateBishop||actor.kingShuffle)&&!actor.initiallyImmobile)?actor.setupSquares.filter(p=>board.get(key(p))===actor.piece&&!used.has(key(p))):[];
    const at=candidates.length===1?candidates[0]:null;locations.set(actor.id,at?[...at]:null);if(at)used.add(key(at));
  }
  return locations;
}

// Resolve setup relocations against the original position. Occupying an
// alternative gate square does not turn a second bishop into the original.
export function gateBishopStarts(original,setup,groups) {
  const actors=groups.flatMap(group=>group.filter(at=>original.get(key(at))==="bishopsB").map(origin=>({
    id:key(origin),origin,piece:"bishopsB",gateBishop:true,setupSquares:group,
    initiallyImmobile:mobilityDestinations(original,origin,"bishopsB").length===0
  })));
  const locations=releaseInvariantActorLocations(setup,{baseline:{actors}});
  const present=[...new Map([...locations.values()].filter(Boolean).map(at=>[key(at),at])).values()];
  return {
    gateBishopOrigins:present.sort((a,b)=>a[1]-b[1]||a[0]-b[0]),
    mobileGateBishopOrigins:actors.filter(actor=>!actor.initiallyImmobile).map(actor=>locations.get(actor.id)).filter(Boolean)
  };
}

// Phase baselines and original identity locations are immutable for the life
// of this audit. An unrelated hypothetical board still checks real occupancy
// at every untouched actor and every first-step square. Any uncertain actor
// goes through the ordinary full diagnostics, in their original order.
const phaseGeometry=new WeakMap();
export function prepareReleaseInvariantGeometry(baseline,actorLocations){
  const actors=baseline.actors.map(actor=>{
    const from=actorLocations.get(actor.id);
    return {actor,start:from?key(from):null,always:!from||actor.rookShuffle||actor.kingShuffle||actor.initiallyImmobile&&!same(from,actor.origin),
      blocked:from&&actor.initiallyImmobile?pieceMobilityOffsets(actor.piece).map(([dx,dy])=>key([add(from[0],dx),add(from[1],dy)])):[]};
  });
  phaseGeometry.set(baseline,{actorLocations,actors});
}
function uncertainPhaseActors(board,{baseline,actorLocations,history=[]}){
  const geometry=phaseGeometry.get(baseline);
  if(!geometry||geometry.actorLocations!==actorLocations)return undefined;
  const touched=new Set();
  for(const move of history)if(move.from&&move.to){touched.add(key(move.from));touched.add(key(move.to));}
  const result=[];
  for(const row of geometry.actors){
    if(row.always||touched.has(row.start)||board.get(row.start)!==row.actor.piece||row.blocked.some(at=>!board.get(at)?.endsWith("B")))result.push(row.actor);
  }
  return result;
}

export function releaseSetupBoard(board,history) {
  const before=new Map(board);
  for(let n=history.length-1;n>=0;n--){const m=history[n];
    // A deployment changes only its destination. Abstract outside turns
    // change neither square and never manufacture a local actor.
    if(m.to){
      if(m.captured)before.set(key(m.to),m.captured);
      else before.delete(key(m.to));
    }
    if(m.from)before.set(key(m.from),m.piece);
  }
  return before;
}

// Only setup squares can identify original actors. At a square touched by
// play the first departure identifies its original occupant, and a first
// arrival identifies the captured occupant (or an originally empty square).
// This gives the same view as undoing the entire history, without rebuilding
// thousands of remote squares for each local decision.
export function releaseHistoryLocations(board,history,baseline){
  const starts=new Map(),initial=new Map();
  for(const actor of baseline.actors){
    starts.set(actor.id,actor.origin);
    for(const at of actor.setupSquares??[])starts.set(key(at),at);
  }
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const [x,y] of starts.values()){
    if(x<minX)minX=x;
    if(y<minY)minY=y;
    if(x>maxX)maxX=x;
    if(y>maxY)maxY=y;
  }
  function remember(at,piece){
    if(!at||at[0]<minX||at[0]>maxX||at[1]<minY||at[1]>maxY)return;
    const square=key(at);
    if(starts.has(square)&&!initial.has(square))initial.set(square,piece);
  }
  const prefix=releasePrefix(history);
  if(prefix)for(const square of starts.keys()){
    const piece=prefix.initial(square);
    if(piece!==undefined)initial.set(square,piece);
  }
  for(const move of prefix?history.slice(prefix.length):history){
    remember(move.from,move.piece);
    remember(move.to,move.captured);
  }
  return releaseInvariantActorLocations({get:square=>initial.has(square)?initial.get(square):board.get(square)},{baseline});
}

function trackedActors(board,{baseline,history=[],actorLocations=null},actors=baseline.actors) {
  const starts=actorLocations??releaseInvariantActorLocations(releaseSetupBoard(board,history),{baseline});
  return trackReleaseInvariantActors(actors,starts,history);
}

// For a currently valid position, a Black move can newly free an originally
// immobile actor only by vacating one of its blocked mobility destinations.
// This returns candidate origins, not permission to omit audit replies.
export function immobileBlackReplyOrigins(board,options) {
  const origins=new Set();
  for(const {actor,at,captured} of trackedActors(board,options)) {
    if(!actor.initiallyImmobile||actor.rookShuffle||captured||!at)continue;
    for(const [dx,dy]of pieceMobilityOffsets(actor.piece)) {
      const square=key([add(at[0],dx),add(at[1],dy)]);
      if(colour(board.get(square))==="B")origins.add(square);
    }
  }
  return origins;
}

// Validate the current position. Call at setup and after EVERY actual ply;
// history tracks identity but is not a substitute for those intermediate checks.
// In particular replaying imported evidence must check each prefix, since a
// later blocker could otherwise hide an earlier forbidden mobility gain.
export function checkReleaseInvariants(board,options) {
  const violations=[];
  const candidates=uncertainPhaseActors(board,options);
  if(candidates?.length===0)return {ok:true,violations};
  for(const {actor,at,captured,moved,forbiddenRookMove}of trackedActors(board,options,candidates)) {
    const details={origin:[...actor.origin],from:at?[...at]:null,piece:actor.piece};
    if(forbiddenRookMove)violations.push({kind:"halt-rook-left-shuffle",...details,move:forbiddenRookMove,
      reason:"The original HALT rook moved outside its (25,20)/(25,19) shuttle."});
    else if(actor.initiallyImmobile&&moved&&!actor.rookShuffle)violations.push({kind:"initially-immobile-black-piece-moved",...details});
    if(captured)continue;
    if(!at||board.get(key(at))!==actor.piece){violations.push({kind:"release-actor-identity-unknown",...details});continue;}
    if(actor.rookShuffle&&!actor.rookShuffle.squares.some(square=>same(square,at))&&!forbiddenRookMove)
      violations.push({kind:"halt-rook-left-shuffle",...details});
    if(actor.initiallyImmobile){const destinations=invariantMobilityDestinations(board,actor,options.baseline,at);if(destinations.length)violations.push({kind:"initially-immobile-black-piece-mobile",...details,to:destinations[0],destinations});}
    if(actor.kingShuffle&&!actor.kingShuffle.squares.some(square=>same(square,at))){
      const last=options.history?.at(-1),pending=options.allowPendingKingCapture!==false&&last?.piece==="kingsB"&&same(last.to,at);
      if(!pending)violations.push({kind:"halt-king-left-shuffle",...details,
        reason:"The HALT king left (25,19)/(25,18) without an immediate White capture."});
    }
  }
  return {ok:violations.length===0,violations};
}

// Defense is measured AFTER the proposed capture. Vacating the White origin
// can discover a defender which did not attack the bishop before the capture.
export function blackDefendersAfterWhiteCapture(board,move) {
  const to=move.to,fromKey=key(move.from),toKey=key(to);
  const bounds=board.occupiedBounds;
  if(bounds && Math.max(bounds.maxX-bounds.minX,bounds.maxY-bounds.minY)<=4096 &&
      to[0]>=bounds.minX && to[0]<=bounds.maxX && to[1]>=bounds.minY && to[1]<=bounds.maxY) {
    // All occupants lie in this rectangle. Look past the vacated White origin
    // before deciding which piece, if any, is the first defender on each ray.
    const result=[];
    for(const [dx,dy] of around) {
      for(let n=1;;n++) {
        const x=to[0]+dx*n,y=to[1]+dy*n;
        if(x<bounds.minX||x>bounds.maxX||y<bounds.minY||y>bounds.maxY)break;
        const at=`${x},${y}`;
        if(at===fromKey)continue;
        const piece=board.get(at);
        if(!piece)continue;
        if(piece==="queensB" || piece===(dx&&dy?"bishopsB":"rooksB") ||
            (n===1 && (piece==="kingsB" || (piece==="pawnsB" && dx!==0 && dy===1))))
          result.push({from:[x,y],to:[...to],piece});
        break;
      }
    }
    for(const [dx,dy] of knight) {
      const from=[to[0]+dx,to[1]+dy];
      if(board.get(key(from))==="knightsB")result.push({from,to:[...to],piece:"knightsB"});
    }
    return result.sort(compare);
  }
  const defenders=[],nearest=new Map();
  for(const [at,piece]of board) {
    if(at===fromKey||at===toKey)continue;
    const from=point(at),dx=to[0]-from[0],dy=to[1]-from[1],ax=Math.abs(dx),ay=Math.abs(dy);
    if(colour(piece)==="B") {
      if(piece==="pawnsB"&&ay===1&&dy===-1&&ax===1||piece==="knightsB"&&(ax===1&&ay===2||ax===2&&ay===1)||piece==="kingsB"&&Math.max(ax,ay)===1)
        defenders.push({from,to:[...to],piece});
    }
    if(dx===0||dy===0||ax===ay){const direction=`${Math.sign(dx)},${Math.sign(dy)}`,distance=Math.max(ax,ay),prior=nearest.get(direction);
      if(!prior||distance<prior.distance)nearest.set(direction,{from,piece,distance,diagonal:ax===ay});}
  }
  for(const item of nearest.values())if(colour(item.piece)==="B"&&(item.piece==="queensB"||item.piece===(item.diagonal?"bishopsB":"rooksB")))
    defenders.push({from:item.from,to:[...to],piece:item.piece});
  return defenders.sort(compare);
}

// The caller has established a diagonal bishop defense after capture. The
// only possible difference on that ray beforehand is White's occupied origin.
export function gateBishopsGuardedBeforeCapture(move,defender) {
  const dx=move.from[0]-move.to[0],dy=move.from[1]-move.to[1];
  const bx=defender.from[0]-move.to[0],by=defender.from[1]-move.to[1];
  return !(Math.abs(dx)===Math.abs(dy)&&Math.sign(dx)===Math.sign(bx)&&Math.sign(dy)===Math.sign(by)&&Math.abs(dx)<Math.abs(bx));
}

export function gateBishopCaptureDefenders(board,move,stateQueenCapture,isMobileGateAt,authoredException=false) {
  if(authoredException&&!stateQueenCapture)return [];
  const defenders=blackDefendersAfterWhiteCapture(board,move);
  if(!defenders.length||stateQueenCapture&&!authoredException)return defenders;
  const mobileTarget=isMobileGateAt(move.to);
  const guardsPartner=d=>mobileTarget&&d.piece==="bishopsB"&&isMobileGateAt(d.from)&&gateBishopsGuardedBeforeCapture(move,d);
  if(authoredException)return defenders.filter(guardsPartner);
  const partner=defenders.find(guardsPartner);
  return defenders.filter(d=>d!==partner);
}

export function checkReleaseMove(board,move,options) {
  const before=checkReleaseInvariants(board,options);
  if(!before.ok)return before; // A forbidden earlier release cannot be repaired away.
  const piece=move.piece??board.get(key(move.from)),captured=board.get(key(move.to))??null;
  const actual={...move,piece,captured},violations=[];
  if(colour(piece)==="W"&&captured==="bishopsB"&&!isUnrestrictedWhiteCaptureSquare(move.to,options.baseline)) {
    const gates=trackedActors(board,options,options.baseline.gateActors).filter(s=>!s.captured&&s.at);
    const actor=gates.find(s=>same(s.at,move.to));
    if(actor){
      const defenders=gateBishopCaptureDefenders(board,actual,piece==="queensW"&&same(options.stateQueen,move.from),
        at=>gates.some(s=>!s.actor.initiallyImmobile&&same(s.at,at)),isAuthoredWhiteCapture(actual,options.baseline.captureExceptions));
      if(defenders.length)violations.push({kind:"defended-gate-bishop-capture",origin:[...actor.actor.origin],from:[...move.from],to:[...move.to],piece,captured,defenders});
    }
  }
  // The hypothetical check only reads occupancy. Avoid copying every fixed
  // template piece for each candidate; retain iteration for callers that must
  // reconstruct their setup because no actor-location baseline was supplied.
  const fromKey=key(move.from),toKey=key(move.to),after={
    get:at=>at===toKey?piece:at===fromKey?undefined:board.get(at),
    *[Symbol.iterator](){let written=false;
      for(const [at,occupant]of board)if(at!==fromKey){if(at===toKey){yield [at,piece];written=true;}else yield [at,occupant];}
      if(!written)yield [toKey,piece];
    },
  };
  violations.push(...checkReleaseInvariants(after,{...options,history:[...(options.history??[]),actual]}).violations);
  return {ok:violations.length===0,violations};
}
