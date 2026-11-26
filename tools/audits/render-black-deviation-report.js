import {readFile,writeFile} from "node:fs/promises";
import {evidenceRefreshMarkdown} from "./audit-evidence-refresh.js";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {hasCurrentBlackComponentCriteria,hasLocalAuditAttackerModel} from "../../src/analysis/components/black-component-criteria.js";
import {decodeAuditReport,hasRecordedBlackComponentCriteria} from "../../src/review/deviations/audit-report-view.js";
import {WHITE_CAPTURE_POLICY_VERSION} from "../../src/strategy/white/white-strategy.js";

const meanings={
  "initially-immobile-black-piece-mobile":"An original immobile Black non-pawn gained a legal move.",
  "initially-immobile-black-piece-moved":"An original immobile Black non-pawn moved.",
  "release-actor-identity-unknown":"An original protected Black actor cannot be identified.",
  "defended-gate-bishop-capture":"A proposed White capture violates the defended gate-bishop rule.",
  "halt-king-left-shuffle":"The HALT king left its permitted pair and survived White's immediate reply.",
  "halt-rook-left-shuffle":"The original HALT rook actually left its permitted pair.",
  "black-piece-on-entrance-ray":"A local Black non-pawn actually arrived on blue before White could reply.",
  "black-pawn-survived-entrance":"A pawn entered blue and was not captured by White's very next move.",
  "black-piece-reached-component-boundary":"A local Black piece actually reached its original component edge or beyond.",
  "black-piece-can-reach-other-interior":"At setup or on Black's next turn, a local actor has a legal move from its original interior into another interior.",
  "black-piece-crossed-interior":"A local Black actor actually crossed into a different original interior.",
  "black-piece-in-other-interior":"A local Black actor occupies another interior in the supplied position.",
  "black-component-confinement-context-required":"Original ownership or supplied adjoining geometry is insufficient.",
  "black-component-owner-unknown":"The original component owner is unknown.",
  "black-component-actor-identity-unknown":"An original actor cannot be identified for confinement checking.",
  "surviving-interior-queen":"A register queen survived White's reply inside the declared interior.",
  "queen-entry-continues":"The queen survives on an allowed approach or transit square; follow-ups remain.",
  "queen-recaptured":"White captured the moved register queen.",
  "third-queen-recaptured":"White captured the third register queen; local actors may remain active.",
  "local-piece-recaptured":"White captured the moved local Black piece.",
  "quiet-local-move":"Local Black motion continues without an immediate White capture.",
  "abstract-black-pass":"Black spends a turn elsewhere; local occupancy is unchanged and White still responds.",
  "gate-guard-pawn-push":"The designated guard push defers the state-queen obligation.",
  "existing-gate-guard-push":"An originally available guard push defers the changed-gate obligation.",
  "pawn-blocked":"The pawn is blocked; another attacker may still unlock it.",
  "pawn-continues":"The surviving pawn remains under investigation.",
  "black-king-captured":"White captured Black's king.",
  "white-king-captured":"Black captured White's king.",
  "halt-winning-continuation":"The HALT state queen played its authored quiet threat.",
  "permitted-crossing-entry":"An allowed internal crossing queen remains active.",
  "uncertain-queen-square":"Region metadata does not classify the surviving queen's square.",
  "local-piece-boundary-continuation":"Finite adjoining geometry leaves a continuation obligation.",
};
const number=value=>Number.isSafeInteger(value)&&value>=0?value.toLocaleString("en-US"):"not recorded";
const cell=value=>String(value??"").replaceAll("|","\\|").replaceAll("\n"," ");
const point=value=>Array.isArray(value)?`(${value.join(",")})`:"unknown square";
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function currentConfinement(report){
  return hasCurrentBlackComponentCriteria(report?.invariants);
}
function requireCurrentStandard(report){
  const rules=report?.invariants;
  const current=report?.format==="minsky-black-deviation-audit/v3"&&hasLocalAuditAttackerModel(report.attackerModel)&&currentConfinement(report);
  const historical=report?.format==="minsky-black-deviation-audit/v2"&&[6,7].includes(rules?.version)&&hasRecordedBlackComponentCriteria(rules);
  if((!current&&!historical)||report.auditKind==="white-queen-release"
    ||report.whitePolicyVersion<6||!Number.isSafeInteger(report.whitePolicyVersion)
    ||!rules.originalBlackImmobility||!rules.defendedGateBishopCaptureForbidden||!rules.checkedAfterEveryPly
    ||!same(rules.transitionEntranceCaptureSquare,[13,24])||!same(rules.haltKingShuffle,[[25,19],[25,18]])
    ||!same(rules.haltRookShuffle,[[25,20],[25,19]])
    ||!same(rules.blackInputCapture,report.whitePolicyVersion>=8
      ?{source:"state_blocks/black_input_gate.txt",squares:[[35,78],[35,79]],piece:"pawnsB"}
      :{source:"state_blocks/black_input_gate.txt",to:[35,78],piece:"pawnsB"}))
    throw new Error("Current-rule standard audit metadata is required before rendering: original invariants, authored exceptions, actual blue arrivals, actual component-edge arrivals and distinct-interior confinement.");
  return {historical};
}
function recordedOutcomes(report,rows){
  const counts={};let probes=0;
  for(const row of rows){
    const coverage=row.coverage,byKind=coverage?.outcomesByKind;
    if(!byKind||typeof byKind!=="object"||Array.isArray(byKind))throw new Error(`Missing all-probe outcome counts for ${row.source}.`);
    let total=0;
    for(const [kind,count]of Object.entries(byKind)){
      if(!Number.isSafeInteger(count)||count<0)throw new Error(`Invalid outcome count for ${row.source}: ${kind}.`);
      total+=count;counts[kind]=(counts[kind]??0)+count;
    }
    if(total!==coverage.blackMoves)throw new Error(`Outcome counts do not account for every Black-move probe in ${row.source}.`);
    probes+=total;
  }
  if(probes!==report.summary.blackMoves)throw new Error("Component outcome counts do not account for every Black-move probe in the saved summary.");
  return counts;
}
function moveText(move){
  if(move.pass)return "Black abstract pass (board unchanged)";
  return `${move.side==="B"?"Black":move.side==="W"?"White":"Piece"} ${move.piece??""} ${point(move.from)} -> ${point(move.to)}${move.captured?` captures ${move.captured}`:""}`;
}
function witnessDetails(row,record){
  const history=record.witness??[],violations=record.analysis?.violations??[];
  const setup=record.analysis?.stage==="setup-invariants"||violations.some(v=>v.setup);
  const actual=history.filter(m=>m.from&&m.to&&m.piece&&!m.deploy&&!m.relocate&&m.kind!=="exterior-relocation");
  const last=actual.at(-1),notes=[];
  if(setup)notes.push("Invalid setup; no move played");
  if(record.contextId)notes.push("Joined fixture; original component ownership retained");
  if(row.context?.required)notes.push("Requires assembly context");
  if(record.manuscriptException)notes.push("Recorded crossing allowance");
  if(record.alternativeWhiteCapture)notes.push("An alternative White capture is recorded");
  if(history.some(m=>m.deploy))notes.push("Exterior deployment assumption");
  if(history.some(m=>m.kind==="wait"))notes.push("Abstract White wait in witness");
  if(history.some(m=>m.pass))notes.push("Abstract Black pass in witness; a move elsewhere leaves this board unchanged");
  if(record.interiorAreaId)notes.push(`Separate interior projection: ${record.interiorScope?.label??record.interiorAreaId}`);
  const proposed=record.proposedMove??record.analysis?.proposedMove;
  if(proposed&&record.proposedMovePlayed!==true&&record.analysis?.proposedMovePlayed!==true)
    notes.push(`Rejected White candidate (not played): ${moveText({...proposed,side:"W"})}`);
  for(const violation of violations){
    if(violation.kind==="black-piece-reached-component-boundary"&&violation.owner){
      const o=violation.owner;notes.push(`Original component x=${o.minX}..${o.maxX}, y=${o.minY}..${o.maxY}`);
      if(violation.actualMovePlayed&&violation.move)notes.push(`Actual edge arrival: ${moveText(violation.move)}`);
    }
    if(violation.kind==="initially-immobile-black-piece-mobile"&&(violation.to||violation.destinations?.length))
      notes.push(`Newly available move (not played): ${violation.piece} ${point(violation.from??violation.origin)} -> ${point(violation.to??violation.destinations[0])}`);
    if(violation.fromArea&&violation.toArea)notes.push(`Interior owner ${violation.fromArea}; destination ${violation.toArea}; ${violation.actualMovePlayed?"played crossing":"available target, not played"}`);
    if(violation.requiresAdjoiningGeometry)notes.push("Adjoining path geometry required");
  }
  return {last:setup?"None (setup)":last?moveText(last):"None recorded; see setup/deployment",notes:[...new Set(notes)].join("; ")||"See the retained alternating witness"};
}
function statusText(statuses){
  return Object.entries(statuses??{}).sort(([a],[b])=>a.localeCompare(b)).map(([kind,count])=>`${cell(kind)}: ${number(count)}`).join("; ")||"not recorded";
}

export function blackDeviationMarkdown(report,assembled=null,boundaries=null,deep=null,followup=null){
  report=decodeAuditReport(report);assembled=decodeAuditReport(assembled);boundaries=decodeAuditReport(boundaries);deep=decodeAuditReport(deep);
  followup=decodeAuditReport(followup);
  const {historical}=requireCurrentStandard(report);
  const rows=report.templates.filter(row=>row.status!=="excluded"),summary=report.summary,settings=report.options;
  const outcomes=recordedOutcomes(report,rows),sum=field=>rows.reduce((n,row)=>n+(row.coverage[field]??0),0);
  const retained=rows.reduce((n,row)=>n+(row.cases?.length??0),0),unfinished=rows.filter(row=>!row.coverage.searchComplete).length;
  const pendingJz=(rows.find(row=>row.source==="state_blocks/jz.txt")?.coverage.arrangementCoverage??[])
    .filter(item=>(item.frontierRemaining??0)>0||(item.frontierDropped??0)>0);
  const pendingJzOriginals=new Set(pendingJz.map(item=>item.originalArrangementId??item.id)).size;
  const currentFollowup=followup&&hasCurrentBlackComponentCriteria(followup.invariants)&&followup.whitePolicyVersion===report.whitePolicyVersion&&
    followup.runtimeFingerprint&&followup.runtimeFingerprint===report.provenance?.runtimeFingerprint&&
    followup.baseline?.fullReportSha256&&followup.baseline.fullReportSha256===report.publication?.originalReportHash;
  const metric=(label,value)=>`| ${label} | ${value} |`;
  const lines=[
    "# Black deviation review results","",
    `${historical?"Historical queen-inclusive standard evidence":"Recorded local-piece standard evidence"} from [black-deviation-audit.json](../src/data/black-deviation-audit.json). Rendering reads saved JSON and runs no probes. `+
      "Inspect witnesses in the [reviewer](https://mjtb49.github.io/ChessMinskyWebsite/black-deviation-review.html); see the separate [queen-release results](white-queen-release-results.md) for liberation endpoints.","",
    `Recorded metadata: criteria version ${number(report.invariants.version)}, White policy ${number(report.whitePolicyVersion)}, interior partition version ${number(report.invariants.interiors?.partitionVersion)}.`,"",
    ...(report.whitePolicyVersion<WHITE_CAPTURE_POLICY_VERSION?[`White capture policy ${WHITE_CAPTURE_POLICY_VERSION} gives king capture first priority and forbids other captures on static blockade squares. Outside HALT these include recaptures that can free a trapped piece through successive pawn pushes. The counts below were collected under policy ${report.whitePolicyVersion}. See [validation](validation.md) for current implementation checks.`,""]:[]),
    ...(historical?["This saved collection predates the automated model without register queens. Its original counts and witnesses remain historical; it has not been rerun. Manual register queens remain available in the sandbox.",""]:[]),
    currentFollowup?`The larger [central JZ confinement searches](black-deviation-local-followup.md) tested each of the ${number(followup.summary.completedAttempts)} arrangements once under the same White policy and interior partition. ${number(followup.summary.closedVariants)} closed, ${number(followup.summary.failedVariants)} failed and ${number(followup.summary.remainingVariants)} remain inconclusive. They checked ${number(followup.summary.blackMoves)} Black turns, including ${number(followup.summary.abstractBlackPasses)} abstract passes, with ${number(followup.summary.remainingInventoryPendingPositions)} pending positions in the inconclusive arrangements. The ordinary-budget counts below cover their own searches.`:
      followup?"The central JZ confinement results need regeneration under the current White policy and interior partition.":"No larger JZ collection is recorded here.","",
    ...evidenceRefreshMarkdown(report),
    ...(report.publication?.metadataUpdate?[report.publication.metadataUpdate.description,
      `Prior full evidence SHA-256: \`${report.publication.metadataUpdate.previousReportSha256}\`. The local searches were not rerun for this metadata update.`,""]:[]),
    ...(report.publication?.format==="compact-audit-publication/v1"?[
      "This compact publication preserves exact recorded totals and a selection of replayable representative examples. Original report and source hashes identify the unsampled full evidence retained in local archives, not the shortened published rows. Publication metadata records the selected examples separately. Omitted examples and candidate previews remain archived; compaction runs no new probes.",""]:[]),
    "The declared checks cover original immobility and identities, authored capture/HALT exceptions, actual blue arrivals with the Crossing rook, Bishop Lock bishop, pipe-pawn and BLACK-input pawn destination exemptions, immediate recapture of other blue pawns, actual original-component-edge arrivals (top/bottom only for pawns), actual cross-area arrivals after every ply, and every legal cross-area Black target at setup or whenever Black moves next. "+
      "Exact [criteria and scope](black-deviations.md#failure-criteria), [regions](black-deviations.md#regions-and-square-labels) and "+
      "[ranked White responses](white-guardian-roles.md#response-order) are defined in the guides.","",
    ...(settings.sourceFilter?[`This is a filtered inventory: \`${cell(settings.sourceFilter)}\`.`,""]:[]),
    "## Coverage","",
    "| Measure | Recorded count |","| --- | ---: |",
    metric("Tested components / arrangements",`${number(rows.length)} / ${number(summary.arrangements)}`),
    metric("Black-turn probes (piece moves and abstract passes)",number(summary.blackMoves)),
    metric("Abstract Black passes",number(summary.abstractBlackPasses??0)),
    metric("Original arrangements / interior projections",`${number(summary.originalArrangements??summary.arrangements)} / ${number(summary.interiorProjections??0)}`),
    ...(historical?[metric("Initial queen-entry / local-move probes",`${number(summary.initialCandidatesTested)} / ${number(summary.initialLocalMovesTested)}`)]:[metric("Initial local-move probes",number(summary.initialLocalMovesTested))]),
    metric("Continuation probes",number(sum("continuationEdges"))),
    metric("White replies / authored quiet replies",`${number(summary.whiteReplies)} / ${number(summary.whiteQuietReplies)}`),
    metric("Failures including invalid setups",number(summary.failures)),
    metric("Invalid setups (not Black probes)",number(summary.setupFailures)),
    metric("Pawn moves / pawn captures",`${number(summary.pawnMoves)} / ${number(summary.pawnCaptures)}`),
    metric("Expanded / merged states",`${number(summary.statesExpanded)} / ${number(summary.statesDeduplicated)}`),
    metric("Maximum explored Black turns",number(Math.max(0,...rows.map(row=>row.coverage.depthReached??0)))),
    metric("Pending / omitted frontier states",`${number(summary.frontierRemaining)} / ${number(summary.frontierDropped)}`),
    metric("Components without complete search",number(unfinished)),
    metric("Retained representative records",number(retained)),"",
    `Component statuses: ${statusText(summary.statuses)}. Single-piece exclusions are not tested components. `+
      "Invalid setups have no played move and do not enter the probe outcome table. Retained records are a storage sample, not the total tests.","",
    ...(report.invariants.interiors?.partitionVersion===3&&pendingJz.length&&pendingJz.every(item=>item.interiorAreaId?.endsWith("/interior-5"))?[
      `At the ordinary limits the JZ baseline recorded ${number(pendingJz.length)} unresolved projected configurations from ${number(pendingJzOriginals)} original setups, all in central Interior 5 (x=37..65), which contains both dual-gate bishops. The new left and right bands are Interiors 7 (x<=36) and 8 (x>=66); neither has a pending frontier in this baseline. ${currentFollowup && followup.summary.remainingVariants===0 && followup.summary.failedVariants===0?"The larger followup closed every central arrangement. ":""}Cross-band interleavings remain outside this search.`,""]:[]),
    ...(settings.isolateInteriors?["Each interior projection prevents Black actors assigned to other interiors from initiating moves; White may still capture or alter those pieces on the full board. "+(historical?"Register queens and unassigned actors remain available in this historical model.":"Register queens and their deployments are absent; original trapped construction queens and unassigned local actors keep their obligations.")+" The results do not certify arbitrary interleavings of White wall changes between interiors.",""]:[]),
    ...(Object.keys(summary.setupFailuresByKind??{}).length?[`Invalid setup reasons: ${statusText(summary.setupFailuresByKind)}.`,""]:[]),
    "## Outcomes of every tested Black probe","",
    "Each probe has exactly one outcome below. The renderer verifies each component's sum and the total against the saved Black-move counts. "+
      "Pawn/capture counters overlap these outcomes; do not add them as extra tests.","",
    "| Outcome | Tests | Meaning |","| --- | ---: | --- |",
    ...Object.entries(outcomes).filter(([,count])=>count>0).sort(([a],[b])=>a.localeCompare(b))
      .map(([kind,count])=>`| \`${cell(kind)}\` | ${number(count)} | ${cell(meanings[kind]??"See the saved reason and current criteria.")} |`),
    `| **Total** | **${number(summary.blackMoves)}** | All recorded probes, including those without retained examples. |`,"",
    "## Component results","",
    "| Component | Local search | Arrangements | Probes | Local failures (setups included) | Pending | Omitted | Local search complete |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |",
    ...rows.map(row=>{const c=row.coverage;return `| ${cell(row.source.replace(/\.txt$/,""))} | ${cell(row.status)} | ${number(c.arrangements)} | ${number(c.blackMoves)} | ${number(c.failures)} | ${number(c.frontierRemaining)} | ${number(c.frontierDropped)} | ${c.searchComplete?"Yes":"No"} |`;}),
    "",
    "Zero probes can indicate invalid setup or no legal local move; it is not a global success. Maximum depth does not mean every line was explored to that depth.","",
    "## Representative failures","",
    "One retained record per failure kind is shown below. The last played move is separate from a rejected White candidate or an unplayed newly available move. "+
      "A fixed-policy counterexample does not exhaust alternative White responses or establish assembled-game reachability.","",
    "| Kind | Component / witness ID | Last played move | Qualification |","| --- | --- | --- | --- |",
  ];
  const represented=new Set();
  for(const row of rows)for(const record of row.cases??[]){
    if(record.status!=="failure"||represented.has(record.kind))continue;represented.add(record.kind);
    const details=witnessDetails(row,record),link=`https://mjtb49.github.io/ChessMinskyWebsite/black-deviation-review.html?component=${encodeURIComponent(row.source)}&status=failure&case=${encodeURIComponent(record.id)}`;
    lines.push(`| \`${cell(record.kind)}\` | [${cell(row.source.replace(/\.txt$/,""))}](${link}); \`${cell(record.id)}\` | ${cell(details.last)} | ${cell(details.notes)} |`);
  }
  if(!represented.size)lines.push("| None retained | Consult coverage and unresolved work | - | No failure witness is not a completeness claim. |");
  lines.push("","## Limits and unexamined work","",
    `Per-arrangement settings: ${number(settings.maxPlies)} plies, ${number(settings.maxNodes)} additional expanded states, `+
      `${number(settings.maxEdges)} continuation probes and ${number(settings.maxFrontier)} frontier positions. Per-row effective settings and truncations remain in the JSON. `+
      (historical?"Finite exterior motion, conditional queen deployments and abstract White waits limit the historical claim":"Finite supplied geometry, conditional setups and abstract White waits limit the local claim")+"; this is bounded local evidence, not a complete winning-strategy proof.","",
    `${number(summary.counterexampleStops)} arrangements stopped after confirmed counterexamples. `+
      `${number(summary.retiredPositionsAfterCounterexample)} queued positions were retired without examination; `+
      `${number(summary.knownRepliesAfterCounterexample)} already enumerated Black replies remain untested. `+
      "Retired work is neither a pass nor a tested outcome, and a zero pending count does not establish a complete search. "+
      "Reply counts for unopened positions are unknown. Standard initial candidates still run before failed continuations are retired.","",
    "See the [workflow](black-deviations.md#finishing-short-continuations) for exact transposition reuse, continuation certificates and worker/checkpoint behavior. "+
      "Dropdowns show full saved counts and representative counts separately. Browsing further individual scenarios recomputes search prefixes.","",
    "## Separate assembled diagnostics","",
    "These inspect selected placements and supplied neighboring geometry. They are not additional standard probes or proofs over all Black interleavings.","",
    "| Evidence | Positions | Cases | Recorded results | Current confinement checks declared |","| --- | ---: | ---: | --- | --- |");
  for(const [label,file,data]of [["Initial pawn moves","assembled-pawn-deviations.json",assembled],["Boundary witness replay","assembled-boundary-verification.json",boundaries]]){
    if(!data){lines.push(`| ${label} | - | - | Not supplied | No |`);continue;}
    lines.push(`| [${label}](../src/data/${file}) | ${number(data.summary?.positions)} | ${number(data.summary?.cases)} | ${statusText(data.summary?.statuses)} | ${currentConfinement(data)?"Yes":"No"} |`);
  }
  lines.push("","The pawn diagnostic checks initial isolated moves; boundary replay follows listed moves or one surviving actor through real neighboring blockers. "+
    "Other actors may later unlock it. A report without declared current confinement checks does not certify those criteria.","",
    "## Preserved extended pipe archive","");
  if(deep)lines.push(
    `The [saved archive](../src/data/black-deviation-deep-audit.json) records ${number(deep.summary?.templates)} crossings, ${number(deep.summary?.arrangements)} arrangements, `+
    `${number(deep.summary?.blackMoves)} Black probes and ${number(deep.summary?.failures)} failures under its recorded scope. `+
    `It retains ${number(deep.summary?.frontierRemaining)} pending and ${number(deep.summary?.frontierDropped)} omitted states. `+
    "These counts remain separate from current standard evidence; its inconclusive frontiers are archive limits, not a backlog.","");
  lines.push(
    "**Do not rerun, resume, deepen or reproduce the extended pipe-crossing search without an explicit user request for extended pipe-crossing testing.** "+
    "General test or report-refresh requests do not authorize it. This includes saved resume commands, equivalent large-budget filtered runs and automated extended probe paging. "+
    "Reading, retained-witness replay and rendering remain allowed. Preserve the archive and its bounded labels; see the "+
    "[archive policy](black-deviations.md#extended-pipe-crossing-runs).","");
  return lines.join("\n");
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [report,assembled,boundaries,deep,followup]=await Promise.all(["black-deviation-audit.json","assembled-pawn-deviations.json","assembled-boundary-verification.json","black-deviation-deep-audit.json","black-deviation-local-followup.json"].map(async name=>
    decodeAuditReport(JSON.parse(await readFile(new URL(`../../src/data/${name}`,import.meta.url),"utf8")))));
  const output=new URL("../../docs/black-deviation-results.md",import.meta.url),text=blackDeviationMarkdown(report,assembled,boundaries,deep,followup);
  if(process.argv.includes("--check")){
    if(await readFile(output,"utf8")!==text)throw new Error("Black deviation results document is stale; run npm run audit:black:report.");
  }else await writeFile(output,text);
  console.log(`Reported ${report.summary.templates} inventory templates.`);
}
