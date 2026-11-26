import {currentBlackComponentCriteriaMetadata} from "../components/black-component-criteria.js";
import {repeatGateProgress,isWhiteRepeatGateEntrance} from "../../strategy/release/repeat-gate-clearance.js";
import {jzDualGateCommitted,jzDualGateProgress,jzGuardianLiberations} from "../../strategy/release/jz-dual-gate.js";
import {mandatoryJzGuardian} from "../../strategy/release/jz-guardian-priority.js";
// Offline/worker evidence only. The main viewer does not import this inventory.
import { componentLineBindings } from "../../playback/component-lines.js";
import { instructionLines } from "../../playback/instruction-lines.js";
import { finiteMoves, squareKey, squarePoint, inBounds } from "../../chess/finite-review-board.js";
import {ReleasePositionMap,forkReleaseMap,releaseBoardMove as boardMove} from "../../strategy/release/release-position-map.js";
import { compileAuditWhitePolicy, horizontalDeviationContexts, localAuditArrangements } from "./black-deviation-audit.js";
import { chooseWhiteCapture, authoredGateBishopGroups, WHITE_CAPTURE_POLICY_VERSION } from "../../strategy/white/white-strategy.js";
import { deviationRegions, deviationContext, isDeviationComponent, serializeDeviationRegions, classifyDeviationSquare } from "../components/black-deviation-regions.js";
import { chooseWhiteQueenRelease, chooseNewlyFreedWhiteQueen, localWhiteMainLineMove, pendingGateBishopReturn, WHITE_QUEEN_RELEASE_VERSION } from "../../strategy/release/white-queen-release.js";
import { verifyReleaseTail } from "./release-tail-search.js";
import { ReleaseSearchQueue } from "./release-search-queue.js";
import { ReleaseProofGraph } from "./release-proof-graph.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement,createTrustedBlackComponentConfinementChecker} from "../components/black-component-confinement.js";
import {checkBlackInteriorPartition} from "../components/black-interior-partition.js";
import {createReleaseInteriorTargetChecker} from "../../strategy/release/release-interior-targets.js";
import {RELEASE_PLANNING_RETRY_LEVELS} from "../../strategy/release/release-planning-budget.js";
import {chooseWhiteQueenReleaseResponse} from "../../strategy/release/white-queen-release-response.js";
import { gateGuardPawnRules } from "../components/black-deviation-obligations.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove,pieceMobilityOffsets,prepareReleaseInvariantGeometry} from "../components/release-invariants.js";
import {LOCAL_AUDIT_ATTACKER_MODEL,localAuditSetup,localAuditContext,scopedBlackReplies} from "../components/interior-analysis.js";

export const WHITE_QUEEN_RELEASE_AUDIT_VERSION = 11;
const releaseScopeDescription="The first physical capture of a Black pawn by the tracked state queen selects that pawn's original interior. Subsequent Black turns there admit only original actors of that interior and the abstract pass. Before that capture, or in a component without interiors, all local Black actors are eligible. White's moves and the actual-ply safety checks use the full board.";
export const DEFAULT_RELEASE_AUDIT_OPTIONS = Object.freeze({maxNodes:32,maxEdges:256,maxPlies:24,maxPlanNodes:64});
const limitFields=Object.keys(DEFAULT_RELEASE_AUDIT_OPTIONS);
const validateLimits=settings=>{for(const field of limitFields)if(!Number.isSafeInteger(settings[field])||settings[field]<1)throw new Error(`Invalid ${field}`);return settings;};
const phaseOverride=(options,template,arrangement)=>{
  const phases=options.phaseOptions?.[template.source];
  return {...phases?.[arrangement.originalReleaseArrangementId],...phases?.[arrangement.originalArrangementId],...phases?.[arrangement.id]};
};
const key=squareKey, point=squarePoint;
const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
const piecesOf=board=>[...board].map(([at,piece])=>[...point(at),piece]);
const boardOf=pieces=>new Map(pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
const queenDirections=pieceMobilityOffsets("queensW");

// A blockaded queen has a friendly piece on all eight adjacent squares.
// Her first possible move must land on a changed square where that friendly
// occupancy disappeared. The actual opening can occur on either side's turn.
function newlyLiberatedQueen(original, before, node, changedSquares) {
  for (const to of changedSquares) {
    const target = key(to);
    if (!before.get(target)?.endsWith("W") || node.board.get(target)?.endsWith("W")) continue;
    for (const [dx,dy] of queenDirections) {
      const from = [to[0]+dx,to[1]+dy], at = key(from);
      if (original.get(at)!=="queensW" || before.get(at)!=="queensW" ||
          node.identities.get(at)!==`queensW@${at}`) continue;
      if (queenDirections.every(([x,y])=>before.get(`${from[0]+x},${from[1]+y}`)?.endsWith("W")))
        return {from,to,piece:"queensW",captured:node.board.get(target)??null};
    }
  }
  return null;
}

// The optional setup push precedes the recorded release history. Give its
// already-relocated pawn its original construction square in the partition.
function confinementActors(baseline,locations,guard){
  if(!guard)return {originalActors:baseline.actors,actorLocations:locations};
  const pawn={id:`guard:${key(guard.from)}`,piece:"pawnsB",origin:guard.from};
  return {originalActors:[...baseline.actors,pawn],actorLocations:new Map([...locations,[pawn.id,guard.to]])};
}

function releaseReplyScopes({interiors,boundary}){
  const scopes=new Map(interiors.areas.map(area=>[area.id,{version:2,areaId:area.id,label:area.label,
    description:releaseScopeDescription,strictOriginalActors:true,actors:[]}]));
  for(const actor of boundary.actors){
    const areaId=interiors.actorAreas.get(actor.id);
    const scope=scopes.get(areaId);
    if(scope)scope.actors.push({id:actor.id,piece:actor.piece,origin:actor.origin,start:boundary.actorLocations.get(actor.id),areaId});
  }
  return scopes;
}
const invariantGroups=(template,context)=>context?.parts?context.parts.flatMap(part=>authoredGateBishopGroups(part.source)
  .map(group=>group.map(([x,y])=>[x+part.offset[0],y+part.offset[1]]))):template.gateBishopGroups??authoredGateBishopGroups(template.source);

// Missing geometry, an input decision and a missing policy are different
// obligations from an exhausted search. None establishes successful release.
export function releaseOutcomeStatus(status,kind) {
  if(status!=="inconclusive")return status;
  if(["component-context-required","adjoining-context-required","external-black-turn-required","gate-bishop-entrance-context-required","black-component-confinement-context-required"].includes(kind))return "context-required";
  if(kind==="authored-white-choice-required")return "choice-required";
  if(["unsupported-white-continuation","unsafe-white-guardian-response"].includes(kind))return "unsupported-policy";
  return status;
}
const unresolvedStatus=status=>["inconclusive","context-required","choice-required","unsupported-policy"].includes(status);
const releaseRowStatus=(coverage,arrangements)=>coverage.failures?"failure":!arrangements?"context-required":
  ["inconclusive","unsupported-policy","context-required","choice-required"].find(status=>coverage.outcomesByStatus?.[status])??
  (coverage.inconclusive?"inconclusive":"bounded-no-counterexample");

// Page the finite Cartesian setup inventory without allocating its full board
// copies. These arbitrary interior placements are experiments, not claims that
// the queen can reach the square safely from an actual assembled main line.
export function whiteQueenInteriorConfigurations(template,arrangements,{offset=0,limit=50,includeDeferredGuards=true,onConfiguration=null,localActorsOnly=false}={}) {
  if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<0)throw new Error("Invalid interior configuration page");
  const regions=deviationRegions(template),squares=[...regions.interior].map(point).sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
  const configurations=[];let total=0;
  for(const arrangement of arrangements){
    const local=localActorsOnly?localAuditSetup(arrangement.context?.pieces??template.pieces,arrangement.setup):null;
    const board=local?.board??boardOf(arrangement.context?.pieces??template.pieces),base=new Map(local?.setup??arrangement.setup??[]);
    for(const [at,piece]of base)if(piece)board.set(at,piece);else board.delete(at);
    const originalQueen=arrangement.stateQueenOrigin??(template.source==="transitions/fifty_move_rule_gate_start.txt"?[4,26]:null);
    if(originalQueen&&board.get(key(originalQueen))==="queensW"){board.delete(key(originalQueen));base.set(key(originalQueen),null);}
    const guards=includeDeferredGuards?gateGuardPawnRules(template).filter(rule=>board.get(key(rule.from))==="pawnsB"&&!board.has(key(rule.to))):[];
    for(const guard of [null,...guards]){
      const variant=new Map(board),changes=new Map(base);
      if(guard){variant.delete(key(guard.from));variant.set(key(guard.to),"pawnsB");changes.set(key(guard.from),null);changes.set(key(guard.to),"pawnsB");}
      for(const queen of squares){if(variant.has(key(queen)))continue;
        const index=total++;
        onConfiguration?.({queen,arrangement,guard,board:variant,index});
        if(index<offset||configurations.length>=limit)continue;
        const setup=new Map(changes);setup.set(key(queen),"queensW");
        configurations.push({...arrangement,id:`interior-${arrangement.id}-${guard?key(guard.from):"unchanged"}-${key(queen)}`,
          originalBlackArrangementId:arrangement.originalBlackArrangementId??arrangement.id,
          label:`${arrangement.label??arrangement.id}; queen (${queen})${guard?`; earlier guard push (${guard.from}) → (${guard.to})`:""}`,
          setup:[...setup].sort(([a],[b])=>a.localeCompare(b)),stateQueenOrigin:[...queen],configurationIndex:index,
          ...(guard?{priorGuardPush:{from:guard.from,to:guard.to,piece:"pawnsB",captured:null}}:{}),
          assumptions:[...(arrangement.assumptions??[]),"The state queen is explicitly placed on this empty geometric interior square. Safety and global reachability are not assumed.",
            ...(guard?["The named original gate-guard pawn has already made its first legal push. This conditional setup does not assert a previous complete-game line."]:[])]});
      }
    }
  }
  return {total,offset,configurations,nextOffset:Math.min(total,offset+configurations.length),complete:offset+configurations.length>=total,
    scope:"Every empty geometric interior square in each supplied Black arrangement, plus each legal single earlier gate-guard push when enabled. Arbitrary multiple prior deviations are outside this setup inventory."};
}

// A compact, exhaustive check of the finite *setup inventory*, independent of
// the much larger continuation graph. Rays stop at the nearest actual blocker.
export function inventoryWhiteQueenInteriorSetups(template,arrangements) {
  const counts={configurations:0,safeInitialSquares:0,attackedInitialSquares:0,priorGuardPushConfigurations:0,unexpandedContinuations:0,
    invariantValidInitialSetups:0,invariantInvalidInitialSetups:0,invariantViolationsByKind:{},
    confinementValidInitialSetups:0,confinementInvalidInitialSetups:0,confinementContextInitialSetups:0,
    confinementViolationsByKind:{},confinementContextByKind:{}};
  const baselines=new WeakMap(),variantChecks=new WeakMap();
  const localBounds={minX:0,minY:0,maxX:template.width-1,maxY:template.height-1},regions=deviationRegions(template);
  const classifyConfinement=violations=>{
    const certain=violations.filter(v=>!v.requiresAdjoiningGeometry),relevant=certain.length?certain:violations;
    return {field:certain.length?"confinementInvalidInitialSetups":violations.length?"confinementContextInitialSetups":"confinementValidInitialSetups",
      kinds:[...new Set(relevant.map(v=>v.kind))],counter:certain.length?"confinementViolationsByKind":"confinementContextByKind"};
  };
  const attacked=(queen,board,bounds)=>{
    const [x,y]=queen;
    if([-1,1].some(dx=>board.get(key([x+dx,y+1]))==="pawnsB"))return true;
    for(const [dx,dy]of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]])if(board.get(key([x+dx,y+dy]))==="knightsB")return true;
    for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
      for(let n=1;;n++){const at=[x+n*dx,y+n*dy];if(!inBounds(at,bounds))break;
        const piece=board.get(key(at));if(!piece)continue;
        if(piece==="queensB"||piece===(dx&&dy?"bishopsB":"rooksB")||n===1&&piece==="kingsB")return true;
        break;
      }
    }return false;
  };
  whiteQueenInteriorConfigurations(template,arrangements,{limit:0,localActorsOnly:true,onConfiguration:({queen,board,guard,arrangement})=>{
    counts.configurations++;counts[attacked(queen,board,arrangement.context?.bounds??localBounds)?"attackedInitialSquares":"safeInitialSquares"]++;if(guard)counts.priorGuardPushConfigurations++;
    let variant=variantChecks.get(board);
    if(!variant){let baseline=baselines.get(arrangement);if(!baseline){baseline=compileReleaseInvariants(template,
      {initialBoard:localAuditSetup(arrangement.context?.pieces??template.pieces).originalBoard,parts:arrangement.context?.parts,gateBishopGroups:invariantGroups(template,arrangement.context)});baselines.set(arrangement,baseline);}
      // The queen is placed on an empty square. An empty square and an enemy
      // queen both permit a Black move, so this cannot change zero-mobility
      // truth. Reuse the exact check for this common Black setup variant.
      const actorLocations=releaseInvariantActorLocations(board,{baseline}),invariants=checkReleaseInvariants(board,{baseline,actorLocations});
      const confinementBaseline=compileBlackComponentConfinement(template,{board,parts:arrangement.context?.parts,ownerBySquare:arrangement.context?.blackActorOwners,
        ...confinementActors(baseline,actorLocations,guard),regions});
      const confined=checkBlackComponentConfinement(board,{baseline:confinementBaseline,allowPendingPawnCapture:false});
      const affectedByQueen=new Map(),partition=confinementBaseline.interiors;
      // Only slider blockers and pawn pushes/captures change when an enemy
      // queen replaces an empty square. Index those dependencies once per
      // Black setup, retaining all unchanged actor checks exactly.
      if((partition?.areas.length??0)>1)for(const actor of confinementBaseline.boundary.actors){
        if(!partition.actorAreas.get(actor.id))continue;
        const at=confinementBaseline.boundary.actorLocations.get(actor.id);if(!at)continue;
        const targets=actor.piece==="pawnsB"?[-1,0,1].map(dx=>key([at[0]+dx,at[1]-1])):
          ["bishopsB","rooksB"].includes(actor.piece)?finiteMoves(at,actor.piece,board,partition.bounds,true):[];
        for(const target of targets)if(!board.has(target)){
          const actors=affectedByQueen.get(target)??[];actors.push(actor);affectedByQueen.set(target,actors);
        }
      }
      variant={invariants,classification:classifyConfinement(confined.violations),confinementBaseline,
        confinementViolations:confined.violations,affectedByQueen};variantChecks.set(board,variant);
    }
    counts[variant.invariants.ok?"invariantValidInitialSetups":"invariantInvalidInitialSetups"]++;
    for(const kind of new Set(variant.invariants.violations.map(v=>v.kind)))counts.invariantViolationsByKind[kind]=(counts.invariantViolationsByKind[kind]??0)+1;
    // Actual-entry and identity checks are unchanged, but the stronger
    // available-target interior criterion sees newly enabled pawn captures and
    // slider rays blocked by the placed queen. Recheck only affected actors.
    let classification=variant.classification;
    const queenSquare=key(queen),affected=variant.affectedByQueen.get(queenSquare);
    if(affected?.length){
      const ids=new Set(affected.map(actor=>actor.id));
      const unchanged=variant.confinementViolations.filter(v=>!ids.has(v.actorId)||!v.fromArea);
      const placed={get:at=>at===queenSquare?"queensW":board.get(at),has:at=>at===queenSquare||board.has(at)};
      const {interiors,boundary}=variant.confinementBaseline;
      const checked=checkBlackInteriorPartition(placed,{baseline:interiors,boundary:{...boundary,actors:affected}});
      classification=classifyConfinement([...unchanged,...checked.violations]);
    }
    counts[classification.field]++;
    for(const kind of classification.kinds)counts[classification.counter][kind]=(counts[classification.counter][kind]??0)+1;
  }});
  counts.unexpandedContinuations=counts.configurations;
  return {...counts,inventoryComplete:true,continuationsComplete:false,
    meaning:"All enumerated empty interior setups were checked for immediate Black attacks, original Black immobility/identity invariants, actual blue occupancy, original component ownership/setup consistency and every available cross-interior Black move, including pawn captures enabled or slider rays blocked by the placed queen. Possible blue or edge targets are permitted; an actual later edge arrival is checked during continuation. Confinement-valid, confinement-invalid and missing-context counts are exclusive. Attack safety and original invariants are counted separately; none certifies queen release. Continuation graphs are tested separately and remain unexpanded here."};
}

// These fields describe how a plan was found, not the next policy decision.
// Keep every unknown field: new policy state must not silently become invisible
// to the audit. In particular opening/identity/history and suspended detours are
// essential even when two plans currently have the same final White moves.
function continuationKey(value) {
  if(!value)return null;
  const {sequence,cursor,expandedNodes,scope,status,limits,evasionDetour,clearanceRestart,confinementDetour,stateQueenCaptured,resumeCandidate,...semantic}=value;
  return {...semantic,sequence:sequence?.slice(cursor??0),...(pendingGateBishopReturn(value)?{pendingGateBishopReturn:true}:{}),
    ...(resumeCandidate?{resumeCandidate:continuationKey(resumeCandidate)}:{})};
}

export function releaseTranspositionKey(node,initialBoard,policy,{phasePolicy=false,initialOwners=null,stateQueenOrigin=null,source=null,fullBoard=false}={}) {
  // Internal searches start with one exceptional identity (the state queen),
  // then mutate occupancy/identities/owners only through recorded moves. Every
  // other square is therefore provably unchanged. Public callers that do not
  // supply this baseline contract retain the complete-board comparison.
  const changed=stateQueenOrigin&&!fullBoard?new Set([key(stateQueenOrigin),...(node.history??[]).filter(move=>move.from&&move.to).flatMap(move=>[key(move.from),key(move.to)])]):null;
  const deltas=[];
  for(const at of changed??new Set([...initialBoard.keys(),...node.board.keys()])){
    const piece=node.board.get(at)??null,identity=node.identities.get(at)??null,original=initialBoard.get(at)??null;
    if(piece!==original||identity!==(original?`${original}@${at}`:null))deltas.push([at,piece,identity]);
  }
  deltas.sort(([a],[b])=>a.localeCompare(b));
  const continuation=continuationKey(node.continuation);
  const cleared=new Set(),moved=new Set(),capturedBlockades=new Set(),pawnCaptureOrigins=new Set(),entranceWallMoves=new Set();
  const entrance=source?.startsWith("transitions/transition_entrance_");
  for(const move of node.history??[])if(move.piece?.endsWith("W")&&move.from&&move.to){
    // Replanning remembers captured Black blockades even if the capturing
    // queen has since left their squares. Match historicalClearance exactly.
    if(move.captured?.endsWith("B"))capturedBlockades.add(key(move.to));
    if(move.piece!=="queensW"){
      const from=key(move.from),to=key(move.to);
      cleared.add(from);moved.delete(from);moved.add(to);
      // A wall pawn that captured from its scripted square skips the spent push.
      if(move.piece==="pawnsW"&&move.captured)pawnCaptureOrigins.add(from);
      // Entrance recovery can skip an exact wall move already played there.
      if(entrance)entranceWallMoves.add(`${move.piece}:${from}>${to}`);
    }
  }
  const owners=(changed&&initialOwners?[...changed].map(at=>[at,node.owners.get(at)]):[...node.owners])
    .filter(([at,owner])=>node.board.get(at)?.endsWith("B")&&(!initialOwners||owner!==initialOwners.get(at))).sort(([a],[b])=>a.localeCompare(b));
  // Each search's seen/graph tables belong to one immutable policy and owner
  // baseline. Repeating thousands of unchanged actors in every key exhausted
  // memory without adding information. Public cross-policy keys keep that data.
  const fields=[deltas,node.queen,owners,continuation,node.criticalPawn?.areaId??null,[...cleared].sort(),[...moved].sort(),[...capturedBlockades].sort(),
    phasePolicy?null:policy.actors.filter(a=>a.enabled),phasePolicy?null:policy.kingOrigins,[...pawnCaptureOrigins].sort(),[...entranceWallMoves].sort()];
  // Figure 22 depends on which queen took the pawn, regardless of her approach.
  if(isWhiteRepeatGateEntrance(source)){
    const progress=repeatGateProgress(node.history??[],node.queen);
    if(progress)fields.push(progress);
  }
  if(source==="state_blocks/jz.txt"){
    // An upper-gate traversal becomes available after both original file
    // blockades advance. Either pawn can later be captured off its file.
    fields.push([39,63].map(file=>(node.history??[]).some(move=>move.piece==="pawnsB"&&same(move.from,[file,56])&&same(move.to,[file,55]))));
    const progress=jzDualGateProgress({source},node.history??[],stateQueenOrigin??policy.stateQueenOrigins?.[0]);
    if(progress){
      const vacancies=new Set(node.history.slice(progress.captureIndex+1)
        .filter(move=>move.piece?.endsWith("W")&&move.piece!=="queensW"&&move.captured&&move.from)
        .map(move=>key(move.from)));
      const liberated=jzGuardianLiberations(node.board,node.history,progress.captureIndex).map(move=>[move.from,move.to]);
      fields.push([progress.stage,progress.anchor,progress.targetPawn,Boolean(progress.completed),[...vacancies].sort(),liberated]);
    }
  }
  return JSON.stringify(fields);
}

export function releaseGraphHasCycle(graph) {
  const degrees=new Map([...graph.keys()].map(k=>[k,0]));
  for(const children of graph.values())for(const child of children)degrees.set(child,(degrees.get(child)??0)+1);
  const queue=[...degrees].filter(([,degree])=>!degree).map(([node])=>node);let removed=0;
  while(queue.length){const node=queue.pop();removed++;for(const child of graph.get(node)??[]){const n=degrees.get(child)-1;degrees.set(child,n);if(!n)queue.push(child);}}
  return removed<degrees.size;
}

// Reuse authored graph states, retaining the state queen instead of deleting
// her as the deviation-only inventory does. Disjoint instruction origins are
// metadata for ownership, never a playable synthetic machine.
export function expandJzCriticalPawnArrangements(template,arrangements) {
  if(template.source!=="state_blocks/jz.txt")return arrangements;
  const critical=[{name:"JA",at:[26,51]},{name:"JB",at:[76,51]}],original=boardOf(template.pieces);
  const boardFor=arrangement=>{const board=new Map(original);for(const[at,piece]of arrangement.setup??[])if(piece)board.set(at,piece);else board.delete(at);return board;};
  const describe=board=>{
    const absent=critical.filter(pawn=>board.get(key(pawn.at))!=="pawnsB");
    if(absent.length===1)return null; // Manual one-pawn setups are not automatic inventory variants.
    return {criticalPawnVariant:absent.length===2?"both-absent":"intact",
      criticalPawnsAbsent:absent.map(pawn=>[...pawn.at]),
      suffix:absent.length?`both critical pawns absent: ${absent.map(pawn=>`${pawn.name} (${pawn.at})`).join(" + ")}`:"JA/JB critical pawns present"};
  };
  const signature=arrangement=>JSON.stringify([arrangement.stateQueenOrigin,arrangement.setup]);
  // Keep every existing phase ID. Added conditions use explicit suffixes so
  // new coverage cannot silently renumber saved bookmarks or phase budgets.
  const result=arrangements.flatMap(arrangement=>{const description=describe(boardFor(arrangement));if(!description)return [];
    const {suffix,...condition}=description;
    return [{...arrangement,...condition,originalReleaseArrangementId:arrangement.id,label:`${arrangement.label}; ${suffix}`}];});
  const seen=new Set(result.map(signature));
  for(const arrangement of arrangements){
    const board=boardFor(arrangement);
    // Absence means the original pawn is gone, not that its square must be
    // empty. Preserve a state queen or any other occupant already there.
    for(const pawn of critical)if(board.get(key(pawn.at))==="pawnsB")board.delete(key(pawn.at));
    const setup=[];for(const at of new Set([...original.keys(),...board.keys()]))if(original.get(at)!==board.get(at))setup.push([at,board.get(at)??null]);
    setup.sort(([a],[b])=>a.localeCompare(b));
    const candidate={...arrangement,setup},id=signature(candidate);if(seen.has(id))continue;seen.add(id);
    const {suffix,...condition}=describe(board);
    result.push({...candidate,...condition,id:`${arrangement.id}-critical-${condition.criticalPawnVariant}`,
      originalReleaseArrangementId:arrangement.id,label:`${arrangement.label}; ${suffix}`,
      provenance:{...arrangement.provenance,conditional:true,baseArrangementId:arrangement.id,
        setupVariant:condition.criticalPawnVariant,criticalPawnsAbsent:condition.criticalPawnsAbsent},
      assumptions:["The state-queen stop and noncritical pieces are taken from the named authored phase. The listed JZ critical pawns start absent; this conditional setup does not assert an earlier capture sequence or assembled-game reachability.",
        ...(arrangement.assumptions??[]).filter(note=>!note.startsWith("Exact local piece arrangement and state-queen stop"))]});
  }
  return result;
}

export function whiteQueenReleaseArrangements(templates) {
  const result=new Map(templates.filter(isDeviationComponent).map(t=>[t.source,new Map()]));
  const remember=(template,board,queen,label,provenance)=>{
    if(!queen||board.get(key(queen))!=="queensW")return;
    const original=boardOf(template.pieces),setup=[];
    for(const at of new Set([...original.keys(),...board.keys()]))if(original.get(at)!==board.get(at))setup.push([at,board.get(at)??null]);
    setup.sort(([a],[b])=>a.localeCompare(b));
    const signature=JSON.stringify([queen,setup]);
    const entries=result.get(template.source);if(!entries||entries.has(signature))return;
    entries.set(signature,{id:`release-${entries.size}`,label,setup,stateQueenOrigin:[...queen],provenance,
      assumptions:[provenance?.conditional
        ?"Conditional critical-crossing release setup: the state queen is placed on the named entry square and the relevant register guard is absent. No prior assembled-game route or legal noninterfering Black waiting resource is asserted."
        :"Exact local piece arrangement and state-queen stop extracted from an authored component/instruction graph. A preceding noninterfering Black tempo is assumed; this is not a reachability certificate for the assembled game."]});
  };
  for(const binding of componentLineBindings) {
    const template=templates.find(t=>t.source===binding.source);if(!template)continue;
    const line=binding.line,at=name=>line.squares[name]?.map((n,i)=>n+binding.offset[i]);
    const initial=boardOf(template.pieces),actors={};
    for(const [name,actor]of Object.entries(line.actors))if(actor.start)actors[name]=at(actor.start);
    for(const [name,piece]of Object.entries(line.entryChanges??{})){const p=at(name);if(p){if(piece)initial.set(key(p),piece);else initial.delete(key(p));}}
    if(template.source==="transitions/fifty_move_rule_gate_start.txt")actors.stateQueen=[4,26];
    const queue=[{node:line.start,board:initial,actors,path:[]}],visited=new Set();
    while(queue.length){const current=queue.shift(),signature=JSON.stringify([current.node,current.actors,[...current.board]]);
      if(visited.has(signature))continue;visited.add(signature);if(visited.size>1000)throw new Error(`Unbounded release inventory: ${binding.id}`);
      remember(template,current.board,current.actors.stateQueen,`${binding.label}: ${current.node}`,{line:line.id,node:current.node,path:current.path});
      for(const edge of line.nodes[current.node]?.edges??[]){if(edge.capture==="kingsB")continue;
        const actor=line.actors[edge.actor],to=typeof edge.to==="string"?at(edge.to):edge.to?.actor?current.actors[edge.to.actor]:null;
        const board=new Map(current.board),actors={...current.actors};
        if(to){if(actors[edge.actor])board.delete(key(actors[edge.actor]));board.set(key(to),actor.piece);actors[edge.actor]=to;}
        queue.push({node:edge.next,board,actors,path:[...current.path,edge.id]});
      }
    }
  }
  const specs=[["increment","inc",null],["jump if zero & decrement","jzdec","state_blocks/jz.txt"],
    ["readblack","black_input","state_blocks/black_input_gate.txt"],["halt","halt",null]],parts=[],states=[],components=[];
  for(const [state,[kind,stem,core]]of specs.entries()){
    states.push([state,0,0,0,0,0,[kind,0,[0,0]]]);
    for(const source of [`state_caps/${stem}_state_top.txt`,`misc/${stem}_state_middle.txt`,`state_caps/${stem}_state_bottom.txt`,
      ...(core?[core]:[]),...(kind!=="halt"?["state_blocks/gate_bottom_to_top.txt"]:[])]){
      const index=templates.findIndex(t=>t.source===source);if(index<0)continue;
      const part={source,index,x:0,y:-1000*parts.length,state};parts.push(part);components.push([index,part.x,part.y,[state]]);
    }
  }
  for(const instance of instructionLines({states,overview:{components}},templates)){
    const local=parts.filter(p=>p.state===instance.state[0]);
    const owner=p=>p&&local.find(part=>p[0]>=part.x&&p[0]<part.x+templates[part.index].width&&p[1]>=part.y&&p[1]<part.y+templates[part.index].height);
    const actors=Object.fromEntries(Object.entries(instance.line.actors).filter(([,a])=>!a.external).map(([id,a])=>[id,instance.square(a.start)]));
    const queue=[{node:instance.line.start,actors,boards:local.map(p=>boardOf(templates[p.index].pieces)),path:[]}],visited=new Set();
    while(queue.length){const current=queue.shift(),signature=JSON.stringify([current.node,current.actors,current.boards.map(b=>[...b])]);
      if(visited.has(signature))continue;visited.add(signature);if(visited.size>1000)throw new Error("Unbounded instruction release inventory");
      const part=owner(current.actors.stateQueen);
      if(part)remember(templates[part.index],current.boards[local.indexOf(part)],current.actors.stateQueen.map((n,i)=>n-[part.x,part.y][i]),
        `${instance.line.title}: ${current.node}`,{line:instance.line.id,node:current.node,path:current.path});
      for(const edge of instance.line.nodes[current.node]?.edges??[]){if(edge.capture==="kingsB")continue;
        const to=typeof edge.to==="string"?instance.square(edge.to):edge.to?.actor?current.actors[edge.to.actor]:null;
        const next={node:edge.next,actors:{...current.actors},boards:current.boards.map(b=>new Map(b)),path:[...current.path,edge.id]};
        const set=(p,piece)=>{const part=owner(p);if(!part)return;const board=next.boards[local.indexOf(part)],at=key([p[0]-part.x,p[1]-part.y]);if(piece)board.set(at,piece);else board.delete(at);};
        set(current.actors[edge.actor],null);set(to,instance.line.actors[edge.actor].piece);next.actors[edge.actor]=to;queue.push(next);
      }
    }
  }
  for(const [source,x]of [["misc/pipe_r_leak.txt",19],["misc/pipe_l_leak.txt",11]]){
    const template=templates.find(t=>t.source===source);if(!template)continue;
    for(const y of [template.height-1,0]){const board=boardOf(template.pieces),queen=[x,y];if(board.has(key(queen)))continue;board.set(key(queen),"queensW");
      remember(template,board,queen,`Conditional unguarded critical crossing; ${y?"upper":"lower"} entry`,{conditional:true,line:"manuscript-critical-crossing",entry:queen});}
  }
  return new Map([...result].map(([source,entries])=>[source,source==="state_blocks/jz.txt"
    ?expandJzCriticalPawnArrangements(templates.find(template=>template.source===source),[...entries.values()]):[...entries.values()]]));
}

// Geometric confinement is checked once, by the shared original-identity
// checker. This remaining terminal condition is independent of blue/edge rules.
export function releaseSafetyViolation(move) {
  if(move.captured==="kingsW")return {kind:"white-king-captured",reason:"Black captured White's king before the requested endpoint."};
  return null;
}

export function auditWhiteQueenRelease(template,arrangements,options={},execution={}) {
  if(options.maxQueens!==undefined&&options.maxQueens!==0)throw new Error("Register queens do not exist in automated release audits; maxQueens must be zero.");
  const settings=validateLimits({...DEFAULT_RELEASE_AUDIT_OPTIONS,isolateInteriors:false,allowBlackPass:false,planningRetryLevels:[...RELEASE_PLANNING_RETRY_LEVELS],stopAfterCounterexample:false,...options,
    searchOrder:options.searchOrder??(options.stopAfterCounterexample?"shallow-first":"balanced")});
  if(typeof settings.stopAfterCounterexample!=="boolean")throw new Error("Invalid stopAfterCounterexample");
  if(!["balanced","shallow-first"].includes(settings.searchOrder))throw new Error("Invalid release searchOrder");
  const choose=execution.chooseResponse??chooseWhiteQueenRelease;
  const regions=execution.regions??deviationRegions(template,arrangements.map(a=>a.stateQueenOrigin));
  arrangements=arrangements.map(arrangement=>({...arrangement,setup:localAuditSetup(arrangement.context?.pieces??template.pieces,arrangement.setup).setup}));
  if(options.arrangementFilter)arrangements=arrangements.filter(a=>a.id===options.arrangementFilter);
  const bounds={minX:0,minY:0,maxX:template.width-1,maxY:template.height-1};
  const coverage={arrangements:arrangements.length,blackMoves:0,abstractBlackPasses:0,whiteMoves:0,endpoints:0,failures:0,inconclusive:0,unresolved:0,mainLineResponses:0,states:0,
    planningRetries:0,planningRescues:0,planningAttemptsByBudget:{},maximumPlanNodes:0,proofCacheClosures:0,proofSuccessClosures:0,
    counterexampleStops:0,retiredPositionsAfterCounterexample:0,knownRepliesAfterCounterexample:0,
    transpositionHits:0,uniquePositions:0,horizonReopens:0,staleQueuedPositions:0,cycleBranches:0,tailSearches:0,tailClosed:0,tailPositions:0,tailEdges:0,tailTranspositionHits:0,tailCacheClosures:0,unexpandedStates:0,pendingPositions:0,unexpandedPositions:0,partiallyExpandedPositions:0,
    knownPendingReplies:0,truncatedPhases:0,rootRepliesTotal:0,rootRepliesTested:0,maximumPlies:0,outcomesByKind:{},outcomesByStatus:{},unresolvedByKind:{},unresolvedByReason:{},localBlackRepliesOnly:true,searchComplete:true};
  const cases=[],arrangementCoverage=[],candidateSequences=new Map();
  for(const arrangement of arrangements){
    const override=phaseOverride(options,template,arrangement);
    const limits=validateLimits(Object.fromEntries(limitFields.map(field=>[field,override[field]??settings[field]])));
    const planningRetryLevels=override.planningRetryLevels??options.planningRetryLevels??RELEASE_PLANNING_RETRY_LEVELS;
    coverage.maximumPlanNodes=Math.max(coverage.maximumPlanNodes,limits.maxPlanNodes);
    const edgeSchedule=override.edgeSchedule??options.edgeSchedule??[];
    if(!Array.isArray(edgeSchedule)||edgeSchedule.some((n,i)=>!Number.isSafeInteger(n)||n<1||i>0&&n<=edgeSchedule[i-1]))throw new Error("Invalid release edgeSchedule");
    const remainingStages=edgeSchedule.filter(n=>n>limits.maxEdges);
    if(edgeSchedule.length)limits.maxNodes=Math.max(limits.maxNodes,limits.maxEdges,...edgeSchedule);
    // Compile from authoritative original geometry BEFORE authored phase/setup
    // edits. A removed blocker must never become the new immobility baseline.
    const localSetup=localAuditSetup(arrangement.context?.pieces??template.pieces,arrangement.setup),originalBoard=localSetup.originalBoard;
    const invariantBaseline=compileReleaseInvariants(template,{initialBoard:originalBoard,parts:arrangement.context?.parts,
      gateBishopGroups:invariantGroups(template,arrangement.context)});
    const board=localSetup.board;
    const invariantActorLocations=releaseInvariantActorLocations(board,{baseline:invariantBaseline});
    prepareReleaseInvariantGeometry(invariantBaseline,invariantActorLocations);
    const confinementBaseline=compileBlackComponentConfinement(template,{board,parts:arrangement.context?.parts,ownerBySquare:arrangement.context?.blackActorOwners,
      ...confinementActors(invariantBaseline,invariantActorLocations,arrangement.priorGuardPush),regions});
    const replyScopes=settings.isolateInteriors?releaseReplyScopes(confinementBaseline):new Map();
    const checkInteriorTargets=createReleaseInteriorTargetChecker(board,confinementBaseline);
    const checkConfinement=execution.trustedConfinementHistory===false?
      (position,options)=>checkBlackComponentConfinement(position,{...options,baseline:confinementBaseline}):
      createTrustedBlackComponentConfinementChecker(board,{baseline:confinementBaseline});
    const invariantOptions=history=>({baseline:invariantBaseline,actorLocations:invariantActorLocations,history});
    const localBounds=arrangement.context?.bounds??bounds,policy=compileAuditWhitePolicy(template,board,arrangement.context??null,arrangement);
    const initialOwners=new Map([...board].filter(([,piece])=>piece.endsWith("B")).map(([at])=>[at,{...(arrangement.context?.blackActorOwners?.[at]??localBounds),origin:point(at)}]));
    const pawnByIdentity=new Map(confinementBaseline.boundary.actors.filter(actor=>actor.piece==="pawnsB").map(actor=>{
      const start=confinementBaseline.boundary.actorLocations.get(actor.id);
      return [`pawnsB@${key(start)}`,{actorId:actor.id,origin:actor.origin,areaId:confinementBaseline.interiors.actorAreas.get(actor.id)??null}];
    }));
    const initialIdentities=new Map([...board].map(([at,piece])=>[at,at===key(arrangement.stateQueenOrigin)?"state-queen":`${piece}@${at}`]));
    const exactKey=node=>{
      const baseline={phasePolicy:true,initialOwners,source:template.source,stateQueenOrigin:arrangement.stateQueenOrigin};
      const signature=releaseTranspositionKey(node,board,policy,baseline);
      if(execution.verifyKeys&&signature!==releaseTranspositionKey(node,board,policy,{...baseline,fullBoard:true}))throw new Error("History-indexed release key differs from the full-board key.");
      return signature;
    };
    const blackReplies=node=>scopedBlackReplies(node.board,localBounds,{scope:replyScopes.get(node.criticalPawn?.areaId),history:node.history,allowBlackPass:settings.allowBlackPass,registerQueens:false,protectedQueenOrigins:localSetup.protectedQueenOrigins});
    const compact=({board:_board,owners:_owners,identities:_identities,...node})=>node;
    const boardBase=execution.compactBoards===false?board:new ReleasePositionMap(board,{trackOccupancy:true});
    const ownerBase=execution.compactBoards===false?initialOwners:new ReleasePositionMap(initialOwners);
    const identityBase=execution.compactBoards===false?initialIdentities:new ReleasePositionMap(initialIdentities);
    const restore=node=>{
      const currentBoard=forkReleaseMap(boardBase),owners=forkReleaseMap(ownerBase),identities=forkReleaseMap(identityBase);
      for(const move of node.history){if(move.pass)continue;const from=key(move.from),to=key(move.to);
        currentBoard.delete(from);currentBoard.set(to,move.piece);
        if(move.side==="B"){owners.set(to,owners.get(from));owners.delete(from);}
        identities.set(to,identities.get(from));identities.delete(from);
      }
      return {...node,board:currentBoard,owners,identities};
    };
    const stats={id:arrangement.id,byReleaseInterior:{},blackMoves:0,abstractBlackPasses:0,whiteMoves:0,endpoints:0,failures:0,inconclusive:0,unresolved:0,states:0,transpositionHits:0,uniquePositions:0,horizonReopens:0,staleQueuedPositions:0,cycleBranches:0,
      planningRetries:0,planningRescues:0,planningAttemptsByBudget:{},maximumPlanNodes:limits.maxPlanNodes,planningRetryLevels:[...planningRetryLevels],
      proofCacheClosures:0,proofSuccessClosures:0,counterexampleStops:0,retiredPositionsAfterCounterexample:0,knownRepliesAfterCounterexample:0,
      tailSearches:0,tailClosed:0,tailPositions:0,tailEdges:0,tailTranspositionHits:0,tailCacheClosures:0,
      unexpandedStates:0,pendingPositions:0,unexpandedPositions:0,partiallyExpandedPositions:0,knownPendingReplies:0,maximumPlies:0,deepestPendingPlies:0,
      outcomesByKind:{},outcomesByStatus:{},unresolvedByKind:{},unresolvedByReason:{},truncations:[],truncatedPhases:0,effectiveOptions:limits,
      ...(edgeSchedule.length?{edgeSchedule:[...edgeSchedule],budgetExtensions:[]}:{}),
      rootRepliesTotal:0,rootRepliesTested:0,depthCoverage:[]};
    const depths=new Map(),depthStats=plies=>{if(!depths.has(plies))depths.set(plies,{pliesBeforeBlackReply:plies,expandedPositions:0,knownLegalReplies:0,testedReplies:0,pendingPositions:0,pendingReplies:0});return depths.get(plies);};
    const retained=new Map();
    const releaseArea=node=>!settings.isolateInteriors?"unrestricted":!replyScopes.size?"no-interior":
      node.criticalPawn?node.criticalPawn.areaId??"unknown-owner":"before-capture";
    const areaStats=node=>stats.byReleaseInterior[releaseArea(node)]??=
      {blackMoves:0,abstractBlackPasses:0,outcomesByKind:{},outcomesByStatus:{}};
    const retain=(status,kind,reason,node,extra={})=>{
      status=releaseOutcomeStatus(status,kind);
      const scopeCounts=areaStats(node);
      scopeCounts.outcomesByKind[kind]=(scopeCounts.outcomesByKind[kind]??0)+1;
      scopeCounts.outcomesByStatus[status]=(scopeCounts.outcomesByStatus[status]??0)+1;
      for(const target of [coverage,stats]){
        target.outcomesByKind[kind]=(target.outcomesByKind[kind]??0)+1;
        target.outcomesByStatus[status]=(target.outcomesByStatus[status]??0)+1;
        target.maximumPlies=Math.max(target.maximumPlies,node.history.length);
        if(unresolvedStatus(status)){
          target.unresolved++;
          target.unresolvedByKind[kind]=(target.unresolvedByKind[kind]??0)+1;
          target.unresolvedByReason[reason]=(target.unresolvedByReason[reason]??0)+1;
        }
      }
      if(status==="failure"){coverage.failures++;stats.failures++;}
      if(status==="inconclusive"){coverage.inconclusive++;stats.inconclusive++;}
      if(unresolvedStatus(status))coverage.searchComplete=false;
      // Search every branch allowed by the limits, but keep the interface small:
      // one witness per phase/outcome kind with exact occurrence/reason counts.
      const area=releaseArea(node),caseKey=`${area}:${kind}`,existing=retained.get(caseKey);
      if(existing){existing.occurrences++;existing.reasonCounts[reason]=(existing.reasonCounts[reason]??0)+1;return;}
      const interiorScope=replyScopes.get(node.criticalPawn?.areaId);
      const entry={id:`${template.id}:${arrangement.id}:${caseKey}`,arrangementId:arrangement.id,status,kind,reason,occurrences:1,reasonCounts:{[reason]:1},
        setup:arrangement.setup,pieces:arrangement.context?.pieces, bounds:localBounds,stateQueenOrigin:arrangement.stateQueenOrigin,
        ...(node.criticalPawn?{criticalPawn:node.criticalPawn}:{}),releaseArea:area,...(interiorScope?{interiorScope}:{}),allowBlackPass:settings.allowBlackPass,
        witness:node.history,attackerModel:{...LOCAL_AUDIT_ATTACKER_MODEL},assumptions:[...(arrangement.assumptions??[]),settings.isolateInteriors?releaseScopeDescription:"All local Black actors may move.",...(settings.allowBlackPass?["Black may pass abstractly to represent a move in another interior or component; it changes no local occupancy and is not a legal chess move."]:[])],...extra};
      retained.set(caseKey,entry);cases.push(entry);
    };
    const stop=(status,kind,reason,node,extra={})=>{
      retain(status,kind,reason,node,extra);
      return {kind:status==="endpoint"?"endpoint":status==="defended"?"terminal":status==="failure"?"failure":"unresolved",reasonKind:kind,node};
    };
    const entranceStop=(node,stage,allowPendingPawnCapture=true,blackToMove=!allowPendingPawnCapture)=>{
      const checked=checkConfinement(node.board,{history:node.history,allowPendingPawnCapture,blackToMove});
      if(checked.ok)return null;
      const certain=checked.violations.filter(v=>!v.requiresAdjoiningGeometry),violations=certain.length?certain:checked.violations,threat=violations[0];
      return stop(certain.length?"failure":"context-required",certain.length?threat.kind:"black-component-confinement-context-required",
        certain.length?(threat.reason??"A local Black piece violates the component confinement criterion."):
          "The component confinement check requires missing adjoining geometry or an explicit actor owner; the isolated fixture cannot certify it.",
        node,{analysis:{stage,violations},...(threat.threatenedMove?{threatenedMove:threat.threatenedMove,threatenedMovePlayed:false}:{})});
    };
    const queue=new ReleaseSearchQueue(),seen=new Map(),graph=new Map(),tailSolved=new Map();let convergenceWitness=null;
    const proofs=new ReleaseProofGraph(),moveKey=move=>move.pass?"abstract-black-pass":JSON.stringify([move.from,move.to,move.piece,move.captured??null]);
    const tailProofFits=node=>{
      const proof=proofs.get(node.signature);
      if(proof?.success&&node.history.length+2*proof.blackTurns<=limits.maxPlies)return true;
      return tailSolved.has(node.signature)&&node.history.length+2*tailSolved.get(node.signature)<=limits.maxPlies;
    };
    const reuseCompletedProof=node=>{
      const proof=proofs.get(node.signature);
      if(!proof||node.history.length+2*proof.blackTurns>limits.maxPlies)return false;
      for(const target of [stats,coverage]){
        target.proofCacheClosures=(target.proofCacheClosures??0)+1;
        target.proofSuccessClosures=(target.proofSuccessClosures??0)+Number(proof.success);
        target.transpositionHits++;
      }
      return true;
    };
    const reuseTailProof=()=>{for(const target of [stats,coverage]){target.tailCacheClosures++;target.tailTranspositionHits++;target.transpositionHits++;}};
    const liberationEndpoint=(node,liberation)=>{
      coverage.endpoints++;stats.endpoints++;
      return stop("endpoint","non-state-queen-liberated","An original blockaded non-state White queen now has a physical move.",node,
        {liberation,potentialMovePlayed:false});
    };
    const refusedGateCapture=(node,proposedMove,violations)=>stop("failure","defended-gate-bishop-capture",
      "The proposed White capture of a defended gate bishop was rejected before play.",node,
      {proposedMove,proposedMovePlayed:false,analysis:{stage:"white-capture-invariants",violations}});
    const white=(node,entranceChecked=false,beforeOpening=null,changedSquares=[])=>{
      const invariantState=checkReleaseInvariants(node.board,invariantOptions(node.history));
      if(!invariantState.ok)return stop("failure",invariantState.violations[0].kind,
        "An original-construction Black immobility or actor-identity invariant is already violated at this position.",node,
        {analysis:{stage:node.history.length?"black-response-invariants":"setup-invariants",violations:invariantState.violations}});
      if(!entranceChecked){const stopped=entranceStop(node,node.history.length?"black-response-invariants":"setup-invariants");if(stopped)return stopped;}
      const last=node.history.at(-1);
      const liberation=beforeOpening&&newlyLiberatedQueen(originalBoard,beforeOpening,node,changedSquares);
      // The opening assumes a spent Black tempo. Check standing capture
      // obligations without recording a fictitious preceding move.
      const openingCapture=!last&&policy.captureExceptions.some(rule=>rule.targets.includes(node.board.get(key(rule.to))));
      const captureTarget=last?.side==="B"?last:!last&&policy.kingOrigins?.length?{piece:"kingsB",to:policy.kingOrigins[0]}:
        openingCapture||liberation?{side:"B",pass:true}:null;
      let reply=captureTarget?chooseWhiteCapture(node.board,captureTarget,policy,{...invariantOptions(node.history),excludedOrigins:[arrangement.stateQueenOrigin]}):null;
      // A bishop can capture a pawn adjacent to a blockaded queen and thereby
      // open its own square. Play the eligible guardian's due recapture before
      // testing whether the queen is still free on the resulting board.
      const bishopRecapture=last?.piece==="bishopsB"&&last.captured==="pawnsW"&&
        reply?.ok&&reply.captured==="bishopsB"&&same(reply.to,last.to);
      if(liberation && !bishopRecapture && reply?.captured!=="kingsB" && !reply?.authoredCaptureException &&
          (!last?.to || inBounds(last.to,localBounds)) &&
          checkReleaseInvariants(node.board,{...invariantOptions(node.history),allowPendingKingCapture:false}).ok &&
          checkConfinement(node.board,{history:node.history,allowPendingPawnCapture:false,blackToMove:false}).ok)
        return liberationEndpoint(node,liberation);
      if(node.history.length>=limits.maxPlies){stats.truncations.push("maxPlies");return stop("inconclusive","ply-limit","The recorded ply limit was reached before the next programmed White response.",node,
        {analysis:{stage:"continuation-search",limitsReached:["maxPlies"],recordedPlies:node.history.length},nextStep:"Increase this phase's ply limit to inspect the next actual White response; this stopped branch is not a proven failure."});}
      const activeRelease=node.continuation?.version===WHITE_QUEEN_RELEASE_VERSION&&node.continuation.source===template.source;
      const committed=jzDualGateCommitted(template,node.history,arrangement.stateQueenOrigin);
      const releaseMayPreempt=reply?.ok&&!reply.exposedQueenPriority&&!reply.authoredCaptureException&&reply.captured!=="kingsB"&&
        ((activeRelease&&reply.piece!=="queensW")||(committed&&!mandatoryJzGuardian(reply,last,regions)));
      let planningAttempts=[];
      if(!reply?.ok||releaseMayPreempt){
        const guardianCapture=releaseMayPreempt?reply:null;
        const retried=chooseWhiteQueenReleaseResponse(node.board,{template,stateQueen:node.queen,stateQueenOrigin:arrangement.stateQueenOrigin,history:node.history,policy,regions,
          baseline:invariantBaseline,actorLocations:invariantActorLocations,checkInteriorTargets,
          ...(guardianCapture?{guardianCapture}:{}),
          continuation:node.continuation,mainLineMove:localWhiteMainLineMove(template,node.queen,node.board),limits:{maxNodes:limits.maxPlanNodes,maxWhiteMoves:limits.maxPlies}},
          {levels:planningRetryLevels,choose,onAttempt:attempt=>{
            for(const target of [stats,coverage]){target.planningRetries++;target.maximumPlanNodes=Math.max(target.maximumPlanNodes,attempt.maxPlanNodes);
              target.planningAttemptsByBudget[attempt.maxPlanNodes]=(target.planningAttemptsByBudget[attempt.maxPlanNodes]??0)+1;}
          }});
        reply=retried.reply;planningAttempts=retried.attempts;
        if(retried.rescued){stats.planningRescues++;coverage.planningRescues++;}
      }
      if(!reply?.ok){
        // Settle mandatory capture deadlines without inventing a White wait
        // or a subsequent Black turn when no White continuation was selected.
        const missedPawnCapture=entranceStop(node,"white-response-invariants",false,false);if(missedPawnCapture)return missedPawnCapture;
        const settled=checkReleaseInvariants(node.board,{...invariantOptions(node.history),allowPendingKingCapture:false});
        if(!settled.ok)return stop("failure",settled.violations[0].kind,"The HALT king left its two shuffle squares and White supplied no immediate capture.",node,
          {analysis:{stage:"white-response-invariants",violations:settled.violations}});
        if(reply?.status==="defended-gate-bishop-capture"&&reply.analysis?.rejectedCandidate)
          return refusedGateCapture(node,reply.analysis.rejectedCandidate,reply.analysis.violations);
        const contextRequired=reply?.status==="context-required",planningLimit=reply?.status==="inconclusive",authoredChoice=reply?.status==="authored-choice-required",unsafeGuardian=reply?.status==="unsafe-guardian-capture";
        return stop("inconclusive",unsafeGuardian?"unsafe-white-guardian-response":authoredChoice?"authored-white-choice-required":contextRequired?"component-context-required":planningLimit?"release-planning-limit":"unsupported-white-continuation",
          reply?.reason??reply?.message??"No programmed White continuation is available.",node,{
            ...(reply?.guardianCaptureRejected?{guardianCaptureRejected:true}:{}),
            ...(reply?.proposedMove?{proposedMove:reply.proposedMove,proposedMovePlayed:false}:{}),
            ...(authoredChoice?{choices:reply.choices,contextExpected:true}:{}),
            analysis:{...reply?.analysis,...(planningAttempts.length?{planningAttempts}:{}),stage:reply?.analysis?.stage??(authoredChoice?"authored-white-choice":contextRequired?"assembly-context":planningLimit?"release-planning":"white-response"),queen:node.queen,
              ...(reply?.context?{context:reply.context}:{}),...(reply?.candidateCount!==undefined?{candidateCount:reply.candidateCount}:{}),
              ...(reply?.limits?{planningLimits:reply.limits}:{})},
            nextStep:unsafeGuardian?"The proposed guardian capture was rejected because it would break Black confinement. Inspect the recorded threat and repair the White continuation; more Black-response edges cannot make that rejected move safe.":
              authoredChoice?"Choose the authored WHITE-input branch. Both post-choice local phases are included separately in the inventory; a larger search budget cannot choose the input for the player.":
              contextRequired?"Continue on the actual adjoining machine geometry. Raising the isolated-component search budget cannot supply that missing board.":
              planningLimit?"Inspect the candidate plan and probe this configuration with a larger planning budget; no successful complete continuation has been certified.":
              "Inspect the current board and recorded route: the policy has no legal supported reply here. More Black-response edges alone do not add a White continuation."});
      }
      if(!node.history.length&&reply.release?.sequence)candidateSequences.set(arrangement.id,{
        sequence:reply.release.sequence.map(move=>({...move,side:"W"})),status:reply.release.status,endpoint:reply.release.endpoint??null,scope:reply.release.scope});
      if(node.board.get(key(reply.from))!==reply.piece||(reply.captured??null)!==(node.board.get(key(reply.to))??null)
        ||!finiteMoves(reply.from,reply.piece,node.board,localBounds,true).has(key(reply.to))){
        return stop("failure","illegal-white-response","The programmed White response is not legal in the full local fixture.",node,{proposedMove:reply});}
      const proposedInvariants=reply.captured==="kingsB"?{ok:true,violations:[]}:checkReleaseMove(node.board,reply,{...invariantOptions(node.history),stateQueen:node.queen});
      const defendedCapture=proposedInvariants.violations.find(v=>v.kind==="defended-gate-bishop-capture");
      if(defendedCapture)return refusedGateCapture(node,reply,proposedInvariants.violations);
      const applied=boardMove(node.board,reply.from,reply.to),move={...applied.move,side:"W",role:reply.role??"guardian-capture"};
      const identities=forkReleaseMap(node.identities);identities.set(key(move.to),identities.get(key(move.from)));identities.delete(key(move.from));
      const next={...node,board:applied.board,history:[...node.history,move],continuation:reply.release??node.continuation,identities,
        queen:same(reply.from,node.queen)?[...reply.to]:node.queen};
      if(settings.isolateInteriors&&!node.criticalPawn&&move.captured==="pawnsB"&&
          node.identities.get(key(move.from))==="state-queen"){
        const pawn=pawnByIdentity.get(node.identities.get(key(move.to)));
        if(!pawn)throw new Error("Missing original identity of captured Black pawn.");
        next.criticalPawn={...pawn,square:[...move.to],ply:next.history.length};
      }
      coverage.whiteMoves++;stats.whiteMoves++;
      if(move.captured==="kingsB")return stop("defended","black-king-captured","White captured Black's king under the viewer's terminal convention before the non-state-queen endpoint.",next);
      if(!proposedInvariants.ok)return stop("failure",proposedInvariants.violations[0].kind,
        "White's move gives an originally immobile Black non-pawn a legal move or loses its original actor identity.",next,
        {analysis:{stage:"white-response-invariants",violations:proposedInvariants.violations}});
      const whiteEntrance=entranceStop(next,"white-response-invariants",false);if(whiteEntrance)return whiteEntrance;
      if(replyScopes.size&&next.criticalPawn&&!next.criticalPawn.areaId)
        return stop("context-required","critical-pawn-owner-required","The captured pawn has no original interior assignment in this fixture.",next);
      if(reply.role?.includes("main-line"))coverage.mainLineResponses++;
      if(last?.side==="B"&&!last.pass&&next.board.get(key(last.to))===last.piece){
        if(!inBounds(last.to,localBounds))return stop("inconclusive","adjoining-context-required","A Black piece survives outside the finite fixture. Neighboring geometry is required to decide whether it is actually released.",next,
          {analysis:{stage:"assembly-context"},nextStep:"Continue this position on the adjoining machine board to distinguish a blocked boundary from a genuine escape."});
      }
      // Current confinement concerns played arrivals. A possible later blue
      // or edge move alone neither fails this turn nor requires geometry for
      // an unplayed escape. Nonterminal positions enumerate Black's next moves;
      // actual arrivals are checked before White can recapture.
      if(reply.piece==="queensW"&&!same(reply.from,node.queen)){
        coverage.endpoints++;stats.endpoints++;return stop("endpoint","first-non-state-queen-move","White has made the first move by a queen other than the tracked state queen. Play stops at this requested endpoint.",next);
      }
      const freed=newlyLiberatedQueen(originalBoard,node.board,next,[move.from]) ||
        (liberation&&newlyLiberatedQueen(originalBoard,beforeOpening,next,[...changedSquares,move.from]));
      if(freed)return liberationEndpoint(next,freed);
      if(same(reply.from,node.queen))next.queen=[...reply.to];
      if(next.history.length>=limits.maxPlies){stats.truncations.push("maxPlies");return stop("inconclusive","ply-limit","The recorded ply limit was reached before a non-state White queen moved or became unblocked.",next,
        {analysis:{stage:"continuation-search",limitsReached:["maxPlies"],recordedPlies:next.history.length},nextStep:"Increase this phase's ply limit to examine further actual Black replies; eventual release has not been established on this branch."});}
      delete next.pendingMoves;delete next.nextCandidate;delete next.tailCandidate;delete next.tailAttempted;
      return {kind:"continue",node:next};
    };
    const enqueue=next=>{
      const signature=exactKey(next);
      if(next.signature){if(!graph.has(next.signature))graph.set(next.signature,new Set());graph.get(next.signature).add(signature);}
      if(!graph.has(signature))graph.set(signature,new Set());
      if(next.ancestors.has(signature)){coverage.cycleBranches++;stats.cycleBranches++;retain("inconclusive","cycle","This exact actor/continuation state recurs on its own ancestry; eventual release is not established.",next);return;}
      if(tailProofFits({...next,signature})){reuseTailProof();return;}
      const previousDepth=seen.get(signature);
      if(previousDepth!==undefined&&previousDepth<=next.history.length){coverage.transpositionHits++;stats.transpositionHits++;convergenceWitness=compact(next);return;}
      // Arrival depth affects the remaining ply allowance. A shorter route
      // must reopen an exact position first reached by a longer route; the
      // latter may have stopped before an otherwise executable release.
      if(previousDepth===undefined){coverage.uniquePositions++;stats.uniquePositions++;}
      else{coverage.horizonReopens++;stats.horizonReopens++;}
      seen.set(signature,next.history.length);
      next.signature=signature;next.ancestors=new Set(next.ancestors);next.ancestors.add(signature);
      next.releaseDistance=next.continuation?.endpoint&&next.continuation.sequence?Math.max(0,next.continuation.sequence.length-(next.continuation.cursor??0)):Infinity;
      if(settings.searchOrder==="balanced"&&execution.tailSearch!==false&&!next.tailAttempted&&next.history.length>1){
        const remaining=next.continuation?.sequence?.slice(next.continuation.cursor??0),last=remaining?.[0];
        next.tailCandidate=Boolean(next.continuation?.endpoint&&remaining?.length===1&&last.piece==="queensW"&&!same(last.from,next.queen)
          ||chooseNewlyFreedWhiteQueen(next.board,{template,stateQueen:next.queen,history:next.history,regions,...invariantOptions(next.history)}).ok);
      }
      queue.push(compact(next));
    };
    const accept=outcome=>{if(outcome.kind==="continue")enqueue(outcome.node);};
    const noBlackMove=node=>{
      proofs.noMoves(exactKey(node));
      return stop("inconclusive","external-black-turn-required","No local Black move is available. A legal noninterfering move elsewhere requires assembled-game context; a chess pass is not inserted.",node,
        {analysis:{stage:"assembly-context"},nextStep:"Provide the actual adjoining machine position and a legal Black move there; larger isolated search limits cannot create a waiting resource."});
    };
    // Both ordinary expansion and the short finishing verifier use this exact
    // evaluator. Every attempted edge, including a failed finishing attempt,
    // consumes the same global maxEdges budget and records its real outcome.
    const advance=(node,move)=>{
      const parent=exactKey(node);
      const recorded=outcome=>{
        proofs.record(parent,moveKey(move),outcome.kind==="continue"?{child:exactKey(outcome.node)}:
          outcome.reasonKind==="ply-limit"?{pending:true}:{terminal:true,success:["endpoint","terminal"].includes(outcome.kind)});
        return outcome;
      };
      stats.blackMoves++;coverage.blackMoves++;
      const scopeCounts=areaStats(node);scopeCounts.blackMoves++;
      if(move.pass){stats.abstractBlackPasses++;coverage.abstractBlackPasses++;scopeCounts.abstractBlackPasses++;}
      depthStats(node.history.length).testedReplies++;if(node.history.length===1)stats.rootRepliesTested++;
      if(stats.blackMoves%1024===0)execution.onProgress?.({source:template.source,arrangementId:arrangement.id,blackMoves:stats.blackMoves,endpoints:stats.endpoints,states:stats.states,
        tailClosed:stats.tailClosed,tailEdges:stats.tailEdges,pendingPositions:queue.length});
      if(move.pass)return recorded(white({...node,history:[...node.history,move]}));
      const applied=boardMove(node.board,move.from,move.to),owners=forkReleaseMap(node.owners);
      owners.set(key(move.to),owners.get(key(move.from)));owners.delete(key(move.from));
      const identities=forkReleaseMap(node.identities);identities.set(key(move.to),identities.get(key(move.from)));identities.delete(key(move.from));
      const next={...node,board:applied.board,history:[...node.history,move],owners,identities,queen:same(move.to,node.queen)?null:node.queen};
      const invariantState=checkReleaseInvariants(next.board,invariantOptions(next.history));
      if(!invariantState.ok)return recorded(stop("failure",invariantState.violations[0].kind,
        "Black's legal reply gives an originally immobile Black non-pawn a legal move. The violation is recorded immediately, before White can recapture.",next,
        {analysis:{stage:"black-response-invariants",violations:invariantState.violations}}));
      const blackEntrance=entranceStop(next,"black-response-invariants");if(blackEntrance)return recorded(blackEntrance);
      const violation=releaseSafetyViolation(move);
      return recorded(violation?stop("failure",violation.kind,violation.reason,next,{survivor:move.to}):
        white(next,true,node.board,move.captured?.endsWith("W")?[move.to]:[]));
    };
    const finishTail=root=>{
      root.tailAttempted=true;root.tailCandidate=false;
      const result=verifyReleaseTail(root,{maxBlackTurns:2,maxEdges:Math.min(256,limits.maxEdges-stats.blackMoves),solved:tailSolved,
        // A partially explored cursor supplies only a reply suffix. Its earlier
        // children may still be open, so finishing that suffix cannot publish
        // or consume a certificate for the complete position.
        keyOf:node=>{
          if((node.nextCandidate??0)>0)return null;
          const signature=exactKey(node);
          const required=tailSolved.get(signature);
          return required!==undefined&&node.history.length+2*required>limits.maxPlies?null:signature;
        },advance,
        moves:node=>{
          const moves=node.pendingMoves??blackReplies(node),depth=depthStats(node.history.length);
          proofs.open(exactKey(node),moves.map(moveKey));
          if(!node.pendingMoves){depth.expandedPositions++;depth.knownLegalReplies+=moves.length;}
          return moves.slice(node.nextCandidate??0);
        },
        onLeaf:outcome=>{if(outcome.reason==="no-black-moves")noBlackMove(outcome.node);},
        onPending:(node,{reason,moves,offset})=>{
          if(reason==="cycle"){coverage.cycleBranches++;stats.cycleBranches++;retain("inconclusive","cycle","This exact state recurs inside the finishing check; eventual release is not established.",node);return;}
          const next={...node,tailAttempted:true,tailCandidate:false};
          if(moves){
            // The verifier received the untested suffix, but the persisted
            // cursor indexes the full, stable legal-reply list used by the GUI.
            next.pendingMoves=node.pendingMoves??moves;next.nextCandidate=(node.nextCandidate??0)+offset;
          }
          // An interrupted root cursor already owns its seen-state entry.
          if(node===root)queue.push(compact(next));else enqueue(next);
        }});
      for(const target of [stats,coverage]){
        target.tailSearches++;target.tailClosed+=Number(result.closed);target.tailPositions+=result.positions;
        target.tailEdges+=result.edges;target.tailTranspositionHits+=result.transpositionHits;target.transpositionHits+=result.transpositionHits;
      }
    };
    accept(white({board:boardBase,queen:arrangement.stateQueenOrigin,history:[],continuation:null,owners:ownerBase,identities:identityBase,ancestors:new Set()},
      false,originalBoard,arrangement.setup.map(([at])=>point(at))));
    // Three replies prefer the shortest remaining executable release suffix,
    // descending by recency on ties. Every fourth serves the shallowest waiting
    // cursor, so one large subtree cannot hide the immediate Black responses.
    // At the general node limit, expanded cursors and exact short finishing
    // checks remain eligible within the unchanged global edge budget.
    while(true){
    while(queue.length&&stats.blackMoves<limits.maxEdges&&!(settings.stopAfterCounterexample&&stats.failures)){
      const queued=queue.take({shallowest:settings.searchOrder==="shallow-first"||stats.blackMoves%4===0,shortestFirst:execution.shortestFirst!==false,
        allowUnopened:stats.states<limits.maxNodes,allowTail:stats.rootRepliesTested===stats.rootRepliesTotal});
      if(!queued)break;
      if(reuseCompletedProof(queued))continue;
      if(queued.history.length>seen.get(queued.signature)){
        // The shorter representative owns a fresh complete reply cursor.
        // Dropping this older cursor cannot omit any legal Black choice.
        coverage.staleQueuedPositions++;stats.staleQueuedPositions++;continue;
      }
      if(tailProofFits(queued)){reuseTailProof();continue;}
      const node=restore(queued),depth=depthStats(node.history.length);
      if(node.tailCandidate&&stats.rootRepliesTested===stats.rootRepliesTotal){finishTail(node);continue;}
      if(!node.pendingMoves){
        stats.states++;coverage.states++;node.pendingMoves=blackReplies(node);node.nextCandidate=0;
        proofs.open(node.signature,node.pendingMoves.map(moveKey));
        depth.expandedPositions++;depth.knownLegalReplies+=node.pendingMoves.length;
        if(node.history.length===1)stats.rootRepliesTotal=node.pendingMoves.length;
      }
      if(!node.pendingMoves.length){noBlackMove(node);continue;}
      const move=node.pendingMoves[node.nextCandidate++];
      if(node.nextCandidate<node.pendingMoves.length)queue.push(compact(node));
      accept(advance(node,move));
    }
    // A later successful tail may close a position queued earlier through a
    // different path. Reuse only its full exact-state certificate and only if
    // the recorded ply allowance can accommodate that proof. No edge is run.
    queue.removeIf(node=>{
      if(node.history.length>seen.get(node.signature)){stats.staleQueuedPositions++;coverage.staleQueuedPositions++;return true;}
      if(reuseCompletedProof(node))return true;
      if(!tailProofFits(node))return false;
      reuseTailProof();return true;
    });
    if(settings.stopAfterCounterexample&&stats.failures){
      stats.counterexampleStops=1;coverage.counterexampleStops++;
      stats.retiredPositionsAfterCounterexample=queue.length;
      stats.knownRepliesAfterCounterexample=queue.snapshot().reduce((n,node)=>n+(node.pendingMoves?node.pendingMoves.length-(node.nextCandidate??0):0),0);
      coverage.retiredPositionsAfterCounterexample+=stats.retiredPositionsAfterCounterexample;
      coverage.knownRepliesAfterCounterexample+=stats.knownRepliesAfterCounterexample;
      if(queue.length)coverage.searchComplete=false;
      queue.removeIf(()=>true);break;
    }
    if(queue.length&&remainingStages.length){
      const maxEdges=remainingStages.shift();
      stats.budgetExtensions.push({afterBlackMoves:stats.blackMoves,pendingPositions:queue.length,previousMaxEdges:limits.maxEdges,maxEdges});
      limits.maxEdges=maxEdges;
      execution.onBudgetExtension?.({source:template.source,arrangementId:arrangement.id,...stats.budgetExtensions.at(-1)});
      continue;
    }
    break;
    }
    if(queue.length){
      stats.truncatedPhases=1;coverage.truncatedPhases++;
      stats.unexpandedStates=stats.pendingPositions=queue.length;
      stats.unexpandedPositions=queue.snapshot().filter(node=>!node.pendingMoves).length;
      stats.partiallyExpandedPositions=queue.length-stats.unexpandedPositions;
      // The reviewer keeps one pending witness per release interior. Rebuild
      // the legal reply list for each of those witnesses, leaving every other
      // unopened position's reply count unknown.
      const pending=queue.snapshot().map(node=>({node,total:node.pendingMoves?.length??null,offset:node.nextCandidate??0})).sort((a,b)=>b.node.history.length-a.node.history.length);
      const representedAreas=new Set();
      for(const item of pending){
        const area=releaseArea(item.node);
        if(!representedAreas.has(area)){
          representedAreas.add(area);
          const moves=item.node.pendingMoves??blackReplies(restore(item.node));
          item.total=moves.length;item.first=moves[item.offset];
        }
        const depth=depthStats(item.node.history.length);item.count=item.total===null?0:item.total-item.offset;
        depth.pendingPositions++;depth.pendingReplies+=item.count;
        if(!item.node.pendingMoves&&item.total!==null)depth.knownLegalReplies+=item.total;
      }
      stats.knownPendingReplies=pending.reduce((n,item)=>n+item.count,0);
      stats.deepestPendingPlies=pending[0].node.history.length;
      for(const field of ["unexpandedStates","pendingPositions","unexpandedPositions","partiallyExpandedPositions","knownPendingReplies"])coverage[field]+=stats[field];
      const limitsReached=[];if(stats.states>=limits.maxNodes)limitsReached.push("maxNodes");if(stats.blackMoves>=limits.maxEdges)limitsReached.push("maxEdges");
      stats.truncations.push(...limitsReached);
      for(const {node,total,offset,first}of pending)retain("inconclusive","pending-frontier","The search budget ended at this pending position. Its unexamined legal Black replies can all be inspected from the saved position and reply cursor; this is not a claim that White cannot continue.",node,{
        analysis:{stage:"continuation-search",limitsReached,pendingPositions:stats.pendingPositions,unexpandedPositions:stats.unexpandedPositions,
          partiallyExpandedPositions:stats.partiallyExpandedPositions,knownPendingReplies:stats.knownPendingReplies,
          recordedPlies:node.history.length,expandedPositions:stats.states,blackReplies:stats.blackMoves,
          positionExpanded:Boolean(node.pendingMoves),...(first?{nextUntestedBlackReply:first}:{})},
        ...(total!==null?{pendingBlackReplyCursor:{offset,total}}:{}),pendingRepliesTested:false,
        nextStep:`Probe this phase with a larger ${limitsReached.join(" and ")} budget. Its ${stats.endpoints} completed endpoint branches are separate successes; the remaining branches are untested.`});
    }
    if(!stats.cycleBranches&&convergenceWitness&&releaseGraphHasCycle(graph)){coverage.cycleBranches++;stats.cycleBranches++;
      retain("inconclusive","cycle","The exact-state response graph contains a reachable cycle across merged branches; eventual release is not established.",convergenceWitness);}
    stats.truncations=[...new Set(stats.truncations)];stats.depthCoverage=[...depths.values()].sort((a,b)=>a.pliesBeforeBlackReply-b.pliesBeforeBlackReply);
    if(stats.truncations.length&&!stats.truncatedPhases){stats.truncatedPhases=1;coverage.truncatedPhases++;}
    coverage.rootRepliesTotal+=stats.rootRepliesTotal;coverage.rootRepliesTested+=stats.rootRepliesTested;arrangementCoverage.push(stats);
    execution.onPhaseComplete?.({source:template.source,arrangementId:arrangement.id,coverage:stats});
  }
  const contextExpected=!arrangements.length&&(/^(misc\/wall_|misc\/pipe_(?:l_no_leak|r_no_leak|quantum)\.txt$)/.test(template.source)
    ||["misc/halt_state_middle.txt","state_caps/halt_state_bottom.txt","transitions/transition_exit_start.txt",
      "transitions/horizontal_white_input_connector.txt","transitions/crossing.txt","transitions/diagonal_pipe_quantum.txt","transitions/bishop_lock.txt"].includes(template.source));
  if(!arrangements.length){coverage.searchComplete=false;cases.push({id:`${template.id}:missing-state-queen-context`,status:"context-required",kind:"missing-state-queen-context",
    ...(contextExpected?{contextExpected:true}:{}),
    reason:contextExpected?"This assembly primitive has no separate authored state-queen stop. Its omission from local queen-release phases is expected; use its enclosing machine route. It is neither a failed nor a passing release test.":
      "No authored state-queen stop has been extracted for this component. Its enclosing route/context is required; this missing fixture is not a passing release test.",witness:[]});}
  const status=releaseRowStatus(coverage,arrangements.length);
  return {templateId:template.id,source:template.source,attackerModel:{...LOCAL_AUDIT_ATTACKER_MODEL},width:template.width,height:template.height,pieces:template.pieces,bounds,
    status,...(contextExpected?{contextExpected:true}:{}),context:localAuditContext(deviationContext(template)),regions:serializeDeviationRegions(regions),effectiveOptions:settings,coverage:{...coverage,arrangementCoverage},
    arrangements:arrangements.map(a=>{const plan=candidateSequences.get(a.id);return {...a,...(plan?{candidateWhiteSequence:plan.sequence,
      candidateWhitePlan:{status:plan.status,endpoint:plan.endpoint,scope:plan.scope}}:{})};}),cases};
}

export function summarizeWhiteQueenReleaseAudit(rows) {
  const summary={components:rows.length,arrangements:0,blackMoves:0,abstractBlackPasses:0,whiteMoves:0,endpoints:0,failures:0,inconclusive:0,unresolved:0,contextRequired:0,outcomesByStatus:{},
    planningRetries:0,planningRescues:0,planningAttemptsByBudget:{},maximumPlanNodes:0,proofCacheClosures:0,proofSuccessClosures:0,horizonReopens:0,staleQueuedPositions:0,
    counterexampleStops:0,retiredPositionsAfterCounterexample:0,knownRepliesAfterCounterexample:0,
    interiorConfigurations:0,safeInitialSquares:0,attackedInitialSquares:0,unexpandedInteriorContinuations:0,transpositionHits:0,uniquePositions:0,
    unresolvedByKind:{},unresolvedByReason:{},pendingPositions:0,truncatedPhases:0,unresolvedBranchStops:0,rootRepliesTotal:0,rootRepliesTested:0,
    tailSearches:0,tailClosed:0,tailPositions:0,tailEdges:0,tailTranspositionHits:0,tailCacheClosures:0,
    invariantValidInitialSetups:0,invariantInvalidInitialSetups:0,
    confinementValidInitialSetups:0,confinementInvalidInitialSetups:0,confinementContextInitialSetups:0,
    confinementViolationsByKind:{},confinementContextByKind:{}};
  for(const row of rows){for(const field of ["arrangements","blackMoves","abstractBlackPasses","whiteMoves","endpoints","failures","inconclusive"])summary[field]+=row.coverage[field]??0;
    summary.unresolved+=row.coverage.unresolved??row.coverage.inconclusive??0;if(row.status==="context-required")summary.contextRequired++;
    for(const [status,count]of Object.entries(row.coverage.outcomesByStatus??{}))summary.outcomesByStatus[status]=(summary.outcomesByStatus[status]??0)+count;}
  for(const row of rows){for(const field of ["planningRetries","planningRescues","proofCacheClosures","proofSuccessClosures","horizonReopens","staleQueuedPositions","counterexampleStops","retiredPositionsAfterCounterexample","knownRepliesAfterCounterexample"])summary[field]+=row.coverage[field]??0;
    summary.maximumPlanNodes=Math.max(summary.maximumPlanNodes,row.coverage.maximumPlanNodes??0);
    for(const [budget,count]of Object.entries(row.coverage.planningAttemptsByBudget??{}))summary.planningAttemptsByBudget[budget]=(summary.planningAttemptsByBudget[budget]??0)+count;}
  for(const row of rows)for(const field of ["unresolvedByKind","unresolvedByReason"])for(const [reason,count]of Object.entries(row.coverage[field]??{}))summary[field][reason]=(summary[field][reason]??0)+count;
  for(const row of rows){summary.pendingPositions+=row.coverage.pendingPositions;summary.truncatedPhases+=row.coverage.truncatedPhases;summary.rootRepliesTotal+=row.coverage.rootRepliesTotal;summary.rootRepliesTested+=row.coverage.rootRepliesTested;}
  for(const row of rows)for(const field of ["tailSearches","tailClosed","tailPositions","tailEdges","tailTranspositionHits","tailCacheClosures"])summary[field]+=row.coverage[field]??0;
  summary.unresolvedBranchStops=summary.unresolved-summary.pendingPositions;
  for(const row of rows){summary.interiorConfigurations+=row.coverage.setupInventory.configurations;summary.safeInitialSquares+=row.coverage.setupInventory.safeInitialSquares;
    summary.attackedInitialSquares+=row.coverage.setupInventory.attackedInitialSquares;summary.unexpandedInteriorContinuations+=row.coverage.setupInventory.unexpandedContinuations;
    summary.transpositionHits+=row.coverage.transpositionHits;summary.uniquePositions+=row.coverage.uniquePositions;}
  for(const row of rows)for(const field of ["invariantValidInitialSetups","invariantInvalidInitialSetups","confinementValidInitialSetups","confinementInvalidInitialSetups","confinementContextInitialSetups"])
    summary[field]+=row.coverage.setupInventory[field]??0;
  for(const row of rows)for(const field of ["confinementViolationsByKind","confinementContextByKind"])
    for(const [kind,count]of Object.entries(row.coverage.setupInventory[field]??{}))summary[field][kind]=(summary[field][kind]??0)+count;
  return summary;
}

// Phase searches are independent under the same complete component regions.
// Combining their evidence lets the CLI checkpoint finished phases without
// serializing live search internals or repeating their tested branches.
export function combineWhiteQueenReleasePhases(rows) {
  if(!rows.length)throw new Error("At least one release phase row is required.");
  const first=rows[0],coverage={...first.coverage};
  for(const row of rows)if(row.source!==first.source||JSON.stringify(row.pieces)!==JSON.stringify(first.pieces)||JSON.stringify(row.regions)!==JSON.stringify(first.regions))
    throw new Error("Release phases must share their exact component geometry and regions.");
  for(const [field,value]of Object.entries(coverage))if(typeof value==="number")coverage[field]=field.startsWith("maximum")
    ?Math.max(...rows.map(row=>row.coverage[field]??0)):rows.reduce((n,row)=>n+(row.coverage[field]??0),0);
  for(const field of ["outcomesByKind","outcomesByStatus","unresolvedByKind","unresolvedByReason","planningAttemptsByBudget"]){coverage[field]={};
    for(const row of rows)for(const [kind,count]of Object.entries(row.coverage[field]??{}))coverage[field][kind]=(coverage[field][kind]??0)+count;
  }
  coverage.arrangementCoverage=rows.flatMap(row=>row.coverage.arrangementCoverage);
  coverage.searchComplete=rows.every(row=>row.coverage.searchComplete);
  const arrangements=rows.flatMap(row=>row.arrangements),cases=rows.flatMap(row=>row.cases);
  if(new Set(arrangements.map(a=>a.id)).size!==arrangements.length)throw new Error("Duplicate release phase in checkpoint assembly.");
  const status=releaseRowStatus(coverage,arrangements.length);
  return {...first,coverage,arrangements,cases,status};
}

export function releaseAuditSettings(options={}) {
  if(options.maxQueens!==undefined&&options.maxQueens!==0)throw new Error("Register queens do not exist in automated release audits; maxQueens must be zero.");
  return {isolateInteriors:true,allowBlackPass:true,planningRetryLevels:[...RELEASE_PLANNING_RETRY_LEVELS],stopAfterCounterexample:false,...options,
    searchOrder:options.searchOrder??(options.stopAfterCounterexample?"shallow-first":"balanced")};
}

export function* whiteQueenReleaseJobs(templates,options,includeSource=()=>true) {
  const inventory=whiteQueenReleaseArrangements(templates),blackInventory=localAuditArrangements(templates);
  for(const template of templates.filter(isDeviationComponent)){
    if(options.sourceFilter&&!template.source.includes(options.sourceFilter)||!includeSource(template.source))continue;
    const authored=inventory.get(template.source)??[];
    const regions=deviationRegions(template,authored.map(a=>a.stateQueenOrigin));
    let arrangements=options.arrangementFilter?authored.filter(a=>a.id===options.arrangementFilter):authored;
    const context=horizontalDeviationContexts(template,templates)[0];
    if(context)arrangements=arrangements.map(a=>({...a,context}));
    yield {template,arrangements,regions,setupArrangements:blackInventory.arrangements.get(template.source)??[]};
  }
}

export function whiteQueenReleasePhaseRequest({template,regions},arrangement,options) {
  const override=phaseOverride(options,template,arrangement);
  const limits=Object.fromEntries(limitFields.map(field=>[field,override?.[field]??options[field]??DEFAULT_RELEASE_AUDIT_OPTIONS[field]]));
  for(const field of ["planningRetryLevels","edgeSchedule","stopAfterCounterexample","searchOrder","isolateInteriors","allowBlackPass"])
    limits[field]=override?.[field]??options[field];
  return {template,arrangement,attackerModel:{...LOCAL_AUDIT_ATTACKER_MODEL},options:limits,regions:serializeDeviationRegions(regions)};
}

export function compileWhiteQueenReleaseAudit(templates,options={},onProgress=()=>{},execution={}) {
  options=releaseAuditSettings(options);
  const rows=[];
  for(const job of whiteQueenReleaseJobs(templates,options,execution.includeSource)){
    const {template,regions,arrangements,setupArrangements}=job;
    const phases=arrangements.map(arrangement=>{
      const request=execution.loadPhase||execution.savePhase?whiteQueenReleasePhaseRequest(job,arrangement,options):null;
      const cached=request&&execution.loadPhase?.(request);
      if(cached){execution.onPhaseReused?.({source:template.source,arrangementId:arrangement.id});return {...cached,effectiveOptions:{...DEFAULT_RELEASE_AUDIT_OPTIONS,...options}};}
      const phase=auditWhiteQueenRelease(template,[arrangement],options,{...execution,regions});
      if(request)execution.savePhase?.(request,phase);
      return phase;
    });
    const row=phases.length?combineWhiteQueenReleasePhases(phases):auditWhiteQueenRelease(template,[],options,{...execution,regions});
    row.coverage.setupInventory=inventoryWhiteQueenInteriorSetups(template,setupArrangements);
    rows.push(row);onProgress(row,rows.length);
  }
  return whiteQueenReleaseReport(rows,options);
}

export function whiteQueenReleaseReport(rows,options) {
  const summary=summarizeWhiteQueenReleaseAudit(rows);
  return {format:"minsky-black-deviation-audit/v3",auditKind:"white-queen-release",attackerModel:{...LOCAL_AUDIT_ATTACKER_MODEL},releaseAuditVersion:WHITE_QUEEN_RELEASE_AUDIT_VERSION,whitePolicyVersion:WHITE_CAPTURE_POLICY_VERSION,
    invariants:{...currentBlackComponentCriteriaMetadata(),originalBlackImmobility:true,defendedGateBishopCaptureForbidden:true,checkedAfterEveryPly:true,transitionEntranceCaptureSquare:[13,24],jzUnrestrictedCaptureSquare:[52,43],haltKingShuffle:[[25,19],[25,18]],haltRookShuffle:[[25,20],[25,19]],blackInputCapture:{source:"state_blocks/black_input_gate.txt",squares:[[35,78],[35,79]],piece:"pawnsB"}},
    retention:{allUnresolved:false,allPendingPositions:false,successfulWitnesses:"representative",unresolvedWitnesses:"representative",pendingWitnesses:"representative"},
    options:{...DEFAULT_RELEASE_AUDIT_OPTIONS,...options},scope:{settlement:"With stopAfterCounterexample enabled, a real counterexample settles the phase's universal claim and remaining queued positions are retired explicitly. Their counts do not inflate tests, endpoint counts or passes. Zero pending positions after such retirement is not full search coverage.",endpoint:"After checking the reached position and any mandatory immediate response, stop when an original non-state White queen gains a physical move from complete blockade or actually moves. A captured Black king is separately terminal. The potential move is recorded without playing it.",
      model:"Each authored setup starts once. Before the original state queen physically captures a Black pawn, all local Black actors may move. After her first pawn capture, only Black actors that originally belonged to that pawn's interior may move, wherever those actors stand now. Where a partition exists, a captured pawn without an assigned interior requires additional context. Components without interiors retain all local actors. Abstract Black passes remain legal. Register queens are excluded. The full supplied board and all original confinement obligations remain active after every actual ply.",
      safety:"Original geometry is the immobility baseline, before any phase/setup edits. Every initially immobile Black non-pawn must retain zero legal moves after each Black and White ply; gaining even one move is an immediate failure except for the original HALT rook, whose actual moves may stay within (25,20)/(25,19); available rook moves alone are permitted, but any actual departure fails. The original HALT king may stay within (25,19)/(25,18); a move elsewhere requires the immediate White reply to capture it. When two original mobile Black gate bishops already guard each other, an eligible White guardian may capture either. Their mutual defense still excludes the state queen. Other Black defenders, including discovered recaptures, prevent a gate-bishop capture except on local (13,24) in transition entrances. JZ (52,43) permits any White capture, including a state-queen capture of a defended gate bishop. Actor identity follows authored setup relocation and actual history. Local non-pawns must not actually reach blue, except the original Crossing rook and Bishop Lock bishop. Original pawns of all four Pipe-L/Pipe-R variants are blue-exempt. BLACK-input pawns are blue-exempt on (35,78); the original pawn (35,80) is additionally exempt on (35,79). Other local pawn arrivals on blue require immediate White capture. Register queens are exempt. Actual arrival onto or beyond an original component edge fails for other non-pawns; for pawns only top/bottom arrivals fail, while lateral arrivals are allowed. Merely targeting blue or an edge is allowed, and White may recapture before arrival. These checks run at setup and after every actual ply, including before White recaptures. For nonexempt blue pawn arrivals, the capture deadline is settled after White responds; surviving moves beyond supplied geometry require context.",
      limits:"This is bounded evidence, not proof over all possible states or infinite-board Black responses. Register queens and deployments do not exist in this model; arbitrary changed arrangements and missing through-route contexts remain open.",
      counters:"Every encountered unresolved branch stop and pending frontier position is counted internally. The interface retains one representative per start, critical-pawn interior and outcome kind with exact occurrences and reasonCounts. Unresolved equals unresolvedBranchStops plus pendingPositions; inconclusive counts only budget, planning, region or cycle uncertainty, while context-required, choice-required and unsupported-policy retain distinct unresolved outcomes; truncatedPhases counts affected searches separately. A pendingBlackReplyCursor reproduces untested legal replies at the displayed representative only, without searching further or counting those moves as tested. Counts are not independent proofs or unique bugs, and future descendants of untested replies remain unknown.",
      scheduling:"The explicit shallow-first order is the default when stopping after a counterexample: it serves shortest histories first and disables preferential tail searches so short failures cannot hide behind deep successful endpoints. Balanced order otherwise follows this schedule: three replies prefer the shortest remaining candidate sequence, descending on ties; every fourth serves the shallowest pending position. Expanded cursors continue at the general node limit. After all immediate Black replies have been tested, positions with an available wall-queen move or a one-move endpoint suffix receive an exact finishing check of at most two Black turns and 256 edges. These checks do not spend general maxNodes slots; every attempted edge still consumes the same global maxEdges budget, and unfinished branches return to the queue. tailPositions/tailEdges/tailClosed report their separate work and completed checks, not complete phases. Both ordinary expansion and finishing checks populate a graph of complete legal reply sets. A completion certificate is reused only after all its replies and successor obligations resolve, and only when its maximum remaining Black-turn distance fits the ply allowance. Negative completions retain their failure/context/policy outcome and never become successful releases. Partial reply suffixes and ply cutoffs cannot certify a complete position. proofCacheClosures/proofSuccessClosures count graph reuse; tailCacheClosures counts additional positive-tail reuse, without inventing fresh endpoint counts. Per-phase rootRepliesTotal/rootRepliesTested and depthCoverage expose immediate-response coverage and deeper untested work separately.",
      allInteriorInventory:"Every empty geometric interior square in every saved Black arrangement, including each legal single earlier guard push, is checked for immediate Black attacks and original Black immobility/identity invariants. Invariant-invalid setup counts are separate from attacked-queen counts. These counts certify only the finite setup inventory; attack-safe or invariant-valid initial squares are not release passes. The sandbox pages bounded continuation probes separately.",
      transpositions:"Equivalent post-White states reuse exact actor identities, Black pawn owners, opening data, prior clearance history and remaining continuation. Ancestry and directed-graph checks distinguish genuine cycles from convergent branches. A shorter arrival reopens a previously seen position so that an earlier long route cannot consume its ply allowance. The planner separately caches equivalent opening suffixes, and retries eligible unresolved openings at 256, 1024 and 4096 planning nodes. The automatic JZ inventory includes exactly both critical pawns present and both absent; each both-absent variant inherits its intact phase budget unless explicitly overridden. Single-pawn-absent setups remain available for manual investigation but are not automatic test variants.",
      archive:"The archived extended pipe-crossing audit is not run, modified, resumed, or reproduced by this report."},summary,templates:rows};
}

// Keep one representative for each phase, release interior and outcome.
export function packWhiteQueenReleaseAudit(report) {
  return {...report,retention:{allUnresolved:false,allPendingPositions:false,successfulWitnesses:"representative",unresolvedWitnesses:"representative",pendingWitnesses:"representative"},
    scope:{...report.scope,counters:"Every encountered unresolved branch stop and pending frontier position is counted internally. The interface retains one representative per start, critical-pawn interior and outcome kind with exact occurrences and reasonCounts. Unresolved equals unresolvedBranchStops plus pendingPositions; inconclusive counts only budget, planning, region or cycle uncertainty, while context-required, choice-required and unsupported-policy retain distinct unresolved outcomes; truncatedPhases counts affected searches separately. A pendingBlackReplyCursor reproduces untested legal replies at the displayed representative only, without searching further or counting those moves as tested. Counts are not independent proofs or unique bugs, and future descendants of untested replies remain unknown."},
    templates:report.templates.map(row=>{
      const representatives=new Map();
      for(const item of row.cases){
        const signature=JSON.stringify([item.arrangementId??null,item.releaseArea??null,item.status,item.kind]);
        const existing=representatives.get(signature);
        if(!existing){representatives.set(signature,{...item,...(item.arrangementId?{id:[row.templateId,item.arrangementId,item.releaseArea,item.kind].filter(Boolean).join(":")}:{ }),occurrences:item.occurrences??1,reasonCounts:{...(item.reasonCounts??{[item.reason]:item.occurrences??1})}});continue;}
        existing.occurrences+=item.occurrences??1;
        for(const [reason,count]of Object.entries(item.reasonCounts??{[item.reason]:item.occurrences??1}))existing.reasonCounts[reason]=(existing.reasonCounts[reason]??0)+count;
      }
      const {mainLineResponses:_mainLineResponses,knownPendingReplies:_knownPendingReplies,...coverage}=row.coverage;
      if(coverage.arrangementCoverage)coverage.arrangementCoverage=coverage.arrangementCoverage.map(({knownPendingReplies:_known,...phase})=>({...phase,
        depthCoverage:phase.depthCoverage?.map(({knownLegalReplies:_legal,pendingReplies:_pending,...depth})=>depth)}));
      return {...row,coverage,cases:[...representatives.values()].map(item=>{
        if(!item.analysis)return item;const {knownPendingReplies:_known,...analysis}=item.analysis;return {...item,analysis};
      })};
    })};
}
