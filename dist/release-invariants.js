// Original-construction invariants shared by the finite strategy, audit and GUI.
// Sliding-piece witnesses stop at one square: a slider has any legal move iff
// an adjacent ray square is empty or occupied by the other colour.
import {authoredWhiteCaptureExceptions,isAuthoredWhiteCapture} from "./white-guardian-exceptions.js";
import {trackReleaseInvariantActors} from "./release-actor-tracking.js";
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
  return {version:3,source:template.source,actors,captureExceptions,kingShuffles,blueEntranceExemptActors,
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

function setupBoard(board,history) {
  const before=new Map(board);
  for(let n=history.length-1;n>=0;n--){const m=history[n];
    if((m.pass||m.kind==="wait")&&!m.from&&!m.to&&!m.piece&&!m.captured)continue;
    before.delete(key(m.to));if(m.captured)before.set(key(m.to),m.captured);before.set(key(m.from),m.piece);
  }
  return before;
}

function trackedActors(board,{baseline,history=[],actorLocations=null}) {
  const starts=actorLocations??releaseInvariantActorLocations(setupBoard(board,history),{baseline});
  return trackReleaseInvariantActors(baseline.actors,starts,history);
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
  for(const {actor,at,captured,moved,forbiddenRookMove}of trackedActors(board,options)) {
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
  const to=move.to,fromKey=key(move.from),toKey=key(to),mover=move.piece??board.get(fromKey);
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

export function checkReleaseMove(board,move,options) {
  const before=checkReleaseInvariants(board,options);
  if(!before.ok)return before; // A forbidden earlier release cannot be repaired away.
  const piece=move.piece??board.get(key(move.from)),captured=board.get(key(move.to))??null;
  const actual={...move,piece,captured},violations=[];
  if(colour(piece)==="W"&&captured==="bishopsB") {
    const actor=trackedActors(board,options).find(s=>s.actor.gateBishop&&same(s.at,move.to));
    if(actor&&!isAuthoredWhiteCapture(actual,options.baseline.captureExceptions)){const defenders=blackDefendersAfterWhiteCapture(board,actual);if(defenders.length)violations.push({kind:"defended-gate-bishop-capture",origin:[...actor.actor.origin],from:[...move.from],to:[...move.to],piece,captured,defenders});}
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
