// Deterministic local captures, with an on-demand state-queen release adapter.
// The capture policy below remains independent of the bounded release planner;
// neither its tests nor a candidate release line prove White's eventual win.
import {classifyBlackPawnObligation,gateGuardPawnRules,gateGuardObligations} from "../../analysis/components/black-deviation-obligations.js";
import {blackDefendersAfterWhiteCapture,gateBishopCaptureDefenders,gateBishopStarts} from "../../analysis/components/release-invariants.js";
import {whiteGuardianException,authoredWhiteCaptureExceptions,isAuthoredWhiteCapture,unrestrictedWhiteCaptureSquares,isUnrestrictedWhiteCaptureSquare} from "./white-guardian-exceptions.js";
import {legacyComponentReferences} from "../../construction/component-sources.js";
import {SparseGame} from "../../chess/game.js";
import {sameDiagonal} from "../../chess/board-geometry.js";
import {considerRayPiece} from "../../chess/nearest-ray-piece.js";
import {clockPawnStart} from "../../chess/clock-pawn.js";
import {findWhiteKingCapture, knightOffsets as steps, whiteCapturePriority as priorities} from "../../chess/king-squares.js";
import {preparePieceHistoryForDecision} from "../../chess/piece-origins.js";
import {excludesExposure,originalExposureAt,originallyTrappedQueen,exposedDefenseAt,originallyExposedSquare,createDefenderSafetyContext,defenderCaptureSafety} from "./exposed-squares.js";
import {staticCaptureRestrictions,staticCaptureRestrictionReason,pawnPushGuards} from "./static-capture-restrictions.js";
import {MARCH_CLOCK_RESET_HALFMOVES,victoryMarchState} from "../../march/victory-march-state.js";
import {firstMarchLockCapture,marchLockCapture,lockCaptureReason} from "../../march/routes/victory-march-destination.js";
export const WHITE_CAPTURE_POLICY_VERSION = 15;
const exposureTemplates=new WeakMap(),portableGeometries=new WeakMap();
const unexposed={defenses:new Map()};
const key = p => `${p[0]},${p[1]}`;
const same = (a,b) => a && b && a[0]===b[0] && a[1]===b[1];
const square = p => Array.isArray(p) && p.length===2 && p.every(Number.isSafeInteger);
const within = (p,b) => p[0]>=b.minX && p[0]<=b.maxX && p[1]>=b.minY && p[1]<=b.maxY;
const white = p => typeof p==="string" && p.endsWith("W");
const black = p => typeof p==="string" && p.endsWith("B");
const allowedTargets = new Set(["queensB","rooksB","bishopsB","pawnsB"]);
const axes = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const shortSteps = piece => piece==="pawnsW"?[[-1,1],[1,1]]:piece==="knightsW"?steps:piece==="kingsW"?axes:null;
const stop = reason => ({ok:false,reason});

// HALT's manuscript approach assumes that no register queen can enter this
// chamber. The stronger local audit permits such arrivals. Keep an existing
// guardian capture ahead of the quiet approach only when it removes every
// register-queen attack on that approach square.
const haltApproachQueens=(board,approach)=>blackDefendersAfterWhiteCapture(board,approach).filter(actor=>actor.piece==="queensB");
function protectsHaltApproach(board,approach,capture) {
  const after=new Map(board);after.delete(key(capture.from));after.set(key(capture.to),capture.piece);
  return haltApproachQueens(after,approach).length===0;
}
async function worldHaltApproachQueens(game,approach,capture=null) {
  const probe=new SparseGame(game.store);probe.restore(game);
  if(capture)probe.applySparseMove(capture.from,capture.to,capture.piece,capture.captured);
  probe.applySparseMove(approach.from,approach.to,approach.piece,null);
  const result=[];
  for(const ray of await probe.slidingRayLimits(approach.to,"queensW",{captureType:"queensB"}))if(ray.capture) {
    result.push(ray.blockerSquare);
  }
  return result;
}

// Gate identity is broader than the authored guard-pawn exceptions. These
// entrance/lock actors also obey the defended-bishop capture prohibition, but
// this metadata does not create a new deferred Black pawn obligation.
export function authoredGateBishopGroups(source) {
  const groups=gateGuardObligations[source]?.bishopGroups??[];
  if(/^transitions\/transition_entrance_[rl](?:_with_white_input)?\.txt$/.test(source))
    return [[[22,15],[20,13]],...(source.includes("_with_white_input")?[[[39,40],[31,32]]]:[])];
  if(source==="transitions/bishop_lock.txt")return [[[5,9]]];
  return groups;
}

function normalized(template) {
  if (!Number.isSafeInteger(template?.width) || !Number.isSafeInteger(template?.height)
    || template.width<1 || template.height<1 || !Array.isArray(template.pieces))
    throw new Error("A White capture policy needs a finite component template.");
  const pieces=template.pieces.map(([x,y,piece])=>{
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || typeof piece!=="string")
      throw new Error("Invalid component piece in White capture policy.");
    return [x,y,piece];
  }).sort((a,b)=>a[1]-b[1] || a[0]-b[0] || a[2].localeCompare(b[2]));
  return {source:template.source??"",width:template.width,height:template.height,pieces};
}

// A deterministic geometry identifier, not an approval or security signature.
export function whiteGeometryFingerprint(template) {
  return fingerprintGeometry(normalized(template));
}

function fingerprintGeometry(geometry) {
  const text=legacyComponentReferences(JSON.stringify(geometry));
  let first=0x811c9dc5,second=0x9e3779b9;
  for(let i=0;i<text.length;i++) {
    const c=text.charCodeAt(i);
    first=Math.imul(first^c,0x01000193);
    second=Math.imul(second^c,0x85ebca6b);
  }
  // Geometry identity is independent of the response-rule version. Authored
  // gate-guard obligations remain bound to exactly these unchanged pieces.
  return `white-v1:${text.length}:${(first>>>0).toString(16).padStart(8,"0")}${(second>>>0).toString(16).padStart(8,"0")}`;
}

function gateBishopRules(template,setupPieces,original=template.exposureTemplate??template) {
  const groups=template.gateBishopGroups??authoredGateBishopGroups(template.source);
  if(!groups.length)return {gateBishopOrigins:[],mobileGateBishopOrigins:[]};
  const asBoard=pieces=>new Map(pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  const setup=setupPieces?asBoard(setupPieces):template.pieceMap??asBoard(template.pieces);
  return gateBishopStarts(original===template?setup:asBoard(original.pieces),setup,groups);
}

export function compileWhiteCapturePolicy(template) {
  const geometry=normalized(template),{width,height,source}=geometry;
  const bounds={minX:-1,minY:-1,maxX:width,maxY:height};
  // This template contains the mobile state queen; it is not a wall guardian.
  const excluded=new Set((template.stateQueenOrigins??[]).filter(square).map(key));
  const roles={queensW:"wall-queen-guardian",pawnsW:"pawn-capture-guardian",rooksW:"rank-file-guardian",
    bishopsW:"diagonal-guardian",knightsW:"knight-guardian",kingsW:"adjacent-square-guardian"};
  const rules={queensW:"queen-rays",pawnsW:"white-pawn-diagonals",rooksW:"orthogonal-rays",
    bishopsW:"diagonal-rays",knightsW:"knight-jumps",kingsW:"adjacent-squares"};
  const actors=geometry.pieces.filter(([, ,p])=>white(p))
    .map(([x,y,piece])=>{
      const exception=whiteGuardianException(source,[x,y],piece),stateQueen=excluded.has(`${x},${y}`);
      return {origin:[x,y],piece,enabled:!exception&&!stateQueen,
        role:exception?.role??(stateQueen?"state-queen":roles[piece]),captureRule:rules[piece],
        ...(exception?{exceptionId:exception.id,restriction:exception.restriction,reason:exception.reason}:{})};
    })
    .sort((a,b)=>priorities.indexOf(a.piece)-priorities.indexOf(b.piece)
      || a.origin[1]-b.origin[1] || a.origin[0]-b.origin[0]);
  const exposureTemplate=template.exposureTemplate??template;
  const policy={schemaVersion:WHITE_CAPTURE_POLICY_VERSION,geometryFingerprint:fingerprintGeometry(geometry),
    source,bounds,actors,kingOrigins:geometry.pieces.filter(p=>p[2]==="kingsB").map(p=>p.slice(0,2)),
    ...gateBishopRules(template,geometry.pieces,exposureTemplate),
    captureExceptions:authoredWhiteCaptureExceptions(source),
    unrestrictedCaptureSquares:unrestrictedWhiteCaptureSquares(source,template.captureRestrictionContext?.parts),
    stateQueenOrigins:actors.filter(actor=>actor.role==="state-queen"&&actor.piece==="queensW").map(actor=>actor.origin),
    rules:"identity-tracked-guardians-with-static-blockade-squares",coverage:{maxVacatedWhiteBlockers:null,
      displacedGuardians:true,criticalPawnContinuations:false,scope:"surviving original guardians with unbounded capture rays"}};
  // Policies cross worker/structured-clone boundaries and are copied when the
  // sandbox changes its state-queen setup. Keep the original geometry as data;
  // a WeakMap alone would silently lose exposed priority after either operation.
  if(!portableGeometries.has(exposureTemplate))
    portableGeometries.set(exposureTemplate,exposureTemplate===template?geometry:normalized(exposureTemplate));
  policy.exposureGeometry=portableGeometries.get(exposureTemplate);
  exposureTemplates.set(policy,exposureTemplate);
  // Workers, saved policy bundles and phase-specific copies use the same
  // template-local lookup. Share the dictionary across setup variants.
  policy.staticCaptureSquares=staticCaptureRestrictions(exposureTemplate,template.captureRestrictionContext);
  policy.pawnPushGuards=pawnPushGuards(exposureTemplate,template.captureRestrictionContext);
  return policy;
}

const roleIndexes=new WeakMap(),identityIndexes=new WeakMap(),compiledRoles=new WeakMap(),gateRules=new WeakMap();
export function cachedWhiteCapturePolicy(template) {
  if(!compiledRoles.has(template))compiledRoles.set(template,compileWhiteCapturePolicy(template));
  return compiledRoles.get(template);
}
function actorIdentities(policy) {
  if(!identityIndexes.has(policy))identityIndexes.set(policy,new Map(policy.actors.map((actor,id)=>[key(actor.origin),id])));
  return identityIndexes.get(policy);
}
function roleIndex(policy) {
  let index=roleIndexes.get(policy);if(index)return index;
  index={lines:new Map(),jumps:new Map()};
  const add=(map,k,id)=>{const list=map.get(k)??[];list.push(id);map.set(k,list);};
  for(const [id,actor] of policy.actors.entries()) {
    if(!actor.enabled)continue;
    const [x,y]=actor.origin;
    if(["queensW","rooksW"].includes(actor.piece)){add(index.lines,`r${y}`,id);add(index.lines,`c${x}`,id);}
    if(["queensW","bishopsW"].includes(actor.piece)){add(index.lines,`d${x-y}`,id);add(index.lines,`a${x+y}`,id);}
    for(const [dx,dy] of shortSteps(actor.piece)??[])add(index.jumps,key([x+dx,y+dy]),id);
  }
  roleIndexes.set(policy,index);return index;
}

// Only touched actors need an override. Identity follows the mover, never a
// same-kind replacement on its old square. Disabled actors are tracked too so
// an authored stationary restriction survives any manually played movement.
function guardianState(policy,history) {
  const identities=actorIdentities(policy),changed=new Map(),movedAt=new Map();
  const at=point=>{
    const k=key(point),moved=movedAt.get(k);if(moved!==undefined)return moved;
    const original=identities.get(k);return original!==undefined&&!changed.has(original)?original:undefined;
  };
  const remove=id=>{
    const previous=changed.has(id)?changed.get(id):policy.actors[id].origin;
    if(previous)movedAt.delete(key(previous));changed.set(id,null);
  };
  for(const move of history) {
    if(!square(move.from)||!square(move.to))continue;
    const actor=at(move.from),victim=at(move.to);
    if(victim!==undefined&&victim!==actor)remove(victim);
    if(actor===undefined)continue;
    remove(actor);
    if(move.piece!==policy.actors[actor].piece)continue;
    changed.set(actor,move.to);movedAt.set(key(move.to),actor);
  }
  const position=id=>changed.has(id)?changed.get(id):policy.actors[id].origin;
  return {changed,at,position};
}

export function whiteGuardianPositions(policy,{history=[]}={}) {
  const state=guardianState(policy,history);
  return policy.actors.map((_,id)=>{const at=state.position(id);return at?[...at]:null;});
}

// Finite inspector drawings only: bounds never restrict actual captures.
// Potential guard squares have a compact algebraic definition. With a board,
// stop rays at the first blocker, including that square: a friendly piece there
// is defended against capture, not a legal White capture target itself.
export function whiteGuardianSquares(policy,actorIndex,{board=null,history=[]}={}) {
  const actor=policy.actors[actorIndex];if(!actor?.enabled)return [];
  const at=guardianState(policy,history).position(actorIndex);if(!at)return [];
  const [x,y]=at,result=[];
  const offsets=actor.piece==="pawnsW"?[[-1,1],[1,1]]:actor.piece==="knightsW"?steps:null;
  if(offsets)return offsets.map(([dx,dy])=>[x+dx,y+dy]).filter(p=>within(p,policy.bounds));
  const directions=actor.piece==="rooksW"?axes.slice(0,4):actor.piece==="bishopsW"?axes.slice(4):axes;
  for(const [dx,dy] of directions)for(let n=1;;n++) {
    const to=[x+n*dx,y+n*dy];if(!within(to,policy.bounds))break;
    result.push(to);if(actor.piece==="kingsW" || board?.has(key(to)))break;
  }
  return result;
}

// No strategy search occurs here: candidate priority is fixed at compilation.
// The board-aware form visits only the nearest occupants of eight rays and the
// eight knight origins, so lookup never expands a square-by-guardian matrix.
export function whiteCaptureCandidates(policy,to,{board=null,history=[],state=guardianState(policy,history)}={}) {
  if(!square(to))return [];
  const found=new Set(),add=at=>{
    const id=state.at(at);if(id!==undefined&&policy.actors[id].enabled)found.add(id);
  };
  if(board) {
    const bounds={minX:Math.min(to[0],policy.bounds.minX),maxX:Math.max(to[0],policy.bounds.maxX),
      minY:Math.min(to[1],policy.bounds.minY),maxY:Math.max(to[1],policy.bounds.maxY)};
    for(const point of state.changed.values())if(point){bounds.minX=Math.min(bounds.minX,point[0]);bounds.maxX=Math.max(bounds.maxX,point[0]);
      bounds.minY=Math.min(bounds.minY,point[1]);bounds.maxY=Math.max(bounds.maxY,point[1]);}
    if(Math.max(bounds.maxX-bounds.minX,bounds.maxY-bounds.minY)>4096) {
      // Far exterior targets must not require walking millions of empty squares.
      const nearest=new Map();
      for(const [atKey,piece] of board)considerRayPiece(nearest,atKey.split(",").map(Number),piece,to);
      for(const {from} of nearest.values())add(from);
    } else for(const [dx,dy] of axes)for(let n=1;;n++) {
      const at=[to[0]+dx*n,to[1]+dy*n];if(!within(at,bounds))break;
      if(board.has(key(at))){add(at);break;}
    }
    for(const [dx,dy] of steps)add([to[0]+dx,to[1]+dy]);
  } else {
    const index=roleIndex(policy);
    for(const line of [`r${to[1]}`,`c${to[0]}`,`d${to[0]-to[1]}`,`a${to[0]+to[1]}`])for(const id of index.lines.get(line)??[])if(!state.changed.has(id))found.add(id);
    for(const id of index.jumps.get(key(to))??[])if(!state.changed.has(id))found.add(id);
    for(const [id,at] of state.changed)if(at&&policy.actors[id].enabled)found.add(id);
  }
  return [...found].filter(id=>{
    const {piece}=policy.actors[id],origin=state.position(id);if(!origin)return false;
    const dx=to[0]-origin[0],dy=to[1]-origin[1],ax=Math.abs(dx),ay=Math.abs(dy);
    if(!ax&&!ay)return false;
    if(piece==="pawnsW")return ax===1&&dy===1;
    if(piece==="knightsW")return ax*ay===2;
    if(piece==="kingsW")return Math.max(ax,ay)===1;
    if(piece!=="bishopsW" && (dx===0 || dy===0))return true;
    return piece!=="rooksW" && sameDiagonal(origin,to,dx,dy);
  }).sort((a,b)=>a-b);
}

function originalActorAt(origin,piece,history,lookup) {
  if(lookup)return lookup.positionOf(origin,piece);
  let at=origin;
  for(const move of history) {
    if(same(move.from,at))at=move.piece===piece?move.to:null;
    else if(same(move.to,at) && move.captured)at=null;
    if(!at)break;
  }
  return at;
}

// A physical state-queen capture identifies the exact JZ placement even on a
// manually played line. A guardian or an earlier move on the same coordinates
// in a different gate does not identify this release.
const jzPawnCapturePlacements=new WeakMap();
export async function committedJzPlacement(game,lookup) {
  let queen=game.store.manifest.markers?.whiteQueenStart;
  const quiet=lookup?.matches(game.history)&&lookup.quietPrefix?.(queen);
  if(quiet)queen=quiet.queen;
  for(let i=quiet?.length??0;i<game.history.length;i++){
    const move=game.history[i];
    if(!queen)break;
    if(!same(move.from,queen)){
      if(same(move.to,queen)&&move.captured)break;
      continue;
    }
    if(move.piece!=="queensW")break;
    queen=move.to;
    if(move.captured!=="pawnsB")continue;
    let cached=jzPawnCapturePlacements.get(move);
    if(!cached||cached.store!==game.store){
      const [x,y]=queen;
      const matches=part=>game.store.templates[part[1]]?.source==="state_blocks/jz.txt"&&part[2]+54===x&&part[3]+49===y;
      const recorded=move.whiteResponse?.component;
      const part=recorded&&matches(recorded)?recorded:
        (await game.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y})).find(matches);
      cached={store:game.store,part:part??null};jzPawnCapturePlacements.set(move,cached);
    }
    if(cached.part)return cached.part;
  }
  return null;
}

function originalOriginAt(current,piece,history,lookup,end=history.length) {
  if(lookup)return lookup.originAt(current,piece);
  let at=current;
  for(let i=end-1;i>=0;i--) {
    const move=history[i];
    if(same(move.to,at)) {
      if(move.piece!==piece||move.deploy||!square(move.from))return null;
      at=move.from;
    } else if(same(move.from,at))return null;
  }
  return at;
}

// The capture remains an exchange while the same original register stands
// on the square. A departure, replacement, or quiet return ends the offer.
export function standingRegisterInterception(markers,history,target,end=history.length,first=0) {
  for(let i=end-1;i>=first;i--) {
    const move=history[i];
    if(same(move.to,target)) {
      if(move.piece!=="queensB" || move.captured!=="queensW" || move.deploy || !square(move.from))return -1;
      const register=originalOriginAt(move.from,"queensB",history,null,i);
      if(!markers?.registerQueens?.some(start=>same(start,register)))return -1;
      const victim=originalOriginAt(target,"queensW",history,null,i);
      return victim && !same(victim,markers.whiteQueenStart)?i:-1;
    }
    if(same(move.from,target))return -1;
  }
  return -1;
}

function legalCapture(board,from,to,piece) {
  if(!black(board.get(key(to))) || same(from,to))return false;
  const dx=to[0]-from[0],dy=to[1]-from[1],ax=Math.abs(dx),ay=Math.abs(dy);
  if(piece==="pawnsW")return ax===1 && dy===1;
  if(piece==="knightsW")return (ax===1 && ay===2)||(ax===2 && ay===1);
  if(piece==="kingsW")return Math.max(ax,ay)===1;
  const diagonal=ax===ay && ax>0,straight=(dx===0)!==(dy===0);
  if(piece==="bishopsW"?!diagonal:piece==="rooksW"?!straight:piece==="queensW"?!(diagonal||straight):true)return false;
  const distance=Math.max(ax,ay);
  if(distance>4096) {
    for(const [atKey] of board) {
      const [x,y]=atKey.split(",").map(Number),vx=x-from[0],vy=y-from[1],n=Math.max(Math.abs(vx),Math.abs(vy));
      if(n>0&&n<distance&&vx===n*Math.sign(dx)&&vy===n*Math.sign(dy))return false;
    }
  } else for(let n=1;n<distance;n++)if(board.has(key([from[0]+n*Math.sign(dx),from[1]+n*Math.sign(dy)])))return false;
  return true;
}

function kingCaptureResult(from,to,piece,{history=[],stateQueenOrigins=[]}={}) {
  const origin=originalOriginAt(from,piece,history),stateQueen=piece==="queensW"&&stateQueenOrigins.some(start=>same(originalActorAt(start,"queensW",history),from));
  return {ok:true,from:[...from],to:[...to],piece,captured:"kingsB",terminalKingCapture:true,
    ...(origin?{actorOrigin:[...origin]}:{}),role:stateQueen?"state-queen-king-capture":"king-capture",
    reason:"Capture Black's king; the game ends immediately."};
}

// Terminal captures depend only on physical move legality. Guardian identity,
// exposure, construction safety and release endpoints cannot restrict a win.
export function chooseWhiteKingCapture(board,options={}) {
  if(!board?.get || board.blackKingAbsent === true)return null;
  const kings=[],actors=[];
  if(options.kingSquares&&options.bounds) {
    const nearby=new Map(),add=from=>{const piece=board.get(key(from));if(white(piece))nearby.set(key(from),{from,piece});};
    for(const to of options.kingSquares.filter(square))if(board.get(key(to))==="kingsB") {
      kings.push(to);
      for(const [dx,dy]of axes)for(let n=1;;n++) {
        const from=[to[0]+dx*n,to[1]+dy*n];if(!within(from,options.bounds))break;
        if(board.has(key(from))){add(from);break;}
      }
      for(const [dx,dy]of steps)add([to[0]+dx,to[1]+dy]);
    }
    actors.push(...nearby.values());
  } else {
    for(const [at,piece]of board)if(piece==="kingsB")kings.push(at.split(",").map(Number));
    // Most local components contain no king. Do not parse or rank their wall
    // actors on every audit edge merely to establish that no win is present.
    if(!kings.length)return null;
    for(const [at,piece]of board)if(white(piece))actors.push({from:at.split(",").map(Number),piece});
  }
  if(!kings.length)return null;
  kings.sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
  actors.sort((a,b)=>priorities.indexOf(a.piece)-priorities.indexOf(b.piece)||a.from[1]-b.from[1]||a.from[0]-b.from[0]);
  for(const to of kings)for(const {from,piece}of actors)if(legalCapture(board,from,to,piece))return kingCaptureResult(from,to,piece,options);
  return null;
}

// Query the sparse world around each actual king rather than enumerating the
// assembled board. A moved or edited king is in the sparse overlay, even
// after returning to an original king square.
export async function chooseWhiteKingCaptureInGame(game,{isCurrent=()=>true}={}) {
  const move=await findWhiteKingCapture(game,isCurrent);
  return move ? kingCaptureResult(move.from,move.to,move.piece,{history:game.history,
    stateQueenOrigins:[game.store.manifest.markers?.whiteQueenStart].filter(Boolean)}) : null;
}

// Capturing an original trapped construction queen is a different obligation
// from responding to a mobile register queen. Follow identity through history.
export function registerQueenTargetDefense(board,to,policy,{history=[],remainingQueenBudget=null}={}) {
  if(!square(to)||board.get(key(to))!=="queensB")return null;
  const template=exposureTemplates.get(policy)??policy?.exposureGeometry;if(!template||excludesExposure(template))return null;
  const origin=originalOriginAt(to,"queensB",history);
  if(origin&&originallyTrappedQueen(template,origin))return null;
  const exposure=originalExposureAt(template,to)??unexposed;
  const initial=exposure.defenses.get(key(to));
  if(initial?.classification==="unsafe")return {...initial,unsafeInOriginalPosition:true,originallyExposed:true};
  const context=createDefenderSafetyContext(template,{board,history});
  const bounds={...policy.bounds};
  for(const [at]of board){const [x,y]=at.split(",").map(Number);bounds.minX=Math.min(bounds.minX,x);bounds.maxX=Math.max(bounds.maxX,x);bounds.minY=Math.min(bounds.minY,y);bounds.maxY=Math.max(bounds.maxY,y);}
  const current=exposedDefenseAt(template,to,{board,bounds,history,context,remainingQueenBudget,original:exposure});
  return current?{...current,originallyExposed:Boolean(initial)}:null;
}

export function whiteRegisterQueenCaptureViolation(board,move,policy,{history=[],remainingQueenBudget=null}={}){
  if(!move?.piece?.endsWith("W")||!square(move.to)||board.get(key(move.to))!=="queensB")return null;
  const defense=registerQueenTargetDefense(board,move.to,policy,{history,remainingQueenBudget});
  const candidate=defense?.captureChecks?.find(check=>same(check.capture.from,move.from)&&check.capture.piece===move.piece);
  if(!defense?.unsafeInOriginalPosition&&!defense?.currentCaptureUnsafe&&candidate?.ok!==false)return null;
  return {kind:"unsafe-exposed-queen-capture",from:[...move.from],to:[...move.to],piece:move.piece,
    classification:defense?.classification??null,unsafeInOriginalPosition:defense?.unsafeInOriginalPosition===true,
    ...(candidate?.ok===false?{candidateUnsafe:true,captureSafety:candidate}:{})};
}

// Vacating the square below a Black pawn lets it push on Black's next turn.
// The original square index resolves the only actors that push could release.
function vacatedPawnBlockade(board,move,policy,{history=[],actorLocations=null}={}) {
  if(!square(move.from))return null;
  const guards=policy.pawnPushGuards?.[key(move.from)];
  if(!guards)return null;
  const pawn=[move.from[0],move.from[1]+1];
  if(same(move.to,pawn)||board.get(key(pawn))!=="pawnsB")return null;
  for(const [x,y,piece] of guards){
    const origin=[x,y],id=key(origin);
    if(same(move.to,origin)||board.get(id)!==piece)continue;
    const start=actorLocations instanceof Map&&actorLocations.has(id)?actorLocations.get(id):
      actorLocations&&Object.hasOwn(actorLocations,id)?actorLocations[id]:origin;
    if(!start||!same(originalActorAt(start,piece,history),origin))continue;
    return {kind:"unsafe-guardian-capture-reply",from:move.from,to:move.to,piece:move.piece,
      blackReply:{from:pawn,to:move.from,piece:"pawnsB",captured:null},
      violations:[{kind:"initially-immobile-black-piece-mobile",origin,piece,from:origin,to:pawn}],
      reason:"Vacating the capturer's square would let a Black pawn push and free an originally blockaded Black piece."};
  }
  return null;
}

// All physical White capture paths share the target veto. A king capture
// ends play before the construction's blockade could matter.
export function whiteCaptureViolation(board,move,policy,options={}){
  if(!move?.piece?.endsWith("W")||!square(move.to))return null;
  const captured=board.get(key(move.to));
  if(!black(captured)||captured==="kingsB")return null;
  if(!policy)policy=cachedWhiteCapturePolicy(options.template);
  const restriction=policy.staticCaptureSquares[key(move.to)];
  if(restriction)return {kind:"static-capture-restriction",to:move.to,from:move.from,piece:move.piece,captured,
    restriction,reason:staticCaptureRestrictionReason(restriction)};
  const opened=vacatedPawnBlockade(board,move,policy,options);if(opened)return opened;
  if(isUnrestrictedWhiteCaptureSquare(move.to,policy))return null;
  if(policy.gateBishopOrigins?.length&&(captured==="bishopsB"||captured==="pawnsB"&&move.piece==="queensW")){
    const history=options.history??[];
    const origin=options.stateQueenOrigin??options.continuation?.stateQueenOrigin;
    const stateOrigins=origin?[origin]:policy.stateQueenOrigins??[];
    const state=move.piece==="queensW"&&(options.stateQueen!==undefined?same(options.stateQueen,move.from):
      stateOrigins.some(origin=>same(originalActorAt(origin,"queensW",history),move.from)));
    const currentGates=origins=>new Set(origins.map(origin=>originalActorAt(origin,"bishopsB",history)).filter(Boolean).map(key));
    if(captured==="bishopsB"&&currentGates(policy.gateBishopOrigins).has(key(move.to))){
      const mobile=currentGates(policy.mobileGateBishopOrigins??[]);
      const defenders=gateBishopCaptureDefenders(board,move,state,at=>mobile.has(key(at)),isAuthoredWhiteCapture({...move,captured},policy.captureExceptions));
      if(defenders.length)return {kind:"defended-gate-bishop-capture",from:move.from,to:move.to,piece:move.piece,captured,defenders,
        reason:"A Black defender still prevents this White capture of the gate bishop."};
    }
    if(captured==="pawnsB"&&state){
      const gates=currentGates(policy.mobileGateBishopOrigins??[]);
      const defender=blackDefendersAfterWhiteCapture(board,move).find(d=>d.piece==="bishopsB"&&gates.has(key(d.from)));
      if(defender)return {kind:"gate-bishop-defends-pawn",from:move.from,to:move.to,piece:move.piece,captured,defender,
        reason:"The state queen cannot capture a Black pawn defended by a local gate bishop."};
    }
  }
  return captured==="queensB"?whiteRegisterQueenCaptureViolation(board,move,policy,options):null;
}

export function rejectedWhiteCapture(violation,move){
  return {ok:false,status:violation.kind,invariantFailure:false,guardianCaptureRejected:true,
    reason:violation.reason??"White must leave the register queen on its unsafe square.",
    analysis:{stage:violation.kind,rejectedCandidate:move,violations:[violation],candidatePlayed:false}};
}

// Offline callers must supply the full local move history when the fixture
// has changed. An empty history denotes an untouched set of original actors.
export function chooseWhiteCapture(board,lastMove,policy,{history=[],excludedOrigins=[],kingSquares=null,remainingQueenBudget=null,baseline=null,actorLocations=null}={}) {
  const terminalOptions={history,stateQueenOrigins:policy?.stateQueenOrigins??[]};
  const knownKings=kingSquares??(policy?.kingOrigins??[]).map(origin=>originalActorAt(origin,"kingsB",history));
  const indexedTerminal=knownKings.length&&policy?.bounds?chooseWhiteKingCapture(board,{...terminalOptions,kingSquares:knownKings,bounds:policy.bounds}):null;
  const terminal=indexedTerminal??chooseWhiteKingCapture(board,terminalOptions);if(terminal)return terminal;
  if(policy?.schemaVersion!==WHITE_CAPTURE_POLICY_VERSION)return stop("Unsupported White capture policy version.");
  const abstractPass=lastMove?.side==="B"&&lastMove.pass===true&&!lastMove.from&&!lastMove.to&&!lastMove.piece&&!lastMove.captured;
  if(!abstractPass&&(!lastMove || !black(lastMove.piece) || !square(lastMove.to)))return stop("A recorded Black move is required.");
  const exposureTemplate=exposureTemplates.get(policy)??policy.exposureGeometry,defenses=new Map();
  const targetDefense=to=>{const at=key(to);if(!defenses.has(at))defenses.set(at,registerQueenTargetDefense(board,to,policy,{history,remainingQueenBudget}));return defenses.get(at);};
  // Setup may already contain a deployed register with no recorded queen move.
  const queens=[];
  if(board.blackQueenAbsent!==true)for(const [at,piece] of board)if(piece==="queensB")queens.push(at.split(",").map(Number));
  queens.sort((a,b)=>Number(same(b,lastMove?.to))-Number(same(a,lastMove?.to))||a[1]-b[1]||a[0]-b[0]);
  for(const target of queens) {
      if(policy.staticCaptureSquares[key(target)]||!exposureTemplate||!originallyExposedSquare(exposureTemplate,target))continue;
      const defense=targetDefense(target);
      if(defense?.originallyExposed&&!defense.unsafeInOriginalPosition&&!defense.currentCaptureUnsafe) {
        const candidates=defense.safeCapturers.map(actor=>({from:actor.from,piece:actor.piece,origin:originalOriginAt(actor.from,actor.piece,history)}));
        for(const actor of candidates)if(actor.from&&board.get(key(actor.from))===actor.piece&&legalCapture(board,actor.from,target,actor.piece)) {
          if(vacatedPawnBlockade(board,{...actor,to:target},policy,{history,actorLocations}))continue;
          return {ok:true,from:[...actor.from],to:[...target],piece:actor.piece,captured:"queensB",
            ...(actor.origin?{actorOrigin:[...actor.origin]}:{}),exposedQueenPriority:true,role:"exposed-register-queen-capture",
            reason:"Immediately capture the register queen on an exposed square."};
        }
        // A previously exposed target may have no remaining physical attacker.
        // It supplies no capture; continue checking other surviving queens.
      }
  }
  const targets=[];
  const mandatoryKeys=new Set();
  for(const rule of policy.captureExceptions??[])if(rule.targets.includes(board.get(key(rule.to)))) {
    mandatoryKeys.add(key(rule.to));if(!targets.some(p=>same(p,rule.to)))targets.push(rule.to);
  }
  if(!abstractPass&&allowedTargets.has(lastMove.piece) && board.get(key(lastMove.to))===lastMove.piece && !targets.some(p=>same(p,lastMove.to)))targets.push(lastMove.to);
  const excluded=new Set(excludedOrigins.map(key));
  let state,bishopSafety;
  let haltContinuation=null;
  // After Qxm17, HALT has a quiet approach before the final king capture.
  for(const origin of policy.stateQueenOrigins??[]) {
    const from=originalActorAt(origin,"queensW",history);
    if(!from||board.get(key(from))!=="queensW")continue;
    if(policy.source==="state_caps/halt_state_top.txt"&&same(from,[24,16])&&knownKings.some(p=>square(p)&&board.get(key(p))==="kingsB")&&!board.has("25,15"))
      haltContinuation={ok:true,from:[...from],to:[25,15],piece:"queensW",captured:null,actorOrigin:[...origin],
        role:"halt-continuation",reason:"After capturing the HALT entrance pawn, play the manuscript's Qn16 threat (local 25,15); the viewer then continues to king capture."};
  }
  const haltThreats=haltContinuation?haltApproachQueens(board,haltContinuation).map(actor=>actor.from):[],haltThreatKeys=new Set(haltThreats.map(key));
  const orderedTargets=haltThreats.length?[...targets.filter(to=>mandatoryKeys.has(key(to))),
    ...haltThreats.filter(to=>!mandatoryKeys.has(key(to))),
    ...targets.filter(to=>!mandatoryKeys.has(key(to))&&!haltThreatKeys.has(key(to)))]:targets;
  let restrictedTarget=null;
  for(const to of orderedTargets) {
    const restriction=policy.staticCaptureSquares[key(to)];
    if(restriction){restrictedTarget??=restriction;continue;}
    if(board.get(key(to))==="queensB"&&!isUnrestrictedWhiteCaptureSquare(to,policy)){
      const defense=targetDefense(to);if(defense?.unsafeInOriginalPosition||defense?.currentCaptureUnsafe)continue;
    }
    if(!mandatoryKeys.has(key(to))&&haltContinuation&&!haltThreatKeys.has(key(to)))return haltContinuation;
    state??=guardianState(policy,history);
    for(const actorIndex of whiteCaptureCandidates(policy,to,{board,state})) {
      const actor=policy.actors[actorIndex];if(!actor || excluded.has(key(actor.origin)))continue;
      const from=state.position(actorIndex);
      if(!from || board.get(key(from))!==actor.piece || !legalCapture(board,from,to,actor.piece))continue;
      if(board.get(key(to))==="queensB"&&targetDefense(to)?.captureChecks?.some(check=>same(check.capture.from,from)&&!check.ok))continue;
      if(!mandatoryKeys.has(key(to))&&haltThreatKeys.has(key(to))&&!protectsHaltApproach(board,haltContinuation,{from,to,piece:actor.piece}))continue;
      // Ordinary guardians may recapture mutually defending original mobile
      // gate bishops. Every independent or newly discovered defender still counts.
      const candidate={from,to,piece:actor.piece};
      const forbidden=board.get(key(to))==="bishopsB"?whiteCaptureViolation(board,candidate,policy,{history,actorLocations}):
        vacatedPawnBlockade(board,candidate,policy,{history,actorLocations});
      if(forbidden)continue;
      const exception=policy.captureExceptions?.find(rule=>isAuthoredWhiteCapture({to,piece:actor.piece,captured:board.get(key(to))},[rule]));
      if(lastMove.piece==="bishopsB"&&lastMove.captured==="pawnsW"&&same(lastMove.to,to)&&exposureTemplate){
        bishopSafety??=createDefenderSafetyContext(exposureTemplate,{board,history,baseline,actorLocations});
        if(!defenderCaptureSafety(board,{from,to,piece:actor.piece},{context:bishopSafety}).ok)continue;
      }
      return {ok:true,from:[...from],to:[...to],piece:actor.piece,captured:board.get(key(to)),
        ...(exception?{authoredCaptureException:exception.id}:{}),
        actorOrigin:[...actor.origin],actorIndex,reason:"Capture Black's moved piece with its prescribed local White guardian."};
    }
  }
  if(haltContinuation)return haltContinuation;
  if(restrictedTarget)return stop(staticCaptureRestrictionReason(restrictedTarget));
  return stop("No surviving prescribed White guardian has an available capture.");
}

const checkedPosition=Symbol("checked White position");

export class WhiteStrategy {
  constructor(store,policies=null,{yieldControl=null,useExposureWorker=false}={}) {
    this.store=store;this.suppliedPolicies=policies;this.policyIndex=null;this.fingerprints=new WeakMap();this.yieldControl=yieldControl;
    this.proposals=new WeakMap();this.captureExceptionParts=new Map();this.captureExceptionQueries=new Map();
    this.useExposureWorker=useExposureWorker;this.generation=0;
  }
  cancel(){this.generation++;this.proposals=new WeakMap();this.continuation?.cancel();this.worldRules?.exposureCache?.cancel();}
  dispose(){this.generation++;this.disposed=true;this.continuation?.dispose();this.worldRules?.exposureCache?.dispose();}
  async preparePolicies() {
    if(this.policyIndex)return;
    const bundle=this.suppliedPolicies;
    if(bundle===null){this.policyIndex=new Map();return;}
    if(!Array.isArray(bundle) && bundle.schemaVersion!==WHITE_CAPTURE_POLICY_VERSION)
      throw new Error("Unsupported White capture policy bundle version.");
    this.policyIndex=new Map((Array.isArray(bundle)?bundle:bundle.policies).map(policy=>[policy.geometryFingerprint,policy]));
  }
  async policyFor(template,{gateOnly=false}={}) {
    // A neighbouring Black actor can trigger a gate identity query on
    // an otherwise untouched template. Use the same authored setup rules
    // without compiling and sorting thousands of White guardians first.
    if(gateOnly && this.suppliedPolicies===null && !template.exposureTemplate && !compiledRoles.has(template)){
      if(!gateRules.has(template))gateRules.set(template,gateBishopRules(template));
      return gateRules.get(template);
    }
    if(this.suppliedPolicies===null)return cachedWhiteCapturePolicy(template);
    if(!this.fingerprints.has(template))this.fingerprints.set(template,whiteGeometryFingerprint(template));
    const policy=this.policyIndex.get(this.fingerprints.get(template));
    return policy?.schemaVersion===WHITE_CAPTURE_POLICY_VERSION?policy:null;
  }
  async authoredCaptureTargets(game) {
    // Original entrance targets are empty. Any surviving Black arrival or
    // editor placement there is a sparse override, even when Black's latest
    // move occurred elsewhere. Changed component footprints also cover local
    // fixtures with an already occupied target. Never scan the machine board.
    const last=game.history.at(-1);
    const points=new Set([last?.from,last?.to].filter(square).map(key));
    for(const [at,piece] of game.dynamic)if(piece==="bishopsB"||piece==="pawnsB")points.add(at);
    const pending=[];
    for(const signature of points){
      const cached=this.captureExceptionQueries.get(signature);
      if(cached===true)continue;
      if(cached){pending.push(cached);continue;}
      // Find immutable placement rules once. A recurring Black shuttle
      // still checks the current occupants of every registered target below.
      const [x,y]=this.store.coordinatesOf?.(signature)??signature.split(",").map(Number);
      const query=Promise.resolve(this.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y})).then(parts=>{
        for(const [,id,ox,oy] of parts){
          const t=this.store.templates[id];
          if(!t||x<ox||x>=ox+t.width||y<oy||y>=oy+t.height)continue;
          for(const rule of authoredWhiteCaptureExceptions(t.source,[ox,oy]))
            this.captureExceptionParts.set(key(rule.to),rule);
        }
        if(this.captureExceptionQueries.get(signature)===query)this.captureExceptionQueries.set(signature,true);
      }).catch(error=>{
        if(this.captureExceptionQueries.get(signature)===query)this.captureExceptionQueries.delete(signature);
        throw error;
      });
      this.captureExceptionQueries.set(signature,query);
      pending.push(query);
    }
    // A long machine line can leave thousands of bishops on changed squares.
    // Evict old visits only, never the active set midway through its own scan.
    if(this.captureExceptionQueries.size>Math.max(512,2*points.size))
      for(const at of this.captureExceptionQueries.keys())if(!points.has(at))this.captureExceptionQueries.delete(at);
    if(pending.length)await Promise.all(pending);
    const targets=[];
    for(const rule of this.captureExceptionParts.values())if(rule.targets.includes(await game.pieceAt(...rule.to)))targets.push([...rule.to]);
    return targets.sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
  }
  async worldInvariants(){
    await this.preparePolicies();
    if(!this.worldRules){const {WhiteWorldInvariants}=await import("./white-world-invariants.js");
      if(this.disposed)throw new Error("The White responder was disposed.");
      this.worldRules??=new WhiteWorldInvariants(this.store,{policyFor:(template,options)=>this.policyFor(template,options),useExposureWorker:this.useExposureWorker});}
    return this.worldRules;
  }
  async checkpointHistory(game,isCurrent){
    const generation=this.generation;
    const current=()=>!this.disposed&&this.generation===generation&&isCurrent();
    if(!current())return false;
    return (await this.worldInvariants()).checkpointHistory(game,current);
  }
  async exposedQueenCapture(game,targets,isCurrent,accept,activatesBlock,marchRegisters,checkpoint,lookup) {
    const invariants=await this.worldInvariants();
    for(const target of targets) {
      if(checkpoint)await checkpoint();
      if(!isCurrent())return stop("Position changed.");
      if(await game.pieceAt(...target)!=="queensB"||await invariants.staticCaptureRestriction(target))continue;
      const contexts=await invariants.queenTargetDefenses(game,target,{isCurrent,includeDefenderChain:false,includeHistory:false,lookup});
      if(contexts.some(item=>item.defense?.unsafeInOriginalPosition))continue;
      if(contexts.some(item=>item.incomplete)){
        if(marchRegisters)continue;
        return {...stop("The exposed-defender safety fixture exceeds its finite piece budget."),exposedQueenPriority:true};
      }
      if(!contexts.some(item=>item.originallyExposed)){
        marchRegisters?.add(key(target));
        continue;
      }
      const hit=marchRegisters?standingRegisterInterception(game.store.manifest.markers,game.history,target):-1;
      const activation=hit>=0?(await victoryMarchState(game,isCurrent))?.activations[0]:null;
      for(const {part,defense,originallyExposed}of contexts){
      if(!originallyExposed)continue;
      const [x,y]=target;
      const candidates=(defense?.safeCapturers??[]).map(actor=>{
        const from=actor.from.map((n,i)=>n+part[i+2]);
        return {from,origin:originalOriginAt(from,actor.piece,game.history,lookup),piece:actor.piece};
      });
      const nearby=new Set();
      for(const ray of await game.slidingRayLimits(target,"queensB"))if(ray.capture&&Number.isFinite(ray.distance))
        nearby.add(key(ray.blockerSquare));
      for(const [dx,dy] of steps)nearby.add(key([x+dx,y+dy]));
      const fallback=[];
      for(const at of nearby){const from=at.split(",").map(Number),piece=await game.pieceAt(...from);
        if(white(piece))fallback.push({from,piece,origin:originalOriginAt(from,piece,game.history,lookup),
          newBlock:Boolean(activatesBlock && piece==="queensW" && await activatesBlock(from))});}
      // Preserve the designated sequence ahead of any physical fallback.
      fallback.sort((a,b)=>Number(a.newBlock)-Number(b.newBlock)
        ||Math.abs(a.from[0]-x)+Math.abs(a.from[1]-y)-Math.abs(b.from[0]-x)-Math.abs(b.from[1]-y)
        ||a.from[1]-b.from[1]||a.from[0]-b.from[0]);candidates.push(...fallback);
      // A pawn can seal the pair's line. Try each safe queen in the
      // designated order, including after unrelated intervening plies.
      if(activation && hit>activation.ply){
        candidates.sort((a,b)=>Number(b.piece==="queensW")-Number(a.piece==="queensW"));
      }
      for(const actor of candidates)if(actor.from&&await game.pieceAt(...actor.from)===actor.piece
        &&await game.validatePattern(actor.piece,actor.from,target,"queensB")) {
        if(!isCurrent())return stop("Position changed.");
        const candidate={ok:true,from:[...actor.from],to:[...target],piece:actor.piece,captured:"queensB",component:[...part],
          ...(actor.origin?{actorOrigin:[...actor.origin]}:{}),exposedQueenPriority:true,role:"exposed-register-queen-capture",
          reason:"Immediately capture the register queen on an exposed square."};
        const checked=await invariants.exposedCaptureSafety(game,candidate,{isCurrent});
        if(checked.ok){if(!accept||await accept(candidate))return candidate;continue;}
        if(checked.cancelled)return checked;
      }
      }
    }
    return null;
  }
  async propose(game,{isCurrent=()=>true,playback=null}={}) {
    const version=game.positionVersion;
    const generation=this.generation,current=()=>!this.disposed&&generation===this.generation&&isCurrent()&&game.positionVersion===version&&game.store===this.store;
    if(game.turn!=="W"||game.outcome)return stop("White must be to move in an unfinished game.");
    let nextYield=0;
    const checkpoint=this.yieldControl && (async()=>{
      if(performance.now()<nextYield)return;
      await this.yieldControl();
      nextYield=performance.now()+12;
    });
    const terminal=await this.proposeKingCapture(game,{isCurrent:current});if(terminal)return terminal;
    if(checkpoint)await checkpoint();
    if(!current())return stop("Position changed.");
    let invariants;try{invariants=await this.worldInvariants();}catch(error){return stop(error.message);}
    const existing=await invariants.inspect(game,{isCurrent:current,beginDecision:true,checkpoint});if(!existing.ok)return existing;
    const decision=existing.decision;
    const result=await this.#proposeChecked(game,{current,version,invariants,checkpoint,playback,decision});
    if(decision&&!invariants.finishDecision(game,decision))return stop("Position changed.");
    return result;
  }
  async #proposeChecked(game,{current,version,invariants,checkpoint,playback,decision}){
    const lookup=await preparePieceHistoryForDecision(game.history,current,checkpoint);
    if(!current())return stop("Position changed.");
    const march=await victoryMarchState(game,current,lookup);
    const previousLock=firstMarchLockCapture(game,march);
    if(previousLock)return {ok:false,marchMilestone:previousLock,reason:lockCaptureReason(previousLock)};
    const strategy=march?.part?await import("../../march/victory-march.js"):null;
    if(!current())return stop("Position changed.");
    let defense;
    if(strategy){
      const {marchHistoryFailure,pendingMarchDefense}=await import("../../march/victory-march-history.js");
      const failure=await marchHistoryFailure(game,march,current,invariants,checkpoint,lookup);
      if(failure)return failure;
      defense=pendingMarchDefense(game);
    }
    const kingPositions=new WeakMap();
    const stateStart=this.store.manifest.markers?.whiteQueenStart;
    const options={invariants,isCurrent:current,checkpoint,kingPositions,lookup,decision};
    const stateQueen=stateStart&&originalActorAt(stateStart,"queensW",game.history,lookup);
    const activates=move=>!march&&move.piece==="queensW"&&Boolean(stateStart)&&!same(move.from,stateQueen);
    const safeActivation=async move=>{
      if(!activates(move)&&!kingPositions.has(game))return true;
      return (await import("../../march/victory-march.js")).marchKingsSafeAfter(game,move,current,kingPositions);
    };
    const accept=strategy?((move,context)=>(!defense||move.captured===defense.piece&&same(move.to,defense.target))
      &&strategy.marchMoveAllowed(game,move,march,{...options,prescribedCapture:true,...context})):safeActivation;
    const activatesBlock=strategy?(from=>strategy.activatesMarchBlock(game,from,march)):null;
    const lockReply=defense?.move,bishopThreats=[];
    if(lockReply && !await accept(lockReply))return stop("The required immediate recapture of the bishop-lock pawn is unavailable.");
    const capture=lockReply?{...lockReply,ok:true,role:"Bishop-lock recapture",marchStage:"bishop-lock-assault",
      reason:"Recapture the original lock pawn immediately on the entrance."}:await this.proposeCapture(game,{
      isCurrent:current,accept,activatesBlock,marching:Boolean(strategy),checkpoint,
      stateBishop:strategy?(from=>strategy.marchStateQueenBishopCapture(game,from,options,accept,defense,bishopThreats)):null,
      [checkedPosition]:{game,version,invariants,lookup,decision,requiredTarget:defense?.target}});
    if(!current())return stop("Position changed.");
    if(capture.exposedQueenPriority&&!capture.ok)return capture;
    if(capture.invariantFailure&&!capture.analysis?.rejectedCandidate)return capture;
    let result=capture;
    const routeStart=this.store.manifest.markers?.whiteQueenStart;
    const optionalCapture=capture.ok&&!capture.exposedQueenPriority&&!capture.authoredCaptureException&&capture.captured!=="kingsB";
    let checkEndpoint=false;
    if(!march&&optionalCapture&&capture.piece!=="queensW"){
      const start=lookup?.quietPrefix(routeStart)?.length??0;
      for(let i=game.history.length-1;i>=start;i--)if(game.history[i].whiteResponse?.release){checkEndpoint=true;break;}
    }
    const committed=!march&&optionalCapture?await committedJzPlacement(game,lookup):undefined;
    const quietReset=strategy&&game.halfmoves>=MARCH_CLOCK_RESET_HALFMOVES&&result.ok&&!result.captured&&result.piece!=="pawnsW";
    if(march&&(!result.ok||quietReset)) {
      if(defense)return {ok:false,invariantFailure:true,status:"march-confinement-violation",
        reason:defense.violation.reason+" White has no permitted immediate capture.",
        analysis:{stage:"march-confinement",recordedPly:game.history.length,violations:[defense.violation]}};
      const clockGuardReply=(board,target,from,trail)=>this.canRecaptureGateBishop(board,target,from,march,
        trail?.matches(board.history)?{...options,lookup:trail}:options);
      result=strategy?await strategy.proposeVictoryMarch(game,march,{...options,clockGuardReply,stateQueen,bishopThreats,quietContinuation:quietReset?result:null})
        :stop("The moved White queen has no original component in this position.");
    } else if(!march&&(!capture.ok||checkEndpoint||committed) && routeStart && game.history.at(-1)?.piece?.endsWith("B")) {
      const {WhiteContinuation}=await import("./white-continuation.js");
      this.continuation??=new WhiteContinuation(this.store,invariants);
      result=await this.continuation.propose(game,{isCurrent:current,checkpoint,playback,committed,lookup,accept:safeActivation,...(checkEndpoint||committed?{guardianCapture:capture}:{})});
      if(!result.ok&&checkEndpoint&&!committed&&!result.jzDualGateCommitted&&!result.invariantFailure&&!result.guardianCaptureRejected&&result.status!=="unsafe-guardian-capture")result=capture;
      if(!result.ok && capture.deferred&&!result.jzDualGateCommitted)result={...result,deferred:true,
        reason:`${capture.reason} ${result.reason}`};
    }
    if(!current())return stop("Position changed.");
    if(!result.ok){const settled=await invariants.inspect(game,{isCurrent:current,allowPendingKingCapture:false});return settled.ok?result:settled;}
    if(!march&&!await safeActivation(result)){
      result=await this.proposeCapture(game,{isCurrent:current,checkpoint,accept:safeActivation,
        [checkedPosition]:{game,version,invariants,lookup,decision}});
      if(!result.ok)return stop("The proposed release would expose a White king and no safe alternative capture is available.");
    }
    let afterCandidate;
    if(activates(result)){
      // The first wall-queen move starts the assembled confinement audit.
      // Changes before activation can matter well outside this queen's rays.
      const {marchConfinementCheck}=await import("../../march/victory-march-history.js");
      const confinement=marchConfinementCheck(invariants,{checkpoint});
      afterCandidate=(board,changed,history,ready,context)=>confinement(board,[],history,ready,context);
    }
    const inspect=move=>invariants.inspect(game,{move,isCurrent:current,afterCandidate,lookup,decision});
    const checked=await inspect(result);
    if(!checked.ok){
      const violation=checked.analysis?.violations?.[0];
      if(!afterCandidate||!violation?.kind?.startsWith("march-black-")||!violation.from)return checked;
      const interception=await this.proposeCapture(game,{isCurrent:current,checkpoint,
        accept:async candidate=>(await inspect(candidate)).ok&&await safeActivation(candidate),
        [checkedPosition]:{game,version,invariants,lookup,decision,requiredTarget:violation.from}});
      if(!interception.ok)return checked;
      result={...interception,reason:"Capture the local actor before it can use the opening into the march route."};
    }
    if(!current())return stop("Position changed.");
    const endpoint=activates(result);
    const milestone=(march?.part || endpoint) && marchLockCapture(game,result);
    const proposal={...result,version,endpoint,...(milestone?{marchMilestone:milestone}:{})};
    for(const name of ["from","to","actorOrigin","component"])if(proposal[name])Object.freeze(proposal[name]);
    Object.freeze(proposal);this.proposals.set(proposal,game);return proposal;
  }
  async proposeKingCapture(game,{isCurrent=()=>true}={}) {
    const version=game.positionVersion,generation=this.generation;
    const current=()=>!this.disposed&&generation===this.generation&&isCurrent()&&game.positionVersion===version&&game.store===this.store;
    const result=await chooseWhiteKingCaptureInGame(game,{isCurrent:current});if(!result||!current())return null;
    const march=await victoryMarchState(game,current);
    let priorFailure=null;
    if(march?.part){
      const {marchHistoryFailure}=await import("../../march/victory-march-history.js");
      priorFailure=await marchHistoryFailure(game,march,current,await this.worldInvariants());
      if(!priorFailure){
        const check=await (await this.worldInvariants()).inspect(game,{isCurrent:current});
        if(!check.ok)priorFailure=check;
      }
    }
    if(!current())return null;
    const proposal={...result,version,endpoint:false,...(priorFailure?{priorInvariantFailure:priorFailure}:{} )};
    for(const name of ["from","to","actorOrigin"])if(proposal[name])Object.freeze(proposal[name]);
    Object.freeze(proposal);this.proposals.set(proposal,game);return proposal;
  }
  async canRecaptureGateBishop(board,target,from,march,options){
    const {isCurrent,checkpoint,invariants}=options;
    if(!isCurrent())return false;
    const {marchMoveAllowed,marchStateQueenBishopCapture}=await import("../../march/victory-march.js");
    if(!march)march=await victoryMarchState(board,isCurrent);
    if(!isCurrent()||!march?.part)return false;
    const accept=move=>same(move.to,target)&&(!from||same(move.from,from))
      &&marchMoveAllowed(board,move,march,{...options,prescribedCapture:true});
    const reply=await this.proposeCapture(board,{isCurrent,checkpoint,accept,marching:true,
      stateBishop:square=>(!from||same(square,from))&&marchStateQueenBishopCapture(board,square,options,accept,{piece:"bishopsB",target}),
      [checkedPosition]:{game:board,version:board.positionVersion,invariants,requiredTarget:target,requiredFrom:from,
        ...(options.lookup?.matches(board.history)&&{lookup:options.lookup})}});
    return isCurrent()&&reply.ok&&reply.captured==="bishopsB"&&same(reply.to,target);
  }
  async proposeCapture(game,{isCurrent=()=>true,accept=null,activatesBlock=null,marching=false,checkpoint,stateBishop,[checkedPosition]:checked}={}) {
    const decision=checked?.decision;
    const version=game.positionVersion,generation=this.generation;
    const current=()=>!this.disposed&&generation===this.generation&&isCurrent() && game.positionVersion===version && game.store===this.store;
    if(!current())return {...stop("Position changed."),version};
    if(game.turn!=="W" || game.outcome)return {...stop("White must be to move in an unfinished game."),version};
    // The assembled responder has already checked king captures and the
    // actual history. Standalone callers need these same checks here.
    let invariants=checked?.game===game&&checked.version===version?checked.invariants:null;
    if(!invariants){
      const terminal=await this.proposeKingCapture(game,{isCurrent:current});if(terminal)return terminal;
      try{invariants=await this.worldInvariants();}catch(error){return {...stop(error.message),version};}
      const existing=await invariants.inspect(game,{isCurrent:current});if(!existing.ok)return {...existing,version};
    }
    const stamped=result=>{
      if(!current())return {...stop("Position changed."),version};
      const proposal={...result,version};
      if(proposal.ok) {
        for(const name of ["from","to","actorOrigin","component"])if(proposal[name])Object.freeze(proposal[name]);
        Object.freeze(proposal);this.proposals.set(proposal,game);
      }
      return proposal;
    };
    if(!current())return stamped(stop("Position changed."));
    const last=game.history.at(-1);
    if(!last || !black(last.piece))return stamped(stop("A recorded Black move is required."));
    // A confinement interception has one admissible nonterminal destination.
    // King captures have already been checked. Search all ordinary defenders
    // of the threatened square without classifying unrelated register targets.
    const required=checked?.requiredTarget;
    const lookup=checked?.game===game&&checked.version===version&&"lookup" in checked
      ? checked.lookup : await preparePieceHistoryForDecision(game.history,current,checkpoint);
    if(!current())return stamped(stop("Position changed."));
    const registers=required?[]:(this.store.manifest.markers?.registerQueens??[]).map(origin=>originalActorAt(origin,"queensB",game.history,lookup)).filter(Boolean)
      .sort((a,b)=>Number(same(b,last.to))-Number(same(a,last.to))||a[1]-b[1]||a[0]-b[0]);
    const marchRegisters=marching?new Set():null;
    const exposed=registers.length&&await this.exposedQueenCapture(game,registers,current,accept,activatesBlock,marchRegisters,checkpoint,lookup);
    if(exposed)return stamped(exposed);
    const kingTargets=[];
    for(const start of required?[]:game.store.manifest.kings?.black??[]) {
      const at=originalActorAt(start,"kingsB",game.history,lookup);
      if(at && await game.pieceAt(...at)==="kingsB")kingTargets.push(at);
    }
    const stateStart=game.store.manifest.markers?.whiteQueenStart;
    const stateQueen=stateStart && originalActorAt(stateStart,"queensW",game.history,lookup);
    let haltContinuation=null,deferredObligation=null;
    if(stateQueen&&kingTargets.length&&await game.pieceAt(...stateQueen)==="queensW") {
      const parts=await game.store.componentsFor({minX:stateQueen[0],maxX:stateQueen[0],minY:stateQueen[1],maxY:stateQueen[1]});
      for(const part of parts)if(game.store.templates[part[1]].source==="state_caps/halt_state_top.txt"&&same(stateQueen,[part[2]+24,part[3]+16])) {
        const to=[part[2]+25,part[3]+15];
        if(await game.pieceAt(...to)===null&&await game.validatePattern("queensW",stateQueen,to,null)&&current())
          haltContinuation={ok:true,from:[...stateQueen],to,piece:"queensW",captured:null,actorOrigin:[...stateStart],component:[...part],
            role:"halt-continuation",reason:"Continue the HALT state queen to the manuscript's Qn16 threat; the viewer then plays through to king capture."};
      }
    }
    if(!required && last.piece==="pawnsB" && !last.captured && await game.pieceAt(...last.to)==="pawnsB") {
      const parts=await game.store.componentsFor({minX:last.from[0],maxX:last.from[0],minY:last.from[1],maxY:last.from[1]});
      for(const part of parts) {
        const template=game.store.templates[part[1]],local=p=>p?.map((n,i)=>n-part[i+2]);
        const move={piece:last.piece,captured:last.captured,from:local(last.from),to:local(last.to)};
        if(!gateGuardPawnRules(template).some(rule=>same(rule.from,move.from)&&same(rule.to,move.to)))continue;
        const board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
        const bounds={minX:0,minY:0,maxX:template.width-1,maxY:template.height-1};
        for(const square of game.removed) {
          const point=local(square.split(",").map(Number));if(within(point,bounds))board.delete(key(point));
        }
        for(const [square,piece] of game.dynamic) {
          const point=local(square.split(",").map(Number));if(within(point,bounds))board.set(key(point),piece);
        }
        board.set(key(move.from),move.piece);board.delete(key(move.to));
        const obligation=classifyBlackPawnObligation(template,move,{boardBefore:board,
          history:game.history,historyEnd:game.history.length-1,historyOffset:part.slice(2,4),
          stateQueenSquares:stateStart?[local(stateStart)]:[]});
        if(!current())return stamped(stop("Position changed."));
        if(obligation)deferredObligation={ok:false,deferred:true,reason:obligation.reason,obligation};
      }
    }
    try {await this.preparePolicies();}catch(error){return stamped(stop(error.message));}
    if(!current())return stamped(stop("Position changed."));
    const mandatoryTargets=required?[required]:await this.authoredCaptureTargets(game),mandatoryKeys=new Set(mandatoryTargets.map(key));
    if(!current())return stamped(stop("Position changed."));
    const haltThreats=haltContinuation?await worldHaltApproachQueens(game,haltContinuation):[],haltThreatKeys=new Set(haltThreats.map(key));
    if(!current())return stamped(stop("Position changed."));
    const targets=[...mandatoryTargets,...haltThreats.filter(at=>!mandatoryKeys.has(key(at)))];
    if(!required&&allowedTargets.has(last.piece) && await game.pieceAt(...last.to)===last.piece && !targets.some(p=>same(p,last.to)))targets.push(last.to);
    // An earlier register move can remain capturable while Black plays elsewhere.
    if(marching)for(const at of registers)if(marchRegisters.has(key(at))&&!targets.some(to=>same(to,at)))targets.push(at);
    // A permitted register capture both removes the register and resets the
    // clock. Keep each group's existing target order and defender checks.
    if(marchRegisters?.size&&game.halfmoves>=MARCH_CLOCK_RESET_HALFMOVES)
      targets.sort((a,b)=>Number(marchRegisters.has(key(b)))-Number(marchRegisters.has(key(a))));
    const excluded=[stateStart,clockPawnStart(game.store.manifest)].filter(Boolean);
    let missingPolicy=false,rejectedCapture=null;
    for(const to of targets) {
      if(checkpoint)await checkpoint();
      if(!current())return stamped(stop("Position changed."));
      const register=marchRegisters?.has(key(to));
      // The exposed phase already exhausted all capturers there in defender
      // order. Never retry a restricted or exposed register as an ordinary target.
      if(marching&&!register&&registers.some(at=>same(at,to)))continue;
      const {restriction,unrestricted}=await invariants.captureTarget(to);
      if(restriction){rejectedCapture??=stop(staticCaptureRestrictionReason(restriction));continue;}
      if(!register&&!unrestricted&&await game.pieceAt(...to)==="queensB"&&(await invariants.queenTargetDefenses(game,to,{isCurrent:current,includeDefenderChain:false,includeHistory:false,lookup})).some(item=>item.defense?.unsafeInOriginalPosition))continue;
      if(!mandatoryKeys.has(key(to))&&!register) {
        if(!current())return stamped(stop("Position changed."));
        if(haltContinuation&&!haltThreatKeys.has(key(to))&&(!accept||await accept(haltContinuation))){
          if(stateBishop||marchRegisters?.size)continue;
          return stamped(haltContinuation);
        }
        if(deferredObligation){
          if(stateBishop||marchRegisters?.size)continue;
          return stamped(deferredObligation);
        }
      }
      const nearby=new Set();
      for(const ray of await game.slidingRayLimits(to,"queensB"))if(ray.capture && Number.isFinite(ray.distance))
        nearby.add(key(ray.blockerSquare));
      for(const [dx,dy] of steps) {
        const at=[to[0]+dx,to[1]+dy];if(await game.pieceAt(...at)==="knightsW")nearby.add(key(at));
      }
      // A guardian can have left its template. Trace the actual nearby piece
      // back to its origin to recover its role, identity and authored exception.
      const nearbyByOrigin=new Map();
      for(const atKey of nearby) {
        if(checked?.requiredFrom&&atKey!==key(checked.requiredFrom))continue;
        const at=atKey.split(",").map(Number),piece=await game.pieceAt(...at);
        if(!white(piece))continue;
        const origin=originalOriginAt(at,piece,game.history,lookup);
        if(origin)nearbyByOrigin.set(key(origin),at);
      }
      const groups=await Promise.all([...nearbyByOrigin.keys()].map(async atKey=>{
        const [x,y]=atKey.split(",").map(Number);
        return (await game.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y})).filter(part=>{
          const t=game.store.templates[part[1]];
          return x>=part[2]&&x<part[2]+t.width&&y>=part[3]&&y<part[3]+t.height;
        });
      }));
      const parts=[...new Map(groups.flat().map(part=>[part.join(","),part])).values()]
        .sort((a,b)=>a[1]-b[1] || a[3]-b[3] || a[2]-b[2]);
      const considered=new Set(),candidates=[];
      for(const part of parts) {
        let policy;
        const template=game.store.templates[part[1]];
        try {policy=required&&invariants.policyFor?await invariants.policyFor(template):await this.policyFor(template);}
        catch(error){return stamped(stop(error.message));}
        if(!current())return stamped(stop("Position changed."));
        if(!policy){missingPolicy=true;continue;}
        const identities=actorIdentities(policy);
        for(const [originKey,from] of nearbyByOrigin) {
          if(considered.has(originKey))continue;
          const origin=originKey.split(",").map(Number),actorIndex=identities.get(key([origin[0]-part[2],origin[1]-part[3]]));
          const actor=policy.actors[actorIndex];if(!actor?.enabled)continue;
          considered.add(originKey);
          if(excluded.some(start=>same(start,origin)) || !same(originalActorAt(origin,actor.piece,game.history,lookup),from)
            || await game.pieceAt(...from)!==actor.piece)continue;
          candidates.push({from,origin,actorIndex,actor,policy,part});
        }
      }
      if(activatesBlock)for(const candidate of candidates) {
        candidate.newBlock=candidate.actor.piece==="queensW" && await activatesBlock(candidate.from);
      }
      candidates.sort((a,b)=>priorities.indexOf(a.actor.piece)-priorities.indexOf(b.actor.piece)
        ||Number(Boolean(a.newBlock))-Number(Boolean(b.newBlock))||a.origin[1]-b.origin[1]||a.origin[0]-b.origin[0]);
      const captured=await game.pieceAt(...to);
      const hit=register&&game.halfmoves>=MARCH_CLOCK_RESET_HALFMOVES?
        standingRegisterInterception(this.store.manifest.markers,game.history,to):-1;
      const march=hit>=0?await victoryMarchState(game,current):null;
      const interception=march?.part&&hit>(march.activations?.[0]?.ply??march.ply);
      // At an interception, preserve the normal guardian order within each
      // group. The state queen and a physical escort can also take before
      // the non-queen defenders, including after unrelated Black moves.
      const firstOther=interception?candidates.findIndex(c=>c.actor.piece!=="queensW"):-1;
      const extraQueensAt=firstOther<0?candidates.length:firstOther;
      for(let i=0;i<=candidates.length;i++){
        if(register&&i===extraQueensAt){
          if(stateQueen&&nearby.has(key(stateQueen))&&await game.pieceAt(...stateQueen)==="queensW"
            &&await game.validatePattern("queensW",stateQueen,to,"queensB")){
            const candidate={ok:true,from:[...stateQueen],to:[...to],piece:"queensW",captured:"queensB",actorOrigin:[...stateStart],
              role:"march-register-capture",reason:"Take the Black register queen with the state queen before continuing the victory march."};
            if((await invariants.inspect(game,{move:candidate,isCurrent:current,lookup,decision})).ok&&(!accept||await accept(candidate)))return stamped(candidate);
          }
          if(interception){
            const {marchEscortRecapture,marchMoveAllowed}=await import("../../march/victory-march.js");
            const permitted=accept??((move,context)=>marchMoveAllowed(game,move,march,{invariants,isCurrent:current,checkpoint,...context}));
            const recapture=await marchEscortRecapture(game,march,to,permitted);
            if(recapture)return stamped(recapture);
          }
        }
        if(i===candidates.length)break;
        const {from,origin,actorIndex,actor,policy,part}=candidates[i];
        if(!allowedTargets.has(captured) || !await game.validatePattern(actor.piece,from,to,captured))continue;
        if(!current())return stamped(stop("Position changed."));
        const candidate={ok:true,from,to:[...to],piece:actor.piece,captured,actorOrigin:origin,actorIndex,
          geometryFingerprint:policy.geometryFingerprint,component:[...part],
          reason:"Capture Black's moved piece with its prescribed local White guardian."};
        if(register){
          candidate.role="march-register-capture";
          candidate.reason="Capture the available Black register queen before continuing the victory march.";
        }
        if(!register&&!mandatoryKeys.has(key(to))&&haltThreatKeys.has(key(to))&&(await worldHaltApproachQueens(game,haltContinuation,candidate)).length)continue;
        const exception=await invariants.captureException(candidate);if(exception)candidate.authoredCaptureException=exception.id;
        const checked=await invariants.inspect(game,{move:candidate,isCurrent:current,lookup,decision});
        if(!checked.ok){if(checked.cancelled)return stamped(checked);
          if(checked.analysis?.violations?.every(violation=>["unsafe-exposed-queen-capture","unsafe-register-queen-capture-reply"].includes(violation.kind)))continue;
          rejectedCapture??=checked;continue;}
        if(!accept||await accept(candidate))return stamped(candidate);
      }
    }
    if(!current())return stamped(stop("Position changed."));
    if(stateBishop&&stateQueen){
      const bishop=await stateBishop(stateQueen);
      if(bishop)return stamped(bishop);
    }
    if(haltContinuation&&(!accept||await accept(haltContinuation)))return stamped(haltContinuation);
    if(deferredObligation)return stamped(deferredObligation);
    if(rejectedCapture)return stamped(rejectedCapture);
    return stamped(stop(missingPolicy?"This component geometry has no precomputed White capture policy."
      :"No surviving prescribed White guardian has an available capture."));
  }
  async play(game,proposal,{isCurrent=()=>true}={}) {
    const generation=this.generation;
    const current=()=>!this.disposed && generation===this.generation && isCurrent() && proposal.version===game.positionVersion;
    if(!proposal?.ok || this.proposals.get(proposal)!==game || !current() || game.store!==this.store
      || game.turn!=="W" || game.outcome)
      return {ok:false,message:"White response is stale, cancelled, or unsupported."};
    this.proposals.delete(proposal);
    if(await game.pieceAt(...proposal.from)!==proposal.piece || await game.pieceAt(...proposal.to)!==proposal.captured)
      return {ok:false,message:"The prescribed White capture is no longer available."};
    if(proposal.captured!=="kingsB") {
      const invariants=await this.worldInvariants(),checked=await invariants.inspect(game,{move:proposal,isCurrent:current});
      if(!checked.ok)return {...checked,message:checked.reason};
    }
    const result=await game.move(proposal.from,proposal.to,{isCurrent:current});
    if(result.ok) {
      game.history.at(-1).whiteResponse={role:proposal.role??"guardian-capture",endpoint:proposal.endpoint===true,
        ...(proposal.marchMilestone?{marchMilestone:structuredClone(proposal.marchMilestone)}:{}),
        ...(proposal.marchStage?{marchStage:proposal.marchStage,marchTravel:proposal.marchTravel===true}:{}),
        ...(proposal.release?{release:structuredClone(proposal.release)}:{}),
        ...(proposal.component?{component:[...proposal.component]}:{})};
      // A played release with a planned wall-queen move is the first
      // concrete demand for the march code. Load it during Black's reply.
      // The next actual position still determines activation and legality.
      if(this.yieldControl&&proposal.release?.endpoint?.piece==="queensW"&&!proposal.endpoint&&
          !this.loadingMarch&&!globalThis.navigator?.connection?.saveData){
        this.loadingMarch=import("../../march/victory-march.js").catch(()=>{this.loadingMarch=null;});
      }
      if(proposal.marchMilestone) {
        result.marchMilestone=structuredClone(proposal.marchMilestone);
        result.message=lockCaptureReason(proposal.marchMilestone);
      } else if(proposal.endpoint)result.message="White moved the first non-state queen. The victory march starts after Black's reply.";
      else if(proposal.role)result.message=proposal.reason;
    }
    return result;
  }
}
