import {chooseWhiteQueenRelease,DEFAULT_WHITE_RELEASE_LIMITS} from "./white-queen-release.js";
import {retryWhiteReleasePlanning,RELEASE_PLANNING_RETRY_LEVELS} from "./release-planning-budget.js";
import {chooseWhiteKingCapture,whiteCaptureViolation,rejectedWhiteCapture} from "./white-strategy.js";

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
    const violation=reply?.ok&&options.template&&whiteCaptureViolation(board,reply,options.policy,options);
    if(violation)return rejectedWhiteCapture(violation,reply);
    return reply;
  };
  const initial=chooseAt(limits.maxNodes);
  // Preserve the ordinary chooser's validation diagnostics for bad requests.
  if(!Number.isSafeInteger(limits.maxNodes)||limits.maxNodes<1)
    return {reply:initial,attempts:[],initialMaxNodes:limits.maxNodes,maxPlanNodes:limits.maxNodes,rescued:false};
  return retryWhiteReleasePlanning(initial,{initialMaxNodes:limits.maxNodes,continuation:options.continuation,
    levels,choose:chooseAt,onAttempt});
}
