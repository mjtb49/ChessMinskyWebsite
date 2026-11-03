import {SparseGame} from "./game.js";
import {whitePieceAttackersAfter} from "./white-mainline-continuation.js";
import {pieceMobilityOffsets as offsets,allowedInvariantActorMove} from "./release-invariants.js";
import {authoredWhiteCaptureExceptions,isAuthoredWhiteCapture} from "./white-guardian-exceptions.js";

const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];
const key=p=>p.join(",");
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
  return {ok:false,invariantFailure:true,status:"release-invariant-violation",reason:violation.kind==="defended-gate-bishop-capture"
    ?"White must not capture a defended gate bishop. The proposed capture is rejected."
    :violation.kind==="release-actor-identity-unknown"?"The setup removed or relocated a protected original Black piece without a recorded capture. Its original identity cannot be verified."
    :violation.kind==="halt-king-left-shuffle"?"The HALT king left its two shuffle squares without an immediate White capture."
    :violation.kind==="halt-rook-left-shuffle"?"The original HALT rook moved outside its two shuffle squares."
    :"An initially immobile Black non-pawn piece has gained a legal move. This continuation violates the construction rule.",
    analysis:{stage:"release-invariants",violations:[violation],...extra}};
}

// The sparse board can contain billions of pieces. Initial immobility needs
// only the first step on each slider ray (or the eight knight destinations).
// A first gain of mobility can occur only next to a changed square. Checking
// those actors after every actual ply therefore avoids a whole-board scan.
export class WhiteWorldInvariants {
  constructor(store,{policyFor}){
    this.store=store;this.policyFor=policyFor;this.initial=new SparseGame(store);
    this.baseline=new Map();this.histories=new WeakMap();this.gates=new Map();this.haltRules=new Map();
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
  async captureViolation(game,move,history){
    if(!move.piece?.endsWith("W")||move.captured!=="bishopsB"||!await this.gateBishop(move.to,history))return null;
    if(await this.captureException(move))return null;
    const defenders=await whitePieceAttackersAfter(game,move);
    return defenders.length?{kind:"defended-gate-bishop-capture",from:[...move.from],to:[...move.to],piece:move.piece,defenders}:null;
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
  async inspect(game,{move=null,isCurrent=()=>true,allowPendingKingCapture=true}={}){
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
      const forbidden=await this.captureViolation(state.probe,played,prior);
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
    const forbidden=await this.captureViolation(game,move,game.history);
    if(!isCurrent())return cancelled();if(forbidden)return failed(forbidden,{rejectedCandidate:move});
    const movedActor=await this.actorMoveViolation(move,game.history);
    if(!isCurrent())return cancelled();if(movedActor)return failed(movedActor,{rejectedCandidate:move});
    const probe=new SparseGame(this.store);probe.restore(game.snapshot());probe.applySparseMove(move.from,move.to,move.piece,move.captured??null);
    const violation=await this.changedPositionViolation(probe,[move.from,move.to],[...game.history,move],isCurrent);
    if(!isCurrent())return cancelled();return violation?failed(violation,{rejectedCandidate:move}):{ok:true};
  }
}
