import {compileBlackComponentBoundary,checkBlackComponentBoundary,trackBlackComponentActors} from "./black-component-boundary.js";
import {compileGateBishopEntranceGeometry,checkBlackPieceEntrances} from "./gate-bishop-entrance.js";

// Blue squares and physical component edges are separate author requirements.
// Blue: restricted non-pawn arrival fails; a restricted pawn must be captured
// next by White. Authored actor/pipe-pawn exceptions retain original identity.
// Edge: pawns may not reach original top/bottom rows; non-pawns any edge.
export function compileBlackComponentConfinement(template,{regions,parts=null,...options}={}){
  return {boundary:compileBlackComponentBoundary(template,{...options,parts}),
    entrances:compileGateBishopEntranceGeometry({regions,components:(parts??[]).filter(part=>part.regions)})};
}

export function checkBlackComponentConfinement(board,{baseline,history=[],allowPendingPawnCapture=true}={}){
  const trackedStates=trackBlackComponentActors(baseline.boundary,baseline.boundary.actorLocations,history);
  const entrances=checkBlackPieceEntrances(board,{baseline:baseline.boundary,history,geometry:baseline.entrances,allowPendingPawnCapture,trackedStates});
  const boundary=checkBlackComponentBoundary(board,{baseline:baseline.boundary,history,trackedStates});
  const violations=[...entrances.violations,...boundary.violations];
  return {ok:violations.length===0,violations,scope:"supplied-component-geometry"};
}

// Audit-only acceleration. The caller promises each board is obtained from
// initialBoard by exactly its complete recorded history: no unrecorded edits or
// new non-register Black actors. A moved/captured original actor necessarily
// touches its setup square at its first event. All other actors are unchanged
// and inherit the successful setup check. Public/manual-board checking above
// deliberately retains its full identity scan.
export function createTrustedBlackComponentConfinementChecker(initialBoard,{baseline}={}){
  const full=(board,options={})=>checkBlackComponentConfinement(board,{...options,baseline});
  if(!full(initialBoard,{allowPendingPawnCapture:false}).ok)return full;
  const boundary=baseline.boundary,indices=new Map();
  boundary.actors.forEach((actor,index)=>{
    const at=boundary.actorLocations instanceof Map?boundary.actorLocations.get(actor.id):boundary.actorLocations[actor.id];
    if(!at)return;const square=at.join(",");
    if(!indices.has(square))indices.set(square,[]);indices.get(square).push(index);
  });
  return (board,{history=[],allowPendingPawnCapture=true}={})=>{
    if(!history.length)return full(board,{history,allowPendingPawnCapture});
    const touched=new Set();
    for(const move of history)for(const at of [move.from,move.to])if(at)
      for(const index of indices.get(at.join(","))??[])touched.add(index);
    const actors=[...touched].sort((a,b)=>a-b).map(index=>boundary.actors[index]);
    const selected={...baseline,boundary:{...boundary,actors}};
    return checkBlackComponentConfinement(board,{baseline:selected,history,allowPendingPawnCapture});
  };
}
