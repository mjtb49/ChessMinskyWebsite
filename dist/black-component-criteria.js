// Shared current audit criteria. Exemptions belong to original actors and
// original component sources, never whichever piece occupies a square later.
export const BLACK_COMPONENT_INVARIANTS_VERSION=9;
export const LOCAL_AUDIT_ATTACKER_MODEL=Object.freeze({version:1,registerQueens:"absent",queenDeployments:false,originalImmobileQueens:"preserved"});
export function hasLocalAuditAttackerModel(value){return value?.version===1&&value.registerQueens==="absent"&&value.queenDeployments===false&&value.originalImmobileQueens==="preserved";}
export const BLUE_ENTRANCE_EXEMPT_ACTORS=Object.freeze([
  Object.freeze({source:"transitions/crossing.txt",piece:"rooksB",localOrigin:Object.freeze([22,23])}),
  Object.freeze({source:"transitions/bishop_lock.txt",piece:"bishopsB",localOrigin:Object.freeze([5,9])}),
]);
export const BLUE_ENTRANCE_EXEMPT_PAWN_SOURCES=Object.freeze([
  "misc/pipe_l_leak.txt","misc/pipe_l_no_leak.txt","misc/pipe_r_leak.txt","misc/pipe_r_no_leak.txt",
]);
export const BLUE_ENTRANCE_EXEMPT_ARRIVALS=Object.freeze([
  Object.freeze({source:"state_blocks/black_input_gate.txt",piece:"pawnsB",localOrigin:Object.freeze([35,80]),localDestination:Object.freeze([35,79])}),
]);
export const BLUE_ENTRANCE_EXEMPT_PAWN_SQUARES=Object.freeze([
  Object.freeze({source:"state_blocks/black_input_gate.txt",localDestination:Object.freeze([35,78])}),
]);

export function currentBlackComponentCriteriaMetadata(){
  return {version:BLACK_COMPONENT_INVARIANTS_VERSION,automatedAttackers:{...LOCAL_AUDIT_ATTACKER_MODEL},
    exposedEntrances:{version:1,requiredSequentialDefenders:5,transitions:"excluded",topStateCaps:"south-access-only",evaluation:"independent-original-geometry",
      preserveOriginalBlackImmobility:true,checkBlackBlockerReplies:true,excludeRegisterQueenReplies:true},
    blueEntrances:{nonPawns:"actual-arrival-forbidden",pawns:"immediate-white-capture",registerQueens:"exempt",
      exemptOriginalActors:BLUE_ENTRANCE_EXEMPT_ACTORS.map(actor=>({...actor,localOrigin:[...actor.localOrigin]})),
      exemptPawnSources:[...BLUE_ENTRANCE_EXEMPT_PAWN_SOURCES],
      exemptOriginalArrivals:BLUE_ENTRANCE_EXEMPT_ARRIVALS.map(actor=>({...actor,localOrigin:[...actor.localOrigin],localDestination:[...actor.localDestination]})),
      exemptPawnSquares:BLUE_ENTRANCE_EXEMPT_PAWN_SQUARES.map(rule=>({...rule,localDestination:[...rule.localDestination]}))},
    componentEdges:{criterion:"actual-move-onto-or-beyond-original-edge",registerQueens:"exempt",pawnEdges:"top-and-bottom-only",nonPawnEdges:"all"},
    interiors:{partitionVersion:3,criterion:"black-turn-legal-target-in-another-original-interior-forbidden",
      actualCrossing:"forbidden-after-every-ply",actualOccupancy:"forbidden-after-every-ply",ownership:"original-actor",registerQueens:"exempt"}};
}

export function hasCurrentBlackComponentCriteria(rules){
  const blue=rules?.blueEntrances,edges=rules?.componentEdges,interiors=rules?.interiors;
  return rules?.version===BLACK_COMPONENT_INVARIANTS_VERSION&&hasLocalAuditAttackerModel(rules.automatedAttackers)
    &&rules.exposedEntrances?.version===1&&rules.exposedEntrances.requiredSequentialDefenders===5
    &&rules.exposedEntrances.transitions==="excluded"&&rules.exposedEntrances.topStateCaps==="south-access-only"
    &&rules.exposedEntrances.evaluation==="independent-original-geometry"
    &&rules.exposedEntrances.preserveOriginalBlackImmobility===true&&rules.exposedEntrances.checkBlackBlockerReplies===true
    &&rules.exposedEntrances.excludeRegisterQueenReplies===true
    &&blue?.nonPawns==="actual-arrival-forbidden"&&blue.pawns==="immediate-white-capture"&&blue.registerQueens==="exempt"
    &&Array.isArray(blue.exemptOriginalActors)&&blue.exemptOriginalActors.length===BLUE_ENTRANCE_EXEMPT_ACTORS.length
    &&BLUE_ENTRANCE_EXEMPT_ACTORS.every(expected=>blue.exemptOriginalActors.some(actual=>actual?.source===expected.source&&actual.piece===expected.piece
      &&Array.isArray(actual.localOrigin)&&actual.localOrigin.length===2&&actual.localOrigin.every((n,i)=>n===expected.localOrigin[i])))
    &&Array.isArray(blue.exemptPawnSources)&&blue.exemptPawnSources.length===BLUE_ENTRANCE_EXEMPT_PAWN_SOURCES.length
    &&BLUE_ENTRANCE_EXEMPT_PAWN_SOURCES.every(source=>blue.exemptPawnSources.includes(source))
    &&Array.isArray(blue.exemptOriginalArrivals)&&blue.exemptOriginalArrivals.length===BLUE_ENTRANCE_EXEMPT_ARRIVALS.length
    &&BLUE_ENTRANCE_EXEMPT_ARRIVALS.every(expected=>blue.exemptOriginalArrivals.some(actual=>actual?.source===expected.source&&actual.piece===expected.piece
      &&["localOrigin","localDestination"].every(field=>Array.isArray(actual[field])&&actual[field].length===2&&actual[field].every((n,i)=>n===expected[field][i]))))
    &&Array.isArray(blue.exemptPawnSquares)&&blue.exemptPawnSquares.length===BLUE_ENTRANCE_EXEMPT_PAWN_SQUARES.length
    &&BLUE_ENTRANCE_EXEMPT_PAWN_SQUARES.every(expected=>blue.exemptPawnSquares.some(actual=>actual?.source===expected.source
      &&Array.isArray(actual.localDestination)&&actual.localDestination.length===2&&actual.localDestination.every((n,i)=>n===expected.localDestination[i])))
    &&edges?.criterion==="actual-move-onto-or-beyond-original-edge"&&edges.registerQueens==="exempt"
    &&edges.pawnEdges==="top-and-bottom-only"&&edges.nonPawnEdges==="all"
    &&interiors?.partitionVersion===3&&interiors.criterion==="black-turn-legal-target-in-another-original-interior-forbidden"
    &&interiors.actualCrossing==="forbidden-after-every-ply"&&interiors.actualOccupancy==="forbidden-after-every-ply"
    &&interiors.ownership==="original-actor"&&interiors.registerQueens==="exempt";
}
