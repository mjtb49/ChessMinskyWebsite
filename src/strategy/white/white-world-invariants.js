import {SparseGame} from "../../chess/game.js";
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
function originalOrigin(at,piece,history){
  for(let i=history.length-1;i>=0;i--){const move=history[i];
    if(same(move.to,at)){if(move.piece!==piece||move.deploy||!move.from)return null;at=move.from;}
    else if(same(move.from,at))return null;
  }return at;
}
function equalPosition(a,b){
  return a.removed.size===b.removed.size&&a.dynamic.size===b.dynamic.size
    &&[...a.removed].every(at=>b.removed.has(at))&&[...a.dynamic].every(([at,piece])=>b.dynamic.get(at)===piece);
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
  async gateBishop(at,history){
    const origin=originalOrigin(at,"bishopsB",history);if(!origin)return false;
    const signature=key(origin);if(this.gates.has(signature))return this.gates.get(signature);
    const [x,y]=origin,parts=await this.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y});
    let gate=false;
    for(const part of parts){const template=this.store.templates[part[1]];
      if(!template||x<part[2]||x>=part[2]+template.width||y<part[3]||y>=part[3]+template.height)continue;
      const policy=await this.policyFor(template);
      if(policy?.gateBishopOrigins?.some(p=>same([p[0]+part[2],p[1]+part[3]],origin))){gate=true;break;}
    }
    this.gates.set(signature,gate);if(this.gates.size>512)this.gates.delete(this.gates.keys().next().value);
    return gate;
  }
  async mobileGateBishop(at,history){
    const origin=originalOrigin(at,"bishopsB",history);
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
  async captureViolation(game,move,history,{candidate=true,isCurrent=()=>true}={}){
    if(!move.piece?.endsWith("W")||!move.captured?.endsWith("B")||move.captured==="kingsB")return null;
    const {restriction,unrestricted}=await this.captureTarget(move.to);
    if(restriction)return {kind:"static-capture-restriction",from:move.from,to:move.to,piece:move.piece,
      restriction,reason:staticCaptureRestrictionReason(restriction)};
    const stateQueenOrigin=this.store.manifest.markers?.whiteQueenStart;
    const stateQueen=move.piece==="queensW"&&stateQueenOrigin&&same(originalOrigin(move.from,"queensW",history),stateQueenOrigin);
    const last=history.at(-1);
    if(candidate&&move.captured!=="queensB"){
      const bishopRecapture=!stateQueen&&move.captured==="bishopsB"&&last?.piece==="bishopsB"&&last.captured==="pawnsW"&&same(last.to,move.to);
      const pawn=[move.from[0],move.from[1]+1];
      if(bishopRecapture||!same(move.to,pawn)&&await game.pieceAt(...pawn)==="pawnsB"){
        const reply=await this.newlyEnabledPawnViolation(game,move,{history,onlyPush:!bishopRecapture,isCurrent});if(reply)return reply;
      }
    }
    if(unrestricted)return move.captured==="queensB"?this.newlyEnabledPawnViolation(game,move,{history,isCurrent}):null;
    if(stateQueen&&move.captured==="pawnsB"){
      for(const defender of await whitePieceAttackersAfter(game,move))if(defender.piece==="bishopsB"&&await this.mobileGateBishop(defender.from,history))
        return {kind:"gate-bishop-defends-pawn",from:move.from,to:move.to,piece:move.piece,defender,
          reason:"The state queen cannot capture a Black pawn defended by an original mobile gate bishop."};
    }
    if(move.piece?.endsWith("W")&&move.captured==="queensB"){
      const contexts=await this.queenTargetDefenses(game,move.to,{history,isCurrent,includeDefenderChain:false});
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
      const reply=await this.newlyEnabledPawnViolation(game,move,{history,isCurrent});if(reply)return reply;
    }
    if(!move.piece?.endsWith("W")||move.captured!=="bishopsB"||!await this.gateBishop(move.to,history))return null;
    const entranceException=Boolean(await this.captureException(move));
    if(entranceException&&!stateQueen)return null;
    const attackers=await whitePieceAttackersAfter(game,move);
    let defenders=attackers;
    if(!stateQueen||entranceException){
      const mobileTarget=attackers.some(actor=>actor.piece==="bishopsB")&&await this.mobileGateBishop(move.to,history);
      defenders=[];
      let waivedPartner=false;
      for(const attacker of attackers){
        // The actual post-capture ray counts only when White's departure
        // did not uncover it. Both bishops need original mobile identities.
        const partner=mobileTarget&&attacker.piece==="bishopsB"&&gateBishopsGuardedBeforeCapture(move,attacker)&&await this.mobileGateBishop(attacker.from,history);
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
        if(await verifiedHaltClockExchange(game,move,history,attackers,this,isCurrent,clocks))return null;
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
  async queenTargetDefenses(game,to,{history=game.history,isCurrent=()=>true,includeDefenderChain=true}={}){
    const version=game.positionVersion,current=()=>isCurrent()&&game.positionVersion===version;
    if(await game.pieceAt(...to)!=="queensB")return [];
    const origin=originalOrigin(to,"queensB",history);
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
      const localHistory=history.map(move=>({...move,from:shifted(move.from),to:shifted(move.to)}));
      const context=createDefenderSafetyContext(template,{board,history:localHistory});
      const bounds={minX:-2,minY:-2,maxX:template.width+1,maxY:template.height+1};
      const defense=exposedDefenseAt(template,local,{board,bounds,history:localHistory,context,remainingQueenBudget,original:exposure});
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
  async changedPositionViolation(game,squares,history,isCurrent,allowPendingKingCapture=true){
    // A setup must not make a protected original disappear and then call its
    // relocated replacement a new, already-mobile actor. Actual recorded
    // captures may remove an original; arbitrary sparse setup edits may not.
    for(const origin of new Map(squares.map(at=>[key(at),at])).values()){
      if(!isCurrent())return null;
      const piece=await this.initial.pieceAt(...origin);
      if(!blackNonPawn(piece))continue;
      const immobile=await this.initiallyImmobile(origin,piece);
      const gate=piece==="bishopsB"&&await this.gateBishop(origin,[]);
      const king=piece==="kingsB"&&await this.haltRule(origin,piece);
      const rookShuffle=piece==="rooksB"&&await this.haltRule(origin,piece);
      if(!immobile&&!gate&&!king&&!rookShuffle)continue;
      let at=origin,moved=false,forbiddenRookMove=null;
      for(const played of history){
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
      const origin=originalOrigin(at,piece,history);if(!origin)continue;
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
    const lastKing=history.findLast(move=>move.piece==="kingsB");
    if(lastKing&&await game.pieceAt(...lastKing.to)==="kingsB"){
      const index=history.lastIndexOf(lastKing),origin=originalOrigin(lastKing.from,"kingsB",history.slice(0,index));
      const rule=origin&&await this.haltRule(origin,"kingsB");
      if(rule&&!rule.squares.some(square=>same(square,lastKing.to))&&(!allowPendingKingCapture||history.at(-1)!==lastKing))
        return {kind:"halt-king-left-shuffle",piece:"kingsB",origin:[...origin],from:[...lastKing.to]};
    }
    return null;
  }
  // A lookahead appends moves to the actual history. Copy the checked
  // prefix's board so advancing either history cannot affect the other.
  inheritCheckedHistory(game,branch){
    const checked=this.histories.get(game);
    if(this.histories.has(branch)||branch.store!==this.store||!checked||checked.failure||
      checked.refs.length!==game.history.length||!checked.refs.every((entry,i)=>entry===game.history[i]&&entry===branch.history[i]))return;
    const probe=new SparseGame(this.store);
    probe.restore(checked.probe);
    this.histories.set(branch,{refs:[...checked.refs],probe,failure:null});
  }
  async inspect(game,{move=null,isCurrent=()=>true,allowPendingKingCapture=true,afterCandidate}={}){
    if(!isCurrent())return cancelled();
    let state=this.histories.get(game);
    if(!state||state.refs.length>game.history.length||state.refs.some((entry,index)=>entry!==game.history[index])){
      state={refs:[],probe:new SparseGame(this.store),failure:null};this.histories.set(game,state);
    }
    if(state.failure)return state.failure;
    for(let index=state.refs.length;index<game.history.length;index++){
      const played=game.history[index],prior=game.history.slice(0,index);
      if(played.before){
        const changed=!equalPosition(state.probe,played.before)?[...new Set([...state.probe.removed,...state.probe.dynamic.keys(),
          ...played.before.removed,...played.before.dynamic.keys()])].map(at=>at.split(",").map(Number)):null;
        state.probe.restore(played.before);
        if(changed){const violation=await this.changedPositionViolation(state.probe,changed,prior,isCurrent);
          if(!isCurrent())return cancelled();
          if(violation){state.refs.push(played);return state.failure=failed(violation,{setup:true,recordedPly:index});}}
      }
      const movedActor=await this.actorMoveViolation(played,prior);
      if(!isCurrent())return cancelled();
      if(movedActor){state.refs.push(played);return state.failure=failed(movedActor,{recordedPly:index+1});}
      const forbidden=await this.captureViolation(state.probe,played,prior,{candidate:false,isCurrent});
      if(!isCurrent())return cancelled();
      if(forbidden){state.refs.push(played);return state.failure=failed(forbidden,{recordedPly:index+1});}
      if(played.from&&played.to)state.probe.applySparseMove(played.from,played.to,played.piece,played.captured??null);
      const violation=await this.changedPositionViolation(state.probe,[played.from,played.to].filter(Boolean),game.history.slice(0,index+1),isCurrent);
      if(!isCurrent())return cancelled();
      state.refs.push(played);
      if(violation)return state.failure=failed(violation,{recordedPly:index+1});
      if(index%16===15)await new Promise(resolve=>setTimeout(resolve,0));
    }
    // Explicit editor/setup overrides are not an excuse to redefine the
    // original baseline. Inspect their changed neighborhoods separately.
    if(!equalPosition(state.probe,game)){
      const changed=[...new Set([...game.removed,...game.dynamic.keys(),...state.probe.removed,...state.probe.dynamic.keys()])].map(at=>at.split(",").map(Number));
      const violation=await this.changedPositionViolation(game,changed,game.history,isCurrent);
      if(!isCurrent())return cancelled();if(violation)return failed(violation,{setup:true});
    }
    if(!move){
      if(!allowPendingKingCapture){const last=game.history.at(-1);
        if(last?.piece==="kingsB"){const violation=await this.changedPositionViolation(game,[last.from,last.to],game.history,isCurrent,false);
          if(violation)return failed(violation);}}
      return {ok:true};
    }
    const forbidden=await this.captureViolation(game,move,game.history,{isCurrent});
    if(!isCurrent())return cancelled();if(forbidden)return failed(forbidden,{rejectedCandidate:move});
    const movedActor=await this.actorMoveViolation(move,game.history);
    if(!isCurrent())return cancelled();if(movedActor)return failed(movedActor,{rejectedCandidate:move});
    const probe=new SparseGame(this.store);probe.restore(game.snapshot());probe.applySparseMove(move.from,move.to,move.piece,move.captured??null);
    const changed=[move.from,move.to],history=[...game.history,move];
    const violation=await this.changedPositionViolation(probe,changed,history,isCurrent)
      ?? await afterCandidate?.(probe,changed,history,isCurrent);
    if(!isCurrent())return cancelled();return violation?failed(violation,{rejectedCandidate:move}):{ok:true};
  }
  async newlyEnabledPawnViolation(game,move,{history=game.history,isCurrent=()=>true,onlyPush=false,afterCandidate}={}) {
    const after=new SparseGame(this.store);after.restore(game.snapshot());
    after.applySparseMove(move.from,move.to,move.piece,move.captured);
    const afterHistory=[...history,move];
    // A new Black pawn move can arise only from the vacated White origin
    // (quiet push) or the newly White-occupied destination (capture). Test
    // these on the sparse world board, including adjoining components.
    const candidates=[{from:[move.from[0],move.from[1]+1],to:move.from}];
    if(!onlyPush)for(const dx of [-1,1])candidates.push({from:[move.to[0]+dx,move.to[1]+1],to:move.to});
    for(const reply of candidates){
      if(!isCurrent())return null;
      if(await after.pieceAt(...reply.from)!=="pawnsB")continue;
      const captured=await after.pieceAt(...reply.to),beforeTarget=await game.pieceAt(...reply.to);
      if(!await after.validatePattern("pawnsB",reply.from,reply.to,captured)
        ||await game.validatePattern("pawnsB",reply.from,reply.to,beforeTarget))continue;
      const actual={...reply,piece:"pawnsB",captured,side:"B"};
      const probe=new SparseGame(this.store);probe.restore(after.snapshot());
      probe.applySparseMove(reply.from,reply.to,"pawnsB",captured);
      const changed=[reply.from,reply.to],replyHistory=[...afterHistory,actual];
      const violation=await this.changedPositionViolation(probe,changed,replyHistory,isCurrent)
        ?? await afterCandidate?.(probe,changed,replyHistory,isCurrent);
      if(!isCurrent())return null;
      if(violation)return {kind:move.captured==="queensB"?"unsafe-register-queen-capture-reply":"unsafe-guardian-capture-reply",
        ...(move.captured!=="queensB"?{reason:"This capture enables a Black pawn reply that frees a protected original piece."}:{}),
        from:[...move.from],to:[...move.to],piece:move.piece,blackReply:actual,violations:[violation],diagnosticMovesPlayed:false};
    }
    return null;
  }
  async exposedCaptureSafety(game,move,{isCurrent=()=>true}={}) {
    const checked=await this.inspect(game,{move,isCurrent});if(!checked.ok)return checked;
    const violation=await this.newlyEnabledPawnViolation(game,move,{isCurrent});
    if(!isCurrent())return cancelled();
    if(violation)return {ok:false,status:"unsafe-exposed-defender",guardianCaptureRejected:true,
      reason:"This exposed-square capture enables a Black pawn move that frees a protected original Black piece.",
      analysis:{rejectedCandidate:move,blackReply:violation.blackReply,violations:violation.violations}};
    return {ok:true};
  }
}
