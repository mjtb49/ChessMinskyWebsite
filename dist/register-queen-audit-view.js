// Presentation only. The register-queen audit has its own rules and must not
// be interpreted as a local-only deviation report or a replay of its probes.
export const REGISTER_QUEEN_AUDIT_FORMAT="minsky-register-queen-audit/v1";
export const isRegisterQueenAudit=report=>report?.format===REGISTER_QUEEN_AUDIT_FORMAT&&report.auditKind==="register-queen-combinations"&&[1,2].includes(report.version);
export const registerQueenEvidenceNote=report=>report?.version>=2&&report.model?.version>=2&&report.model?.unsafeExposedQueens==="never-capture-static-or-current-unsafe"
  ?"This report uses the unsafe-square noncapture rule: White never captures a Black queen on an originally or currently unsafe exposed square. "
  :"Historical register-queen evidence: this report predates the unsafe-square noncapture rule. Its recorded policy failures and continuations are not current-policy results; retained witnesses replay only the earlier recorded moves. ";
export const registerQueenHasNoInterior=template=>/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(template?.source??"")||template?.scope?.pipeCrossingNoInterior===true;
export const registerQueenScopeNote="Separate register-queen combination audit. Queens enter from a finite exterior ring by legal local moves; their prior arrival at those reserve-admission squares is a conditional assumption, not a proof of global access. Subsequent queen moves and moves of originally immobile Black pawns are examined. Black actors that were already mobile in the original component stay fixed. Any register queen entering an actual component interior fails immediately, before White can recapture it. The four pipe crossings have no interiors or original Black non-pawns; their pawn checks remain. Any originally immobile Black non-pawn gaining a legal move fails, including the HALT rook; the diagnostic move is not added to the played witness. An activated pawn reaching the bottom edge also fails. Queen budgets, the exterior halo and search limits bound this inventory; it does not establish all possible exterior approaches or replace the local-piece and exposed-entrance reports.";

export function registerQueenSummary(report){
  const summary=report.summary??{},count=value=>Number.isFinite(value)?value.toLocaleString():"not recorded",statuses=summary.statuses??report.templates.reduce((all,row)=>(all[row.status]=(all[row.status]??0)+1,all),{});
  return `${report.templates.length} components · ${count(summary.testedBlackTurns??summary.blackMoves)} tested Black turns. Register-queen audit outcomes: ${count(statuses.failure??0)} failure · ${count(statuses.inconclusive??0)} inconclusive · ${count(statuses["context-required"]??0)} require context · ${count(statuses.bounded??statuses["bounded-no-counterexample"]??0)} bounded passes. `+
    `${count(summary.failures)} recorded failure outcomes; ${count(summary.pendingPositions??summary.frontierRemaining??summary.pendingStates)} pending positions. `+
    (Number.isFinite(summary.failureViolations)?`${count(summary.failureViolations)} individual criterion violations; several can belong to one failed branch. `:"")+
    `${count(summary.testedQueenMoves??summary.queenMoves)} queen moves and ${count(summary.testedActivatedPawnMoves??summary.pawnMoves)} pawn moves`+
    (Number.isFinite(summary.testedBlackPasses)?`; ${count(summary.testedBlackPasses)} abstract Black passes`:"")+". "+
    (Number.isFinite(report.options?.maxQueens)?`At most ${count(report.options.maxQueens)} register queens${Number.isFinite(report.options.halo)?`, exterior halo ${count(report.options.halo)}`:""}. `:"")+"Retained examples are representative; counters include every tested branch.";
}

export function registerQueenDiagnostic(record){
  const violations=record.analysis?.violations??[],at=point=>Array.isArray(point)?`(${point.join(",")})`:"an unspecified square";
  const last=record.witness?.findLast(move=>move.from&&move.to),threat=violations[0]??record.analysis?.liberatedActor??{};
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
