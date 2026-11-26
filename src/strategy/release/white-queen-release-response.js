import {chooseWhiteQueenRelease,DEFAULT_WHITE_RELEASE_LIMITS} from "./white-queen-release.js";
import {retryWhiteReleasePlanning,RELEASE_PLANNING_RETRY_LEVELS} from "./release-planning-budget.js";
import {chooseWhiteKingCapture,whiteCaptureViolation,rejectedWhiteCapture} from "../white/white-strategy.js";

// Physical play and the ordinary audit use the same finite rule selector.
// An explicitly injected diagnostic chooser can still exercise search budgets.
export function chooseWhiteQueenReleaseResponse(board,options={}, {
  choose=chooseWhiteQueenRelease,levels=RELEASE_PLANNING_RETRY_LEVELS,onAttempt=()=>{},
}={}) {
  const limits={...DEFAULT_WHITE_RELEASE_LIMITS,...options.limits};
  if(choose===chooseWhiteQueenRelease){
    // The physical chooser checks terminal captures before invariants and
    // validates each selected capture, including any alternative it returns.
    const reply=choose(board,{...options,fixedRoutes:true,limits});
    return {reply,attempts:[],initialMaxNodes:limits.maxNodes,maxPlanNodes:limits.maxNodes,rescued:false};
  }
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
