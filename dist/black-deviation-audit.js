import {currentBlackComponentCriteriaMetadata} from "./black-component-criteria.js";
import { finiteMoves, squareKey, squarePoint, inBounds } from "./finite-review-board.js";
import { compileWhiteCapturePolicy, chooseWhiteCapture, authoredGateBishopGroups, WHITE_CAPTURE_POLICY_VERSION } from "./white-strategy.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,pieceMobilityOffsets,invariantMobilityDestinations,allowedInvariantActorMove,blackDefendersAfterWhiteCapture} from "./release-invariants.js";
import {authoredWhiteCaptureExceptions,isAuthoredWhiteCapture} from "./white-guardian-exceptions.js";
import { componentLineBindings } from "./component-lines.js";
import { instructionReviewArrangements } from "./additional-review.js";
import { classifyBlackPawnObligation, classifyExistingGateGuardObligation } from "./black-deviation-obligations.js";
import { deviationStateKey } from "./deviation-state-key.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement,createTrustedBlackComponentConfinementChecker} from "./black-component-confinement.js";
import {ABSTRACT_BLACK_PASS,INTERIOR_PROJECTION_SCOPE,expandInteriorArrangements,compileInteriorScope} from "./interior-analysis.js";

import { deviationContext, deviationRegions, classifyDeviationSquare, registerQueenBudget, isDeviationComponent, serializeDeviationRegions } from "./black-deviation-regions.js";
export { deviationContext, deviationRegions };
export const BLACK_DEVIATION_AUDIT_FORMAT = "minsky-black-deviation-audit/v2";
const directions = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const boardOf = pieces => new Map(pieces.map(([x,y,piece]) => [`${x},${y}`,piece]));
const pieceList = board => [...board].map(([key,piece]) => [...squarePoint(key),piece]);
const orderedSetup = changes => [...changes].sort(([a],[b]) => a.localeCompare(b));
const color = piece => piece?.slice(-1);
const guardianOrder=["queensW","pawnsW","rooksW","bishopsW","knightsW","kingsW"];
const componentRegionCache=new WeakMap();
const componentRegions=template=>{
  if(!componentRegionCache.has(template))componentRegionCache.set(template,serializeDeviationRegions(deviationRegions(template)));
  return componentRegionCache.get(template);
};

// The horizontal WHITE corridor is assembled from an entrance, exactly two
// connector tiles, and an exit. Edge bishops belong to this joined deadlock;
// dropping the next tile invents legal diagonal moves onto its Black pawns.
export function horizontalDeviationContexts(template,templates) {
  const connector="transitions/horizontal_white_input_connector.txt";
  const entrance=template.source===connector?"transitions/transition_entrance_r_with_white_input.txt":template.source;
  if(template.source!==connector&&!/^transitions\/transition_entrance_[rl]_with_white_input\.txt$/.test(template.source))return [];
  const bySource=new Map(templates.map(item=>[item.source,item]));
  const slots=template.source===connector?[1,2]:[0];
  const layout=[{source:entrance,offset:[0,0]},{source:connector,offset:[44,30]},
    {source:connector,offset:[88,30]},{source:"transitions/transition_exit_r_with_white_input.txt",offset:[132,28]}];
  return slots.map(slot=>{
    const origin=layout[slot].offset,board=new Map(),parts=[],blackActorOwners={};
    const bounds={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};
    for(const item of layout){const part=bySource.get(item.source);if(!part)throw new Error(`Missing horizontal context template ${item.source}`);
      const offset=item.offset.map((n,i)=>n-origin[i]);parts.push({source:part.source,offset,width:part.width,height:part.height,regions:componentRegions(part)});
      bounds.minX=Math.min(bounds.minX,offset[0]);bounds.minY=Math.min(bounds.minY,offset[1]);
      bounds.maxX=Math.max(bounds.maxX,offset[0]+part.width-1);bounds.maxY=Math.max(bounds.maxY,offset[1]+part.height-1);
      for(const[x,y,piece]of part.pieces){const key=`${x+offset[0]},${y+offset[1]}`;
        if(board.has(key)&&board.get(key)!==piece)throw new Error(`Conflicting horizontal context at ${key}`);board.set(key,piece);
        if(color(piece)==="B")blackActorOwners[key]={source:part.source,minX:offset[0],minY:offset[1],maxX:offset[0]+part.width-1,maxY:offset[1]+part.height-1};}
    }
    return {id:`white-corridor-${slot}`,kind:"joined-white-input-corridor",bounds,pieces:pieceList(board),parts,blackActorOwners,
      assumptions:["Concrete WHITE-state chain: entrance, two horizontal connector tiles, then a right-facing transition exit. All neighboring Black actors remain mobile in the search; neighboring White roles retain their own template exceptions.",
        "This is a representative connected corridor, not the entire assembled transition area. Crossing its outer fixture boundary requires further assembly verification."]};
  });
}

export function compileAuditWhitePolicy(template,board,context=null,arrangement=null) {
  const stateQueenOrigins=arrangement?.stateQueenOrigin?[arrangement.stateQueenOrigin]:template.stateQueenOrigins;
  if(!context)return compileWhiteCapturePolicy({...template,stateQueenOrigins,pieces:pieceList(board)});
  const actors=new Map(),kings=new Map(),gateBishops=new Map();
  for(const part of context.parts){const [ox,oy]=part.offset,local=[];
    for(const[key,piece]of board){const[x,y]=squarePoint(key);if(x>=ox&&x<ox+part.width&&y>=oy&&y<oy+part.height)local.push([x-ox,y-oy,piece]);}
    const policy=compileWhiteCapturePolicy({...part,pieces:local});
    for(const actor of policy.actors){const shifted={...actor,origin:[actor.origin[0]+ox,actor.origin[1]+oy],componentSource:part.source,componentOrigin:part.offset};actors.set(squareKey(shifted.origin),shifted);}
    for(const king of policy.kingOrigins){const shifted=[king[0]+ox,king[1]+oy];kings.set(squareKey(shifted),shifted);}
    for(const bishop of policy.gateBishopOrigins??[]){const shifted=[bishop[0]+ox,bishop[1]+oy];gateBishops.set(squareKey(shifted),shifted);}
  }
  const policy=compileWhiteCapturePolicy({...template,pieces:pieceList(board)});
  policy.actors=[...actors.values()].sort((a,b)=>guardianOrder.indexOf(a.piece)-guardianOrder.indexOf(b.piece)||a.origin[1]-b.origin[1]||a.origin[0]-b.origin[0]);
  policy.kingOrigins=[...kings.values()];
  policy.gateBishopOrigins=[...gateBishops.values()].sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
  policy.captureExceptions=context.parts.flatMap(part=>authoredWhiteCaptureExceptions(part.source,part.offset));
  policy.bounds={minX:context.bounds.minX-1,minY:context.bounds.minY-1,maxX:context.bounds.maxX+1,maxY:context.bounds.maxY+1};
  return policy;
}

// A ray representative lies one square outside the rectangle. Farther sources
// on the same incoming ray have identical local blockers. Equal destinations
// are merged only for a newly deployed queen: after its move the local boards
// are identical, and the vacated exterior source contains no other actor.
export function outsideQueenProbes(board, bounds) {
  const entries = [], seenEntries = new Set(), targets = new Map();
  const approachDirections=Object.fromEntries(directions.map(direction=>[direction.join(","),0]));
  const perimeter = [];
  for (let x=bounds.minX;x<=bounds.maxX;x++) perimeter.push([x,bounds.minY],[x,bounds.maxY]);
  for (let y=bounds.minY+1;y<bounds.maxY;y++) perimeter.push([bounds.minX,y],[bounds.maxX,y]);
  let destinations = 0;
  for (const point of perimeter) for (const direction of directions) {
    const from=point.map((n,i)=>n-direction[i]);
    if(inBounds(from,bounds) || board.has(squareKey(from))) continue;
    const id=`${from}/${direction}`; if(seenEntries.has(id))continue; seenEntries.add(id); entries.push({from,direction});approachDirections[direction.join(",")]++;
    for(let to=[...point];inBounds(to,bounds);to=to.map((n,i)=>n+direction[i])) {
      const key=squareKey(to), occupant=board.get(key);
      if(color(occupant)==="B")break;
      destinations++;
      if(!targets.has(key))targets.set(key,{from,to:[...to],piece:"queensB",captured:occupant??null,deploy:true,role:"register-queen"});
      if(occupant)break;
    }
  }
  return {representatives:entries.length,rayDestinations:destinations,approachDirections,moves:[...targets.values()]};
}

export function localAuditArrangements(templates) {
  const instruction=instructionReviewArrangements(templates),result=new Map(),stops=new Map();
  for(const template of templates) {
    const variants=new Map([["[]",{id:"initial",label:"Initial template",setup:[],provenance:null}]]);
    for(const recipe of instruction.get(template.source)??[]) {
      const setup=orderedSetup(new Map(recipe.setup));variants.set(JSON.stringify(setup),{label:recipe.label,setup,provenance:recipe.witness});
    }
    const queenStops=[];
    for(const binding of componentLineBindings.filter(b=>b.source===template.source)) {
      const line=binding.line,at=name=>line.squares[name]?.map((n,i)=>n+binding.offset[i]);
      const actors=Object.fromEntries(Object.entries(line.actors).filter(([,a])=>!a.external).map(([id,a])=>[id,at(a.start)]));
      const initial=new Map();
      for(const [square,piece] of Object.entries(line.entryChanges??{}))if(at(square))initial.set(squareKey(at(square)),piece);
      const queue=[{node:line.start,actors,changes:initial,path:[]}],visited=new Set();
      while(queue.length) {
        const item=queue.shift(),signature=JSON.stringify([item.node,item.actors,orderedSetup(item.changes)]);
        if(visited.has(signature))continue;visited.add(signature);
        if(visited.size>1000)throw new Error(`Unbounded arrangement graph: ${binding.id}`);
        const setup=orderedSetup(item.changes);
        if(!variants.has(JSON.stringify(setup)))variants.set(JSON.stringify(setup),{label:`${binding.label}: ${item.node}`,setup,provenance:{line:line.id,path:item.path}});
        for(const edge of line.nodes[item.node]?.edges??[]) {
          const actor=line.actors[edge.actor],to=typeof edge.to==="string"?at(edge.to):null;
          if(edge.actor==="stateQueen" && to)queenStops.push(to);
          if(edge.capture==="kingsB")continue;
          const next={node:edge.next,actors:{...item.actors},changes:new Map(item.changes),path:[...item.path,edge.id]};
          if(!actor?.external && to && item.actors[edge.actor]) {
            for(const [point,piece] of [[item.actors[edge.actor],null],[to,actor.piece]]) {
              const key=squareKey(point),original=template.pieces.find(([x,y])=>`${x},${y}`===key)?.[2]??null;
              if(piece===original)next.changes.delete(key);else next.changes.set(key,piece);
            }
            next.actors[edge.actor]=to;
          }
          queue.push(next);
        }
      }
    }
    if(template.source==="state_blocks/jz.txt") {
      // The automatic inventory tests exactly two conditions: both critical
      // wall pawns present, or both absent, in every authored local phase.
      // These are explicit conditional setups, not invented capture histories.
      const phases=[...variants.values()];
      for(const phase of phases){const removed=[[26,51],[76,51]];
        const changes=new Map(phase.setup);
        if(removed.some(square=>{const value=changes.get(squareKey(square));return value!==undefined&&value!==null&&value!=="pawnsB";}))continue;
        for(const square of removed)changes.set(squareKey(square),null);
        const setup=orderedSetup(changes),signature=JSON.stringify(setup);
        if(!variants.has(signature))variants.set(signature,{...phase,setup,
          label:`${phase.label}; both critical pawns absent: ${removed.map(square=>square.join(",")).join(" + ")}`,
          criticalPawnsAbsent:removed.map(square=>[...square]),
          assumptions:[...(phase.assumptions??[]),"The listed JZ critical pawns start absent. The setup tests the resulting local geometry without asserting a preceding assembled-game capture line."]});
      }
    }
    if(template.source==="state_caps/halt_state_top.txt") {
      // The defensive-review inventory deliberately omitted the mobile queen.
      // Deviation analysis must retain her after Qxm17: otherwise the empty
      // breach invents a Black route to White's king without the mating threat.
      variants.clear();
      for(const king of [[25,19],[25,18]])for(const queen of [null,[24,16],[25,15]]) {
        const changes=new Map();
        if(king[1]===18){changes.set("25,19",null);changes.set("25,18","kingsB");}
        if(queen){changes.set("24,16",null);changes.set(squareKey(queen),"queensW");queenStops.push(queen);}
        const setup=orderedSetup(changes);
        variants.set(JSON.stringify(setup),{label:queen?`HALT state queen (${queen}); king (${king})`:`HALT before state-queen arrival; king (${king})`,
          setup,...(queen?{stateQueenOrigin:queen}:{}),provenance:{line:"halt-traversal",phase:queen?(queen[0]===24?"after-entrance-pawn-capture":"after-Qn16-threat"):"before-arrival"},
          assumptions:[queen?"The actual state queen remains after capturing the entrance pawn on local (24,16), and follows the manuscript's (25,15) threat before king capture under the viewer's rules.":
            "Before the state queen arrives the HALT entrance pawn remains intact. This local stress test permits all three register queens, including after the state queen arrives."]});
      }
    }
    const contexts=horizontalDeviationContexts(template,templates),expanded=contexts.length?
      [...variants.values()].flatMap(variant=>contexts.map(context=>({...variant,context,contextId:context.id,
        label:`${variant.label}; ${context.id}`,assumptions:[...(variant.assumptions??[]),...context.assumptions]}))):[...variants.values()];
    result.set(template.source,expanded.map((v,i)=>({...v,id:`arrangement-${i}`})));
    stops.set(template.source,queenStops);
  }
  return {arrangements:result,queenStops:stops};
}

export const DEFAULT_DEVIATION_OPTIONS=Object.freeze({maxQueens:3,maxPlies:256,maxNodes:1024,maxEdges:20000,maxFrontier:25000,maxCases:8,workQuantum:16,compressForcedPawns:true,probeOffset:0,probeLimit:0,probeOnly:false,stopAfterCounterexample:false,isolateInteriors:false,allowBlackPass:false});

function auditOptions(options) {
  const settings={...DEFAULT_DEVIATION_OPTIONS,...options};
  for(const key of ["maxQueens","maxPlies","maxNodes","maxEdges","maxFrontier","maxCases","workQuantum","probeOffset","probeLimit"])
    if(!Number.isSafeInteger(settings[key])||settings[key]<0)throw new Error(`Invalid ${key}`);
  if(settings.maxQueens>3||settings.maxPlies<2||settings.workQuantum<1||settings.probeLimit>100)throw new Error("Use at most three queens, at least two plies, a positive work quantum and at most 100 probe records.");
  if(typeof settings.stopAfterCounterexample!=="boolean")throw new Error("Invalid stopAfterCounterexample");
  for(const field of ["isolateInteriors","allowBlackPass"])if(typeof settings[field]!=="boolean")throw new Error(`Invalid ${field}`);
  return settings;
}

// Sparse state contains both occupancy and actor identity. A replacement pawn
// or queen on an original square is different from the original actor, even
// when its piece code is identical. This is necessary for guardian eligibility.
function stateBoard(initial,delta) {
  const actorAt=key=>delta.has(key)?delta.get(key):initial.has(key)?{piece:initial.get(key),id:`at:${key}`}:null;
  return {actorAt,get:key=>actorAt(key)?.piece,has:key=>Boolean(actorAt(key)),
    *[Symbol.iterator](){for(const key of initial.keys()){const actor=actorAt(key);if(actor)yield [key,actor.piece];}
      for(const [key,actor] of delta)if(actor&&!initial.has(key))yield [key,actor.piece];}};
}
function applyActorMove(initial,delta,move,reserveId=null) {
  if(move.pass)return;
  const board=stateBoard(initial,delta),from=squareKey(move.from),to=squareKey(move.to);
  const actor=reserveId?{piece:move.piece,id:reserveId}:board.actorAt(from);
  if(!actor||actor.piece!==move.piece||(reserveId&&board.has(from))||(board.get(to)??null)!==(move.captured??null))
    throw new Error(`Invalid audit state transition: ${move.piece} ${from} -> ${to}`);
  const put=(key,value)=>{if(value?.id===`at:${key}`&&value.piece===initial.get(key))delta.delete(key);
    else if(!value&&!initial.has(key))delta.delete(key);else delta.set(key,value);};
  put(from,null);put(to,actor);
}
function blackActors(initialBlack,board,delta) {
  const found=[];
  for(const key of initialBlack)if(color(board.get(key))==="B")found.push([key,board.get(key)]);
  for(const [key,actor] of delta)if(actor&&color(actor.piece)==="B"&&!initialBlack.has(key))found.push([key,actor.piece]);
  return found;
}
function serializeRegions(regions) {
  return serializeDeviationRegions(regions);
}

export function auditBlackDeviation(template,arrangements,options={},queenStops=[],execution={}) {
  const settings=auditOptions(options),regions=deviationRegions(template,queenStops),context=deviationContext(template);
  const queenBudget=Math.min(settings.maxQueens,registerQueenBudget(template));
  const bounds={minX:regions.bounds.minX-2,minY:regions.bounds.minY-2,maxX:regions.bounds.maxX+2,maxY:regions.bounds.maxY+2};
  const expandedArrangements=expandInteriorArrangements(template,arrangements,regions,settings);
  let selectedArrangements=settings.arrangementFilter?expandedArrangements.filter(a=>a.id===settings.arrangementFilter||a.originalArrangementId===settings.arrangementFilter||a.label?.includes(settings.arrangementFilter)):expandedArrangements;
  if(!selectedArrangements.length)throw new Error(`No arrangement matches ${settings.arrangementFilter}`);
  const contexts=[...new Map(selectedArrangements.filter(a=>a.context).map(a=>[a.context.id,a.context])).values()];
  for(const context of contexts){bounds.minX=Math.min(bounds.minX,context.bounds.minX-2);bounds.minY=Math.min(bounds.minY,context.bounds.minY-2);
    bounds.maxX=Math.max(bounds.maxX,context.bounds.maxX+2);bounds.maxY=Math.max(bounds.maxY,context.bounds.maxY+2);}
  if((execution.resume||execution.checkpoint)&&selectedArrangements.length!==1)throw new Error("A resumable audit requires exactly one selected arrangement.");
  const canonicalReserveQueens=execution.canonicalReserveQueens!==false;
  const stateSignature=node=>deviationStateKey(node,{canonicalReserveQueens});
  const checkpointKey=JSON.stringify(["strict-original-mobility/6",canonicalReserveQueens,execution.fingerprint??null,template,selectedArrangements,queenStops,Object.fromEntries(Object.entries(settings).filter(([key])=>key!=="maxEdges"))]);
  const resume=execution.resume;
  if(resume&&(resume.format!=="minsky-deviation-checkpoint/v1"||resume.input!==checkpointKey))throw new Error("Checkpoint inputs or search settings changed. Only maxEdges may increase when resuming.");
  if(resume&&settings.maxEdges<resume.maxEdges)throw new Error("A resumed edge budget must not decrease.");
  const cases=resume?.cases??[],probes=resume?.probes??[],truncations=new Set(resume?.truncations??[]),kindCounts=new Map(resume?.kindCounts??[]);
  const coverage={arrangements:selectedArrangements.length,totalArrangementCount:expandedArrangements.length,
    originalArrangements:new Set(selectedArrangements.map(a=>a.originalArrangementId??a.id)).size,
    interiorProjections:selectedArrangements.filter(a=>a.interiorAreaId).length,registerQueenBudget:queenBudget,
    initialCandidates:0,initialCandidatesTested:0,initialLocalMoves:0,initialLocalMovesTested:0,initialWhiteReplies:0,
    rayRepresentatives:0,rayDestinations:0,statesDiscovered:0,statesExpanded:0,statesDeduplicated:0,closedStates:0,frontierRemaining:0,frontierDropped:0,
    blackMoves:0,abstractBlackPasses:0,whiteReplies:0,whiteQuietReplies:0,queenDeployments:0,maximumQueensUsed:0,maximumQueensSacrificed:0,depthReached:0,forcedPawnSteps:0,exhaustedClosedStates:0,permittedCrossingEntries:0,
    byDepth:{},outcomesByKind:{},outcomesByStatus:{},setupFailuresByKind:{},failures:0,setupFailures:0,deferred:0,pawnMoves:0,pawnCaptures:0,pawnBlockedOutcomes:0,pawnBottomEscapes:0,
    counterexampleStops:0,retiredPositionsAfterCounterexample:0,knownRepliesAfterCounterexample:0,
    continuationEdges:0,probeCount:0,arrangementCoverage:[],truncations:[],initialExhaustive:false,searchComplete:false,...resume?.coverage};
  let pageStopped=false;
  const makeRecord=(arrangement,node,move,reply,outcome,probeIndex)=>({id:`${template.id}:${outcome.kind}:${probeIndex}`,probeIndex,
    arrangementId:arrangement.id,...(arrangement.contextId?{contextId:arrangement.contextId}:{}),status:outcome.status,kind:outcome.kind,reason:outcome.reason,bounds:arrangement.auditBounds??bounds,setup:arrangement.setup,attackers:[],
    ...(arrangement.stateQueenOrigin?{stateQueenOrigin:arrangement.stateQueenOrigin}:{}),
    ...(arrangement.interiorAreaId?{interiorAreaId:arrangement.interiorAreaId,originalArrangementId:arrangement.originalArrangementId,interiorScope:arrangement.interiorScope}:{}),
    sacrificedQueensBefore:node.sacrificedQueens,queensUsed:node.queensUsed+Number(Boolean(move.deploy)),
    assumptions:[...context.notes,...(arrangement.assumptions??[]),"Exterior queen approaches and White's noninterfering local waits are model assumptions, not assertions of whole-game reachability.",
      "An unrecaptured pawn remains under investigation. Actual arrivals at its original component's top or bottom edge fail immediately; left/right arrivals are permitted. Blockage does not stop other attackers from moving."],
    witness:[...node.history,{...move,side:"B"},...(reply?[{...reply,side:"W"}]:outcome.terminal||outcome.stopBeforeWhite?[]:[{side:"W",kind:"wait",reason:outcome.status==="deferred"?outcome.reason:"No immediate capture supplied by the White guardian policy; continue the local investigation."}])],
    ...outcome.extra,...(outcome.terminal?{terminal:true,winner:outcome.winner}:{})});
  const record=(arrangement,node,move,reply,outcome)=>{
    const index=coverage.probeCount++;coverage.blackMoves++;
    coverage.outcomesByKind[outcome.kind]=(coverage.outcomesByKind[outcome.kind]??0)+1;
    coverage.outcomesByStatus[outcome.status]=(coverage.outcomesByStatus[outcome.status]??0)+1;
    if(outcome.status==="failure")coverage.failures++;
    if(outcome.status==="deferred")coverage.deferred++;
    const number=kindCounts.get(outcome.kind)??0;kindCounts.set(outcome.kind,number+1);
    if(settings.probeLimit&&index>=settings.probeOffset&&index<settings.probeOffset+settings.probeLimit)
      probes.push(makeRecord(arrangement,node,move,reply,outcome,index));
    // Representative storage is independent of search traversal. Preserve a
    // deep example of each kind, with failures taking priority when full.
    if(settings.maxCases) {
      const same=cases.findIndex(c=>c.kind===outcome.kind);
      if(same>=0) {
        if(node.sacrificedQueens>cases[same].sacrificedQueensBefore ||
          (node.sacrificedQueens===cases[same].sacrificedQueensBefore&&node.history.length+(reply?2:outcome.terminal||outcome.stopBeforeWhite?1:2)<cases[same].witness.length))
          cases[same]=makeRecord(arrangement,node,move,reply,outcome,index);
      } else if(cases.length<settings.maxCases)cases.push(makeRecord(arrangement,node,move,reply,outcome,index));
      else if(outcome.status==="failure") {
        const replace=cases.findIndex(c=>!["failure","deferred"].includes(c.status));
        if(replace>=0)cases[replace]=makeRecord(arrangement,node,move,reply,outcome,index);
      }
    }
    if(settings.probeOnly&&settings.probeLimit&&coverage.probeCount>=settings.probeOffset+settings.probeLimit)pageStopped=true;
  };
  if(!isDeviationComponent(template))return {source:template.source,templateId:template.id,status:"excluded",context,bounds,pieces:template.pieces,
    regions:serializeRegions(regions),coverage:{...coverage,arrangements:0,excluded:true,reason:"Single pieces are not components and are excluded from deviation analysis.",searchComplete:true},cases,probes,
    probePage:{offset:settings.probeOffset,limit:settings.probeLimit,returned:0,nextOffset:settings.probeOffset,stoppedEarly:false,complete:true},arrangements:[]};
  const completedArrangements=[];
  for(const originalArrangement of selectedArrangements) {
    if(pageStopped)break;
    if(originalArrangement.contextId&&!originalArrangement.context)throw new Error(`Missing context ${originalArrangement.contextId} for ${originalArrangement.id}`);
    const boardContext=originalArrangement.context??null,fixtureBounds=boardContext?.bounds??regions.bounds;
    const searchBounds={minX:fixtureBounds.minX-2,minY:fixtureBounds.minY-2,maxX:fixtureBounds.maxX+2,maxY:fixtureBounds.maxY+2};
    const originalBoard=boardOf(boardContext?.pieces??template.pieces);
    const invariantBaseline=compileReleaseInvariants(template,{initialBoard:originalBoard,parts:boardContext?.parts,gateBishopGroups:boardContext?.parts?
      boardContext.parts.flatMap(part=>authoredGateBishopGroups(part.source).map(group=>group.map(([x,y])=>[x+part.offset[0],y+part.offset[1]]))):template.gateBishopGroups??authoredGateBishopGroups(template.source)});
    const initial=new Map(originalBoard),setup=new Map(originalArrangement.setup);
    for(const [key,piece] of setup)if(piece===null)initial.delete(key);else initial.set(key,piece);
    // Transition areas contain no register attackers. HALT is deliberately
    // stressed with all three queens, before and after state-queen arrival.
    let removedQueens=0;
    if(queenBudget===0)for(const [key,piece] of initial)if(piece==="queensB"){initial.delete(key);setup.set(key,null);removedQueens++;}
    const arrangement={...originalArrangement,setup:orderedSetup(setup),auditBounds:searchBounds};
    const {context:omittedContext,...serializedArrangement}=arrangement;completedArrangements.push(serializedArrangement);
    const policy=compileAuditWhitePolicy(template,initial,boardContext,arrangement),initialBlack=new Set([...initial].filter(([,p])=>color(p)==="B").map(([k])=>k));
    const actorBounds=new Map();
    for(const square of initialBlack){const at=squarePoint(square),part=boardContext?.parts.find(p=>at[0]>=p.offset[0]&&at[0]<p.offset[0]+p.width&&at[1]>=p.offset[1]&&at[1]<p.offset[1]+p.height);
      actorBounds.set(`at:${square}`,boardContext?.blackActorOwners?.[square]??(part?{minX:part.offset[0],minY:part.offset[1],maxX:part.offset[0]+part.width-1,maxY:part.offset[1]+part.height-1}:regions.bounds));}
    const residentQueens=[...initial.values()].filter(p=>p==="queensB").length;
    if(residentQueens>queenBudget)throw new Error(`Arrangement ${arrangement.id} exceeds its register queen budget`);
    const stats={id:arrangement.id,...(arrangement.interiorAreaId?{interiorAreaId:arrangement.interiorAreaId,originalArrangementId:arrangement.originalArrangementId}:{}),residentQueens,removedRegisterQueens:removedQueens,statesExpanded:0,continuationEdges:0,forcedPawnSteps:0,seedBlackTurns:0,failures:0,abstractBlackPasses:0,
      counterexampleStops:0,retiredPositionsAfterCounterexample:0,knownRepliesAfterCounterexample:0,
      initialCandidates:0,initialCandidatesTested:0,initialLocalMoves:0,initialLocalMovesTested:0,frontierRemaining:0,frontierDropped:0,
      depthReached:0,maximumQueensUsed:residentQueens,maximumQueensSacrificed:0,truncations:[],...resume?.stats};
    const invariantActorLocations=releaseInvariantActorLocations(initial,{baseline:invariantBaseline});
    const confinementBaseline=compileBlackComponentConfinement(template,{board:initial,parts:boardContext?.parts,ownerBySquare:boardContext?.blackActorOwners,
      originalActors:invariantBaseline.actors,actorLocations:invariantActorLocations,regions});
    const interiorScope=compileInteriorScope(template,arrangement,regions,{baseline:confinementBaseline});
    if(interiorScope){arrangement.interiorScope=interiorScope;serializedArrangement.interiorScope=interiorScope;}
    const areaByActor=new Map((interiorScope?.actors??[]).map(actor=>[actor.id,actor.areaId]));
    const checkConfinement=execution.trustedConfinementHistory===false?
      (board,options)=>checkBlackComponentConfinement(board,{...options,baseline:confinementBaseline}):
      createTrustedBlackComponentConfinementChecker(initial,{baseline:confinementBaseline});
    const entranceCheck=(board,history,allowPendingPawnCapture=true,blackToMove=!allowPendingPawnCapture)=>checkConfinement(board,{history,allowPendingPawnCapture,blackToMove});
    const entranceOutcome=(checked,stage)=>{
      if(checked.ok)return null;
      const certain=checked.violations.filter(v=>!v.requiresAdjoiningGeometry),violations=certain.length?certain:checked.violations;
      const threat=violations[0];
      return {status:certain.length?"failure":"context-required",kind:certain.length?threat.kind:"black-component-confinement-context-required",stop:true,
        ...(stage==="black-response-invariants"?{stopBeforeWhite:true}:{}),
        reason:certain.length?(threat.reason??"A local Black piece violates the component confinement criterion."):
          "The component confinement check requires missing adjoining geometry or an explicit actor owner; the isolated fixture cannot certify it.",
        extra:{analysis:{stage,violations},...(threat.threatenedMove?{threatenedMove:threat.threatenedMove,threatenedMovePlayed:false}:{})}};
    };
    const setupCheck=checkReleaseInvariants(initial,{baseline:invariantBaseline,actorLocations:invariantActorLocations});
    setupCheck.violations.push(...entranceCheck(initial,[],true,true).violations.filter(v=>!v.requiresAdjoiningGeometry));setupCheck.ok=setupCheck.violations.length===0;
    if(!setupCheck.ok){
      const kind=setupCheck.violations[0].kind;coverage.failures++;coverage.setupFailures++;
      stats.failures=1;if(settings.stopAfterCounterexample){stats.counterexampleStops=1;coverage.counterexampleStops++;}
      coverage.outcomesByStatus.failure=(coverage.outcomesByStatus.failure??0)+1;
      coverage.setupFailuresByKind[kind]=(coverage.setupFailuresByKind[kind]??0)+1;
      stats.setupFailure=true;coverage.arrangementCoverage.push(stats);
      if(cases.length<settings.maxCases&&!cases.some(c=>c.kind===kind&&c.analysis?.stage==="setup-invariants"))cases.push({id:`${template.id}:${arrangement.id}:setup-invariants`,arrangementId:arrangement.id,
        ...(arrangement.interiorAreaId?{interiorAreaId:arrangement.interiorAreaId,originalArrangementId:arrangement.originalArrangementId,interiorScope}:{}),
        ...(arrangement.contextId?{contextId:arrangement.contextId}:{}),status:"failure",kind,
        reason:"This setup already violates the original Black immobility or actor-identity invariant. No Black probe or White reply was played.",
        bounds:searchBounds,setup:arrangement.setup,attackers:[],witness:[],assumptions:arrangement.assumptions??[],analysis:{stage:"setup-invariants",violations:setupCheck.violations}});
      continue;
    }
    // Incremental exact check: before every edge, protected actors have zero
    // moves and retain their original square. Only a changed adjacent/jump
    // dependency can first create a legal move. Actor IDs distinguish a captured
    // original from a same-kind replacement. No legal Black move is filtered.
    const mobilityDependencies=new Map(),gateActorIds=new Map(),immobileActorIds=new Map();
    for(const actor of invariantBaseline.immobileActors){const at=invariantActorLocations.get(actor.id);if(at)immobileActorIds.set(`at:${squareKey(at)}`,actor);}
    for(const actor of invariantBaseline.immobileActors)for(const [dx,dy]of pieceMobilityOffsets(actor.piece)){
      const at=squareKey([actor.origin[0]+dx,actor.origin[1]+dy]),list=mobilityDependencies.get(at)??[];list.push(actor);mobilityDependencies.set(at,list);}
    for(const actor of invariantBaseline.gateActors){const at=invariantActorLocations.get(actor.id);if(at)gateActorIds.set(`at:${squareKey(at)}`,actor);}
    const changedInvariants=(board,move)=>{
      if(move.pass)return [];
      const actors=new Map();for(const square of [move.from,move.to])for(const actor of mobilityDependencies.get(squareKey(square))??[])actors.set(actor.id,actor);
      const moved=board.actorAt(squareKey(move.to)),original=move.piece?.endsWith("B")&&immobileActorIds.get(moved?.id);
      const violations=original&&!allowedInvariantActorMove(original,move)?[{kind:original.rookShuffle?"halt-rook-left-shuffle":"initially-immobile-black-piece-moved",origin:original.origin,from:move.from,to:move.to,piece:move.piece}]:[];
      for(const actor of actors.values())if(board.actorAt(actor.id)?.id===`at:${actor.id}`){
        const destinations=invariantMobilityDestinations(board,actor,invariantBaseline);if(destinations.length)violations.push({kind:"initially-immobile-black-piece-mobile",
          origin:actor.origin,from:actor.origin,piece:actor.piece,to:destinations[0],destinations});}
      return violations;
    };
    const decodeNode=node=>({...node,delta:new Map(node.delta)});
    const localTruncations=new Set(resume?.localTruncations??[]),queues=new Map((resume?.queues??[]).map(([depth,nodes])=>[depth,nodes.map(decodeNode)])),
      active=new Map((resume?.active??[]).map(([depth,cursor])=>[depth,{...cursor,node:decodeNode(cursor.node)}])),seen=new Map(resume?.seen??[]);
    let frontier=resume?.frontier??0;
    localTruncations.delete("continuation-edge-budget");truncations.delete("continuation-edge-budget");
    const truncate=reason=>{localTruncations.add(reason);truncations.add(reason);};
    const maxDepth=Math.floor(settings.maxPlies/2);
    const localMoves=(node,board)=>{
      const moves=[];
      for(const [key,piece] of blackActors(initialBlack,board,node.delta)){
        const area=areaByActor.get(board.actorAt(key)?.id);
        if(interiorScope&&piece!=="queensB"&&area!=null&&area!==interiorScope.areaId)continue;
        for(const to of finiteMoves(squarePoint(key),piece,board,searchBounds))
          moves.push({from:squarePoint(key),to:squarePoint(to),piece,captured:board.get(to)??null,role:piece==="queensB"?"register-queen":"local-piece"});
      }
      if(settings.allowBlackPass)moves.push({...ABSTRACT_BLACK_PASS});
      return moves;
    };
    const candidates=node=>{
      const board=stateBoard(initial,node.delta),local=localMoves(node,board);
      const external=node.queensUsed<queenBudget?outsideQueenProbes(board,regions.bounds):{moves:[],representatives:0,rayDestinations:0};
      if(node.depth===0){coverage.rayRepresentatives+=external.representatives;coverage.rayDestinations+=external.rayDestinations;}
      const lastTarget=node.history.filter(m=>m.side==="B"&&m.role==="register-queen").at(-1)?.to;
      const score=move=>{
        if(move.pass)return -1;
        const actor=board.actorAt(squareKey(move.from));
        if(move.piece==="pawnsB"&&actor?.id!==`at:${squareKey(move.from)}`)return 6;
        if(move.deploy&&move.captured&&lastTarget&&squareKey(move.to)===squareKey(lastTarget))return 5;
        return move.deploy&&move.captured?4:move.piece==="pawnsB"?3:move.captured?2:move.deploy?1:0;
      };
      return {moves:[...external.moves,...local].sort((a,b)=>score(b)-score(a)),external:external.moves.length,local:local.length};
    };
    const enqueue=(node,inline=false)=>{
      const signature=stateSignature(node),old=seen.get(signature);
      if(old!==undefined&&old<=node.depth){coverage.statesDeduplicated++;return false;}
      if(node.depth>=maxDepth){truncate("sequence-depth");stats.frontierDropped++;return false;}
      if(!inline&&frontier>=settings.maxFrontier){truncate("frontier-budget");stats.frontierDropped++;return false;}
      seen.set(signature,node.depth);coverage.statesDiscovered++;
      if(inline)return true;
      const queue=queues.get(node.depth)??[];queue.push(node);queues.set(node.depth,queue);frontier++;
      return true;
    };
    const evaluate=(node,move,first,queueSuccessor=true)=>{
      const before=stateBoard(initial,node.delta),used=node.queensUsed+Number(Boolean(move.deploy));let delta=new Map(node.delta);
      if(used>queenBudget)throw new Error("Audit exceeded register queen resources");
      if(first){if(move.deploy){coverage.initialCandidatesTested++;stats.initialCandidatesTested++;}else{coverage.initialLocalMovesTested++;stats.initialLocalMovesTested++;}}
      else{stats.continuationEdges++;coverage.continuationEdges++;}
      if(move.deploy)coverage.queenDeployments++;
      if(move.pass){coverage.abstractBlackPasses++;stats.abstractBlackPasses++;}
      if(move.piece==="pawnsB"){coverage.pawnMoves++;if(move.captured)coverage.pawnCaptures++;}
      const obligation=move.piece==="pawnsB"?(classifyBlackPawnObligation(template,move,{boardBefore:before,history:node.history})
        ??classifyExistingGateGuardObligation(template,move,{initialBoard:initial,boardBefore:before,history:node.history})):null;
      applyActorMove(initial,delta,move,move.deploy?`reserve:${node.queensUsed}`:null);
      const blackHistory=[...node.history,{...move,side:"B"}],board=stateBoard(initial,delta);
      const blackViolations=changedInvariants(board,move);
      const blackEntrance=blackViolations.length?null:entranceOutcome(entranceCheck(board,blackHistory),"black-response-invariants");
      const blackWin=move.captured==="kingsW";
      const kings=blackActors(initialBlack,board,delta).filter(([,p])=>p==="kingsB").map(([k])=>squarePoint(k));
      const selected=blackWin||blackViolations.length||blackEntrance?{ok:false}:chooseWhiteCapture(board,move,policy,{history:blackHistory,kingSquares:kings});
      let reply=null,rejectedGateCapture=null,rejectedMobilityReply=null,whiteViolations=[];
      if(selected.ok&&board.get(squareKey(selected.to))==="bishopsB"){
        const actor=gateActorIds.get(board.actorAt(squareKey(selected.to))?.id),defenders=actor?blackDefendersAfterWhiteCapture(board,selected):[];
        if(defenders.length&&!isAuthoredWhiteCapture({...selected,captured:"bishopsB"},invariantBaseline.captureExceptions))rejectedGateCapture={kind:"defended-gate-bishop-capture",origin:actor.origin,from:selected.from,to:selected.to,piece:selected.piece,captured:"bishopsB",defenders};
      }
      if(selected.ok&&!rejectedGateCapture){reply={from:selected.from,to:selected.to,piece:selected.piece,captured:board.get(squareKey(selected.to))??null,role:selected.role??"guardian-recapture",actorOrigin:selected.actorOrigin};
        const proposedDelta=new Map(delta);applyActorMove(initial,proposedDelta,reply);
        whiteViolations=changedInvariants(stateBoard(initial,proposedDelta),reply);
        if(whiteViolations.length){rejectedMobilityReply=reply;reply=null;}else{delta=proposedDelta;coverage.whiteReplies++;if(!reply.captured)coverage.whiteQuietReplies++;if(first)coverage.initialWhiteReplies++;}}
      const after=stateBoard(initial,delta),sacrificed=node.sacrificedQueens+Number(reply?.captured==="queensB"),survived=move.pass||after.get(squareKey(move.to))===move.piece;
      const whiteEntrance=!blackViolations.length&&!blackEntrance&&!whiteViolations.length?entranceOutcome(entranceCheck(after,[...blackHistory,...(reply?[{...reply,side:"W"}]:[])],false),"white-response-invariants"):null;
      const depth=node.depth+1;coverage.depthReached=Math.max(coverage.depthReached,depth);stats.depthReached=Math.max(stats.depthReached,depth);
      coverage.byDepth[depth]=(coverage.byDepth[depth]??0)+1;
      coverage.maximumQueensUsed=Math.max(coverage.maximumQueensUsed,used);stats.maximumQueensUsed=Math.max(stats.maximumQueensUsed,used);
      coverage.maximumQueensSacrificed=Math.max(coverage.maximumQueensSacrificed,sacrificed);stats.maximumQueensSacrificed=Math.max(stats.maximumQueensSacrificed,sacrificed);
      let outcome={status:"continued",kind:"quiet-local-move",reason:"This legal local move is not an escape; every available attacker remains eligible to continue."};
      if(blackViolations.length)outcome={status:"failure",kind:blackViolations[0].kind,stopBeforeWhite:true,
        reason:"Black's legal move gives an originally immobile Black non-pawn a legal move. Stop immediately before White can recapture.",extra:{analysis:{stage:"black-response-invariants",violations:blackViolations}}};
      else if(blackEntrance)outcome=blackEntrance;
      else if(rejectedGateCapture)outcome={status:"failure",kind:rejectedGateCapture.kind,stopBeforeWhite:true,
        reason:"The programmed White capture of a defended gate bishop was rejected before play.",extra:{proposedMove:selected,proposedMovePlayed:false,analysis:{stage:"white-capture-invariants",violations:[rejectedGateCapture]}}};
      else if(whiteViolations.length)outcome={status:"failure",kind:whiteViolations[0].kind,stopBeforeWhite:true,
        reason:"The proposed White guardian reply would give an originally immobile Black non-pawn a legal move and was rejected before play.",
        extra:{proposedMove:rejectedMobilityReply,proposedMovePlayed:false,analysis:{stage:"white-response-invariants",violations:whiteViolations}}};
      else if(whiteEntrance)outcome=whiteEntrance;
      else if(blackWin)outcome={status:"failure",kind:"white-king-captured",reason:"Black captures the White king before any White reply.",terminal:true,winner:"B",extra:{survivor:move.to}};
      else if(reply?.captured==="kingsB")outcome={status:"defended",kind:"black-king-captured",reason:"White captures the Black king; this branch ends.",terminal:true,winner:"W"};
      else if(move.pass)outcome={status:"continued",kind:"abstract-black-pass",reason:ABSTRACT_BLACK_PASS.reason};
      else if(move.piece==="kingsB"&&invariantBaseline.kingShuffles.some(rule=>!rule.squares.some(at=>squareKey(at)===squareKey(move.to))))
        outcome={status:"failure",kind:"halt-king-left-shuffle",reason:"The HALT king left (25,19)/(25,18) and survived White's immediate reply.",extra:{survivor:move.to}};
      else if(!survived)outcome={status:"defended",kind:move.piece==="queensB"?(sacrificed===3?"third-queen-recaptured":"queen-recaptured"):"local-piece-recaptured",
        reason:"The moved attacker is captured. Other attackers, reserve queens and released pawns remain under investigation."};
      else if(move.piece==="pawnsB") {
        const owner=actorBounds.get(before.actorAt(squareKey(move.from))?.id)??regions.bounds;
        if(move.to[1]===owner.minY){coverage.pawnBottomEscapes++;outcome={status:"failure",kind:"pawn-bottom-escape",reason:"The Black pawn reaches the actual bottommost row of its original component and survives White's reply.",extra:{survivor:move.to,pawnOwner:owner,bottomRow:owner.minY}};}
        else {
          const blocked=finiteMoves(move.to,move.piece,after,searchBounds).size===0;
          if(blocked)coverage.pawnBlockedOutcomes++;
          outcome=obligation?{status:"deferred",kind:obligation.kind,reason:obligation.reason,extra:{obligation,pawnBlocked:blocked}}
            :{status:"continued",kind:blocked?"pawn-blocked":"pawn-continues",reason:blocked?
              "The pawn is currently blocked. Its branch remains live because other Black moves or reserve queens may unlock it.":
              "The pawn survives this move. Continue its legal pushes and captures together with all other attackers; this is not yet an escape.",extra:{pawnBlocked:blocked}};
        }
      } else if(move.piece==="queensB") {
        const square=regions.transit.has(squareKey(move.to))?"entry":classifyDeviationSquare(regions,move.to);
        if(square==="interior"&&/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(template.source)){
          coverage.permittedCrossingEntries++;
          outcome={status:"continued",kind:"permitted-crossing-entry",reason:"The manuscript permits this register queen inside the pipe crossing. Continue its moves, sacrifices and all pawn follow-ups; this is not a failure or a terminal state.",extra:{survivor:move.to,manuscriptException:"Internal register queens are permitted in safe and critical pipe crossings."}};
        } else if(square==="interior")outcome={status:"failure",kind:"surviving-interior-queen",reason:"A register queen survives beyond the declared entrance thresholds in the component interior.",extra:{survivor:move.to}};
        else if(square==="uncertain"){truncate("uncertain-interior-region");outcome={status:"inconclusive",kind:"uncertain-queen-square",reason:"A queen survives on an unclassified square; the current region metadata cannot certify this outcome.",extra:{survivor:move.to}};}
        else outcome={status:"continued",kind:"queen-entry-continues",reason:"The queen remains on an entry ray, entrance threshold, permitted transit, or exterior square; its subsequent moves and other attackers are still explored."};
        if(move.to[0]===searchBounds.minX||move.to[0]===searchBounds.maxX||move.to[1]===searchBounds.minY||move.to[1]===searchBounds.maxY)truncate("finite-exterior-motion-bound");
      } else if(!inBounds(move.to,actorBounds.get(before.actorAt(squareKey(move.from))?.id)??regions.bounds)) {
        const beyondFixture=!inBounds(move.to,fixtureBounds),atLimit=move.to[0]===searchBounds.minX||move.to[0]===searchBounds.maxX||move.to[1]===searchBounds.minY||move.to[1]===searchBounds.maxY;
        if(beyondFixture&&atLimit)truncate("finite-local-piece-motion-bound");
        outcome={status:beyondFixture&&atLimit?"inconclusive":"continued",kind:"local-piece-boundary-continuation",
          reason:beyondFixture?"The piece crosses the finite fixture boundary. Continue its local moves; without the actual neighboring board this is not an established escape.":
            "The piece crosses a component seam into the explicitly joined neighboring geometry; its continuation remains under investigation.",
          extra:{survivor:move.to,contextRequired:beyondFixture}};
      }
      if(reply?.role==="halt-continuation"&&outcome.status==="continued")outcome={...outcome,kind:"halt-winning-continuation",reason:"The HALT state queen makes the manuscript's Qn16 threat. Continue all legal Black replies until the viewer's terminal king capture."};
      record(arrangement,node,move,reply,outcome);
      if(outcome.status==="failure")stats.failures++;
      const next=!outcome.terminal&&!outcome.stop&&outcome.status!=="failure"?{delta,queensUsed:used,sacrificedQueens:sacrificed,depth,
        history:[...blackHistory,...(reply?[{...reply,side:"W"}]:[{side:"W",kind:"wait",reason:outcome.status==="deferred"?outcome.reason:"No immediate guardian-policy capture; continue the local investigation."}])]}:null;
      if(next&&queueSuccessor)enqueue(next);
      return {next,reply,outcome};
    };
    const root={delta:new Map(),queensUsed:residentQueens,sacrificedQueens:0,depth:0,history:[]};
    for(const move of arrangement.prefix??[]) {
      const board=stateBoard(initial,root.delta),side=root.history.length%2?"W":"B";
      if(move.side!==side)throw new Error("Audit prefix has inconsistent turns");
      if(move.pass||move.kind==="pass"){
        if(move.side!=="B"||move.pass!==true||move.kind!=="pass"||move.from!==undefined||move.to!==undefined
          ||move.piece!==undefined||move.captured!==undefined||move.deploy||move.relocate)
          throw new Error("Invalid abstract Black pass in audit prefix: the local board must be unchanged");
      }
      if(side==="W"){
        const kings=blackActors(initialBlack,board,root.delta).filter(([,p])=>p==="kingsB").map(([k])=>squarePoint(k));
        const response=chooseWhiteCapture(board,root.history.at(-1),policy,{history:root.history,kingSquares:kings});
        if(response.ok?(move.kind==="wait"||move.piece!==response.piece||squareKey(move.from)!==squareKey(response.from)||squareKey(move.to)!==squareKey(response.to)):move.kind!=="wait")
          throw new Error("Audit prefix disagrees with the deterministic White response policy");
      }
      if(move.pass){
        if(side!=="B"||!settings.allowBlackPass)throw new Error("Black abstract passes are disabled in this audit prefix");
      } else if(move.kind!=="wait") {
        if(color(move.piece)!==side)throw new Error("Audit prefix moves a piece of the wrong color");
        if(move.deploy){if(move.side!=="B"||move.piece!=="queensB"||root.queensUsed>=queenBudget||inBounds(move.from,regions.bounds)||!inBounds(move.to,regions.bounds))throw new Error("Invalid prefix queen deployment");}
        const actual=move.deploy?new Map([...board,[squareKey(move.from),move.piece]]):board;
        if(!finiteMoves(move.from,move.piece,actual,searchBounds).has(squareKey(move.to)))throw new Error("Illegal audit prefix move");
        applyActorMove(initial,root.delta,move,move.deploy?`reserve:${root.queensUsed}`:null);
        if(changedInvariants(stateBoard(initial,root.delta),move).length)throw new Error("Audit prefix already violates original Black immobility");
        if(!entranceCheck(stateBoard(initial,root.delta),[...root.history,move],side==="B").ok)throw new Error("Audit prefix already violates component confinement or needs adjoining geometry");
        if(move.deploy)root.queensUsed++;
        if(move.side==="W"&&move.captured==="queensB")root.sacrificedQueens++;
        if(move.captured==="kingsB"||move.captured==="kingsW")throw new Error("A terminal prefix cannot be continued");
      } else if(side!=="W")throw new Error("Only the model's White wait is allowed in an audit prefix");
      root.history.push(move);if(side==="B")root.depth++;
      if(side==="W"){
        const last=root.history.at(-2),after=stateBoard(initial,root.delta);
        // A saved wait ends White's turn just as a played response does. It
        // cannot carry a blue-entry pawn or an escaped HALT king into the next
        // Black turn while bypassing the checks used by ordinary search edges.
        if(!entranceCheck(after,root.history,false).ok)throw new Error("Audit prefix already violates component confinement or needs adjoining geometry");
        if(!checkReleaseInvariants(after,{baseline:invariantBaseline,actorLocations:invariantActorLocations,history:root.history,allowPendingKingCapture:false}).ok)
          throw new Error("Audit prefix already violates original Black immobility or HALT confinement");
        if(!last.pass&&after.get(squareKey(last.to))===last.piece){
          const owner=actorBounds.get(after.actorAt(squareKey(last.to))?.id)??regions.bounds;
          if(last.piece==="pawnsB"&&last.to[1]===owner.minY)throw new Error("Audit prefix already contains a surviving bottom-row pawn");
          if(last.piece==="queensB"&&!/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(template.source)&&!regions.transit.has(squareKey(last.to))&&classifyDeviationSquare(regions,last.to)==="interior")
            throw new Error("Audit prefix already contains a terminal interior queen entry");
        }
      }
    }
    if(root.history.length%2)throw new Error("Audit prefix must end after White's response");
    stats.seedBlackTurns=root.depth;
    if(!resume){
      seen.set(stateSignature(root),root.depth);
      const opening=candidates(root);coverage.initialCandidates+=opening.external;coverage.initialLocalMoves+=opening.local;
      stats.initialCandidates=opening.external;stats.initialLocalMoves=opening.local;
      coverage.statesExpanded++;stats.statesExpanded++;
      for(const move of opening.moves){if(pageStopped)break;evaluate(root,move,true);}
      if(!opening.moves.length){coverage.closedStates++;if(root.queensUsed===queenBudget)coverage.exhaustedClosedStates++;}
    }
    // Round-robin work by depth, in small move quanta. Each node's complete
    // candidate list is retained and resumed; a large second-move list cannot
    // starve deeper queen/pawn follow-ups. Caps leave explicit frontier gaps.
    // Persist the exact round-robin position, including a partially consumed
    // quantum. Increasing only the edge budget resumes the same probe order as
    // a single uninterrupted run with that final budget.
    let scanDepth=resume?.scanDepth??1,quantumLeft=resume?.quantumLeft??settings.workQuantum,cycleProgress=resume?.cycleProgress??false;
    while(!pageStopped&&frontier&&stats.continuationEdges<settings.maxEdges&&!(settings.stopAfterCounterexample&&stats.failures)) {
        if(scanDepth>=maxDepth){if(!cycleProgress)break;scanDepth=1;cycleProgress=false;quantumLeft=settings.workQuantum;}
        const depth=scanDepth;
        let cursor=active.get(depth);
        if(!cursor) {
          const queue=queues.get(depth);if(!queue?.length){scanDepth++;quantumLeft=settings.workQuantum;continue;}
          if(stats.statesExpanded-1>=settings.maxNodes){truncate("state-expansion-budget");scanDepth++;quantumLeft=settings.workQuantum;continue;}
          const node=queue.shift();cursor={node,moves:candidates(node).moves,index:0};active.set(depth,cursor);
          coverage.statesExpanded++;stats.statesExpanded++;
          if(!cursor.moves.length){coverage.closedStates++;if(node.queensUsed===queenBudget)coverage.exhaustedClosedStates++;
            frontier--;active.delete(depth);cycleProgress=true;scanDepth++;quantumLeft=settings.workQuantum;continue;}
        }
        while(cursor.index<cursor.moves.length&&quantumLeft>0&&stats.continuationEdges<settings.maxEdges&&!pageStopped&&!(settings.stopAfterCounterexample&&stats.failures)) {
          const move=cursor.moves[cursor.index++];quantumLeft--;cycleProgress=true;
          const forced=settings.compressForcedPawns&&cursor.moves.length===1&&cursor.node.queensUsed===queenBudget&&
            move.piece==="pawnsB"&&!move.captured&&move.from[0]===move.to[0]&&move.to[1]===move.from[1]-1;
          if(cursor.forced){coverage.forcedPawnSteps++;stats.forcedPawnSteps++;}
          const result=evaluate(cursor.node,move,false,!forced);
          if(forced&&result.next){
            // Keep every real ply, recapture check and intermediate state.
            // Coalesce only the scheduling of a forced quiet push. A capture,
            // another pawn/queen move, remaining reserve queen, uncertainty,
            // or resource boundary ends the chain immediately.
            const nextMoves=!result.reply&&result.outcome.status!=="inconclusive"?candidates(result.next).moves:null;
            if(nextMoves?.length===1&&nextMoves[0].piece==="pawnsB"&&!nextMoves[0].captured&&
              squareKey(nextMoves[0].from)===squareKey(move.to)){
              if(enqueue(result.next,true)){cursor.node=result.next;cursor.moves=nextMoves;cursor.index=0;cursor.forced=true;}
            } else enqueue(result.next);
          }
        }
        if(cursor.index===cursor.moves.length){frontier--;active.delete(depth);scanDepth++;quantumLeft=settings.workQuantum;}
        else if(quantumLeft===0){scanDepth++;quantumLeft=settings.workQuantum;}
    }
    if(settings.stopAfterCounterexample&&stats.failures){
      stats.counterexampleStops=1;coverage.counterexampleStops++;
      stats.retiredPositionsAfterCounterexample=frontier;
      stats.knownRepliesAfterCounterexample=[...active.values()].reduce((n,cursor)=>n+cursor.moves.length-cursor.index,0);
      coverage.retiredPositionsAfterCounterexample+=stats.retiredPositionsAfterCounterexample;
      coverage.knownRepliesAfterCounterexample+=stats.knownRepliesAfterCounterexample;
      frontier=0;queues.clear();active.clear();
    }
    if(frontier&&stats.continuationEdges>=settings.maxEdges)truncate("continuation-edge-budget");
    if(pageStopped)truncate("probe-page-stop");
    if(execution.checkpoint){
      const encodeNode=node=>({...node,delta:[...node.delta]});
      execution.checkpoint({format:"minsky-deviation-checkpoint/v1",input:checkpointKey,maxEdges:settings.maxEdges,
        coverage:structuredClone(coverage),cases:structuredClone(cases),probes:structuredClone(probes),kindCounts:[...kindCounts],truncations:[...truncations],
        stats:{...stats},localTruncations:[...localTruncations],frontier,scanDepth,quantumLeft,cycleProgress,
        queues:[...queues].map(([depth,nodes])=>[depth,nodes.map(encodeNode)]),active:[...active].map(([depth,cursor])=>[depth,{...cursor,node:encodeNode(cursor.node)}]),seen:[...seen]});
    }
    stats.frontierRemaining=frontier;coverage.frontierRemaining+=frontier;coverage.frontierDropped+=stats.frontierDropped;
    stats.truncations=[...localTruncations].sort();coverage.arrangementCoverage.push(stats);
  }
  coverage.initialExhaustive=!pageStopped&&coverage.initialCandidates===coverage.initialCandidatesTested&&coverage.initialLocalMoves===coverage.initialLocalMovesTested;
  coverage.truncations=[...truncations].sort();coverage.searchComplete=!pageStopped&&!truncations.size&&!coverage.retiredPositionsAfterCounterexample&&!coverage.outcomesByStatus["context-required"]&&completedArrangements.length===selectedArrangements.length;
  const status=coverage.failures?"failure":context.required?"context-required":!pageStopped&&!truncations.size&&coverage.outcomesByStatus["context-required"]?"context-required":!coverage.searchComplete||!regions.complete?"inconclusive":"bounded-no-counterexample";
  return {source:template.source,templateId:template.id,status,context,bounds,pieces:template.pieces,contexts,regions:serializeRegions(regions),coverage,cases,probes,effectiveOptions:settings,
    probePage:{offset:settings.probeOffset,limit:settings.probeLimit,returned:probes.length,nextOffset:settings.probeOffset+probes.length,stoppedEarly:pageStopped,
      complete:probes.length===settings.probeLimit||coverage.searchComplete},arrangements:completedArrangements};
}

export function summarizeBlackDeviation(results) {
  const summary={templates:results.length,arrangements:0,initialCandidates:0,initialCandidatesTested:0,initialLocalMoves:0,initialLocalMovesTested:0,
    blackMoves:0,abstractBlackPasses:0,originalArrangements:0,interiorProjections:0,whiteReplies:0,whiteQuietReplies:0,failures:0,setupFailures:0,deferred:0,pawnMoves:0,pawnCaptures:0,pawnBlockedOutcomes:0,pawnBottomEscapes:0,statesExpanded:0,statesDeduplicated:0,
    forcedPawnSteps:0,exhaustedClosedStates:0,permittedCrossingEntries:0,frontierRemaining:0,frontierDropped:0,counterexampleStops:0,retiredPositionsAfterCounterexample:0,knownRepliesAfterCounterexample:0,statuses:{},byDepth:{},setupFailuresByKind:{},outcomesByStatus:{}};
  for(const result of results){for(const key of Object.keys(summary))if(typeof summary[key]==="number"&&key!=="templates")summary[key]+=result.coverage[key]??0;
    summary.statuses[result.status]=(summary.statuses[result.status]??0)+1;
    for(const [depth,count]of Object.entries(result.coverage.byDepth))summary.byDepth[depth]=(summary.byDepth[depth]??0)+count;
    for(const [kind,count]of Object.entries(result.coverage.setupFailuresByKind??{}))summary.setupFailuresByKind[kind]=(summary.setupFailuresByKind[kind]??0)+count;
    for(const [status,count]of Object.entries(result.coverage.outcomesByStatus??{}))summary.outcomesByStatus[status]=(summary.outcomesByStatus[status]??0)+count;}
  return summary;
}

export function compileBlackDeviationAudit(templates,options={},onProgress=()=>{},execution={}) {
  const settings=auditOptions({isolateInteriors:true,allowBlackPass:true,...options}),inventory=localAuditArrangements(templates),results=[];
  const selected=templates.filter(t=>isDeviationComponent(t)&&(!settings.sourceFilter||t.source.includes(settings.sourceFilter))&&(!execution.includeSource||execution.includeSource(t.source)));
  for(const template of selected){const result=auditBlackDeviation(template,inventory.arrangements.get(template.source),settings,inventory.queenStops.get(template.source));results.push(result);onProgress(result,results.length,selected.length);}
  const summary=summarizeBlackDeviation(results);
  return {format:BLACK_DEVIATION_AUDIT_FORMAT,whitePolicyVersion:WHITE_CAPTURE_POLICY_VERSION,options:settings,
    invariants:{...currentBlackComponentCriteriaMetadata(),originalBlackImmobility:true,defendedGateBishopCaptureForbidden:true,checkedAfterEveryPly:true,transitionEntranceCaptureSquare:[13,24],haltKingShuffle:[[25,19],[25,18]],haltRookShuffle:[[25,20],[25,19]],blackInputCapture:{source:"state_blocks/black_input_gate.txt",to:[35,78],piece:"pawnsB"}},
    scope:{settlement:"With stopAfterCounterexample enabled, all initial standard probes still run, then one real counterexample settles the arrangement's universal claim. Retired continuation positions and known untested replies are reported separately; they are not passes or extra tested outcomes. SearchComplete remains false when work was retired.",initial:"Every initial exterior queen-entry destination and local Black move is tested in every selected arrangement, except explicit probe-page requests. Transition components have zero register attackers; HALT is stressed with all three queens, including after state-queen arrival. Single pieces are excluded.",
      sequences:"The graph interleaves every legal Black move of the selected interior, unassigned actors and remaining queen entries. An explicit abstract Black pass represents a move elsewhere without changing this board. Complete candidate lists are resumed across depths; finite depth, expanded-state, edge, and frontier budgets leave explicit unresolved states. State deduplication preserves original actor identities and used queen resources, while ignoring interchangeable reserve-queen serial numbers.",
      interiorProjections:INTERIOR_PROJECTION_SCOPE,
      immobility:"The baseline is original component or joined geometry before setup edits. Invalid setups are explicit failures, not tested Black probes. After every actual Black and White move, every originally immobile Black non-pawn must still have zero legal moves, except for the original HALT rook, whose actual moves may stay within (25,20)/(25,19); available rook moves alone are permitted, but any actual departure fails. A king leaving those squares must be captured by the immediate White reply. Changed-square dependency checks are exact; legal Black moves which violate the invariant are recorded immediately, never filtered. A defended authored gate bishop may not be captured by any White piece except on local (13,24) in each transition entrance, where bishop and pawn captures take priority.",
      pawns:"An unrecaptured interior pawn is not a failure by itself. Continue its pushes and captures alongside other attackers. A pawn entering blue must be immediately captured by White, except original pawns of all four Pipe-L/Pipe-R variants and BLACK-input pawns on (35,78); the original BLACK-input pawn (35,80) is additionally exempt while on (35,79). Independently, an actual pawn move onto or beyond its original top or bottom edge fails; lateral edges are allowed. Merely targeting an edge move is allowed.",
      crossings:"Internal register-queen entries in all four safe/critical pipe crossings are permitted and remain live. Their subsequent queen and pawn moves are explored until a real failure, graph closure or an explicit resource limit.",
      acceleration:"Interchangeable supplied queen identities share a state key without changing the used-queen budget. Only a unique quiet pawn push with every reserve queen used may share a scheduling cursor with its next forced push. Every intermediate Black move, White reply, newly available alternative and ordinary ply limit is retained. General multi-square pawn replacement is not sound.",
      boundaries:"Every non-register Black actor retains its original component boundary, including within joined WHITE corridors. Only an actual move onto or beyond a forbidden edge fails, immediately after Black moves: all four edges for non-pawns, only top/bottom for pawns. White may recapture a piece before it escapes; a possible edge move alone is allowed. An untouched piece originally on an edge does not fail merely for occupying it. Unknown landing/path geometry outside all supplied components remains context-required. Register queens are exempt. The original Crossing rook and Bishop Lock bishop are blue-exempt only; other non-pawns fail on actual blue entry. Finite exterior motion still leaves explicit bounded-search limitations.",
      reachability:"Authored local arrangements, exterior deployments, and abstract White waits are conditional local models, not certified assembled-game positions. The automatic JZ inventory includes exactly both critical pawns present and both absent; single-pawn-absent setups remain available for manual investigation but are not automatic test variants.",
      whiteStrategy:"A deterministic partial guardian policy follows surviving original actors after displacement. HALT retains the actual state queen and its authored quiet winning continuation. Other possible White strategies are not exhausted.",
      records:"cases are compact representatives. Deterministic probeOffset/probeLimit pages expose every tested outcome, including harmless continuations, without storing all histories.",
      omission:"Finite exterior motion and search budgets cannot certify unbounded global play. A truncated or uncertain search is never a containment certificate."},summary,templates:results};
}
