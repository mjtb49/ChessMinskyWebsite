import {immobileBlackReplyOrigins} from "../../analysis/components/release-invariants.js";
// Local liberation plans, ending at the first move of a queen other than the
// tracked state queen. These are executable candidate lines, not certificates
// against every Black continuation. The separate release audit explores replies.
import {finiteMoves,finiteBlackReplies,squareKey as key,squarePoint as point,inBounds} from "../../chess/finite-review-board.js";
import {blackReleaseOccupants,releaseBoardMove as boardMove} from "./release-position-map.js";
import {componentLineBindings} from "../../playback/component-lines.js";
import {instructionLines} from "../../playback/instruction-lines.js";
import {authoredDeviationGeometry,deviationRegions,classifyDeviationSquare} from "../../analysis/components/black-deviation-regions.js";
import {whiteGuardianException,isUnrestrictedWhiteCaptureSquare} from "../white/white-guardian-exceptions.js";
import {cachedWhiteCapturePolicy,compileWhiteCapturePolicy,chooseWhiteCapture,chooseWhiteKingCapture,authoredGateBishopGroups,whiteCaptureViolation,rejectedWhiteCapture} from "../white/white-strategy.js";
import {compileReleaseInvariants,checkReleaseInvariants,checkReleaseMove,releaseHistoryLocations} from "../../analysis/components/release-invariants.js";
import {nearestReleaseRayPieces} from "./release-ray-index.js";
import {whiteReleaseInteriorTargets} from "./release-interior-targets.js";
import {repeatGateWallMove} from "./repeat-gate-clearance.js";
import {recordedSuffixes,recordedRecoveries} from "./white-release-lookup.js";
import {dualGateRoute,jzDualGateProgress,committedJzRoutes,jzGuardianLiberations} from "./jz-dual-gate.js";
import {mandatoryJzGuardian} from "./jz-guardian-priority.js";

export const WHITE_QUEEN_RELEASE_VERSION=1;
export const DEFAULT_WHITE_RELEASE_LIMITS=Object.freeze({maxNodes:64,maxWhiteMoves:20});
const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
const white=p=>p?.endsWith("W"),black=p=>p?.endsWith("B");
const axes=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const blackInputTraversals={
  33:{from:[31,33],pawn:[22,33],stop:[13,33]},
  17:{from:[13,17],pawn:[18,17],stop:[23,17]},
};
const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const boundsOf=t=>({minX:0,minY:0,maxX:t.width-1,maxY:t.height-1});
const fail=(reason,extra={})=>({ok:false,reason,...extra});
const compactMove=move=>move.pass?{side:"B",kind:"pass",pass:true}:
  ({from:[...move.from],to:[...move.to],piece:move.piece,captured:move.captured??null});
const regionCache=new WeakMap();
const templateIndexes=new WeakMap();
const planCaches=new WeakMap();
const capturePolicyIds=new WeakMap();let nextCapturePolicyId=1;
const bishopDomains=new WeakMap();
const invariantBaselines=new WeakMap();
const suffixCaches=new WeakMap(),regionIds=new WeakMap();let nextRegionId=1;
function regionsFor(template){let regions=regionCache.get(template);if(!regions){regions=deviationRegions(template);regionCache.set(template,regions);}return regions;}
function invariantsFor(template){let baseline=invariantBaselines.get(template);if(!baseline){baseline=compileReleaseInvariants(template,
  {gateBishopGroups:template.gateBishopGroups??authoredGateBishopGroups(template.source)});invariantBaselines.set(template,baseline);}return baseline;}
function regionId(regions){if(!regionIds.has(regions))regionIds.set(regions,nextRegionId++);return regionIds.get(regions);}
// Templates are immutable geometry. Reuse their original occupancy and parsed
// coordinates, while every live piece and blocker still comes from the board.
// No dynamic position or history is inferred from this index.
function templateIndex(template){
  let index=templateIndexes.get(template);if(index)return index;
  const original=new Map(),coordinates=new Map(),stationary=[];
  for(const [x,y,piece]of template.pieces){const at=[x,y],square=key(at);original.set(square,piece);coordinates.set(square,at);
    if(whiteGuardianException(template.source,at,piece))stationary.push({origin:at,piece});}
  index={original,coordinates,stationary};templateIndexes.set(template,index);return index;
}

function tracked(origin,piece,history) {
  if(!origin)return null;let at=[...origin];
  for(const move of history){
    if(same(move.from,at))at=move.piece===piece&&Array.isArray(move.to)?[...move.to]:null;
    else if(same(move.to,at)&&move.captured)at=null;
    if(!at)break;
  }
  return at;
}

function originalQueenOrigin(from,original,history,piece="queensW"){
  let at=from;
  for(let i=history.length-1;i>=0;i--){const move=history[i];
    if(same(move.to,at)){if(move.piece!==piece||!Array.isArray(move.from)||move.deploy)return null;at=move.from;}
    else if(same(move.from,at))return null;
  }
  return original.get(key(at))===piece?at:null;
}

// The speculative suffix contains only White moves. Preserve exact actor
// identity through every capture/reposition, while allowing different move
// orders to converge when occupancy, actor locations and clearance rights all
// agree. The full path is retained for replay, but is not itself a chess state.
function plannedActorDeltas(initial,sequence){
  const touched=new Set(sequence.flatMap(move=>[key(move.from),key(move.to)])),identities=new Map();
  for(const square of touched)if(initial.has(square))identities.set(square,square);
  const origins=new Set(identities.values());
  for(const move of sequence){const from=key(move.from),to=key(move.to),actor=identities.get(from);
    identities.delete(from);identities.delete(to);if(actor!==undefined)identities.set(to,actor);}
  const locations=new Map([...identities].map(([at,origin])=>[origin,at]));
  return [...origins].sort().flatMap(origin=>locations.get(origin)===origin?[]:[[origin,locations.get(origin)??null]]);
}

// Sparse ordinary geometry also accepts a state queen approaching from outside
// the selected component. Runtime callers still validate the full world segment.
export function legalWhiteReleaseMove(board,move) {
  const {from,to,piece}=move??{};
  if(!Array.isArray(from)||!Array.isArray(to)||from.length!==2||to.length!==2||!from.every(Number.isSafeInteger)||!to.every(Number.isSafeInteger)
    ||!white(piece)||same(from,to)||board.get(key(from))!==piece||white(board.get(key(to))))return false;
  const dx=to[0]-from[0],dy=to[1]-from[1],ax=Math.abs(dx),ay=Math.abs(dy),target=board.get(key(to));
  if(piece==="pawnsW")return dx===0&&dy===1&&!target||ax===1&&dy===1&&black(target);
  if(piece==="knightsW")return ax*ay===2;
  if(piece==="kingsW")return Math.max(ax,ay)===1;
  if(piece==="bishopsW"?ax!==ay:piece==="rooksW"?dx!==0&&dy!==0:piece!=="queensW"||dx!==0&&dy!==0&&ax!==ay)return false;
  const n=Math.max(ax,ay),sx=Math.sign(dx),sy=Math.sign(dy);
  if(n<=4096){for(let i=1;i<n;i++)if(board.has(key([from[0]+i*sx,from[1]+i*sy])))return false;}
  else for(const [square]of board){const p=point(square),d=distance(from,p);if(d>0&&d<n&&p[0]===from[0]+d*sx&&p[1]===from[1]+d*sy)return false;}
  return true;
}

function attacks(board,from,piece,to) {
  const dx=to[0]-from[0],dy=to[1]-from[1],ax=Math.abs(dx),ay=Math.abs(dy);
  if(!ax&&!ay)return false;
  if(piece==="pawnsB")return ax===1&&dy===-1;
  if(piece==="knightsB")return ax*ay===2;
  if(piece==="kingsB")return Math.max(ax,ay)===1;
  if(piece==="bishopsB"?ax!==ay:piece==="rooksB"?dx!==0&&dy!==0:piece!=="queensB"||dx!==0&&dy!==0&&ax!==ay)return false;
  const n=Math.max(ax,ay),sx=Math.sign(dx),sy=Math.sign(dy);
  if(n>4096){
    for(const [square]of board){const p=point(square),d=distance(from,p);if(d>0&&d<n&&p[0]===from[0]+d*sx&&p[1]===from[1]+d*sy)return false;}
  }else for(let i=1;i<n;i++)if(board.has(key([from[0]+i*sx,from[1]+i*sy])))return false;
  return true;
}

export function whiteReleaseSafety(board,{template,stateQueen,regions=null,history=[],baseline=null,actorLocations,setupLocations}={}) {
  regions??=regionsFor(template);
  baseline??=invariantsFor(template);
  const bounds=boundsOf(template),violations=[...checkReleaseInvariants(board,{baseline,history,actorLocations:actorLocations??setupLocations}).violations];
  // Only the two authored original actors waive blue planning restrictions.
  // Their descriptors retain joined-component offsets, and replaying identity
  // prevents a captured actor's replacement from inheriting the exemption.
  const blueExempt=new Set();
  for(const actor of baseline.blueEntranceExemptActors??[]){
    const start=actorLocations instanceof Map&&actorLocations.has(actor.id)?actorLocations.get(actor.id):
      actorLocations&&Object.hasOwn(actorLocations,actor.id)?actorLocations[actor.id]:actor.origin;
    const at=tracked(start,actor.piece,history);
    if(at&&board.get(key(at))===actor.piece)blueExempt.add(key(at));
  }
  for(const [square,piece]of blackReleaseOccupants(board)){
    const from=point(square);
    if(stateQueen&&attacks(board,from,piece,stateQueen))violations.push({kind:"state-queen-capturable",from,piece,to:[...stateQueen]});
    if(!["bishopsB","rooksB","knightsB"].includes(piece)||!inBounds(from,bounds))continue;
    for(const target of finiteMoves(from,piece,board,bounds,true)){
      const to=point(target),classification=classifyDeviationSquare(regions,to),entry=classification==="entry";
      if(entry&&!blueExempt.has(square))violations.push({kind:"black-piece-can-reach-entrance",from,to,piece});
      else if(!inBounds(to,bounds))violations.push({kind:"black-piece-needs-neighbor-context",from,to,piece});
    }
  }
  return {ok:violations.length===0,violations};
}

function safeMove(board,move,options,{nonStateQueenEndpoint=false,onRejectedSafety=null}={}) {
  if(!legalWhiteReleaseMove(board,move))return null;
  if(whiteCaptureViolation(board,move,options.policy,options))return null;
  const invariants=checkReleaseMove(board,move,{stateQueen:options.stateQueen,baseline:options.baseline??invariantsFor(options.template),history:options.history??[],actorLocations:options.actorLocations??options.setupLocations});
  if(!invariants.ok)return null;
  const result=boardMove(board,move.from,move.to),stateQueen=same(move.from,options.stateQueen)?move.to:options.stateQueen;
  // Losing the state queen after the endpoint or an explicitly permitted
  // JZ capture is acceptable. Confinement still applies to the resulting board.
  const exemptCapture = result.move.captured && same(move.from,options.stateQueen) &&
    isUnrestrictedWhiteCaptureSquare(move.to,options.policy??options.baseline??invariantsFor(options.template));
  const safety=whiteReleaseSafety(result.board,{...options,history:[...(options.history??[]),result.move],
    stateQueen:nonStateQueenEndpoint||exemptCapture?null:stateQueen});
  if(safety.ok){
    const targets=options.checkCandidateInteriors?.(result.board,[...(options.history??[]),{...result.move,side:"W"}]);
    if(!targets?.length)return {...result,stateQueen};
    onRejectedSafety?.({move:result.move,violations:targets});
    return null;
  }
  onRejectedSafety?.({move:result.move,violations:safety.violations});
  return null;
}

// A guardian can leave the original Black blockades intact immediately yet
// vacate the square which lets a Black blocker move away on the next turn.
// Decline that optional capture before resuming the existing release plan.
// Inspect every local Black reply, including register queens and other areas;
// this is a White-policy check and never removes a reply from the audit.
function guardianReplySafety(board,move,options) {
  const after=safeMove(board,move,options);if(!after)return {ok:false};
  const baseline=options.baseline??invariantsFor(options.template),history=[...(options.history??[]),after.move];
  const blockerOrigins=immobileBlackReplyOrigins(after.board,{baseline,history,actorLocations:options.actorLocations});
  for(const reply of finiteBlackReplies(after.board,boundsOf(options.template),blockerOrigins)){
    const next=boardMove(after.board,reply.from,reply.to);
    const violations=checkReleaseInvariants(next.board,{baseline,actorLocations:options.actorLocations,history:[...history,reply]}).violations
      .filter(v=>v.kind==="initially-immobile-black-piece-mobile"||v.kind==="initially-immobile-black-piece-moved");
    if(violations.length)return {ok:false,reply:compactMove(reply),violations};
  }
  // An abstract pass leaves the already checked post-capture board unchanged.
  return {ok:true};
}

// If a protected bishop interrupts a pawn-clearance suffix by attacking the
// state queen, a quiet evasion can preserve that same suffix. This is invoked
// only after every existing reply has failed; it never replaces a supported
// response or treats a quiet move alone as a completed release plan.
function forcedEvasionPlan(board,options,continuation,limits,fixedTargets=null){
  const queen=options.stateQueen,remaining=continuation?.sequence?.slice(continuation.cursor);
  if(!queen||!continuation.endpoint||!remaining?.length||remaining.length+1>limits.maxWhiteMoves)return null;
  if(![...board].some(([square,piece])=>black(piece)&&attacks(board,point(square),piece,queen)))return null;
  const targets=fixedTargets??[...finiteMoves(queen,"queensW",board,boundsOf(options.template))].filter(square=>!board.has(square)).map(point)
    .sort((a,b)=>distance(a,queen)-distance(b,queen)||a[1]-b[1]||a[0]-b[0]);
  const clearance=historicalClearance(options.template,options.history??[]);
  let examined=0;
  for(const to of targets){
    if(examined++>=limits.maxNodes)break;
    if(board.has(key(to)))continue;
    const first=safeMove(board,{from:queen,to,piece:"queensW"},options);if(!first)continue;
    if(!preservesClearanceDefense({board,stateQueen:queen,cleared:clearance.initialCleared,sequence:[]},first,options))continue;
    let trial=first.board,stateQueen=first.stateQueen,valid=true;const sequence=[compactMove(first.move)],cleared=new Set(clearance.initialCleared);
    for(const [index,move]of remaining.entries()){
      const endpoint=move.piece==="queensW"&&!same(move.from,stateQueen);
      if(endpoint!==(index===remaining.length-1)){valid=false;break;}
      const next=safeMove(trial,move,{...options,stateQueen,history:[...(options.history??[]),...sequence]},{nonStateQueenEndpoint:endpoint});if(!next){valid=false;break;}
      if(!endpoint&&!preservesClearanceDefense({board:trial,stateQueen,cleared,sequence},next,options)){valid=false;break;}
      trial=next.board;stateQueen=next.stateQueen;sequence.push(compactMove(next.move));
      if(next.move.captured)cleared.add(key(next.move.to));if(move.piece!=="queensW")cleared.add(key(move.from));
    }
    if(valid&&same(sequence.at(-1).from,continuation.endpoint.from)&&same(sequence.at(-1).to,continuation.endpoint.to))
      return {sequence,expanded:examined};
  }
  return null;
}

function safeBishopCaptures(board,options){
  if(!options.stateQueen)return [];
  let policy=options.policy??templateIndex(options.template).capturePolicies?.get(key(options.stateQueenOrigin??options.stateQueen));
  // Phase setup can relocate an original gate bishop within its group. If
  // none of those possible origins can now be captured, the state queen has
  // no bishop detour and needs no guardian policy for this check.
  if(!policy){
    const groups=options.template.gateBishopGroups??authoredGateBishopGroups(options.template.source);
    const reachable=groups.some(group=>group.some(origin=>{
      const at=tracked(origin,"bishopsB",options.history??[]);
      return at&&board.get(key(at))==="bishopsB"&&legalWhiteReleaseMove(board,{from:options.stateQueen,to:at,piece:"queensW"});
    }));
    if(!reachable)return [];
    policy=releaseCapturePolicy(options);
  }
  const origins=policy.gateBishopOrigins??[],known=new Set();
  for(const origin of origins){const at=tracked(origin,"bishopsB",options.history??[]);if(at)known.add(key(at));}
  return [...known].filter(square=>board.get(square)==="bishopsB").map(square=>({from:options.stateQueen,to:point(square),piece:"queensW"}))
    .filter(move=>safeMove(board,move,options)).sort((a,b)=>a.to[1]-b.to[1]||a.to[0]-b.to[0]);
}

// After the actual critical capture, this selector owns the turn. Its only
// quiet routes lead to (55,43) and the wall immediately below it.
function committedDualGateReply(board,options,progress,limits) {
  const {template,stateQueen:queen,stateQueenOrigin:origin,history,guardianCapture:guardian}=options;
  const blocked=reason=>fail(reason,{status:"no-local-candidate",jzDualGateCommitted:true});
  if(progress.completed)return fail("The first non-state queen has already moved.",{endpointReached:true});
  const last=history.at(-1);
  const opening={kind:"critical-dual-gate",from:dualGateRoute[0],to:dualGateRoute[3]};
  const answer=(move,sequence=[move],endpoint=false,extra={})=>({
    ok:true,...compactMove(move),role:"queen-release",
    reason:endpoint&&sequence.length===1?"Move the liberated original White queen.":"Continue the JZ release through (55,43) and its file-55 wall.",
    release:{...releaseRecord(template,origin,opening,{sequence:sequence.map(compactMove),prefixOnly:!endpoint},limits),
      jzDualGateCommitted:true,...extra},
  });
  const gateSquares=()=>releaseCapturePolicy(options).gateBishopOrigins?.map(p=>tracked(p,"bishopsB",history)).filter(Boolean)??[];
  const guardianBishop=guardian?.captured==="bishopsB"&&gateSquares().some(p=>same(p,guardian.to));
  if(guardian?.ok&&(mandatoryJzGuardian(guardian,last,options.regions)||guardianBishop)){
    const prescribed=chooseWhiteCapture(board,last??{pass:true},releaseCapturePolicy(options),{
      baseline:options.baseline,actorLocations:options.actorLocations,history,excludedOrigins:[origin]});
    if(prescribed.ok&&same(prescribed.from,guardian.from)&&same(prescribed.to,guardian.to)
        &&guardianReplySafety(board,prescribed,options).ok)
      return {...prescribed,...(guardianBishop&&last?.captured==="pawnsW"&&same(last.to,guardian.to)?{guardianBishopRecapture:true}:{})};
  }
  const bishop=safeBishopCaptures(board,options)[0];
  if(bishop)return answer({...bishop,captured:"bishopsB"},[{...bishop,captured:"bishopsB"}],false,{bishopDetour:true});
  // A prescribed capture can already have liberated a queen. Completing
  // that endpoint needs no preparatory move at a different wall.
  for(const freed of jzGuardianLiberations(board,history,progress.captureIndex)){
    const actorOrigin=originalQueenOrigin(freed.from,templateIndex(template).original,history);
    if(!board.has(key(freed.to))&&same(actorOrigin,freed.from)&&!same(freed.from,queen)&&safeMove(board,freed,options,{nonStateQueenEndpoint:true}))
      return {...answer(freed,[freed],true),actorOrigin};
  }
  const cleared=historicalClearance(template,history).initialCleared;
  const start={board,stateQueen:queen,sequence:[],cleared};
  const routes=[...committedJzRoutes(board,queen,progress,guardian)];
  for(const route of routes){
    const first=route[0],endpoint=first.piece==="queensW"&&!same(first.from,queen);
    if((board.get(key(first.to))??null)!==first.captured)continue;
    if((first.piece!=="queensW"||endpoint)&&
      (!same(tracked(first.from,first.piece,history),first.from)||templateIndex(template).original.get(key(first.from))!==first.piece))continue;
    const next=safeMove(board,first,options,{nonStateQueenEndpoint:endpoint});
    if(!next||!endpoint&&!preservesClearanceDefense(start,next,options))continue;
    if(first.piece!=="queensW"&&first.captured==="pawnsB"){
      const finish=route[1],afterHistory=[...history,{...next.move,side:"W"}];
      const liberated=jzGuardianLiberations(next.board,afterHistory,progress.captureIndex)
        .some(move=>same(move.from,finish.from)&&same(move.to,finish.to));
      if(!liberated||!guardianReplySafety(board,first,options).ok||!validClearanceSuffix(start,route,options))continue;
      return answer(next.move,route,true);
    }
    // The live response needs only this move. A diagnostic preview may
    // include the remaining named moves after checking the full sequence.
    if(options.fixedRoutes)return answer(next.move,[next.move],endpoint);
    for(const suffix of routes){
      if(!same(suffix[0].from,first.from)||!same(suffix[0].to,first.to)||suffix.length>limits.maxWhiteMoves)continue;
      if(suffix.at(-1).piece==="queensW"&&!same(suffix.at(-1).from,queen)&&
          validClearanceSuffix(start,suffix,options))return answer(next.move,suffix,true);
    }
    return answer(next.move,[next.move],endpoint);
  }
  if(progress.stage==="wall"&&queen?.[0]===56){
    for(const route of routes){
      const continuation={sequence:route,cursor:0,endpoint:route.at(-1)};
      const evasion=forcedEvasionPlan(board,options,continuation,limits,[[56,48],[56,44]]);
      if(evasion)return answer(evasion.sequence[0],evasion.sequence,true,{evasionDetour:true});
    }
  }
  return blocked("The next prescribed move toward the JZ pawn on (55,43) or its file-55 wall is unavailable.");
}

// A guardian's pawn/rook/bishop reply can open a queen wall far from the state
// queen's chosen release pocket. The requested endpoint is the first non-state
// queen move anywhere, so inspect these historically vacated blocker squares
// before continuing a longer local script. Baseline exterior mobility is never
// used as evidence of a newly freed queen.
export function chooseNewlyFreedWhiteQueen(board,{template,stateQueen=null,history=[],regions=null,baseline=null,actorLocations,checkCandidateInteriors}={}) {
  if(!template?.pieces||!board?.get)return fail("A concrete component and move history are required.");
  if(!history.some(move=>white(move.piece)&&move.piece!=="queensW"&&Array.isArray(move.from)))
    return fail("No tracked original wall queen has a safe move onto a newly vacated friendly-blocker square.");
  const {original,coordinates}=templateIndex(template),vacancies=new Set();let contextRequired=null;
  for(const move of history)if(white(move.piece)&&move.piece!=="queensW"&&Array.isArray(move.from)){
    const square=key(move.from),piece=original.get(square);
    if(white(piece)&&piece!=="queensW"&&!board.has(square))vacancies.add(square);
  }
  for(const square of [...vacancies].sort()){
    const to=point(square),nearest=nearestReleaseRayPieces(board,to,coordinates);
    const candidates=[...nearest.values()].filter(candidate=>candidate.piece==="queensW"&&!same(candidate.from,stateQueen))
      .sort((a,b)=>a.from[1]-b.from[1]||a.from[0]-b.from[0]);
    for(const {from}of candidates){const actorOrigin=originalQueenOrigin(from,original,history);if(!actorOrigin)continue;
      const checked=safeMove(board,{from,to,piece:"queensW"},{template,stateQueen,regions,history,baseline,actorLocations,checkCandidateInteriors},{nonStateQueenEndpoint:true,
        onRejectedSafety:({move,violations})=>{
          if(contextRequired||!violations.length||violations.some(violation=>violation.kind!=="black-piece-needs-neighbor-context"))return;
          const proposedMove=compactMove(move);
          contextRequired=fail("A legal first non-state queen move is available, but a Black piece can move beyond the finite component. Adjoining geometry is required before this can count as a release endpoint.",
            {status:"context-required",proposedMove,proposedMovePlayed:false,
              context:{kind:"adjoining-component-required",source:template.source},
              analysis:{stage:"white-response-confinement",candidateEndpoint:proposedMove,proposedMovePlayed:false,violations}});
        }});
      if(checked)return {ok:true,...compactMove(checked.move),actorOrigin:[...actorOrigin],vacatedBlocker:[...to]};
    }
  }
  return contextRequired??fail("No tracked original wall queen has a safe move onto a newly vacated friendly-blocker square.");
}

// A guardian recapture can vacate a pawn square while a rook or bishop still
// blocks the queen behind it. Check this concrete two-move clearance before
// resuming a longer candidate elsewhere. This supplies a candidate suffix,
// never a pass for Black or a certificate against his intervening replies.
function shortGuardianClearancePlan(board,options) {
  const {template,history=[]}=options,{original,coordinates}=templateIndex(template),vacancies=new Set();
  for(const move of history)if(white(move.piece)&&move.piece!=="queensW"&&Array.isArray(move.from)){
    const at=key(move.from),piece=original.get(at);
    if(white(piece)&&piece!=="queensW"&&!board.has(at))vacancies.add(at);
  }
  if(!vacancies.size)return null;
  const originalGuardian=(from,piece)=>{
    let at=from;
    for(let i=history.length-1;i>=0;i--){const move=history[i];
      if(same(move.to,at)){if(move.piece!==piece||!Array.isArray(move.from)||move.deploy)return null;at=move.from;}
      else if(same(move.from,at))return null;
    }
    return original.get(key(at))===piece?at:null;
  };
  const candidates=[];
  for(const at of [...vacancies].sort()){
    const to=point(at),possible=[...nearestReleaseRayPieces(board,to,coordinates).values()]
      .filter(({piece})=>piece==="rooksW"||piece==="bishopsW");
    // A quiet slider must be the nearest piece on its ray. Pawns and knights
    // have only these fixed origins; enumerating them avoids scanning every
    // wall piece for each vacancy without dropping any legal candidate.
    for(const[dx,dy]of [[0,-1],[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]){
      const from=[to[0]+dx,to[1]+dy],piece=board.get(key(from));
      if(piece===(dx===0?"pawnsW":"knightsW"))possible.push({from,piece});
    }
    for(const{from,piece}of possible){
      if(options.stationaryActors?.has(key(from))||!legalWhiteReleaseMove(board,{from,to,piece})||!originalGuardian(from,piece))continue;
      candidates.push({from,to,piece});
    }
  }
  candidates.sort((a,b)=>distance(a.from,a.to)-distance(b.from,b.to)||a.to[1]-b.to[1]||a.to[0]-b.to[0]
    ||a.from[1]-b.from[1]||a.from[0]-b.from[0]||a.piece.localeCompare(b.piece));
  const clearance=historicalClearance(template,history);
  for(const move of candidates){
    const first=safeMove(board,move,options);if(!first)continue;
    if(!preservesClearanceDefense({board,stateQueen:options.stateQueen,cleared:clearance.initialCleared,sequence:[]},first,options))continue;
    const freed=chooseNewlyFreedWhiteQueen(first.board,{...options,history:[...history,first.move],stateQueen:first.stateQueen});
    if(freed.ok)return {sequence:[compactMove(first.move),compactMove(freed)],expanded:1};
  }
  return null;
}

function releaseRecord(template,origin,opening,plan,limits){
  return {version:WHITE_QUEEN_RELEASE_VERSION,source:template.source,stateQueenOrigin:origin,
    opening:{kind:opening.kind,from:[...opening.from],to:[...opening.to]},sequence:plan.sequence,cursor:1,
    status:plan.prefixOnly?"supported-prefix":"candidate-line",endpoint:plan.prefixOnly?null:plan.sequence.at(-1),limits,expandedNodes:plan.expanded??0,
    scope:"White rechecks each move on the actual board after Black replies. The separate release audit records tested Black continuations."};
}

// The six moves after Qxt15 are written explicitly in the manuscript's gate
// analysis. Match the actual descending pawn stair instead of figure letters,
// which vary under translation and reflection in the construction templates.
function gatePrefix(board,from,target) {
  const [x,y]=target;
  for(const s of [-1,1]){
    const at=(dx,dy)=>[x+s*dx,y+dy],has=(dx,dy,piece)=>board.get(key(at(dx,dy)))===piece;
    if(!has(0,0,"pawnsB")||!has(0,-1,"pawnsW")||!has(1,-1,"pawnsB")||!has(2,-2,"pawnsB")||!has(2,-3,"pawnsW"))continue;
    return [{from,to:target,piece:"queensW"},{from:target,to:at(1,0),piece:"queensW"},
      {from:at(0,-1),to:target,piece:"pawnsW"},{from:at(1,0),to:at(1,-1),piece:"queensW"},
      {from:at(1,-1),to:at(2,-2),piece:"queensW"},{from:at(2,-2),to:at(1,-1),piece:"queensW"},
      {from:at(2,-3),to:at(2,-2),piece:"pawnsW"}];
  }
  return null;
}

// The author's Figure 14 continuation. The direct file from the first turn
// to the blockade pawn and the longer diagonal are checked on the live board.
const leftBishopReturns=[[[40,55],[39,54],[37,52]]];

// In the left gate, a Black pawn can step onto the queen's return ray.
function jzBishopRejoin(board,options,continuation){
  if(!continuation?.pendingContinuation)return null;
  const opening=continuation.resumeCandidate?.opening?.kind;
  if(opening!=="critical-gate-pawn"||!same(continuation.returnSquare,[37,52]))return null;
  const from=options.stateQueen,clearance=historicalClearance(options.template,options.history??[]).initialCleared;
  for(const route of leftBishopReturns){
    const at=route.findIndex(square=>same(square,from));
    if(at<0)continue;
    for(let i=route.length-1;i>at;i--){
      const to=route[i],victim=board.get(key(to));
      if(victim&&!(same(to,[39,54])&&victim==="pawnsB"))continue;
      const checked=safeMove(board,{from,to,piece:"queensW"},options);
      if(!checked||!preservesClearanceDefense({board,stateQueen:from,sequence:[],cleared:clearance},checked,options))continue;
      const move=compactMove(checked.move);
      if(same(to,continuation.returnSquare))return {move,release:continuation.resumeCandidate};
      return {move,release:{...continuation,sequence:[move],cursor:1,endpoint:null}};
    }
  }
  return null;
}

function dualGateOpenings(board,template,stateQueen,history){
  const blocked=board.get("54,49")==="pawnsB",at=dualGateRoute.findIndex(square=>same(square,stateQueen));
  if(at<0&&!(blocked&&same(stateQueen,[48,55])))return [];
  if(at>=0&&blocked&&!history.some(move=>white(move.piece)&&black(move.captured)&&same(move.to,dualGateRoute[0])))return [];
  const waitingPawn=board.get("55,42")==="pawnsW";
  if(at===dualGateRoute.length-1&&!waitingPawn)return [];
  const remaining=dualGateRoute.slice(at+1);
  const routes=at<2?[remaining.filter(square=>!same(square,[58,46])),remaining]:[remaining];
  const cleared=[...historicalClearance(template,history).initialCleared];
  return routes.map(route=>{
    const prefix=route.map((to,i)=>({from:i?route[i-1]:stateQueen,to,piece:"queensW"}));
    if(waitingPawn)prefix.push({from:[55,42],to:[55,43],piece:"pawnsW"});
    return {kind:"critical-dual-gate",from:prefix[0].from,to:prefix[0].to,prefix,cleared};
  });
}

// Both guard pawns can advance onto rank 55 after a bishop capture. They
// block the ordinary horizontal traversals. Capture the obstructing pawn
// and enter the same side-gate clearance through its diagonal on rank 54.
function jzAdvancedGuardPlan(board,options,continuation,limits){
  const from=options.stateQueen,history=options.history??[];
  if(continuation.opening?.kind!=="unguarded-gate-bishop"||from?.[1]!==55||![40,48,62].includes(from[0])
    ||board.get("54,49")!=="pawnsB"||history.some(m=>m.piece==="queensW"&&m.captured==="pawnsB"&&same(m.to,[54,49])))return null;
  if(![39,63].every(file=>history.some(m=>m.piece==="pawnsB"&&same(m.from,[file,56])&&same(m.to,[file,55]))))return null;
  for(const [file,criticalFile,side] of [[39,37,-1],[63,65,1]]){
    if(from[0]!==48&&Math.abs(from[0]-file)!==1)continue;
    const caught=[file,from[0]===48?55:54],aligned=[file,54],critical=[criticalFile,52];
    if(board.get(key(caught))!=="pawnsB"||board.get(key(critical))!=="pawnsB")continue;
    const path=same(caught,aligned)?[caught,critical]:[caught,aligned,critical];
    const prefix=path.map((to,i)=>({from:i?path[i-1]:from,to,piece:"queensW",captured:i===0||same(to,critical)?"pawnsB":null}));
    const next={from:critical,to:[criticalFile+side,52],piece:"queensW"};
    for(const clearance of recordedSuffixes(options.template.source,next)){
      const opening={kind:"critical-gate-pawn",from,to:critical,prefix,clearance};
      const plan=programmedClearance(board,opening,options,limits);
      if(plan&&!plan.prefixOnly)return {opening,plan};
    }
  }
  return null;
}

function openingDescriptors(board,{template,stateQueen,history=[]}) {
  if(!stateQueen||board.get(key(stateQueen))!=="queensW")return [];
  const source=template.source,list=source==="state_blocks/jz.txt"?dualGateOpenings(board,template,stateQueen,history):[];
  // Figure 27, square 2 forks r23 and x27. On the x27 side White can
  // then take the pawn blocking two White pawns, keeping the first hole on
  // her diagonal. Only the fork target is prescribed.
  // Try the short clearance when those pieces are present, and also offer
  // the single capture for positions where Black has disturbed the file.
  if((source==="transitions/fifty_move_rule_gate.txt"||source==="transitions/fifty_move_rule_gate_start.txt")&&same(stateQueen,[22,26])){
    for(const route of [[[17,21]],[[23,25],[27,29]],[[23,25]]]){
      if(!route.every(to=>board.get(key(to))==="pawnsB"))continue;
      const prefix=route.map((to,i)=>({from:i?route[i-1]:stateQueen,to,piece:"queensW"}));
      if(legalWhiteReleaseMove(board,prefix[0]))list.push({kind:"critical-fork-pawn",from:stateQueen,to:route[0],prefix});
    }
  }
  for(const [square,piece]of board)if(piece==="pawnsB"){
    const to=point(square),prefix=gatePrefix(board,stateQueen,to);
    if(prefix&&legalWhiteReleaseMove(board,prefix[0]))list.push({kind:"critical-gate-pawn",from:stateQueen,to,prefix});
  }
  const pipe=source==="misc/pipe_r_leak.txt"?{one:[19,21],two:[7,21],three:[7,28],pawn:[8,28]}:
    source==="misc/pipe_l_leak.txt"?{one:[11,21],two:[23,21],three:[23,28],pawn:[22,28]}:null;
  if(pipe){
    const route=[pipe.one,pipe.two,pipe.three,pipe.pawn],at=route.findIndex(p=>same(p,stateQueen));
    const remaining=at>=0?route.slice(at+1):route;
    if(remaining.length){
      const prefix=remaining.map((to,index)=>({from:index?remaining[index-1]:stateQueen,to,piece:"queensW"}));
      if(legalWhiteReleaseMove(board,prefix[0])){
        const [file,rank]=pipe.pawn,side=pipe.three[0]-file;
        // On either crossing White steps off the critical file, pushes the
        // pawn into the vacancy and brings out the queen directly below it.
        const clearance=[
          {from:pipe.pawn,to:[file+side,rank-1],piece:"queensW",captured:null},
          {from:[file,rank-1],to:pipe.pawn,piece:"pawnsW",captured:null},
          {from:[file-side,rank-2],to:[file,rank-1],piece:"queensW",captured:null},
        ];
        list.push({kind:"critical-pipe-crossing",from:stateQueen,to:remaining[0],prefix,clearance});
      }
    }
  }
  if(source==="state_blocks/jz.txt")for(const [pawn,turn,blockade]of [[[26,51],[26,61],[27,61]],[[76,51],[76,61],[75,61]]]){
    const occupant=board.get(key(pawn));
    if(occupant&&occupant!=="pawnsB"&&!(occupant==="queensW"&&same(pawn,stateQueen)))continue;
    // The manuscript's side-file route remains available when the critical
    // pawn is already gone: its first move is then quiet. A queen already on
    // the named route continues from there; no capture or missing pawn is
    // invented, and every prefix move still passes the full safety checks.
    const route=[pawn,turn,blockade],at=route.findIndex(square=>same(square,stateQueen)),remaining=at<0?route:route.slice(at+1);
    if(!remaining.length)continue;let from=stateQueen;
    const prefix=remaining.map(to=>{const m={from,to,piece:"queensW"};from=to;return m;});
    if(legalWhiteReleaseMove(board,prefix[0]))list.push({kind:"critical-register-pawn",from:stateQueen,to:remaining[0],prefix});
  }
  if(source==="state_blocks/black_input_gate.txt"){
    // The supplied template translates the manuscript's ag44/ai44/ah44
    // sequence to (35,80), (37,80), (36,80). Capturing the input queen on X
    // may precede the same route when Black fails to retreat from square 9.
    for(const route of [[[35,80],[37,80],[36,80]],[[35,48],[35,80],[37,80],[36,80]]]){
      if(board.get(key(route[0]))!==(route.length===4?"queensB":"pawnsB"))continue;
      let from=stateQueen;const prefix=route.map(to=>{const move={from,to,piece:"queensW"};from=to;return move;});
      if(legalWhiteReleaseMove(board,prefix[0]))list.push({kind:route.length===4?"critical-input-queen":"critical-input-pawn",from:stateQueen,to:route[0],prefix});
    }
    // Resume the same named route at ag44 or ai44. A manually supplied
    // starting position contributes present vacancies, never earlier plies.
    const route=[[35,80],[37,80],[36,80]],at=route.slice(0,2).findIndex(to=>same(to,stateQueen));
    if(at>=0&&route.slice(0,2).every(to=>templateIndex(template).original.get(key(to))==="pawnsB")&&
        (at===0?board.get(key(route[1]))==="pawnsB":!board.has(key(route[0])))&&!board.has(key(route[2]))){
      const prefix=route.slice(at+1).map((to,i)=>({from:route[at+i],to,piece:"queensW"}));
      if(legalWhiteReleaseMove(board,prefix[0]))list.push({kind:"critical-input-pawn",from:stateQueen,to:prefix[0].to,
        cleared:route.slice(0,at+1).map(key),prefix});
    }
  }
  // Other authored components use short blockade-clearing routes. A pawn is
  // considered only when it physically holds back a White pawn or sliding
  // piece; a complete clearance line to a newly available queen move is still
  // required before this opening can be returned to play.
  for(const [square,piece]of board)if(["pawnsB","bishopsB","queensB"].includes(piece)){
    const to=point(square);if(list.some(m=>same(m.to,to)))continue;
    if(piece==="pawnsB"&&!axes.some(([dx,dy])=>white(board.get(key([to[0]+dx,to[1]+dy])))))continue;
    const move={from:stateQueen,to,piece:"queensW"};
    if(legalWhiteReleaseMove(board,move))list.push({kind:piece==="pawnsB"?"blockade-pawn":"critical-black-piece",from:stateQueen,to,prefix:[move]});
  }
  const rank={"critical-dual-gate":-1,"critical-gate-pawn":0,"critical-pipe-crossing":1,"critical-register-pawn":2,"critical-input-queen":2,"critical-input-pawn":2,"critical-fork-pawn":2,"critical-black-piece":3,"blockade-pawn":4};
  return list.sort((a,b)=>rank[a.kind]-rank[b.kind]||
    (a.kind==="critical-dual-gate"&&b.kind===a.kind?a.prefix.length-b.prefix.length:0)||a.to[1]-b.to[1]||a.to[0]-b.to[0]);
}

export function listWhiteReleaseCandidates(board,options={}) {
  if(!options.template)return [];
  return openingDescriptors(board,options).filter(opening=>safeMove(board,opening.prefix[0],options))
    .map(({prefix,...opening})=>({...opening,piece:"queensW",captured:board.get(key(opening.to))??null,prefix}));
}

function bishopArrival(board,from,to,bounds){
  if((from[0]+from[1]-to[0]-to[1])%2)return null;
  let cache=bishopDomains.get(board);if(!cache){cache=new Map();bishopDomains.set(board,cache);}const signature=`${key(from)}>${key(to)}`;
  if(cache.has(signature))return cache.get(signature);
  const fromKey=key(from),queue=[{at:from,path:[]}],seen=new Set([fromKey]);
  for(let index=0;index<queue.length;index++){
    if(index>=64){cache.set(signature,{uncertain:true});return {uncertain:true};}
    const current=queue[index],currentKey=key(current.at);
    const get=s=>s===currentKey?"bishopsB":s===fromKey?undefined:board.get(s),view={get,has:s=>get(s)!==undefined};
    for(const target of finiteMoves(current.at,"bishopsB",view,bounds)){
      const at=point(target),move={from:current.at,to:at,piece:"bishopsB",captured:board.get(target)??null};
      if(same(at,to)){const arrival=new Map(board);arrival.delete(fromKey);arrival.set(target,"bishopsB");
        const result={board:arrival,move,path:current.path};cache.set(signature,result);return result;}
      if(board.has(target)||seen.has(target))continue;seen.add(target);queue.push({at,path:[...current.path,move]});
    }
  }
  cache.set(signature,null);return null;
}

function preservesClearanceDefense(node,next,options){
  if(!node.stateQueen||!next.stateQueen)return true;
  const holes=[...node.cleared].map(point).filter(to=>!black(next.board.get(key(to)))
    &&attacks(node.board,node.stateQueen,"queensB",to)&&!attacks(next.board,next.stateQueen,"queensB",to));
  if(!holes.length)return true;
  const history=[...(options.history??[]),...node.sequence,next.move];
  for(const [square,piece]of blackReleaseOccupants(next.board)){
    const from=point(square);
    for(const to of holes){const target=next.board.get(key(to)),legal=piece==="pawnsB"?
      to[0]===from[0]&&to[1]===from[1]-1&&!target||white(target)&&attacks(next.board,from,piece,to):attacks(next.board,from,piece,to);
      const arrival=legal?boardMove(next.board,from,to):piece==="bishopsB"?bishopArrival(next.board,from,to,boundsOf(options.template)):null;
      if(!arrival)continue;if(arrival.uncertain)return false;
      const arrivalHistory=[...history,...arrival.path??[],arrival.move];
      const danger=whiteReleaseSafety(arrival.board,{...options,history:arrivalHistory,stateQueen:null});
      if(danger.ok)continue;
      // A bishop may sacrifice itself on the exposed clearance square, but
      // that must not give it an unanswered route to an entrance. Check only
      // the newly lost queen guard, not unrelated arbitrary Black replies.
      const policy=releaseCapturePolicy(options);
      const guardian=chooseWhiteCapture(arrival.board,arrival.move,policy,{baseline:options.baseline,actorLocations:options.actorLocations,history:arrivalHistory,excludedOrigins:[options.stateQueenOrigin??options.stateQueen]});
      if(guardian.ok&&same(guardian.to,to)&&safeMove(arrival.board,guardian,{...options,history:arrivalHistory,stateQueen:next.stateQueen},
        {nonStateQueenEndpoint:guardian.piece==="queensW"}))continue;
      if(safeMove(arrival.board,{from:next.stateQueen,to,piece:"queensW"},{...options,history:arrivalHistory,stateQueen:next.stateQueen}))continue;
      return false;
    }
  }
  return true;
}

function clearingMoves(node,base,options,opening) {
  const {board,stateQueen,cleared,moved}=node,bounds=boundsOf(options.template),result=[],queenMoves=[];
  const moveOptions={...options,stateQueen,history:[...(options.history??[]),...node.sequence]};
  const compare=(a,b)=>b.priority-a.priority||a.move.to[1]-b.move.to[1]||a.move.to[0]-b.move.to[0]
    ||a.move.from[1]-b.move.from[1]||a.move.from[0]-b.move.from[0]||a.move.piece.localeCompare(b.move.piece);
  const clearedPoints=[...cleared].map(point);
  const pocket=p=>distance(p,opening.to)<=16||clearedPoints.some(hole=>distance(p,hole)<=4);
  const add=(from,to,piece,priority)=>{const move={from,to,piece};if(!legalWhiteReleaseMove(board,move))return;
    const next=safeMove(board,move,moveOptions,{nonStateQueenEndpoint:piece==="queensW"&&!same(from,stateQueen)});if(next&&(piece==="queensW"||preservesClearanceDefense(node,next,options)))result.push({...next,priority});};
  // An undisplaced actor can only move onto a cleared square. Sliders and
  // pawns must be the nearest occupant on their ray. Knights can jump.
  const eligible=(from,piece)=>white(piece)&&piece!=="kingsW"&&!same(from,stateQueen)
    &&pocket(from)&&!options.stationaryActors?.has(key(from));
  for (const to of clearedPoints) {
    const target=key(to);
    if (!inBounds(to,bounds) || white(board.get(target))) continue;
    const origins=[...nearestReleaseRayPieces(board,to).values()];
    for (const [dx,dy] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]) {
      const from=[to[0]+dx,to[1]+dy];
      if (board.get(key(from))==="knightsW") origins.push({from,piece:"knightsW"});
    }
    for (const {from,piece} of origins) {
      if (!eligible(from,piece)) continue;
      if (piece==="queensW" ? !base.get(target) : moved.has(key(from))) continue;
      // The finite generator clips a slider ray at the fixture boundary.
      if (!inBounds(from,bounds) && !finiteMoves(from,piece,board,bounds).has(target)) continue;
      add(from,to,piece,piece==="queensW"?1000:piece==="pawnsW"?50:20);
    }
  }
  // Already displaced non-queens also have destinations outside those holes.
  for (const square of moved) {
    const from=point(square),piece=board.get(square);
    if (piece==="queensW" || !eligible(from,piece)) continue;
    for (const target of finiteMoves(from,piece,board,bounds)) {
      const to=point(target);
      if (pocket(to)) add(from,to,piece,piece==="pawnsW"?50:20);
    }
  }
  if(result.some(r=>r.move.piece==="queensW"))return result.filter(r=>r.move.piece==="queensW").sort(compare);
  // An actor still on its original square may be holding the queen wall.
  // A pawn that already vacated that square need not march to the end of
  // its file before the state queen steps aside for a waiting defender.
  if(result.length){
    if(!stateQueen||!cleared.has(key(stateQueen))||result.some(next=>!moved.has(key(next.move.from))))return result.sort(compare);
    const square=key(stateQueen),vacated={has:at=>at!==square&&board.has(at),get:at=>at===square?undefined:board.get(at)};
    const waiting=[...nearestReleaseRayPieces(board,stateQueen).values()];
    for(const [dx,dy] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]){
      const from=[stateQueen[0]+dx,stateQueen[1]+dy];
      if(board.get(key(from))==="knightsW")waiting.push({from,piece:"knightsW"});
    }
    if(!waiting.some(({from,piece})=>eligible(from,piece)&&!moved.has(key(from))&&legalWhiteReleaseMove(vacated,{from,to:stateQueen,piece})))return result.sort(compare);
  }
  if(stateQueen){
    for(const target of finiteMoves(stateQueen,"queensW",board,bounds)){
      const to=point(target),victim=board.get(target);if(!pocket(to))continue;
      // Empty repositioning is useful only when it clears an occupied release
      // square or approaches a locally capturable blockade. Canonical prefixes
      // retain their exact manuscript sidesteps before this bounded tail.
      const vacates=cleared.has(key(stateQueen));
      if(!victim&&!vacates)continue;
      const next=safeMove(board,{from:stateQueen,to,piece:"queensW"},moveOptions);if(!next||!preservesClearanceDefense(node,next,options))continue;
      if(victim)result.push({...next,priority:board.get(key([to[0],to[1]-1]))==="pawnsW"?80:35});
      else queenMoves.push({...next,priority:0});
    }
    // Keep distinct queen placements even when they open the same pawn move:
    // their attacks, escape squares and protection of the cleared entrance
    // can differ after Black's next move. Only identical square/opportunity
    // records may share a candidate-search entry.
    const signatures=new Set();
    for(const candidate of queenMoves.sort((a,b)=>distance(a.move.to,opening.to)-distance(b.move.to,opening.to))){
      const available=[];
      for(const clearedSquare of cleared){const to=point(clearedSquare);for(const [dx,dy]of axes){const from=[to[0]+dx,to[1]+dy],piece=candidate.board.get(key(from));
        if(white(piece)&&piece!=="queensW"&&legalWhiteReleaseMove(candidate.board,{from,to,piece}))available.push(`${from}/${to}`);}}
      const opensWhite=available.length>0;
      if(!opensWhite)for(const [square,piece]of candidate.board)if(black(piece)&&distance(point(square),opening.to)<=5&&legalWhiteReleaseMove(candidate.board,{from:candidate.stateQueen,to:point(square),piece:"queensW"}))available.push(square);
      if(!available.length)continue;
      const signature=JSON.stringify([candidate.stateQueen,available.sort()]);if(signatures.has(signature))continue;signatures.add(signature);result.push({...candidate,priority:opensWhite?100:0});
    }
  }
  return result.sort(compare);
}

// Removing a quiet move can change blockers, defenses and even which queen
// occupies an endpoint. Replay the complete alternative on the actual board.
function validClearanceSuffix(start, sequence, options) {
  let node = {...start, cleared: new Set(start.cleared)};
  for (let i = start.sequence.length; i < sequence.length; i++) {
    const move = sequence[i], endpoint = move.piece === "queensW" && !same(move.from, node.stateQueen);
    if (endpoint !== (i === sequence.length - 1) || (node.board.get(key(move.to)) ?? null) !== (move.captured ?? null)) return false;
    const history = [...(options.history ?? []), ...node.sequence];
    if (endpoint && !originalQueenOrigin(move.from, templateIndex(options.template).original, history)) return false;
    const next = safeMove(node.board, move, {...options, stateQueen: node.stateQueen, history,
      checkCandidateInteriors: options.checkCandidateInteriors ?? options.checkInteriorTargets}, {nonStateQueenEndpoint: endpoint});
    if (!next || !endpoint && !preservesClearanceDefense(node, next, options)) return false;
    if (move.captured) node.cleared.add(key(move.to));
    if (move.piece !== "queensW") node.cleared.add(key(move.from));
    node = {...node, ...next, sequence: [...node.sequence, move]};
  }
  return true;
}

function withoutQuietMove(sequence, index, {keepNextDestination = false} = {}) {
  const move = sequence[index], trial = sequence.slice();
  // If this queen moves again before the endpoint, she must reach that
  // destination from her current square. An unneeded round trip can vanish
  // entirely in a generic tail. A named next destination stays in the route.
  if (move.piece === "queensW") {
    const next = sequence.findIndex((step, i) => i > index && i < sequence.length - 1 && step.piece === "queensW");
    if (next >= 0) {
      const onward = sequence[next];
      if (!same(onward.from, move.to)) return null;
      if (same(move.from, onward.to)) {
        if (keepNextDestination || onward.captured) return null;
        trial.splice(next, 1);
      } else {
        const dx = Math.abs(move.from[0] - onward.to[0]), dy = Math.abs(move.from[1] - onward.to[1]);
        if (dx && dy && dx !== dy) return null;
        trial[next] = {...onward, from: move.from};
      }
    }
  } else {
    let at = move.to;
    for (let i = index + 1; i < trial.length - 1; i++) {
      const next = trial[i];
      if (!same(next.from, at)) continue;
      if (next.piece !== move.piece || next.captured) break;
      at = next.to;
      trial.splice(i--, 1);
    }
  }
  trial.splice(index, 1);
  return trial;
}

function shortenClearanceRun(start, sequence, options) {
  // Work back from the released queen. Removing a later pawn push or
  // changing a queen's later route can make an earlier move unnecessary.
  // The opening in start.sequence is already fixed, including its pawns.
  const prefix = start.sequence.length;
  for (let i = sequence.length - 2; i >= prefix; i--) {
    if (sequence[i].captured) continue;
    const trial = withoutQuietMove(sequence, i);
    if (trial && validClearanceSuffix(start, trial, options)) {
      sequence = trial;
      i = sequence.length - 1;
    }
  }
  return sequence;
}

// Capturing the sacrificed gate bishop is prescribed. Returning to its
// attacker's previous square is useful only if the remaining route needs it.
// All subsequent named destinations and captures stay in the same order.
function skipBishopReturn(board, options, back, remaining) {
  if (!remaining.length) return null;
  const start = {board, stateQueen: options.stateQueen, sequence: [], cleared: historicalClearance(options.template, options.history ?? []).initialCleared};
  // Removing the gate bishop from the JZ shortcut clears the file that
  // forced the saved detour via (58,46). Check the direct remaining line.
  if (options.template.source==="state_blocks/jz.txt" && same(back.to,[55,49]) &&
      back.from[0]===55 && back.from[1]>43 && back.from[1]<49 && !remaining[0].captured &&
      same(remaining[0].from,back.to) && same(remaining[0].to,[58,46]) && same(remaining[1]?.to,[55,43])) {
    const direct=[{...remaining[1],from:back.from},...remaining.slice(2)];
    if(validClearanceSuffix(start,direct,options))return direct;
  }
  const sequence = withoutQuietMove([back, ...remaining], 0, {keepNextDestination: true});
  if (!sequence) return null;
  return validClearanceSuffix(start, sequence, options) ? sequence : null;
}

// A saved version-1 bishop detour starts with the actual capture and its
// proposed return. Recognize only that cursor, keeping the quiet steps of a
// named staircase intact. No extra state needs to be stored in the session.
export function pendingGateBishopReturn(release) {
  if (release?.cursor !== 1 || !release.endpoint || !release.bishopDetour && release.opening?.kind !== "unguarded-gate-bishop") return false;
  const [capture, back] = release.sequence ?? [];
  return capture?.piece === "queensW" && capture.captured === "bishopsB" && back?.piece === "queensW" && !back.captured &&
    same(capture.to, back.from) && same(capture.from, back.to);
}


// Only the departing White piece's origin can newly unblock a queen during
// a candidate White move. Check all neighboring original wall queens, even
// when the vacated square was never entered in this opening's clearance set.
function queenOpenedBy(before,next,sequence,options){
  const to=next.move.from,original=templateIndex(options.template).original;
  for(const [dx,dy] of axes){
    const from=[to[0]+dx,to[1]+dy],square=key(from);
    if(original.get(square)!=="queensW"||next.board.get(square)!=="queensW"||same(from,next.stateQueen))continue;
    if(!axes.every(([x,y])=>white(before.get(key([from[0]+x,from[1]+y])))))continue;
    const history=[...(options.history??[]),...sequence];
    if(!originalQueenOrigin(from,original,history))continue;
    const freed=safeMove(next.board,{from,to,piece:"queensW"},{...options,history,stateQueen:next.stateQueen},{nonStateQueenEndpoint:true});
    if(freed)return compactMove(freed.move);
  }
  return null;
}

// Match fixed physical moves to current occupancy. The sparse overlay only
// ranks applicable sequences. Recheck safety at every actual White turn.
function programmedClearance(board,opening,options,limits){
  const first=opening.prefix[0];
  if(!first){
    const freed=chooseNewlyFreedWhiteQueen(board,options);
    if(freed.ok)return {sequence:[compactMove(freed)]};
    if(limits.maxWhiteMoves<2)return null;
    if(!options.stateQueen){
      const [sequence]=recordedRecoveries(options.template.source,null);
      if(sequence&&validClearanceSuffix({board,stateQueen:null,sequence:[],cleared:options.initialCleared??[]},sequence,options))return {sequence,expanded:0};
    }
    const short=shortGuardianClearancePlan(board,options);if(short)return short;
    // Both hands of the diagonal turn and merger have a three-pawn file at
    // the critical square. The bishop detour can open it immediately.
    const diagonal=/^transitions\/diagonal_(?:turn|merger)_([lr])\.txt$/.exec(options.template.source);
    if(diagonal&&opening.kind==="unguarded-gate-bishop"){
      const x=diagonal[1]==="r"?24:20,from=[x,9],to=[x,10];
      if(options.initialCleared?.has(key(to))&&!board.has(key(to))&&!options.stationaryActors?.has(key(from))){
        const plan=programmedClearance(board,{kind:"vacated-file",prefix:[{from,to,piece:"pawnsW"}]},options,limits);
        if(plan&&!plan.prefixOnly)return plan;
      }
    }
    return null;
  }
  const named=opening.kind.startsWith("critical-")&&opening.kind!=="critical-black-piece";
  const sequences=recordedSuffixes(options.template.source,first);
  if(opening.kind==="critical-input-queen"){
    // Taking the register queen on X precedes the existing BLACK-input
    // pawn route. Rejoin that route after the state queen reaches (35,80).
    const onward=opening.prefix[2];
    for(const suffix of recordedSuffixes(options.template.source,onward))sequences.push([...opening.prefix.slice(0,2),...suffix]);
  }
  if(named)sequences.push(opening.clearance ? [...opening.prefix,...opening.clearance] : opening.prefix);
  let best=null;
  for(const candidate of sequences){
    const changes=new Map(),view={get:square=>changes.has(square)?changes.get(square):board.get(square),
      has:square=>Boolean(view.get(square)),*[Symbol.iterator](){
        for(const entry of board)if(!changes.has(entry[0]))yield entry;
        for(const entry of changes)if(entry[1])yield entry;
      }};
    const sequence=[];
    let queen=options.stateQueen,endpoint=false;
    for(const move of candidate){
      const from=key(move.from),to=key(move.to),victim=view.get(to)??null;
      if(sequence.length>=limits.maxWhiteMoves||view.get(from)!==move.piece||
        move.captured!==undefined&&move.captured!==victim||!legalWhiteReleaseMove(view,move))break;
      const isState=move.piece==="queensW"&&same(queen,move.from);
      endpoint=move.piece==="queensW"&&!isState;
      sequence.push(compactMove({...move,captured:victim}));
      changes.set(from,null);changes.set(to,move.piece);
      if(isState)queen=move.to;
      if(endpoint)break;
    }
    if(!sequence.length)continue;
    // Honour the prescribed JZ waypoints when choosing between its direct
    // file and the diagonal detour. A later blockage still permits a prefix.
    if(named&&opening.prefix.some((move,i)=>i<sequence.length&&!same(move.to,sequence[i].to)))continue;
    if(!best||endpoint&&!best.endpoint||endpoint===best.endpoint&&
      (endpoint?sequence.length<best.sequence.length:sequence.length>best.sequence.length))best={sequence,endpoint};
  }
  if(!best)return null;
  const next=safeMove(board,best.sequence[0],options);
  if(!next)return null;
  const cleared=historicalClearance(options.template,options.history??[]).initialCleared;
  if(!preservesClearanceDefense({board,stateQueen:options.stateQueen,sequence:[],cleared},next,options))return null;
  return {sequence:best.sequence,expanded:0,prefixOnly:!best.endpoint};
}

function clearancePlan(board,opening,options,limits) {
  if(options.fixedRoutes)return programmedClearance(board,opening,options,limits);
  const base=options.clearanceBase??board;let node={board,stateQueen:options.stateQueen,sequence:[],
    cleared:new Set([...(options.initialCleared??[]),...(opening.cleared??[])]),moved:new Set(options.initialMoved??[])};
  for(const move of opening.prefix){
    const result=safeMove(node.board,move,{...options,stateQueen:node.stateQueen,history:[...(options.history??[]),...node.sequence]});if(!result)return null;
    if((opening.kind==="critical-fork-pawn"||opening.kind==="critical-dual-gate")&&!preservesClearanceDefense(node,result,options))return null;
    const freed=queenOpenedBy(node.board,result,[...node.sequence,result.move],options);
    if(freed&&node.sequence.length+2<=limits.maxWhiteMoves)return {sequence:[...node.sequence,compactMove(result.move),freed],expanded:0};
    node={...node,...result,sequence:[...node.sequence,compactMove(result.move)]};
    if(result.move.captured)node.cleared.add(key(move.to));
    if(move.piece!=="queensW"){node.cleared.add(key(move.from));node.moved.delete(key(move.from));node.moved.add(key(move.to));}
  }
  // Different interior approach squares can lead to the *same* position after
  // an authored capture/staircase. Cache only that exact resulting position,
  // including clearance eligibility and the original occupancy of every hole.
  // This shares the expensive suffix without identifying distinct positions
  // before the capture or treating different Black replies as equivalent.
  let suffixes,suffixKey;
  if(!options.baseline&&!options.actorLocations&&!options.checkCandidateInteriors){
    suffixes=suffixCaches.get(options.template);if(!suffixes){suffixes=new Map();suffixCaches.set(options.template,suffixes);}
    if(options.policy&&!capturePolicyIds.has(options.policy))capturePolicyIds.set(options.policy,nextCapturePolicyId++);
    const guardianHistory=[...(options.history??[]),...node.sequence].map(compactMove);
    suffixKey=JSON.stringify([[...node.board].sort(([a],[b])=>a.localeCompare(b)),node.stateQueen,
      [...node.cleared].sort().map(square=>[square,base.get(square)??null]),[...node.moved].sort(),
      [...options.stationaryActors??[]].sort(),opening.to,limits.maxNodes,limits.maxWhiteMoves-node.sequence.length,
      regionId(options.regions??regionsFor(options.template)),options.stateQueenOrigin,options.policy?capturePolicyIds.get(options.policy):0,guardianHistory]);
    if(suffixes.has(suffixKey)){const saved=suffixes.get(suffixKey);return saved?{sequence:[...node.sequence,...saved.map(compactMove)],expanded:0,cacheHit:true}:null;}
  }
  const rememberSuffix=value=>{if(!suffixes)return;suffixes.set(suffixKey,value);if(suffixes.size>16)suffixes.delete(suffixes.keys().next().value);};
  const prefixLength=node.sequence.length;
  let initialDifferences;
  const queue=[node],seen=new Map();let expanded=0;
  while(queue.length&&expanded<limits.maxNodes){
    const current=queue.shift();expanded++;
    if(current.sequence.length>=limits.maxWhiteMoves)continue;
    for(const next of clearingMoves(current,base,options,opening)){
      const sequence=[...current.sequence,compactMove(next.move)];
      const endpoint=next.move.piece==="queensW"&&!same(next.move.from,current.stateQueen);
      const freed=!endpoint&&sequence.length<limits.maxWhiteMoves&&queenOpenedBy(current.board,next,sequence,options);
      if(endpoint||freed){
        const shortest=shortenClearanceRun(node,freed?[...sequence,freed]:sequence,options);
        rememberSuffix(shortest.slice(prefixLength).map(compactMove));return {sequence:shortest,expanded};
      }
      const cleared=new Set(current.cleared),moved=new Set(current.moved);
      if(next.move.captured)cleared.add(key(next.move.to));
      if(!same(next.move.from,current.stateQueen)){cleared.add(key(next.move.from));moved.delete(key(next.move.from));moved.add(key(next.move.to));}
      // The speculative sequence changes only origins and destinations.
      // Include pre-existing setup/history edits when the clearance base is
      // the original template, so identical keys retain their old meaning.
      if(!initialDifferences){
        initialDifferences=new Set();
        if(board!==base){
          for(const [square,piece] of board)if(base.get(square)!==piece)initialDifferences.add(square);
          for(const square of base.keys())if(!board.has(square))initialDifferences.add(square);
        }
      }
      const touched=new Set(initialDifferences),changes=[],removed=[];
      for(const move of sequence){touched.add(key(move.from));touched.add(key(move.to));}
      for(const square of touched){
        if(next.board.has(square)){
          const piece=next.board.get(square);if(base.get(square)!==piece)changes.push([square,piece]);
        }else if(base.has(square))removed.push(square);
      }
      changes.sort(([a],[b])=>a.localeCompare(b));removed.sort();
      // Moved-piece eligibility changes subsequent clearance moves. Retain it
      // in the transposition key, as well as occupancy, the state queen and
      // cleared squares. A longer visit must never prune a shorter one.
      const signature=JSON.stringify([changes,removed,next.stateQueen,[...cleared].sort(),[...moved].sort(),plannedActorDeltas(board,sequence)]);
      if((seen.get(signature)??Infinity)<=sequence.length)continue;seen.set(signature,sequence.length);
      queue.push({...next,sequence,cleared,moved});
    }
    // Reach the requested queen endpoint as early as possible. Extra pawn
    // captures are not progress when a shorter clearance is already available:
    // every unnecessary White move gives the mobile gate bishop another turn.
    queue.sort((a,b)=>a.sequence.length-b.sequence.length||(b.moved.size*4+b.cleared.size-a.moved.size*4-a.cleared.size));
  }
  rememberSuffix(null);
  return null;
}

function historicalClearance(template,history){
  const initialCleared=new Set(),initialMoved=new Set();
  for(const move of history)if(white(move.piece)){
    // The critical blockade remains cleared even if a bishop detour interrupts
    // the script before the first waiting White pawn has had time to move.
    if(black(move.captured)&&Array.isArray(move.to))initialCleared.add(key(move.to));
    if(move.piece!=="queensW"&&Array.isArray(move.from)&&Array.isArray(move.to)){
      initialCleared.add(key(move.from));initialMoved.delete(key(move.from));initialMoved.add(key(move.to));
    }
  }
  return {initialCleared,initialMoved,clearanceBase:templateIndex(template).original};
}

function releaseCapturePolicy(options){
  if(options.policy)return options.policy;
  const index=templateIndex(options.template),origin=options.stateQueenOrigin??options.stateQueen,originKey=key(origin);
  index.capturePolicies??=new Map();let policy=index.capturePolicies.get(originKey);
  if(!policy){
    const declared=options.template.stateQueenOrigins;
    const matches=Array.isArray(declared)&&declared.length===1&&Array.isArray(declared[0])&&declared[0].length===2
      &&Array.isArray(origin)&&origin.length===2&&same(declared[0],origin);
    policy=matches?cachedWhiteCapturePolicy(options.template):compileWhiteCapturePolicy({...options.template,stateQueenOrigins:[origin]});
    index.capturePolicies.set(originKey,policy);
    if(index.capturePolicies.size>8)index.capturePolicies.delete(index.capturePolicies.keys().next().value);}
  return policy;
}

// Some authored threats (notably BLACK's square 9) deliberately offer the
// state queen: every immediate capture is met by a prescribed guardian and a
// release of another queen. Verify each actual local attacker separately.
// These capture-response witnesses do not certify later arbitrary Black play.
function defendedAuthoredMove(board,move,options,limits){
  const {template,stateQueen,stateQueenOrigin,history=[]}=options;
  if(move?.piece!=="queensW"||!same(move.from,stateQueen)||!legalWhiteReleaseMove(board,move))return null;
  if(whiteCaptureViolation(board,move,options.policy,options))return null;
  const authored=localWhiteMainLineMove(template,stateQueen,board);
  if(!authored||!same(authored.to,move.to))return null;
  if(!checkReleaseMove(board,move,{stateQueen,baseline:options.baseline??invariantsFor(template),history,actorLocations:options.actorLocations}).ok)return null;
  const first=boardMove(board,move.from,move.to),safety=whiteReleaseSafety(first.board,{...options,history:[...history,first.move],stateQueen:move.to});
  if(safety.ok||safety.violations.some(v=>v.kind!=="state-queen-capturable"))return null;
  const policy=options.policy??compileWhiteCapturePolicy({...template,stateQueenOrigins:stateQueenOrigin?[stateQueenOrigin]:[]});
  const original=templateIndex(template).original,opening={kind:"defended-authored-move",from:move.from,to:move.to,prefix:[]},branches=[];
  const afterWhite=[...history,first.move];
  for(const attacker of safety.violations){
    const captured=boardMove(first.board,attacker.from,move.to),capture=compactMove(captured.move);
    if(capture.piece!==attacker.piece||capture.captured!=="queensW")return null;
    const afterCapture=[...afterWhite,captured.move];
    const recapture=chooseWhiteCapture(captured.board,captured.move,policy,{baseline:options.baseline,actorLocations:options.actorLocations,history:afterCapture,excludedOrigins:stateQueenOrigin?[stateQueenOrigin]:[]});
    if(!recapture.ok||!same(recapture.to,move.to)||recapture.captured!==capture.piece||!legalWhiteReleaseMove(captured.board,recapture))return null;
    const guarded=safeMove(captured.board,recapture,{...options,history:afterCapture,stateQueen:null},{nonStateQueenEndpoint:recapture.piece==="queensW"});if(!guarded)return null;
    const afterRecapture=[...afterCapture,guarded.move];let continuation=[],endpoint,actorOrigin;
    if(recapture.piece==="queensW"){
      actorOrigin=originalQueenOrigin(recapture.from,original,afterCapture);endpoint=compactMove(guarded.move);
    }else{
      const plan=clearancePlan(guarded.board,opening,{...options,history:afterRecapture,stateQueen:null,...historicalClearance(template,afterRecapture)},limits);
      if(!plan)return null;
      continuation=plan.sequence.map(compactMove);endpoint=continuation.at(-1);
      if(endpoint?.piece!=="queensW")return null;
      actorOrigin=originalQueenOrigin(endpoint.from,original,[...afterRecapture,...continuation.slice(0,-1)]);
    }
    if(!actorOrigin||same(actorOrigin,stateQueenOrigin))return null;
    branches.push({capture,recapture:{...compactMove(guarded.move),actorOrigin:[...recapture.actorOrigin]},continuation,
      endpoint:{...endpoint,actorOrigin:[...actorOrigin]}});
  }
  return {version:1,source:template.source,move:compactMove(first.move),branches,
    scope:"Verified immediate attacker captures, prescribed White recaptures, and executable White continuations to the first non-state queen. Later Black responses require the separate bounded audit."};
}

let instructionProjection=null;
function projectedInstructionSuccessors(source) {
  if(instructionProjection)return instructionProjection.get(source)??[];
  instructionProjection=new Map();
  // Project the existing instruction graphs onto their component-local
  // coordinates. Disjoint descriptor offsets identify ownership only: no
  // hypothetical joined board, register move or chess pass is constructed.
  const templates=Object.entries(authoredDeviationGeometry).map(([source,{size}])=>({source,width:size[0],height:size[1],pieces:[]}));
  const specs=[["increment","inc",null],["jump if zero & decrement","jzdec","state_blocks/jz.txt"],
    ["readblack","black_input","state_blocks/black_input_gate.txt"],["halt","halt",null]],states=[],parts=[],components=[];
  for(const [state,[kind,stem,core]]of specs.entries()){
    states.push([state,0,0,0,0,0,[kind,0,[0,0]]]);
    for(const source of [`state_caps/${stem}_state_top.txt`,`misc/${stem}_state_middle.txt`,`state_caps/${stem}_state_bottom.txt`,
      ...(core?[core]:[]),...(kind!=="halt"?["state_blocks/gate_bottom_to_top.txt"]:[])]){
      const index=templates.findIndex(t=>t.source===source);if(index<0)continue;
      const part={source,index,x:0,y:-1000*parts.length,state};parts.push(part);components.push([index,part.x,part.y,[state]]);
    }
  }
  for(const instance of instructionLines({states,overview:{components}},templates)){
    const local=parts.filter(p=>p.state===instance.state[0]);
    const owner=p=>p&&local.find(part=>p[0]>=part.x&&p[0]<part.x+templates[part.index].width&&p[1]>=part.y&&p[1]<part.y+templates[part.index].height);
    for(const node of Object.values(instance.line.nodes))for(const edge of node.edges??[]){
      if(edge.actor!=="stateQueen"||typeof edge.to!=="string")continue;
      const world=instance.square(edge.to),part=owner(world);if(!part)continue;
      const from=[world[0]-part.x,world[1]-part.y],entries=instructionProjection.get(part.source)??[];
      instructionProjection.set(part.source,entries);
      const pending=[edge.next],seen=new Set();while(pending.length){
        const name=pending.shift();if(seen.has(name))continue;seen.add(name);
        const following=instance.line.nodes[name]?.edges??[];
        if(!following.length)entries.push({from,to:null,nextComponent:null,line:instance.line.id,complete:true});
        for(const next of following){
          if(next.actor!=="stateQueen"){pending.push(next.next);continue;}
          if(typeof next.to!=="string")continue;
          const destination=instance.square(next.to),nextPart=owner(destination);if(!nextPart)continue;
          entries.push({from,to:[destination[0]-nextPart.x,destination[1]-nextPart.y],nextComponent:nextPart.source,line:instance.line.id});
        }
      }
    }
  }
  return instructionProjection.get(source)??[];
}

export function localWhiteMainLineChoices(template,stateQueen,board) {
  if(!stateQueen)return [];const candidates=new Map();
  for(const binding of componentLineBindings.filter(b=>b.source===template.source)){
    const at=name=>binding.line.squares[name]?.map((n,i)=>n+binding.offset[i]);
    // START already contains the state queen at its authored initial square;
    // no preceding state-queen edge exists from which to discover its first move.
    if(same(at(binding.line.initialQueenSquare),stateQueen))for(const edge of binding.line.nodes[binding.line.start]?.edges??[]){
      if(edge.actor!=="stateQueen")continue;const to=at(edge.to),move={from:stateQueen,to,piece:"queensW"};
      if(to&&legalWhiteReleaseMove(board,move))candidates.set(key(to),{...move,captured:board.get(key(to))??null});
    }
    for(const node of Object.values(binding.line.nodes))for(const edge of node.edges??[]){
      if(edge.actor!=="stateQueen"||!same(at(edge.to),stateQueen))continue;
      const queue=[edge.next],seen=new Set();while(queue.length){const name=queue.shift();if(seen.has(name))continue;seen.add(name);
        for(const following of binding.line.nodes[name]?.edges??[]){
          if(following.actor==="stateQueen"){
            const to=at(following.to),move={from:stateQueen,to,piece:"queensW"};if(to&&legalWhiteReleaseMove(board,move))candidates.set(key(to),{...move,captured:board.get(key(to))??null,
              ...(following.branch?{branch:following.branch,label:following.text,line:binding.line.id}:{})});
          }else queue.push(following.next);
        }
      }
    }
  }
  for(const entry of projectedInstructionSuccessors(template.source))if(same(entry.from,stateQueen)&&entry.nextComponent===template.source){
    const move={from:stateQueen,to:entry.to,piece:"queensW"};
    if(legalWhiteReleaseMove(board,move))candidates.set(key(entry.to),{...move,captured:board.get(key(entry.to))??null});
  }
  return [...candidates.values()];
}

export function localWhiteMainLineMove(template,stateQueen,board,{branch=null}={}) {
  const choices=localWhiteMainLineChoices(template,stateQueen,board).filter(move=>!branch||move.branch===branch);
  return choices.length===1?compactMove(choices[0]):null;
}

export function localWhiteExitContext(template,stateQueen,board) {
  if(!stateQueen)return null;
  const departures=projectedInstructionSuccessors(template.source).filter(entry=>same(entry.from,stateQueen)&&entry.nextComponent!==template.source);
  for(const binding of componentLineBindings.filter(b=>b.source===template.source)){
    const at=name=>binding.line.squares[name]?.map((n,i)=>n+binding.offset[i]);
    for(const node of Object.values(binding.line.nodes))for(const edge of node.edges??[]){
      if(edge.actor!=="stateQueen"||!same(at(edge.to),stateQueen))continue;
      const pending=[edge.next],seen=new Set();while(pending.length){const name=pending.shift();if(seen.has(name))continue;seen.add(name);
        const following=binding.line.nodes[name]?.edges??[];
        if(!following.length)departures.push({from:stateQueen,nextComponent:null,line:binding.line.id,complete:true});
        for(const next of following)if(next.actor!=="stateQueen")pending.push(next.next);
      }
    }
  }
  if(!departures.length)return null;
  const exits=(authoredDeviationGeometry[template.source]?.ports??[]).filter(([, , , ,role])=>role==="pathExit")
    .filter(([x,y])=>same(stateQueen,[x,y])||legalWhiteReleaseMove(board,{from:stateQueen,to:[x,y],piece:"queensW"}))
    .map(([x,y,dx,dy])=>({square:[x,y],direction:[dx,dy]}));
  if(!exits.length)return null;
  return {kind:"adjoining-component-required",source:template.source,stateQueen:[...stateQueen],exits,
    nextComponents:[...new Set(departures.map(entry=>entry.nextComponent).filter(Boolean))],lines:[...new Set(departures.map(entry=>entry.line))]};
}

// These two components have a checked release on the
// incoming side of the captured pawn. The generic equal-length choice on
// the other side lets the gate bishop attack the state queen during clearance.
// Keep this preference limited to the exact offered sidestep; every move in
// its remaining candidate is checked again before changing White's choice.
export function chooseWhiteQueenRelease(board,options={}) {
  const origin=options.stateQueenOrigin??options.continuation?.stateQueenOrigin??options.stateQueen;
  const progress=jzDualGateProgress(options.template,options.history??[],origin);
  const reply=checkedWhiteQueenRelease(board,progress?{...options,stateQueenOrigin:origin,jzProgress:progress}:options);
  const marked=progress?{...reply,jzDualGateCommitted:true}:reply;
  return options.fixedRoutes&&reply.release?{...marked,release:{...reply.release,fixedRoute:true}}:marked;
}

function checkedWhiteQueenRelease(board,options) {
  const terminal=chooseWhiteKingCapture(board,{history:options.history??[],stateQueenOrigins:[options.stateQueenOrigin??options.continuation?.stateQueenOrigin??options.stateQueen].filter(Boolean)});
  if(terminal)return terminal;
  // Every candidate starts at this same setup. Reconstruct the original
  // actor locations once while still replaying each candidate's moves and
  // checking its actual occupancy. Leave explicit actor and exemption
  // assignments alone, including callers that supply a joined baseline.
  if(options.history?.length>=512&&!options.actorLocations&&options.template?.pieces&&board?.get){
    const baseline=options.baseline??invariantsFor(options.template);
    const setupLocations=releaseHistoryLocations(board,options.history,baseline);
    options={...options,setupLocations};
  }
  const context=options.checkInteriorTargets!==undefined||options.interiorSetup===null||!options.template?.pieces?options:
    {...options,regions:options.regions??regionsFor(options.template),baseline:options.baseline??invariantsFor(options.template)};
  const targets=whiteReleaseInteriorTargets(context,board);
  const selected=selectWhiteQueenRelease(board,{...options,checkInteriorTargets:targets});
  if(!selected.ok||selected.captured==="kingsB")return selected;
  if(!targets)return selected;
  const crossing=reply=>{
    const after=boardMove(board,reply.from,reply.to);
    return targets(after.board,[...(options.history??[]),{...after.move,side:"W"}]);
  };
  const violations=crossing(selected);
  if(!violations.length)return selected;
  // A quiet candidate gives way to another checked route. Preserve any
  // independently mandatory capture obligation when the move is rejected.
  if(!selected.authoredCaptureException&&!selected.exposedQueenPriority){
    const alternative=selectWhiteQueenRelease(board,{...options,checkCandidateInteriors:targets});
    if(alternative.ok&&!crossing(alternative).length)return alternative;
    if(!alternative.ok&&alternative.status==="inconclusive")return {...alternative,guardianCaptureRejected:true};
  }
  return fail("The proposed White move would let a local Black piece enter another original interior. No safe release response was found.",{
    status:"unsafe-guardian-capture",guardianCaptureRejected:true,analysis:{stage:"white-response-confinement",
      rejectedCandidate:compactMove(selected),candidatePlayed:false,violations}});
}

function selectWhiteQueenRelease(board,options){
  const reply=chooseWhiteQueenReleaseCandidate(board,options),source=options.template?.source;
  const unsafe=reply.ok&&whiteCaptureViolation(board,reply,options.policy,options);
  if(unsafe)return rejectedWhiteCapture(unsafe,compactMove(reply));
  if(source!=="transitions/diagonal_turn_r.txt"&&source!=="transitions/diagonal_merger_r.txt")return reply;
  const release=reply.release,index=release?.cursor-1;
  const current=options.stateQueen===undefined?tracked(release?.stateQueenOrigin,"queensW",options.history??[]):options.stateQueen;
  if(!reply.ok||reply.piece!=="queensW"||reply.captured||!same(reply.from,current)||!same(reply.from,[24,10])||!same(reply.to,[22,12])
    ||!release?.endpoint||release.source!==source||release.version!==WHITE_QUEEN_RELEASE_VERSION
    ||!Number.isInteger(index)||index<0||index>=release.sequence.length||board.has("26,12"))return reply;
  const offered=release.sequence[index];
  if(!same(offered.from,reply.from)||!same(offered.to,reply.to)||offered.piece!=="queensW")return reply;
  const preferred={...offered,to:[26,12],captured:null},sequence=release.sequence.map((move,i)=>i===index?preferred:move);
  const normalized={...options,stateQueen:reply.from,stateQueenOrigin:release.stateQueenOrigin,
    history:options.history??[],regions:options.regions??regionsFor(options.template)};
  let trial=board,stateQueen=reply.from;const prefix=[],cleared=historicalClearance(options.template,normalized.history).initialCleared;
  for(const [offset,move]of sequence.slice(index).entries()){
    const endpoint=move.piece==="queensW"&&!same(move.from,stateQueen);
    if(endpoint!==(index+offset===sequence.length-1))return reply;
    const next=safeMove(trial,move,{...normalized,stateQueen,history:[...normalized.history,...prefix]},{nonStateQueenEndpoint:endpoint});
    if(!next||!endpoint&&!preservesClearanceDefense({board:trial,stateQueen,cleared,sequence:prefix},next,normalized))return reply;
    trial=next.board;stateQueen=next.stateQueen;prefix.push(compactMove(next.move));
    if(next.move.captured)cleared.add(key(next.move.to));if(move.piece!=="queensW")cleared.add(key(move.from));
  }
  const endpoint=sequence.at(-1);
  if(!same(endpoint.from,release.endpoint.from)||!same(endpoint.to,release.endpoint.to))return reply;
  return {...reply,to:[26,12],captured:null,release:{...release,sequence,diagonalSidestep:true},
    reason:"Keep the cleared pawn square guarded from the incoming diagonal, then continue the validated queen-release suffix."};
}

// Keep the opened file and its original wall when Black interferes with the
// ordinary gate sequence. Validate the remainder against the actual board.
function recoverGateFile(board,options,continuation) {
  const queen=options.stateQueen,history=options.history??[],last=history.at(-1);
  const detour=continuation.pendingContinuation&&continuation.bishopDetour;
  const plan=detour?continuation.resumeCandidate:continuation;
  if(!queen||!plan?.endpoint)return null;
  const [sidestep,...wall]=plan.sequence.slice(plan.cursor);
  if(!sidestep)return null;
  const checked=sequence=>{
    const start={board,stateQueen:queen,sequence:[],cleared:historicalClearance(options.template,history).initialCleared};
    if(sequence.length>options.limits.maxWhiteMoves||!validClearanceSuffix(start,sequence,options))return null;
    return {...plan,sequence,cursor:1,endpoint:sequence.at(-1)};
  };

  // A later register can follow the first queen into the cleared file.
  // Take an attacking register only with a checked route back to the same
  // wall queen. Keep the next waypoint, including when the capture reaches
  // that waypoint itself. Original construction queens are separate actors.
  if(!detour){
    const {original,coordinates}=templateIndex(options.template);
    for(const {from:to,piece} of nearestReleaseRayPieces(board,queen,coordinates).values()){
      if(piece!=="queensB"||originalQueenOrigin(to,original,history,piece))continue;
      const capture={from:queen,to,piece:"queensW",captured:piece};
      const back={from:to,to:queen,piece:"queensW",captured:null};
      const returning=[back,sidestep,...wall];
      const direct=sidestep.piece==="queensW"&&same(sidestep.from,queen)&&same(sidestep.to,to)
        ?wall:withoutQuietMove(returning,0,{keepNextDestination:true});
      const route=direct&&checked([capture,...direct])||checked([capture,...returning]);
      if(route)return route;
    }
  }
  if(sidestep.piece!=="queensW"||!["blockade-pawn","critical-gate-pawn","critical-fork-pawn"].includes(plan.opening?.kind))return null;

  // A guardian recapture can vacate the very square from which a Black
  // pawn guards the next named capture. Remove that advanced defender
  // only if the queen can then take the same target and the *entire*
  // original clearance still works, including the native queen's move.
  if(sidestep.captured){
    if(detour || !same(queen,sidestep.from) || sidestep.captured!=="pawnsB")return null;
    const [x,y]=sidestep.to;
    for(const dx of [-1,1]){
      const to=[x+dx,y+1];
      if(board.get(key(to))!=="pawnsB" || !history.some(m=>m.piece==="pawnsB"&&same(m.to,to)))continue;
      const capture={from:queen,to,piece:"queensW",captured:"pawnsB"};
      const route=checked([capture,{...sidestep,from:to},...wall]);
      if(route)return route;
    }
    return null;
  }
  const returnTarget=detour&&same(sidestep.from,continuation.returnSquare)?sidestep.from:
    continuation.bishopDetour&&same(sidestep.from,queen)?sidestep.to:null;
  if(returnTarget&&last?.piece==="pawnsB"){
    const [x,y]=queen,[tx,ty]=returnTarget,length=distance(queen,returnTarget),n=distance(queen,last.to);
    if(!n||n>=length||!same(last.to,[x+n*(tx-x)/length,y+n*(ty-y)/length]))return null;
    const capture={from:queen,to:last.to,piece:"queensW",captured:"pawnsB"};
    // The queen already vacated the file. Remove the interposed pawn and
    // resume with the next named pawn, or with the wall itself.
    const target=wall.findIndex(move=>move.piece==="queensW"&&move.captured==="pawnsB");
    if(target<0&&wall[0]?.piece==="pawnsW"){
      const direct=checked(wall);if(direct)return direct;
    }
    return target<0?checked([capture,...wall]):checked([capture,{...wall[target],from:last.to},...wall.slice(target+1)]);
  }
  // A bishop can attack both the critical square and the usual sidestep.
  // Returning to the approach square can still guard the vacancy.
  if(!detour&&last?.piece==="bishopsB"&&same(queen,plan.opening.to)&&same(queen,sidestep.from)&&
      wall[0]?.piece==="pawnsW"&&same(wall[0].to,queen)&&attacks(board,last.to,last.piece,queen)){
    return checked([{...sidestep,to:plan.opening.from},...wall]);
  }
  return null;
}

function chooseWhiteQueenReleaseCandidate(board,options={}) {
  const {template,history=[]}=options;
  let continuation=options.continuation??null;
  if(!template?.pieces||!board?.get)return fail("Queen release needs a concrete component and current local board.");
  if(options.guardianCapture?.ok&&whiteCaptureViolation(board,options.guardianCapture,options.policy,options))options={...options,guardianCapture:undefined};
  if(options.guardianCapture?.exposedQueenPriority)return options.guardianCapture;
  const limits={...DEFAULT_WHITE_RELEASE_LIMITS,...options.limits};
  for(const field of ["maxNodes","maxWhiteMoves"])if(!Number.isSafeInteger(limits[field])||limits[field]<1)return fail(`Invalid release limit: ${field}.`);
  const origin=options.stateQueenOrigin??continuation?.stateQueenOrigin??options.stateQueen;
  const current=options.stateQueen===undefined?tracked(origin,"queensW",history):options.stateQueen;
  const stationaryActors=new Set(templateIndex(template).stationary
    .map(({origin,piece})=>tracked(origin,piece,history)).filter(Boolean).map(key));
  const normalized={...options,stateQueen:current,stateQueenOrigin:origin,stationaryActors,regions:options.regions??regionsFor(template)};
  const invariantState=checkReleaseInvariants(board,{baseline:options.baseline??invariantsFor(template),history,actorLocations:options.actorLocations??options.setupLocations});
  if(!invariantState.ok)return fail("The original Black confinement invariant is already violated; no continuation may treat the released piece as safe.",
    {status:"release-invariant-violation",invariantFailure:true,analysis:{stage:"release-invariants",violations:invariantState.violations}});
  if(options.jzProgress)return committedDualGateReply(board,normalized,options.jzProgress,limits);
  const result=(move,release)=>({ok:true,...compactMove(move),role:"queen-release",reason:release.endpoint&&release.cursor===release.sequence.length?
    "Move the first non-state White queen; this is the requested endpoint.":`Continue the local ${release.opening.kind.replaceAll("-"," ")} release candidate.`,
    release});
  // Black can open or block the direct file after a plan has been saved.
  // Restore the author's next waypoint before considering a bishop detour,
  // including when a manual capture placed the state queen on ab11.
  if(template.source==="state_blocks/jz.txt"&&dualGateRoute.some(square=>same(square,current))&&
      !(continuation?.endpoint&&continuation.cursor>=continuation.sequence.length)){
    let supported=null;
    for(const opening of dualGateOpenings(board,template,current,history)){
      const plan=clearancePlan(board,opening,normalized,limits);
      if(plan){
        supported={...releaseRecord(template,origin,opening,plan,limits),cursor:0};
        break;
      }
      // A later blocked waypoint does not cancel a presently safe authored
      // move. Record only that move and reconsider the board after Black plays.
      if(supported)continue;
      const first=safeMove(board,opening.prefix[0],normalized);
      if(first&&preservesClearanceDefense({board,stateQueen:current,sequence:[],cleared:opening.cleared},first,normalized)){
        supported={...releaseRecord(template,origin,opening,{sequence:[compactMove(first.move)]},limits),cursor:0,endpoint:null,
          status:"supported-prefix",scope:"The next authored dual-gate move is safe. The remaining clearance requires a fresh response to Black."};
      }
    }
    if(supported){continuation=supported;normalized.continuation=supported;}
  }
  const active=continuation?.version===WHITE_QUEEN_RELEASE_VERSION&&continuation.source===template.source;
  // This cache reuses only exact finite positions and relevant bishop identity
  // histories. It is an acceleration of candidate generation, never a proof
  // that different Black positions or move histories are equivalent.
  let cache=planCaches.get(template);if(!cache){cache=new Map();planCaches.set(template,cache);}
  if(options.policy&&!capturePolicyIds.has(options.policy))capturePolicyIds.set(options.policy,nextCapturePolicyId++);
  const cacheKey=!options.fixedRoutes&&!active&&!options.baseline&&!options.actorLocations&&!options.checkCandidateInteriors?JSON.stringify([[...board].sort(([a],[b])=>a.localeCompare(b)),current,origin,limits,[...stationaryActors].sort(),
    history.map(compactMove),
    regionId(normalized.regions),options.policy?capturePolicyIds.get(options.policy):0]):null;
  const remember=answer=>{if(cacheKey&&answer.release){cache.set(cacheKey,JSON.stringify(answer));if(cache.size>32)cache.delete(cache.keys().next().value);}return answer;};
  if(active&&continuation.endpoint&&continuation.cursor>=continuation.sequence.length)return fail("The first non-state queen has already moved. This completes the local release.",{endpointReached:true});
  const guardian=options.guardianCapture,offeredGuardian=guardian?.ok&&white(guardian.piece)&&guardian.piece!=="queensW"&&black(guardian.captured)
    &&guardian.captured!=="kingsB"&&board.get(key(guardian.to))===guardian.captured&&legalWhiteReleaseMove(board,guardian);
  const validGuardian=active&&offeredGuardian;
  if(cacheKey&&cache.has(cacheKey))return JSON.parse(cache.get(cacheKey));
  let guardianSafety=null;
  const safeGuardian=()=>{guardianSafety??=guardianReplySafety(board,guardian,normalized);return guardianSafety.ok;};
  // A context/choice/planning diagnostic must not let callers reinstate the
  // declined capture. Preserve its own status and attach the separate veto.
  const declined=answer=>guardianSafety&&!guardianSafety.ok?{...answer,guardianCaptureRejected:true,
    analysis:{...answer.analysis,guardianRejection:{rejectedCandidate:compactMove(guardian),
      ...(guardianSafety.reply?{blackReply:guardianSafety.reply,violations:guardianSafety.violations}:{})}}}:answer;
  const stopped=(reason,extra={})=>declined(fail(reason,extra));
  // Recapture a pawn-taking bishop with its eligible original wall guardian
  // before any optional state-queen detour or further pawn clearance.
  const last=history.at(-1);
  if(offeredGuardian&&guardian.captured==="bishopsB"&&last?.piece==="bishopsB"&&last.captured==="pawnsW"
    &&same(last.to,guardian.to)){
    const prescribed=chooseWhiteCapture(board,last,releaseCapturePolicy(normalized),{baseline:options.baseline,actorLocations:options.actorLocations,history,excludedOrigins:origin?[origin]:[]});
    if(prescribed.ok&&same(prescribed.from,guardian.from)&&same(prescribed.to,guardian.to)&&safeGuardian())
      return {...prescribed,guardianBishopRecapture:true,
        reason:"Recapture the bishop that took the White pawn with its original wall guardian."};
  }
  const repeat = repeatGateWallMove(board,normalized);
  if (repeat) {
    const prescribe = (move,endpoint,reason) => {
      const played = compactMove(move);
      return {...result(played,{version:WHITE_QUEEN_RELEASE_VERSION,source:template.source,stateQueenOrigin:origin,
        opening:{kind:"repeat-gate-wall",from:[38,41],to:[27,32]},sequence:[played],cursor:1,
        endpoint:endpoint?played:null,status:endpoint?"candidate-line":"supported-prefix",limits}),reason};
    };
    if (offeredGuardian && guardian.captured === "bishopsB" && safeGuardian()) return guardian;
    const bishop = safeBishopCaptures(board,normalized)[0];
    if (bishop) {
      const detour=prescribe({...bishop,captured:"bishopsB"},false,"Capture the available gate bishop before continuing the WHITE repeat gate.");
      if (repeat.opening) detour.release={...detour.release,pendingContinuation:true,returnSquare:current};
      return detour;
    }
    if (validGuardian && safeGuardian()) return guardian;
    if (!repeat.endpoint && !repeat.opening) {
      const freed = chooseNewlyFreedWhiteQueen(board,normalized);
      if (freed.ok) return {...prescribe(freed,true,"Move the wall queen liberated by the intervening guardian capture."),actorOrigin:freed.actorOrigin};
    }
    if (repeat.shortcut) {
      const checked = safeMove(board,repeat.shortcut,normalized);
      if (checked) return prescribe(checked.move,false,"Capture the file-27 pawn directly after the gate-bishop detour.");
    }
    const originalWallActor = same(repeat.from,current) ||
      same(tracked(repeat.from,repeat.piece,history),repeat.from);
    if (originalWallActor && (board.get(key(repeat.to))??null) === repeat.captured) {
      const checked = safeMove(board,repeat,normalized,{nonStateQueenEndpoint:repeat.endpoint});
      if (checked) return prescribe(checked.move,repeat.endpoint,repeat.opening?"Capture the unguarded critical pawn on (38,41).":
        "Follow the WHITE repeat gate's release through (36,41) and the wall on file 27.");
    }
    // Before Qxah43 a correct Black defense can still require ordinary play.
    if (!repeat.opening) return stopped("The next prescribed WHITE repeat-gate move is unavailable in this position.",
      {status:"no-local-candidate",candidateCount:0,limits});
  }
  // A guard-pawn deviation can leave the gate bishop undefended. Recheck this
  // on every White turn, including in the middle of a planned pawn sequence.
  // Capture it first, then return to the previous square and resume the route.
  // The detour is fully legal, and each move is rechecked against live replies.
  let pendingBishop=null;
  if(current&&board.get(key(current))==="queensW")for(const capture of safeBishopCaptures(board,normalized)){
    // Recapture the bishop which just entered its original guardian's reach
    // before detouring to capture a different bishop with the state queen.
    // Otherwise the first bishop can escape, remove that guardian and release
    // the pawn behind it (the two-sided Transition Exit supplies such a line).
    // Re-select the original guardian and retain every normal safety check;
    // neither a replacement actor nor an unsafe capture gains this priority.
    if(validGuardian&&guardian.captured==="bishopsB"&&last?.piece==="bishopsB"&&last.side!=="W"
      &&same(last.to,guardian.to)&&!same(guardian.to,capture.to)){
      const prescribed=chooseWhiteCapture(board,last,releaseCapturePolicy(normalized),{baseline:options.baseline,actorLocations:options.actorLocations,history,excludedOrigins:origin?[origin]:[]});
      if(prescribed.ok&&same(prescribed.from,guardian.from)&&same(prescribed.to,guardian.to)&&safeGuardian())
        return {...prescribed,reason:"Recapture Black's moved bishop with its original guardian before the state queen detours to a different bishop."};
    }
    const after=safeMove(board,capture,normalized),back={from:capture.to,to:current,piece:"queensW"};
    pendingBishop??={move:after.move,release:{version:WHITE_QUEEN_RELEASE_VERSION,source:template.source,stateQueenOrigin:origin,
      opening:{kind:"unguarded-gate-bishop",from:[...current],to:[...capture.to]},sequence:[compactMove(after.move)],cursor:1,
      status:options.fixedRoutes?"supported-prefix":"inconclusive",endpoint:null,limits,pendingContinuation:true,returnSquare:[...current],
      ...(options.fixedRoutes&&active?{bishopDetour:true}:{}),
      resumeCandidate:active?(continuation.resumeCandidate??continuation):null,
      scope:"The gate-bishop capture is permitted in this position. A complete continuation to the first non-state queen remains unresolved; replan on the actual next White turn."}};
    if(active&&continuation.endpoint){
      const direct=skipBishopReturn(after.board,{...normalized,stateQueen:after.stateQueen,history:[...history,after.move]},back,
        continuation.sequence.slice(continuation.cursor));
      if(direct){const sequence=[compactMove(after.move),...direct];
        return result(after.move,{...continuation,sequence,cursor:1,endpoint:sequence.at(-1),bishopDetour:true});}
    }
    if(options.fixedRoutes)break;
    const restored=safeMove(after.board,back,{...normalized,history:[...history,after.move],stateQueen:capture.to});if(!restored)continue;
    if(active&&continuation.endpoint){
      let trial=restored.board,queen=current,valid=true;const remaining=[];
      for(const move of continuation.sequence.slice(continuation.cursor)){
        const checked=safeMove(trial,move,{...normalized,history:[...history,after.move,restored.move,...remaining],stateQueen:queen},
          {nonStateQueenEndpoint:move.piece==="queensW"&&!same(move.from,queen)});if(!checked){valid=false;break;}
        trial=checked.board;queen=checked.stateQueen;remaining.push(compactMove(checked.move));
      }
      if(valid){const sequence=[compactMove(after.move),compactMove(restored.move),...remaining];
        const release={...continuation,sequence,cursor:1,endpoint:sequence.at(-1),bishopDetour:true};
        return {...result(after.move,release),reason:"Make the permitted gate-bishop capture first, then resume the local queen-release sequence."};}
    }
    for(const opening of openingDescriptors(restored.board,normalized)){
      const combined={kind:"unguarded-gate-bishop",from:current,to:capture.to,prefix:[capture,back,...opening.prefix]};
      const plan=clearancePlan(board,combined,normalized,limits);if(!plan)continue;
      const direct=skipBishopReturn(after.board,{...normalized,stateQueen:after.stateQueen,history:[...history,after.move]},back,plan.sequence.slice(2));
      if(direct)plan.sequence=[compactMove(after.move),...direct];
      return remember({...result(plan.sequence[0],releaseRecord(template,origin,combined,plan,limits)),reason:"Make the permitted gate-bishop capture, then clear the pawn blockade and move the first non-state queen."});
    }
  }
  if(pendingBishop){
    const unrestricted=isUnrestrictedWhiteCaptureSquare(pendingBishop.move.to,releaseCapturePolicy(normalized));
    return {...result(pendingBishop.move,pendingBishop.release),reason:unrestricted?
      "Capture the gate bishop on the permitted JZ square. Rejoin the local route after Black replies.":
      "Capture the undefended gate bishop first. Rejoin the local route after Black replies."};
  }
  const freed=chooseNewlyFreedWhiteQueen(board,normalized);
  if(freed.ok){const opening={kind:"guardian-clearance",from:freed.from,to:freed.to},plan={sequence:[compactMove(freed)],expanded:0};
    return {...result(freed,{...releaseRecord(template,origin,opening,plan,limits),...(active&&!current?{stateQueenCaptured:true}:{})}),actorOrigin:freed.actorOrigin,
      reason:"Move the first non-state queen into the square vacated by a White guardian. This newly available move is the requested endpoint."};}
  // Once a release is active, an already-safe wall-queen move is the requested
  // endpoint. Do not postpone it with a non-queen recapture chain which can
  // dismantle further blockades. Callers retain queen and king captures as
  // immediate responses; a supplied non-queen guardian otherwise keeps its
  // existing priority over all remaining scripted or newly planned moves.
  if(validGuardian&&safeGuardian())return guardian;
  if(active&&continuation.endpoint&&continuation.sequence.length-continuation.cursor>2&&limits.maxWhiteMoves>=2){
    const plan=shortGuardianClearancePlan(board,normalized);
    if(plan){const first=plan.sequence[0],opening={kind:"guardian-clearance",from:first.from,to:first.to};
      return {...result(first,releaseRecord(template,origin,opening,plan,limits)),
        reason:"Advance an original White guardian into a vacated blocker square, then move the newly freed original queen before resuming the longer candidate."};}
  }
  if(active){
    const expected=continuation.sequence[continuation.cursor];
    if(pendingGateBishopReturn(continuation)&&same(expected.from,current)){
      const direct=skipBishopReturn(board,normalized,expected,continuation.sequence.slice(2));
      if(direct)return result(direct[0],{...continuation,sequence:direct,cursor:1,endpoint:direct.at(-1)});
    }
    // Historical saved search lines could contain unused quiet moves. Compact
    // them once on import. The published physical routes are already shortened.
    // A wall pawn that already vacated its file to recapture a bishop no
    // longer needs to advance. The next wall piece can use that vacancy.
    if(options.fixedRoutes&&continuation.endpoint&&expected?.piece==="pawnsW"&&!expected.captured&&!board.has(key(expected.from))&&
        history.some(move=>move.piece==="pawnsW"&&move.captured&&same(move.from,expected.from))){
      const remaining=continuation.sequence.slice(continuation.cursor+1);
      if(remaining.length&&same(remaining[0].to,expected.from)){
        const start={board,stateQueen:current,sequence:[],cleared:historicalClearance(template,history).initialCleared};
        if(validClearanceSuffix(start,remaining,normalized))return result(remaining[0],{...continuation,sequence:remaining,cursor:1});
      }
    }
    if(expected&&!expected.captured&&continuation.endpoint&&(!options.fixedRoutes||!continuation.fixedRoute&&options.continuation===continuation)){
      const clearance=historicalClearance(template,history);
      const generic=["blockade-pawn","critical-black-piece","guardian-clearance"].includes(continuation.opening?.kind);
      if(generic||expected.piece!=="queensW"&&clearance.initialMoved.has(key(expected.from))){
        const remaining=continuation.sequence.slice(continuation.cursor);
        const start={board,stateQueen:current,sequence:[],cleared:clearance.initialCleared};
        const candidate=generic?null:withoutQuietMove(remaining,0);
        const shorter=generic?shortenClearanceRun(start,remaining,normalized):
          candidate&&validClearanceSuffix(start,candidate,normalized)?candidate:remaining;
        if(shorter.length<remaining.length)return result(shorter[0],{...continuation,sequence:shorter,cursor:1});
      }
    }
    if(expected&&(!options.fixedRoutes||(expected.captured??null)===(board.get(key(expected.to))??null))){const checked=safeMove(board,expected,normalized,{nonStateQueenEndpoint:expected.piece==="queensW"&&!same(expected.from,current)});
      const stateMove=expected.piece==="queensW"&&(!continuation.endpoint||continuation.cursor<continuation.sequence.length-1);
      const endpoint=expected.piece==="queensW"&&!same(expected.from,current);
      const clearance=historicalClearance(template,history),defended=!checked||endpoint||preservesClearanceDefense({board,stateQueen:current,
        cleared:clearance.initialCleared,sequence:[]},checked,normalized);
      const originalEndpoint=!endpoint||originalQueenOrigin(expected.from,templateIndex(template).original,history);
      if(checked&&(!stateMove||same(expected.from,current))&&defended&&originalEndpoint)return result(checked.move,{...continuation,cursor:continuation.cursor+1});
      if(checked&&!defended&&continuation.opening?.to){const opening={...continuation.opening,prefix:[]},plan=clearancePlan(board,opening,{...normalized,...clearance},limits);
        if(plan)return {...result(plan.sequence[0],{...releaseRecord(template,origin,opening,plan,limits),clearanceRestart:true}),
          reason:"Keep the cleared entrance hole guarded, then resume the pawn clearance from the actual position."};}}
    // A changed Black reply never licenses replay through a blocker. The
    // caller's ordinary guardian capture has priority before reaching here.
    if(continuation.pendingContinuation&&current&&continuation.returnSquare&&!same(current,continuation.returnSquare)){
      const returnMove={from:current,to:continuation.returnSquare,piece:"queensW"},oldPlan=continuation.resumeCandidate;
      if(options.fixedRoutes&&template.source==="state_blocks/jz.txt"&&oldPlan?.opening.kind==="critical-dual-gate"
        &&same(returnMove.to,[55,49])&&current[0]===55&&current[1]>43&&current[1]<49&&board.get("55,43")==="pawnsB"){
        const move=safeMove(board,{from:current,to:[55,43],piece:"queensW"},normalized);
        const cleared=historicalClearance(template,history).initialCleared;
        if(move&&preservesClearanceDefense({board,stateQueen:current,sequence:[],cleared},move,normalized)){
          const step=compactMove(move.move);
          return result(step,releaseRecord(template,origin,oldPlan.opening,{sequence:[step],prefixOnly:true},limits));
        }
      }
      if(oldPlan?.endpoint){const direct=skipBishopReturn(board,normalized,returnMove,oldPlan.sequence.slice(oldPlan.cursor));
        if(direct)return result(direct[0],{...oldPlan,sequence:direct,cursor:1,endpoint:direct.at(-1)});}
      if(options.fixedRoutes&&oldPlan?.sequence){
        const [expected,...rest]=oldPlan.sequence.slice(oldPlan.cursor);
        if(expected?.piece==="queensW"&&same(expected.from,returnMove.to)&&
          (expected.captured??null)===(board.get(key(expected.to))??null)){
          const direct=safeMove(board,{...expected,from:current},normalized);
          const cleared=historicalClearance(template,history).initialCleared;
          if(direct&&preservesClearanceDefense({board,stateQueen:current,sequence:[],cleared},direct,normalized)){
            const sequence=[compactMove(direct.move),...rest];
            return result(sequence[0],{...oldPlan,sequence,cursor:1});
          }
        }
      }
      const back=safeMove(board,returnMove,normalized);
      if(back){
        const old=continuation.resumeCandidate;let trial=back.board,queen=back.stateQueen,valid=Boolean(old?.endpoint);const remaining=[];
        for(const move of old?.sequence?.slice(old.cursor)??[]){const checked=safeMove(trial,move,{...normalized,history:[...history,back.move,...remaining],stateQueen:queen},
          {nonStateQueenEndpoint:move.piece==="queensW"&&!same(move.from,queen)});
          if(!checked){valid=false;break;}trial=checked.board;queen=checked.stateQueen;remaining.push(compactMove(checked.move));}
        if(valid){const sequence=[compactMove(back.move),...remaining];return result(back.move,{...old,sequence,cursor:1,endpoint:sequence.at(-1)});}
        return {...result(back.move,{...continuation,sequence:[compactMove(back.move)],cursor:1,returnSquare:null}),
          reason:"Return from the bishop capture to the release position, then replan the still unresolved continuation."};
      }
    }
  }
  const guardianAfterLoss=!current&&!active&&origin&&!tracked(origin,"queensW",history)&&
    history.findLast(move=>white(move.piece)&&move.piece!=="queensW"&&black(move.captured));
  if(!current&&(active||guardianAfterLoss)){
    // A guardian recapture can open a wall even when Black took the state
    // queen before she began a release sequence (for example on input 9).
    const opening=active?{...continuation.opening,prefix:[]}:
      {kind:"guardian-clearance",from:guardianAfterLoss.from,to:guardianAfterLoss.to,prefix:[]};
    const plan=clearancePlan(board,opening,{...normalized,...historicalClearance(template,history)},limits);
    if(plan)return result(plan.sequence[0],{...releaseRecord(template,origin,opening,plan,limits),stateQueenCaptured:true});
    if(options.fixedRoutes)return stopped("The state queen was captured and no programmed guardian clearance applies to the remaining position.",{status:"no-local-candidate",limits});
    return stopped("The state queen was captured; the remaining pawn-recapture release is unresolved within the local planning limits.",{status:"inconclusive",limits});
  }
  if(!current||board.get(key(current))!=="queensW")return stopped("No surviving tracked state queen is available for a local release plan.",{status:"unsupported"});
  const candidates=options.fixedRoutes?openingDescriptors(board,normalized):listWhiteReleaseCandidates(board,normalized);
  // Named manuscript openings retain priority. Among interchangeable local
  // blockades, keep the shortest checked line found within the planning
  // budget. A later candidate only needs searching if it can improve it.
  let best=null;
  for(const opening of candidates){
    if(best&&opening.kind!==best.opening.kind)break;
    const horizon=best&&!options.fixedRoutes?best.plan.sequence.length-1:limits.maxWhiteMoves;
    if(best&&opening.prefix.length>=horizon)continue;
    const plan=clearancePlan(board,opening,normalized,{...limits,maxWhiteMoves:horizon});if(!plan)continue;
    if(best&&options.fixedRoutes&&(plan.prefixOnly&&!best.plan.prefixOnly||
      Boolean(best.plan.prefixOnly)===Boolean(plan.prefixOnly)&&plan.sequence.length>=best.plan.sequence.length))continue;
    best={opening,plan};
    if(!["blockade-pawn","critical-black-piece"].includes(opening.kind)||plan.sequence.length<=2)break;
  }
  if(best){
    // A bishop can attack the state queen while an already-opened wall
    // needs only one or two more moves. Try a checked evasion that keeps
    // that clearance before capturing more interchangeable blockade pawns.
    if(!options.fixedRoutes && active && ["blockade-pawn","critical-black-piece"].includes(best.opening.kind) && continuation.endpoint &&
        continuation.sequence.length - continuation.cursor + 1 < best.plan.sequence.length) {
      const shorter = forcedEvasionPlan(board, {...normalized,checkCandidateInteriors:normalized.checkCandidateInteriors??normalized.checkInteriorTargets}, continuation, limits);
      if (shorter) return result(shorter.sequence[0], {...continuation, sequence:shorter.sequence, cursor:1,
        endpoint:shorter.sequence.at(-1), evasionDetour:true, expandedNodes:shorter.expanded});
    }
    const {opening,plan}=best;
    return remember(result(plan.sequence[0],releaseRecord(template,origin,opening,plan,limits)));
  }
  const fallback=options.mainLineMove;
  if(fallback&&safeMove(board,fallback,normalized))return {ok:true,...compactMove({...fallback,captured:board.get(key(fallback.to))??null}),role:"main-line-continuation",
    reason:"Continue the legal authored main line. No local queen-release response applies here.",status:"bounded-no-local-plan",limits};
  const context=localWhiteExitContext(template,current,board);
  if(context)return stopped("The authored state-queen route continues through a component exit. Its next critical crossing or gate and Black's register defenses require adjoining machine geometry; the isolated component cannot supply that move.",
    {status:"context-required",context,candidateCount:candidates.length,limits});
  if(active&&options.fixedRoutes){
    const cleared=historicalClearance(template,history).initialCleared;
    for(const sequence of recordedRecoveries(template.source,current,cleared,board,history)){
      if(sequence.length>limits.maxWhiteMoves || !validClearanceSuffix({board,stateQueen:current,sequence:[],cleared},sequence,normalized))continue;
      const restart=Boolean(sequence[0].captured);
      return result(sequence[0],{...continuation,sequence,cursor:1,endpoint:sequence.at(-1),
        ...(restart?{clearanceRestart:true}:{evasionDetour:true})});
    }
  }
  if(active&&!options.fixedRoutes){const evasion=forcedEvasionPlan(board,normalized,continuation,limits);
    if(evasion)return {...result(evasion.sequence[0],{...continuation,sequence:evasion.sequence,cursor:1,endpoint:evasion.sequence.at(-1),
      status:"candidate-line",limits,evasionDetour:true,expandedNodes:evasion.expanded}),
      reason:"Evade the attack on the state queen, then resume the validated clearance suffix to its first non-state queen move."};}
  // A compulsory guardian capture may already have moved a pawn named in the
  // old script. Rebuild the remaining clearance from its actual historical
  // vacancies instead of requiring that vanished pawn to make another move.
  // This final recovery preserves every previously supported reply and still
  // requires a complete safe candidate line to the first non-state queen.
  if(active&&continuation.opening?.to){
    const clearance=historicalClearance(template,history),opening={...continuation.opening,prefix:[]};
    if(clearance.initialCleared.size){const plan=clearancePlan(board,opening,{...normalized,...clearance},limits);
      if(plan)return {...result(plan.sequence[0],{...releaseRecord(template,origin,opening,plan,limits),clearanceRestart:true}),
        reason:"Resume clearing the actual vacancies left by White's guardian replies, ending at the first non-state queen move."};}
  }
  const defended=fallback&&defendedAuthoredMove(board,fallback,{...normalized,history},limits);
  if(defended){const release={version:WHITE_QUEEN_RELEASE_VERSION,source:template.source,stateQueenOrigin:origin,
    opening:{kind:"defended-authored-move",from:[...fallback.from],to:[...fallback.to]},sequence:[defended.move],cursor:1,
    endpoint:null,pendingContinuation:true,status:"supported-prefix",limits,guardedStateQueenMove:defended,scope:defended.scope};
    return {...result(defended.move,release),guardedStateQueenMove:defended,
      reason:"Follow the authored defended state-queen move. Each current local capture has a verified guardian recapture and a candidate continuation to the first non-state queen."};}
  const choices=localWhiteMainLineChoices(template,current,board).filter(move=>move.branch&&safeMove(board,move,normalized));
  if(choices.length)return stopped("The authored WHITE input requires an explicit choice: continue to the next state or repeat this state. Select a safe authored option; the planner does not choose the input value.",
    {status:"authored-choice-required",choices,candidateCount:candidates.length,limits,analysis:{stage:"authored-white-choice",choices}});
  if(validGuardian){const rejected=checkReleaseMove(board,guardian,{stateQueen:current,baseline:options.baseline??invariantsFor(template),history,actorLocations:options.actorLocations});
    if(!rejected.ok)return stopped("The offered guardian capture violates the strict gate-bishop or original Black confinement invariant.",
      {status:"release-invariant-violation",invariantFailure:true,analysis:{stage:"release-invariants",rejectedCandidate:compactMove(guardian),violations:rejected.violations}});}
  if(guardianSafety?.reply)return stopped("The offered guardian capture lets Black release an originally immobile piece on the next move; no safe local alternative was found.",
    {status:"unsafe-guardian-capture",invariantFailure:false,candidateCount:candidates.length,limits,analysis:{stage:"guardian-reply-safety",rejectedCandidate:compactMove(guardian),
      blackReply:guardianSafety.reply,violations:guardianSafety.violations}});
  // Diagnose a concrete endpoint only after every supported capture, release,
  // evasion and authored continuation has had its normal chance. The proposed
  // queen move remains unplayed and cannot contribute a successful endpoint.
  if(freed.status==="context-required")return declined(freed);
  // Diagnostics are computed only after the policy has exhausted all existing
  // replies. They describe a rejected authored move without making it playable
  // or changing any previously supported decision or search status.
  if(fallback&&legalWhiteReleaseMove(board,fallback)){
    const after=boardMove(board,fallback.from,fallback.to),queen=same(fallback.from,current)?fallback.to:current;
    const safety=whiteReleaseSafety(after.board,{...normalized,history:[...history,after.move],stateQueen:queen});
    if(!safety.ok){
      const pieceNames={pawnsB:"Black pawn",knightsB:"Black knight",bishopsB:"Black bishop",rooksB:"Black rook",queensB:"Black queen",kingsB:"Black king"};
      const descriptions=safety.violations.map(v=>`${pieceNames[v.piece]??v.piece} at (${v.from}) ${v.kind==="state-queen-capturable"?
        "attacks the state queen on":v.kind==="black-piece-can-reach-entrance"?"can reach entrance square":"can leave the finite component at"} (${v.to})`);
      return stopped(`The authored move (${fallback.from}) to (${fallback.to}) is legal but fails the release safety check: ${descriptions[0]}.`,
        {status:candidates.length?"inconclusive":"no-local-candidate",candidateCount:candidates.length,limits,
          analysis:{stage:"release-safety",rejectedCandidate:compactMove(after.move),violations:safety.violations}});
    }
  }
  // A captured dual-gate bishop can leave BOTH JZ branches open. The single
  // authored-move helper intentionally declines that ambiguity. Only after
  // every existing response above has failed, select an authored branch with
  // a complete checked clearance suffix; this is not a WHITE-input choice.
  if(template.source==="state_blocks/jz.txt"&&active
    &&continuation.opening?.kind==="unguarded-gate-bishop"&&same(current,[48,55])
    &&Array.isArray(continuation.opening.to)&&continuation.opening.to.length===2&&continuation.opening.to.every(Number.isSafeInteger)){
    const routes=localWhiteMainLineChoices(template,current,board).filter(move=>!move.branch);
    if(routes.length>1)for(const route of routes.sort((a,b)=>distance(a.to,continuation.opening.to)-distance(b.to,continuation.opening.to))){
      const entered=safeMove(board,route,normalized);if(!entered)continue;
      for(const opening of openingDescriptors(entered.board,{...normalized,stateQueen:entered.stateQueen}).filter(opening=>opening.kind==="critical-gate-pawn")){
        const combined={...opening,from:current,prefix:[route,...opening.prefix]},plan=clearancePlan(board,combined,normalized,limits);
        if(!plan)continue;
        return {...result(plan.sequence[0],{...releaseRecord(template,origin,combined,plan,limits),jzDualGateFallback:true}),
          reason:"After the bishop detour leaves both JZ branches open, enter an authored branch with a complete checked candidate to the first non-state queen move."};
      }
    }
  }
  if(options.fixedRoutes&&template.source==="state_blocks/jz.txt"&&active){
    const rejoin=jzBishopRejoin(board,normalized,continuation);
    if(rejoin)return {...result(rejoin.move,rejoin.release),reason:"Rejoin the JZ gate clearance after Black obstructed the return from the bishop capture."};
    const advance=jzAdvancedGuardPlan(board,normalized,continuation,limits);
    if(advance)return {...result(advance.plan.sequence[0],releaseRecord(template,origin,advance.opening,advance.plan,limits)),
      reason:"Capture the advanced Black guard pawn blocking the traversal, then clear the side gate."};
  }
  if(options.fixedRoutes&&active){
    const recovered=recoverGateFile(board,{...normalized,limits},continuation);
    if(recovered)return result(recovered.sequence[0],recovered);
  }
  // A bishop capture can leave the queen partway along either BLACK-input
  // crossing. Take the interposed pawn and continue to the same authored stop.
  const traversal=options.fixedRoutes&&template.source==="state_blocks/black_input_gate.txt"&&current&&blackInputTraversals[current[1]];
  if(traversal&&current[0]>=Math.min(traversal.from[0],traversal.pawn[0])&&
      current[0]<=Math.max(traversal.from[0],traversal.pawn[0])&&board.get(key(traversal.pawn))==="pawnsB"){
    const capture={from:current,to:traversal.pawn,piece:"queensW",captured:"pawnsB"};
    const crossing={from:traversal.from,to:traversal.stop,piece:"queensW",captured:null};
    const start={board,stateQueen:current,sequence:[],cleared:historicalClearance(template,history).initialCleared};
    for(const route of recordedSuffixes(template.source,crossing)){
      const sequence=[capture,{...crossing,from:capture.to},...route.slice(1)];
      if(sequence.length>limits.maxWhiteMoves||!validClearanceSuffix(start,sequence,normalized))continue;
      return result(capture,releaseRecord(template,origin,{kind:"blockade-pawn",from:current,to:capture.to},{sequence,expanded:0},limits));
    }
  }
  if(options.fixedRoutes)return stopped("No programmed local queen-release move applies to the current board.",{status:"no-local-candidate",candidateCount:candidates.length});
  return stopped(candidates.length?"Local release candidates remain unresolved within the configured planning limits.":"No safe local critical-pawn, critical-piece or unguarded-crossing release candidate is available.",
    {status:candidates.length?"inconclusive":"no-local-candidate",candidateCount:candidates.length,limits});
}
