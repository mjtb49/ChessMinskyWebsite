// Separate, finite exterior-attack model. This module is deliberately not an
// input to either ordinary local-piece audit or its saved-evidence fingerprint.
import {finiteMoves,inBounds,squareKey as key,squarePoint as point} from "../../chess/finite-review-board.js";
import {mobilityDestinations} from "../components/release-invariants.js";
import {cachedExposedSquares,exposedDefenseAt,whiteCapturersOf} from "../../strategy/white/exposed-squares.js";
import {compileWhiteCapturePolicy,chooseWhiteCapture,chooseWhiteKingCapture,WHITE_CAPTURE_POLICY_VERSION} from "../../strategy/white/white-strategy.js";
import {deviationRegions,serializeDeviationRegions} from "../components/black-deviation-regions.js";
import {registerPawnHorizonCertificate} from "./register-pawn-horizon.js";

export const REGISTER_QUEEN_AUDIT_FORMAT="minsky-register-queen-audit/v1";
export const REGISTER_QUEEN_AUDIT_VERSION=7;
export const REGISTER_QUEEN_INTERACTION_RADIUS=15;
export const REGISTER_QUEEN_HALF_MOVE_HORIZON=26;
export const REGISTER_QUEEN_AUDIT_DEFAULTS=Object.freeze({maxQueens:3,halo:2,maxNodes:1024,maxEdges:20000,maxPlies:REGISTER_QUEEN_HALF_MOVE_HORIZON,maxFrontier:25000,maxCases:16,workQuantum:16,searchOrder:"causal-balanced",allowBlackPass:true,criterionClosure:true,interactionRadius:REGISTER_QUEEN_INTERACTION_RADIUS});
export const REGISTER_QUEEN_ATTACK_MODEL=Object.freeze({version:6,root:"original-template-only",registerQueens:"physical-finite-reserve",ordinaryInitiallyMobileBlackActors:"frozen",eligiblePawns:"originally-immobile-identities",originalNonpawnImmobility:"strict-after-every-ply-until-terminal-king-capture",queenInteriorEntry:"actual-arrival-before-White-recapture",pawnEscape:"actual-arrival-at-or-below-original-bottom-row",white:"capture-policy-or-explicit-external-wait",unsafeExposedQueens:"never-capture-original-unsafe-or-actual-capture-unsafe",dynamicDefense:"actual-capture-and-next-blocker-only",remainingQueenBudget:"maxQueens-usedQueens+alive-register-queens",queenMoves:"actual-component-contact-and-blocker-effects",halfMoveHorizon:REGISTER_QUEEN_HALF_MOVE_HORIZON,horizonOutcome:"author-rule-safe-after-ply-check",locality:"author-trusted-radius",interactionRadius:REGISTER_QUEEN_INTERACTION_RADIUS,localityAppliesTo:"all-later-relevant-register-queen-turns",radiusPruning:"accepted-in-scope-no-pending",exterior:"finite-halo-with-conditional-outer-ring-admissions",unboundedExteriorProof:false});
const black=p=>typeof p==="string"&&p.endsWith("B"),white=p=>typeof p==="string"&&p.endsWith("W");
const pass=side=>({side,kind:"pass",pass:true,role:side==="B"?"abstract-black-pass":"abstract-white-pass",reason:"A move elsewhere; this finite board is unchanged."});
const square=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isSafeInteger);

function settingsFor(options,source) {
  const settings={...REGISTER_QUEEN_AUDIT_DEFAULTS,...options,...options.sourceOptions?.[source]};delete settings.sourceOptions;
  if(settings.relevanceMode!==undefined)throw new Error("relevanceMode is obsolete: register audits use the trusted radius-15 model.");
  for(const name of ["maxQueens","halo","maxNodes","maxEdges","maxPlies","maxFrontier","maxCases","workQuantum","interactionRadius"])
    if(!Number.isSafeInteger(settings[name])||settings[name]<(name==="maxQueens"?0:1))throw new Error(`Invalid register-queen audit ${name}.`);
  if(typeof settings.allowBlackPass!=="boolean")throw new Error("Invalid register-queen audit allowBlackPass.");
  if(typeof settings.criterionClosure!=="boolean")throw new Error("Invalid register-queen audit criterionClosure.");
  if(!["causal-balanced","breadth-first"].includes(settings.searchOrder))throw new Error("Invalid register-queen audit searchOrder.");
  if(settings.interactionRadius!==REGISTER_QUEEN_INTERACTION_RADIUS)throw new Error("Register-queen audits require interactionRadius 15.");
  if(settings.maxPlies!==REGISTER_QUEEN_HALF_MOVE_HORIZON)throw new Error("Register-queen audits require the fixed 26-half-move author horizon.");
  return settings;
}

// The actor-valued sparse overlay retains original identities without copying
// thousands of unchanged wall pieces into every search node.
export function registerQueenBoard(model,state) {
  const actorAt=at=>state.delta.has(at)?state.delta.get(at):model.originalActors.get(at);
  return {get:at=>actorAt(at)?.piece,has:at=>Boolean(actorAt(at)),actorAt,blackKingAbsent:model.blackKingAbsent,
    *keys(){for(const [at]of this)yield at;},*values(){for(const [,piece]of this)yield piece;},*entries(){yield* this;},
    *[Symbol.iterator](){for(const [at,actor]of model.originalActors)if(!state.delta.has(at))yield [at,actor.piece];
      for(const [at,actor]of state.delta)if(actor)yield [at,actor.piece];}};
}

export function createRegisterQueenAuditModel(template,options={},execution={}) {
  const settings=settingsFor(options,template.source),baseRegions=execution.regions??deviationRegions(template);
  const noInterior=/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(template.source);
  const regions=noInterior?{...baseRegions,interior:new Set(),interiorAreas:[],runs:{...baseRegions.runs,interior:[]},definition:"This pipe crossing has no interior in the separate register-queen audit; original-pawn bottom containment remains applicable."}:baseRegions;
  const southOnly=/^state_caps\/.*_top\.txt$/.test(template.source);
  const bounds={minX:regions.bounds.minX-(southOnly?0:settings.halo),minY:regions.bounds.minY-settings.halo,maxX:regions.bounds.maxX+(southOnly?0:settings.halo),maxY:regions.bounds.maxY+(southOnly?0:settings.halo)};
  const initialBoard=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  const originalActors=new Map(),protectedActors=[],eligiblePawns=[],frozenActors=[],residentRegisters=[];
  for(const [at,piece]of initialBoard) {
    const origin=point(at),immobile=piece==="pawnsB"?finiteMoves(origin,piece,initialBoard,bounds,true).size===0:
      black(piece)?mobilityDestinations(initialBoard,origin,piece).length===0:false;
    const register=piece==="queensB"&&!immobile;
    const actor={id:register?`register:${residentRegisters.length}`:`original:${at}`,piece,origin,register};originalActors.set(at,actor);
    if(register)residentRegisters.push(actor);
    else if(black(piece)&&immobile)(piece==="pawnsB"?eligiblePawns:protectedActors).push(actor);
    else if(black(piece))frozenActors.push(actor);
  }
  const initialQueens=settings.initialQueens??[];
  if(!Array.isArray(initialQueens)||initialQueens.some(p=>!square(p)||!inBounds(p,bounds)||inBounds(p,regions.bounds)))throw new Error("Initial register queens must occupy finite exterior squares.");
  if(residentRegisters.length+initialQueens.length>settings.maxQueens)throw new Error("Initial queens exceed the physical register-queen budget.");
  const root={delta:new Map(),usedQueens:residentRegisters.length,history:[]};
  for(const at of initialQueens) {
    if(registerQueenBoard({originalActors},root).has(key(at)))throw new Error("Initial register queen overlaps an occupied square.");
    root.delta.set(key(at),{id:`register:${root.usedQueens++}`,piece:"queensB",origin:[...at],register:true});
  }
  const ring=[];for(let x=bounds.minX;x<=bounds.maxX;x++){ring.push([x,bounds.minY]);if(!southOnly)ring.push([x,bounds.maxY]);}
  if(!southOnly)for(let y=bounds.minY+1;y<bounds.maxY;y++)ring.push([bounds.minX,y],[bounds.maxX,y]);
  // Copying the policy preserves its original exposure geometry, actor roles and
  // authored capture exceptions, while suppressing the unrelated HALT quiet route.
  const compiled=compileWhiteCapturePolicy({...template,exposureTemplate:template});
  const policy={...compiled,...(compiled.source==="state_caps/halt_state_top.txt"?{source:`${compiled.source}#register-queen-captures-only`}:{})};
  const contactSquares=new Set([...initialBoard.keys(),...regions.interior,...(regions.corridors??[])].filter(at=>inBounds(point(at),regions.bounds)));
  const protection=registerProtectionIndex(protectedActors,originalActors);
  // Physical moves, passes and reserve-queen admissions cannot introduce a king.
  const blackKingAbsent=![...initialBoard.values()].includes("kingsB");
  return {template,settings,regions,bounds,southOnly,initialBoard,originalActors,protectedActors,eligiblePawns,frozenActors,residentRegisters,root,ring,policy,contactSquares,blackKingAbsent,protection,
    eligiblePawnIds:new Set(eligiblePawns.map(a=>a.id)),protectedIds:new Set(protectedActors.map(a=>a.id))};
}

// A slider needs an open neighboring square for its first step. Knights need
// one of their eight landing squares. A pawn blocking such a step may vacate
// it if its own square or a push/capture destination changes. A resident
// register queen can move as a blocker even in untouched original geometry.
function registerProtectionIndex(protectedActors,originalActors){
  const mobility=new Map(),pawnChanges=new Map(),blockers=[],residentBlockers=[];
  function index(table,at,value){
    if(!table.has(at))table.set(at,[]);
    table.get(at).push(value);
  }
  for(const [i,actor]of protectedActors.entries()){
    for(const from of mobilityDestinations({get:()=>undefined},actor.origin,actor.piece)){
      const at=key(from),j=blockers.length;
      index(mobility,at,i);
      blockers.push({actor,from,at});
      if(originalActors.get(at)?.register)residentBlockers.push(j);
      index(pawnChanges,at,j);
      for(const dx of [-1,0,1])index(pawnChanges,key([from[0]+dx,from[1]-1]),j);
    }
  }
  return {mobility,pawnChanges,blockers,residentBlockers};
}

function affectedEntries(entries,index,squares,always=[]){
  const indexes=new Set(always);
  for(const at of squares)for(const i of index.get(at)??[])indexes.add(i);
  // Preserve the original actor and destination order in failure diagnostics.
  return [...indexes].sort((a,b)=>a-b).map(i=>entries[i]);
}

export function registerQueenAuditStateKey(state) {
  // Queen labels and their chosen admission origins do not affect any policy
  // decision. Original White and Black identities, and consumed resources, do.
  return JSON.stringify([state.usedQueens,[...state.delta].sort(([a],[b])=>a.localeCompare(b)).map(([at,actor])=>[at,actor?actor.register?"register":actor.id:null,actor?.piece??null]),...(state.focusAnchor?[state.focusAnchor]:[])]);
}

export function applyRegisterQueenAuditMove(model,state,move) {
  if(move.pass) {
    if(!["B","W"].includes(move.side)||move.kind!=="pass"||move.from||move.to||move.piece||move.captured)throw new Error("Malformed abstract audit pass.");
    return {...state,history:[...state.history,move]};
  }
  const board=registerQueenBoard(model,state),from=key(move.from),to=key(move.to);
  let actor=board.actorAt(from),usedQueens=state.usedQueens;
  if(move.deploy) {
    if(move.side!=="B"||move.piece!=="queensB"||board.has(from)||usedQueens>=model.settings.maxQueens||!model.ring.some(p=>key(p)===from))throw new Error("Invalid exterior reserve admission.");
    actor={id:`register:${usedQueens++}`,piece:"queensB",origin:[...move.from],register:true};
  }
  if(!actor||!inBounds(move.from,model.bounds)||actor.piece!==move.piece||!move.piece.endsWith(move.side)||(board.get(to)??null)!==(move.captured??null)
    ||!finiteMoves(move.from,move.piece,board,model.bounds,true).has(to))throw new Error("Illegal register-queen audit move.");
  if(move.side==="W"&&!move.captured)throw new Error("White only captures or explicitly waits in the register-queen audit.");
  if(move.side==="B"&&!actor.register&&!model.eligiblePawnIds.has(actor.id))throw new Error("An originally mobile local Black actor is frozen.");
  const delta=new Map(state.delta);
  const put=(at,value)=>{const original=model.originalActors.get(at);if(value?.id===original?.id)delta.delete(at);else if(!value&&!original)delta.delete(at);else delta.set(at,value);};
  if(!move.deploy)put(from,null);put(to,actor);
  return {...state,delta,usedQueens,history:[...state.history,{...move,actorId:actor.id,...(actor.register?{registerQueen:true}:{actorOrigin:[...actor.origin]})}]};
}

export function checkRegisterQueenAuditState(model,state) {
  const board=registerQueenBoard(model,state),violations=[],last=state.history.at(-1);
  if(last?.side==="B"&&last.registerQueen&&model.regions.interior.has(key(last.to)))violations.push({kind:"register-queen-entered-interior",from:last.from,to:last.to,movePlayed:true,reason:"A register queen actually arrived in the fixed original interior, before any White recapture."});
  if(last?.side==="B"&&last.piece==="pawnsB"&&model.eligiblePawnIds.has(last.actorId)&&last.to[1]<=model.regions.bounds.minY)
    violations.push({kind:"activated-pawn-reached-bottom",origin:last.actorOrigin,from:last.from,to:last.to,movePlayed:true,reason:"An originally immobile Black pawn reached the component's original bottom row."});
  // Only originally immobile actors adjacent to a changed mobility square can gain a move.
  // Consult every changed square, so even unchecked input states are valid.
  const candidates=state===model.root?model.protectedActors:affectedEntries(model.protectedActors,model.protection.mobility,state.delta.keys());
  for(const actor of candidates) {
    const at=key(actor.origin),current=board.actorAt(at);if(current?.id!==actor.id)continue; // captured actors cannot inherit replacement identities
    const destinations=mobilityDestinations(board,actor.origin,actor.piece);
    if(destinations.length)violations.push({kind:"original-nonpawn-liberated",origin:actor.origin,from:actor.origin,piece:actor.piece,to:destinations[0],destinations,movePlayed:false,reason:"An originally immobile Black nonpawn has a legal move."});
  }
  return {ok:violations.length===0,violations};
}

export function registerQueenBlackReplies(model,state) {
  const board=registerQueenBoard(model,state),moves=[];
  function add(from,actor){
    const piece=actor.piece;
    for(const target of finiteMoves(from,piece,board,model.bounds,true))moves.push({side:"B",from,to:point(target),piece,captured:board.get(target)??null,...(actor.register?{registerQueen:true}:{actorOrigin:actor.origin})});
  }
  for(const at of registerSquares(model,state))add(point(at),board.actorAt(at));
  for(const pawn of model.eligiblePawns)if(!state.delta.has(key(pawn.origin)))add(pawn.origin,pawn);
  for(const [at,actor]of state.delta)if(actor&&model.eligiblePawnIds.has(actor.id))add(point(at),actor);
  if(state.usedQueens<model.settings.maxQueens) {
    // Every arrival is an actual unobstructed ray from an empty outer-ring
    // origin. Equivalent post-arrival states retain one canonical legal origin.
    // Admission itself is an explicit external-start assumption, not teleporting
    // an already-used queen or proving reachability through the infinite exterior.
    const arrivals=new Map();
    for(const from of model.ring)if(!board.has(key(from)))for(const target of finiteMoves(from,"queensB",board,model.bounds))
      if(!arrivals.has(target))arrivals.set(target,{side:"B",from:[...from],to:point(target),piece:"queensB",captured:board.get(target)??null,deploy:true,reserveAdmission:true,registerQueen:true});
    moves.push(...arrivals.values());
  }
  const priority=m=>m.piece==="pawnsB"?0:model.regions.interior.has(key(m.to))?1:white(m.captured)?2:m.deploy?3:4;
  moves.sort((a,b)=>priority(a)-priority(b)||Number(Boolean(a.deploy))-Number(Boolean(b.deploy))||a.to[1]-b.to[1]||a.to[0]-b.to[0]||a.from[1]-b.from[1]||a.from[0]-b.from[0]);
  if(model.settings.allowBlackPass)moves.push(pass("B"));
  return moves;
}

// Original actors precede inserted/relocated actors, matching sparse board iteration.
function* registerSquares(model,state){
  for(const actor of model.residentRegisters){const at=key(actor.origin);if(!state.delta.has(at))yield at;}
  for(const [at,actor]of state.delta)if(actor?.register)yield at;
}

export function registerQueenResources(model,state){
  const reserve=model.settings.maxQueens-state.usedQueens;
  let alive=model.residentRegisters.filter(actor=>!state.delta.has(key(actor.origin))).length;
  for(const actor of state.delta.values())if(actor?.register)alive++;
  return {alive,reserve,captured:state.usedQueens-alive,remaining:alive+reserve};
}

// This audit freezes original mobile local actors. Its next-reply check must
// therefore consider eligible pawns and register queens only, while retaining
// the stricter original-nonpawn criterion (including the HALT rook).
export function registerQueenDefenderSafetyContext(model,state,{indexedCaptureChanges=false}={}){
  const board=registerQueenBoard(model,state),{mobility,pawnChanges,blockers,residentBlockers}=model.protection;
  const present=actor=>board.actorAt(key(actor.origin))?.id===actor.id;
  return {check(position,changed){
    // The internal capture evaluator supplies every change relative to board,
    // including earlier vacancies in a defender chain. External calls on an
    // arbitrary position keep the complete scan.
    const squares=indexedCaptureChanges&&changed?[...state.delta.keys(),...changed]:null;
    const candidates=squares?affectedEntries(model.protectedActors,mobility,squares):model.protectedActors;
    const view={get:at=>position.get(at),has:at=>Boolean(position.get(at))};
    for(const actor of candidates){
      if(!present(actor))continue;
      const destinations=mobilityDestinations(view,actor.origin,actor.piece);
      if(destinations.length)return {ok:false,violations:[{kind:"original-nonpawn-liberated",origin:actor.origin,from:actor.origin,piece:actor.piece,to:destinations[0],destinations,movePlayed:false}]};
    }
    const candidatesToMove=squares?affectedEntries(blockers,pawnChanges,squares,residentBlockers):blockers;
    for(const {actor,from,at}of candidatesToMove){
      if(!present(actor))continue;
      const blocker=board.actorAt(at);
      if(!blocker||!blocker.register&&!model.eligiblePawnIds.has(blocker.id)||view.get(at)!==blocker.piece)continue;
      const target=finiteMoves(from,blocker.piece,view,model.bounds,true).values().next().value;if(!target)continue;
      return {ok:false,reply:{side:"B",from,to:point(target),piece:blocker.piece,captured:view.get(target)??null},violations:[{kind:"original-nonpawn-liberated",origin:actor.origin,from:actor.origin,piece:actor.piece,to:from,movePlayed:false,reason:"An eligible Black blocker can vacate an original nonpawn's mobility square on its next reply."}]};
    }
    return {ok:true,violations:[]};
  }};
}

export function chooseRegisterQueenWhiteReply(model,state,{forceGenericFallback=false,includePracticalDefense=false}={}) {
  const board=registerQueenBoard(model,state),last=state.history.at(-1),resources=registerQueenResources(model,state);
  const terminal=chooseWhiteKingCapture(board,{history:state.history,stateQueenOrigins:model.policy.stateQueenOrigins});
  if(terminal)return {...terminal,side:"W",remainingQueenBudget:resources.remaining};
  const queenTargets=[...registerSquares(model,state)].map(point)
    .sort((a,b)=>Number(last?.registerQueen&&key(b)===key(last.to))-Number(last?.registerQueen&&key(a)===key(last.to))||a[1]-b[1]||a[0]-b[0]);
  const avoided=[],forbidden=new Set(),originalExposure=queenTargets.length?cachedExposedSquares(model.template):null;
  let safetyContext=null;
  const avoid=(target,details)=>{forbidden.add(key(target));avoided.push({square:[...target],...details});};
  const withAvoided=response=>({...response,remainingQueenBudget:resources.remaining,...(avoided.length?{avoidedUnsafeQueens:avoided}:{})});
  const waiting=()=>withAvoided({ok:true,...pass("W"),...(avoided.length?{reason:"White leaves the restricted register queens in play. Their attack continuations remain under analysis."}:{})});
  for(const target of queenTargets) {
    if(originalExposure.unsafe.has(key(target))){avoid(target,{basis:"original-unsafe-exposed-square"});continue;}
    if(model.policy.staticCaptureSquares[key(target)]){avoid(target,{basis:"static-capture-restriction"});continue;}
    safetyContext??=registerQueenDefenderSafetyContext(model,state,{indexedCaptureChanges:true});
    // Later same-target chains are informational, not a condition for the
    // current capture. Avoid computing them for every search edge; exact
    // physical resources and actual capture/next-blocker safety remain checked.
    const defense=exposedDefenseAt(model.template,target,{board,bounds:model.bounds,history:state.history,context:safetyContext,remainingQueenBudget:includePracticalDefense?resources.remaining:null});
    if(!defense)continue;
    if(defense.currentCaptureUnsafe){
      const rejected=defense.captureChecks.find(check=>!check.ok);
      avoid(target,{basis:"actual-current-captures-unsafe",diagnostic:{rejectedCapture:{...rejected.capture,movePlayed:false},...rejected,diagnosticMovesPlayed:false}});continue;
    }
    const actor=defense.safeCapturers[0];if(!actor)continue;
    return withAvoided({ok:true,side:"W",from:[...actor.from],to:[...target],piece:actor.piece,captured:"queensB",
      exposedQueenPriority:true,role:"exposed-register-queen-capture",practicalDefense:includePracticalDefense?{remainingQueens:resources.remaining,safeCaptures:defense.practicalChain.defenders.length,sufficient:defense.practicalDefendersSufficient}:{mode:"current-capture-only",remainingQueens:resources.remaining,actualSafeCapturers:defense.safeCapturers.length},
      reason:"Capture with the safe current occupant of the earliest available designated defender square; otherwise use the nearest safe physical capturer."});
  }
  // Every actual register target has already been handled. In this case the
  // generic scheduler has no king, authored target or moved local pawn left to
  // capture; its otherwise expensive guardian scan can only lead to this wait.
  if(!forceGenericFallback&&(last?.pass||last?.registerQueen)&&!(model.policy.captureExceptions??[]).length){
    if(model.blackKingAbsent)return waiting();
    let hasKing=false;for(const [,piece]of board)if(piece==="kingsB"){hasKing=true;break;}
    if(!hasKing)return waiting();
  }
  const response=chooseWhiteCapture(board,last,model.policy,{history:state.history,remainingQueenBudget:resources.remaining});
  // An original exposure designation is not a surviving physical attack. If
  // all its defenders have disappeared, continue the attack graph after a wait;
  // do not fabricate either a failed capture obligation or successful defense.
  const excludedCapture=response.captured==="queensB"&&forbidden.has(key(response.to));
  const ordinary=response.exposedQueenPriority&&!response.ok||excludedCapture?chooseWhiteCapture(board,pass("B"),model.policy,{history:state.history,remainingQueenBudget:resources.remaining}):response;
  if(ordinary.ok&&ordinary.captured&&white(ordinary.piece)&&!(ordinary.captured==="queensB"&&forbidden.has(key(ordinary.to))))return withAvoided({...ordinary,side:"W"});
  // A rejected unsafe queen capture is a prohibition, not a failed defense.
  // The queen remains in the next Black position; no branch closes here.
  // An available mandatory capture cannot be dismissed as external waiting.
  const mandatory=(model.policy.captureExceptions??[]).some(rule=>{
    const at=key(rule.to),piece=board.get(at);return rule.targets.includes(piece)&&!(piece==="queensB"&&forbidden.has(at));
  });
  if(mandatory)return {ok:false,kind:"white-capture-policy-failure",reason:response.reason,analysis:{whitePolicy:response,diagnosticMovesPlayed:false}};
  return waiting();
}

const pointSet=points=>[...new Set(points.map(key))].map(point).sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const distanceTo=(points,anchor)=>{let best=Infinity;for(const at of points)for(const origin of anchor){best=Math.min(best,distance(at,origin));if(!best)return 0;}return best;};
const changedSquares=moves=>pointSet(moves.filter(move=>!move.pass).flatMap(move=>move.deploy?[move.to]:[move.from,move.to]));
const sameSet=(a,b)=>a.size===b.size&&[...a].every(value=>b.has(value));

// The author accepts radius 15 as the register-combination analysis scope.
// Preserve actual nearby effects of distant moves before applying that rule;
// this does not alter live play or the ordinary local-interior audits.
export function registerQueenInteractionFootprint(model,before,afterBlack,afterWhite,{anchor=[]}={}){
  const states=[before,afterBlack,afterWhite],boards=states.map(state=>registerQueenBoard(model,state));
  const moves=[afterBlack.history.at(-1),afterWhite.history.at(-1)],physical=changedSquares(moves),identityOrigins=moves.filter(move=>move.side==="W"&&!move.pass&&move.actorOrigin).map(move=>move.actorOrigin),squares=new Set([...physical,...identityOrigins].map(key));
  const add=at=>squares.add(key(at)),affectedPawns=[],affectedWhiteTargets=[],affectedQueenMoves=[];
  const pawnCandidates=new Map();
  for(const board of boards)for(const at of physical)for(const from of [at,...[-1,0,1].map(dx=>[at[0]+dx,at[1]+1])]){
    const actor=board.actorAt(key(from));if(actor&&model.eligiblePawnIds.has(actor.id))pawnCandidates.set(`${actor.id}@${key(from)}`,{actor,from});
  }
  for(const {actor,from}of pawnCandidates.values()){
    const available=boards.map(board=>board.actorAt(key(from))?.id===actor.id?finiteMoves(from,actor.piece,board,model.bounds,true):new Set());
    if(available.slice(1).some(value=>!sameSet(value,available[0]))){add(from);add(actor.origin);affectedPawns.push({origin:actor.origin,from});}
  }
  const queenTargets=new Set(anchor.map(key));
  for(const state of states)for(const at of registerSquares(model,state))queenTargets.add(at);
  for(const at of queenTargets){
    const target=point(at),capturers=boards.map(board=>whiteCapturersOf(board,target,{bounds:model.bounds}));
    const identities=capturers.map(actors=>new Set(actors.map(actor=>`${key(actor.from)}:${actor.piece}`)));
    if(identities.slice(1).some(value=>!sameSet(value,identities[0]))){
      add(target);for(const actors of capturers)for(const actor of actors)add(actor.from);
      affectedWhiteTargets.push(target);
    }
  }
  for(const at of registerSquares(model,before))if(!(moves[0].registerQueen&&!moves[0].deploy&&key(moves[0].from)===at)){
    const from=point(at),available=boards.map(board=>board.actorAt(at)?.register?finiteMoves(from,"queensB",board,model.bounds,true):new Set());
    if(available.slice(1).some(value=>!sameSet(value,available[0]))){
      add(from);const changed=new Set(available.flatMap(value=>[...value].filter(target=>available.some(other=>!other.has(target)))));
      const nearby=anchor.length?[...changed].map(point).filter(target=>distanceTo([target],anchor)<=model.settings.interactionRadius):[];
      for(const target of nearby)add(target);
      affectedQueenMoves.push({from,changedDestinations:changed.size,nearbyChangedDestinations:nearby});
    }
  }
  return {squares:pointSet([...squares].map(point)),physicalChanges:physical,identityOrigins,affectedPawns,affectedWhiteTargets,affectedQueenMoves};
}

// This is the author's component-contact search model, not an equivalence
// theorem for arbitrary exterior queen manoeuvres. Inspect the actual B/W pair
// before excluding its continuation. In particular, a distant White capture
// can vacate a component blocker and is never classified as irrelevant.
export function registerQueenComponentContact(model,before,afterBlack,afterWhite){
  const blackMove=afterBlack.history.at(-1),whiteMove=afterWhite.history.at(-1);
  if(blackMove.pass||!blackMove.registerQueen)return {relevant:true,reason:"Eligible pawn moves and abstract passes are always included."};
  if(blackMove.captured||whiteMove.captured)return {relevant:true,reason:"An actual capture changes a component actor or register queen."};
  const endpoints=blackMove.deploy?[blackMove.to]:[blackMove.from,blackMove.to];
  if(endpoints.some(at=>model.contactSquares.has(key(at))))return {relevant:true,reason:"The queen arrives at or vacates an original occupied, interior or finite entrance square."};
  if(whiteMove.avoidedUnsafeQueens?.some(item=>key(item.square)===key(blackMove.to)))return {relevant:true,reason:"The attacking queen survives on an unsafe target; its relevant attacks must continue."};
  const board=registerQueenBoard(model,afterBlack);
  const capturers=whiteCapturersOf(board,blackMove.to,{bounds:model.bounds});
  if(capturers.length)return {relevant:true,reason:"The queen is physically controlled by a component White piece, even when its capture is unsafe."};
  const footprint=registerQueenInteractionFootprint(model,before,afterBlack,afterWhite);
  if(footprint.affectedPawns.length||footprint.affectedWhiteTargets.length||footprint.affectedQueenMoves.length)
    return {relevant:true,footprint,reason:"The move changes an eligible pawn or an actual surviving queen's attack/blocker relations."};
  // A far queen may block a White slider's capture of an eligible local pawn
  // without changing that pawn's own legal moves. Only targets collinear with
  // a changed square need the exact physical-capturer comparison.
  const boards=[before,afterBlack,afterWhite].map(state=>registerQueenBoard(model,state));
  const changed=footprint.physicalChanges,targets=new Set();
  const aligned=(a,b)=>a[0]===b[0]||a[1]===b[1]||Math.abs(a[0]-b[0])===Math.abs(a[1]-b[1]);
  for(const position of boards)for(const [at]of position){
    const actor=position.actorAt(at);if(!model.eligiblePawnIds.has(actor.id))continue;
    if(changed.some(square=>aligned(square,point(at))))targets.add(at);
  }
  for(const at of targets){
    const identities=boards.map(position=>new Set(whiteCapturersOf(position,point(at),{bounds:model.bounds}).map(actor=>`${key(actor.from)}:${actor.piece}`)));
    if(identities.slice(1).some(value=>!sameSet(value,identities[0])))return {relevant:true,footprint,affectedPawnCaptureTarget:point(at),reason:"A queen changes the actual White capture or blocking relation of an eligible component pawn."};
  }
  return {relevant:false,footprint,reason:"This checked queen turn has no actual component contact, capture, eligible-pawn effect or surviving-queen/blocker effect. Arbitrary exterior manoeuvres are outside the author's attack inventory."};
}

export function registerQueenTurnRelevance(model,before,afterBlack,afterWhite){
  const blackMove=afterBlack.history.at(-1),anchor=before.focusAnchor;
  if(!anchor){
    if(blackMove.pass||!blackMove.registerQueen)return {prune:false,anchor:null};
    const footprint=registerQueenInteractionFootprint(model,before,afterBlack,afterWhite);
    return {prune:false,anchor:footprint.squares,footprint,reason:"First physical queen arrival and its checked White reply establish the fixed focus."};
  }
  if(blackMove.pass||!blackMove.registerQueen)return {prune:false,anchor}; // every eligible pawn turn and pass stays in scope
  const whiteMove=afterWhite.history.at(-1),physical=changedSquares([blackMove,whiteMove]),identityOrigins=whiteMove.actorOrigin?[whiteMove.actorOrigin]:[],basic=pointSet([...physical,...identityOrigins]);
  if(distanceTo(basic,anchor)<=model.settings.interactionRadius)return {prune:false,anchor,footprint:{squares:basic,physicalChanges:physical,identityOrigins},reason:"An actual changed square or original White actor origin is within the focus radius."};
  const footprint=registerQueenInteractionFootprint(model,before,afterBlack,afterWhite,{anchor}),minimumDistance=distanceTo(footprint.squares,anchor);
  return {prune:minimumDistance>model.settings.interactionRadius,anchor,footprint,minimumDistance,
    reason:"The checked immediate footprint is outside the fixed radius 15; this continuation is discharged under the author's accepted locality rule."};
}

const emptyCoverage=()=>({arrangements:1,originalArrangements:1,criterionCertificates:0,expandedNodes:0,testedBlackTurns:0,testedBlackPasses:0,testedQueenMoves:0,testedQueenDeployments:0,testedActivatedPawnMoves:0,testedWhiteMoves:0,testedWhitePasses:0,testedWhiteRepliesAvoidingUnsafeQueens:0,testedUnsafeQueenWaits:0,terminalKingCaptures:0,failures:0,failureViolations:0,policyFailures:0,spatialContextStops:0,transpositions:0,reopenedShorterStates:0,horizonSafeContinuations:0,irrelevantQueenContinuations:0,irrelevantQueenAdmissions:0,irrelevantQueenMoves:0,radiusPrunedContinuations:0,radiusPrunedAdmissions:0,radiusPrunedQueenMoves:0,searchPendingPositions:0,pendingPositions:0,retiredPendingPositions:0,droppedPendingStates:0,frontierDiscardEvents:0,initialCandidates:0,testedInitialCandidates:0,maxPliesReached:0});

// A structural discharge is not graph exhaustion. None of these immutable
// domains can acquire an actor or square through later moves. With no protected
// nonpawn every actual queen capture passes this audit's strict safety check;
// without a mandatory exception, the responder can otherwise explicitly wait.
export function registerQueenCriterionCertificate(model){
  if(model.regions.interior.size||model.protectedActors.length||(model.policy.captureExceptions??[]).length)return null;
  if(model.eligiblePawns.length)return registerPawnHorizonCertificate(model,registerQueenBoard(model,model.root));
  return {kind:"empty-failure-domains",method:"structural-criterion-discharge",originalRootOnly:true,
    forbiddenInteriorSquares:0,protectedOriginalNonpawns:0,eligibleOriginalPawns:0,mandatoryCaptureExceptions:0,
    reason:"The three immutable failure domains are empty. Future queen moves and White captures cannot create an original actor identity or a forbidden interior square; capture-or-wait remains defined. No move graph was enumerated."};
}

function causalPriority(model,state) {
  const board=registerQueenBoard(model,state);
  for(const [at,actor]of state.delta)if(actor&&model.eligiblePawnIds.has(actor.id)&&finiteMoves(point(at),actor.piece,board,model.bounds,true).size)return 0;
  for(const actor of model.eligiblePawns)if(board.actorAt(key(actor.origin))?.id===actor.id&&finiteMoves(actor.origin,actor.piece,board,model.bounds,true).size)return 0;
  if(state.history.at(-1)?.captured)return 1;
  if(state.history.at(-2)?.captured)return 2;
  return 3;
}

export function auditRegisterQueenAttacks(template,options={},execution={}) {
  const model=createRegisterQueenAuditModel(template,options,execution),{settings}=model,coverage=emptyCoverage(),caseByKind=new Map(),kindCounts={},violationCounts=new Map();
  const setup=[...model.root.delta].filter(([,a])=>a?.register).map(([at,a])=>[at,a.piece]);
  const record=(kind,status,state,analysis={})=>{
    kindCounts[kind]=(kindCounts[kind]??0)+1;
    const recordKey=["radius-pruned-continuation","irrelevant-exterior-continuation"].includes(kind)?`${kind}:${analysis.prunedMoveType}`:kind;
    const prior=caseByKind.get(recordKey);if(prior){prior.occurrences++;return;}
    caseByKind.set(recordKey,{id:`${template.source}:register:${caseByKind.size}`,arrangementId:"original-root",status,kind,occurrences:1,representativeOnly:true,
      occurrenceScope:"outcome-kind; this is one representative actual prefix",setup,witness:state.history,analysis:{...analysis,...(state.focusAnchor?{focusAnchor:state.focusAnchor}:{})}});
  };
  const noteViolation=violation=>{
    coverage.failureViolations++;const origin=violation.origin??null,id=JSON.stringify([violation.kind,origin]),prior=violationCounts.get(id);
    if(prior)prior.occurrences++;else violationCounts.set(id,{kind:violation.kind,origin,piece:violation.piece??null,occurrences:1});
  };
  const fail=(state,checked)=>{coverage.failures++;for(const violation of checked.violations){noteViolation(violation);record(violation.kind,"failure",state,{violations:checked.violations,conditionalExteriorAdmissions:true});}};
  const horizonSafe=state=>{
    if(state.history.length<REGISTER_QUEEN_HALF_MOVE_HORIZON)return false;
    coverage.horizonSafeContinuations++;record("author-horizon-safe","bounded",state,{halfMoveHorizon:REGISTER_QUEEN_HALF_MOVE_HORIZON,actualPliesChecked:state.history.length,horizonAccepted:true,reason:"All actual plies through half-move 26 passed the immediate criteria. The author designates this branch safe at that horizon; later play is not enumerated."});return true;
  };
  const rootCheck=checkRegisterQueenAuditState(model,model.root),frontier=new Set(),retired=new Map(),whiteSeen=new Map(),seen=new Map([[registerQueenAuditStateKey(model.root),0]]);
  let serial=0;const enqueue=state=>frontier.add({state,replies:null,cursor:0,serial:serial++,signature:registerQueenAuditStateKey(state),priority:causalPriority(model,state)});
  const certificate=rootCheck.ok&&settings.criterionClosure?registerQueenCriterionCertificate(model):null;
  if(!rootCheck.ok)fail(model.root,rootCheck);
  else if(certificate){coverage.criterionCertificates++;record(certificate.kind,"bounded",model.root,{certificate});}
  else enqueue(model.root);
  let cutoff=null,frame=null,quantum=0,selections=0;
  const pick=()=>{
    const shallow=settings.searchOrder==="breadth-first"||selections++%4===3;let best=null;
    for(const candidate of frontier) {
      if(seen.get(candidate.signature)<candidate.state.history.length){frontier.delete(candidate);continue;}
      if(!candidate.state.history.length)return candidate; // finish the root inventory first
      if(!best){best=candidate;continue;}
      const depth=candidate.state.history.length,bestDepth=best.state.history.length;
      if(shallow?depth<bestDepth||depth===bestDepth&&candidate.serial<best.serial:
        candidate.priority<best.priority||candidate.priority===best.priority&&(candidate.priority<3?depth>bestDepth||depth===bestDepth&&candidate.serial>best.serial:depth<bestDepth||depth===bestDepth&&candidate.serial<best.serial))best=candidate;
    }
    return best;
  };
  while(frontier.size) {
    if(coverage.testedBlackTurns>=settings.maxEdges){cutoff="edge-budget";break;}
    if(!frame||!frontier.has(frame)||seen.get(frame.signature)<frame.state.history.length||frame.state.history.length&&quantum>=settings.workQuantum){frame=pick();quantum=0;}
    if(!frame)break;
    if(!frame.replies) {
      if(coverage.expandedNodes>=settings.maxNodes){cutoff="node-budget";break;}
      frame.replies=registerQueenBlackReplies(model,frame.state);coverage.expandedNodes++;
      if(frame.state.history.length===0)coverage.initialCandidates=frame.replies.length;
    }
    if(frame.cursor>=frame.replies.length){frontier.delete(frame);frame=null;continue;}
    quantum++;
    const move=frame.replies[frame.cursor++];coverage.testedBlackTurns++;
    if(frame.state.history.length===0)coverage.testedInitialCandidates++;
    if(move.pass)coverage.testedBlackPasses++;else if(move.piece==="pawnsB")coverage.testedActivatedPawnMoves++;else {coverage.testedQueenMoves++;if(move.deploy)coverage.testedQueenDeployments++;}
    let next=applyRegisterQueenAuditMove(model,frame.state,move),checked=checkRegisterQueenAuditState(model,next);
    coverage.maxPliesReached=Math.max(coverage.maxPliesReached,next.history.length);
    if(!checked.ok){fail(next,checked);continue;}
    if(horizonSafe(next))continue;
    if(!move.pass&&!inBounds(move.to,model.bounds)){coverage.spatialContextStops++;record("finite-exterior-boundary","context-required",next,{bounds:model.bounds,reason:"This actual move reaches beyond the finite exterior fixture; its continuation is untested."});continue;}
    // Forming the first anchor needs the predecessor. Once an anchor exists,
    // a retained identical successor already supplies the same White reply and
    // future board; pruned arrivals remove their White key below.
    const startsFocus=!frame.state.focusAnchor&&!move.pass&&move.registerQueen;
    const whiteKey=JSON.stringify(["White",registerQueenAuditStateKey(next),move.pass?null:[move.piece,move.to],...(startsFocus?[frame.signature,move.deploy?null:move.from]:[])]),priorWhiteDepth=whiteSeen.get(whiteKey);
    if(priorWhiteDepth!==undefined&&priorWhiteDepth<=next.history.length){coverage.transpositions++;continue;}
    if(priorWhiteDepth!==undefined){coverage.reopenedShorterStates++;retired.delete(whiteKey);}
    whiteSeen.set(whiteKey,next.history.length);
    const afterBlack=next,response=chooseRegisterQueenWhiteReply(model,next,{forceGenericFallback:execution.forceGenericFallback??false,includePracticalDefense:execution.includePracticalDefense??false});
    if(!response.ok){coverage.failures++;coverage.policyFailures++;noteViolation({kind:response.kind});record(response.kind,"failure",next,{...response.analysis,reason:response.reason,conditionalExteriorAdmissions:true});continue;}
    next=applyRegisterQueenAuditMove(model,next,response);coverage.testedWhiteMoves++;if(response.pass)coverage.testedWhitePasses++;
    if(response.avoidedUnsafeQueens?.length){coverage.testedWhiteRepliesAvoidingUnsafeQueens++;if(response.pass)coverage.testedUnsafeQueenWaits++;}
    coverage.maxPliesReached=Math.max(coverage.maxPliesReached,next.history.length);
    if(response.captured==="kingsB"){coverage.terminalKingCaptures++;record("terminal-king-capture","bounded",next);continue;}
    checked=checkRegisterQueenAuditState(model,next);if(!checked.ok){fail(next,checked);continue;}
    if(horizonSafe(next))continue;
    const contact=registerQueenComponentContact(model,frame.state,afterBlack,next);
    if(!contact.relevant){
      coverage.irrelevantQueenContinuations++;
      if(move.deploy)coverage.irrelevantQueenAdmissions++;else coverage.irrelevantQueenMoves++;
      record("irrelevant-exterior-continuation","bounded",next,{nextSide:"B",continuationPruned:true,checkedPrefix:true,pruningAccepted:true,prunedMoveType:move.deploy?"reserve-admission":"existing-queen-move",componentContact:contact,reason:contact.reason});
      if(whiteSeen.get(whiteKey)===afterBlack.history.length)whiteSeen.delete(whiteKey);
      continue;
    }
    const relevance=registerQueenTurnRelevance(model,frame.state,afterBlack,next);
    if(relevance.anchor)next={...next,focusAnchor:relevance.anchor};
    if(relevance.prune){
      coverage.radiusPrunedContinuations++;
      if(move.deploy)coverage.radiusPrunedAdmissions++;else coverage.radiusPrunedQueenMoves++;
      record("radius-pruned-continuation","bounded",next,{nextSide:"B",continuationPruned:true,checkedPrefix:true,pruningAccepted:true,prunedMoveType:move.deploy?"reserve-admission":"existing-queen-move",interactionRadius:settings.interactionRadius,minimumDistance:relevance.minimumDistance,interactionFootprint:relevance.footprint,reason:relevance.reason});
      // A discharged continuation must not suppress a later in-scope
      // arrival at the same position through a different immediate footprint.
      if(whiteSeen.get(whiteKey)===afterBlack.history.length)whiteSeen.delete(whiteKey);
      continue;
    }
    const signature=registerQueenAuditStateKey(next),priorDepth=seen.get(signature);if(priorDepth!==undefined&&priorDepth<=next.history.length){coverage.transpositions++;continue;}
    if(priorDepth!==undefined){coverage.reopenedShorterStates++;retired.delete(signature);}
    seen.set(signature,next.history.length);
    if(frontier.size>=settings.maxFrontier){coverage.frontierDiscardEvents++;retired.set(signature,{state:next,reason:"frontier-budget",nextSide:"B"});continue;}
    enqueue(next);
    if(execution.onProgress&&coverage.testedBlackTurns%1024===0)execution.onProgress({...coverage,source:template.source,queuedPositions:frontier.size});
  }
  const pending=[...frontier].filter(frame=>seen.get(frame.signature)===frame.state.history.length&&(!frame.replies||frame.cursor<frame.replies.length));
  coverage.retiredPendingPositions=retired.size;coverage.droppedPendingStates=[...retired.values()].filter(item=>item.reason==="frontier-budget").length;
  for(const item of retired.values())record(item.reason,"inconclusive",item.state,{nextSide:item.nextSide,resumable:false});
  coverage.searchPendingPositions=pending.length+coverage.retiredPendingPositions;
  coverage.pendingPositions=coverage.searchPendingPositions;
  coverage.pendingExpandedPositions=pending.filter(frame=>frame.replies).length;
  coverage.pendingUnexpandedPositions=pending.filter(frame=>!frame.replies).length;
  coverage.enumeratedUntestedBlackReplies=pending.reduce((sum,frame)=>sum+(frame.replies?frame.replies.length-frame.cursor:0),0);
  if(pending.length)record(cutoff??"search-frontier","inconclusive",pending.at(-1).state,{nextSide:"B",reason:cutoff,enumeratedUntestedBlackReplies:coverage.enumeratedUntestedBlackReplies});
  if(!caseByKind.size)record("finite-graph-exhausted","bounded",model.root,{reason:"Every retained node of the component-contact, radius-15, 26-half-move model was explored; unrestricted or longer exterior play is outside this result."});
  const status=coverage.failures?"failure":coverage.pendingPositions?"inconclusive":coverage.spatialContextStops?"context-required":"bounded";
  const cases=[...caseByKind.values()].sort((a,b)=>Number(b.status==="failure")-Number(a.status==="failure")).slice(0,Math.max(settings.maxCases,[...caseByKind.values()].filter(item=>item.status==="failure").length));
  return {source:template.source,name:template.name??template.source,width:template.width,height:template.height,pieces:template.pieces,bounds:model.bounds,status,overallStatus:status,options:settings,model:REGISTER_QUEEN_ATTACK_MODEL,
    scope:{root:"original-template-only",bounds:model.bounds,originalBounds:model.regions.bounds,admissionOrigins:model.ring.length,accessEdges:model.southOnly?["bottom"]:["left","right","bottom","top"],hasInterior:model.regions.interior.size>0,pipeCrossingNoInterior:/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(template.source),interiorCriterion:model.regions.interior.size?"actual-arrival-forbidden":"not-applicable-no-interior",
      admission:"One unused physical queen may start on an empty finite outer-ring square and make one legal move. Equivalent resulting states keep one legal origin. Earlier exterior routes and reserve blocking are not modeled.",
      contact:"Original occupied squares, original interior and finite authored entrances; actual captures and White-controlled targets; immediate eligible-pawn and surviving-queen attack/blocker changes. Quiet exterior manoeuvres without these effects are excluded.",contactSquares:model.contactSquares.size,
      halfMoveHorizon:REGISTER_QUEEN_HALF_MOVE_HORIZON,horizonOutcome:"safe-by-author-rule-after-every-ply-check",whiteWait:"Only an absent capture obligation permits an abstract external White move.",search:"component-contact-radius-15-horizon-26",unboundedExteriorProof:false},
    rootActors:{protectedNonpawns:model.protectedActors.length,eligiblePawns:model.eligiblePawns.length,frozenMobileBlackActors:model.frozenActors.length,initialRegisterQueens:model.root.usedQueens},
    regions:serializeDeviationRegions(model.regions),arrangements:[{id:"original-root",label:"Original component; exterior register-queen attacks",setup}],
    coverage,arrangementCoverage:[{id:"original-root",status,...coverage}],pendingPositions:coverage.pendingPositions,searchComplete:coverage.pendingPositions===0,
    analysisMethod:certificate?"structural-criterion-discharge":"component-contact-horizon-search",criterionCertificate:certificate,graphExhausted:!certificate&&!coverage.pendingPositions,
    relevance:{mode:"trusted-radius",radius:settings.interactionRadius,distance:"Chebyshev",restrictedMoves:"all-later-register-queen-turns",anchor:"first-physical-queen-arrival-and-checked-response",immediateFailuresCheckedBeforeFiltering:true,pruningAccepted:true},
    kindCounts,violationInventory:[...violationCounts.values()],cases,retainedCases:cases.length};
}

export function summarizeRegisterQueenAudit(rows) {
  const summary={templates:rows.length,failures:0,inconclusive:0,contextRequired:0,bounded:0,searchComplete:0};
  for(const row of rows){summary[row.status==="context-required"?"contextRequired":row.status==="failure"?"failures":row.status]++;
    if(row.searchComplete)summary.searchComplete++;
    for(const [name,value]of Object.entries(row.coverage))if(typeof value==="number")summary[name]=name==="maxPliesReached"?Math.max(summary[name]??0,value):(summary[name]??0)+value;}
  // Components with a failed criterion and individual failed branches are distinct.
  summary.failedTemplates=rows.filter(row=>row.status==="failure").length;
  summary.failures=rows.reduce((sum,row)=>sum+row.coverage.failures,0);
  return summary;
}

export function compileRegisterQueenAudit(templates,options={},execution={}) {
  settingsFor(options,null);for(const source of Object.keys(options.sourceOptions??{}))settingsFor(options,source);
  const all=Array.isArray(templates)?templates:Object.values(templates),rows=[];
  for(const template of all)if(!template.source.startsWith("transitions/")&&!template.source.startsWith("single_pieces/")&&(!execution.includeSource||execution.includeSource(template.source)))
    rows.push(auditRegisterQueenAttacks(template,options,execution));
  return {format:REGISTER_QUEEN_AUDIT_FORMAT,auditKind:"register-queen-combinations",version:REGISTER_QUEEN_AUDIT_VERSION,whitePolicyVersion:WHITE_CAPTURE_POLICY_VERSION,
    options:{...REGISTER_QUEEN_AUDIT_DEFAULTS,...options},model:REGISTER_QUEEN_ATTACK_MODEL,summary:summarizeRegisterQueenAudit(rows),templates:rows};
}
