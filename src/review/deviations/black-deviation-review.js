import {pieceSources} from "../../ui/cburnett-pieces.js";
import {ReplayTimer} from "./replay-timer.js";
import {boardCameraShortcut,zoomBoardCamera} from "../../ui/board-camera-shortcuts.js";
import {createDeviationPageClient} from "./black-deviation-pages.js";
import {classifyDeviationSquare,deviationRegions} from "../../analysis/components/black-deviation-regions.js";
import {whiteGuardianExceptions} from "../../strategy/white/white-guardian-exceptions.js";
import {WHITE_CAPTURE_POLICY_VERSION} from "../../strategy/white/white-strategy.js";
import {componentName,componentLabel} from "../../ui/component-names.js";
import {scopedBlackReplies,localAuditSetup} from "../../analysis/components/interior-analysis.js";
import {releaseSafetyObstacle,setupInventoryExplanation,guardianRejectionDiagnostic} from "../../analysis/search/deviation-diagnostics.js";
import {hasCurrentBlackComponentCriteria,hasLocalAuditAttackerModel} from "../../analysis/components/black-component-criteria.js";
import {interiorAreaLayers,interiorAreaLabelAt,interiorScopeLabel,interiorArrangementLabel,releaseInteriorLabel,criticalPawnExplanation,renderRegionLegend,forEachVisibleRegionRun,paintCheckerboard} from "../../ui/interior-area-view.js";
import {reviewOptionLabel} from "../../ui/review-labels.js";
import {createCaptureRestrictionInspector} from "../../ui/capture-restriction-view.js";
import {decodeAuditReport} from "./audit-report-view.js";
import {analyzeExposedSquares} from "../../strategy/white/exposed-squares.js";
import {exposedViewTemplate,analyzeExposedView,paintExposedSquares,exposedSquareNote,exposedSquareLabel} from "../../ui/exposed-square-view.js";
import {isRegisterQueenAudit,registerQueenHasNoInterior,registerQueenScopeNote,registerQueenSummary,registerQueenDiagnostic,registerQueenEvidenceNote,registerQueenLimitReason,registerQueenCertificateNote,registerQueenRelevanceNote} from "./register-queen-audit-view.js";
export {releaseSafetyObstacle};

export const DEVIATION_AUDIT_FORMAT="minsky-black-deviation-audit/v3";
const auditReports={standard:"./data/black-deviation-audit.json",extended:"./data/black-deviation-deep-audit.json",release:"./data/white-queen-release-audit.json",register:"./data/register-queen-audit.json"};
const historicalPolicy=report=>!isRegisterQueenAudit(report)&&Boolean(report?.format==="minsky-black-deviation-audit/v2"||!hasLocalAuditAttackerModel(report?.attackerModel)
  ||Number.isInteger(report?.whitePolicyVersion)&&report.whitePolicyVersion<WHITE_CAPTURE_POLICY_VERSION
  ||report?.invariants?.originalBlackImmobility&&!hasCurrentBlackComponentCriteria(report.invariants));
const historicalPolicyNote=report=>`Historical evidence under White policy v${report.whitePolicyVersion??"unknown"}, invariant criteria ${report.invariants?.version??"unknown"} and interior partition ${report.invariants?.interiors?.partitionVersion??"unknown"}. ${hasLocalAuditAttackerModel(report.attackerModel)?"Register queens were absent from this local-only search.":"This archive included register queens and deployments; the current automated local model omits them."} Saved counts, witnesses and pocket boundaries apply to their recorded rules and collection, not every current criterion. Current geometry and exposure overlays do not rewrite the saved evidence. This archive has not been rerun.`;
const square=point=>Array.isArray(point) && point.length===2 && point.every(Number.isSafeInteger);
const key=point=>point.join(",");
const point=value=>typeof value==="string"?value.split(",").map(Number):value;
const words=value=>String(value).replace(/([a-z])([A-Z])/g,"$1 $2").replace(/[-_]/g," ");
const description=value=>typeof value==="string"?value:JSON.stringify(value);
function compactPublicationNote(report){
  if(report.publication?.format!=="compact-audit-publication/v1")return [];
  const samples=Array.isArray(report.publication.sampling)?report.publication.sampling.filter(row=>/^\$\.templates\[\d+\]\.cases$/.test(row.path)):[];
  const count=field=>samples.reduce((sum,row)=>sum+row[field],0).toLocaleString();
  const selection=samples?.length?`The compact report includes ${count("publishedExamples")} of ${count("originalExamples")} case records.`:"The compact report includes representative replays.";
  return [`${selection} The totals cover every recorded component, interior and outcome.`];
}
function evidenceRefreshNotes(report,source=null) {
  if(report?.auditKind==="white-queen-release" && report.collectionRuntime?.fingerprint){
    const {node,fingerprint,verifiedReuse}=report.collectionRuntime;
    const notes=[`Release collection used Node ${node} with runtime fingerprint ${fingerprint}.`];
    if(!verifiedReuse)return notes;
    const {sourceRuntime,archivePath,sha256,rationale,phases,measurements}=verifiedReuse;
    const count=Object.values(phases).reduce((total,ids)=>total+ids.length,0);
    if(measurements){
      const total=report.templates.reduce((n,row)=>n+(row.coverage?.arrangementCoverage?.length??0),0);
      const fresh=total-count;
      notes.push(`${fresh} ${fresh===1?"start was":"starts were"} collected on the recorded collection runtime. ${count} earlier ${count===1?"measurement was":"measurements were"} verified through the recorded limits. ${rationale}`);
      for(const [runtime,components] of Object.entries(measurements)){
        const measured=Object.values(components).reduce((n,starts)=>n+Object.keys(starts).length,0);
        notes.push(`${measured} ${measured===1?"start was":"starts were"} measured on runtime ${runtime}.`);
      }
    }else notes.push(`${count} authored ${count===1?"start was":"starts were"} verified equivalent through the recorded limits using results from Node ${sourceRuntime.node}, runtime fingerprint ${sourceRuntime.fingerprint}. ${rationale}`);
    notes.push(`The local comparison record is ${archivePath} (SHA-256 ${sha256}).`);
    if(source&&phases[source]?.length)notes.push(`Verified starts in this component include ${phases[source].join(", ")}.`);
    return notes;
  }
  const update=report?.publication?.metadataUpdate;
  const retained=update?.format==="retained-continuation-metadata-update/v1"?[update.description,
    `Prior full evidence SHA-256: ${update.previousReportSha256}. Current criteria metadata is ${update.toCriteria}; the search was not rerun.`]:[];
  const refresh=report?.evidenceRefresh;
  if(refresh?.format!=="source-selective-audit-refresh/v1")return retained;
  const archiveNote=report.publication?.format==="compact-audit-publication/v1"
    ?["Original report and source hashes identify the archived full evidence before publication sampling. The compact publication records its selected examples separately; those original hashes are not hashes of the shortened rows."]:[];
  const measuredOn=source&&refresh.reusedRows?.find(row=>row.source===source)?.collectionRuntimeFingerprint;
  if(source)return [...(refresh.refreshedSources?.includes(source)
    ?[`Evidence collection: this source was rerun in the latest refresh, under recorded runtime ${refresh.currentRuntimeFingerprint}.`]
    :refresh.reusedSources?.includes(source)
      ?["Evidence collection: this source retains earlier results and was not rerun in the latest refresh. "+(measuredOn?`Its collection runtime was ${measuredOn}. `:"")+"The downloaded report preserves its source hashes, reuse review and any earlier refresh history."]:[]),...archiveNote];
  const rerun=refresh.refreshedSources?.length??0,reused=refresh.reusedSources?.length??0;
  return [refresh.refreshDescription??`Latest evidence refresh: ${rerun} ${rerun===1?"source":"sources"} rerun; ${reused} ${reused===1?"source retains":"sources retain"} earlier evidence. The retained searches were not rerun.`,
    `${rerun?"Recorded runtime for the latest collection":"Verified runtime for the retained results"}: ${refresh.currentRuntimeFingerprint}. Matching policy schema and criterion versions alone do not establish that a source was rerun.`,
    ...archiveNote,
    ...(refresh.sourceGuardReview?[`Recorded reuse review: ${refresh.sourceGuardReview}`]:[]),
    ...(refresh.priorRefreshes?.length?[`${refresh.priorRefreshes.length} earlier source ${refresh.priorRefreshes.length===1?"refresh remains":"refreshes remain"} recorded in the downloaded report, with original collection and report hashes.`]:[]),
    ...(refresh.runtimeEquivalences?.length?[`The report records ${refresh.runtimeEquivalences.length} separately checked runtime equivalence ${refresh.runtimeEquivalences.length===1?"step":"steps"} through ${refresh.runtimeEquivalences.at(-1).toFingerprint}. Those changes did not rerun the searches above; their arguments and validation are retained in the downloaded report.`]:[])];
}
const releaseStopLabel=kind=>({"pending-frontier":"Pending positions at the search limit","ply-limit":"Move limit reached",
  "non-state-queen-liberated":"Non-state queen liberated","first-non-state-queen-move":"Non-state queen moved","black-king-captured":"Black king captured",
  "unsupported-white-continuation":"No supported White continuation","component-context-required":"Continuation needs adjoining components",
  "release-planning-limit":"White planning budget reached",
  "authored-white-choice-required":"WHITE input choices awaiting selection",
  "external-black-turn-required":"A Black move outside this fixture is required"}[kind]??words(kind));
export function deviationStatusLabel(status,contextExpected=false) {
  if(status==="context-required"&&contextExpected)return "Context required · expected (no main-line stop)";
  return {failure:"Counterexample",defended:"Capture response",endpoint:"First non-state queen moved",contained:"Contained",continued:"Continuation explored",deferred:"Deferred until state-queen arrival",inconclusive:"Inconclusive","context-required":"Context required",
    "bounded-no-counterexample":"Bounded pass",bounded:"Bounded pass","choice-required":"WHITE input choice required",
    "unsupported-policy":"Unsupported White continuation"}[status]??words(status??"Unclassified");
}

const expectedContextEntry=entry=>entry?.item.status==="context-required"&&(entry.item.contextExpected??entry.template.contextExpected)===true;
const authoredChoiceEntry=entry=>entry?.item.kind==="authored-white-choice-required";
const registerResultLabel=(template,item)=>registerQueenCertificateNote(template,item)?"Criteria discharged by structure":item?.kind==="author-horizon-safe"?"Safe at half-move 26":item?.kind==="irrelevant-exterior-continuation"?"No relevant component effect":item?.kind==="radius-pruned-continuation"?"Trusted radius exclusion":["bounded","bounded-no-counterexample"].includes(item?.status??template.status)?(item&&template.searchComplete===false?"Bounded branch in the declared model":"Closed within contact / radius 15 / horizon 26"):deviationStatusLabel(item?.status??template.status);
const liberationLabel="Non-state queen liberated";
const releaseSuccessRule="A release succeeds when an original non-state White queen moves or gains a move from blockade. Capturing the Black king also closes the branch.";
function releaseCounts(endpoints,liberated,kings=0){
  const moved=endpoints-liberated;
  const outcomes=[`${moved.toLocaleString()} first non-state queen ${moved===1?"move":"moves"}`,`${liberated.toLocaleString()} ${liberated===1?"liberation":"liberations"} before a queen move`];
  if(kings)outcomes.push(`${kings.toLocaleString()} ${kings===1?"capture":"captures"} of the Black king`);
  return new Intl.ListFormat("en").format(outcomes);
}
const entryStatusLabel=entry=>entry.item.kind==="non-state-queen-liberated"?liberationLabel:
  entry.item.kind==="black-king-captured"?"Black king captured":
  entry.registerQueenAudit?registerResultLabel(entry.template,entry.item):authoredChoiceEntry(entry)?"WHITE input choice required":deviationStatusLabel(entry.item.status,expectedContextEntry(entry));
const regionLayers=new WeakMap();
const displayRegions=new WeakMap();
const registerDisplayRegions=new WeakMap();
function reviewRegions(template,registerQueenAudit=false){
  if(registerQueenAudit&&registerQueenHasNoInterior(template)){
    if(!registerDisplayRegions.has(template)){const regions=template.regions??{};registerDisplayRegions.set(template,{...regions,interior:[],interiorAreas:[],runs:{...regions.runs,interior:[]}});}
    return registerDisplayRegions.get(template);
  }
  const currentOverlay = template?.source==="state_blocks/black_input_gate.txt" ||
    /^transitions\/transition_entrance_[lr]_with_white_input\.txt$/.test(template?.source);
  if(!currentOverlay)return template?.regions;
  if(!displayRegions.has(template))displayRegions.set(template,deviationRegions(exposedViewTemplate(template)));
  return displayRegions.get(template);
}
export function deviationRegionLayers(entry) {
  const regions=reviewRegions(entry?.template,entry?.registerQueenAudit)??{};
  if(regionLayers.has(regions))return regionLayers.get(regions);
  const layers=[...(entry?.registerQueenAudit&&registerQueenHasNoInterior(entry.template)?[]:interiorAreaLayers(regions)),...[
    {id:"entranceCorridors",label:"Entrance rays / squares",color:"#3998e977"},
    {id:"allowedTransit",label:"Allowed transit",color:"#3bb98577"},
  ].map(layer=>{
    const name={entranceCorridors:"corridors",allowedTransit:"transit"}[layer.id]??layer.id;
    return {...layer,runs:regions.runs?.[name],squares:regions[layer.id]};
  })];
  regionLayers.set(regions,layers);return layers;
}

export function deviationEntries(report) {
  report=decodeAuditReport(report);
  if(!([DEVIATION_AUDIT_FORMAT,"minsky-black-deviation-audit/v2"].includes(report?.format)||isRegisterQueenAudit(report)) || !Array.isArray(report.templates))
    throw new Error("This file is not a supported Black deviation review report.");
  let ordinal=0;
  return report.templates.flatMap((template,index)=>{
    const cases=template.cases??[];
    if(!cases.length&&isRegisterQueenAudit(report))return [{key:`${index}:register-summary`,ordinal:++ordinal,template,registerQueenAudit:true,componentSummary:true,
      item:{id:"register-queen-component-summary",status:template.status,kind:"register-queen-component-summary",reason:"Read-only register-queen audit summary. No played witness was retained for this component; inspect its recorded status, coverage and search limits.",witness:[]}}];
    if(!cases.length)ordinal++; // Preserve historical example numbers after omitted summaries.
    return cases.map((item,caseIndex)=>({key:`${index}:${caseIndex}`,ordinal:++ordinal,template,item,attackerModel:report.attackerModel,...(isRegisterQueenAudit(report)?{registerQueenAudit:true}:{})}));
  });
}

// New reports count statuses before witness retention. Older reports retain
// exact counts by kind; only map kinds whose meaning is unambiguous. In
// particular a boundary continuation can be either continued or inconclusive.
const historicalOutcomeStatuses={
  "queen-recaptured":"defended","third-queen-recaptured":"defended","local-piece-recaptured":"defended","black-king-captured":"defended",
  "gate-guard-pawn-push":"deferred","existing-gate-guard-push":"deferred",
  "queen-entry-continues":"continued","quiet-local-move":"continued","pawn-blocked":"continued","pawn-continues":"continued",
  "permitted-crossing-entry":"continued","halt-winning-continuation":"continued","uncertain-queen-square":"inconclusive",
  "first-non-state-queen-move":"endpoint","non-state-queen-liberated":"endpoint",
};
export function deviationOutcomeCount(template,status) {
  const coverage=template.coverage??{};
  if(coverage.outcomesByStatus)return coverage.outcomesByStatus[status]??0;
  const field={failure:"failures",deferred:"deferred",endpoint:"endpoints"}[status];
  if(field&&Number.isFinite(coverage[field]))return coverage[field];
  if(coverage.endpoints!==undefined&&status==="inconclusive"&&Number.isFinite(coverage.inconclusive))return coverage.inconclusive;
  const outcomes=coverage.outcomesByKind;
  if(outcomes) {
    if(["continued","inconclusive"].includes(status)&&outcomes["local-piece-boundary-continuation"])return null;
    const known=Object.entries(outcomes).filter(([kind])=>historicalOutcomeStatuses[kind]===status);
    if(known.length)return known.reduce((sum,[,count])=>sum+count,0);
  }
  // Release representatives explicitly carry their full represented frequency.
  const cases=(template.cases??[]).filter(item=>item.status===status&&item.kind!=="missing-state-queen-context");
  if(cases.length&&cases.every(item=>Number.isFinite(item.occurrences)))return cases.reduce((sum,item)=>sum+item.occurrences,0);
  return cases.length?null:0;
}

const filterStatusLabels={failure:"Counterexamples",defended:"Recorded capture responses",endpoint:"First non-state queen moved",
  deferred:"Deferred until state-queen arrival",contained:"Contained",continued:"Continuation explored",inconclusive:"Inconclusive",
  "context-required":"Context required / expected exclusions","bounded-no-counterexample":"Bounded passes",bounded:"Bounded results / criterion certificates",
  "choice-required":"WHITE input choice required","unsupported-policy":"Unsupported White continuation"};
export function deviationFilterOptions(report,entries,filters={}, {pageMode=false}={}) {
  report=decodeAuditReport(report);
  const selected={status:"all",context:"all",template:"all",query:"",...filters};
  const total=(candidateEntries,dimension,value)=>{
    const status=dimension==="status"?value:selected.status;
    if(pageMode)return `${candidateEntries.length.toLocaleString()} ${candidateEntries.length===1?"probe":"probes"} on this page`;
    const context=dimension==="context"?value:selected.context,source=dimension==="template"?value:selected.template;
    const templates=(report?.templates??[]).filter(template=>(context==="all"||(template.context?.kind??"unspecified")===context)
      &&(source==="all"||template.source===source));
    if(isRegisterQueenAudit(report)){
      const sum=name=>templates.reduce((total,template)=>total+(template.coverage?.[name]??0),0).toLocaleString();
      if(status==="all")return `${sum("testedBlackTurns")} tested Black turns`;
      if(status==="failure")return `${sum("failures")} failed branches`;
      if(status==="inconclusive")return `${sum("pendingPositions")} pending positions`;
      if(status==="context-required")return `${sum("spatialContextStops")} exterior context stops`;
      if(status==="bounded")return `${templates.filter(template=>template.status==="bounded").length.toLocaleString()} completed components / ${sum("radiusPrunedContinuations")} trusted-radius exclusions / ${sum("irrelevantQueenContinuations")} contact exclusions / ${sum("horizonSafeContinuations")} horizon-safe continuations / ${sum("terminalKingCaptures")} terminal king captures`;
    }
    const counts=templates.map(template=>status==="all"?template.coverage?.blackMoves:deviationOutcomeCount(template,status));
    if(!counts.length)return "0";
    if(counts.some(count=>!Number.isFinite(count)))return "total not recorded";
    const sum=counts.reduce((sum,value)=>sum+value,0),count=sum.toLocaleString();
    const contexts=status==="context-required"?templates.filter(template=>template.cases?.some(item=>item.kind==="missing-state-queen-context")).length:0;
    if(contexts)return `${sum?`${count} outcomes + `:""}${contexts.toLocaleString()} component context ${contexts===1?"record":"records"}`;
    return `${count} ${status==="all"?"tested Black moves":status==="inconclusive"?"unresolved stops":"outcomes"}`;
  };
  const build=(dimension,allLabel,getValue,label)=>{
    const matching=filterDeviationEntries(entries,{...selected,[dimension]:"all"});
    const values=[...new Set(matching.map(getValue))];
    if(dimension==="status")values.sort((a,b)=>{
      const order=Object.keys(filterStatusLabels),ai=order.indexOf(a),bi=order.indexOf(b);
      return (ai<0?order.length:ai)-(bi<0?order.length:bi)||a.localeCompare(b);
    });
    else if(dimension==="context")values.sort();
    return [[reviewOptionLabel(allLabel,total(matching,dimension,"all")),"all"],...values.map(value=>{
      const candidates=matching.filter(entry=>getValue(entry)===value);
      return [reviewOptionLabel(label(value),total(candidates,dimension,value)),value];
    })];
  };
  return {
    status:build("status","All results",entry=>entry.item.status,value=>{
      if(report?.auditKind==="white-queen-release"&&value==="endpoint")return "Non-state queen moved or liberated";
      if(report?.auditKind==="white-queen-release"&&value==="defended")return "Black king captured";
      return filterStatusLabels[value]??deviationStatusLabel(value);
    }),
    context:build("context","All contexts",entry=>entry.template.context?.kind??"unspecified",words),
    template:build("template","All components",entry=>entry.template.source,componentLabel),
  };
}

export function filterDeviationEntries(entries,{status="all",context="all",template="all",query=""}={}) {
  const needle=query.trim().toLowerCase();
  return entries.filter(entry=>(status==="all" || entry.item.status===status)
    && (context==="all" || (entry.template.context?.kind??"unspecified")===context)
    && (template==="all" || entry.template.source===template)
    && (!needle || [entry.template.source,componentLabel(entry.template.source),entry.item.id,entry.item.arrangementId,entry.item.kind,entry.item.reason,
      ...(entry.item.criticalPawn?[criticalPawnExplanation(entry.item.criticalPawn,entry.template)]:[])]
      .some(value=>String(value??"").toLowerCase().includes(needle))));
}

function counterexampleStopExplanation(coverage,{aggregate=false,unit="phase"}={}) {
  if(!coverage?.counterexampleStops)return "";
  const count=value=>Number(value??0).toLocaleString(),stops=coverage.counterexampleStops;
  return (aggregate?`${count(stops)} ${unit}${stops===1?"":"s"} stopped after confirmed counterexamples. `:"This phase stopped after a confirmed counterexample. ")+
    `${count(coverage.retiredPositionsAfterCounterexample)} queued positions were retired without examination; `+
    `${count(coverage.knownRepliesAfterCounterexample)} already enumerated Black replies remain untested. `+
    "Reply counts for unopened positions are not included. The all-replies claim is settled as a failure; retired work is neither a pass nor a tested outcome. A zero pending count does not establish a complete search. ";
}

export function releasePhaseExplanation(entry) {
  const coverage=entry?.template.coverage?.arrangementCoverage?.find(row=>(row.id??row.arrangementId)===entry.item.arrangementId);
  if(!coverage)return "";
  const settlement=counterexampleStopExplanation(coverage);
  if(coverage.endpoints===undefined)return settlement;
  const count=value=>Number(value??0).toLocaleString();
  const kings=coverage.outcomesByKind?.["black-king-captured"]??0;
  const closed=coverage.unresolved===0&&coverage.failures===0&&!coverage.pendingPositions&&(coverage.endpoints>0||kings>0);
  return `This phase recorded ${releaseCounts(coverage.endpoints,coverage.outcomesByKind?.["non-state-queen-liberated"]??0,kings)}. `+
    `${count(coverage.blackMoves)} Black replies examined; ${count(coverage.failures)} recorded counterexamples; `+
    `${count(coverage.unresolved??coverage.inconclusive)} unresolved search stops. `+
    (coverage.rootRepliesTotal!==undefined?`Immediate Black replies tested: ${count(coverage.rootRepliesTested)} of ${count(coverage.rootRepliesTotal)}. `:"")+
    (entry.item.kind==="pending-frontier"
      ?"This record marks where further Black replies remain unexamined. Its short witness does not mean White cannot continue. "
      :"")+
    (authoredChoiceEntry(entry)?"This position awaits the player's continue-or-repeat choice; increasing a search budget does not choose the WHITE input. ":"")+
    (coverage.truncations?.length?`Reached limits: ${coverage.truncations.map(words).join(", ")}. `:"")+
    settlement+(closed?"Every branch reached a successful endpoint within the recorded scope.":"");
}

function legalWitnessMove(board,move) {
  const {from,to,piece,captured}=move,dx=to[0]-from[0],dy=to[1]-from[1],ax=Math.abs(dx),ay=Math.abs(dy);
  if(!ax && !ay)return false;
  if(piece.startsWith("pawns"))return dy===(piece.endsWith("W")?1:-1) && ax===(captured?1:0);
  if(piece.startsWith("knights"))return ax*ay===2;
  if(piece.startsWith("kings"))return Math.max(ax,ay)===1;
  const diagonal=ax===ay && ax>0,straight=(dx===0)!==(dy===0);
  if(!((piece.startsWith("queens") && (diagonal || straight))
    || (piece.startsWith("bishops") && diagonal) || (piece.startsWith("rooks") && straight)))return false;
  const direction=[Math.sign(dx),Math.sign(dy)],length=Math.max(ax,ay);
  for(const at of board.keys()) {
    const [x,y]=point(at),offset=[x-from[0],y-from[1]];
    const distance=direction[0]?offset[0]*direction[0]:offset[1]*direction[1];
    if(distance>0 && distance<length && offset.every((value,i)=>value===distance*direction[i]))return false;
  }
  return true;
}

// Replay retained evidence without altering its JSON. Waits and later exterior
// deployments are displayed as explicit model assumptions, not ordinary moves.
export function deviationReplay(entry,step=0) {
  const {template,item}=entry,board=new Map(),moves=item.witness??[];
  const context=item.contextId?template.contexts?.find(context=>context.id===item.contextId):null;
  if(item.contextId&&!context)throw new Error(`Missing adjoining context ${item.contextId} in the review fixture.`);
  const place=(at,piece)=>{
    if(!square(at) || !Object.hasOwn(pieceSources,piece))throw new Error("Invalid piece in the review fixture.");
    board.set(key(at),piece);
  };
  for(const [x,y,piece] of item.pieces??context?.pieces??template.pieces??[])place([x,y],piece);
  for(const [at,piece] of item.setup??[]) {
    const coordinate=point(at);if(!square(coordinate))throw new Error("Invalid arrangement square in the review fixture.");
    if(piece===null)board.delete(key(coordinate));else place(coordinate,piece);
  }
  for(const attacker of item.attackers??[]) {
    if(Array.isArray(attacker))place(attacker.slice(0,2),attacker[2]??"queensB");
    else place(attacker.position??attacker.from,attacker.piece??"queensB");
  }
  const stationaryPawns=new Set();
  for(const part of context?.parts?.length?context.parts:[{source:template.source,offset:[0,0]}])
    for(const rule of whiteGuardianExceptions)if(rule.source===part.source&&rule.role==="stationary-pawn"&&rule.piece==="pawnsW") {
      const at=key(rule.origin.map((n,i)=>n+part.offset[i]));if(board.get(at)==="pawnsW")stationaryPawns.add(at);
    }
  if(!Number.isInteger(step) || step<0 || step>moves.length)throw new Error("Invalid witness step.");
  for(let index=0;index<step;index++) {
    const move=moves[index];
    if(move.kind==="wait") {
      if(move.side!=="W")throw new Error(`Witness step ${index+1} has an unsupported waiting assumption.`);
      continue;
    }
    if(move.pass||move.kind==="pass") {
      if((move.side!=="B"&&!(entry.registerQueenAudit&&move.side==="W"))||move.pass!==true||move.kind!=="pass"||move.from||move.to||move.captured||(entry.registerQueenAudit&&move.piece))
        throw new Error(`Witness step ${index+1} has an invalid abstract Black pass.`);
      continue;
    }
    if(!square(move.from) || !square(move.to))throw new Error(`Witness step ${index+1} has invalid coordinates.`);
    const from=key(move.from),to=key(move.to);
    if(move.deploy) {
      if(move.side!=="B" || move.piece!=="queensB" || (board.has(from) && (entry.registerQueenAudit||board.get(from)!==move.piece)))
        throw new Error(`Witness step ${index+1} has an invalid exterior deployment.`);
      place(move.from,move.piece);
    }
    if(board.get(from)!==move.piece || !move.piece?.endsWith(move.side))
      throw new Error(`Witness step ${index+1} does not match its moving piece.`);
    const captured=board.get(to)??null;
    if(captured!==(move.captured??null) || captured?.endsWith(move.side))
      throw new Error(`Witness step ${index+1} does not match its capture.`);
    if(!legalWitnessMove(board,move))throw new Error(`Witness step ${index+1} is not a legal local move.`);
    const stationary=stationaryPawns.delete(from);stationaryPawns.delete(to);if(stationary)stationaryPawns.add(to);
    board.delete(from);board.set(to,move.piece);
  }
  return {board,step,moves,context,stationaryPawns,move:step?moves[step-1]:null,next:moves[step]??null};
}

export function deviationMoveText(move) {
  if(move.kind==="wait")return `White wait (model assumption): ${move.reason??"No interference with the local search."}`;
  if(move.pass&&move.side==="B")return "Black pass (abstract move elsewhere): "+(move.reason??"A move in a different component or interior; the local board is unchanged.");
  if(move.pass&&move.side==="W")return "White pass (abstract move elsewhere): "+(move.reason??"No local White move is supplied by this audit; the local board is unchanged.");
  const actor=words(move.piece.replace(/[WB]$/,"")),side=move.side==="W"?"White":"Black";
  return `${side} ${actor}: (${move.from}) ${move.captured?"captures on":"→"} (${move.to})`
    +(move.reserveAdmission?" · conditional reserve admission; legal local move":move.deploy?" · exterior deployment (model assumption)":"")
    +(move.role?` · ${words(move.role)}`:"");
}

export function deviationPendingReplies(entry) {
  if(Array.isArray(entry.item.pendingBlackReplies))return entry.item.pendingBlackReplies;
  if(entry.registerQueenAudit)return []; // Its move eligibility belongs to its own audit model.
  const cursor=entry.item.pendingBlackReplyCursor;if(!cursor)return [];
  if(!Number.isSafeInteger(cursor.offset)||!Number.isSafeInteger(cursor.total)||cursor.offset<0||cursor.total<cursor.offset)
    throw new Error("The saved pending-reply cursor is invalid.");
  const bounds=entry.item.bounds??entry.template.bounds;if(!bounds)throw new Error("Pending replies require the saved fixture bounds.");
  const history=entry.item.witness??[];
  const {board,context}=deviationReplay(entry,history.length),localOnly=hasLocalAuditAttackerModel(entry.item.attackerModel??entry.template.attackerModel??entry.attackerModel);
  const protectedQueenOrigins=localOnly?localAuditSetup(entry.item.pieces??context?.pieces??entry.template.pieces??[]).protectedQueenOrigins:[];
  const moves=scopedBlackReplies(board,bounds,{scope:entry.item.interiorScope??null,history,allowBlackPass:entry.item.allowBlackPass===true,registerQueens:!localOnly,protectedQueenOrigins});
  if(moves.length!==cursor.total)throw new Error("The saved pending-reply count does not match the replayed board.");
  return moves.slice(cursor.offset);
}

export function setupBlackDeviationReview({document:doc=globalThis.document,
  fetchReport=async(url,{signal}={})=>{const response=await fetch(url,{cache:"no-cache",signal});
    if(!response.ok)throw new Error(`Could not load the review (${response.status}).`);return response.json();},
  loadImages=true,pageClient=createDeviationPageClient(),search=doc.defaultView?.location?.search??"",analyzeExposed=analyzeExposedSquares}={}) {
  const $=id=>doc.getElementById(id),canvas=$("deviation-board"),ctx=canvas.getContext("2d",{alpha:false});
  const images=new Map(),window=doc.defaultView??globalThis;
  let initialLink=new URLSearchParams(search);
  if(Object.hasOwn(auditReports,initialLink.get("report")))$("deviation-audit").value=initialLink.get("report");
  let report=null,entries=[],visible=[],selected=null,replay=null,pendingReply=null,step=0,loadId=0,reportRequest=null;
  const replayTimer = new ReplayTimer(750, playing => {
    $("deviation-play").textContent = playing ? "Pause witness" : "Play witness";
  });
  let followupRequest=null,followupPromise=null;
  let savedEntries=[],pageMode=false,pageTicket=0,pageBusy=false,pageHasNext=false;
  const recordPageSize=100;let recordPageStart=0;
  let camera={x:0,y:0,scale:18},viewWidth=800,viewHeight=600,drag=null,tween=null,renderFrame=null,disposed=false,hover=null;
  let viewLeft=0,viewTop=0;
  let drawnBoard=null,boardPieces=[];
  let exposureView=null,exposureBoard=null,autoFrame=true;
  const restrictions=createCaptureRestrictionInspector({document:doc,prefix:"deviation",onChange:draw,onLocate:at=>{
    autoFrame=false;camera={x:at[0]+.5,y:at[1]+.5,scale:Math.max(18,camera.scale)};draw();
  }});
  function prepareExposure(){
    if(!replay||!selected)return;
    if(exposureBoard!==replay.board){exposureBoard=replay.board;exposureView=analyzeExposedView(exposedViewTemplate(selected.template),{board:replay.board,regions:reviewRegions(selected.template,selected.registerQueenAudit),history:replay.moves.slice(0,replay.step)},analyzeExposed);}
    $("deviation-exposed-note").textContent=exposedSquareNote(exposureView)+" The remaining defender count follows the displayed position. Saved witnesses use the criteria recorded in the report.";
  }
  const make=(tag,text)=>{const element=doc.createElement(tag);element.textContent=text;return element;};
  async function showJzFollowup(){
    const panel=$("deviation-jz-followup");
    if(disposed||panel.hidden||!panel.open)return;
    const ticket=loadId,summary=$("deviation-jz-summary");
    summary.textContent="Loading the stronger JZ searches…";
    if(!followupPromise){
      followupRequest=new AbortController();
      followupPromise=fetchReport("./data/black-deviation-local-followup.json",{signal:followupRequest.signal}).then(raw=>{
        const followup=decodeAuditReport(raw);
        if(followup.format!=="minsky-local-black-deviation-followup/v1"||!Array.isArray(followup.inventory))
          throw new Error("This file has no local followup inventory.");
        return followup;
      });
    }
    const request=followupPromise;
    try{
      const followup=await request;
      if(disposed||ticket!==loadId||panel.hidden||!panel.open)return;
      if(followup.whitePolicyVersion!==WHITE_CAPTURE_POLICY_VERSION||followup.whitePolicyVersion!==report.whitePolicyVersion||
        !hasCurrentBlackComponentCriteria(followup.invariants)||!followup.runtimeFingerprint||
        followup.runtimeFingerprint!==report.provenance?.runtimeFingerprint||followup.baseline?.fullReportSha256!==report.publication?.originalReportHash){
        summary.textContent="The central JZ confinement results need regeneration for this policy and ordinary confinement collection.";
        $("deviation-jz-rows").replaceChildren();$("deviation-jz-table").hidden=true;return;
      }
      const rows=followup.inventory.filter(row=>row.source==="state_blocks/jz.txt");
      const closed=rows.filter(row=>row.localStatus==="bounded-no-counterexample"&&!row.remaining).length;
      const failed=rows.filter(row=>row.localStatus==="failure").length;
      const open=rows.length-closed-failed,total=rows.reduce((sum,row)=>sum+(row.testedBlackTurns??0),0).toLocaleString();
      summary.textContent=`White policy v${followup.whitePolicyVersion}. Of ${rows.length} JZ variants, ${closed} closed within the tested model, ${failed} failed and ${open} ${open===1?"remains":"remain"} open. These searches checked ${total} Black turns. Confinement checks continue after a White queen gains mobility.`;
      if(followup.runtimeValidation?.description)summary.textContent+=" "+followup.runtimeValidation.description;
      const template=report.templates.find(component=>component.source==="state_blocks/jz.txt");
      $("deviation-jz-rows").replaceChildren(...rows.map(row=>{
        const heading=make("th",`${words(row.originalArrangementId)} · ${interiorScopeLabel({areaId:row.interiorAreaId},template?.regions)}`);heading.setAttribute("scope","row");
        const status=row.localStatus==="bounded-no-counterexample"&&!row.remaining?"Closed":row.localStatus==="failure"?"Failure":"Open";
        const tr=make("tr","");tr.append(heading,make("td",status),make("td",row.testedBlackTurns?.toLocaleString()??"—"),make("td",row.pendingPositions?.toLocaleString()??"—"));
        return tr;
      }));
      $("deviation-jz-table").hidden=!rows.length;
    }catch(error){
      if(request===followupPromise)followupPromise=null;
      if(!disposed&&ticket===loadId&&!panel.hidden)summary.textContent=`The stronger JZ results could not be loaded. Close and reopen this section to retry. ${error.message}`;
    }
  }
  function stop() {replayTimer.stop();}
  function clearAnimation() {tween=null;}
  function fillList(element,values) {element.replaceChildren(...values.map(value=>make("li",description(value))));}
  function fillDefinitions(element,values) {
    element.replaceChildren(...Object.entries(values??{}).flatMap(([label,value])=>[make("dt",words(label)),make("dd",description(value))]));
  }
  function options(element,items,value="all") {
    element.replaceChildren(...items.map(([label,id])=>{const option=make("option",label);option.value=id;return option;}));
    element.value=value;
  }
  function fixtureBounds() {
    const b=selected?.item.bounds??selected?.template.bounds;
    const bounds={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};
    const include=([x,y])=>{bounds.minX=Math.min(bounds.minX,x);bounds.maxX=Math.max(bounds.maxX,x);
      bounds.minY=Math.min(bounds.minY,y);bounds.maxY=Math.max(bounds.maxY,y);};
    for(const at of replay?.board.keys()??[])include(point(at));
    for(const move of replay?.moves??[])if(move.from && move.to){include(move.from);include(move.to);}
    if(b){include([b.minX,b.minY]);include([b.maxX,b.maxY]);}
    return Number.isFinite(bounds.minX)?bounds:{minX:-10,maxX:10,minY:-10,maxY:10};
  }
  function focus() {
    autoFrame=true;
    const rect=canvas.getBoundingClientRect?.();
    if(rect){viewWidth=Math.max(1,rect.width||800);viewHeight=Math.max(1,rect.height||600);}
    const bounds=fixtureBounds();
    if($("deviation-view").value==="whole") {
      camera={x:(bounds.minX+bounds.maxX+1)/2,y:(bounds.minY+bounds.maxY+1)/2,
        scale:Math.max(.4,Math.min(viewWidth/(bounds.maxX-bounds.minX+5),viewHeight/(bounds.maxY-bounds.minY+5)))};
    } else {
      const target=visibleLiberation()?.from??replay?.move?.to??replay?.next?.to??selected?.item.survivor
        ??[(bounds.minX+bounds.maxX)/2,(bounds.minY+bounds.maxY)/2];
      camera={x:target[0]+.5,y:target[1]+.5,scale:Math.max(8,Math.min(viewWidth,viewHeight)/27)};
    }
  }
  const screen=([x,y])=>[viewWidth/2+(x-camera.x)*camera.scale,viewHeight/2+(camera.y-y-1)*camera.scale];
  const coordinate=(x,y)=>[Math.floor(camera.x+(x-viewWidth/2)/camera.scale),Math.floor(camera.y-(y-viewHeight/2)/camera.scale)];
  function draw() {
    if(!ctx||disposed)return;
    if(!window.requestAnimationFrame){paint();return;}
    if(renderFrame!==null)return;
    renderFrame=window.requestAnimationFrame(()=>{renderFrame=null;if(!disposed)paint();});
  }
  function visibleLiberation(){
    return replay && step===replay.moves.length && selected?.item.kind==="non-state-queen-liberated"?selected.item.liberation:null;
  }
  function paint() {
    const rect=canvas.getBoundingClientRect?.()??{width:canvas.width,height:canvas.height};
    viewWidth=Math.max(1,rect.width||800);viewHeight=Math.max(1,rect.height||600);
    viewLeft=rect.left??0;viewTop=rect.top??0;
    const ratio=Math.min(window.devicePixelRatio??1,2);
    if(canvas.width!==Math.round(viewWidth*ratio) || canvas.height!==Math.round(viewHeight*ratio)) {
      canvas.width=Math.round(viewWidth*ratio);canvas.height=Math.round(viewHeight*ratio);
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle="#262421";ctx.fillRect(0,0,viewWidth,viewHeight);
    if(hover) {
      const at=coordinate(hover.x-(rect.left??0),hover.y-(rect.top??0));
      const display=reviewRegions(selected?.template,selected?.registerQueenAudit),region=display?.bounds?classifyDeviationSquare(display,at):null;
      const area=interiorAreaLabelAt(display,at);
      const exposure=$("deviation-exposed").checked?exposedSquareLabel(exposureView,at):"";
      $("deviation-coordinate").textContent=`Local square (${at})${area?` · ${area}`:region?` · ${region}`:""}${replay?.stationaryPawns.has(key(at))?" · ordinary captures excluded; king captures and safe exposed defense allowed":""}${exposure?` · ${exposure}`:""}`;
      const restriction=restrictions.labelAt(at);if(restriction)$("deviation-coordinate").textContent+=' · '+restriction;
    }
    $("deviation-stationary-legend").hidden=!replay?.stationaryPawns.size;
    if(!replay) {ctx.fillStyle="#d6cfc4";ctx.font="15px sans-serif";ctx.fillText("No local fixture selected.",24,40);return;}
    if(camera.scale>=4&&!paintCheckerboard(doc,ctx,{width:viewWidth,height:viewHeight,scale:camera.scale,origin:screen([0,0]),light:"#e5cfaa",dark:"#a67e5c"})) {
      const bottom=coordinate(0,viewHeight),top=coordinate(viewWidth,0);
      for(let x=bottom[0];x<=top[0];x++)for(let y=bottom[1];y<=top[1];y++) {
        const [sx,sy]=screen([x,y]);ctx.fillStyle=(x+y)%2?"#a67e5c":"#e5cfaa";ctx.fillRect(sx,sy,camera.scale+.4,camera.scale+.4);
      }
    }
    const bottom=coordinate(0,viewHeight),top=coordinate(viewWidth,0);
    const visibleBounds={minX:bottom[0],minY:bottom[1],maxX:top[0],maxY:top[1]};
    if($("deviation-regions").checked)for(const layer of deviationRegionLayers(selected)) {
      ctx.fillStyle=layer.color;
      forEachVisibleRegionRun(layer,visibleBounds,(y,left,right)=>{
        const [x,sy]=screen([left,y]);ctx.fillRect(x,sy,(right-left+1)*camera.scale,camera.scale);
      });
    }
    if($("deviation-regions").checked) {
      const regions=reviewRegions(selected.template,selected.registerQueenAudit),local=regions?.bounds;
      const bottom=coordinate(0,viewHeight),top=coordinate(viewWidth,0);
      ctx.fillStyle="#3998e977";
      for(const ray of regions?.entryRays??[]) {
        if(ray.x<bottom[0]||ray.x>top[0])continue;
        // The finite masks already draw the part inside the component. Extend
        // only the exterior part of each semi-infinite ray into this viewport.
        const low=ray.direction>0?Math.max(bottom[1],ray.y,(local?.maxY??ray.y)+1):bottom[1];
        const high=ray.direction<0?Math.min(top[1],ray.y,(local?.minY??ray.y)-1):top[1];
        if(low>high)continue;
        const [x,y]=screen([ray.x,high]);ctx.fillRect(x,y,camera.scale,(high-low+1)*camera.scale);
      }
      ctx.strokeStyle="#c4a6e7";ctx.lineWidth=2;
      for(const at of regions?.specialEntrances??[]) {
        const [x,y]=screen(at);if(x+camera.scale<0||y+camera.scale<0||x>viewWidth||y>viewHeight)continue;
        ctx.strokeRect(x+1,y+1,camera.scale-2,camera.scale-2);
      }
    }
    if($("deviation-exposed").checked)paintExposedSquares(ctx,exposureView,visibleBounds,screen,camera.scale);
    const move=replay.move;
    if(move?.from && move?.to)for(const at of [move.from,move.to]) {
      const [x,y]=screen(at);ctx.fillStyle="#f4c74599";ctx.fillRect(x,y,camera.scale,camera.scale);
    }
    const drawPiece=(at,piece)=>{
      const [x,y]=screen(at),scale=camera.scale;
      if(x+scale<0 || y+scale<0 || x>viewWidth || y>viewHeight)return;
      const stationary=replay.stationaryPawns.has(key(at));
      if(stationary){ctx.fillStyle="#f478b655";ctx.fillRect(x,y,scale,scale);}
      const img=images.get(piece);
      if(img?.complete && img.naturalWidth)ctx.drawImage(img,x,y,scale,scale);
      else {ctx.fillStyle=piece.endsWith("W")?"#fff":"#111";ctx.strokeStyle=piece.endsWith("W")?"#222":"#ddd";
        ctx.lineWidth=Math.min(1,scale/10);ctx.fillRect(x+scale*.2,y+scale*.2,scale*.6,scale*.6);ctx.strokeRect(x+scale*.2,y+scale*.2,scale*.6,scale*.6);}
      if(stationary){ctx.strokeStyle="#f478b6";ctx.lineWidth=Math.min(3,Math.max(1,scale*.08));ctx.strokeRect(x+scale*.06,y+scale*.06,scale*.88,scale*.88);}
    };
    const progress=tween?Math.min(1,((window.performance?.now()??Date.now())-tween.start)/260):1;
    if(drawnBoard!==replay.board){drawnBoard=replay.board;boardPieces=[...replay.board].map(([at,piece])=>[point(at),piece,at]);}
    const animatedTarget=tween?key(tween.move.to):null;
    for(const [at,piece,atKey] of boardPieces)if(atKey!==animatedTarget)drawPiece(at,piece);
    if(tween) {
      const eased=1-(1-progress)**3;
      drawPiece(tween.move.from.map((value,i)=>value+(tween.move.to[i]-value)*eased),tween.move.piece);
      if(progress<1&&window.requestAnimationFrame)draw();else tween=null;
    }
    if(move?.from && move?.to) {
      const a=screen(move.from).map(value=>value+camera.scale/2),b=screen(move.to).map(value=>value+camera.scale/2);
      ctx.strokeStyle="#dd7614";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
    }
    const survivor=selected.item.survivor;
    if(survivor && step===replay.moves.length && replay.board.get(key(survivor))?.endsWith("B")) {
      const [x,y]=screen(survivor),scale=camera.scale;ctx.strokeStyle="#e677ff";ctx.lineWidth=3;
      ctx.beginPath();ctx.arc(x+scale/2,y+scale/2,scale*.47,0,Math.PI*2);ctx.stroke();
    }
    restrictions.paint(ctx,visibleBounds,screen,camera.scale);
    const liberation=visibleLiberation();
    if(liberation){
      const scale=camera.scale;
      ctx.lineWidth=3;ctx.strokeStyle="#23b7bc";
      for(const square of [liberation.from,liberation.to]){
        const [x,y]=screen(square);ctx.strokeRect(x+scale*.1,y+scale*.1,scale*.8,scale*.8);
      }
    }
  }
  function controls() {
    const length=replay?.moves.length??0;
    $("deviation-first").disabled=!replay || step===0;
    $("deviation-back").disabled=!replay || step===0;
    $("deviation-next").disabled=!replay || step>=length;
    $("deviation-play").disabled=!replay || !length;
    $("deviation-play").textContent=replayTimer.playing?"Pause witness":"Play witness";
  }
  function showStep(next,{animate=false}={}) {
    if(!selected)return;
    clearAnimation();
    try {
      const entry=pendingReply?{...selected,item:{...selected.item,witness:[...(selected.item.witness??[]),pendingReply]}}:selected;
      replay=deviationReplay(entry,next);step=next;
      const pawn=entry.item.criticalPawn,scopeNote=$("deviation-release-scope");
      scopeNote.hidden=report?.auditKind!=="white-queen-release"||!entry.item.arrangementId;
      if(!scopeNote.hidden)scopeNote.textContent=entry.item.releaseArea==="no-interior"?"This component has no interiors. All local Black actors and passes are eligible."
        :entry.item.releaseArea==="unrestricted"?"All local Black actors are eligible throughout this search."
        :pawn&&step>=pawn.ply
        ?criticalPawnExplanation(pawn,selected.template)
        :"Before the state queen’s first Black pawn capture, the audit considers all local Black actors and passes.";
      // Release reports can store joined geometry directly on the arrangement.
      const geometry=replay.context??selected.template.arrangements?.find(a=>a.id===selected.item.arrangementId)?.context;
      restrictions.setGeometry(exposedViewTemplate(selected.template),geometry);
      if($("deviation-exposed").checked)prepareExposure();
      $("deviation-step").classList.remove("deviation-error");
      $("deviation-step").textContent=`Step ${step} of ${replay.moves.length}. `+(replay.move?deviationMoveText(replay.move):
        replay.moves.length?"Starting local arrangement and supplied exterior attackers.":authoredChoiceEntry(selected)
          ?"This saved position awaits your WHITE-input choice. Neither option has been played.":expectedContextEntry(selected)
          ?"No standalone release sequence is expected here: the state queen has no main-line stop in this component."
          :selected.registerQueenAudit&&registerQueenCertificateNote(selected.template,selected.item)?"No moves were enumerated. Inspect the original-position criterion certificate; this is not an exhausted attack graph."
          :"No move sequence was retained. Inspect the finding and its coverage limits.");
      const liberation=visibleLiberation();
      $("deviation-liberation").hidden=!liberation;
      if(liberation){
        if(!replay.moves.length)$("deviation-step").textContent="Step 0 of 0. The starting arrangement opens this queen’s blockade.";
        $("deviation-liberation").textContent=`The original White queen on (${liberation.from}) can now ${liberation.captured?"capture on":"move to"} (${liberation.to}). Teal outlines mark the queen and this possible destination. The recorded position keeps the queen on (${liberation.from}).`;
      }
      if(pendingReply && step===replay.moves.length)$("deviation-step").textContent+=" Untested reply preview: this move is legal in the saved position, but its White continuation has not been evaluated.";
      if(authoredChoiceEntry(selected)&&replay.moves.length&&step===replay.moves.length)$("deviation-step").textContent+=" The next White move awaits your continue-or-repeat choice.";
      for(const [index,button] of [...$("deviation-history").querySelectorAll("button")].entries())
        button.setAttribute("aria-current",index+1===step?"step":"false");
      focus();
      if(animate && replay.move?.from && window.requestAnimationFrame)
        tween={move:replay.move,start:window.performance?.now()??Date.now()};
      controls();draw();
    } catch(error) {
      stop();clearAnimation();replay=null;restrictions.setGeometry(null);$("deviation-liberation").hidden=true;$("deviation-release-scope").hidden=true;controls();draw();
      $("deviation-step").textContent=`The retained witness cannot be replayed: ${error.message}`;
      $("deviation-step").classList.add("deviation-error");
    }
  }
  function select(id) {
    stop();selected=visible.find(entry=>entry.key===id)??null;replay=null;pendingReply=null;step=0;clearAnimation();
    restrictions.setGeometry(null);$("deviation-liberation").hidden=true;$("deviation-release-scope").hidden=true;
    const recordIndex=visible.indexOf(selected);
    recordPageStart=Math.floor(Math.max(0,recordIndex)/recordPageSize)*recordPageSize;
    options($("deviation-case"),visible.slice(recordPageStart,recordPageStart+recordPageSize).map((entry,index)=>[
      reviewOptionLabel(`${entryStatusLabel(entry)} #${entry.ordinal??recordPageStart+index+1} · ${entry.item.arrangementId??entry.item.id} · ${words(entry.item.kind??"record")} · ${componentName(entry.template.source)}`,`${(entry.item.witness??[]).length} plies`),entry.key]),selected?.key??"");
    $("deviation-record-page").textContent=visible.length?`Records ${recordPageStart+1}–${Math.min(visible.length,recordPageStart+recordPageSize)} of ${visible.length.toLocaleString()} matching records. Every page is already in the loaded report.`:"";
    $("deviation-record-back").disabled=recordIndex<=0;
    $("deviation-record-next").disabled=recordIndex<0 || recordIndex>=visible.length-1;
    $("deviation-record-page-back").disabled=recordPageStart===0;
    $("deviation-record-page-next").disabled=recordPageStart+recordPageSize>=visible.length;
    if(!selected) {
      exposureView=null;exposureBoard=null;$("deviation-exposed-note").textContent="";
      $("deviation-step").classList.remove("deviation-error");
      $("deviation-title").textContent="No matching record";$("deviation-source").textContent="";
      $("deviation-result").textContent="";$("deviation-reason").textContent="Try another filter or search.";
      $("deviation-regions-note").textContent="";$("deviation-region-legend").hidden=true;
      for(const id of ["deviation-assumptions","deviation-coverage","deviation-history"])$(id).replaceChildren();
      $("deviation-candidate-plan").hidden=true;$("deviation-candidate-sequence").replaceChildren();
      $("deviation-phase-result").hidden=true;$("deviation-phase-endpoint").hidden=true;
      $("deviation-phase-interiors").hidden=true;
      $("deviation-frequency").hidden=true;
      $("deviation-represented-reasons").hidden=true;$("deviation-reason-counts").replaceChildren();
      $("deviation-rejected").hidden=true;$("deviation-safety-obstacles").replaceChildren();
      $("deviation-authored-choice").hidden=true;$("deviation-authored-choices").replaceChildren();
      $("deviation-pending-replies").hidden=true;$("deviation-pending-move").replaceChildren();
      $("deviation-step").textContent="No matching review record.";controls();draw();return;
    }
    const {template,item}=selected;
    const arrangement=template.arrangements?.find(a=>a.id===item.arrangementId),candidate=arrangement?.candidateWhiteSequence??[];
    $("deviation-candidate-plan").hidden=!candidate.length;
    $("deviation-candidate-note").textContent=(arrangement?.candidateWhitePlan?.endpoint
      ?"These are White's candidate moves to the first non-state queen move. "
      :"This is a supported prefix only; a complete route to the first non-state queen move is unresolved. ")+
      "Intervening Black moves are unspecified and may change the continuation. Use the board witness for the actual tested alternating sequence.";
    $("deviation-candidate-sequence").replaceChildren(...candidate.map(move=>make("li",deviationMoveText(move))));
    const contextExpected=expectedContextEntry(selected),authoredChoice=authoredChoiceEntry(selected);
    $("deviation-title").textContent=authoredChoice?"WHITE input: choose continue or repeat":contextExpected?"Expected exclusion: no main-line state-queen stop":words(item.kind??item.id??"Review record");
    $("deviation-source").textContent=`${componentLabel(template.source)} · ${item.arrangementId??"component context"} · ${selected.componentSummary?"Read-only component summary":`Record ${item.id??selected.key}`}`;
    $("deviation-result").textContent=entryStatusLabel(selected);$("deviation-result").dataset.status=authoredChoice?"choice-required":contextExpected?"context-expected":item.status??"";
    $("deviation-reason").textContent=(selected.registerQueenAudit?registerQueenCertificateNote(template,item)??registerQueenLimitReason(item):null)??item.reason??(selected.registerQueenAudit?(item.analysis?.reason??item.analysis?.violations?.map(violation=>violation.reason).filter(Boolean).join(" ")??"The recorded status and limits apply to this finite register-queen audit."):"No finding text was supplied.");
    const exit=item.analysis?.context;
    if(item.kind==="component-context-required"&&!item.criticalPawn&&exit?.stateQueen?.join()==="4,14"&&
        exit.lines?.some(line=>line==="fifty-gate"||line==="fifty-start")){
      $("deviation-reason").textContent="Black defended the Figure 27 fork. The state queen on (4,14) follows the pipe into the attached instruction before capturing a critical pawn. In Simple INC she reaches INC State Top. The receiving state depends on the machine.";
    }
    $("deviation-authored-choice").hidden=!authoredChoice;
    fillList($("deviation-authored-choices"),authoredChoice?(item.choices??item.analysis?.choices??[]).map(move=>{
      const branch=move.branch==="continue"?"Continue to the next state":move.branch==="repeat"?"Repeat this WHITE state":words(move.branch??"Choice");
      return `${branch}: ${deviationMoveText({...move,side:"W"})}${move.label?`. ${move.label}`:""}`;
    }):[]);
    const guardianDiagnostic=guardianRejectionDiagnostic(item,deviationMoveText);
    const rejected=item.analysis?.guardianRejection?.rejectedCandidate??item.analysis?.rejectedCandidate??(item.proposedMovePlayed===false?item.proposedMove:null);
    const violations=item.analysis?.violations??[],stage=item.analysis?.stage??"";
    $("deviation-rejected").hidden=!rejected&&!violations.length;
    $("deviation-rejected-move").textContent=rejected?`Rejected candidate, not played: ${deviationMoveText({...rejected,side:"W"})}. These checks explain this refusal; they do not rule out every other White strategy.`:
      violations.length?(stage==="setup-invariants"||stage==="setup"||item.analysis?.setup===true
        ?"Construction rule violation in the initial setup. The board starts from this setup."
        :stage==="black-response-invariants"||stage==="after-black"
          ?"Construction rule violation after the recorded Black move. The witness stops at that move, before White responds."
          :"Construction rule or safety violation in the recorded position. The witness shows the actual moves played."):"";
    if(!rejected&&violations.some(violation=>violation.kind==="black-piece-reached-component-boundary")
      &&violations.every(violation=>violation.requiresAdjoiningGeometry))
      $("deviation-rejected-move").textContent="The recorded local edge arrival requires adjoining geometry to verify its path. This record is a context obligation, not a confirmed counterexample.";
    if(guardianDiagnostic)$("deviation-rejected-move").textContent=guardianDiagnostic.note;
    fillList($("deviation-safety-obstacles"),guardianDiagnostic?.obstacles??violations.map(releaseSafetyObstacle));
    const registerDiagnostic=selected.registerQueenAudit?registerQueenDiagnostic(item):null;
    if(registerDiagnostic){$("deviation-rejected").hidden=false;$("deviation-rejected-move").textContent=registerDiagnostic.note;fillList($("deviation-safety-obstacles"),registerDiagnostic.obstacles);}
    $("deviation-frequency").hidden=!(item.occurrences>1);
    $("deviation-frequency").textContent=item.occurrences
      ?`Representative of ${item.occurrences.toLocaleString()} recorded outcomes of this kind in this phase${item.releaseArea?` (${releaseInteriorLabel(item.releaseArea,template)})`:""}. Only this example's move sequence is shown.`:"";
    const representedReasons=Object.entries(item.reasonCounts??{});
    $("deviation-represented-reasons").hidden=!(item.occurrences>1&&representedReasons.length);
    fillList($("deviation-reason-counts"),representedReasons.map(([reason,count])=>`${count.toLocaleString()}: ${reason}`));
    const phaseExplanation=releasePhaseExplanation(selected);
    $("deviation-phase-result").textContent=phaseExplanation;$("deviation-phase-result").hidden=!phaseExplanation;
    const successful=record=>record.status==="endpoint"||record.kind==="black-king-captured";
    function endpointForPhase(phaseId) {
      const button=$("deviation-phase-endpoint");
      const endpoint=entries.find(entry=>entry.template===template && entry.item.arrangementId===phaseId && successful(entry.item));
      button.hidden=!endpoint || (phaseId===item.arrangementId && successful(item));
      button.onclick=()=>{
        if(!endpoint)return;
        $("deviation-status-filter").value="all";$("deviation-search").value="";
        filter();select(endpoint.key);showStep(endpoint.item.witness?.length??0);
      };
    }
    if(phaseExplanation)endpointForPhase(item.arrangementId);
    else $("deviation-phase-endpoint").hidden=true;
    let pendingMoves=[],pendingError=null;
    try {pendingMoves=deviationPendingReplies(selected);}catch(error){pendingError=error.message;}
    $("deviation-pending-replies").hidden=!pendingMoves.length&&!pendingError;
    $("deviation-pending-preview").disabled=!pendingMoves.length;
    options($("deviation-pending-move"),pendingMoves.map((move,index)=>[deviationMoveText(move),String(index)]),"0");
    $("deviation-pending-note").textContent=pendingError?`Pending replies cannot be reconstructed: ${pendingError}`:
      `All ${pendingMoves.length.toLocaleString()} legal, unexamined Black replies at this pending position are listed. Previewing a move does not run a search or establish a White response.`;
    $("deviation-pending-move").onchange=()=>{stop();pendingReply=null;showStep((item.witness??[]).length);};
    $("deviation-pending-preview").onclick=()=>{
      const move=pendingMoves[Number($("deviation-pending-move").value)];if(!move)return;
      stop();pendingReply={...move,role:"untested-reply"};showStep((item.witness??[]).length+1);
    };
    $("deviation-region-legend").hidden=!$("deviation-regions").checked || !template.regions;
    renderRegionLegend(doc,$("deviation-region-legend"),[...deviationRegionLayers(selected),{label:"Reported survivor",color:"#e677ff",swatchClass:"deviation-survivor"}]);
    $("deviation-regions-note").textContent=template.regions
      ? `Region method: ${template.regions.method??"unspecified"}. ${template.regions.definition??template.regions.caveat??"Inspect the geometric classification before interpreting an entry finding."}`
        +(item.survivor?` Reported survivor: (${item.survivor}), marked at the end of the witness.`:"")
      : "This record does not provide an interior or corridor mask.";
    if(selected.registerQueenAudit&&registerQueenHasNoInterior(template))$("deviation-regions-note").textContent="This pipe crossing has no interior and no original Black non-pawns. The interior-entry and non-pawn-liberation checks have no targets here. Originally immobile pawn moves and bottom-edge arrivals remain checked.";
    if(item.interiorScope&&report.auditKind!=="white-queen-release")$("deviation-regions-note").textContent+=` Analysis scope: ${interiorScopeLabel(item.interiorScope,template.regions)}. Black actors assigned to other interiors cannot initiate moves in this projection; White still acts on the full board and may capture or alter those pieces. An abstract Black pass represents a move elsewhere. ${hasLocalAuditAttackerModel(item.attackerModel??template.attackerModel??report.attackerModel)?"Register queens and deployments are absent; original trapped construction queens and unassigned local actors keep their obligations.":"Register queens and unassigned Black actors remain active in this historical model."} The colored partition is a tested separation condition; separate projections do not certify arbitrary interleavings of White wall changes across interiors.`;
    const notes=template.context?.notes;
    const assumptions=[...evidenceRefreshNotes(report,template.source),...(item.assumptions??[]),...(Array.isArray(notes)?notes:notes?[notes]:[])];
    if(selected.registerQueenAudit)assumptions.push(registerQueenScopeNote,registerQueenRelevanceNote(report,template),"Several criteria may fail in the same position. Failure-kind occurrences can overlap; do not add them as extra failed branches. Pending positions and already enumerated untested replies are also different counts.",...Object.entries(template.scope??{}).map(([name,value])=>`${words(name)}: ${description(value)}`));
    if(historicalPolicy(report))assumptions.unshift(historicalPolicyNote(report));
    if(item.contextId) {
      const joined=template.contexts?.find(context=>context.id===item.contextId);
      assumptions.push(joined?`Joined boundary geometry: ${joined.parts.map(part=>`${part.source} at (${part.offset})`).join("; ")}`
        :`Missing adjoining context ${item.contextId}; this witness cannot be replayed.`);
    }
    assumptions.push(...(template.regions?.uncertainties??[]));
    if(contextExpected)assumptions.push("The state queen has no main-line stop in this component, so this standalone release review intentionally excludes it. This is neither a failed continuation nor a release pass. Arbitrary interior setups and continuations arriving from another component still need their actual context.");
    else if(template.context?.required)assumptions.push("Adjoining context is required; this isolated fixture does not settle the full component.");
    if(item.manuscriptException)assumptions.push(`Manuscript exception: ${item.manuscriptException}`);
    if(item.alternativeWhiteCapture) {
      const capture=item.alternativeWhiteCapture;
      assumptions.push(`The review also found an alternative legal White capture by ${words(capture.piece)} from (${capture.from}). This capture differs from the recorded guardian response.`);
    }
    if(item.policyDependent)assumptions.push("This finding depends on the chosen guardian policy; it does not show that every White defense fails.");
    if(item.witness?.some(move=>move.deploy))assumptions.push("Later Black queens may be deployed on named exterior squares. Global reachability of these squares is an assumption.");
    if(item.witness?.some(move=>move.kind==="wait"))assumptions.push("Recorded White waits represent noninterference outside the local model; they are not asserted to be legal pass moves.");
    if(item.witness?.some(move=>move.pass&&move.side==="B"))assumptions.push("An abstract Black pass represents a move in a different component or interior. It leaves this local board unchanged and is not a legal chess pass.");
    if(item.witness?.some(move=>move.pass&&move.side==="W"))assumptions.push("An abstract White pass represents a move elsewhere when no local response is supplied. It leaves this board unchanged and is not a legal chess pass.");
    fillList($("deviation-assumptions"),assumptions.length?assumptions:["No additional record-specific assumptions were supplied; the review's global scope still applies."]);
    const {arrangementCoverage=template.arrangementCoverage,...coverage}=template.coverage??{};
    const selectedCoverage=arrangementCoverage?.find(record=>record.id===item.arrangementId||record.arrangementId===item.arrangementId);
    const phases=(arrangementCoverage??[]).filter(phase=>phase.byReleaseInterior);
    $("deviation-phase-interiors").hidden=!phases.length;
    if(phases.length){
      const picker=$("deviation-release-phase");
      options(picker,phases.map(phase=>{
        const arrangement=template.arrangements?.find(a=>a.id===phase.id);
        return [arrangement?.label?reviewOptionLabel(arrangement.label,phase.id):phase.id,phase.id];
      }),selectedCoverage?.id??phases[0].id);
      picker.disabled=phases.length===1;
      const inspectPhase=()=>{
        const phase=phases.find(row=>row.id===picker.value);
        endpointForPhase(phase.id);
        const reuse=report.collectionRuntime?.verifiedReuse;
        const limits=phase.effectiveOptions;
        const limitNote=[limits?.maxEdges,limits?.maxNodes,limits?.maxPlies].every(Number.isFinite)
          ?` Limits of ${limits.maxEdges.toLocaleString()} Black replies, ${limits.maxNodes.toLocaleString()} expanded positions and ${limits.maxPlies} half-moves.`:"";
        const measurement=Object.entries(reuse?.measurements??{}).find(([,components])=>components[template.source]?.[phase.id]);
        const origin=measurement?` Verified equivalent through these recorded limits. Measured on runtime ${measurement[0]}. Original result SHA-256 ${measurement[1][template.source][phase.id]}.`:
          reuse?.phases[template.source]?.includes(phase.id)?" Verified equivalent through these recorded limits.":reuse?" Collected on the recorded collection runtime.":"";
        $("deviation-inspected-phase").textContent=`${phase.id} · ${releaseCounts(phase.endpoints??0,phase.outcomesByKind?.["non-state-queen-liberated"]??0,phase.outcomesByKind?.["black-king-captured"])}. ${(phase.failures??0).toLocaleString()} counterexamples and ${(phase.unresolved??0).toLocaleString()} unresolved stops.${limitNote}${origin}`;
        fillList($("deviation-phase-interior-counts"),Object.entries(phase.byReleaseInterior).map(([area,counts])=>{
          const outcomes=Object.entries(counts.outcomesByKind??{}).map(([kind,total])=>reviewOptionLabel(releaseStopLabel(kind),total.toLocaleString()));
          return `${releaseInteriorLabel(area,template)} · ${counts.blackMoves.toLocaleString()} Black ${counts.blackMoves===1?"reply":"replies"}, including ${counts.abstractBlackPasses.toLocaleString()} ${counts.abstractBlackPasses===1?"pass":"passes"}.`+
            (outcomes.length?" "+outcomes.join(" · "):"");
        }));
      };
      picker.onchange=inspectPhase;inspectPhase();
    }
    fillDefinitions($("deviation-coverage"),{[selected.registerQueenAudit?"registerQueenComponentResult":"localComponentResult"]:selected.registerQueenAudit?registerResultLabel(template):deviationStatusLabel(template.status,template.contextExpected===true),...coverage,
      ...(selected.registerQueenAudit&&template.analysisMethod?{analysisMethod:template.analysisMethod,graphExhausted:template.graphExhausted,
        searchCompleteWithinDeclaredModel:template.searchComplete,
        ...(template.relevance?{relevanceScope:registerQueenRelevanceNote(report,template)}:{})}:{}),
      ...(selected.registerQueenAudit?{originalActorInventory:template.rootActors,outcomeKindCounts:template.kindCounts,
        ...(Array.isArray(template.violationInventory)?{failedActorInventory:template.violationInventory.length?template.violationInventory.map(record=>
          `${words(record.kind)}: ${record.piece?`Black ${String(record.piece).replace(/sB$/,"")}`:"actor"}${record.origin?` at recorded origin (${record.origin})`:"; origin not recorded"}, ${record.occurrences.toLocaleString()} violation occurrences`).join("; "):"No actor-specific criterion violations were recorded.",
          failureCounting:"Failed branches and individual criterion violations are different totals. One failed branch can violate several criteria or affect several actors. This inventory includes every recorded violation; retained witnesses are representative examples."}:{} )}:{}),
      ...(coverage.setupInventory?{initialSetupChecks:setupInventoryExplanation(coverage.setupInventory)}:{}),
      ...(selectedCoverage?{selectedArrangementCoverage:selectedCoverage}:{}),
      ...(template.effectiveOptions??template.options?{searchSettings:template.effectiveOptions??template.options}:{}),
      ...(template.continuation?.checkpoints?{savedContinuations:template.continuation.checkpoints.map(({arrangementId,continuationEdges,pendingStates,droppedStates})=>
        `${arrangementId}: ${continuationEdges} continuation probes, ${pendingStates} pending states, ${droppedStates} omitted states`)}:{})});
    $("deviation-history").replaceChildren(...(item.witness??[]).map((move,index)=>{
      const li=make("li",""),button=make("button",deviationMoveText(move));button.type="button";
      button.onclick=()=>{stop();showStep(index+1);};li.append(button);return li;
    }));
    showStep(0);
  }
  function filter() {
    const filters={status:$("deviation-status-filter").value,context:$("deviation-context-filter").value,
      template:$("deviation-template-filter").value,query:$("deviation-search").value};
    let menus=deviationFilterOptions(report,entries,filters,{pageMode});
    for(const name of Object.keys(menus))if(!menus[name].some(([,value])=>value===filters[name]))filters[name]="all";
    menus=deviationFilterOptions(report,entries,filters,{pageMode});
    for(const [name,items] of Object.entries(menus)) {
      const value=items.some(([,value])=>value===filters[name])?filters[name]:"all";
      options($("deviation-"+name+"-filter"),items,value);
    }
    visible=filterDeviationEntries(entries,{status:$("deviation-status-filter").value,context:$("deviation-context-filter").value,
      template:$("deviation-template-filter").value,query:$("deviation-search").value});
    const id=visible.find(entry=>entry.key===selected?.key)?.key??visible[0]?.key??"";
    $("deviation-count").textContent=pageMode
      ?`${visible.length} of ${entries.length} probes in this generated page. These include nonterminal moves; component coverage still determines what remains open.`
      :`${visible.length} of ${entries.length} ${entries.some(entry=>entry.componentSummary)?`review entries (retained records and read-only component summaries)`:"retained records"} from ${(report?.summary?.testedBlackTurns??report?.summary?.blackMoves)?.toLocaleString()??"many"} tested Black ${isRegisterQueenAudit(report)?"turns":"moves"}. `+
        (report?.auditKind==="white-queen-release"
          ?(report.retention?.allUnresolved&&report.retention?.allPendingPositions
            ?"All recorded unresolved stops and pending positions are available; successful endpoint witnesses are grouped. Untested replies are listed on each pending position. "
            :"This report shows representative examples. The counters include every tested branch and pending position recorded by the search; the displayed examples are a smaller selection. ")+
            releaseSuccessRule
          :isRegisterQueenAudit(report)?"These are representative register-queen witnesses, not the complete search history. Exact per-component counts and limits remain available below.":"These are representative witnesses, not the complete search history. Use Browse tested scenarios for individual probes.")+
        " Dropdown totals cover the selected components and contexts before the text search; options without examples are omitted.";
    select(id);
  }
  function canGenerateProbes() {
    return report && $("deviation-audit").value!=="extended" && report.auditKind!=="white-queen-release" && !isRegisterQueenAudit(report) && !historicalPolicy(report);
  }
  function pageControls() {
    const noPaging=!canGenerateProbes();
    $("deviation-explorer").hidden=Boolean(noPaging);
    $("deviation-probe-load").disabled=!report || pageBusy || noPaging;$("deviation-probe-cancel").disabled=!pageBusy;
    $("deviation-probe-back").disabled=noPaging || pageBusy || Number($("deviation-probe-offset").value)<=1;
    $("deviation-probe-next").disabled=noPaging || pageBusy || !pageHasNext;
    $("deviation-retained").disabled=!report;
    for(const id of ["deviation-probe-component","deviation-probe-arrangement","deviation-probe-offset"])$(id).disabled=!report;
  }
  function cancelPage() {pageTicket++;pageClient.cancel();pageBusy=false;pageControls();}
  function arrangementOptions() {
    cancelPage();pageHasNext=false;$("deviation-probe-offset").value="1";
    const template=report?.templates.find(item=>item.source===$("deviation-probe-component").value);
    const coverageById=new Map((template?.coverage?.arrangementCoverage??template?.arrangementCoverage??[]).map(row=>[row.id??row.arrangementId,row]));
    const sampledIds=new Set(template?.cases?.map(record=>record.arrangementId));
    const arrangements=(template?.arrangements??[]).filter(item=>coverageById.has(item.id)||sampledIds.has(item.id));
    options($("deviation-probe-arrangement"),[[reviewOptionLabel("All arrangements",Number.isFinite(template?.coverage?.blackMoves)?`${template.coverage.blackMoves.toLocaleString()} tested Black moves`:null),"all"],...arrangements.map(item=>{
      const coverage=coverageById.get(item.id);
      const count=coverage?.blackMoves??(coverage&&["initialCandidatesTested","initialLocalMovesTested","continuationEdges"].every(key=>Number.isFinite(coverage[key]))
        ?coverage.initialCandidatesTested+coverage.initialLocalMovesTested+coverage.continuationEdges:null);
      return [reviewOptionLabel(interiorArrangementLabel(item,template.regions),count!==null&&count!==undefined?`${count.toLocaleString()} tested Black moves`:null),item.id];
    })]);
    pageControls();
  }
  async function loadPage(offset=Number($("deviation-probe-offset").value)-1) {
    if(!canGenerateProbes())return;
    if(!Number.isSafeInteger(offset) || offset<0) {$("deviation-probe-status").textContent="Enter a positive whole probe number.";return;}
    cancelPage();const ticket=pageTicket;pageBusy=true;pageControls();
    const source=$("deviation-probe-component").value,arrangement=$("deviation-probe-arrangement").value;
    const component=report.templates.find(template=>template.source===source);
    $("deviation-probe-offset").value=String(offset+1);$("deviation-probe-status").textContent="Starting background search…";
    try {
      const result=await pageClient.request({source,arrangements:component?.arrangements,contexts:component?.contexts,
        options:{...report.options,...component?.effectiveOptions,probeOffset:offset,probeLimit:50},
        ...(arrangement!=="all"?{arrangementFilter:arrangement}:{})},message=>{if(ticket===pageTicket)$("deviation-probe-status").textContent=message;});
      if(ticket!==pageTicket || result.cancelled)return;
      entries=(result.probes??[]).map((item,index)=>({key:`probe:${offset+index}`,template:result,item}));pageMode=true;
      // A full page may be the last exact page; the next request resolves that
      // boundary without inventing an uncomputed total.
      pageHasNext=entries.length===50;
      $("deviation-probe-status").textContent=entries.length
        ?`Showing probes ${offset+1}–${offset+entries.length}. This is a page of the bounded search, not all possible play.`
        :"No probes at this offset within the selected search. Try an earlier number or another arrangement.";
      for(const id of ["deviation-status-filter","deviation-context-filter","deviation-template-filter"])$(id).value="all";
      $("deviation-search").value="";filter();
    } catch(error) {if(ticket===pageTicket)$("deviation-probe-status").textContent=`Could not generate this page: ${error.message}`;}
    finally {if(ticket===pageTicket){pageBusy=false;pageControls();}}
  }
  async function load() {
    cancelPage();pageMode=false;pageHasNext=false;
    $("deviation-jz-followup").hidden=true;$("deviation-jz-followup").open=false;
    $("deviation-jz-table").hidden=true;$("deviation-jz-rows").replaceChildren();
    reportRequest?.abort();reportRequest=new AbortController();
    const url=auditReports[$("deviation-audit").value]??auditReports.standard;
    report=null;entries=[];savedEntries=[];visible=[];select("");
    for(const id of ["deviation-status-filter","deviation-context-filter","deviation-template-filter"])$(id).value="all";
    $("deviation-search").value="";$("deviation-count").textContent="";
    $("deviation-unresolved").hidden=true;$("deviation-unresolved").replaceChildren();
    $("deviation-policy-note").hidden=true;$("deviation-policy-note").textContent="";

    $("deviation-setup-inventory").hidden=true;$("deviation-setup-inventory").textContent="";
    $("deviation-case").replaceChildren();$("deviation-options").replaceChildren();$("deviation-scope").replaceChildren();
    options($("deviation-status-filter"),[["All results","all"]]);
    options($("deviation-context-filter"),[["All contexts","all"]]);options($("deviation-template-filter"),[["All components","all"]]);
    options($("deviation-probe-component"),[],"");arrangementOptions();
    $("deviation-probe-status").textContent="Choose a component to inspect its tested moves.";
    $("deviation-download").href=url;$("deviation-download").hidden=true;pageControls();
    const ticket=++loadId;stop();$("deviation-summary").textContent="Loading review…";
    $("deviation-summary").classList.remove("deviation-error");
    try {
      const next=decodeAuditReport(await fetchReport(url,{signal:reportRequest.signal}));if(ticket!==loadId)return;
      const nextEntries=deviationEntries(next);report=next;entries=nextEntries;savedEntries=nextEntries;
      $("deviation-jz-followup").hidden=url!==auditReports.standard||!report.templates.some(row=>row.source==="state_blocks/jz.txt");
      $("deviation-local-model-note").hidden=isRegisterQueenAudit(report);$("deviation-local-rules-note").hidden=isRegisterQueenAudit(report);
      $("deviation-register-note").hidden=!isRegisterQueenAudit(report);$("deviation-register-note").textContent=isRegisterQueenAudit(report)?registerQueenEvidenceNote(report)+registerQueenRelevanceNote(report)+registerQueenScopeNote:"";
      $("deviation-policy-note").hidden=!historicalPolicy(report);
      $("deviation-policy-note").textContent=historicalPolicy(report)?historicalPolicyNote(report):"";
      const setupNote=setupInventoryExplanation(report.summary);
      $("deviation-setup-inventory").hidden=!setupNote;$("deviation-setup-inventory").textContent=setupNote;
      $("deviation-deferred-note").textContent=isRegisterQueenAudit(report)?"The witness contains the actual checked queen and pawn moves examined by this separate audit, including checked prefixes whose later continuation is excluded. A newly available non-pawn move is a diagnostic, not a played step.":report.auditKind==="white-queen-release"
        ?`The first Black pawn captured by the White state queen determines the release interior. After that capture, Black may pass or move a piece originally in that interior. White plays on the full board, and confinement checks still cover every original actor. ${releaseSuccessRule}`
        :"Designated gate-guard pawn pushes are deferred until the state queen arrives; they require no immediate White response in this review.";
      $("deviation-download").hidden=false;
      const cases=report.templates.flatMap(template=>(template.cases??[]).filter(item=>!expectedContextEntry({template,item})));
      const componentCount=status=>report.templates.filter(template=>template.status===status).length;
      const outcomeCount=kind=>report.templates.reduce((sum,row)=>sum+(row.coverage?.outcomesByKind?.[kind]??0),0);
      const expectedContexts=report.templates.filter(template=>template.status==="context-required"&&template.contextExpected===true).length;
      const retainedCounts=[["failure","counterexamples"],["defended",report.auditKind==="white-queen-release"?"Black king captures":"capture responses"],["endpoint","queen moves or liberations"],["contained","contained"],
        ["continued","continuations"],["deferred","deferred until state-queen arrival"],["inconclusive","inconclusive"],
        ["context-required","requiring context"],["choice-required","WHITE input choices"],["unsupported-policy","unsupported White continuations"],
        ["bounded-no-counterexample","bounded passes"]]
        .map(([status,label])=>[cases.filter(item=>item.status===status).length,label]).filter(([count])=>count)
        .map(([count,label])=>`${count} ${label}`).join(" · ");
      $("deviation-summary").textContent=(historicalPolicy(report)?(Number.isInteger(report.whitePolicyVersion)?`Historical policy v${report.whitePolicyVersion} results. `:"Historical invariant results. "):"")+`${report.templates.length} components · ${report.summary?.blackMoves?.toLocaleString()??"many"} tested Black moves. `+
        `Local component outcomes: ${componentCount("failure")} failure · ${componentCount("inconclusive")} inconclusive · `+
        `${componentCount("context-required")-expectedContexts} require context`+
        (expectedContexts?` · ${expectedContexts} expected exclusions (no main-line stop)`:"")+` · ${componentCount("bounded-no-counterexample")} bounded passes`+
        (componentCount("unsupported-policy")?` · ${componentCount("unsupported-policy")} unsupported White continuations`:"")+
        (componentCount("choice-required")?` · ${componentCount("choice-required")} WHITE input choices`:"")+". "+
        (report.auditKind==="white-queen-release" && report.summary?.endpoints!==undefined
          ?`Tested local outcomes: ${releaseCounts(report.summary.endpoints,outcomeCount("non-state-queen-liberated"),outcomeCount("black-king-captured"))} · ${(report.summary.failures??0).toLocaleString()} recorded counterexamples. `:"")+
        (report.auditKind!=="white-queen-release"&&report.summary?.failures!==undefined
          ?`Recorded local failure outcomes: ${report.summary.failures.toLocaleString()}`+
            (report.summary.setupFailures?`, including ${report.summary.setupFailures.toLocaleString()} invalid initial ${report.summary.setupFailures===1?"setup":"setups"} checked before any Black move`:"")+". ":"")+
        `Retained witnesses: ${cases.length}${retainedCounts?` — ${retainedCounts}`:""}. `+
        ((()=>{const count=report.templates.filter(template=>!template.cases?.length).length+entries.filter(entry=>expectedContextEntry(entry)).length;
          return count?`${count} additional component ${count===1?"summary has":"summaries have"} no witness.`:"";})());
      if(isRegisterQueenAudit(report))$("deviation-summary").textContent=registerQueenSummary(report);
      const retirement=Object.fromEntries(["counterexampleStops","retiredPositionsAfterCounterexample","knownRepliesAfterCounterexample"].map(field=>
        [field,report.summary?.[field]??report.templates.reduce((n,template)=>n+(template.coverage?.[field]??0),0)]));
      const retirementNote=counterexampleStopExplanation(retirement,{aggregate:true,unit:report.auditKind==="white-queen-release"?"phase":"arrangement"});
      if(retirementNote)$("deviation-summary").textContent+=" "+retirementNote;
      const unresolved=Object.entries(report.summary?.unresolvedByKind??{});
      if(report.auditKind==="white-queen-release" && unresolved.length){
        const summary=report.summary;
        $("deviation-summary").textContent+=(summary.pendingPositions!==undefined
          ?` Search limits left ${summary.pendingPositions.toLocaleString()} pending positions across ${summary.truncatedPhases.toLocaleString()} phases. ${summary.unresolvedBranchStops.toLocaleString()} other encountered continuations stopped for the reasons below. These counts are not distinct bugs. `
          :` ${(summary.unresolved??summary.inconclusive).toLocaleString()} unresolved search stops; these are not distinct bugs or positions. `)+
          (report.retention?.allUnresolved&&report.retention?.allPendingPositions?"Every recorded unresolved stop and pending frontier position is available below.":"Representative examples are shown below, with their full outcome counts.");
        fillList($("deviation-unresolved"),unresolved.map(([kind,count])=>`${releaseStopLabel(kind)}: ${count.toLocaleString()}`));
        $("deviation-unresolved").hidden=false;
      }
      fillDefinitions($("deviation-options"),{...(report.options??{}),...(report.generatedAt?{generatedAt:report.generatedAt}:{})});
      fillList($("deviation-scope"),[
        ...compactPublicationNote(report),
        ...(isRegisterQueenAudit(report)?[registerQueenScopeNote,...Object.entries(report.model??{}).map(([name,value])=>`${words(name)}: ${description(value)}`)]:[]),
        ...evidenceRefreshNotes(report),...(Array.isArray(report.scope)?report.scope:Object.entries(report.scope??{}).map(([name,value])=>`${words(name)}: ${description(value)}`))]);
      const menus=deviationFilterOptions(report,entries);
      for(const [name,items] of Object.entries(menus))options($("deviation-"+name+"-filter"),items);
      const probeTemplates=report.templates.filter(template=>template.cases?.length || template.coverage?.blackMoves>0);
      options($("deviation-probe-component"),probeTemplates.map(template=>[
        reviewOptionLabel(componentLabel(template.source),Number.isFinite(template.coverage?.blackMoves)?`${template.coverage.blackMoves.toLocaleString()} tested Black moves`:null),template.source]),probeTemplates[0]?.source??"");
      arrangementOptions();
      const linkedCase=initialLink?.get("case");
      if(initialLink) {
        const component=initialLink.get("component"),status=initialLink.get("status");
        if(report.templates.some(template=>template.source===component))$("deviation-template-filter").value=component;
        if(status && filterDeviationEntries(entries,{status}).length)$("deviation-status-filter").value=status;
        initialLink=null;
      }
      filter();
      if(linkedCase){const entry=visible.find(entry=>entry.item.id===linkedCase);if(entry)select(entry.key);}
    } catch(error) {
      if(ticket!==loadId)return;
      $("deviation-summary").textContent=`Review unavailable: ${error.message}`;$("deviation-summary").classList.add("deviation-error");
    }
  }
  function next() {stop();if(replay && step<replay.moves.length)showStep(step+1,{animate:true});}
  function previous() {stop();if(step>0)showStep(step-1);}
  function play() {
    if(replayTimer.playing){stop();return;}
    if(!replay?.moves.length)return;
    if(step===replay.moves.length)showStep(0);
    replayTimer.play(() => {
      if (!replay || step >= replay.moves.length) return false;
      showStep(step+1,{animate:true});
      return replay && step < replay.moves.length;
    });
  }
  for(const id of ["deviation-status-filter","deviation-context-filter","deviation-template-filter"])$(id).onchange=filter;
  $("deviation-search").oninput=filter;$("deviation-case").onchange=()=>select($("deviation-case").value);
  $("deviation-record-back").onclick=()=>{const entry=visible[visible.indexOf(selected)-1];if(entry)select(entry.key);};
  $("deviation-record-next").onclick=()=>{const entry=visible[visible.indexOf(selected)+1];if(entry)select(entry.key);};
  $("deviation-record-page-back").onclick=()=>{const entry=visible[Math.max(0,recordPageStart-recordPageSize)];if(entry)select(entry.key);};
  $("deviation-record-page-next").onclick=()=>{const entry=visible[recordPageStart+recordPageSize];if(entry)select(entry.key);};
  $("deviation-probe-component").onchange=arrangementOptions;
  $("deviation-probe-arrangement").onchange=()=>{cancelPage();pageHasNext=false;$("deviation-probe-offset").value="1";pageControls();};
  $("deviation-probe-load").onclick=()=>loadPage();
  $("deviation-probe-back").onclick=()=>loadPage(Math.max(0,Number($("deviation-probe-offset").value)-51));
  $("deviation-probe-next").onclick=()=>loadPage(Number($("deviation-probe-offset").value)+49);
  $("deviation-probe-cancel").onclick=()=>{cancelPage();$("deviation-probe-status").textContent="Scenario generation cancelled.";};
  $("deviation-retained").onclick=()=>{cancelPage();pageMode=false;entries=savedEntries;filter();};
  $("deviation-jz-followup").ontoggle=showJzFollowup;
  $("deviation-audit").onchange=load;$("deviation-reload").onclick=load;$("deviation-first").onclick=()=>{stop();showStep(0);};
  $("deviation-back").onclick=previous;$("deviation-next").onclick=next;$("deviation-play").onclick=play;
  $("deviation-view").onchange=()=>{focus();draw();};$("deviation-center").onclick=()=>{focus();draw();};
  $("deviation-regions").onchange=()=>{
    $("deviation-region-legend").hidden=!$("deviation-regions").checked || !selected?.template.regions;draw();
  };
  const zoom=(factor,pointer=drag)=>{
    const scale=Math.max(.4,Math.min(90,camera.scale*factor));
    if(scale===camera.scale)return;
    const dx=pointer?pointer.x-viewLeft-viewWidth/2:0,dy=pointer?pointer.y-viewTop-viewHeight/2:0;
    autoFrame=false;Object.assign(camera,zoomBoardCamera(camera,scale,dx,dy));
    if(drag)drag.zoomed=true;
    draw();
  };
  const cameraKeys=event=>boardCameraShortcut(event,{pan:(dx,dy)=>{
    autoFrame=false;camera.x+=dx*80/camera.scale;camera.y+=dy*80/camera.scale;draw();
  },zoom,fit:()=>{$("deviation-view").value="whole";focus();draw();}});
  doc.addEventListener?.("keydown",cameraKeys);
  $("deviation-exposed").onchange=()=>{if($("deviation-exposed").checked)prepareExposure();$("deviation-exposed-note").hidden=!$("deviation-exposed").checked;draw();};
  $("deviation-zoom-in").onclick=()=>zoom(1.3);$("deviation-zoom-out").onclick=()=>zoom(1/1.3);
  canvas.addEventListener("wheel",event=>{event.preventDefault();zoom(Math.exp(-event.deltaY*.001),drag&&Number.isFinite(event.clientX)?{x:event.clientX,y:event.clientY}:drag);},{passive:false});
  canvas.addEventListener("pointerdown",event=>{
    if(drag)return;
    const rect=canvas.getBoundingClientRect();viewLeft=rect.left??0;viewTop=rect.top??0;
    viewWidth=Math.max(1,rect.width||800);viewHeight=Math.max(1,rect.height||600);
    stop();drag={id:event.pointerId,x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,moved:false};canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener("pointermove",event=>{
    if(drag && drag.id===event.pointerId) {
      if(Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)>4)drag.moved=true;
      autoFrame=false;camera.x-=(event.clientX-drag.x)/camera.scale;camera.y+=(event.clientY-drag.y)/camera.scale;
      drag.x=event.clientX;drag.y=event.clientY;
    }
    hover={x:event.clientX,y:event.clientY};draw();
  });
  canvas.addEventListener("pointerup",event=>{if(!drag||drag.id!==event.pointerId)return;const completed=drag;drag=null;if(!completed.moved&&!completed.zoomed){const rect=canvas.getBoundingClientRect();viewWidth=Math.max(1,rect.width||800);viewHeight=Math.max(1,rect.height||600);restrictions.inspect(coordinate(event.clientX-(rect.left??0),event.clientY-(rect.top??0)));}});
  const cancelPointer=event=>{if(drag?.id===event.pointerId)drag=null;};
  canvas.addEventListener("pointercancel",cancelPointer);canvas.addEventListener("lostpointercapture",cancelPointer);
  canvas.addEventListener("keydown",event=>{
    if(event.key==="ArrowRight"){event.preventDefault();next();}
    else if(event.key==="ArrowLeft"){event.preventDefault();previous();}
    else if(event.key===" "){event.preventDefault();play();}
  });
  const resize=()=>{if(autoFrame)focus();draw();};window.addEventListener?.("resize",resize);
  if(loadImages && window.Image)for(const [piece,src] of Object.entries(pieceSources)) {
    const image=new window.Image();image.onload=draw;images.set(piece,image);image.src=src;
  }
  draw();
  return {ready:load(),next,previous,select,stop,reload:load,
    get current(){return selected;},get step(){return step;},get replay(){return replay;},
    destroy(){disposed=true;doc.removeEventListener?.("keydown",cameraKeys);restrictions.destroy();loadId++;reportRequest?.abort();followupRequest?.abort();cancelPage();stop();clearAnimation();if(renderFrame!==null)window.cancelAnimationFrame?.(renderFrame);renderFrame=null;window.removeEventListener?.("resize",resize);}};
}

if(typeof document!=="undefined" && document.getElementById("deviation-board"))setupBlackDeviationReview();
