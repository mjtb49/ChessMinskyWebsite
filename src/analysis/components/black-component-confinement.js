import {compileBlackComponentBoundary,checkBlackComponentBoundary,trackBlackComponentActors} from "./black-component-boundary.js";
import {compileGateBishopEntranceGeometry,checkBlackPieceEntrances} from "../../strategy/white/gate-bishop-entrance.js";
import {compileBlackInteriorPartition,checkBlackInteriorPartition} from "./black-interior-partition.js";

// Blue squares and physical component edges are separate author requirements.
// Blue: restricted non-pawn arrival fails; a restricted pawn must be captured
// next by White. Authored actor/pipe-pawn exceptions retain original identity.
// Edge: pawns may not reach original top/bottom rows; non-pawns any edge.
// Interiors: actual crossings/occupancy fail after every ply; available targets
// are forbidden whenever Black is next to move (the strict public default).
export function compileBlackComponentConfinement(template,{regions,parts=null,...options}={}){
  const boundary=compileBlackComponentBoundary(template,{...options,parts});
  return {boundary,interiors:compileBlackInteriorPartition({boundary,regions,parts}),
    entrances:compileGateBishopEntranceGeometry({regions,components:(parts??[]).filter(part=>part.regions)})};
}

export function checkBlackComponentConfinement(board,{baseline,history=[],allowPendingPawnCapture=true,blackToMove=true}={}){
  const trackedStates=trackBlackComponentActors(baseline.boundary,baseline.boundary.actorLocations,history,baseline.interiors);
  const entrances=checkBlackPieceEntrances(board,{baseline:baseline.boundary,history,geometry:baseline.entrances,allowPendingPawnCapture,trackedStates});
  const boundary=checkBlackComponentBoundary(board,{baseline:baseline.boundary,history,trackedStates});
  const interiors=checkBlackInteriorPartition(board,{baseline:baseline.interiors,boundary:baseline.boundary,history,trackedStates,blackToMove});
  const violations=[...entrances.violations,...boundary.violations,...interiors.violations];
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
  const interiors=(baseline.interiors?.areas.length??0)>1,bounds=baseline.interiors?.bounds;
  // A deliberately enormous joined fixture keeps the full sparse checker;
  // never materialize its unbounded-looking ray dependency grid.
  if(interiors&&(bounds.maxX-bounds.minX>4096||bounds.maxY-bounds.minY>4096))return full;
  const add=(at,index)=>{const square=at.join(",");if(!indices.has(square))indices.set(square,new Set());indices.get(square).add(index);};
  boundary.actors.forEach((actor,index)=>{
    const at=boundary.actorLocations instanceof Map?boundary.actorLocations.get(actor.id):boundary.actorLocations[actor.id];
    if(!at)return;add(at,index);
    if(!interiors)return;
    // An untouched actor inherits its setup result only if NO square that
    // can affect any of its legal moves has changed. Ignore all blockers while
    // indexing slider rays, including blockers beyond the first one. A White
    // wall capture can otherwise expose a cross-area target for an actor that
    // never moved. Pawn forward occupancy and both capture targets matter.
    const diagonal=[[1,1],[1,-1],[-1,1],[-1,-1]],straight=[[1,0],[-1,0],[0,1],[0,-1]],around=[...straight,...diagonal];
    const jumps=actor.piece==="pawnsB"?[[0,-1],[-1,-1],[1,-1]]:actor.piece==="knightsB"?
      [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]:actor.piece==="kingsB"?around:null;
    if(jumps){for(const [dx,dy]of jumps)add([at[0]+dx,at[1]+dy],index);return;}
    for(const [dx,dy]of actor.piece==="bishopsB"?diagonal:straight)for(let n=1;;n++){
      const to=[at[0]+n*dx,at[1]+n*dy];
      if(to[0]<bounds.minX||to[0]>bounds.maxX||to[1]<bounds.minY||to[1]>bounds.maxY)break;
      add(to,index);
    }
  });
  return (board,{history=[],allowPendingPawnCapture=true,blackToMove=true}={})=>{
    if(!history.length)return full(board,{history,allowPendingPawnCapture,blackToMove});
    const touched=new Set();
    for(const move of history)for(const at of [move.from,move.to])if(at)
      for(const index of indices.get(at.join(","))??[])touched.add(index);
    const actors=[...touched].sort((a,b)=>a-b).map(index=>boundary.actors[index]);
    const selected={...baseline,boundary:{...boundary,actors}};
    return checkBlackComponentConfinement(board,{baseline:selected,history,allowPendingPawnCapture,blackToMove});
  };
}
