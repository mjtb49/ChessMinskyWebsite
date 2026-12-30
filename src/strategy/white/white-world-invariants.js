import {SparseGame,forkMoveHistory,readHistoricalPosition,copyHistoricalMovePosition,matchesHistoricalMovePosition,
  privatePlaybackMove,refreshPrivatePlaybackMoves} from "../../chess/game.js";
import {appendPieceHistory,checkpointPieceHistory,extendCheckedPieceHistory,originalPieceAt,recordPieceOrigin} from "../../chess/piece-origins.js";
import {checkpointReleaseHistory} from "./local-release-history.js";
import {invalidateMarchHistory} from "../../march/victory-march-state.js";
import {yieldViewerControl} from "../../playback/programmed-play.js";
import {whitePieceAttackersAfter} from "./white-mainline-continuation.js";
import {pieceMobilityOffsets as offsets,allowedInvariantActorMove,gateBishopsGuardedBeforeCapture} from "../../analysis/components/release-invariants.js";
import {authoredWhiteCaptureExceptions,isAuthoredWhiteCapture,unrestrictedWhiteCaptureSquares} from "./white-guardian-exceptions.js";
import {cachedExposedSquares,canBeOriginallyExposed,excludesExposure,exposedDefenseAt,createDefenderSafetyContext,defenderCaptureSafety} from "./exposed-squares.js";
import {WhiteExposureCache} from "./white-exposure-cache.js";
import {staticCaptureRestrictions,staticCaptureRestrictionReason} from "./static-capture-restrictions.js";

const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];
const key=p=>p.join(",");
const unexposed={defenses:new Map()};
const blackNonPawn=piece=>piece?.endsWith("B")&&piece!=="pawnsB";
const orthogonal=[[1,0],[-1,0],[0,1],[0,-1]];
const diagonal=[[1,1],[1,-1],[-1,1],[-1,-1]];
const knights=[[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
const adjacent=[...orthogonal,...diagonal];
const replayOrigins=new WeakMap();
const checkpointSource=Symbol("checked physical move");
const candidateDecisions=new WeakMap();
const trailDecisions=new WeakMap(),trailBoards=new WeakMap();
function witnessedEntry(move){
  if(move[checkpointSource])return move;
  return {[checkpointSource]:move,from:move.from&&[...move.from],to:move.to&&[...move.to],piece:move.piece,
    captured:move.captured,deploy:move.deploy,pass:move.pass,before:copyHistoricalMovePosition(move)};
}
// This runs twice per verified ply. Once both coordinates are known to
// exist, compare them directly without the nullable square helper.
const matchesPoint=(a,b)=>a===b||a?.length===2&&b?.length===2&&a[0]===b[0]&&a[1]===b[1];
function matchesEntry(checked,actual){
  if(checked===actual)return true;
  return checked[checkpointSource]===actual&&actual&&checked.deploy===actual.deploy&&checked.pass===actual.pass&&
    checked.piece===actual.piece&&checked.captured===actual.captured&&matchesPoint(checked.from,actual.from)&&matchesPoint(checked.to,actual.to)&&
    (checked.before?matchesHistoricalMovePosition(checked.before,actual):!actual.before);
}
function matchingPrefix(state,history,start=0,end=state.refs.length,branch){
  const {refs,fixed}=state;
  state.exposureVersion=refreshPrivatePlaybackMoves(fixed,state.exposureVersion,refs);
  // A locked ply matches by reference. An editable ply holds its private
  // witness instead, so the public move always needs a full comparison.
  // A failed replay can have a final witness without a fixed slot.
  const limit=Math.min(end,fixed.length);
  let i=start;
  while(i<end){
    if(branch)while(i<limit&&Object.is(fixed[i],history[i])&&Object.is(fixed[i],branch[i]))i++;
    else while(i<limit&&Object.is(fixed[i],history[i]))i++;
    if(i===end)break;
    const move=history[i];
    if(branch&&!Object.is(branch[i],move))return i;
    if(!matchesEntry(refs[i],move))return i;
    i++;
  }
  return end;
}
function originalOrigin(at,piece,history){
  const replay=replayOrigins.get(history);
  if(replay&&at)return originalPieceAt(replay.origins,at,piece);
  for(let i=history.length-1;i>=0;i--){const move=history[i];
    if(same(move.to,at)){if(move.piece!==piece||move.deploy||!move.from)return null;at=move.from;}
    else if(same(move.from,at))return null;
  }return at;
}
function equalPosition(a,b){
  if(a.removed.size!==b.removed.size||a.dynamic.size!==b.dynamic.size)return false;
  for(const at of a.removed)if(!b.removed.has(at))return false;
  for(const [at,piece] of a.dynamic)if(b.dynamic.get(at)!==piece)return false;
  return true;
}
// SparseGame advances its version on every physical move, restore and direct
// edit of either collection. The replay has its own version, so a rewind or
// a replacement in the public history also requires a fresh comparison.
const matchedBoards=new WeakMap();
function matchesReplay(game,probe){
  const saved=matchedBoards.get(game);
  if(saved?.probe===probe && saved.checked===probe.positionVersion && saved.live===game.positionVersion)return true;
  if(!equalPosition(probe,game))return false;
  if(game instanceof SparseGame)matchedBoards.set(game,{probe,checked:probe.positionVersion,live:game.positionVersion});
  return true;
}
function replayState(store,previous){
  // Both lists grow together on the first move of each projected route.
  const probe=new SparseGame(store),refs=previous?forkMoveHistory(previous.refs):[];
  if(previous)probe.restore(previous.probe);
  const index=previous&&replayOrigins.get(previous.refs),fixed=previous?forkMoveHistory(previous.fixed):[];
  replayOrigins.set(refs,{fixed,origins:new Map(index?.origins),actors:index?.actors===null?null:new Map(index?.actors),lastKing:index?.lastKing});
  return {refs,fixed,exposureVersion:previous?.exposureVersion??refreshPrivatePlaybackMoves([]),
    probe,failure:null,physical:previous?.physical??true,checkpoints:previous?.checkpoints.slice()??[]};
}
function appendPlayed(state,played){
  const index=replayOrigins.get(state.refs);
  state.lookup=null;
  if(played.piece==="kingsB")index.lastKing={move:played,origin:originalOrigin(played.from,"kingsB",state.refs)};
  // Only the checked physical replay can certify a protected actor's
  // position and its earlier moves. Setups still need the full audit.
  if(!state.physical)index.actors=null;
  if(index.actors&&blackNonPawn(played.captured)){
    const victim=originalOrigin(played.to,played.captured,state.refs);
    if(victim)index.actors.set(key(victim),null);
  }
  const origin=recordPieceOrigin(index.origins,played);
  if(index.actors&&origin&&blackNonPawn(played.piece))index.actors.set(key(origin),played.to);
  state.fixed.push(privatePlaybackMove(played[checkpointSource],state.refs.length)??played);
  state.refs.push(played);
}
function checkpoint(state){
  const ply=state.refs.length,index=replayOrigins.get(state.refs);
  if(state.checkpoints.at(-1)?.ply===ply)return;
  state.checkpoints.push({ply,board:state.probe.snapshot(),physical:state.physical,
    origins:new Map(index.origins),actors:index.actors&&new Map(index.actors),lastKing:index.lastKing});
  if(state.checkpoints.length>4)state.checkpoints.shift();
}
function rewindReplay(state,game,shared=0){
  shared=matchingPrefix(state,game.history,shared);
  if(shared===state.refs.length)return true;
  invalidateMarchHistory(game);
  return restoreCheckpoint(state,state.checkpoints.findLast(point=>point.ply<=shared));
}
function restoreCheckpoint(state,prior){
  if(!prior)return false;
  state.pending=false;
  state.lookup=null;
  state.verifiedPrefix=null;
  state.refs.length=prior.ply;
  state.fixed.length=prior.ply;
  state.copiedLength=Math.min(state.copiedLength??0,prior.ply);
  state.checkpoints=state.checkpoints.filter(point=>point.ply<=prior.ply);
  state.probe.restore(prior.board);
  state.failure=null;state.physical=prior.physical;
  replayOrigins.set(state.refs,{fixed:state.fixed,origins:new Map(prior.origins),actors:prior.actors&&new Map(prior.actors),lastKing:prior.lastKing});
  return true;
}
// Cancellation can arrive between changing the replay board and checking
// the resulting position. Only a completed checkpoint may survive. A newer
// foreground check can already own this game by the time the old one exits.
function interrupted(histories,game,state){
  if(histories.get(game)===state){
    if(!restoreCheckpoint(state,state.checkpoints.at(-1)))histories.delete(game);
    invalidateMarchHistory(game);
  }
  return cancelled();
}
// The replay owns copies of the moves and their editable Undo positions.
// Let a long initial comparison yield while
// the viewer is considering a move. Its final check runs without a yield.
async function compareCheckedPrefix(state,history,current,checkpoint){
  let shared=0;
  while(shared<state.refs.length){
    const end=Math.min(shared+2048,state.refs.length);
    shared=matchingPrefix(state,history,shared,end);
    if(shared<end)return shared;
    if(shared<state.refs.length){
      await checkpoint();
      if(!current())return -1;
    }
  }
  return shared;
}
function decisionGuard(game,state,current){
  const history=game.history,length=history.length,last=history[length-1],version=game.positionVersion;
  const checkedLength=state.refs.length,lastChecked=state.refs[checkedLength-1];
  return (board,checked)=>board===game&&checked===state&&current()&&game.positionVersion===version&&
    game.history===history&&history.length===length&&history[length-1]===last&&
    !state.pending&&state.refs.length===checkedLength&&state.refs[checkedLength-1]===lastChecked;
}
const cancelled=()=>({ok:false,cancelled:true,reason:"Position changed."});
function failed(violation,extra={}){
  if(violation.kind==="unsafe-guardian-capture-reply")return {ok:false,status:"unsafe-guardian-capture",
    guardianCaptureRejected:true,invariantFailure:false,reason:violation.reason,
    analysis:{stage:"guardian-reply-safety",blackReply:violation.blackReply,violations:violation.violations,diagnosticMovesPlayed:false,...extra}};
  return {ok:false,invariantFailure:true,status:"release-invariant-violation",reason:violation.reason??(violation.kind==="defended-gate-bishop-capture"
    ?"A Black defender prevents this White capture of the gate bishop."
    :violation.kind==="unsafe-exposed-queen-capture"?"White must not capture a register queen on an unsafe exposed square. The proposed capture is rejected."
    :violation.kind==="unsafe-register-queen-capture-reply"?"The proposed queen capture enables a Black pawn move that frees a protected original Black piece. White must leave this queen uncaptured."
    :violation.kind==="exposed-defense-context-too-large"?"The exposed-target safety context exceeds the finite inspection limit; this capture is not authorized."
    :violation.kind==="release-actor-identity-unknown"?"The setup removed or relocated a protected original Black piece without a recorded capture. Its original identity cannot be verified."
    :violation.kind==="halt-king-left-shuffle"?"The HALT king left its two shuffle squares without an immediate White capture."
    :violation.kind==="halt-rook-left-shuffle"?"The original HALT rook moved outside its two shuffle squares."
    :"An initially immobile Black non-pawn piece has gained a legal move. This continuation violates the construction rule."),
    analysis:{stage:"release-invariants",violations:[violation],...extra}};
}

// The sparse board can contain billions of pieces. Initial immobility needs
// only the first step on each slider ray (or the eight knight destinations).
// A first gain of mobility can occur only next to a changed square. Checking
// those actors after every actual ply therefore avoids a whole-board scan.
export class WhiteWorldInvariants {
  constructor(store,{policyFor,useExposureWorker=false}){
    this.store=store;this.policyFor=policyFor;this.initial=new SparseGame(store);
    this.baseline=new Map();this.histories=new WeakMap();this.gates=new Map();this.haltRules=new Map();this.staticTargets=new Map();
    this.blockingSquares=new Map();
    this.exposureCache=useExposureWorker&&typeof Worker!=="undefined"?new WhiteExposureCache():null;
  }
  async mobility(game,from,piece){
    const destinations=offsets(piece).map(([dx,dy])=>[from[0]+dx,from[1]+dy]);
    const occupants=await Promise.all(destinations.map(to=>game.pieceAt(...to)));
    return destinations.filter((to,index)=>!occupants[index]?.endsWith("B"))
      .map(to=>({from:[...from],to,piece}));
  }
  async initiallyImmobile(origin,piece){
    const signature=`${piece}@${key(origin)}`;
    if(this.baseline.has(signature))return this.baseline.get(signature);
    const immobile=await this.initial.pieceAt(...origin)===piece&&(await this.mobility(this.initial,origin,piece)).length===0;
    this.baseline.set(signature,immobile);
    if(this.baseline.size>2048)this.baseline.delete(this.baseline.keys().next().value);
    return immobile;
  }
  async gateBishop(at,history,lookup){
    const origin=lookup?.matches(history)?lookup.originAt(at,"bishopsB"):originalOrigin(at,"bishopsB",history);
    if(!origin)return false;
    const signature=key(origin);if(this.gates.has(signature))return this.gates.get(signature);
    const [x,y]=origin,parts=await this.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y});
    let gate=false;
    for(const part of parts){const template=this.store.templates[part[1]];
      if(!template||x<part[2]||x>=part[2]+template.width||y<part[3]||y>=part[3]+template.height)continue;
      const policy=await this.policyFor(template,{gateOnly:true});
      if(policy?.gateBishopOrigins?.some(p=>same([p[0]+part[2],p[1]+part[3]],origin))){gate=true;break;}
    }
    this.gates.set(signature,gate);if(this.gates.size>512)this.gates.delete(this.gates.keys().next().value);
    return gate;
  }
  async mobileGateBishop(at,history,lookup){
    const origin=lookup?.matches(history)?lookup.originAt(at,"bishopsB"):originalOrigin(at,"bishopsB",history);
    return Boolean(origin&&await this.gateBishop(origin,[])
      &&await this.initial.pieceAt(...origin)==="bishopsB"&&!await this.initiallyImmobile(origin,"bishopsB"));
  }
  async staticCaptureRestriction(to){
    return (await this.captureTarget(to)).restriction;
  }
  async captureTarget(to){
    const square=key(to);
    if(this.staticTargets.has(square))return this.staticTargets.get(square);
    // A diagonal recapture can start a succession of pushes on either
    // neighboring file. Read pristine geometry in narrow bands through the
    // last connected pawn, including two knight jumps (four ranks/files)
    // around each vacancy to find a blocked actor and test its mobility.
    const [x,y]=to,pieces=[],parts=new Map();
    let files=[x-1,x+1],requiredTop=y+4;
    for(let bottom=y-5;bottom<=requiredTop;bottom+=11){
      const top=bottom+10,bounds={minX:x-5,minY:bottom,maxX:x+5,maxY:top};
      const components=await this.store.componentsFor(bounds),band=this.store.visiblePieces(bounds,undefined,undefined,undefined,components).pieces;
      pieces.push(...band);
      for(const part of components){
        // Only a footprint touching a scanned band can own one of its
        // original blockade actors or the target itself. Chunk neighbors
        // outside these bands are irrelevant to this pristine-geometry check.
        const tile=this.store.templates[part[1]];
        if(part[2]>bounds.maxX||part[3]>bounds.maxY||part[2]+tile.width<=bounds.minX||part[3]+tile.height<=bounds.minY)continue;
        parts.set(part[0],{source:tile.source,width:tile.width,height:tile.height,pieceMap:tile.pieceMap,offset:part.slice(2,4)});
      }
      const pawns=new Set(band.filter(p=>p[2]==="pawnsB").map(([a,b])=>`${a},${b}`));
      for(let rank=Math.max(bottom,y+1);files.length&&rank<=top;rank++){
        files=files.filter(file=>pawns.has(`${file},${rank}`));
        if(files.length)requiredTop=rank+4;
      }
    }
    const placements=[...parts.values()];
    const target={restriction:staticCaptureRestrictions({pieces},{pieces,parts:placements})[square]??null,
      unrestricted:unrestrictedWhiteCaptureSquares(null,placements).some(p=>same(p,to))};
    this.staticTargets.set(square,target);
    if(this.staticTargets.size>512)this.staticTargets.delete(this.staticTargets.keys().next().value);
    return target;
  }
  async captureViolation(game,move,history,{candidate=true,isCurrent=()=>true,lookup}={}){
    if(!move.piece?.endsWith("W")||!move.captured?.endsWith("B")||move.captured==="kingsB")return null;
    const {restriction,unrestricted}=await this.captureTarget(move.to);
    if(restriction)return {kind:"static-capture-restriction",from:move.from,to:move.to,piece:move.piece,
      restriction,reason:staticCaptureRestrictionReason(restriction)};
    const stateQueenOrigin=this.store.manifest.markers?.whiteQueenStart;
    if(!lookup?.matches(history))lookup=null;
    const stateQueen=move.piece==="queensW"&&stateQueenOrigin&&same(lookup?lookup.originAt(move.from,"queensW"):originalOrigin(move.from,"queensW",history),stateQueenOrigin);
    const last=history.at(-1);
    if(candidate&&move.captured!=="queensB"){
      const bishopRecapture=!stateQueen&&move.captured==="bishopsB"&&last?.piece==="bishopsB"&&last.captured==="pawnsW"&&same(last.to,move.to);
      const pawn=[move.from[0],move.from[1]+1];
      if(bishopRecapture||!same(move.to,pawn)&&await game.pieceAt(...pawn)==="pawnsB"){
        const reply=await this.newlyEnabledPawnViolation(game,move,{history,onlyPush:!bishopRecapture,isCurrent,lookup});if(reply)return reply;
      }
    }
    if(unrestricted)return move.captured==="queensB"?this.newlyEnabledPawnViolation(game,move,{history,isCurrent,lookup}):null;
    if(stateQueen&&move.captured==="pawnsB"){
      for(const defender of await whitePieceAttackersAfter(game,move))if(defender.piece==="bishopsB"&&await this.mobileGateBishop(defender.from,history,lookup))
        return {kind:"gate-bishop-defends-pawn",from:move.from,to:move.to,piece:move.piece,defender,
          reason:"The state queen cannot capture a Black pawn defended by an original mobile gate bishop."};
    }
    if(move.piece?.endsWith("W")&&move.captured==="queensB"){
      const contexts=await this.queenTargetDefenses(game,move.to,{history,isCurrent,includeDefenderChain:false,includeHistory:false,lookup});
      if(!isCurrent())return null;
      const unsafe=contexts.find(context=>context.defense?.unsafeInOriginalPosition),incomplete=contexts.find(context=>context.incomplete);
      if(unsafe)return {kind:"unsafe-exposed-queen-capture",from:[...move.from],to:[...move.to],piece:move.piece,
        component:[...unsafe.part],localSquare:[...unsafe.local],classification:"unsafe",unsafeInOriginalPosition:true};
      if(incomplete)return {kind:"exposed-defense-context-too-large",from:[...move.from],to:[...move.to],piece:move.piece};
      // A traveller outside the component's window may reach this square even
      // when every local defender is pinned. Check this particular departure
      // and landing in each affected target context.
      for(const {part,local,board,defense,context} of contexts){
        if(!defense)continue;
        const from=[move.from[0]-part[2],move.from[1]-part[3]];
        const check=defense.captureChecks.find(entry=>same(entry.capture.from,from))??
          defenderCaptureSafety(board,{from,to:local,piece:move.piece},{context});
        if(!check.ok)return {kind:"unsafe-exposed-queen-capture",from:[...move.from],to:[...move.to],piece:move.piece,
          component:[...part],localSquare:[...local],classification:defense.originalClassification,unsafeInOriginalPosition:false,
          reason:"This register capture would free an originally blocked Black piece immediately or after a blocker moves.",captureSafety:check};
      }
      // The target can be arbitrarily far outside the drawn exposure halo.
      // Its capturer still must not vacate a pawn-blocking origin and thereby
      // free an original Black piece on the next turn.
      const reply=await this.newlyEnabledPawnViolation(game,move,{history,isCurrent,lookup});if(reply)return reply;
    }
    if(!move.piece?.endsWith("W")||move.captured!=="bishopsB"||!await this.gateBishop(move.to,history,lookup))return null;
    const entranceException=Boolean(await this.captureException(move));
    if(entranceException&&!stateQueen)return null;
    const attackers=await whitePieceAttackersAfter(game,move);
    let defenders=attackers;
    if(!stateQueen||entranceException){
      const mobileTarget=attackers.some(actor=>actor.piece==="bishopsB")&&await this.mobileGateBishop(move.to,history,lookup);
      defenders=[];
      let waivedPartner=false;
      for(const attacker of attackers){
        // The actual post-capture ray counts only when White's departure
        // did not uncover it. Both bishops need original mobile identities.
        const partner=mobileTarget&&attacker.piece==="bishopsB"&&gateBishopsGuardedBeforeCapture(move,attacker)&&await this.mobileGateBishop(attacker.from,history,lookup);
        if(entranceException?partner:!partner||waivedPartner)defenders.push(attacker);
        if(partner)waivedPartner=true;
      }
    }
    if(!stateQueen&&move.piece==="queensW"&&attackers.length===1&&attackers[0].piece==="pawnsB"&&this.store.manifest.fiftyMoveRule){
      const [x,y]=move.to,parts=await this.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y});
      // Only a single pawn physically defending from an original clock
      // guard square can qualify. The verifier checks its identity and
      // the complete three-ply exchange on the actual capture diagonal.
      const [px,py]=attackers[0].from;
      const clocks=parts.filter(([,id,u,v])=>((px-u===13&&py-v===27)||(px-u===9&&py-v===15))&&
        this.store.templates[id].source.startsWith("transitions/fifty_move_rule_gate"));
      if(clocks.length){
        const {verifiedHaltClockExchange}=await import("../../march/clock/victory-march-halt-clock.js");
        // An exchange can be checked again during physical replay. Use
        // the immutable moves behind the witnesses for the history index.
        // Keep the copied evidence for every editable or setup move.
        const fixed=replayOrigins.get(history)?.fixed;
        const played=fixed?history.map((entry,i)=>fixed[i]??entry):history;
        if(await verifiedHaltClockExchange(game,move,played,attackers,this,isCurrent,clocks,lookup))return null;
      }
    }
    return defenders.length?{kind:"defended-gate-bishop-capture",from:[...move.from],to:[...move.to],piece:move.piece,defenders}:null;
  }
  async remainingRegisterQueens(game,history=game.history){
    const markers=this.store.manifest?.markers?.registerQueens;if(!markers?.length)return null;
    let count=0;
    for(const origin of markers){
      let at=origin;
      for(const move of history){
        if(same(move.from,at)&&move.piece==="queensB")at=move.to;
        else if(same(move.to,at)&&move.captured==="queensB"){at=null;break;}
      }
      if(at&&await game.pieceAt(...at)==="queensB")count++;
    }
    return count;
  }
  async queenTargetDefenses(game,to,{history=game.history,isCurrent=()=>true,includeDefenderChain=true,includeHistory=true,lookup}={}){
    const version=game.positionVersion,current=()=>isCurrent()&&game.positionVersion===version;
    if(await game.pieceAt(...to)!=="queensB")return [];
    const origin=lookup?.matches(history)?lookup.originAt(to,"queensB"):originalOrigin(to,"queensB",history);
    if(origin&&await this.initiallyImmobile(origin,"queensB"))return [];
    const marked=origin&&this.store.manifest?.markers?.registerQueens?.some(at=>same(at,origin));
    // Policy needs the safe capturers for this ply. Only the inspector
    // needs the diagnostic sequence for later captures on the same square.
    const remainingQueenBudget=marked&&includeDefenderChain?await this.remainingRegisterQueens(game,history):null;
    const [x,y]=to,parts=await this.store.componentsFor({minX:x-1,maxX:x+1,minY:y-1,maxY:y+1}),result=[];
    for(const part of parts){
      if(!current())break;
      const template=this.store.templates[part[1]],local=[x-part[2],y-part[3]];
      if(!template||local[0]<-1||local[0]>template.width||local[1]<-1||local[1]>template.height)continue;
      if(excludesExposure(template))continue;
      let exposure=unexposed;
      if(includeDefenderChain || canBeOriginallyExposed(template,local)){
        exposure=!includeDefenderChain&&this.exposureCache?await this.exposureCache.get(template,current):cachedExposedSquares(template);
      }
      if(!current())break;
      if(!exposure)throw new DOMException("Exposure request cancelled.","AbortError");
      const initial=exposure.defenses.get(key(local));
      if(initial?.classification==="unsafe"){result.push({part,template,local,defense:{...initial,unsafeInOriginalPosition:true},originallyExposed:true});continue;}
      const worldBounds={minX:part[2]-2,maxX:part[2]+template.width+1,minY:part[3]-2,maxY:part[3]+template.height+1};
      const components=await this.store.componentsFor(worldBounds);
      if(!current())break;
      const visible=this.store.visiblePieces(worldBounds,game.removed,game.dynamic,30000,components);
      if(visible.truncated){result.push({part,template,local,incomplete:true});continue;}
      const shifted=at=>at?.map((n,i)=>n-part[i+2]);
      const board=new Map(visible.pieces.map(([a,b,piece])=>[key([a-part[2],b-part[3]]),piece]));
      const localHistory=includeHistory?history.map(move=>({...move,from:shifted(move.from),to:shifted(move.to)})):null;
      const context=createDefenderSafetyContext(template,{board,history:localHistory??history,
        historyOffset:includeHistory?null:part.slice(2,4),lookup});
      const bounds={minX:-2,minY:-2,maxX:template.width+1,maxY:template.height+1};
      const defense=exposedDefenseAt(template,local,{board,bounds,context,remainingQueenBudget,original:exposure});
      result.push({part,template,local,defense,originallyExposed:Boolean(initial),board,history:localHistory,context});
    }
    return result;
  }
  async captureException(move){
    if(!move.piece?.endsWith("W")||!['bishopsB','pawnsB'].includes(move.captured))return null;
    const [x,y]=move.to,parts=await this.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y});
    return parts.flatMap(part=>authoredWhiteCaptureExceptions(this.store.templates[part[1]]?.source,[part[2],part[3]]))
      .find(rule=>isAuthoredWhiteCapture(move,[rule]))??null;
  }
  async haltRule(origin,piece){
    if(piece!=="kingsB"&&piece!=="rooksB")return null;
    const signature=`${piece}@${key(origin)}`;if(this.haltRules.has(signature))return this.haltRules.get(signature);
    const [x,y]=origin,parts=await this.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y});
    const part=parts.find(part=>this.store.templates[part[1]]?.source==="state_caps/halt_state_top.txt"
      &&same(origin,[part[2]+25,part[3]+(piece==="kingsB"?19:20)]));
    const rule=part?{origin:[...origin],squares:(piece==="kingsB"?[[25,19],[25,18]]:[[25,20],[25,19]])
      .map(at=>[at[0]+part[2],at[1]+part[3]])}:null;
    this.haltRules.set(signature,rule);return rule;
  }
  async actorMoveViolation(move,history){
    if(!blackNonPawn(move.piece)||!offsets(move.piece).length)return null;
    const origin=originalOrigin(move.from,move.piece,history);if(!origin)return null;
    const rookShuffle=move.piece==="rooksB"?await this.haltRule(origin,move.piece):null;
    if(rookShuffle){
      return allowedInvariantActorMove({piece:move.piece,rookShuffle},move)?null:
        {kind:"halt-rook-left-shuffle",piece:move.piece,origin:[...origin],from:[...move.from],move:{...move}};
    }
    return await this.initiallyImmobile(origin,move.piece)?
      {kind:"initially-immobile-black-piece-moved",piece:move.piece,origin:[...origin],from:[...move.from],
        moves:[{from:[...move.from],to:[...move.to],piece:move.piece}]}:null;
  }
  async kingInsideShuffle(checked){
    const last=replayOrigins.get(checked.refs).lastKing;
    if(!last)return true;
    if(last.inside===undefined){
      const rule=last.origin&&await this.haltRule(last.origin,"kingsB");
      last.inside=!rule||rule.squares.some(square=>same(square,last.move.to));
    }
    return last.inside;
  }
  async couldUnblock(square){
    const id=key(square);
    if(this.blockingSquares.has(id))return this.blockingSquares.get(id);
    let possible=false;
    for(const [dx,dy] of [...adjacent,...knights]){
      const at=[square[0]-dx,square[1]-dy],piece=await this.initial.pieceAt(...at);
      if(blackNonPawn(piece)&&offsets(piece).some(offset=>offset[0]===dx&&offset[1]===dy)
        &&await this.initiallyImmobile(at,piece)){possible=true;break;}
    }
    this.blockingSquares.set(id,possible);
    if(this.blockingSquares.size>8192)this.blockingSquares.delete(this.blockingSquares.keys().next().value);
    return possible;
  }
  async changedPositionViolation(game,squares,history,isCurrent,allowPendingKingCapture=true,physicalQuiet=false,lookup){
    if(!lookup?.matches(history))lookup=null;
    // Both endpoints of this quiet move were checked against its actual board.
    // It preserves every identity. An original immobile actor cannot have left
    // its initial square on a checked prefix, except the exempt HALT rook.
    // Only the vacancy of a Black piece can give such an actor its first step.
    if(physicalQuiet){
      const move=history.at(-1);
      if(move.piece.endsWith("W")||!await this.couldUnblock(move.from))return null;
    }
    // A setup must not make a protected original disappear and then call its
    // relocated replacement a new, already-mobile actor. Actual recorded
    // captures may remove an original; arbitrary sparse setup edits may not.
    const replay=replayOrigins.get(history);
    for(const [id,origin] of new Map(squares.map(at=>[key(at),at]))){
      if(!isCurrent())return null;
      const piece=await this.initial.pieceAt(...origin);
      if(!blackNonPawn(piece))continue;
      const immobile=await this.initiallyImmobile(origin,piece);
      const gate=piece==="bishopsB"&&await this.gateBishop(origin,[]);
      const king=piece==="kingsB"&&await this.haltRule(origin,piece);
      const rookShuffle=piece==="rooksB"&&await this.haltRule(origin,piece);
      if(!immobile&&!gate&&!king&&!rookShuffle)continue;
      let at=origin,moved=false,forbiddenRookMove=null;
      // actorMoveViolation already verified every move of a physical
      // replay, including the HALT rook's shuttle. A lookahead with an
      // unverified prefix can only use the shortcut for mobile actors.
      if(replay?.actors)at=replay.actors.has(id)?replay.actors.get(id):origin;
      else if(lookup && !immobile && !rookShuffle)at=lookup.matchingPositionOf(origin,piece);
      else for(const played of history){
        if(same(played.from,at)&&played.piece===piece){
          if(rookShuffle&&!allowedInvariantActorMove({piece,rookShuffle},played))forbiddenRookMove??=played;
          at=played.to;moved=true;
        }
        else if(same(played.to,at)&&played.captured===piece){at=null;break;}
      }
      if(forbiddenRookMove)return {kind:"halt-rook-left-shuffle",piece,origin:[...origin],from:at?[...at]:null,move:forbiddenRookMove};
      if(!at)continue;
      if(moved&&immobile&&!rookShuffle)return {kind:"initially-immobile-black-piece-moved",piece,origin:[...origin],from:[...at]};
      if(await game.pieceAt(...at)!==piece)return {kind:"release-actor-identity-unknown",piece,origin:[...origin],from:[...at]};
      if(king&&!king.squares.some(square=>same(square,at))){const last=history.at(-1);
        if(!allowPendingKingCapture||last?.piece!=="kingsB"||!same(last.to,at))return {kind:"halt-king-left-shuffle",piece,origin:[...origin],from:[...at]};}
    }
    const candidates=new Map();
    for(const square of squares)for(const [dx,dy]of [[0,0],...adjacent,...knights]){
      const at=[square[0]+dx,square[1]+dy];candidates.set(key(at),at);
    }
    for(const at of candidates.values()){
      if(!isCurrent())return null;
      const piece=await game.pieceAt(...at);if(!blackNonPawn(piece)||!offsets(piece).length)continue;
      const origin=lookup?lookup.originAt(at,piece):originalOrigin(at,piece,history);if(!origin)continue;
      if(piece==="kingsB"){const rule=await this.haltRule(origin,piece),last=history.at(-1);
        if(rule&&!rule.squares.some(square=>same(square,at))&&(!allowPendingKingCapture||last?.piece!=="kingsB"||!same(last.to,at)))
          return {kind:"halt-king-left-shuffle",piece,origin:[...origin],from:[...at]};}
      if(!await this.initiallyImmobile(origin,piece))continue;
      // Availability alone is permitted for the original HALT rook. Its
      // actual history and proposed moves enforce the two-square shuttle.
      if(piece==="rooksB"&&await this.haltRule(origin,piece))continue;
      const moves=await this.mobility(game,at,piece);
      if(moves.length)return {kind:"initially-immobile-black-piece-mobile",piece,origin:[...origin],from:[...at],
        to:moves[0].to,destinations:moves.map(move=>move.to),moves};
    }
    // A quiet White reply may be far from the escaped king. Check the pending
    // king obligation independently of the changed-square mobility window.
    const lastKing=replay?replay.lastKing?.move:lookup?lookup.lastKing>=0&&history.at(lookup.lastKing):history.findLast(move=>move.piece==="kingsB");
    if(lastKing&&await game.pieceAt(...lastKing.to)==="kingsB"){
      const origin=replay?replay.lastKing.origin:lookup?lookup.originAt(lastKing.to,"kingsB")
        :originalOrigin(lastKing.from,"kingsB",history.slice(0,history.lastIndexOf(lastKing)));
      const rule=origin&&await this.haltRule(origin,"kingsB");
      if(rule&&!rule.squares.some(square=>same(square,lastKing.to))&&(!allowPendingKingCapture||history.at(-1)!==lastKing))
        return {kind:"halt-king-left-shuffle",piece:"kingsB",origin:[...origin],from:[...lastKing.to]};
    }
    return null;
  }
  // Take an independent board and a fixed prefix while live play continues.
  // A foreground inspection owns its state. Discard a speculative result if
  // that inspection has advanced, or if Undo/replay replaced any prefix move.
  async checkpointHistory(game,isCurrent=()=>true){
    const history=game.history,length=history.length,last=history[length-1];
    const prior=this.histories.get(game),priorLength=prior?.refs.length,priorTail=prior?.refs.at(-1);
    if(!length||game.store!==this.store||prior?.pending||prior?.failure)return false;
    const current=()=>isCurrent()&&game.history===history&&history[length-1]===last&&
      this.histories.get(game)===prior&&!prior?.pending&&!prior?.failure&&
      prior?.refs.length===priorLength&&prior?.refs.at(-1)===priorTail;
    if(!current())return false;
    const branch=new SparseGame(this.store);
    branch.restore(game);
    // Retain independently checked values. Editors can mutate coordinates,
    // captures and even a map in an earlier Undo snapshot in place.
    const seed=prior&&prior.copiedLength===prior.refs.length&&prior.refs.length<=length?prior:null;
    branch.history=seed?[...seed.refs]:[];
    let sliceStart=performance.now();
    for(let i=branch.history.length;i<length;i++){
      const entry=history[i];
      if(!entry||entry.deploy||entry.pass||entry.from?.length!==2||entry.to?.length!==2)return false;
      const checked=witnessedEntry(entry);
      if(!checked.before||checked.before.outcome)return false;
      branch.history.push(checked);
      if(i%128===0&&performance.now()-sliceStart>=8){
        await yieldViewerControl();if(!current())return false;sliceStart=performance.now();
      }
    }
    if(seed)this.histories.set(branch,replayState(this.store,seed));
    const result=await this.inspect(branch,{isCurrent:current});
    if(!result.ok||!current())return false;
    const checked=this.histories.get(branch);
    if(checked.refs.length!==length||matchingPrefix(checked,history)!==length){
      if(seed)seed.copiedLength=0;
      return false;
    }
    checked.copiedLength=length;
    this.histories.set(game,checked);
    checkpointPieceHistory(history,length);
    checkpointReleaseHistory(history,length);
    return true;
  }
  // A lookahead appends moves to the actual history. Copy the checked
  // prefix's board so advancing either history cannot affect the other.
  inheritCheckedHistory(game,branch){
    const checked=this.histories.get(game);
    if(this.histories.has(branch)||branch.store!==this.store||!checked||checked.failure||checked.pending||
      checked.refs.length>game.history.length||branch.history.length<game.history.length)return;
    // A second lookahead may be following a just-played reply. Require the
    // entire parent line, but leave its unchecked tail for inspect to replay.
    for(let i=checked.refs.length;i<game.history.length;i++)if(game.history[i]!==branch.history[i])return;
    if(matchingPrefix(checked,game.history,0,checked.refs.length,branch.history)!==checked.refs.length)return;
    this.histories.set(branch,replayState(this.store,checked));
    return true;
  }
  // A gate release can include captures, a pawn push and a rook move.
  // Only continue a private simulation after checking its complete White
  // sequence, including the actual captured pieces. A reply by Black, an
  // edited move or a different position requires its own normal replay.
  pathContinuation(game,decision,branch,lookup){
    const previous=trailBoards.get(decision);
    if(!previous||branch===game||branch.store!==this.store)return null;
    const state=this.histories.get(game),version=branch.positionVersion,history=branch.history;
    const {board,probe,path}=previous;
    const current=()=>{
      if(!candidateDecisions.get(decision)?.(game,this.histories.get(game))||
         branch.positionVersion!==version||probe.positionVersion!==previous.projected||
         history!==branch.history||!lookup?.matches(history))return false;
      let i=history.length;
      for(let leg=path;leg;leg=leg.parent){
        const m=history[--i];
        if(!m||m.deploy||m.pass||m.before||m.piece!==leg.piece||m.captured!==leg.captured||
           !same(m.from,leg.from)||!same(m.to,leg.to))return false;
      }
      return i===state.refs.length;
    };
    if(!current())return null;
    if(board!==branch){
      // A new fork must agree with the live prefix and the exact result
      // of the preceding move. A running trail only appends to its own line.
      if(matchingPrefix(state,game.history,0,state.refs.length,history)!==state.refs.length||
         !equalPosition(branch,probe))return null;
    }else if(version!==previous.version+1||history!==previous.history||history.at(-1)!==previous.move)return null;
    trailBoards.delete(decision);
    const token={};
    trailDecisions.set(token,{branch,state,current,probe,decision,path,lookup});
    return token;
  }
  // inspect() already tracked every original actor through the checked
  // moves. Query that map during a decision instead of walking all history
  // blocks for each new square. A fork, Undo or later append must keep the
  // original history lookup for the position where it was obtained.
  reuseDecisionOrigins(game,decision,lookup){
    const state=this.histories.get(game);
    if(!candidateDecisions.get(decision)?.(game,state)||!lookup?.matches(game.history))return;
    const refs=state.refs,index=replayOrigins.get(refs),length=refs.length,original=lookup.originAt;
    lookup.originAt=(at,piece)=>{
      if(refs.length!==length||replayOrigins.get(refs)!==index)return original(at,piece);
      const origin=originalPieceAt(index.origins,at,piece);
      return origin&&[...origin];
    };
  }
  finishDecision(game,decision){
    const state=this.histories.get(game);
    if(!candidateDecisions.get(decision)?.(game,state))return false;
    candidateDecisions.delete(decision);
    trailBoards.delete(decision);
    if(matchingPrefix(state,game.history)!==state.refs.length)return false;
    if(state.lookup?.matches(game.history))state.verifiedPrefix=state.lookup;
    return true;
  }
  async inspect(game,{move=null,isCurrent=()=>true,allowPendingKingCapture=true,afterCandidate,lookup,
    beginDecision=false,decision,checkpoint:yieldCheckpoint}={}){
    if(!isCurrent())return cancelled();
    let state=this.histories.get(game);
    const trail=trailDecisions.get(decision);
    if(trail){
      trailDecisions.delete(decision);
      if(trail.branch!==game||trail.lookup!==lookup||!trail.current()||!move?.piece?.endsWith("W"))return cancelled();
      return this.#candidate(game,{move,isCurrent,afterCandidate,lookup},trail.state,true,trail.decision,trail.probe,trail.path);
    }
    let shared=0;
    const guard=move&&candidateDecisions.get(decision);
    if(guard?.(game,state)){
      // Only an intermediate candidate on this decision's actual board. The
      // final proposal and a subsequent play each check the complete prefix.
      shared=state.refs.length;
    }else if(state?.pending){
      // An overlapping inspection needs its own arrays while the previous
      // request can still append to its replay.
      const prior=state.checkpoints.at(-1);
      if(prior){
        state={...state,probe:new SparseGame(this.store),refs:state.refs.slice(0,prior.ply),fixed:state.fixed.slice(0,prior.ply)};
        restoreCheckpoint(state,prior);
        this.histories.set(game,state);
        invalidateMarchHistory(game);
      }
    }else if(beginDecision&&yieldCheckpoint&&state?.refs.length>=2048){
      const guard=decisionGuard(game,state,isCurrent),current=()=>guard(game,this.histories.get(game));
      shared=await compareCheckedPrefix(state,game.history,current,yieldCheckpoint);
      if(shared<0||!current())return cancelled();
    }
    if(!state||state.pending||!rewindReplay(state,game,shared)){
      state=replayState(this.store);this.histories.set(game,state);
    }
    if(state.failure)return state.failure;
    const coldLength=game.history.length-state.refs.length;
    let lastYield=performance.now();
    for(let index=state.refs.length;index<game.history.length;index++){
      state.pending=true;
      const played=witnessedEntry(game.history[index]),prior=state.refs;
      const fail=(violation,extra)=>{
        if(state.refs.length===index)state.refs.push(played);
        state.pending=false;return state.failure=failed(violation,extra);
      };
      const before=readHistoricalPosition(played,prior.at(-1));
      if(before){
        if(before.removed&&!equalPosition(state.probe,before)){
          state.physical=false;
          const changed=[...new Set([...state.probe.removed,...state.probe.dynamic.keys(),...before.removed,...before.dynamic.keys()])]
            .map(at=>at.split(",").map(Number));
          state.probe.restore(before);
          const violation=await this.changedPositionViolation(state.probe,changed,prior,isCurrent);
          if(!isCurrent())return interrupted(this.histories,game,state);
          if(violation)return fail(violation,{setup:true,recordedPly:index});
        }
        state.probe.turn=before.turn;state.probe.halfmoves=before.halfmoves;state.probe.outcome=before.outcome;
      }
      const movedActor=await this.actorMoveViolation(played,prior);
      if(!isCurrent())return interrupted(this.histories,game,state);
      if(movedActor)return fail(movedActor,{recordedPly:index+1});
      const forbidden=await this.captureViolation(state.probe,played,prior,{candidate:false,isCurrent});
      if(!isCurrent())return interrupted(this.histories,game,state);
      if(forbidden)return fail(forbidden,{recordedPly:index+1});
      if(state.physical)state.physical=Boolean(played.piece&&played.from&&played.to&&!played.deploy&&!same(played.from,played.to)
        &&await state.probe.pieceAt(...played.from)===played.piece&&(await state.probe.pieceAt(...played.to)??null)===(played.captured??null));
      if(played.from&&played.to)state.probe.applySparseMove(played.from,played.to,played.piece,played.captured??null);
      appendPlayed(state,played);
      const violation=await this.changedPositionViolation(state.probe,[played.from,played.to].filter(Boolean),state.refs,isCurrent,true,
        state.physical&&!played.captured&&await this.kingInsideShuffle(state));
      if(!isCurrent())return interrupted(this.histories,game,state);
      if(violation)return fail(violation,{recordedPly:index+1});
      // Short Undo and alternate continuations normally differ at the tail.
      // Keep only nearby boards. All points share the same verified refs,
      // so a cold audit never copies the growing prefix for every checkpoint.
      if(state.refs.length%128===0&&game.history.length-state.refs.length<=256)checkpoint(state);
      if(performance.now()-lastYield>=8){await yieldViewerControl();if(!isCurrent())return interrupted(this.histories,game,state);lastYield=performance.now();}
    }
    state.pending=false;
    if(coldLength>=256)checkpoint(state);
    // Explicit editor/setup overrides are not an excuse to redefine the
    // original baseline. Inspect their changed neighborhoods separately.
    const sameBoard=matchesReplay(game,state.probe);
    if(!sameBoard){
      const changed=[...new Set([...game.removed,...game.dynamic.keys(),...state.probe.removed,...state.probe.dynamic.keys()])].map(at=>at.split(",").map(Number));
      const violation=await this.changedPositionViolation(game,changed,game.history,isCurrent);
      if(!isCurrent())return cancelled();if(violation)return failed(violation,{setup:true});
    }
    if(!move){
      if(!allowPendingKingCapture){const last=game.history.at(-1);
        if(last?.piece==="kingsB"){const violation=await this.changedPositionViolation(game,[last.from,last.to],game.history,isCurrent,false);
          if(violation)return failed(violation);}}
      if(beginDecision){
        const token={};
        candidateDecisions.set(token,decisionGuard(game,state,isCurrent));
        return {ok:true,decision:token,lookup:extendCheckedPieceHistory(state.verifiedPrefix,game.history)};
      }
      return {ok:true};
    }
    // A subsequently committed proposal still checks every editable history
    // field above. If they match, its origin index is the same one already
    // verified for that prefix. An append or rewind drops it immediately.
    if(lookup?.matches(game.history)&&guard?.(game,state))state.lookup=lookup;
    else if(!lookup && state.lookup?.matches(game.history))lookup=state.lookup;
    return this.#candidate(game,{move,isCurrent,afterCandidate,lookup},state,sameBoard,guard?.(game,state)?decision:null);
  }
  async #candidate(game,{move,isCurrent,afterCandidate,lookup},state,sameBoard,decision,probe,path){
    const forbidden=await this.captureViolation(game,move,game.history,{isCurrent,lookup});
    if(!isCurrent())return cancelled();if(forbidden)return failed(forbidden,{rejectedCandidate:move});
    const movedActor=await this.actorMoveViolation(move,game.history);
    if(!isCurrent())return cancelled();if(movedActor)return failed(movedActor,{rejectedCandidate:move});
    const track=decision && afterCandidate?.readOnlyHistory && lookup?.matches(game.history);
    const physical=sameBoard && state.physical && move.piece?.endsWith("W")
      && (!move.captured || track && move.captured.endsWith("B") && move.captured!=="kingsB")
      && await game.pieceAt(...move.from)===move.piece && (await game.pieceAt(...move.to)??null)===(move.captured??null);
    const quiet=physical && !move.captured && await this.kingInsideShuffle(state);
    // changedPositionViolation already accepts a verified quiet White
    // move. Only an additional candidate audit needs a projected board.
    if(quiet&&!afterCandidate)return isCurrent()?{ok:true}:cancelled();
    // A verified trail hands its previous landing to exactly one next
    // step. Ordinary candidates keep independent copies of their board.
    if(probe)probe.rayCache.clear();
    else{probe=new SparseGame(this.store);probe.restore(game);}
    probe.applySparseMove(move.from,move.to,move.piece,move.captured??null);
    const projected=probe.positionVersion;
    const changed=[move.from,move.to],after=appendPieceHistory(game.history,move,lookup,!afterCandidate||afterCandidate.readOnlyHistory);
    const violation=await this.changedPositionViolation(probe,changed,after.history,isCurrent,true,quiet,after.lookup)
      ?? await afterCandidate?.(probe,changed,after.history,isCurrent,{lookup:after.lookup});
    if(!isCurrent())return cancelled();
    if(violation)return failed(violation,{rejectedCandidate:move});
    if(track&&physical){
      const leg={from:[...move.from],to:[...move.to],piece:move.piece,captured:move.captured,parent:path};
      trailBoards.set(decision,{probe,projected,move,path:leg,board:game,version:game.positionVersion,history:game.history});
    }
    return {ok:true};
  }
  async newlyEnabledPawnViolation(game,move,{history=game.history,isCurrent=()=>true,onlyPush=false,afterCandidate,lookup}={}) {
    let next;
    // A new Black pawn move can arise only from the vacated White origin
    // (quiet push) or the newly White-occupied destination (capture). Test
    // these on the sparse world board, including adjoining components.
    const candidates=[{from:[move.from[0],move.from[1]+1],to:move.from}];
    if(!onlyPush)for(const dx of [-1,1])candidates.push({from:[move.to[0]+dx,move.to[1]+1],to:move.to});
    for(const reply of candidates){
      if(!isCurrent())return null;
      // White cannot create a Black pawn. Most open travel squares have
      // no candidate at all, so defer copying the board and move history.
      if(same(reply.from,move.to)||await game.pieceAt(...reply.from)!=="pawnsB")continue;
      const beforeTarget=await game.pieceAt(...reply.to);
      if(await game.validatePattern("pawnsB",reply.from,reply.to,beforeTarget))continue;
      // Each newly enabled pawn reply gets a private board. Play both
      // plies there instead of copying the entire sparse position twice.
      const probe=new SparseGame(this.store);probe.restore(game);
      probe.applySparseMove(move.from,move.to,move.piece,move.captured);
      const captured=await probe.pieceAt(...reply.to);
      if(!await probe.validatePattern("pawnsB",reply.from,reply.to,captured))continue;
      const actual={...reply,piece:"pawnsB",captured,side:"B"};
      const readOnly=!afterCandidate||afterCandidate.readOnlyHistory;
      next??=appendPieceHistory(history,move,lookup,readOnly);
      probe.applySparseMove(reply.from,reply.to,"pawnsB",captured);
      const changed=[reply.from,reply.to],replyState=appendPieceHistory(next.history,actual,next.lookup,readOnly);
      const violation=await this.changedPositionViolation(probe,changed,replyState.history,isCurrent,true,false,replyState.lookup)
        ?? await afterCandidate?.(probe,changed,replyState.history,isCurrent,{lookup:replyState.lookup});
      if(!isCurrent())return null;
      if(violation)return {kind:move.captured==="queensB"?"unsafe-register-queen-capture-reply":"unsafe-guardian-capture-reply",
        ...(move.captured!=="queensB"?{reason:"This capture enables a Black pawn reply that frees a protected original piece."}:{}),
        from:[...move.from],to:[...move.to],piece:move.piece,blackReply:actual,violations:[violation],diagnosticMovesPlayed:false};
    }
    return null;
  }
  async exposedCaptureSafety(game,move,{isCurrent=()=>true,lookup,decision}={}) {
    const checked=await this.inspect(game,{move,isCurrent,lookup,decision});if(!checked.ok)return checked;
    const violation=await this.newlyEnabledPawnViolation(game,move,{isCurrent,lookup});
    if(!isCurrent())return cancelled();
    if(violation)return {ok:false,status:"unsafe-exposed-defender",guardianCaptureRejected:true,
      reason:"This exposed-square capture enables a Black pawn move that frees a protected original Black piece.",
      analysis:{rejectedCandidate:move,blackReply:violation.blackReply,violations:violation.violations}};
    return {ok:true};
  }
}
