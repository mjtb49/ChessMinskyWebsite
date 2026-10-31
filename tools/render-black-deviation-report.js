import {readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";

const outcomeMeaning={
  "initially-immobile-black-piece-mobile":"An original immobile Black non-pawn has gained a legal move; immediate invariant failure.",
  "initially-immobile-black-piece-moved":"An original immobile Black non-pawn has moved; invariant failure.",
  "release-actor-identity-unknown":"An original protected Black actor cannot be identified; the setup or continuation is invalid.",
  "defended-gate-bishop-capture":"White's proposed capture of a defended gate bishop is forbidden.",
  "queen-entry-continues":"Queen survives on an allowed approach/transit square; follow-ups remain relevant.",
  "queen-recaptured":"White captures the moved register queen; fewer than three queens have been captured in this line.",
  "third-queen-recaptured":"White captures the third register queen in this line; local Black pieces can remain active.",
  "local-piece-recaptured":"White captures the moved local Black piece.",
  "quiet-local-move":"Local Black motion continues without a supplied capture.",
  "gate-guard-pawn-push":"The designated guard push defers its obligation until the state queen arrives.",
  "existing-gate-guard-push":"An originally available guard push is deferred; the altered gate context remains unverified.",
  "pawn-blocked":"The pawn is blocked for now; other attackers can still unlock it.",
  "pawn-continues":"The surviving pawn remains unresolved by this probe.",
  "black-king-captured":"White captures Black's king under the viewer's ending convention.",
  "halt-winning-continuation":"The HALT state queen makes its authored quiet threat.",
  "permitted-crossing-entry":"A permitted internal crossing queen remains live for follow-up analysis.",
  "pawn-bottom-escape":"A Black pawn survives on its original component's bottommost row: failure.",
};

function recordedOutcomes(report) {
  if(!report)return null;
  const rows=report.templates.filter(t=>t.status!=="excluded"),counts={};
  if(rows.some(t=>!t.coverage.outcomesByKind))return null;
  for(const row of rows)for(const [kind,count] of Object.entries(row.coverage.outcomesByKind))counts[kind]=(counts[kind]??0)+count;
  if(Object.values(counts).reduce((n,count)=>n+count,0)!==report.summary.blackMoves)
    throw new Error("Saved outcome counts do not account for every Black-move probe; inspect the saved evidence before reporting totals.");
  return counts;
}

// Qualify only the independently reviewed earlier reply, not every future
// Black-input finding. The adjacent diagonal capture has no intervening square.
function reviewedBlackInputReply(template,record) {
  if(template.source!=="state_blocks/black_input_gate.txt")return false;
  let guardian=null;
  const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
  for(let i=0;i<record.witness.length;i++) {
    const move=record.witness[i];
    if(!move.from||!move.to)continue;
    const movedGuardian=same(move.from,guardian);
    if(same(move.to,guardian))guardian=null;
    if(movedGuardian)guardian=move.to;
    if(move.side==="W"&&move.piece==="queensW"&&same(move.from,[37,77]))guardian=move.to;
    const reply=record.witness[i+1];
    if(move.side==="B"&&move.piece==="queensB"&&same(move.to,[35,79])&&same(guardian,[36,78])&&
      reply?.side==="W"&&reply.kind==="wait")return true;
  }
  return false;
}

export function blackDeviationMarkdown(report,assembled,boundaries=null,deep=null) {
  if(report.format!=="minsky-black-deviation-audit/v2")throw new Error("Rebuild the audit with current v2 continuation criteria before rendering its results.");
  const number=n=>(n??0).toLocaleString("en-US"),cell=value=>String(value??"").replaceAll("|","\\|").replaceAll("\n"," ");
  const included=report.templates.filter(t=>t.status!=="excluded");
  const failures=included.filter(t=>t.coverage.failures),summary=report.summary,settings=report.options;
  const sum=field=>included.reduce((n,t)=>n+(t.coverage[field]??0),0);
  const maximum=field=>Math.max(0,...included.map(t=>t.coverage[field]??0));
  const retained=included.reduce((n,t)=>n+t.cases.length,0),unfinished=included.filter(t=>!t.coverage.searchComplete).length;
  const outcomes=recordedOutcomes(report),deepOutcomes=recordedOutcomes(deep);
  const outcomeKinds=[...new Set([...Object.keys(outcomes??{}),...Object.keys(deepOutcomes??{})])].sort();
  const probeCoverage=rows=>[
    "| Component | Arrangements | Black probes | White replies | Pawn moves | Pawn captures | Maximum Black turns |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...rows.map(t=>`| ${cell(t.source.replace(/\.txt$/,""))} | ${number(t.coverage.arrangements)} | ${number(t.coverage.blackMoves)} | ${number(t.coverage.whiteReplies)} | ${number(t.coverage.pawnMoves)} | ${number(t.coverage.pawnCaptures)} | ${number(t.coverage.depthReached)} |`),"",
  ];
  const finalBlack=c=>c.witness.filter(m=>m.side==="B"&&m.from&&m.to).at(-1);
  const qualifications=(t,c)=>[t.source==="state_caps/halt_state_top.txt"?(c.stateQueenOrigin?
    report.invariants?.originalBlackImmobility?"Actual HALT state queen; authored continuation checked against strict invariants":"Actual HALT state queen and authored winning continuation included"
    :"Before state-queen arrival; entrance pawn intact"):null,
    c.contextId?"Concrete joined horizontal corridor; neighboring Black actors remain active":null,
    t.context.required?"Requires assembly context":null,c.manuscriptException?"Manuscript crossing allowance":null,
    reviewedBlackInputReply(t,c)?"Earlier displaced-guardian capture is available; fixed-origin policy gap":null,
    c.alternativeWhiteCapture?"An alternative White capture exists":null].filter(Boolean).join("; ")||"Selected local response policy";
  const lines=["# Black deviation review results","",
    "Generated from the saved v2 audit reports. `npm run audit:black:report` renders these saved files without executing any probes.","",
    "**Author instruction, 2026-10-30: the extended L/R pipe-crossing investigation (with and without leaks) is an archived one-off. Do not rerun, resume, deepen, or reproduce it without an explicit user request for extended pipe-crossing testing.** "+
      "This includes `--deep-pipes --check`, equivalent large-budget filtered searches and automated extended probe paging. General requests to run tests or refresh reports do not authorize those operations. "+
      "The author has high confidence in these four crossings under the current White recapture policy. Preserve the bounded-search labels as historical evidence; pending frontiers are not a task backlog. "+
      "See [the archive policy](black-deviations.md#extended-pipe-crossing-runs).","",
    `Inventory: **${number(included.length)} tested components** and **${number(summary.arrangements)} local arrangements**. `+
      "Single Pieces are excluded. Components, including HALT before and after state-queen arrival, use at most three register queens total, including resident queens. Transition-area components use zero register queens.","",
    ...(report.invariants?.originalBlackImmobility?[
      "The current report checks original Black immobility after every actual ply and forbids White captures of defended gate bishops. " +
      "Even one newly available move is a failure; a later recapture cannot repair it. Original actor identities are preserved through captures and replacements. " +
      "The geometric check also applies to terminal king-capture boards; such a failure does not assert that Black can move after the game ends.","",
      `There are **${number(summary.setupFailures)} invalid initial arrangements**, counted separately from Black-move probes. `+
      "Their setup records contain no played move. Total failure counts include these invalid arrangements as well as failed continuation probes.","",
      ...(Object.entries(summary.setupFailuresByKind??{}).length?["| Invalid setup reason | Arrangements |","| --- | ---: |",
        ...Object.entries(summary.setupFailuresByKind).map(([kind,count])=>`| \`${cell(kind)}\` | ${number(count)} |`),""]:[]),
    ]:[]),
    ...(deep&&deep.whitePolicyVersion!==report.whitePolicyVersion?[
      "The archived extended report uses an earlier White policy. It does not validate the new immobility and defended-gate rules. " +
      "Its evidence remains unchanged and historical; new probe paging is disabled in the reviewer.","",
    ]:[]),
    `The audit evaluated **${number(summary.blackMoves)} Black-move probes** and **${number(summary.whiteReplies)} White replies**, `+
      `including **${number(summary.whiteQuietReplies)} authored quiet HALT continuations**. `+
      `Initial coverage comprises **${number(summary.initialCandidatesTested)} queen-entry destinations** and **${number(summary.initialLocalMovesTested)} local Black moves**; `+
      `the graph then evaluated **${number(sum("continuationEdges"))} continuation probes**.`,"",
    `Pawn exploration includes **${number(summary.pawnMoves)} moves**, **${number(summary.pawnCaptures)} captures**, `+
      `**${number(summary.pawnBlockedOutcomes)} blocked outcomes**, and **${number(summary.pawnBottomEscapes)} surviving arrivals on the bottommost row**. `+
      "An unrecaptured move or temporary blockage is not itself a pawn failure. Other attackers remain available to unlock a pawn.","",
    `The search expanded **${number(summary.statesExpanded)} states**, merged **${number(summary.statesDeduplicated)} repeated states**, `+
      `and reached at most **${number(maximum("depthReached"))} Black turns**. `+
      `There are **${number(summary.frontierRemaining)} pending frontier states** and **${number(summary.frontierDropped)} states omitted at depth/frontier limits**. `+
      `**${number(unfinished)} tested components have an unfinished search**. These counts describe the bounded graph, not independent construction bugs.`,"",
    `Per-arrangement limits: ${number(settings.maxPlies)} plies, ${number(settings.maxNodes)} additional expanded states, `+
      `${number(settings.maxEdges)} continuation probes, ${number(settings.maxFrontier)} pending states, and a work quantum of ${number(settings.workQuantum)} moves. `+
      "Finite exterior motion and uncertain region metadata can impose additional limitations. A failure is a counterexample to the selected local criterion and White replies, not proof that Black wins an assembled machine.","",
    "## Outcomes of every recorded probe","",
    "Each probe receives exactly one outcome label below. Each complete column sums to its saved Black-move count; the renderer checks that equality. "+
      "The two searches overlap, and earlier budget passes and reproducibility checks revisit the same probes. Do not add these columns or earlier runs as independent scenarios. "+
      "Pawn-move, capture and blockage counters elsewhere are overlapping measures, not additional outcomes.","",
    "| Outcome | Standard inventory | Extended crossings (archived) | Meaning |",
    "| --- | ---: | ---: | --- |",
    ...outcomeKinds.map(kind=>`| \`${cell(kind)}\` | ${outcomes?number(outcomes[kind]):"Not recorded"} | ${deepOutcomes?number(deepOutcomes[kind]):"Not recorded"} | ${cell(outcomeMeaning[kind]??"See the saved witness reason and failure criteria.")} |`),
    `| **Total** | **${outcomes?number(summary.blackMoves):"Not recorded"}** | **${deepOutcomes?number(deep.summary.blackMoves):"Not recorded"}** | Counts cover all saved probes, not just retained witnesses. |`,"",
    "## Standard probe coverage by component","",
    ...probeCoverage(included),
    "Zero probes can mean an invalid initial setup or a selected zero-queen fixture with no legal local Black move; it is not evidence about every assembled context. "+
      "Maximum depth describes the deepest explored line, not all move orders at that depth. The component findings below retain pending and omitted counts.","",
    "## Saved evidence and inspection","",
    "| Saved artifact in `dist/data/` | Coverage | Retained records |",
    "| --- | --- | ---: |",
    `| [black-deviation-audit.json](../dist/data/black-deviation-audit.json) | ${number(summary.blackMoves)} probes; ${number(included.length)} components; ${number(summary.arrangements)} arrangements | ${number(retained)} representative histories |`,
    ...(deep?[`| [black-deviation-deep-audit.json](../dist/data/black-deviation-deep-audit.json) | ${number(deep.summary.blackMoves)} probes; ${number(deep.summary.templates)} crossings; ${number(deep.summary.arrangements)} arrangements; archived one-off | ${number(deep.templates.reduce((n,t)=>n+(t.cases?.length??0),0))} representative histories |`]:[]),
    `| [assembled-pawn-deviations.json](../dist/data/assembled-pawn-deviations.json) | ${number(assembled.summary.templates)} placements across ${number(assembled.summary.positions)} positions | ${number(assembled.summary.cases??Object.values(assembled.summary.statuses).reduce((n,count)=>n+count,0))} initial pawn cases |`,
    ...(boundaries?[`| [assembled-boundary-verification.json](../dist/data/assembled-boundary-verification.json) | ${number(boundaries.summary.sources)} component sources across ${number(boundaries.summary.positions)} positions | ${number(boundaries.summary.cases)} placement/witness combinations |`]:[]),"",
    "The JSON records `coverage.outcomesByKind` for every component, `byDepth` probe totals, `arrangementCoverage` counters/limits reached and frontier counts, plus representative `cases`. Search settings reside in `options` and each row's `effectiveOptions`. "+
      "The summaries account for every probe; a separate history for every probe was deliberately not stored. Reading those counters or replaying a retained case needs no search. "+
      "Browsing other individual probes reconstructs search prefixes and is not an archive-only inspection; automated extended paging requires the explicit request above. "+
      "Local compressed checkpoints preserve unfinished search state, not a complete historical probe log, and stay outside the served website.","",
    "## Inspectable records","",
    `The artifact retains **${number(retained)} representative witnesses**, with up to ${number(settings.maxCases)} case kinds per component. `+
      "This is a storage limit, not the number of searched probes. In the [Black deviation review](../dist/black-deviation-review.html), "+
      "**Browse tested scenarios** computes pages of 50 individual outcomes in a worker, including ordinary moves, captures and nonterminal continuations. "+
      "The worker replays the bounded search to the requested page; the browser does not download every move history.","",
    "Use the [manual sandbox](../dist/black-deviation-sandbox.html) to continue an experiment with your own Black moves, "+
      "and the [guardian inspector](../dist/white-guardian-review.html) to inspect the compact White response roles. "+
      "Region overlays show authored geometric interior, finite entry rays through their first White cap, special entrance thresholds and allowed transit; uncertain regions remain explicit.","",
    "## Altered JZ phases and connected corridors","",
    "JZ is tested intact and with the critical pawn at `(26,51)`, `(76,51)`, or both absent, crossed with every authored local phase. "+
      "The absence is an explicit initial condition, not an asserted earlier capture sequence. JZ and Black-input outward-facing pockets use their authored entrance/exterior thresholds.","",
    "The WHITE-input entrance and horizontal connector tests include a concrete entrance–connector–connector–exit chain. "+
      "Each neighboring Black actor can move; White guardian exceptions retain their original component coordinates. "+
      "Crossing a template seam is a continuation, not an automatic escape. Unresolved departures beyond the joined fixture remain explicit. "+
      "Gate-guard deferral annotations currently identify the primary component's pawns; a neighboring guard push can be labelled continued instead of deferred, without changing its explored moves.","",
    "## Guardian identities and HALT","",
    "Surviving White guardians continue to capture after moving. Their original identity, role, stationary exceptions and priority remain attached to the piece; "+
      "another piece arriving on a captured guardian's old square does not inherit its identity. The live strategy, sandbox and audit share these rules.","",
    "HALT includes both intact pre-arrival king phases and four phases with the actual state queen after capturing the entrance pawn. "+
      "Its authored threat is `Q(24,16) → (25,15)`, the manuscript's Qn16 move, followed by a king capture under the viewer's ending convention. "+
      "The removed-pawn fixtures retain this queen. Current invariant checks can reject a setup or stop a continuation before that ending; legal Black moves are never filtered to hide a failure.","",
    ...(report.invariants?.originalBlackImmobility?[
      "HALT is subject to the same strict rule: `K(25,19) → (25,18)` makes `R(25,20) → (25,19)` available. " +
      "This is a recorded construction failure, even if White could subsequently capture the king. No HALT exception is granted.","",
    ]:[]),
    ...(report.invariants?.originalBlackImmobility&&failures.some(t=>["transitions/transition_entrance_r_with_white_input.txt","transitions/horizontal_white_input_connector.txt"].includes(t.source))?[
      "The WHITE-input entrance and connector share another retained failure. After the original gate bishop from `(22,15)` reaches `(35,44)`, " +
      "the only legal White capture is `P(36,43)×B(35,44)`, and the bishop is undefended. Black then plays `P(36,44)–(36,43)`, " +
      "giving the originally immobile bishop on `(37,45)` a move to `(36,44)`. The decisive squares lie inside the entrance, so a clipped boundary does not cause this failure. " +
      "The earlier bishop journey uses abstract White waits: this is a failure of the partial capture-only policy, not a proof that every White strategy fails or that the assembled game reaches this position. " +
      "The connector record is the same mechanism in translated joined geometry.","",
    ]:[]),
    "## Pawn movement and continued crossing entries","",
    "A pawn succeeds only after reaching its original component's actual bottommost row and surviving White's response. The semantic interior/exterior mask and a joined fixture's distant bottom do not replace that row. "+
      "Register queens are permitted inside all four pipe crossings; those entries remain live and their subsequent moves, sacrifices and pawn continuations are explored.","",
    "Replacing every pawn run with one long move is not equivalent: an intermediate pawn position can unblock one queen route while the final pawn position blocks another. "+
      "The implementation only combines scheduling for a unique quiet pawn push after all reserve queens are used. It still records and evaluates every intermediate Black move and White response, "+
      "stopping compression when another move, a capture, a reply or a resource limit intervenes. Ordinary plies and every legal interleaving remain represented.","",
    ...(deep?[
      "## Extended pipe-crossing follow-through","",
      `The separately loaded [extended report](../dist/data/black-deviation-deep-audit.json) covers **${number(deep.summary.templates)} crossings** and **${number(deep.summary.arrangements)} arrangements**, `+
        `including the exact two previously retained Pipe-R entry witnesses. It evaluates **${number(deep.summary.blackMoves)} Black probes**, **${number(deep.summary.pawnMoves)} pawn moves**, `+
        `**${number(deep.summary.pawnCaptures)} pawn captures**, and **${number(deep.summary.permittedCrossingEntries)} permitted interior queen entries**. `+
        `It records **${number(deep.summary.failures)} failures** and **${number(deep.summary.pawnBottomEscapes)} surviving bottom-row arrivals**.`,"",
      `There are **${number(deep.summary.exhaustedClosedStates)} closed states with all register resources used** and **${number(deep.summary.frontierRemaining)} pending states**, `+
        `plus **${number(deep.summary.frontierDropped)} states omitted at explicit limits**. A closed branch does not certify the other branches. `+
        "The prefix arrangements are conditional continuations of exact earlier lines; their initial probes mean every next move from that supplied position, not exhaustive histories leading to it.","",
      `Extended per-arrangement limits: ${number(deep.options.maxPlies)} plies, ${number(deep.options.maxNodes)} additional expanded states, `+
        `${number(deep.options.maxEdges)} continuation probes and ${number(deep.options.maxFrontier)} pending states. `+
        "Select **Extended pipe crossings** in the reviewer to read its saved summaries and replay retained witnesses. Do not start automated probe paging without an explicit request.","",
      ...probeCoverage(deep.templates),
      "| Component / starting phase | Seed Black turns | Depth reached | Continuation probes | Closed with queens used | Pending | Omitted |",
      "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
      ...deep.templates.flatMap(t=>t.coverage.arrangementCoverage.map(a=>`| ${cell(t.source.replace(/\.txt$/,""))} / ${cell(a.id)} | ${number(a.seedBlackTurns)} | ${number(a.depthReached)} | ${number(a.continuationEdges)} | ${number(a.exhaustedClosedStates)} | ${number(a.frontierRemaining)} | ${number(a.frontierDropped)} |`)),"",
      "Compressed frontier checkpoints stay in ignored `.tmp/deviation-checkpoints/`; the website receives only this small report and its representative witnesses. "+
        "The checkpoint preserves every pending actor state, original guardian identity and scheduler cursor. Increasing only the edge budget reproduces uninterrupted probe order; engine or other search-setting changes invalidate that checkpoint for a future explicitly requested run.","",
      "Historical continuation command, retained for provenance only; execute it only after an explicit request for another extended run:","","```powershell",
      deep.templates[0]?.continuation?.resumeCommand??"node tools/compile-black-deviation-audit.js --deep-pipes --resume-deep --max-edges 800000","```","",
      "A node/frontier/depth bound cannot be repaired by increasing edges alone. A future explicitly requested investigation may need a fresh profile with larger `--max-nodes`, `--max-frontier` or `--max-plies`; "+
        "states previously omitted remain explicitly unresolved. `--deep-pipes --check` performs the whole search again despite not writing checkpoints, so it requires the same explicit request. "+
        "If later code or geometry changes make this archive stale, document that limitation instead of regenerating it automatically.",""
    ]:[]),
    "## Initial assembled pawn check","",
    `The separate assembled check inspected **${number(assembled.summary.templates)} representative template placements** across `+
      `**${number(assembled.summary.positions)} small positions**. It recorded **${number(assembled.summary.statuses["deferred-gate-guard"])} deferred gate-guard pushes**, `+
      `**${number(assembled.summary.statuses["recapturable-in-assembly"])} moves recapturable in assembly**, and `+
      `**${number(assembled.summary.statuses["continuation-required"])} moves needing further continuation analysis**.`,"",
    "This initial check does not follow pawn continuations to the bottom boundary. Designated guard pushes, including INC `(17,41) → (17,40)` and `(101,41) → (101,40)`, "+
      "require no immediate White response; their state-queen obligation is deferred until arrival at the changed gate.","",
    "## Assembled boundary verification","",
    ...(boundaries?[`The independent boundary replay checked **${number(boundaries.summary.cases)} placement/witness combinations** across `+
      `**${number(boundaries.summary.sources)} template sources** and **${number(boundaries.summary.positions)} bundled positions**. `+
      `It found **${number(boundaries.summary.statuses["illegal-in-assembly"])} moves or histories invalid in the actual neighboring geometry**, `+
      `**${number(boundaries.summary.statuses["recapturable-in-assembly"])} immediate permitted recaptures**, and `+
      `**${number(boundaries.summary.statuses["confirmed-escape-in-assembly"])} confirmed departures beyond the assembled position bounds**.`,"",
      "Every initially legal isolated bishop/rook/king boundary move within the audit rim is included, together with all retained boundary continuations. "+
      "The apparent horizontal-corridor bishop exits land on, or pass through, Black pawns belonging to the next connector or exit. "+
      "LEFT-WHITE cases without a bundled occurrence use a concrete chain independently checked against the construction's path attachments.","",
      "A surviving actor is followed through actual neighboring geometry, with up to 64 expanded states, four further Black moves and 4,096 continuation probes. "+
      "A limited search or containment of that actor alone does not rule out another Black piece unlocking it. "+
      `Missing sources: ${boundaries.summary.missingSources.length?boundaries.summary.missingSources.map(cell).join(", "):"none"}. `+
      "The complete evidence is in [assembled-boundary-verification.json](../dist/data/assembled-boundary-verification.json).",""]:
      ["No assembled boundary report was supplied to this rendering.",""]),
    "## Component findings","",
    `Component statuses: **${number(summary.statuses.failure)} failure**, **${number(summary.statuses.inconclusive)} inconclusive**, `+
      `**${number(summary.statuses["context-required"])} context required**, and **${number(summary.statuses["bounded-no-counterexample"])} bounded no counterexample**.`,"",
    `**${number(failures.length)} components have recorded failures**. Counts include invalid setups and can repeat the same issue across arrangements. `+
      "A defended probe does not close other branches, and a component with missing context or unfinished work is not certified. "+
      "Pipe-crossing register-queen entries are permitted continuations. "+
      "HALT records the actual state queen and its authored continuation; its before-arrival phases retain the entrance pawn.","",
    "| Component | Result | All probes | Failures including setups | Deferred probes | Pending states | Omitted states | Search complete |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |",
    ...included.map(t=>`| ${cell(t.source.replace(/\.txt$/,""))} | ${t.status} | ${number(t.coverage.blackMoves)} | ${number(t.coverage.failures)} | ${number(t.coverage.deferred)} | ${number(t.coverage.frontierRemaining)} | ${number(t.coverage.frontierDropped)} | ${t.coverage.searchComplete?"Yes":"No"} |`),"",
    "## Representative failure witnesses","",
    "Each row selects one saved witness for a component/finding pair. Its prefix preserves earlier captures, guardian displacements and queen resources. "+
      "Use its witness ID to locate the exact sequence in the reviewer. Alternative earlier White replies or assembled geometry can change the outcome.","",
    "| Component | Finding | Final Black move | Witness | Qualification |",
    "| --- | --- | --- | --- | --- |",
  ];
  let failureRows=0;
  for(const t of failures) {
    const kinds=new Set();
    for(const c of t.cases.filter(c=>c.status==="failure")) {
      if(kinds.has(c.kind))continue;kinds.add(c.kind);failureRows++;
      const move=finalBlack(c);
      lines.push(`| ${cell(t.source.replace(/\.txt$/,""))} | ${cell(c.kind)} | ${move?`(${move.from}) → (${move.to})`:"See witness"} | \`${cell(c.id)}\` | ${cell(qualifications(t,c))} |`);
    }
  }
  if(!failureRows)lines.push("| — | No retained failure witness | — | — | Consult coverage for unfinished obligations. |");
  const crossingFailures=failures.filter(t=>/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(t.source)&&t.cases.some(c=>c.status==="failure"&&c.manuscriptException));
  if(crossingFailures.length)lines.push("",
    "The retained pipe-crossing findings are failures of the stronger queen-exclusion test. The manuscript explicitly permits register queens on free internal crossing squares; "+
    "these entries alone do not contradict its containment claim for Black pawns. The recorded sequences retain earlier sacrifices and pawn moves, and do not establish that the exterior approaches are reachable from a particular assembled register position.");
  if(failures.some(t=>t.cases.some(c=>c.status==="failure"&&reviewedBlackInputReply(t,c))))lines.push("",
    "The reviewed Black-input witness reaches `(34,79)` after the policy waits at `(35,79)`. At that earlier point, "+
    "the White queen on `(36,78)`, displaced from `(37,77)`, can capture the register queen. This is a missing policy response, "+
    "not a construction counterexample. See the [supported displaced-guardian regression](black-deviations.md#displaced-guardian-regression).");
  lines.push("","See [scope and failure criteria](black-deviations.md) and [White guardian roles](white-guardian-roles.md) for interpretation. "+
    "Passing implementation tests verify legal replay and reproducible reports; they do not convert these findings into locality or winning-strategy proofs.","");
  return lines.join("\n");
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const [report,assembled,boundaries,deep]=await Promise.all(["black-deviation-audit.json","assembled-pawn-deviations.json","assembled-boundary-verification.json","black-deviation-deep-audit.json"].map(async name=>
    JSON.parse(await readFile(new URL(`../dist/data/${name}`,import.meta.url),"utf8"))));
  const output=new URL("../docs/black-deviation-results.md",import.meta.url),text=blackDeviationMarkdown(report,assembled,boundaries,deep);
  if(process.argv.includes("--check")) {
    if(await readFile(output,"utf8")!==text)throw new Error("Black deviation results document is stale; run npm run audit:black:report.");
  } else await writeFile(output,text);
  console.log(`Reported ${report.summary.templates} inventory templates.`);
}
