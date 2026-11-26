import {chooseWhiteCapture,compileWhiteCapturePolicy,authoredGateBishopGroups,whiteCaptureViolation,rejectedWhiteCapture} from "../../strategy/white/white-strategy.js";
import {registerQueenBudget,deviationRegions,classifyDeviationSquare} from "../../analysis/components/black-deviation-regions.js";
import {localWhiteMainLineMove,WHITE_QUEEN_RELEASE_VERSION} from "../../strategy/release/white-queen-release.js";
import {chooseWhiteQueenReleaseResponse} from "../../strategy/release/white-queen-release-response.js";
import {jzDualGateCommitted} from "../../strategy/release/jz-dual-gate.js";
import {mandatoryJzGuardian} from "../../strategy/release/jz-guardian-priority.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "../../analysis/components/release-invariants.js";
import {compileGateBishopEntranceGeometry,checkBlackPieceEntrances} from "../../strategy/white/gate-bishop-entrance.js";
import {compileBlackComponentBoundary,checkBlackComponentBoundary,trackBlackComponentActors} from "../../analysis/components/black-component-boundary.js";
import {compileBlackInteriorPartition,checkBlackInteriorPartition} from "../../analysis/components/black-interior-partition.js";

const key=point=>point?.join(","),point=value=>value.split(",").map(Number);
const square=value=>Array.isArray(value) && value.length===2 && value.every(Number.isSafeInteger);
const color=piece=>piece?.at(-1);
const cloneMove=move=>({...move,from:[...move.from],to:[...move.to]});
const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const knightSteps=[[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
const inside=(at,b)=>at[0]>=b.minX&&at[0]<=b.maxX&&at[1]>=b.minY&&at[1]<=b.maxY;

function relocationRegion(regions,at) {
  if(!square(at))return null;
  const region=classifyDeviationSquare(regions,at);
  if(region==="exterior")return region;
  // Finite entrance thresholds do not grant setup access. Only the authored
  // outward ray itself may be used, including its inward endpoint.
  return region==="entry"&&(regions.entryRays??[]).some(ray=>at[0]===ray.x&&(at[1]-ray.y)*ray.direction>=0)?"ray":null;
}

function nearestRayPieces(board,origin,vacated=null) {
  const nearest=new Map();
  for(const [at,piece] of board) {
    if(at===vacated)continue;
    const p=point(at),dx=p[0]-origin[0],dy=p[1]-origin[1],distance=Math.max(Math.abs(dx),Math.abs(dy));
    if(!distance || (dx&&dy&&Math.abs(dx)!==Math.abs(dy)))continue;
    const direction=`${Math.sign(dx)},${Math.sign(dy)}`;
    if(!nearest.has(direction)||nearest.get(direction).distance>distance)nearest.set(direction,{piece,distance});
  }
  return nearest;
}

// Setup safety uses every actual White attack, including pieces that the
// programmed response policy elects not to move. The source queen is vacated.
export function guardedSandboxSquare(board,to,{vacated=null}={}) {
  if(!square(to))return true;
  const skip=vacated?key(vacated):null,nearest=nearestRayPieces(board,to,skip);
  for(const [direction,{piece,distance}] of nearest) {
    if(color(piece)!=="W")continue;
    const [dx,dy]=point(direction),diagonal=Boolean(dx&&dy);
    if(piece==="queensW" || piece==="rooksW"&&!diagonal || piece==="bishopsW"&&diagonal
      || piece==="kingsW"&&distance===1 || piece==="pawnsW"&&distance===1&&dy===-1&&dx!==0)return true;
  }
  return knightSteps.some(([dx,dy])=>board.get(key([to[0]+dx,to[1]+dy]))==="knightsW");
}

function nearbyExteriorQueens(board,regions,bounds,count) {
  if(!count)return [];
  const b=bounds,cx=Math.floor((b.minX+b.maxX)/2),cy=Math.floor((b.minY+b.maxY)/2),safe=new Map();
  const usable=at=>{
    const id=key(at);
    if(!safe.has(id))safe.set(id,!board.has(id)&&classifyDeviationSquare(regions,at)==="exterior"&&!guardedSandboxSquare(board,at));
    return safe.get(id);
  };
  // Search beside all four edges before moving farther from the component.
  // This keeps a long, thin middle tile's queens near it even when its left
  // flank is guarded along every rank.
  const limit=Math.ceil(Math.max(b.maxX-b.minX,b.maxY-b.minY)/2)+10;
  for(let distance=0;distance<=limit;distance++)for(const shift of distance?[distance,-distance]:[0]) {
    const starts=[[[b.minX-5,cy+shift],[0,1]],[[b.maxX+5,cy+shift],[0,1]],
      [[cx+shift,b.minY-5],[1,0]],[[cx+shift,b.maxY+5],[1,0]]];
    for(const [start,step] of starts) {
      const cluster=Array.from({length:count},(_,i)=>start.map((n,j)=>n+i*step[j]));
      if(cluster.every(usable))return cluster;
    }
  }
  // Beyond both coordinate extents, no finite component ray can reach this
  // adjacent cluster. The nearby search normally resolves much earlier.
  const fallback=Array.from({length:count},(_,i)=>[b.minX-5+i,b.minY-(b.maxX-b.minX+1)-8]);
  if(!fallback.every(usable))throw new Error("No safe adjacent exterior queen setup was found.");
  return fallback;
}

// Clip destination rays to the viewport, while checking all blockers between
// the selected piece and that viewport. Distance from the camera is irrelevant.
export function visibleSandboxMoves(board,from,bounds) {
  const piece=board.get(key(from)),moves=[];if(!piece)return moves;
  const add=to=>{if(square(to)&&inside(to,bounds)&&legalSandboxMove(board,from,to))moves.push(to);};
  if(!/^(queens|rooks|bishops)/.test(piece)) {
    const offsets=piece.startsWith("knights")?knightSteps:piece.startsWith("pawns")?
      [[0,color(piece)==="W"?1:-1],[-1,color(piece)==="W"?1:-1],[1,color(piece)==="W"?1:-1]]:directions;
    for(const [dx,dy] of offsets)add([from[0]+dx,from[1]+dy]);return moves;
  }
  const nearest=nearestRayPieces(board,from);
  for(const direction of piece.startsWith("rooks")?directions.slice(0,4):piece.startsWith("bishops")?directions.slice(4):directions) {
    let first=1,last=Number.MAX_SAFE_INTEGER;
    for(let axis=0;axis<2;axis++) {
      const d=direction[axis],lo=axis?bounds.minY:bounds.minX,hi=axis?bounds.maxY:bounds.maxX;
      if(!d){if(from[axis]<lo||from[axis]>hi)last=0;continue;}
      const one=(lo-from[axis])/d,two=(hi-from[axis])/d;
      first=Math.max(first,Math.ceil(Math.min(one,two)));last=Math.min(last,Math.floor(Math.max(one,two)));
    }
    const blocker=nearest.get(key(direction));
    if(blocker)last=Math.min(last,blocker.distance-(color(blocker.piece)===color(piece)?1:0));
    for(let distance=first;distance<=last;distance++) {
      const to=from.map((n,axis)=>n+distance*direction[axis]);if(square(to))moves.push(to);
    }
  }
  return moves;
}

export function arrangementBoard(template,arrangement={setup:[]}) {
  if(arrangement.contextId&&!arrangement.context)throw new Error(`Missing assembled context ${arrangement.contextId}.`);
  const board=new Map((arrangement.context?.pieces??template.pieces).map(([x,y,piece])=>[`${x},${y}`,piece]));
  for(const [at,piece] of arrangement.setup??[]) {
    if(!square(point(at)))throw new Error("The arrangement contains an invalid square.");
    if(piece===null)board.delete(at);else board.set(at,piece);
  }
  return board;
}

// Sparse segment checks keep even very long exterior moves independent of the
// distance crossed. The viewer's king-capture rules and one-step pawns apply.
export function legalSandboxMove(board,from,to) {
  if(!square(from) || !square(to))return false;
  const piece=board.get(key(from)),target=board.get(key(to));
  if(!piece || color(piece)===color(target))return false;
  const dx=to[0]-from[0],dy=to[1]-from[1],ax=Math.abs(dx),ay=Math.abs(dy);
  if(!Number.isSafeInteger(dx) || !Number.isSafeInteger(dy) || (!ax && !ay))return false;
  if(piece.startsWith("pawns"))return dy===(color(piece)==="W"?1:-1) && ax===(target?1:0);
  if(piece.startsWith("knights"))return (ax===1 && ay===2)||(ax===2 && ay===1);
  if(piece.startsWith("kings"))return Math.max(ax,ay)===1;
  const diagonal=ax===ay && ax>0,straight=(dx===0)!==(dy===0);
  if(!((piece.startsWith("queens") && (diagonal||straight)) || (piece.startsWith("bishops") && diagonal)
    || (piece.startsWith("rooks") && straight)))return false;
  const direction=[Math.sign(dx),Math.sign(dy)],length=Math.max(ax,ay);
  for(const at of board.keys()) {
    const p=point(at),offset=[p[0]-from[0],p[1]-from[1]],distance=direction[0]?offset[0]*direction[0]:offset[1]*direction[1];
    if(distance>0 && distance<length && offset.every((n,i)=>n===distance*direction[i]))return false;
  }
  return true;
}

function apply(board,move) {if(!move.from)return;board.delete(key(move.from));board.set(key(move.to),move.piece);}
function reverse(board,move) {
  if(!move.from)return;
  board.set(key(move.from),move.piece);
  if(move.captured)board.set(key(move.to),move.captured);else board.delete(key(move.to));
}

function invariantStop(check,stage,rejectedCandidate=null) {
  const certain=check.violations.filter(violation=>!violation.requiresAdjoiningGeometry),
    violations=certain.length?certain:check.violations,contextRequired=!certain.length;
  const reason=violations.map(violation=>{
    if(violation.kind==="defended-gate-bishop-capture")return `White cannot capture the defended gate bishop on (${violation.to}).`;
    if(violation.kind==="release-actor-identity-unknown")return `The original Black ${violation.piece.replace(/sB$/,"")} at (${violation.origin}) has no verified identity in this setup.`;
    if(violation.kind==="halt-rook-left-shuffle")return "The original HALT rook moved outside (25,20)/(25,19).";
    if(violation.kind==="halt-king-left-shuffle")return "The HALT king left (25,19)/(25,18) without an immediate White capture.";
    if(violation.kind==="black-piece-on-entrance-ray")return `The local Black ${violation.piece.replace(/sB$/,"")} occupies blue entrance (${violation.from}).`;
    if(violation.kind==="black-pawn-survived-entrance")return `White's next move did not capture the local Black pawn on blue entrance (${violation.from}).`;
    if(violation.kind==="black-piece-reached-component-boundary")return violation.setup?
      `The conditional setup places the Black ${violation.piece.replace(/sB$/,"")} on or beyond its original component edge at (${violation.to}).`:
      violation.requiresAdjoiningGeometry?`The Black ${violation.piece.replace(/sB$/,"")} moved beyond its original component to (${violation.to}), but the path or landing needs adjoining geometry.`:
      `The Black ${violation.piece.replace(/sB$/,"")} actually moved onto or beyond its original component edge at (${violation.to}).`;
    if(violation.kind?.includes("interior"))return `The original Black ${violation.piece.replace(/sB$/,"")} from (${violation.origin}) ${violation.actualMovePlayed?"crossed":"can reach"} another interior at (${violation.to}).`;
    if(violation.kind==="black-component-owner-unknown")return `The original component owner of the Black ${violation.piece.replace(/sB$/,"")} at (${violation.from}) is unknown.`;
    if(violation.kind==="black-component-actor-identity-unknown")return `The original Black ${violation.piece.replace(/sB$/,"")} at (${violation.origin}) has no verified identity in this position.`;
    return `The originally immobile Black ${violation.piece.replace(/sB$/,"")} at (${violation.origin}) ${violation.to?`now has a legal move to (${violation.to})`:"has moved"}.`;
  }).join(" ");
  const threat=violations.find(violation=>violation.threatenedMove);
  return {status:contextRequired?"context-required":"release-invariant-violation",invariantFailure:!contextRequired,reason,
    analysis:{stage,violations,...(threat?{threatenedMove:threat.threatenedMove,threatenedMovePlayed:false}:{}),
      ...(rejectedCandidate?{rejectedCandidate:cloneMove(rejectedCandidate)}:{})}};
}

export class BlackDeviationSession {
  constructor({template,arrangement={id:"initial",label:"Initial arrangement",setup:[]},policy=null,regions=null,queenBudget=registerQueenBudget(template),queenStops=[],stateQueen=null}) {
    this.template=template;this.arrangement=arrangement;
    this.bounds={minX:0,minY:0,maxX:template.width-1,maxY:template.height-1};
    this.componentBoard=arrangementBoard(template,arrangement);
    // Freeze the original construction's actors before any phase/setup edits.
    // Joined corridors supply their complete original neighboring geometry.
    const original=new Map((arrangement.context?.pieces??template.pieces).map(([x,y,piece])=>[`${x},${y}`,piece]));
    const parts=arrangement.context?.parts??[{source:template.source,offset:[0,0]}];
    const gateBishopGroups=arrangement.context?.parts?parts.flatMap(part=>authoredGateBishopGroups(part.source)
      .map(group=>group.map(at=>at.map((n,i)=>n+part.offset[i])))):template.gateBishopGroups??authoredGateBishopGroups(template.source);
    this.invariantBaseline=compileReleaseInvariants(template,{initialBoard:original,gateBishopGroups,parts});
    this.regions=regions?{...regions,bounds:regions.bounds??this.bounds}:deviationRegions(template);
    const components=(arrangement.context?.parts??[]).map(part=>part.regions?part:{...part,regions:deviationRegions({...part,
      pieces:[...original].map(([at,piece])=>[...point(at),piece]).filter(([x,y])=>x>=part.offset[0]&&x<part.offset[0]+part.width
        &&y>=part.offset[1]&&y<part.offset[1]+part.height).map(([x,y,piece])=>[x-part.offset[0],y-part.offset[1],piece])})});
    this.entranceGeometry=compileGateBishopEntranceGeometry({regions:this.regions,components});
    this.interiorComponents=components;
    if(arrangement.context&&!policy)throw new Error("An assembled arrangement needs its composite White capture policy.");
    this.policy=policy??compileWhiteCapturePolicy({...template,exposureTemplate:template,pieces:[...this.componentBoard].map(([at,piece])=>[...point(at),piece])});
    this.basePolicy=this.policy;this.baseComponentBoard=new Map(this.componentBoard);
    this.queenStops=queenStops.filter(square).map(at=>[...at]);this.stateQueenOrigin=null;
    const residents=[...this.componentBoard].filter(([,piece])=>piece==="queensB").map(([at])=>point(at));
    if(residents.length>queenBudget)throw new Error("The arrangement exceeds this component's register-queen budget.");
    this.queens=residents.map((at,i)=>({id:`Q${i+1}`,initial:[...at],resident:true}));
    const exterior=nearbyExteriorQueens(this.componentBoard,this.regions,this.bounds,queenBudget-residents.length);
    for(let index=residents.length;index<queenBudget;index++)
      this.queens.push({id:`Q${index+1}`,initial:exterior[index-residents.length],resident:false});
    this.turns=[];this.cursor=0;this.outcome=null;this.reset();
    if(stateQueen){const result=this.configureStateQueen(stateQueen);if(!result.ok)throw new Error(result.message);}
  }
  get history() {return this.turns.slice(0,this.cursor).flatMap(turn=>[turn.black,...(turn.white?.from?[turn.white]:[])]);}
  get canUndo(){return this.cursor>0;}
  get canRedo(){return this.cursor<this.turns.length;}
  get releaseComplete(){return this.turns[this.cursor-1]?.releaseComplete===true;}
  get releaseStopped(){return Boolean(this.setupFailure)||this.turns[this.cursor-1]?.white?.kind==="stopped";}
  get releaseStatus(){return this.turns[this.cursor-1]?.release??this.setupFailure??null;}
  // Derive the playable phase from the selected turn. Undo and seek can
  // reopen a stopped branch, and a queen's endpoint can also capture a king.
  get phase() {
    if (this.outcome) return "game-over";
    if (this.releaseComplete) return "release-complete";
    if (this.releaseStopped) return "stopped";
    return "black-turn";
  }
  invariantOptions(history=this.history){return {baseline:this.invariantBaseline,actorLocations:this.invariantActorLocations,history};}
  checkPosition(board,history,{includeEntranceContext=true,allowPendingPawnCapture=true,...options}={}) {
    const invariants=checkReleaseInvariants(board,{...this.invariantOptions(history),...options});
    if(!invariants.ok)return invariants;
    const tracking={baseline:this.boundaryBaseline,history,trackedStates:trackBlackComponentActors(this.boundaryBaseline,this.boundaryBaseline.actorLocations,history,this.interiorBaseline)};
    const entrances=checkBlackPieceEntrances(board,{...tracking,geometry:this.entranceGeometry,allowPendingPawnCapture});
    const boundaries=checkBlackComponentBoundary(board,tracking);
    const interiors=checkBlackInteriorPartition(board,{...tracking,baseline:this.interiorBaseline,boundary:this.boundaryBaseline,blackToMove:!allowPendingPawnCapture});
    const all=[...entrances.violations,...boundaries.violations,...interiors.violations];
    const violations=includeEntranceContext?all:all.filter(violation=>!violation.requiresAdjoiningGeometry);
    return {ok:violations.length===0,violations};
  }
  get stateQueenPosition() {
    if(!this.stateQueenOrigin)return null;
    let at=[...this.stateQueenOrigin];
    for(const move of this.history) {
      if(key(move.from)===key(at))at=move.to;
      else if(move.captured&&key(move.to)===key(at))return null;
    }
    return this.board.get(key(at))==="queensW"?[...at]:null;
  }
  configureStateQueen(to=null,{restart=false}={}) {
    if(this.turns.length&&!restart)return {ok:false,message:"Reset the experiment before changing the state queen setup."};
    const board=new Map(this.baseComponentBoard),oldOrigins=this.basePolicy.stateQueenOrigins??[];
    if(to) {
      if(!square(to)||!inside(to,this.bounds)||(!this.queenStops.some(at=>key(at)===key(to))
        &&!["interior","transit"].includes(classifyDeviationSquare(this.regions,to))))
        return {ok:false,message:"Place the state queen on an empty interior square or a recorded local stop."};
      if(board.has(key(to))&&!(board.get(key(to))==="queensW"&&oldOrigins.some(at=>key(at)===key(to))))
        return {ok:false,message:"The state queen setup square is occupied. No component piece may be replaced."};
      if(this.queens.some(queen=>!queen.resident&&key(queen.initial)===key(to)))
        return {ok:false,message:"A register queen already occupies that setup square."};
      for(const origin of oldOrigins)if(board.get(key(origin))==="queensW")board.delete(key(origin));
      board.set(key(to),"queensW");
    }
    this.stateQueenOrigin=to?[...to]:null;this.componentBoard=board;
    this.policy=to?{...this.basePolicy,stateQueenOrigins:[[...to]],actors:[
      ...this.basePolicy.actors.filter(actor=>!oldOrigins.some(at=>key(at)===key(actor.origin))),
      {origin:[...to],piece:"queensW",enabled:false,role:"state-queen",captureRule:"queen-rays"}
    ]}:this.basePolicy;
    this.reset();
    return {ok:true,message:this.setupFailure?`Invalid setup: ${this.setupFailure.reason} The setup remains visible, but play is stopped.`:
      to?`State queen placed at (${to}). This is an experimental setup, not a claim of main-line reachability.`:"State queen probing is off. The recorded arrangement is restored."};
  }
  queenReleaseRequest(from,to,{pass=false}={}) {
    if(!this.stateQueenOrigin||this.phase!=="black-turn"||!pass&&(!square(from)||color(this.board.get(key(from)))!=="B"
      ||!legalSandboxMove(this.board,from,to)||this.board.get(key(to))==="kingsW"))return null;
    const black=pass?{side:"B",kind:"pass",pass:true,reason:"Human Black pass: an abstract move elsewhere."}:{side:"B",from:[...from],to:[...to],piece:this.board.get(key(from)),captured:this.board.get(key(to))??null};
    const board=new Map(this.board);apply(board,black);const history=[...this.history,black];
    if(!this.checkPosition(board,history).ok)return null;
    const continuation=[...this.turns.slice(0,this.cursor)].reverse().find(turn=>turn.white?.release)?.white.release??null;
    const guardianCapture=chooseWhiteCapture(board,black,this.policy,{...this.invariantOptions(history),remainingQueenBudget:this.remainingRegisterQueens});
    if(guardianCapture.exposedQueenPriority)return null;
    const active=continuation?.version===WHITE_QUEEN_RELEASE_VERSION&&continuation.source===this.template.source;
    const beforeQueen=this.stateQueenPosition,stateQueen=beforeQueen&&key(to)!==key(beforeQueen)?beforeQueen:null;
    const committed=jzDualGateCommitted(this.template,history,this.stateQueenOrigin);
    // During a release, a newly freed wall queen may already supply the
    // requested endpoint. Keep queen captures and Black-king captures first;
    // otherwise let the release policy compare that endpoint with a further
    // non-queen guardian capture, retaining the capture when no endpoint exists.
    if(guardianCapture.ok&&(!active||guardianCapture.authoredCaptureException||guardianCapture.piece==="queensW"||guardianCapture.captured==="kingsB")&&
        (!committed||mandatoryJzGuardian(guardianCapture,black,this.regions)))return null;
    if(!stateQueen&&!continuation&&!committed)return null;
    return {board:[...board],options:{template:this.template,stateQueen,stateQueenOrigin:this.stateQueenOrigin,history,
      policy:this.policy,regions:this.regions,baseline:this.invariantBaseline,actorLocations:this.invariantActorLocations,interiorSetup:this.interiorSetup,
      continuation,remainingQueenBudget:this.remainingRegisterQueens,...(guardianCapture.ok?{guardianCapture}:{}),
      mainLineMove:localWhiteMainLineMove(this.template,stateQueen,board)}};
  }
  get stationaryPawns() {
    const locations=new Set(this.policy.actors.filter(actor=>actor.role==="stationary-pawn"&&actor.piece==="pawnsW").map(actor=>key(actor.origin)));
    for(const move of this.history) {
      const moving=locations.delete(key(move.from));locations.delete(key(move.to));
      if(moving)locations.add(key(move.to));
    }
    return locations;
  }
  get relocationUnlocked(){return !this.outcome&&!this.releaseStopped&&!this.turns.slice(0,this.cursor).some(turn=>turn.white?.from);}
  get remainingRegisterQueens(){return this.queens.filter(queen=>this.queenPosition(queen.id)).length;}
  outside(at){return square(at) && (at[0]<this.bounds.minX || at[0]>this.bounds.maxX || at[1]<this.bounds.minY || at[1]>this.bounds.maxY);}
  queenPosition(id) {
    const queen=this.queens.find(item=>item.id===id);if(!queen)return null;
    let at=[...queen.initial];
    for(const move of this.history) {
      if(key(move.from)===key(at))at=move.to;
      else if(move.captured && key(move.to)===key(at))return null;
    }
    return [...at];
  }
  placeQueen(id,to) {
    if(this.turns.length) return {ok:false,message:"Restart the experiment before changing exterior setup."};
    const queen=this.queens.find(item=>item.id===id);
    if(!queen || queen.resident)return {ok:false,message:"Only supplied exterior queens can be placed during setup."};
    if(!relocationRegion(this.regions,to))return {ok:false,message:"Place this queen on exterior space or an entrance ray, away from interior squares and other entrance thresholds."};
    if(this.board.has(key(to)) && key(to)!==key(queen.initial))return {ok:false,message:"That setup square is occupied."};
    if(guardedSandboxSquare(this.board,to,{vacated:queen.initial}))return {ok:false,message:"That setup square is guarded by a White piece."};
    this.board.delete(key(queen.initial));queen.initial=[...to];this.board.set(key(to),"queensB");
    this.checkSetupInvariants();
    return {ok:true,message:this.setupFailure?`Invalid setup: ${this.setupFailure.reason} Play is stopped.`:
      `${id} placed at (${to}). This is setup, not a chess move.`};
  }
  relocationCheck(from,to) {
    if(!this.relocationUnlocked)return {ok:false,message:"Exterior relocation is locked after White's first response. Undo that response or reset to unlock it."};
    if(!square(from)||!square(to)||key(from)===key(to))return {ok:false,message:"Choose a different exterior or entrance-ray square with exact integer coordinates."};
    if(this.board.get(key(from))!=="queensB"||!this.queens.some(queen=>this.queenPosition(queen.id)?.join(",")===key(from)))
      return {ok:false,message:"Only register queens can use exterior relocation."};
    const sourceRegion=relocationRegion(this.regions,from);
    if(!sourceRegion||!relocationRegion(this.regions,to))
      return {ok:false,message:"Relocation requires exterior squares or entrance rays. Interior squares and other entrance thresholds require a legal chess move."};
    if(sourceRegion==="ray"&&guardedSandboxSquare(this.board,from))
      return {ok:false,message:"This entrance-ray square is guarded by a White piece. Use a legal chess move to leave it."};
    if(this.board.has(key(to)))return {ok:false,message:"Relocation cannot capture or use an occupied square."};
    if(guardedSandboxSquare(this.board,to,{vacated:from}))return {ok:false,message:"That destination is guarded by a White piece. Only a legal chess move can enter it."};
    return {ok:true};
  }
  reset() {
    this.board=new Map(this.componentBoard);
    for(const queen of this.queens)if(!queen.resident)this.board.set(key(queen.initial),"queensB");
    this.turns=[];this.cursor=0;this.outcome=null;
    this.checkSetupInvariants();
  }
  checkSetupInvariants() {
    this.invariantActorLocations=releaseInvariantActorLocations(this.board,{baseline:this.invariantBaseline});
    this.interiorSetup={pieces:[...this.board].map(([at,piece])=>[...point(at),piece]),
      ...(this.interiorComponents.length?{parts:this.interiorComponents,blackActorOwners:this.arrangement.context?.blackActorOwners}:{})};
    this.boundaryBaseline=compileBlackComponentBoundary(this.template,{board:this.board,parts:this.arrangement.context?.parts,
      ownerBySquare:this.arrangement.context?.blackActorOwners,originalActors:this.invariantBaseline.actors,actorLocations:this.invariantActorLocations});
    this.interiorBaseline=compileBlackInteriorPartition({boundary:this.boundaryBaseline,regions:this.regions,parts:this.interiorComponents});
    const invariant=this.checkPosition(this.board,[],{includeEntranceContext:false,allowPendingPawnCapture:false});
    this.setupFailure=invariant.ok?null:invariantStop(invariant,"setup");
  }
  pass(options={}) {return this.play(null,null,{...options,pass:true});}
  play(from,to,{releaseReply,pass=false}={}) {
    switch (this.phase) {
      case "game-over":
        return {ok:false,message:"This experiment ended with a king capture. Undo or reset to continue."};
      case "release-complete":
        return {ok:false,message:"The first non-state White queen has moved. This completes the local release test. Undo or Reset to explore another branch."};
      case "stopped":
        return {ok:false,message:`Play is stopped. ${this.releaseStatus?.reason??"White's prescribed capture is unsafe."} Undo, Reset or select another setup.`};
    }
    if(!pass&&(!square(from) || color(this.board.get(key(from)))!=="B"))return {ok:false,message:"Select a Black piece to move."};
    if(!pass&&!legalSandboxMove(this.board,from,to)) {
      const allowed=this.relocationCheck(from,to);
      if(!allowed.ok)return {ok:false,message:`Illegal move. ${allowed.message}`};
      const black={side:"B",kind:"relocation",from:[...from],to:[...to],piece:"queensB",captured:null};
      const turn={kind:"relocation",black,white:null,outcome:null};apply(this.board,black);
      const invariant=this.checkPosition(this.board,[...this.history,black]);
      if(!invariant.ok){turn.release=invariantStop(invariant,"after-relocation");
        turn.white={side:"W",kind:"stopped",reason:turn.release.reason,releaseStatus:turn.release};}
      this.turns.splice(this.cursor);this.turns.push(turn);this.cursor++;
      return {ok:true,turn,message:turn.release?`Queen relocated; play is stopped. ${turn.release.reason}`:
        "Queen relocated. This is setup, not a chess move; White has not responded."};
    }
    const black=pass?{side:"B",kind:"pass",pass:true,reason:"Human Black pass: an abstract move elsewhere."}:{side:"B",from:[...from],to:[...to],piece:this.board.get(key(from)),captured:this.board.get(key(to))??null};
    const board=new Map(this.board);apply(board,black);
    const history=[...this.history,black],afterBlack=this.checkPosition(board,history);
    let white=null,responseStatus=null,outcome=afterBlack.ok&&black.captured==="kingsW"?{winner:"B",reason:"Black captured White's king."}:null;
    if(!afterBlack.ok){responseStatus=invariantStop(afterBlack,"after-black");white={side:"W",kind:"stopped",reason:responseStatus.reason,releaseStatus:responseStatus};}
    else if(!outcome) {
      let reply=chooseWhiteCapture(board,black,this.policy,{...this.invariantOptions([...this.history,black]),remainingQueenBudget:this.remainingRegisterQueens});
      if(this.stateQueenOrigin&&reply.captured!=="kingsB") {
        const request=this.queenReleaseRequest(from,to,{pass});
        if(request)reply=releaseReply??chooseWhiteQueenReleaseResponse(new Map(request.board),request.options).reply;
      }
      // Conservative planner diagnostics can reject a candidate for targeting
      // blue. That conservative planning stop is not an actual entry failure.
      const preventiveStop=!reply.ok&&reply.status==="unsafe-guardian-capture"&&reply.analysis?.violations?.length
        &&reply.analysis.violations.every(v=>v.kind==="black-piece-can-reach-entrance");
      if(preventiveStop)reply={...reply,status:"bounded-no-local-plan",invariantFailure:false,release:undefined,
        reason:"White's conservative planner rejected a candidate that targets blue. No supported continuation was selected; no actual blue entry has occurred.",
        analysis:{...reply.analysis,hypotheticalPreventiveCheck:true}};
      if(reply.status)responseStatus={status:reply.status,reason:reply.reason,limits:reply.limits,candidateCount:reply.candidateCount,
        ...(reply.guardianCaptureRejected?{guardianCaptureRejected:true}:{}),
        ...(reply.analysis?{analysis:reply.analysis}:{}),...(reply.invariantFailure!==undefined?{invariantFailure:Boolean(reply.invariantFailure)}:{})};
      if(reply.ok) {
        const target=board.get(key(reply.to))??null;
        const haltQuiet=reply.role==="halt-continuation"&&reply.piece==="queensW"&&reply.captured===null&&target===null;
        const releaseQuiet=this.stateQueenOrigin&&(reply.release||reply.role==="main-line-continuation")&&target===null;
        if(color(reply.piece)!=="W" || board.get(key(reply.from))!==reply.piece || target!==(reply.captured??null)
          || (!haltQuiet&&!releaseQuiet&&color(target)!=="B") || !legalSandboxMove(board,reply.from,reply.to))
          throw new Error("The local White policy returned an invalid response.");
        const unsafe=whiteCaptureViolation(board,reply,this.policy,{...this.invariantOptions(history),remainingQueenBudget:this.remainingRegisterQueens});
        const invariant=unsafe||reply.captured==="kingsB"?{ok:true}:checkReleaseMove(board,reply,{...this.invariantOptions(history),stateQueen:this.stateQueenPosition});
        if(unsafe||!invariant.ok){responseStatus=unsafe?rejectedWhiteCapture(unsafe,reply):invariantStop(invariant,"white-response",reply);
          white={side:"W",kind:"stopped",reason:responseStatus.reason,releaseStatus:responseStatus};
        }else{
          white={...cloneMove(reply),side:"W"};apply(board,white);
          const afterWhite=white.captured==="kingsB"?{ok:true}:this.checkPosition(board,[...history,white],{allowPendingKingCapture:false,allowPendingPawnCapture:false});
          if(!afterWhite.ok){responseStatus=invariantStop(afterWhite,"after-white");
            white={...white,kind:"stopped",reason:responseStatus.reason,releaseStatus:responseStatus,release:responseStatus};
          }else if(white.captured==="kingsB")outcome={winner:"W",reason:"White captured Black's king."};
        }
      } else white={side:"W",kind:preventiveStop||reply.guardianCaptureRejected||reply.status==="unsafe-guardian-capture"||reply.invariantFailure||
        jzDualGateCommitted(this.template,history,this.stateQueenOrigin)?"stopped":"pass",reason:reply.reason,
        ...(reply.release?{release:reply.release}:{}),...(responseStatus?{releaseStatus:responseStatus}:{})};
    }
    if(!outcome&&white?.kind==="pass"){const settled=this.checkPosition(board,history,{allowPendingKingCapture:false,allowPendingPawnCapture:false});
      if(!settled.ok){responseStatus=invariantStop(settled,"after-white-pass");white={side:"W",kind:"stopped",reason:responseStatus.reason,releaseStatus:responseStatus};}}
    const stateQueen=this.stateQueenPosition,releaseComplete=Boolean(this.stateQueenOrigin&&white?.kind!=="stopped"&&white?.piece==="queensW"&&white.from&&(!stateQueen||key(white.from)!==key(stateQueen)));
    const release=white?.release??responseStatus??(releaseComplete?{status:"endpoint",reason:"The first non-state White queen has moved."}:null);
    const turn={black,white,outcome,...(this.stateQueenOrigin||responseStatus?{releaseComplete,release}:{})};this.turns.splice(this.cursor);this.turns.push(turn);this.cursor++;this.board=board;this.outcome=outcome;
    return {ok:true,turn,message:outcome?.reason??(releaseComplete?"The first non-state White queen has moved. Local release endpoint reached.":white.kind==="stopped"?
      `White's release continuation is stopped. ${white.reason} Undo or Reset to explore another branch.`:white.kind==="pass"?
      `White passes under the sandbox convention. ${white.release||responseStatus?`${white.reason} `:""}Black may move again.`:white.release||responseStatus?`${white.reason} Black may move again.`:white.role==="halt-continuation"?"White played the prescribed HALT continuation. Black may move again.":"White played the prescribed local capture. Black may move again.")};
  }
  undo() {
    if(!this.canUndo)return false;
    const turn=this.turns[--this.cursor];if(turn.white?.from)reverse(this.board,turn.white);reverse(this.board,turn.black);
    this.outcome=this.turns[this.cursor-1]?.outcome??null;return true;
  }
  redo() {
    if(!this.canRedo)return false;
    const turn=this.turns[this.cursor++];apply(this.board,turn.black);if(turn.white?.from)apply(this.board,turn.white);
    this.outcome=turn.outcome;return true;
  }
  seek(cursor) {
    if(!Number.isInteger(cursor) || cursor<0 || cursor>this.turns.length)throw new Error("Invalid turn in history.");
    while(this.cursor>cursor)this.undo();while(this.cursor<cursor)this.redo();
  }
}
