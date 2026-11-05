// Separate, finite exterior-attack model. This module is deliberately not an
// input to either ordinary local-piece audit or its saved-evidence fingerprint.
import {finiteMoves,inBounds,squareKey as key,squarePoint as point} from "./finite-review-board.js";
import {mobilityDestinations} from "./release-invariants.js";
import {whiteCapturersOf,cachedExposedSquares,exposedDefenseAt,safeSequentialDefenderChain,createDefenderSafetyContext,classifyExposedDefense} from "./exposed-squares.js";
import {compileWhiteCapturePolicy,chooseWhiteCapture} from "./white-strategy.js";
import {deviationRegions,serializeDeviationRegions} from "./black-deviation-regions.js";

export const REGISTER_QUEEN_AUDIT_FORMAT="minsky-register-queen-audit/v1";
export const REGISTER_QUEEN_AUDIT_VERSION=2;
export const REGISTER_QUEEN_AUDIT_DEFAULTS=Object.freeze({maxQueens:3,halo:2,maxNodes:1024,maxEdges:20000,maxPlies:128,maxFrontier:25000,maxCases:16,workQuantum:16,searchOrder:"causal-balanced",allowBlackPass:true});
export const REGISTER_QUEEN_ATTACK_MODEL=Object.freeze({version:2,root:"original-template-only",registerQueens:"physical-finite-reserve",ordinaryInitiallyMobileBlackActors:"frozen",eligiblePawns:"originally-immobile-identities",originalNonpawnImmobility:"strict-after-every-ply-without-exceptions",queenInteriorEntry:"actual-arrival-before-White-recapture",pawnEscape:"actual-arrival-at-or-below-original-bottom-row",white:"capture-policy-or-explicit-external-wait",unsafeExposedQueens:"never-capture-static-or-current-unsafe",exterior:"finite-halo-with-conditional-outer-ring-admissions",unboundedExteriorProof:false});
const black=p=>typeof p==="string"&&p.endsWith("B"),white=p=>typeof p==="string"&&p.endsWith("W");
const pass=side=>({side,kind:"pass",pass:true,role:side==="B"?"abstract-black-pass":"abstract-white-pass",reason:"A move elsewhere; this finite board is unchanged."});
const square=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isSafeInteger);

function settingsFor(options,source) {
  const settings={...REGISTER_QUEEN_AUDIT_DEFAULTS,...options,...options.sourceOptions?.[source]};delete settings.sourceOptions;
  for(const name of ["maxQueens","halo","maxNodes","maxEdges","maxPlies","maxFrontier","maxCases","workQuantum"])
    if(!Number.isSafeInteger(settings[name])||settings[name]<(name==="maxQueens"?0:1))throw new Error(`Invalid register-queen audit ${name}.`);
  if(typeof settings.allowBlackPass!=="boolean")throw new Error("Invalid register-queen audit allowBlackPass.");
  if(!["causal-balanced","breadth-first"].includes(settings.searchOrder))throw new Error("Invalid register-queen audit searchOrder.");
  return settings;
}

// The actor-valued sparse overlay retains original identities without copying
// thousands of unchanged wall pieces into every search node.
export function registerQueenBoard(model,state) {
  const actorAt=at=>state.delta.has(at)?state.delta.get(at):model.originalActors.get(at);
  return {get:at=>actorAt(at)?.piece,has:at=>Boolean(actorAt(at)),actorAt,
    *keys(){for(const [at]of this)yield at;},*values(){for(const [,piece]of this)yield piece;},*entries(){yield* this;},
    *[Symbol.iterator](){for(const [at,actor]of model.originalActors)if(!state.delta.has(at))yield [at,actor.piece];
      for(const [at,actor]of state.delta)if(actor)yield [at,actor.piece];}};
}

export function createRegisterQueenAuditModel(template,options={},execution={}) {
  const settings=settingsFor(options,template.source),baseRegions=execution.regions??deviationRegions(template);
  const noInterior=/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(template.source);
  const regions=noInterior?{...baseRegions,interior:new Set(),interiorAreas:[],runs:{...baseRegions.runs,interior:[]},definition:"This pipe crossing has no interior in the separate register-queen audit; original-pawn bottom containment remains applicable."}:baseRegions;
  const southOnly=/^state_caps\/.*_top\.txt$/.test(template.source);
  const bounds={minX:regions.bounds.minX-(southOnly?0:settings.halo),minY:regions.bounds.minY-settings.halo,maxX:regions.bounds.maxX+(southOnly?0:settings.halo),maxY:regions.bounds.maxY+(southOnly?0:settings.halo)};
  const initialBoard=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  const originalActors=new Map(),protectedActors=[],eligiblePawns=[],frozenActors=[],residentRegisters=[];
  for(const [at,piece]of initialBoard) {
    const origin=point(at),immobile=piece==="pawnsB"?finiteMoves(origin,piece,initialBoard,bounds,true).size===0:
      black(piece)?mobilityDestinations(initialBoard,origin,piece).length===0:false;
    const register=piece==="queensB"&&!immobile;
    const actor={id:register?`register:${residentRegisters.length}`:`original:${at}`,piece,origin,register};originalActors.set(at,actor);
    if(register)residentRegisters.push(actor);
    else if(black(piece)&&immobile)(piece==="pawnsB"?eligiblePawns:protectedActors).push(actor);
    else if(black(piece))frozenActors.push(actor);
  }
  const initialQueens=settings.initialQueens??[];
  if(!Array.isArray(initialQueens)||initialQueens.some(p=>!square(p)||!inBounds(p,bounds)||inBounds(p,regions.bounds)))throw new Error("Initial register queens must occupy finite exterior squares.");
  if(residentRegisters.length+initialQueens.length>settings.maxQueens)throw new Error("Initial queens exceed the physical register-queen budget.");
  const root={delta:new Map(),usedQueens:residentRegisters.length,history:[]};
  for(const at of initialQueens) {
    if(registerQueenBoard({originalActors},root).has(key(at)))throw new Error("Initial register queen overlaps an occupied square.");
    root.delta.set(key(at),{id:`register:${root.usedQueens++}`,piece:"queensB",origin:[...at],register:true});
  }
  const ring=[];for(let x=bounds.minX;x<=bounds.maxX;x++){ring.push([x,bounds.minY]);if(!southOnly)ring.push([x,bounds.maxY]);}
  if(!southOnly)for(let y=bounds.minY+1;y<bounds.maxY;y++)ring.push([bounds.minX,y],[bounds.maxX,y]);
  // Copying the policy preserves its original exposure geometry, actor roles and
  // authored capture exceptions, while suppressing the unrelated HALT quiet route.
  const compiled=compileWhiteCapturePolicy({...template,exposureTemplate:template});
  const policy={...compiled,...(compiled.source==="state_caps/halt_state_top.txt"?{source:`${compiled.source}#register-queen-captures-only`}:{})};
  return {template,settings,regions,bounds,southOnly,initialBoard,originalActors,protectedActors,eligiblePawns,frozenActors,residentRegisters,root,ring,policy,
    eligiblePawnIds:new Set(eligiblePawns.map(a=>a.id)),protectedIds:new Set(protectedActors.map(a=>a.id))};
}

export function registerQueenAuditStateKey(state) {
  // Queen labels and their chosen admission origins do not affect any policy
  // decision. Original White and Black identities, and consumed resources, do.
  return JSON.stringify([state.usedQueens,[...state.delta].sort(([a],[b])=>a.localeCompare(b)).map(([at,actor])=>[at,actor?actor.register?"register":actor.id:null,actor?.piece??null])]);
}

export function applyRegisterQueenAuditMove(model,state,move) {
  if(move.pass) {
    if(!["B","W"].includes(move.side)||move.kind!=="pass"||move.from||move.to||move.piece||move.captured)throw new Error("Malformed abstract audit pass.");
    return {...state,history:[...state.history,move]};
  }
  const board=registerQueenBoard(model,state),from=key(move.from),to=key(move.to);
  let actor=board.actorAt(from),usedQueens=state.usedQueens;
  if(move.deploy) {
    if(move.side!=="B"||move.piece!=="queensB"||board.has(from)||usedQueens>=model.settings.maxQueens||!model.ring.some(p=>key(p)===from))throw new Error("Invalid exterior reserve admission.");
    actor={id:`register:${usedQueens++}`,piece:"queensB",origin:[...move.from],register:true};
  }
  if(!actor||!inBounds(move.from,model.bounds)||actor.piece!==move.piece||!move.piece.endsWith(move.side)||(board.get(to)??null)!==(move.captured??null)
    ||!finiteMoves(move.from,move.piece,board,model.bounds,true).has(to))throw new Error("Illegal register-queen audit move.");
  if(move.side==="W"&&!move.captured)throw new Error("White only captures or explicitly waits in the register-queen audit.");
  if(move.side==="B"&&!actor.register&&!model.eligiblePawnIds.has(actor.id))throw new Error("An originally mobile local Black actor is frozen.");
  const delta=new Map(state.delta);
  const put=(at,value)=>{const original=model.originalActors.get(at);if(value?.id===original?.id)delta.delete(at);else if(!value&&!original)delta.delete(at);else delta.set(at,value);};
  if(!move.deploy)put(from,null);put(to,actor);
  return {delta,usedQueens,history:[...state.history,{...move,actorId:actor.id,...(actor.register?{registerQueen:true}:{actorOrigin:[...actor.origin]})}]};
}

export function checkRegisterQueenAuditState(model,state) {
  const board=registerQueenBoard(model,state),violations=[],last=state.history.at(-1);
  if(last?.side==="B"&&last.registerQueen&&model.regions.interior.has(key(last.to)))violations.push({kind:"register-queen-entered-interior",from:last.from,to:last.to,movePlayed:true,reason:"A register queen actually arrived in the fixed original interior, before any White recapture."});
  if(last?.side==="B"&&last.piece==="pawnsB"&&model.eligiblePawnIds.has(last.actorId)&&last.to[1]<=model.regions.bounds.minY)
    violations.push({kind:"activated-pawn-reached-bottom",origin:last.actorOrigin,from:last.from,to:last.to,movePlayed:true,reason:"An originally immobile Black pawn reached the component's original bottom row."});
  for(const actor of model.protectedActors) {
    const at=key(actor.origin),current=board.actorAt(at);if(current?.id!==actor.id)continue; // captured actors cannot inherit replacement identities
    const destinations=mobilityDestinations(board,actor.origin,actor.piece);
    if(destinations.length)violations.push({kind:"original-nonpawn-liberated",origin:actor.origin,from:actor.origin,piece:actor.piece,to:destinations[0],destinations,movePlayed:false,reason:"An originally immobile Black nonpawn has a legal move."});
  }
  return {ok:violations.length===0,violations};
}

export function registerQueenBlackReplies(model,state) {
  const board=registerQueenBoard(model,state),moves=[];
  for(const [at,piece]of board) {
    const actor=board.actorAt(at);if(!actor.register&&!model.eligiblePawnIds.has(actor.id))continue;
    const from=point(at);
    for(const target of finiteMoves(from,piece,board,model.bounds,true))moves.push({side:"B",from,to:point(target),piece,captured:board.get(target)??null,...(actor.register?{registerQueen:true}:{actorOrigin:actor.origin})});
  }
  if(state.usedQueens<model.settings.maxQueens) {
    // Every arrival is an actual unobstructed ray from an empty outer-ring
    // origin. Equivalent post-arrival states retain one canonical legal origin.
    // Admission itself is an explicit external-start assumption, not teleporting
    // an already-used queen or proving reachability through the infinite exterior.
    const arrivals=new Map();
    for(const from of model.ring)if(!board.has(key(from)))for(const target of finiteMoves(from,"queensB",board,model.bounds))
      if(!arrivals.has(target))arrivals.set(target,{side:"B",from:[...from],to:point(target),piece:"queensB",captured:board.get(target)??null,deploy:true,reserveAdmission:true,registerQueen:true});
    moves.push(...arrivals.values());
  }
  const priority=m=>m.piece==="pawnsB"?0:model.regions.interior.has(key(m.to))?1:white(m.captured)?2:m.deploy?3:4;
  moves.sort((a,b)=>priority(a)-priority(b)||Number(Boolean(a.deploy))-Number(Boolean(b.deploy))||a.to[1]-b.to[1]||a.to[0]-b.to[0]||a.from[1]-b.from[1]||a.from[0]-b.from[0]);
  if(model.settings.allowBlackPass)moves.push(pass("B"));
  return moves;
}

export function chooseRegisterQueenWhiteReply(model,state) {
  const board=registerQueenBoard(model,state),last=state.history.at(-1),response=chooseWhiteCapture(board,last,model.policy,{history:state.history});
  const queenTargets=[...board].filter(([at])=>board.actorAt(at).register).map(([at])=>point(at))
    .sort((a,b)=>Number(last?.registerQueen&&key(b)===key(last.to))-Number(last?.registerQueen&&key(a)===key(last.to))||a[1]-b[1]||a[0]-b[0]);
  const avoided=[],forbidden=new Set(),originalExposure=queenTargets.length?cachedExposedSquares(model.template):null;
  let safetyContext=null;
  const avoid=(target,details)=>{forbidden.add(key(target));avoided.push({square:[...target],...details});};
  const withAvoided=response=>avoided.length?{...response,avoidedUnsafeQueens:avoided}:response;
  for(const target of queenTargets) {
    if(originalExposure.unsafe.has(key(target))){avoid(target,{basis:"original-unsafe-exposed-square"});continue;}
    const physical=whiteCapturersOf(board,target,{bounds:model.bounds});
    if(physical.length){
      safetyContext??=createDefenderSafetyContext(model.template,{board,history:state.history});
      const defense=exposedDefenseAt(model.template,target,{board,bounds:model.bounds,history:state.history,context:safetyContext})
        ??safeSequentialDefenderChain(board,target,{count:5,bounds:model.bounds,context:safetyContext});
      if(classifyExposedDefense(defense)==="unsafe"){avoid(target,{basis:"current-unsafe-exposed-square",safeDefenders:defense.defenders.length,geometricDefenders:defense.geometricDefenderCount});continue;}
    }
    const candidates=[...(response.ok&&response.captured==="queensB"&&key(response.to)===key(target)?[response]:[]),
      ...physical.map(actor=>({from:actor.from,to:target,piece:actor.piece,captured:"queensB"}))];
    let rejected=null;const tried=new Set();
    for(const candidate of candidates) {
      const at=key(candidate.from);if(tried.has(at))continue;tried.add(at);
      const capture={...candidate,ok:true,side:"W"},after=applyRegisterQueenAuditMove(model,state,capture),checked=checkRegisterQueenAuditState(model,after);
      let unsafe=checked.ok?null:{violations:checked.violations};
      if(!unsafe) {
        const position=registerQueenBoard(model,after);
        // Only a participating actor may vacate a protected actor's Black
        // blocker square. Frozen original gate movers are not hypothetical replies.
        for(const protectedActor of model.protectedActors) {
          if(position.actorAt(key(protectedActor.origin))?.id!==protectedActor.id)continue;
          // Mobility destinations are empty here; probe all occupied adjacent or
          // knight destinations using a transparent board solely to list offsets.
          for(const from of mobilityDestinations({get:()=>undefined},protectedActor.origin,protectedActor.piece)) {
            const blocker=position.actorAt(key(from));if(!blocker||!blocker.register&&!model.eligiblePawnIds.has(blocker.id))continue;
            const target=finiteMoves(from,blocker.piece,position,model.bounds,true).values().next().value;if(!target)continue;
            const reply={side:"B",from,to:point(target),piece:blocker.piece,captured:position.get(target)??null};
            const probe=applyRegisterQueenAuditMove(model,after,reply),failure=checkRegisterQueenAuditState(model,probe);
            if(!failure.ok){unsafe={reply,violations:failure.violations};break;}
          }
          if(unsafe)break;
        }
      }
      if(unsafe){rejected??={rejectedCapture:{...capture,movePlayed:false},...unsafe,diagnosticMovesPlayed:false};continue;}
      return withAvoided({...capture,exposedQueenPriority:true,role:"exposed-register-queen-capture",reason:"Capture a register queen on a defended or vulnerable square using surviving White defenders and the strict frozen-local-actor safety model."});
    }
    if(physical.length)avoid(target,{basis:"strict-register-audit-immobility",diagnostic:rejected??{whitePolicy:response,diagnosticMovesPlayed:false}});
  }
  // An original exposure designation is not a surviving physical attack. If
  // all its defenders have disappeared, continue the attack graph after a wait;
  // do not fabricate either a failed capture obligation or successful defense.
  const excludedCapture=response.captured==="queensB"&&forbidden.has(key(response.to));
  const ordinary=response.exposedQueenPriority&&!response.ok||excludedCapture?chooseWhiteCapture(board,pass("B"),model.policy,{history:state.history}):response;
  if(ordinary.ok&&ordinary.captured&&white(ordinary.piece)&&!(ordinary.captured==="queensB"&&forbidden.has(key(ordinary.to))))return withAvoided({...ordinary,side:"W"});
  // A rejected unsafe queen capture is a prohibition, not a failed defense.
  // The queen remains in the next Black position; no branch closes here.
  // An available mandatory capture cannot be dismissed as external waiting.
  const mandatory=(model.policy.captureExceptions??[]).some(rule=>{
    const at=key(rule.to),piece=board.get(at);return rule.targets.includes(piece)&&!(piece==="queensB"&&forbidden.has(at));
  });
  if(mandatory)return {ok:false,kind:"white-capture-policy-failure",reason:response.reason,analysis:{whitePolicy:response,diagnosticMovesPlayed:false}};
  return withAvoided({ok:true,...pass("W"),...(avoided.length?{reason:"Leave register queens on unsafe exposed squares uncaptured; White plays elsewhere while their attack continuations remain under analysis."}:{})});
}

const emptyCoverage=()=>({arrangements:1,originalArrangements:1,expandedNodes:0,testedBlackTurns:0,testedBlackPasses:0,testedQueenMoves:0,testedQueenDeployments:0,testedActivatedPawnMoves:0,testedWhiteMoves:0,testedWhitePasses:0,testedWhiteRepliesAvoidingUnsafeQueens:0,testedUnsafeQueenWaits:0,terminalKingCaptures:0,failures:0,failureViolations:0,policyFailures:0,spatialContextStops:0,transpositions:0,reopenedShorterStates:0,pendingPositions:0,retiredPendingPositions:0,droppedPendingStates:0,frontierDiscardEvents:0,initialCandidates:0,testedInitialCandidates:0,maxPliesReached:0});

function causalPriority(model,state) {
  const board=registerQueenBoard(model,state);
  for(const [at,actor]of state.delta)if(actor&&model.eligiblePawnIds.has(actor.id)&&finiteMoves(point(at),actor.piece,board,model.bounds,true).size)return 0;
  for(const actor of model.eligiblePawns)if(board.actorAt(key(actor.origin))?.id===actor.id&&finiteMoves(actor.origin,actor.piece,board,model.bounds,true).size)return 0;
  if(state.history.at(-1)?.captured)return 1;
  if(state.history.at(-2)?.captured)return 2;
  return 3;
}

export function auditRegisterQueenAttacks(template,options={},execution={}) {
  const model=createRegisterQueenAuditModel(template,options,execution),{settings}=model,coverage=emptyCoverage(),caseByKind=new Map(),kindCounts={},violationCounts=new Map();
  const setup=[...model.root.delta].filter(([,a])=>a?.register).map(([at,a])=>[at,a.piece]);
  const record=(kind,status,state,analysis={})=>{
    kindCounts[kind]=(kindCounts[kind]??0)+1;
    const prior=caseByKind.get(kind);if(prior){prior.occurrences++;return;}
    caseByKind.set(kind,{id:`${template.source}:register:${caseByKind.size}`,arrangementId:"original-root",status,kind,occurrences:1,representativeOnly:true,
      occurrenceScope:"outcome-kind; this is one representative actual prefix",setup,witness:state.history,analysis});
  };
  const noteViolation=violation=>{
    coverage.failureViolations++;const origin=violation.origin??null,id=JSON.stringify([violation.kind,origin]),prior=violationCounts.get(id);
    if(prior)prior.occurrences++;else violationCounts.set(id,{kind:violation.kind,origin,piece:violation.piece??null,occurrences:1});
  };
  const fail=(state,checked)=>{coverage.failures++;for(const violation of checked.violations){noteViolation(violation);record(violation.kind,"failure",state,{violations:checked.violations,conditionalExteriorAdmissions:true});}};
  const rootCheck=checkRegisterQueenAuditState(model,model.root),frontier=new Set(),retired=new Map(),whiteSeen=new Map(),seen=new Map([[registerQueenAuditStateKey(model.root),0]]);
  let serial=0;const enqueue=state=>frontier.add({state,replies:null,cursor:0,serial:serial++,signature:registerQueenAuditStateKey(state),priority:causalPriority(model,state)});
  if(!rootCheck.ok)fail(model.root,rootCheck);else enqueue(model.root);
  let cutoff=null,frame=null,quantum=0,selections=0;
  const pick=()=>{
    const shallow=settings.searchOrder==="breadth-first"||selections++%4===3;let best=null;
    for(const candidate of frontier) {
      if(seen.get(candidate.signature)<candidate.state.history.length){frontier.delete(candidate);continue;}
      if(!candidate.state.history.length)return candidate; // finish the root inventory first
      if(!best){best=candidate;continue;}
      const depth=candidate.state.history.length,bestDepth=best.state.history.length;
      if(shallow?depth<bestDepth||depth===bestDepth&&candidate.serial<best.serial:
        candidate.priority<best.priority||candidate.priority===best.priority&&(candidate.priority<3?depth>bestDepth||depth===bestDepth&&candidate.serial>best.serial:depth<bestDepth||depth===bestDepth&&candidate.serial<best.serial))best=candidate;
    }
    return best;
  };
  while(frontier.size) {
    if(coverage.testedBlackTurns>=settings.maxEdges){cutoff="edge-budget";break;}
    if(!frame||!frontier.has(frame)||seen.get(frame.signature)<frame.state.history.length||frame.state.history.length&&quantum>=settings.workQuantum){frame=pick();quantum=0;}
    if(!frame)break;
    if(!frame.replies) {
      if(coverage.expandedNodes>=settings.maxNodes){cutoff="node-budget";break;}
      frame.replies=registerQueenBlackReplies(model,frame.state);coverage.expandedNodes++;
      if(frame.state.history.length===0)coverage.initialCandidates=frame.replies.length;
    }
    if(frame.cursor>=frame.replies.length){frontier.delete(frame);frame=null;continue;}
    quantum++;
    const move=frame.replies[frame.cursor++];coverage.testedBlackTurns++;
    if(frame.state.history.length===0)coverage.testedInitialCandidates++;
    if(move.pass)coverage.testedBlackPasses++;else if(move.piece==="pawnsB")coverage.testedActivatedPawnMoves++;else {coverage.testedQueenMoves++;if(move.deploy)coverage.testedQueenDeployments++;}
    let next=applyRegisterQueenAuditMove(model,frame.state,move),checked=checkRegisterQueenAuditState(model,next);
    coverage.maxPliesReached=Math.max(coverage.maxPliesReached,next.history.length);
    if(!checked.ok){fail(next,checked);continue;}
    if(!move.pass&&!inBounds(move.to,model.bounds)){coverage.spatialContextStops++;record("finite-exterior-boundary","context-required",next,{bounds:model.bounds,reason:"This actual move reaches beyond the finite exterior fixture; its continuation is untested."});continue;}
    const whiteKey=JSON.stringify(["White",registerQueenAuditStateKey(next),move.pass?null:[move.piece,move.to]]),priorWhiteDepth=whiteSeen.get(whiteKey);
    if(priorWhiteDepth!==undefined&&priorWhiteDepth<=next.history.length){coverage.transpositions++;continue;}
    if(priorWhiteDepth!==undefined){coverage.reopenedShorterStates++;retired.delete(whiteKey);}
    whiteSeen.set(whiteKey,next.history.length);
    if(next.history.length>=settings.maxPlies){retired.set(whiteKey,{state:next,reason:"ply-budget",nextSide:"W"});continue;}
    const response=chooseRegisterQueenWhiteReply(model,next);
    if(!response.ok){coverage.failures++;coverage.policyFailures++;noteViolation({kind:response.kind});record(response.kind,"failure",next,{...response.analysis,reason:response.reason,conditionalExteriorAdmissions:true});continue;}
    next=applyRegisterQueenAuditMove(model,next,response);coverage.testedWhiteMoves++;if(response.pass)coverage.testedWhitePasses++;
    if(response.avoidedUnsafeQueens?.length){coverage.testedWhiteRepliesAvoidingUnsafeQueens++;if(response.pass)coverage.testedUnsafeQueenWaits++;}
    coverage.maxPliesReached=Math.max(coverage.maxPliesReached,next.history.length);
    checked=checkRegisterQueenAuditState(model,next);if(!checked.ok){fail(next,checked);continue;}
    if(response.captured==="kingsB"){coverage.terminalKingCaptures++;record("terminal-king-capture","bounded",next);continue;}
    const signature=registerQueenAuditStateKey(next),priorDepth=seen.get(signature);if(priorDepth!==undefined&&priorDepth<=next.history.length){coverage.transpositions++;continue;}
    if(priorDepth!==undefined){coverage.reopenedShorterStates++;retired.delete(signature);}
    seen.set(signature,next.history.length);
    if(next.history.length>=settings.maxPlies){retired.set(signature,{state:next,reason:"ply-budget",nextSide:"B"});continue;}
    if(frontier.size>=settings.maxFrontier){coverage.frontierDiscardEvents++;retired.set(signature,{state:next,reason:"frontier-budget",nextSide:"B"});continue;}
    enqueue(next);
    if(execution.onProgress&&coverage.testedBlackTurns%1024===0)execution.onProgress({...coverage,source:template.source,queuedPositions:frontier.size});
  }
  const pending=[...frontier].filter(frame=>seen.get(frame.signature)===frame.state.history.length&&(!frame.replies||frame.cursor<frame.replies.length));
  coverage.retiredPendingPositions=retired.size;coverage.droppedPendingStates=[...retired.values()].filter(item=>item.reason==="frontier-budget").length;
  for(const item of retired.values())record(item.reason,"inconclusive",item.state,{nextSide:item.nextSide,resumable:false});
  coverage.pendingPositions=pending.length+coverage.retiredPendingPositions;
  coverage.pendingExpandedPositions=pending.filter(frame=>frame.replies).length;
  coverage.pendingUnexpandedPositions=pending.filter(frame=>!frame.replies).length;
  coverage.enumeratedUntestedBlackReplies=pending.reduce((sum,frame)=>sum+(frame.replies?frame.replies.length-frame.cursor:0),0);
  if(pending.length)record(cutoff??"search-frontier","inconclusive",pending.at(-1).state,{nextSide:"B",reason:cutoff,enumeratedUntestedBlackReplies:coverage.enumeratedUntestedBlackReplies});
  if(!caseByKind.size)record("finite-graph-exhausted","bounded",model.root,{reason:"Every node of this finite conditional admission graph was explored; unbounded exterior play is outside this result."});
  const status=coverage.failures?"failure":coverage.pendingPositions?"inconclusive":coverage.spatialContextStops?"context-required":"bounded";
  const cases=[...caseByKind.values()].sort((a,b)=>Number(b.status==="failure")-Number(a.status==="failure")).slice(0,Math.max(settings.maxCases,Object.keys(kindCounts).filter(k=>caseByKind.get(k).status==="failure").length));
  return {source:template.source,name:template.name??template.source,width:template.width,height:template.height,pieces:template.pieces,bounds:model.bounds,status,overallStatus:status,options:settings,model:REGISTER_QUEEN_ATTACK_MODEL,
    scope:{root:"original-template-only",bounds:model.bounds,originalBounds:model.regions.bounds,admissionOrigins:model.ring.length,accessEdges:model.southOnly?["bottom"]:["left","right","bottom","top"],hasInterior:model.regions.interior.size>0,pipeCrossingNoInterior:/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(template.source),interiorCriterion:model.regions.interior.size?"actual-arrival-forbidden":"not-applicable-no-interior",
      admission:"One unused physical queen may start on an empty finite outer-ring square and make one legal move. Equivalent resulting states keep one legal origin. Earlier exterior routes and reserve blocking are not modeled.",
      whiteWait:"Only an absent capture obligation permits an abstract external White move.",unboundedExteriorProof:false},
    rootActors:{protectedNonpawns:model.protectedActors.length,eligiblePawns:model.eligiblePawns.length,frozenMobileBlackActors:model.frozenActors.length,initialRegisterQueens:model.root.usedQueens},
    regions:serializeDeviationRegions(model.regions),arrangements:[{id:"original-root",label:"Original component; exterior register-queen attacks",setup}],
    coverage,arrangementCoverage:[{id:"original-root",status,...coverage}],pendingPositions:coverage.pendingPositions,searchComplete:coverage.pendingPositions===0,
    kindCounts,violationInventory:[...violationCounts.values()],cases,retainedCases:cases.length};
}

export function summarizeRegisterQueenAudit(rows) {
  const summary={templates:rows.length,failures:0,inconclusive:0,contextRequired:0,bounded:0,searchComplete:0};
  for(const row of rows){summary[row.status==="context-required"?"contextRequired":row.status==="failure"?"failures":row.status]++;
    if(row.searchComplete)summary.searchComplete++;
    for(const [name,value]of Object.entries(row.coverage))if(typeof value==="number")summary[name]=name==="maxPliesReached"?Math.max(summary[name]??0,value):(summary[name]??0)+value;}
  // Components with a failed criterion and individual failed branches are distinct.
  summary.failedTemplates=rows.filter(row=>row.status==="failure").length;
  summary.failures=rows.reduce((sum,row)=>sum+row.coverage.failures,0);
  return summary;
}

export function compileRegisterQueenAudit(templates,options={},execution={}) {
  const all=Array.isArray(templates)?templates:Object.values(templates),rows=[];
  for(const template of all)if(!template.source.startsWith("transitions/")&&!template.source.startsWith("single_pieces/")&&(!execution.includeSource||execution.includeSource(template.source)))
    rows.push(auditRegisterQueenAttacks(template,options,execution));
  return {format:REGISTER_QUEEN_AUDIT_FORMAT,auditKind:"register-queen-combinations",version:REGISTER_QUEEN_AUDIT_VERSION,
    options:{...REGISTER_QUEEN_AUDIT_DEFAULTS,...options},model:REGISTER_QUEEN_ATTACK_MODEL,summary:summarizeRegisterQueenAudit(rows),templates:rows};
}
