// Presentation only. The register-queen audit has its own rules and must not
// be interpreted as a local-only deviation report or a replay of its probes.
export const REGISTER_QUEEN_AUDIT_FORMAT="minsky-register-queen-audit/v1";
export const isRegisterQueenAudit=report=>report?.format===REGISTER_QUEEN_AUDIT_FORMAT&&report.auditKind==="register-queen-combinations"&&[1,2,3,4].includes(report.version);
const currentDefenseNote="This report preserves original exposed classifications and the permanent original-unsafe capture ban. Later defender depletion is not a failure. White considers actual available captures and their immediate/next-blocker safety; a shortened hypothetical later chain does not prohibit the first safe capture. Remaining queen resources are tracked explicitly. ";
export const registerQueenEvidenceNote=report=>[3,4].includes(report?.version)&&report.model?.version===report.version&&report.model?.unsafeExposedQueens==="never-capture-original-unsafe-or-actual-capture-unsafe"
  ?(report.version===3?"Preserved full-admission evidence under search model version 3: no radius-based continuation omission was used. ":"")+currentDefenseNote
  :report?.version===2
  ?"Historical register-queen evidence under version 2: this report already forbade captures on original unsafe squares, but also used the superseded current five-defender-chain restriction. Current policy treats later defender depletion as information and checks actual available captures instead. Retained witnesses replay the earlier recorded moves; these counts have not been silently refreshed. "
  :"Historical register-queen evidence: this report predates the unsafe-square noncapture rule. Its recorded policy failures and continuations are not current-policy results; retained witnesses replay only the earlier recorded moves. ";
export function registerQueenRelevanceNote(report,template=null){
  if(template?.criterionCertificate)return "";
  const rows=template?[template]:report.templates??[],focused=rows.filter(row=>(row.relevance?.mode??row.options?.relevanceMode??report.options?.relevanceMode)==="radius");
  if(!focused.length)return report.version>=4?"Full finite admission search: no continuations are omitted by a radius rule. Ordinary search limits and exterior assumptions still apply. ":"";
  const radii=[...new Set(focused.map(row=>row.relevance?.radius??row.options?.interactionRadius??report.options?.interactionRadius))].filter(Number.isFinite).join(", ");
  return `Radius-focused evidence${radii?` (Chebyshev radius ${radii})`:""}: the first physical queen arrival and checked White response establish the focus. Only later unused-queen admissions may have their continuations omitted after both immediate plies and safety checks. Existing queens, activated pawns and passes remain unrestricted. Distant White capture origins and immediate pawn/queen dependencies are included in the footprint, but distance is not a proof of independence. Omitted continuations remain unexamined and globally inconclusive, even if the focused search queue finishes. `;
}
export const registerQueenHasNoInterior=template=>/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(template?.source??"")||template?.scope?.pipeCrossingNoInterior===true;
export const registerQueenScopeNote="Separate register-queen combination audit. Queens enter from a finite exterior ring by legal local moves; their prior arrival at those reserve-admission squares is a conditional assumption, not a proof of global access. Subsequent queen moves and moves of originally immobile Black pawns are examined. Black actors that were already mobile in the original component stay fixed. Any register queen entering an actual component interior fails immediately, before White can recapture it. The four pipe crossings have no interiors or original Black non-pawns; their pawn checks remain. Any originally immobile Black non-pawn gaining a legal move fails, including the HALT rook; the diagnostic move is not added to the played witness. An activated pawn reaching the bottom edge also fails. Queen budgets, the exterior halo and search limits bound this inventory; it does not establish all possible exterior approaches or replace the local-piece and exposed-entrance reports.";
export const registerQueenLimitReason=record=>record?.kind==="radius-omitted-continuation"
  ?`The recorded Black admission and White response were played and checked. Further continuation was omitted by the radius-${record.analysis?.interactionRadius??"limited"} focus rule; this is unexamined work, not a failed defense or a proved irrelevant attack. The global result remains inconclusive.`
  :record?.kind==="radius-omission-reached-elsewhere"
  ?"This recorded continuation was first omitted by the radius rule and later reached through another path. It is not a failure. This focused run still does not claim global search completeness."
  :({
  "edge-budget":"The allowed number of tested Black replies was reached. Some continuations remain unexamined; this is not a failed defense or a proof of safety.",
  "node-budget":"The allowed number of expanded positions was reached. Pending positions still have unexamined Black replies; this is not a failed defense or a proof of safety.",
  "ply-budget":"The move-depth limit was reached on this branch. Its continuation remains untested; no failure is implied by the depth limit.",
  "finite-exterior-boundary":"The recorded move reaches the limit of the supplied finite exterior. Its continuation needs additional geometry and remains untested; no exterior safety claim follows."
}[record?.kind]??null);
export function registerQueenCertificateNote(template,record){
  const certificate=record?.analysis?.certificate??template?.criterionCertificate;
  return certificate?.kind==="empty-failure-domains"?
    "Original-position criterion certificate: this model has no forbidden interior, no protected original Black non-pawn, no eligible originally immobile pawn, and no mandatory capture exception. Those failure domains are empty, so these criteria are discharged without enumerating queen moves. The attack graph was not exhausted; this certificate does not prove an arbitrary assembled-game strategy.":null;
}

export function registerQueenSummary(report){
  const summary=report.summary??{},count=value=>Number.isFinite(value)?value.toLocaleString():"not recorded",statuses=summary.statuses??report.templates.reduce((all,row)=>(all[row.status]=(all[row.status]??0)+1,all),{});
  return `${report.templates.length} components · ${count(summary.testedBlackTurns??summary.blackMoves)} tested Black turns. Register-queen audit outcomes: ${count(statuses.failure??0)} failure · ${count(statuses.inconclusive??0)} inconclusive · ${count(statuses["context-required"]??0)} require context · ${count(statuses.bounded??statuses["bounded-no-counterexample"]??0)} bounded passes. `+
    `${count(summary.failures)} recorded failure outcomes; ${count(summary.pendingPositions??summary.frontierRemaining??summary.pendingStates)} pending positions. `+
    (Number.isFinite(summary.failureViolations)?`${count(summary.failureViolations)} individual criterion violations; several can belong to one failed branch. `:"")+
    `${count(summary.testedQueenMoves??summary.queenMoves)} queen moves and ${count(summary.testedActivatedPawnMoves??summary.pawnMoves)} pawn moves`+
    (Number.isFinite(summary.testedBlackPasses)?`; ${count(summary.testedBlackPasses)} abstract Black passes`:"")+". "+
    (Number.isFinite(summary.omittedAdmissionEvents)?`${count(summary.omittedAdmissionEvents)} radius-omission events; ${count(summary.pendingOmittedPositions)} omitted positions remain unexamined, included in the pending total; ${count(summary.searchPendingPositions)} positions remain in ordinary search work. `:"")+
    (Number.isFinite(report.options?.maxQueens)?`Default budget: ${count(report.options.maxQueens)} register queens${Number.isFinite(report.options.halo)?`, exterior halo ${count(report.options.halo)}`:""}; each component's actual limits are shown below. `:"")+
    (summary.criterionCertificates?`${count(summary.criterionCertificates)} component criteria discharged by structural certificates without enumerating their attack graphs. `:"")+"Retained examples are representative; counters include every tested branch.";
}

export function registerQueenDiagnostic(record){
  const violations=record.analysis?.violations??[],at=point=>Array.isArray(point)?`(${point.join(",")})`:"an unspecified square";
  const last=record.witness?.findLast(move=>move.from&&move.to),threat=violations[0]??record.analysis?.liberatedActor??{};
  if(["radius-omitted-continuation","radius-omission-reached-elsewhere"].includes(record.kind)){
    const analysis=record.analysis??{},footprint=analysis.interactionFootprint??{},squares=values=>(values??[]).map(at).join(", ");
    return {note:registerQueenLimitReason(record),obstacles:[
      ...(analysis.focusAnchor?.length?[`Fixed focus squares: ${squares(analysis.focusAnchor)}.`]:[]),
      ...(footprint.physicalChanges?.length?[`Squares changed by the two played plies: ${squares(footprint.physicalChanges)}.`]:[]),
      ...(footprint.identityOrigins?.length?[`Original White capturer origins included in the footprint: ${squares(footprint.identityOrigins)}.`]:[]),
      ...(Number.isFinite(analysis.minimumDistance)?[`Minimum recorded Chebyshev distance to the focus: ${analysis.minimumDistance}. This distance does not certify later independence.`]:[]),
      "No move after this checked prefix has been added to the witness or tested by this omission record."]};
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
