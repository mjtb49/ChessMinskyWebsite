export const RELEASE_PLANNING_RETRY_LEVELS=Object.freeze([256,1024,4096]);

// A failed bounded plan is not a counterexample. Retry only when a concrete
// opening still exists, leaving move selection, actual play and all Black
// reply branches to the caller. Context gaps and invariant failures do not
// become planning-budget problems.
export function retryWhiteReleasePlanning(initialReply,{
  initialMaxNodes,continuation=null,levels=RELEASE_PLANNING_RETRY_LEVELS,
  choose,onAttempt=()=>{},
}={}) {
  if(!Number.isSafeInteger(initialMaxNodes)||initialMaxNodes<1)throw new Error("Invalid initial White planning budget");
  if(!Array.isArray(levels)||levels.some((value,index)=>!Number.isSafeInteger(value)||value<1||index>0&&value<=levels[index-1]))
    throw new Error("White planning retry levels must be increasing positive integers");
  if(typeof choose!=="function")throw new Error("White planning retries require a planner");
  const eligible=reply=>!reply?.ok&&!reply?.invariantFailure&&!reply?.endpointReached
    &&["inconclusive","no-local-candidate"].includes(reply?.status)
    &&Boolean(continuation?.opening||reply.candidateCount>0);
  let reply=initialReply;
  const attempts=[];
  for(const maxPlanNodes of levels){
    if(maxPlanNodes<=initialMaxNodes)continue;
    if(!eligible(reply))break;
    reply=choose(maxPlanNodes);
    const attempt={maxPlanNodes,ok:Boolean(reply?.ok),status:reply?.status??(reply?.ok?"supported":"unsupported"),
      ...(reply?.candidateCount!==undefined?{candidateCount:reply.candidateCount}:{}),
      ...(reply?.release?.expandedNodes!==undefined?{winningPlanExpandedNodes:reply.release.expandedNodes}:{})};
    attempts.push(attempt);onAttempt({...attempt});
  }
  return {reply,attempts,initialMaxNodes,maxPlanNodes:attempts.at(-1)?.maxPlanNodes??initialMaxNodes,
    rescued:!initialReply?.ok&&Boolean(reply?.ok)};
}
