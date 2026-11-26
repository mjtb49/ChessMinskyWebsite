// Presentation only. The register-queen audit has its own rules and must not
// be interpreted as a local-only deviation report or a replay of its probes.
import {WHITE_CAPTURE_POLICY_VERSION} from "../../strategy/white/white-strategy.js";
export const REGISTER_QUEEN_AUDIT_FORMAT="minsky-register-queen-audit/v1";
export const isRegisterQueenAudit=report=>report?.format===REGISTER_QUEEN_AUDIT_FORMAT&&report.auditKind==="register-queen-combinations"&&report.version===7;
const currentDefenseNote="This report preserves original exposed classifications and the permanent original-unsafe capture ban. Later defender depletion is not a failure. White considers actual available captures and their immediate/next-blocker safety; a shortened hypothetical later chain does not prohibit the first safe capture. Remaining queen resources are tracked explicitly. ";
export function registerQueenEvidenceNote(report={}){
  const saved=report.whitePolicyVersion;
  const provenance=!Number.isInteger(saved)
    ?`This saved collection does not declare its White capture-policy version. Current policy v${WHITE_CAPTURE_POLICY_VERSION} gives king capture priority and checks static blockade squares for other captures. Its overlays do not refresh saved results. `
    :saved<WHITE_CAPTURE_POLICY_VERSION
      ?`Historical collection under White capture policy v${saved}; current policy is v${WHITE_CAPTURE_POLICY_VERSION}. Saved counts and witnesses retain their recorded policy. Current overlays do not refresh these results. `:"";
  const refresh=report.evidenceRefresh?.refreshDescription;
  return provenance+currentDefenseNote+(refresh?refresh+" ":"");
}
export function registerQueenRelevanceNote(report,template=null){
  if(template?.criterionCertificate)return "";
  return "Component-contact / trusted radius-15 / 26-half-move model: queen turns with no component capture, contact or relevant blocker effect are excluded after their actual Black and White plies are checked. The first relevant physical queen turn and checked White response establish the fixed focus. Every later relevant register-queen turn, including an already admitted queen's move, is checked before a distant continuation can be excluded. White capturer origins and affected blocker dependencies remain in the interaction footprint. Eligible pawn moves and passes are not distance-filtered. At half-move 26, a branch whose actual plies all passed is accepted as safe under the author's horizon rule. Contact and radius exclusions and horizon-safe continuations are accepted within this declared model, not unfinished budget work. Closure is scoped to this model, with its recorded queen budget, exterior bounds and arrival assumptions; it is not an unbounded exterior proof. ";
}
export const registerQueenHasNoInterior=template=>/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(template?.source??"")||template?.scope?.pipeCrossingNoInterior===true;
export const registerQueenScopeNote="Separate register-queen combination audit. Queens enter from a finite exterior ring by legal local moves; their prior arrival at those reserve-admission squares is a conditional assumption, not a proof of global access. Subsequent queen moves and moves of originally immobile Black pawns are examined. Black actors that were already mobile in the original component stay fixed. Any register queen entering an actual component interior fails immediately, before White can recapture it. The four pipe crossings have no interiors or original Black non-pawns; their pawn checks remain. Any originally immobile Black non-pawn gaining a legal move fails, including the HALT rook; the diagnostic move is not added to the played witness. An activated pawn reaching the bottom edge also fails. Under current policy, a legal White capture of Black's king ends the game before geometric checks of that terminal White board; earlier Black-ply failures remain failures. Saved witnesses retain their recorded capture policy. Queen budgets, the exterior halo and search limits bound this inventory; it does not establish all possible exterior approaches or replace the separate local-piece reports.";
export const registerQueenLimitReason=record=>record?.kind==="author-horizon-safe"
  ?"Every actual ply through half-move 26 passed the immediate criteria. The author accepts this branch as safe at that horizon; later play was not enumerated. This is a scoped safe result, not an unfinished move-depth budget."
  :record?.kind==="irrelevant-exterior-continuation"
  ?"The recorded Black queen turn and White response were played and checked. This turn has no actual component contact, capture or relevant pawn/queen blocker effect, so its continuation is excluded by the author's component-contact model. No additional move was played; arbitrary exterior maneuvers are outside this model."
  :record?.kind==="radius-pruned-continuation"
  ?"The recorded Black queen turn and White response were played and checked. Further continuation was excluded by the trusted radius-15 rule. This is an accepted reduction within the declared model, not a failed defense or a pending budget position. It does not establish an unbounded exterior claim."
  :({
  "edge-budget":"The allowed number of tested Black replies was reached. Some continuations remain unexamined; this is not a failed defense or a proof of safety.",
  "node-budget":"The allowed number of expanded positions was reached. Pending positions still have unexamined Black replies; this is not a failed defense or a proof of safety.",
  "finite-exterior-boundary":"The recorded move reaches the limit of the supplied finite exterior. Its continuation needs additional geometry and remains untested; no exterior safety claim follows."
}[record?.kind]??null);
export function registerQueenCertificateNote(template,record){
  const certificate=record?.analysis?.certificate??template?.criterionCertificate;
  if(certificate?.kind==="pawn-distance-beyond-horizon")
    return `Original-position pawn-distance certificate. The ${certificate.eligibleOriginalPawns} eligible Black pawns need at least ${certificate.earliestPossibleBlackTurn} Black turns to reach rank ${certificate.bottomRank}. Every push or capture advances one rank, and an initially blocked pawn must wait for another turn to open its path. Only ${certificate.availableBlackTurns} Black turns are available through half-move ${certificate.halfMoveHorizon}. The component has no forbidden interior, protected non-pawn or mandatory capture exception. This proves the stated criteria through the author’s horizon without enumerating the attack graph.`;
  return certificate?.kind==="empty-failure-domains"?
    "Original-position criterion certificate: this model has no forbidden interior, no protected original Black non-pawn, no eligible originally immobile pawn, and no mandatory capture exception. Those failure domains are empty, so these criteria are discharged without enumerating queen moves. The attack graph was not exhausted; this certificate does not prove an arbitrary assembled-game strategy.":null;
}

export function registerQueenSummary(report){
  const summary=report.summary??{},count=value=>Number.isFinite(value)?value.toLocaleString():"not recorded",statuses=summary.statuses??report.templates.reduce((all,row)=>(all[row.status]=(all[row.status]??0)+1,all),{});
  return `${report.templates.length} components · ${count(summary.testedBlackTurns??summary.blackMoves)} checked candidate Black turns. Register-queen audit outcomes: ${count(statuses.failure??0)} failure · ${count(statuses.inconclusive??0)} inconclusive · ${count(statuses["context-required"]??0)} require context · ${count(statuses.bounded??statuses["bounded-no-counterexample"]??0)} completed within the declared model. `+
    `${count(summary.failures)} recorded failure outcomes; ${count(summary.pendingPositions??summary.frontierRemaining??summary.pendingStates)} pending positions. `+
    (Number.isFinite(summary.expandedNodes)?`${count(summary.expandedNodes)} retained state expansions; checked candidate counts also include prefixes whose continuation was excluded. `:"")+
    (Number.isFinite(summary.failureViolations)?`${count(summary.failureViolations)} individual criterion violations; several can belong to one failed branch. `:"")+
    `${count(summary.testedQueenMoves??summary.queenMoves)} checked queen prefixes and ${count(summary.testedActivatedPawnMoves??summary.pawnMoves)} pawn moves`+
    (Number.isFinite(summary.testedBlackPasses)?`; ${count(summary.testedBlackPasses)} abstract Black passes`:"")+". "+
    (Number.isFinite(summary.radiusPrunedContinuations)?`${count(summary.radiusPrunedContinuations)} trusted-radius exclusions (${count(summary.radiusPrunedAdmissions)} new admissions; ${count(summary.radiusPrunedQueenMoves)} already admitted queen moves), separate from pending search positions. Completed results are closed within the component-contact, radius-15 and 26-half-move model. `:"")+
    (Number.isFinite(summary.irrelevantQueenContinuations)?`${count(summary.irrelevantQueenContinuations)} component-contact exclusions (${count(summary.irrelevantQueenAdmissions)} admissions; ${count(summary.irrelevantQueenMoves)} existing queen moves). `:"")+
    (Number.isFinite(summary.horizonSafeContinuations)?`${count(summary.horizonSafeContinuations)} continuations accepted safe at half-move 26. These accepted reductions are separate from genuine node, edge and frontier budget work. `:"")+
    (Number.isFinite(report.options?.maxQueens)?`Default budget: ${count(report.options.maxQueens)} register queens${Number.isFinite(report.options.halo)?`, exterior halo ${count(report.options.halo)}`:""}; each component's actual limits are shown below. `:"")+
    (summary.criterionCertificates?`${count(summary.criterionCertificates)} component criteria discharged by structural certificates without enumerating their attack graphs. `:"")+"Retained examples are representative; counters include every tested branch.";
}

export function registerQueenDiagnostic(record){
  const violations=record.analysis?.violations??[],at=point=>Array.isArray(point)?`(${point.join(",")})`:"an unspecified square";
  const last=record.witness?.findLast(move=>move.from&&move.to),threat=violations[0]??record.analysis?.liberatedActor??{};
  if(record.kind==="author-horizon-safe")return {note:registerQueenLimitReason(record),obstacles:[`Actual plies checked: ${record.analysis?.actualPliesChecked??record.witness?.length??0}. No later move is part of this witness.`]};
  if(record.kind==="irrelevant-exterior-continuation")return {note:registerQueenLimitReason(record),obstacles:[record.analysis?.componentContact?.reason??"The checked turn has no relevant component effect.","No move after this checked prefix has been added to the witness."]};
  if(record.kind==="radius-pruned-continuation"){
    const analysis=record.analysis??{},footprint=analysis.interactionFootprint??{},squares=values=>(values??[]).map(at).join(", ");
    return {note:registerQueenLimitReason(record),obstacles:[
      ...(analysis.focusAnchor?.length?[`Fixed focus squares: ${squares(analysis.focusAnchor)}.`]:[]),
      ...(footprint.physicalChanges?.length?[`Squares changed by the two played plies: ${squares(footprint.physicalChanges)}.`]:[]),
      ...(footprint.identityOrigins?.length?[`Original White capturer origins included in the footprint: ${squares(footprint.identityOrigins)}.`]:[]),
      ...(footprint.affectedPawns??[]).map(actor=>`Affected eligible pawn at ${at(actor.from)}, original square ${at(actor.origin)}: both squares remain in the footprint.`),
      ...(footprint.affectedWhiteTargets?.length?[`Queen targets with changed White capturers: ${squares(footprint.affectedWhiteTargets)}.`]:[]),
      ...(footprint.affectedQueenMoves??[]).map(actor=>`Existing queen at ${at(actor.from)} has ${actor.changedDestinations} changed destinations; nearby changed destinations: ${squares(actor.nearbyChangedDestinations)||"none"}.`),
      ...(Number.isFinite(analysis.minimumDistance)?[`Minimum recorded Chebyshev distance to the focus: ${analysis.minimumDistance}. The author-trusted threshold is 15; the exclusion is scoped to that model.`]:[]),
      "No move after this checked prefix has been added to the witness."]};
  }
  if(["register-queen-entered-interior","queen-entered-interior"].includes(record.kind))return {
    note:`The register queen actually entered an interior at ${at(last?.to??threat.to)}. This fails immediately after that Black move, before White responds; a possible recapture does not erase the entry.`,
    obstacles:violations.map(violation=>`Actual queen entry at ${at(violation.to??last?.to)}${violation.areaId?` in ${violation.areaId}`:""}.`),
  };
  if(record.kind==="original-nonpawn-liberated")return {
    note:"A protected original Black non-pawn has gained a legal move. The witness ends at the actual move that opened this possibility. The newly available move is a diagnostic and has not been played.",
    obstacles:(violations.length?violations:[threat]).map(violation=>`Original Black ${String(violation.piece??"non-pawn").replace(/sB$/,"")} from ${at(violation.origin)}, now at ${at(violation.from??violation.origin)}, can move to ${at(violation.to??violation.moves?.[0]?.to??violation.destinations?.[0])}; this move was not played.`),
  };
  if(record.kind==="activated-pawn-reached-bottom")return {
    note:`A newly enabled local Black pawn actually reached the bottom boundary at ${at(last?.to??threat.to)}. This is a played pawn arrival, not an unplayed mobility diagnostic.`,obstacles:[],
  };
  if(["exposed-queen-policy-failure","white-capture-policy-failure"].includes(record.kind)){
    const analysis=record.analysis??{},direct=analysis.rejectedCapture||analysis.rejectedWhiteCapture||analysis.reply||analysis.blackReply||analysis.violations,
      safety=direct?analysis:analysis.whitePolicy?.analysis,reply=safety?.reply??safety?.blackReply,
      capture=safety?.rejectedCapture??safety?.rejectedWhiteCapture,pieceName=piece=>String(piece??"piece").replace(/[WB]$/,"").replace(/s$/,"");
    return {note:"The White policy did not supply the required safe local capture after the recorded Black move. No White candidate or hypothetical Black reply is added to the witness. "+(record.analysis?.whitePolicy?.reason??record.analysis?.reason??"")+
      (capture?` Rejected White ${pieceName(capture.piece)} capture: ${at(capture.from)} to ${at(capture.to)}; not played.`:"")+
      (reply?` Hypothetical Black reply after that rejected capture: ${pieceName(reply.piece)} from ${at(reply.from)} to ${at(reply.to)}; not played.`:""),
      obstacles:(safety?.violations??[]).map(violation=>`Hypothetical result after a rejected capture: original Black ${String(violation.piece??"non-pawn").replace(/sB$/,"")} from ${at(violation.origin)} can move to ${at(violation.to??violation.destinations?.[0])}. This is not the displayed board.`)};
  }
  return null;
}
