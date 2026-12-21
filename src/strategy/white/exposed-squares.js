import {compileReleaseInvariants,pieceMobilityOffsets,mobilityDestinations} from "../../analysis/components/release-invariants.js";
import {trackReleaseInvariantActors} from "../../analysis/components/release-actor-tracking.js";

export const EXPOSED_SQUARE_VERSION=4;
export const EXPOSED_DEFENDER_COUNT=5;
const defenderCountNames={5:"five",6:"six",7:"seven"};
const axes=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const knightSteps=[[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
const key=point=>`${point[0]},${point[1]}`;
const point=value=>value.split(",").map(Number);
const inside=([x,y],bounds)=>x>=bounds.minX&&x<=bounds.maxX&&y>=bounds.minY&&y<=bounds.maxY;
const exposureBounds=template=>({minX:-1,minY:-1,maxX:template.width,maxY:template.height});
const white=piece=>typeof piece==="string"&&piece.endsWith("W");
const templateCache=new WeakMap();
const originalControl=new WeakMap();
const safetyBaselines=new WeakMap();
const boardOf=template=>new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
const black=piece=>typeof piece==="string"&&piece.endsWith("B");

// Each original Black pawn on an attacking diagonal requires another defender.
function originalDefenderCount(board,[x,y]){
  const leftPawn=board.get(`${x-1},${y+1}`)==="pawnsB";
  const rightPawn=board.get(`${x+1},${y+1}`)==="pawnsB";
  return EXPOSED_DEFENDER_COUNT+Number(leftPawn)+Number(rightPawn);
}

function firstBlackMove(board,from,piece){
  if(piece==="pawnsB"){
    const forward=[from[0],from[1]-1];if(!board.get(key(forward)))return forward;
    for(const dx of [-1,1]){const to=[from[0]+dx,from[1]-1];if(white(board.get(key(to))))return to;}
    return null;
  }
  return mobilityDestinations(board,from,piece)[0]??null;
}

export function createDefenderSafetyContext(template,{board=boardOf(template),history=[],baseline=null,actorLocations=null,historyOffset=null,lookup}={}){
  if(!baseline){baseline=safetyBaselines.get(template);if(!baseline){baseline=compileReleaseInvariants(template);safetyBaselines.set(template,baseline);}}
  const starts=actorLocations??new Map(baseline.actors.map(actor=>[actor.id,actor.origin]));
  // An actor can have been captured or can have left and returned. Replay
  // from its first possible contact, rather than testing only its landing.
  if(!actorLocations&&historyOffset&&lookup?.firstTouchBlock&&lookup.matches(history)){
    const world=baseline.actors.map(({origin:[x,y]})=>[x+historyOffset[0],y+historyOffset[1]]);
    const start=lookup.firstTouchBlock(world);
    if(start)history=history.slice(start);
  }
  const trackedStates=trackReleaseInvariantActors(baseline.actors,starts,history,{historyOffset});
  const localQueens=new Set(trackedStates.filter(state=>state.actor.piece==="queensB"&&!state.captured&&state.at).map(state=>key(state.at)));
  const localReply=(square,piece)=>black(piece)&&(piece!=="queensB"||localQueens.has(square));
  const states=trackedStates.filter(state=>state.actor.initiallyImmobile&&!state.actor.rookShuffle&&!state.captured);
  const fixedViolations=[],protectedActors=[],actorDependencies=new Map(),blockers=new Map(),blockerDependencies=new Map();
  const add=(map,square,item)=>{const entries=map.get(square)??new Set();entries.add(item);map.set(square,entries);};
  for(const state of states){
    const {actor,at}=state,details={origin:[...actor.origin],from:at?[...at]:null,piece:actor.piece};
    if(state.moved)fixedViolations.push({kind:"initially-immobile-black-piece-moved",...details});
    if(!at||board.get(key(at))!==actor.piece){fixedViolations.push({kind:"release-actor-identity-unknown",...details});continue;}
    const tracked={actor,at,details};protectedActors.push(tracked);add(actorDependencies,key(at),tracked);
    for(const [dx,dy]of pieceMobilityOffsets(actor.piece)){
      const square=key([at[0]+dx,at[1]+dy]);add(actorDependencies,square,tracked);add(blockers,square,tracked);
    }
  }
  for(const [square]of blockers){
    const from=point(square),piece=board.get(square);add(blockerDependencies,square,square);
    const offsets=piece==="pawnsB"?[[0,-1],[-1,-1],[1,-1]]:pieceMobilityOffsets(piece);
    for(const [dx,dy]of offsets)add(blockerDependencies,key([from[0]+dx,from[1]+dy]),square);
  }
  const unsafeActors=new Set(protectedActors.filter(state=>mobilityDestinations(board,state.at,state.actor.piece).length));
  const unsafeBlockers=new Set([...blockers.keys()].filter(square=>localReply(square,board.get(square))&&firstBlackMove(board,point(square),board.get(square))));
  const check=(position,changed)=>{
    if(fixedViolations.length)return {ok:false,violations:fixedViolations};
    const actors=new Set(unsafeActors),origins=new Set(unsafeBlockers);
    for(const square of changed){for(const actor of actorDependencies.get(square)??[])actors.add(actor);for(const origin of blockerDependencies.get(square)??[])origins.add(origin);}
    for(const state of actors){
      if(position.get(key(state.at))!==state.actor.piece)return {ok:false,violations:[{kind:"release-actor-identity-unknown",...state.details}]};
      const destinations=mobilityDestinations(position,state.at,state.actor.piece);
      if(destinations.length)return {ok:false,violations:[{kind:"initially-immobile-black-piece-mobile",...state.details,to:destinations[0],destinations}]};
    }
    // A currently immobile actor's destinations all contain Black blockers.
    // Any legal move by one of those blockers vacates such a destination and
    // therefore immediately frees that actor. Move existence is exact using
    // adjacent slider steps / knight jumps / one-step pawn moves; long slider
    // destinations need not be enumerated. Only changed dependencies and
    // blockers already mobile in the supplied board can become witnesses.
    for(const square of origins){
      const piece=position.get(square);if(!localReply(square,piece))continue;
      const from=point(square),to=firstBlackMove(position,from,piece);if(!to)continue;
      const state=blockers.get(square).values().next().value;
      return {ok:false,reply:{side:"B",from,to,piece,captured:position.get(key(to))??null},violations:[{
        kind:"initially-immobile-black-piece-mobile",...state.details,to:from,
        reason:"The Black blocker can move away on the next turn, exposing an original immobile actor's mobility square.",
      }]};
    }
    return {ok:true,violations:[]};
  };
  return {baseline,board,check,protectedActorCount:protectedActors.length};
}

export function defenderCaptureSafety(board,capture,{template,baseline=null,history=[],actorLocations=null,context=null}={}){
  if(!context){if(!template)throw new Error("Defender safety needs the original component template or a prepared context");context=createDefenderSafetyContext(template,{board,baseline,history,actorLocations});}
  const from=key(capture.from),to=key(capture.to),piece=capture.piece??board.get(from);
  const after={get:square=>square===to?piece:square===from?undefined:board.get(square)};
  return context.check(after,new Set([from,to]));
}

// Includes the first occupied square on a ray, even when it is White: a
// register queen capturing that piece would become immediately capturable.
export function whiteAttackedSquares(board,bounds){
  const result=new Set();
  for(const [square,piece]of board){
    if(!white(piece))continue;
    const [x,y]=point(square);
    const short=piece==="pawnsW"?[[-1,1],[1,1]]:piece==="knightsW"?knightSteps:piece==="kingsW"?axes:null;
    if(short){for(const [dx,dy]of short){const target=[x+dx,y+dy];if(inside(target,bounds))result.add(key(target));}continue;}
    const directions=piece==="bishopsW"?axes.slice(4):piece==="rooksW"?axes.slice(0,4):piece==="queensW"?axes:[];
    for(const [dx,dy]of directions)for(let target=[x+dx,y+dy];inside(target,bounds);target=[target[0]+dx,target[1]+dy]){
      const at=key(target);result.add(at);if(board.has(at))break;
    }
  }
  return result;
}

export function whiteCapturersOf(board,target,{removed=new Set(),bounds=null}={}){
  const [x,y]=target,result=[],seen=new Set();
  const at=origin=>removed.has(key(origin))?undefined:board.get(key(origin));
  const add=(origin,piece)=>{const id=key(origin);if(!seen.has(id)){seen.add(id);result.push({from:origin,piece,distance:Math.abs(origin[0]-x)+Math.abs(origin[1]-y)});}};
  if(bounds&&Math.max(bounds.maxX-bounds.minX,bounds.maxY-bounds.minY)>4096){
    const nearest=new Map();
    for(const [square,piece]of board){
      if(removed.has(square))continue;
      const origin=point(square),dx=origin[0]-x,dy=origin[1]-y,ax=Math.abs(dx),ay=Math.abs(dy),distance=Math.max(ax,ay);
      if(!distance||dx!==0&&dy!==0&&ax!==ay)continue;
      const direction=`${Math.sign(dx)},${Math.sign(dy)}`,previous=nearest.get(direction);
      if(!previous||distance<previous.distance)nearest.set(direction,{origin,piece,distance,diagonal:dx!==0&&dy!==0});
    }
    for(const {origin,piece,distance,diagonal}of nearest.values())if(piece==="queensW"||(diagonal?piece==="bishopsW":piece==="rooksW")||(distance===1&&piece==="kingsW"))add(origin,piece);
  }else for(const [dx,dy]of axes){
    let origin=[x+dx,y+dy],distance=1;
    while(!bounds||inside(origin,bounds)){
      const piece=at(origin);
      if(piece){
        if(piece==="queensW"||(dx&&dy?piece==="bishopsW":piece==="rooksW")||(distance===1&&piece==="kingsW"))add(origin,piece);
        break;
      }
      // All actual pieces lie within the supplied finite board rectangle.
      if(!bounds)throw new Error("White capturer rays require finite bounds");
      origin=[origin[0]+dx,origin[1]+dy];distance++;
    }
  }
  for(const dx of [-1,1]){const origin=[x+dx,y-1];if(at(origin)==="pawnsW")add(origin,"pawnsW");}
  for(const [dx,dy]of knightSteps){const origin=[x+dx,y+dy];if(at(origin)==="knightsW")add(origin,"knightsW");}
  return result.sort((a,b)=>a.distance-b.distance||a.from[1]-b.from[1]||a.from[0]-b.from[0]||a.piece.localeCompare(b.piece));
}

// Each prior defender has captured at target and then been recaptured there.
// Its original square is consequently empty. The next queen occupies target;
// neither the original target occupant nor a previous defender remains there.
export function sequentialDefenderChain(board,target,{count=EXPOSED_DEFENDER_COUNT,bounds}={}){
  if(!Number.isSafeInteger(count)||count<1)throw new Error("Defender count must be a positive integer");
  if(!bounds)throw new Error("Defender chains require finite bounds");
  const removed=new Set(),defenders=[];
  // Removing a defender can reveal only a farther piece on the same ray from
  // target. The eight rays are disjoint; knights lie off those rays and unlock
  // none. Each ray therefore supplies a nondecreasing Manhattan-cost chain.
  // Taking the cheapest currently available defender merges those chains and
  // minimizes the TOTAL cost, rather than merely applying a local heuristic.
  while(defenders.length<count){
    const defender=whiteCapturersOf(board,target,{removed,bounds})[0];if(!defender)break;
    removed.add(key(defender.from));defenders.push({...defender,index:defenders.length+1});
  }
  return {square:[...target],complete:defenders.length===count,requiredDefenders:count,defenders,totalManhattanDistance:defenders.reduce((total,defender)=>total+defender.distance,0)};
}

// A short chain is vulnerable only when the shortage is geometric. If the
// immobility checks prevent using all available defenders, the target is
// unsafe even when a shorter safe prefix exists. A complete safe alternative
// takes precedence over a rejected greedy candidate.
export function classifyExposedDefense(chain){
  if(chain.complete)return "defended";
  return chain.defenders.length<(chain.geometricDefenderCount??chain.defenders.length)?"unsafe":"vulnerable";
}

function preserveOriginalUnsafe(chain,unsafeInOriginalPosition){
  return {...chain,unsafeInOriginalPosition,
    ...(unsafeInOriginalPosition&&chain.classification!=="unsafe"?{currentClassification:chain.classification,classification:"unsafe"}:{})};
}

export function safeSequentialDefenderChain(board,target,{count=EXPOSED_DEFENDER_COUNT,bounds,context}={}){
  if(!context)throw new Error("Safe defender chains require an original-actor safety context");
  const geometric=sequentialDefenderChain(board,target,{count,bounds}),targetKey=key(target),removed=new Set(),checks=new Map();
  let rejectedCapture=null,rejectedSafety=null;
  const check=defender=>{
    const signature=[...removed].sort().join(";");if(checks.has(signature))return checks.get(signature);
    const after={get:square=>square===targetKey?defender.piece:removed.has(square)?undefined:board.get(square)};
    const result=context.check(after,new Set([...removed,targetKey]));checks.set(signature,result);
    if(!result.ok&&!rejectedCapture){rejectedCapture={from:[...defender.from],to:[...target],piece:defender.piece,captured:"queensB"};rejectedSafety=result;}
    return result;
  };
  let greedySafe=true;
  for(const defender of geometric.defenders){removed.add(key(defender.from));if(!check(defender).ok){greedySafe=false;break;}}
  let selected=geometric;
  if(!greedySafe){
    removed.clear();const memo=new Map();
    const solve=remaining=>{
      if(!remaining)return {defenders:[],totalManhattanDistance:0};
      const signature=[...removed].sort().join(";");if(memo.has(signature))return memo.get(signature);
      let best={defenders:[],totalManhattanDistance:0};
      for(const defender of whiteCapturersOf(board,target,{removed,bounds})){
        const at=key(defender.from);removed.add(at);
        if(check(defender).ok){
          const tail=solve(remaining-1),candidate={defenders:[defender,...tail.defenders],totalManhattanDistance:defender.distance+tail.totalManhattanDistance};
          if(candidate.defenders.length>best.defenders.length||(candidate.defenders.length===best.defenders.length&&candidate.totalManhattanDistance<best.totalManhattanDistance))best=candidate;
        }
        removed.delete(at);
      }
      memo.set(signature,best);return best;
    };
    const result=solve(count);selected={square:[...target],requiredDefenders:count,complete:result.defenders.length===count,...result,
      defenders:result.defenders.map((defender,index)=>({...defender,index:index+1}))};
  }
  const required=defenderCountNames[count]??String(count);
  const result={...selected,geometricDefenderCount:geometric.defenders.length,
    ...(selected.complete?{}:{reason:geometric.complete?`no-${required}-safe-defender-chain`:`fewer-than-${required}-sequential-defenders`}),
    safety:{preservesOriginalBlackImmobility:true,checksBlackReply:true,excludesRegisterQueenReplies:true,
      geometricChainRejected:!greedySafe,selectedPrefixesSafe:true,
      ...(rejectedSafety?{rejectedCapture,...(rejectedSafety.reply?{reply:rejectedSafety.reply}:{}),
        violations:rejectedSafety.violations,violationScope:"rejected-geometric-candidate"}:{violations:[]})}};
  return {...result,classification:classifyExposedDefense(result)};
}

function queenAccess(template,board,bounds){
  const southOnly=/^state_caps\/[^/]+_state_top\.txt$/.test(template.source??"");
  const accessBounds=southOnly?{minX:0,minY:bounds.minY,maxX:template.width-1,maxY:template.height-1}:bounds;
  const attacked=whiteAttackedSquares(board,accessBounds),safeReachable=new Set(),exposed=new Set(),safeCaptureCandidates=new Set(),queue=[];
  const parents=new Map(),captureParents=new Map(),exposureParents=new Map();
  const accept=(to,from,at=key(to))=>{
    const occupant=board.get(at);
    if(occupant&&!white(occupant))return false;
    if(attacked.has(at)){if(inside(to,bounds)){exposed.add(at);if(!exposureParents.has(at))exposureParents.set(at,from);}}
    else if(occupant){safeCaptureCandidates.add(at);if(!captureParents.has(at))captureParents.set(at,from);}
    else if(!board.has(at)&&!safeReachable.has(at)){safeReachable.add(at);queue.push(to);parents.set(at,from);}
    return !occupant;
  };
  // Start sufficiently far outside each admitted boundary ray. Merely using
  // a one-cell perimeter would incorrectly reject a queen that crosses an
  // attacked edge square without landing there. Far along such a ray, White
  // can attack the queen exactly when the first occupied square on that ray
  // is a compatible White slider; all other attack lines intersect only in
  // the finite neighborhood of the component.
  const distance=3*(template.width+template.height+Math.abs(bounds.minX)+Math.abs(bounds.minY)+1);
  const starts=[];
  for(let x=accessBounds.minX;x<=accessBounds.maxX;x++)starts.push([x,accessBounds.minY]);
  if(!southOnly){
    for(let x=accessBounds.minX;x<=accessBounds.maxX;x++)starts.push([x,accessBounds.maxY]);
    for(let y=accessBounds.minY+1;y<accessBounds.maxY;y++){starts.push([accessBounds.minX,y]);starts.push([accessBounds.maxX,y]);}
  }
  for(const start of starts)for(const [dx,dy]of axes){
    const before=[start[0]-dx,start[1]-dy];
    if(inside(before,accessBounds)||(southOnly&&before[1]>=accessBounds.minY))continue;
    const ray=[];let blocker;
    for(let to=start;inside(to,accessBounds);to=[to[0]+dx,to[1]+dy]){ray.push(to);blocker=board.get(key(to));if(blocker)break;}
    if(blocker==="queensW"||(dx&&dy?blocker==="bishopsW":blocker==="rooksW"))continue;
    const external=[start[0]-dx*distance,start[1]-dy*distance];
    for(const to of ray)if(!accept(to,external))break;
  }
  const scanned=new Map();
  for(let cursor=0;cursor<queue.length;cursor++){
    const from=queue[cursor],[x,y]=from;
    for(const [i,[dx,dy]] of axes.entries()){
      const bit=1<<i;
      for(let to=[x+dx,y+dy];inside(to,accessBounds);to=[to[0]+dx,to[1]+dy]){
        const at=key(to),seen=scanned.get(at)??0;
        // Occupancy stays fixed within this search. A ray already scanned
        // in this direction recorded every landing up to its first blocker.
        if(seen&bit)break;
        scanned.set(at,seen|bit);
        if(!accept(to,from,at))break;
      }
    }
  }
  return {exposed,safeReachable,attacked,safeCaptureCandidates,parents,captureParents,exposureParents,accessEdges:southOnly?["south"]:["south","north","west","east"]};
}

// One occupancy layer of the access calculation. Exposed targets are attacked
// final landings; safeCaptureCandidates are undefended White endpoints that
// the capture-inclusive closure may remove before taking another safe step.
export function fixedOccupancyQueenAccess(template,{board=boardOf(template),bounds={minX:-1,minY:-1,maxX:template.width,maxY:template.height}}={}){
  return queenAccess(template,board,bounds);
}

function captureClosure(template,original,bounds,pinned=null){
  const board=new Map(original),captured=[],rounds=[];let access,initialAccess;
  for(;;){
    access=queenAccess(template,board,bounds);
    initialAccess??=access;
    const next=[...access.safeCaptureCandidates].filter(at=>at!==pinned).sort();
    if(!next.length)break;
    const moves=next.map(at=>({square:point(at),piece:board.get(at),from:access.captureParents.get(at),route:accessRoute(access,at,"capture")}));
    rounds.push(moves);for(const at of next){captured.push(at);board.delete(at);}
  }
  return {board,access,initialAccess,captured,rounds};
}

function accessRoute(access,square,kind="exposure"){
  const route=[point(square)];let from=(kind==="capture"?access.captureParents:access.exposureParents).get(square);
  while(from){route.push(from);from=access.parents.get(key(from));}
  return route.reverse();
}

function captureInclusiveAccess(template,board,bounds){
  const full=captureClosure(template,board,bounds),exposed=new Set([...full.initialAccess.exposed,...full.access.exposed]);
  const exposureWitnesses=new Map([...exposed].map(at=>[at,{pinnedDefender:null,
    captureRounds:full.initialAccess.exposed.has(at)?[]:full.rounds,
    route:accessRoute(full.initialAccess.exposed.has(at)?full.initialAccess:full.access,at)}]));
  const originalAttacks=whiteAttackedSquares(board,bounds),uncovered=new Set([...originalAttacks].filter(at=>!exposed.has(at)));
  let pinnedClosures=0;
  // Removing an undefended White piece never reveals a new White attack:
  // otherwise the newly revealed slider already defended that piece. White
  // control therefore only shrinks and every previously safe queen route
  // remains safe. All such reachable captures can be taken greedily.
  //
  // To retain the existential requirement that the final target is STILL
  // White-controlled, keep one of its original attackers. For every actor
  // removed by the unrestricted closure, repeat with that actor pinned.
  // Every possible controlled arrival retains at least one original attacker,
  // so these polynomially many closures cover every capture ordering.
  for(const pinned of full.captured){
    const onlyActor=new Map([[pinned,board.get(pinned)]]),targets=whiteAttackedSquares(onlyActor,bounds);
    const useful=[...targets].filter(at=>uncovered.has(at)&&whiteCapturersOf(board,point(at),{bounds}).some(actor=>key(actor.from)===pinned));
    if(!useful.length)continue;
    const held=captureClosure(template,board,bounds,pinned);pinnedClosures++;
    for(const at of useful)if(held.access.exposed.has(at)){
      exposed.add(at);uncovered.delete(at);exposureWitnesses.set(at,{pinnedDefender:point(pinned),captureRounds:held.rounds,route:accessRoute(held.access,at)});
    }
  }
  return {...full.access,attacked:originalAttacks,exposed,exposureWitnesses,
    safeCaptureCandidates:new Set(full.captured),approachCaptures:full.rounds,
    approachClosure:{removedWhite:full.captured,pinnedClosures,rounds:full.rounds.length}};
}

export function excludesExposure(template){
  return (template.source??"").startsWith("transitions/")||(template.source??"").startsWith("single_pieces/");
}

function originalPosition(template){
  let position=originalControl.get(template);
  if(!position){
    const board=boardOf(template),bounds=exposureBounds(template);
    // Custom joined templates can include origins beyond their own halo.
    // Their attacks can enter at the edge, so retain the outward scan.
    const outside=template.pieces.some(piece=>!inside(piece,bounds));
    position={board,bounds,attacked:outside?whiteAttackedSquares(board,bounds):null};
    originalControl.set(template,position);
  }
  return position;
}

export function originallyTrappedQueen(template,origin){
  const {board}=originalPosition(template);
  return board.get(key(origin))==="queensB"&&axes.every(([dx,dy])=>black(board.get(key([origin[0]+dx,origin[1]+dy]))));
}

// On an approach the register can only capture undefended White pieces.
// Such a capture cannot uncover a new White attack: its slider would already
// have defended the captured piece. Original Black occupants also stay put.
export function canBeOriginallyExposed(template,target){
  if(excludesExposure(template)||!inside(target,exposureBounds(template)))return false;
  const {board,bounds,attacked}=originalPosition(template),at=key(target);
  if(black(board.get(at)))return false;
  // A single register target needs only its incident rays and short jumps.
  return attacked?attacked.has(at):whiteCapturersOf(board,target,{bounds}).length>0;
}

export function analyzeExposedSquares(template,{board=null,bounds=exposureBounds(template),defenderCount=null,exposed:exposedDomain=null,history=[],baseline=null,actorLocations=null}={}){
  const currentBoardSupplied=board!==null;
  let originalBoard;
  const originalOccupancy=()=>originalBoard??=boardOf(template);
  board??=originalOccupancy();
  const excluded=excludesExposure(template);
  const emptyAccess={exposed:new Set(),safeReachable:new Set(),attacked:new Set(),safeCaptureCandidates:new Set(),accessEdges:[]};
  // Exposure belongs to the component's original geometry. The live board
  // controls which defenders remain, but an arriving Black piece must not
  // erase its target from the domain merely by occupying it.
  const original=(exposedDomain||currentBoardSupplied)&&!excluded?cachedExposedSquares(template):null;
  const access=excluded?emptyAccess:exposedDomain?{exposed:new Set(exposedDomain),safeReachable:original.safeReachable,
    attacked:original.attacked,safeCaptureCandidates:original.safeCaptureCandidates,accessEdges:original.accessEdges,
    exposureWitnesses:original.exposureWitnesses,approachCaptures:original.approachCaptures,approachClosure:original.approachClosure}
    :captureInclusiveAccess(template,originalOccupancy(),bounds);
  const defenses=new Map(),defendedByPiece=new Map(),categories={defended:new Set(),vulnerable:new Set(),unsafe:new Set()};
  const safetyContext=createDefenderSafetyContext(template,{board,history,baseline,actorLocations});
  for(const square of access.exposed){
    const target=point(square),count=defenderCount??original?.defenses.get(square)?.requiredDefenders??originalDefenderCount(originalOccupancy(),target);
    const current=safeSequentialDefenderChain(board,target,{count,bounds,context:safetyContext});
    const chain=preserveOriginalUnsafe(current,original?original.unsafe.has(square):current.classification==="unsafe");
    defenses.set(square,chain);categories[chain.classification].add(square);
    if(chain.classification!=="unsafe")for(const defender of chain.defenders){const at=key(defender.from),targets=defendedByPiece.get(at)??new Set();targets.add(square);defendedByPiece.set(at,targets);}
  }
  return {version:EXPOSED_SQUARE_VERSION,source:template.source??"",bounds,excluded,requiredDefenders:defenderCount??EXPOSED_DEFENDER_COUNT,
    requiredPawnThreatenedDefenders:defenderCount??EXPOSED_DEFENDER_COUNT+1,
    requiredDoublePawnThreatenedDefenders:defenderCount??EXPOSED_DEFENDER_COUNT+2,
    exposureDomain:exposedDomain?"supplied-original-template":"original-template",approachMode:"safe-white-captures-with-pinned-final-defender",
    defenseSafety:{preserveOriginalBlackImmobility:true,checkBlackBlockerReplies:true,excludeRegisterQueenReplies:true},
    ...access,defenses,defendedByPiece,...categories,classificationCounts:Object.fromEntries(Object.entries(categories).map(([classification,squares])=>[classification,squares.size]))};
}

// The designation is a square, not a frozen piece identity. A different White
// piece now occupying that square may take over its capture duty when safe.
export function orderedExposedCapturers(capturers,originalDefenders=[]){
  const order=new Map(originalDefenders.map((actor,index)=>[key(actor.from),index]));
  return [...capturers].sort((a,b)=>(order.get(key(a.from))??Infinity)-(order.get(key(b.from))??Infinity)
    ||a.distance-b.distance||a.from[1]-b.from[1]||a.from[0]-b.from[0]||a.piece.localeCompare(b.piece));
}

// The original defender requirement classifies initial geometry. Runtime captures depend on
// their actual safety now; a later hypothetical shortage cannot prohibit a safe
// first capture. A resource-limited chain is separate, informational evidence.
export function exposedDefenseAt(template,target,{board=null,bounds=null,history=[],baseline=null,actorLocations=null,context=null,remainingQueenBudget=null,original=null}={}){
  if(remainingQueenBudget!==null&&(!Number.isSafeInteger(remainingQueenBudget)||remainingQueenBudget<0))throw new Error("Invalid remaining physical register-queen budget");
  original??=cachedExposedSquares(template);
  const square=key(target),initial=original.defenses.get(square),originalClassification=initial?.classification??null;
  const common={square:[...target],originallyExposed:Boolean(initial),originalClassification,classification:originalClassification,
    originalDefenders:initial?.defenders??[],requiredOriginalDefenders:initial?.requiredDefenders??null,unsafeInOriginalPosition:originalClassification==="unsafe",
    remainingQueenBudget,currentCaptureUnsafe:null,safeCapturers:[],captureChecks:[],practicalChain:null,practicalDefendersSufficient:null};
  if(board===null)return initial?{...initial,...common}:null;
  if(remainingQueenBudget===0&&board.get(square)==="queensB")throw new Error("A queen on the target must be included in the remaining physical queen budget");
  if(common.unsafeInOriginalPosition)return {...initial,...common,captureAssessment:"forbidden-by-original-classification"};
  bounds??=original.bounds;
  const physical=whiteCapturersOf(board,target,{bounds});if(!initial&&!physical.length)return null;
  context??=createDefenderSafetyContext(template,{board,history,baseline,actorLocations});
  const captureChecks=physical.map(actor=>{
    const capture={from:[...actor.from],to:[...target],piece:actor.piece,captured:"queensB"};
    return {capture,...defenderCaptureSafety(board,capture,{context})};
  });
  const safeCapturers=orderedExposedCapturers(physical.filter((actor,index)=>captureChecks[index].ok),common.originalDefenders),practicalChain=remainingQueenBudget===null?null:remainingQueenBudget===0?
    {square:[...target],requiredDefenders:0,defenders:[],complete:true,geometricDefenderCount:0,totalManhattanDistance:0,safety:{selectedPrefixesSafe:true}}:
    safeSequentialDefenderChain(board,target,{count:remainingQueenBudget,bounds,context});
  return {...common,currentCaptureUnsafe:physical.length>0&&!safeCapturers.length,physicalCapturers:physical,safeCapturers,captureChecks,
    captureAssessment:"current-captures-and-next-blocker-replies",captureIsHypothetical:board.get(square)!=="queensB",
    practicalChain,practicalDefendersSufficient:practicalChain?.complete??null,
    defenders:practicalChain?.defenders??safeCapturers,requiredDefenders:remainingQueenBudget,complete:practicalChain?.complete??null,
    geometricDefenderCount:practicalChain?.geometricDefenderCount??physical.length,
    totalManhattanDistance:practicalChain?.totalManhattanDistance??safeCapturers.reduce((sum,actor)=>sum+actor.distance,0)};
}

// Templates are immutable inputs in the application. Dynamic boards must call
// analyzeExposedSquares explicitly and cache by their own position identity.
export function originalExposureForPlay(template) {
  const {bounds, defenses} = analyzeExposedSquares(template);
  // Live captures need the original classification and ordered squares only.
  const original = new Map();
  for (const [square, {classification, requiredDefenders, defenders}] of defenses)
    original.set(square, {classification, requiredDefenders, defenders: defenders.map(({from}) => ({from}))});
  return {bounds, defenses: original};
}

export function cachedExposedSquares(template){
  if(!templateCache.has(template))templateCache.set(template,analyzeExposedSquares(template));
  return templateCache.get(template);
}

// The local release worker and assembled responder check the same original
// geometry. An impossible original exposure still needs live capture checks.
export function originalExposureAt(template,target){
  return templateCache.get(template)??(canBeOriginallyExposed(template,target)?cachedExposedSquares(template):null);
}

// Sandbox register queens can start far outside the local exposure domain.
export function originallyExposedSquare(template,target){
  return inside(target,exposureBounds(template))&&Boolean(originalExposureAt(template,target)?.defenses.has(key(target)));
}

