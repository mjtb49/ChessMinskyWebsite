import {finiteBlackReplies,inBounds} from "./finite-review-board.js";
import {releaseBoardMove as boardMove} from "./release-position-map.js";
import {compileComponentWhitePolicy} from "./component-white-policy.js";
import {compileReleaseInvariants,checkReleaseInvariants,releaseInvariantActorLocations,releaseSetupBoard} from "./release-invariants.js";
import {trackReleaseInvariantActors} from "./release-actor-tracking.js";
import {whiteReleaseInteriorTargets} from "./release-interior-targets.js";
import {authoredGateBishopGroups,chooseWhiteCapture} from "./white-strategy.js";

const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
const critical=[38,41],bridge=[36,41],wall=[27,32],pass={side:"B",pass:true};

export function isWhiteRepeatGateEntrance(source){
  return source==="transitions/transition_entrance_r_with_white_input.txt" ||
    source==="transitions/transition_entrance_l_with_white_input.txt";
}

export function hasRepeatGateCapture(history){
  return history.some(move=>move.piece==="queensW"&&move.captured==="pawnsB"&&
    same(move.from,[39,42])&&same(move.to,critical));
}

// The state queen can temporarily leave ah43 to capture the wall pawn.
// Check the actual Black turn before her return. A prescribed guardian
// capture can delay it and requires the same check from the new position.
function returnAvailable(board,options,bounds,original,{safeMove,safeBishopCaptures,guardianReplySafety,queenOpenedBy,attacks}){
  let remaining=256;
  function check(position,history,diversions){
    for(const blackMove of [pass,...finiteBlackReplies(position,bounds)]){
      if(--remaining<0||!blackMove.pass&&!inBounds(blackMove.to,bounds))return false;
      if(same(blackMove.to,critical))return false;
      const after=blackMove.pass?position:boardMove(position,blackMove.from,blackMove.to).board;
      const afterHistory=[...history,blackMove],current={...options,history:afterHistory,stateQueen:wall};
      if(!checkReleaseInvariants(after,current).ok||current.checkCandidateInteriors(after,afterHistory).length)return false;
      if(safeBishopCaptures(after,current).length)return false;
      const reply=chooseWhiteCapture(after,blackMove,current.policy,{baseline:current.baseline,actorLocations:current.actorLocations,history:afterHistory,excludedOrigins:[options.stateQueenOrigin]});
      if(reply.ok){
        const guardian=safeMove(after,reply,current,{nonStateQueenEndpoint:reply.piece==="queensW"});
        if(!guardian||!guardianReplySafety(after,reply,current).ok)return false;
        if(reply.piece==="queensW"){
          if(!reply.actorOrigin||same(reply.actorOrigin,options.stateQueenOrigin)||original.get(reply.actorOrigin.join())!=="queensW")return false;
          continue;
        }
        if(queenOpenedBy(after,guardian,[guardian.move],current))continue;
        if(diversions>=2||!check(guardian.board,[...afterHistory,{...guardian.move,side:"W"}],diversions+1))return false;
        continue;
      }
      if(after.has(bridge.join()))return false;
      const back=safeMove(after,{from:wall,to:bridge,piece:"queensW"},current);
      if(!back||![critical,wall].every(hole=>attacks(back.board,bridge,"queensB",hole)))return false;
    }
    return true;
  }
  return check(board,options.history,0);
}

export function repeatGateWallPlan(board,options,limits,checks){
  const context=options.repeatGateContext,current=options.stateQueen;
  if(!context||!isWhiteRepeatGateEntrance(options.template.source)
    ||!same(current,critical)&&!same(current,bridge)
    ||board.get("31,32")!=="bishopsB"&&board.get("38,39")!=="bishopsB"
    ||board.get("27,32")!=="pawnsB"||!hasRepeatGateCapture(options.history))return null;
  const layout=[[options.template.source,0,0],["transitions/horizontal_white_input_connector.txt",44,30],
    ["transitions/horizontal_white_input_connector.txt",88,30],["transitions/transition_exit_r_with_white_input.txt",132,28]];
  if(context.parts.length!==4||!layout.every(([source,x,y])=>context.parts.some(part=>part.source===source&&same(part.offset,[x,y]))))return null;
  for(const piece of board.values())if(piece==="queensB"||piece==="kingsB")return null;
  const initial=new Map(context.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  const policy=options.policy??compileComponentWhitePolicy(options.template,initial,context,{stateQueenOrigin:options.stateQueenOrigin});
  const baseline=options.baseline??compileReleaseInvariants(options.template,{initialBoard:initial,parts:context.parts,
    gateBishopGroups:context.parts.flatMap(part=>authoredGateBishopGroups(part.source)
      .map(group=>group.map(at=>at.map((n,i)=>n+part.offset[i]))))});
  if(board.get("31,32")!=="bishopsB"){
    // The same gate bishop can answer Qxah43 by leaving gamma for (38,39).
    // Authenticate it even in a phase that starts with the bishop relocated.
    const bishop=baseline.gateActors.find(actor=>same(actor.origin,[39,40])&&!actor.initiallyImmobile);
    if(!bishop)return null;
    const starts=options.actorLocations??releaseInvariantActorLocations(releaseSetupBoard(board,options.history),{baseline});
    const [tracked]=trackReleaseInvariantActors([bishop],starts,options.history);
    if(!same(tracked.at,[38,39]))return null;
  }
  const targets=whiteReleaseInteriorTargets({...options,baseline},board);
  if(!targets)return null;
  const checked={...options,policy,baseline,checkCandidateInteriors:targets};
  const holes=new Set([critical.join()]),sequence=[];
  const moves=[...(same(current,bridge)?[]:[[current,bridge,"queensW",null]]),
    [bridge,wall,"queensW","pawnsB"],[wall,bridge,"queensW",null],
    [[27,31],wall,"pawnsW",null],[[27,30],[27,31],"rooksW",null]];
  if(moves.length+1>limits.maxWhiteMoves)return null;
  let position=board,stateQueen=current;
  for(const [from,to,piece,captured]of moves){
    if((position.get(to.join())??null)!==captured)return null;
    const before={board:position,stateQueen,sequence,cleared:holes},history=[...options.history,...sequence];
    const next=checks.safeMove(position,{from,to,piece},{...checked,stateQueen,history});
    if(!next)return null;
    if(same(from,bridge)&&same(to,wall)){
      if(!returnAvailable(next.board,{...checked,stateQueen:wall,history:[...history,{...next.move,side:"W"}]},context.bounds,initial,checks))return null;
    }else if(!checks.preservesClearanceDefense(before,next,checked))return null;
    sequence.push(next.move);
    if(next.move.captured)holes.add(to.join());
    if(piece!=="queensW")holes.add(from.join());
    const freed=checks.queenOpenedBy(position,next,sequence,checked);
    if(freed)return [...sequence,freed];
    position=next.board;stateQueen=next.stateQueen;
  }
  return null;
}
