import {chooseWhiteQueenRelease,DEFAULT_WHITE_RELEASE_LIMITS} from "./white-queen-release.js";
import {retryWhiteReleasePlanning,RELEASE_PLANNING_RETRY_LEVELS} from "./release-planning-budget.js";
import {compileWhiteCapturePolicy,chooseWhiteKingCapture,whiteRegisterQueenCaptureViolation} from "./white-strategy.js";
const capturePolicies=new WeakMap();

// The audit and interactive responders share this bounded planning schedule.
// Increasing a planning budget only retries an unresolved, concrete opening;
// it never supplies missing geometry, selects an authored input, or weakens a
// legality/confinement check. The caller retains every actual Black branch.
export function chooseWhiteQueenReleaseResponse(board,options={}, {
  choose=chooseWhiteQueenRelease,levels=RELEASE_PLANNING_RETRY_LEVELS,onAttempt=()=>{},
}={}) {
  const limits={...DEFAULT_WHITE_RELEASE_LIMITS,...options.limits};
  const terminal=chooseWhiteKingCapture(board,{history:options.history??[],stateQueenOrigins:[options.stateQueenOrigin??options.continuation?.stateQueenOrigin??options.stateQueen].filter(Boolean)});
  if(terminal)return {reply:terminal,attempts:[],initialMaxNodes:limits.maxNodes,maxPlanNodes:limits.maxNodes,rescued:false};
  const chooseAt=maxNodes=>{
    const reply=choose(board,{...options,limits:{...limits,maxNodes}});
    if(reply?.ok&&options.template&&board.get(reply.to?.join(","))==="queensB"){
      let policy=options.policy??capturePolicies.get(options.template);
      if(!policy){policy=compileWhiteCapturePolicy(options.template);capturePolicies.set(options.template,policy);}
      const violation=whiteRegisterQueenCaptureViolation(board,reply,policy,{history:options.history??[],remainingQueenBudget:options.remainingQueenBudget??null});
      if(violation)return {ok:false,status:"unsafe-exposed-queen-capture",invariantFailure:false,guardianCaptureRejected:true,
        reason:"White must leave the register queen on its unsafe square.",
        analysis:{stage:"unsafe-exposed-queen-capture",rejectedCandidate:reply,violations:[violation],candidatePlayed:false}};
    }
    return reply;
  };
  const initial=chooseAt(limits.maxNodes);
  // Preserve the ordinary chooser's validation diagnostics for bad requests.
  if(!Number.isSafeInteger(limits.maxNodes)||limits.maxNodes<1)
    return {reply:initial,attempts:[],initialMaxNodes:limits.maxNodes,maxPlanNodes:limits.maxNodes,rescued:false};
  return retryWhiteReleasePlanning(initial,{initialMaxNodes:limits.maxNodes,continuation:options.continuation,
    levels,choose:chooseAt,onAttempt});
}
