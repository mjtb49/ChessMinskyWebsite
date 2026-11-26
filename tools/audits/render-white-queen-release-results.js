import {readFile,writeFile} from "node:fs/promises";
import {decodeAuditReport} from "../../src/review/deviations/audit-report-view.js";
import {deviationReplay} from "../../src/review/deviations/black-deviation-review.js";
import {localAuditSetup,scopedBlackReplies} from "../../src/analysis/components/interior-analysis.js";
import {releaseInteriorLabel} from "../../src/ui/interior-area-view.js";

const report=decodeAuditReport(JSON.parse(await readFile(new URL("../../src/data/white-queen-release-audit.json",import.meta.url),"utf8")));
const number=value=>value.toLocaleString("en-US");
const scopes=new Map(),categories=["Closed","Context","Input","Policy","Open","Failure"];
const counts=phases=>phases.reduce((n,p)=>{
  const status=p.outcomesByStatus;
  const key=p.failures?"Failure":p.inconclusive?"Open":status["unsupported-policy"]?"Policy":status["context-required"]?"Context":status["choice-required"]?"Input":"Closed";
  n[key]++;return n;
},Object.fromEntries(categories.map(key=>[key,0])));
const starts=report.templates.flatMap(t=>t.coverage.arrangementCoverage);
const total=counts(starts),{summary,publication}=report;
const startsWith=status=>starts.filter(p=>p.outcomesByStatus[status]>0).length;
const countKind=kind=>report.templates.reduce((n,t)=>n+(t.coverage.outcomesByKind[kind]??0),0);
const selectedInterior=id=>id.includes("/interior-");
for(const phase of starts)for(const [id,area] of Object.entries(phase.byReleaseInterior)){
  const type=selectedInterior(id)?"Selected original interior":id;
  const row=scopes.get(type)??{moves:0,passes:0,pending:0,context:0,input:0};
  row.moves+=area.blackMoves;row.passes+=area.abstractBlackPasses;
  row.pending+=area.outcomesByKind["pending-frontier"]??0;
  row.context+=area.outcomesByStatus["context-required"]??0;row.input+=area.outcomesByStatus["choice-required"]??0;scopes.set(type,row);
}
const successKinds=new Set(["non-state-queen-liberated","first-non-state-queen-move","black-king-captured"]);
const selectedOutcomes=phase=>Object.entries(phase.byReleaseInterior).filter(([id])=>selectedInterior(id)).flatMap(([,area])=>Object.entries(area.outcomesByKind));
const exhaustedCommitted=starts.filter(p=>!p.pendingPositions&&!p.inconclusive&&!p.counterexampleStops&&selectedOutcomes(p).some(([,count])=>count>0));
const committedPasses=exhaustedCommitted.filter(p=>selectedOutcomes(p).every(([kind,count])=>!count||successKinds.has(kind)));
const committedPassesWithEarlierStops=committedPasses.filter(p=>{
  const before=p.byReleaseInterior["before-capture"]?.outcomesByStatus??{};
  return before["context-required"]||before["choice-required"];
});
const rows=report.templates.filter(t=>t.arrangements.length);
const blackInputCrossing=rows.find(t=>t.source==="state_blocks/black_input_gate.txt")?.coverage.arrangementCoverage.find(p=>p.id==="release-14");
const budgets=new Map();
for(const phase of starts){
  const {maxEdges,maxNodes,maxPlies}=phase.effectiveOptions;
  const key=[maxEdges,maxNodes,maxPlies].join(",");
  const bucket=budgets.get(key)??{maxEdges,maxNodes,maxPlies,starts:0,open:0};
  bucket.starts++;
  if(phase.pendingPositions)bucket.open++;
  budgets.set(key,bucket);
}
const reuse=report.collectionRuntime.verifiedReuse;
const reusedStarts=reuse?Object.values(reuse.phases).reduce((sum,ids)=>sum+ids.length,0):0;
const reuseNote=[];
if(reuse){
  if(reuse.measurements){
    reuseNote.push(`${starts.length-reusedStarts} of the ${starts.length} starts were collected on the recorded collection runtime. ${reusedStarts} earlier measurements were verified equivalent through their recorded limits.`);
    for(const [runtime,components] of Object.entries(reuse.measurements)){
      const measured=Object.values(components).reduce((n,phases)=>n+Object.keys(phases).length,0);
      reuseNote.push(`- ${measured} ${measured===1?"start was":"starts were"} measured with runtime \`${runtime}\`.`);
    }
  }else reuseNote.push(`${reusedStarts} of the ${starts.length} starts were collected with runtime \`${reuse.sourceRuntime.fingerprint}\` and verified equivalent through their recorded limits.`);
  reuseNote.push("The collection record gives the following rationale.", `> ${reuse.rationale}`,
    `The public provenance lists every reused start. The full comparison and per-start evidence hashes are saved in \`${reuse.archivePath}\`.`);
}
const queues=rows.flatMap(template=>template.coverage.arrangementCoverage.filter(p=>p.pendingPositions).map(phase=>{
  const [areaId,area]=Object.entries(phase.byReleaseInterior).sort((a,b)=>(b[1].outcomesByKind["pending-frontier"]??0)-(a[1].outcomesByKind["pending-frontier"]??0))[0];
  return {template,phase,areaId,count:area.outcomesByKind["pending-frontier"]};
})).sort((a,b)=>b.phase.pendingPositions-a.phase.pendingPositions);
const queueSections=[];
if(queues.length){
  const componentQueues=[];
  for(const template of rows){
    const open=template.coverage.arrangementCoverage.filter(phase=>phase.pendingPositions);
    if(!open.length)continue;
    const byScope=new Map();
    for(const phase of open)for(const [id,area] of Object.entries(phase.byReleaseInterior)){
      const pending=area.outcomesByKind["pending-frontier"]??0;
      if(pending)byScope.set(id,(byScope.get(id)??0)+pending);
    }
    const total=open.reduce((sum,phase)=>sum+phase.pendingPositions,0);
    const [largest]=[...byScope].filter(([id])=>selectedInterior(id)).sort((a,b)=>b[1]-a[1]);
    const interior=largest?`${releaseInteriorLabel(largest[0],template)} (${number(largest[1])})`:"None selected";
    componentQueues.push(`| \`${template.source}\` | ${open.length} | ${number(total)} | ${number(byScope.get("before-capture")??0)} | ${interior} |`);
  }
  queueSections.push("### Where replies remain untested",
    "The last column gives the largest queue belonging to a single selected interior. In those positions Black can only pass or move a piece that originated in that interior.",
    ["| Component | Open starts | Queued positions | Before the first pawn capture | Selected interior with the most queued positions |",
      "|---|---:|---:|---:|---|",...componentQueues].join("\n"));
  queueSections.push("### Largest remaining queues",["| Component and start | Black actions tested | Queued positions | Scope with the most queued positions |",
    "|---|---:|---:|---|",...queues.slice(0,6).map(({template,phase,areaId,count})=>
      `| \`${template.source}\` · \`${phase.id}\` | ${number(phase.blackMoves)} | ${number(phase.pendingPositions)} | ${releaseInteriorLabel(areaId,template)} (${number(count)}) |`)].join("\n"));
  let example;
  for(const {template,phase,areaId} of queues){
    const item=template.cases.find(c=>c.arrangementId===phase.id&&c.kind==="pending-frontier"&&c.releaseArea===areaId&&c.pendingBlackReplyCursor);
    if(!item)continue;
    const board=deviationReplay({template,item},item.witness.length).board;
    const replies=scopedBlackReplies(board,item.bounds,{scope:item.interiorScope,history:item.witness,allowBlackPass:Boolean(item.allowBlackPass),registerQueens:false,
      protectedQueenOrigins:localAuditSetup(item.pieces??template.pieces).protectedQueenOrigins}).slice(item.pendingBlackReplyCursor.offset);
    const kinds=new Set(),moves=[];
    for(const move of replies){
      const kind=move.pass?"pass":move.piece;
      if(kinds.has(kind))continue;
      kinds.add(kind);
      moves.push(move.pass?"a Black pass":`${({pawnsB:"a pawn",bishopsB:"a bishop",knightsB:"a knight",rooksB:"a rook",queensB:"a queen",kingsB:"the king"})[kind]} from (${move.from}) to (${move.to})`);
    }
    if(!moves.length)continue;
    const description=`One recorded position in \`${template.source}\`, \`${phase.id}\`, reaches ply ${item.witness.length} with ${replies.length} untested Black ${replies.length===1?"reply":"replies"}. The remaining choices include ${new Intl.ListFormat("en").format(moves)}. The reviewer can replay the position and display each untested move.`;
    example??=description;
    if(moves.length>1){example=description;break;}
  }
  if(example)queueSections.push(example);
}
const entranceRows=[];
for(const hand of ["l","r"]){
  const row=rows.find(t=>t.source==="transitions/transition_entrance_"+hand+"_with_white_input.txt");
  if(!row)continue;
  for(const [id,stage] of [["release-5","Repeat entry"],["release-7","Repeat crossing"],["release-8","Before Q×(38,41)"]]){
    const p=row.coverage.arrangementCoverage.find(phase=>phase.id===id);
    if(!p)continue;
    const before=p.byReleaseInterior["before-capture"]?.outcomesByStatus??{};
    const outcomes=p.outcomesByKind;
    entranceRows.push([hand==="l"?"Left":"Right",stage,id,number(p.blackMoves),number(outcomes["non-state-queen-liberated"]??0),
      number(outcomes["first-non-state-queen-move"]??0),number(before["context-required"]??0),number(p.pendingPositions)].join(" | "));
  }
}
const sections=[
  "# White queen release results",
  `The current collection checked ${number(summary.blackMoves)} Black actions from ${starts.length} authored starts in ${rows.length} components. ${total.Closed} starts closed on every branch. The search found unresolved positions in ${starts.filter(p=>p.inconclusive).length} starts, a missing White response in ${startsWith("unsupported-policy")}, a branch requiring adjoining geometry in ${startsWith("context-required")} and an input choice in ${startsWith("choice-required")}. A start can have several kinds of stop. The search recorded ${total.Failure} starts with a played counterexample. Across the tested branches White liberated an original non-state queen ${number(countKind("non-state-queen-liberated"))} times, moved one ${number(countKind("first-non-state-queen-move"))} times and captured the Black king ${number(countKind("black-king-captured"))} times. [Review the replays](https://mjtb49.github.io/ChessMinskyWebsite/black-deviation-review.html?report=release) · [Compact data](../src/data/white-queen-release-audit.json)`,
  "## What the test covers",
  "Each start appears once. Before the state queen first captures a Black pawn, every local Black actor can reply. That capture commits the branch to the pawn’s original interior. From then on, Black can pass or move a surviving actor that originated in that same interior. For example, the JZ state queen’s capture from (68,55) onto (65,52) selects Interior 5. The capture can select a different interior from the queen’s starting square or the wall she opens. Where there is no interior partition, all local actors remain eligible. An unassigned pawn in a partitioned component requires more context.",
  "The full supplied position remains on the board. Every actual ply receives the confinement, original-piece immobility and mandatory-reply checks. A newly available legal move of an original blockaded non-state queen closes the branch. A compulsory guardian recapture takes precedence. The possible queen move is recorded separately from played plies. An actual non-state queen move or capture of the Black king also closes a branch. Register queens are tested in their separate attack audit.",
  "## Results by component",
  "Each start appears in exactly one column. A played failure takes precedence, followed by an open search, missing White policy, missing adjoining context and external input. Closed means every branch in the declared finite model reached an endpoint. The compact data retains all branch outcomes when a start has several kinds of stop.",
  ["| Component | Starts | Closed | Context | Input | Policy | Open | Failure | Black actions |","|---|---:|---:|---:|---:|---:|---:|---:|---:|",...rows.map(t=>{const phases=t.coverage.arrangementCoverage,c=counts(phases);return `| \`${t.source}\` | ${phases.length} | ${categories.map(k=>c[k]).join(" | ")} | ${number(t.coverage.blackMoves)} |`;}),`| **Total** | **${starts.length}** | ${categories.map(k=>`**${total[k]}**`).join(" | ")} | **${number(summary.blackMoves)}** |`].join("\n"),
  `The other ${summary.components-rows.length} components have no authored local start. Their setup inventory remains in the report. It records ${number(summary.interiorConfigurations)} geometric placements across all components. A possible starting placement alone does not establish a release.`,
  "## Scope and outstanding branches",
  ["| Black turn scope | Tested Black actions | Passes included | Queued positions | Context stops | Input choices |","|---|---:|---:|---:|---:|---:|",...[...scopes].map(([k,v])=>`| ${({"before-capture":"Before first pawn capture","no-interior":"Component without interiors","unknown-owner":"Pawn ownership unavailable"})[k]??k} | ${number(v.moves)} | ${number(v.passes)} | ${number(v.pending)} | ${number(v.context)} | ${number(v.input)} |`)].join("\n"),
  `In ${number(exhaustedCommitted.length)} exhausted starts, the state queen captured a pawn with a known original interior on at least one branch. **${number(committedPasses.length)} of those starts reached queen release or captured the Black king on every branch that selected an interior.** In ${number(committedPassesWithEarlierStops.length)} of them, other branches stopped for adjoining geometry or an input choice before that first pawn capture. The conditional count excludes unfinished searches and starts with no observed interior selection.`,
  `The search checked ${number(summary.rootRepliesTested)} of ${number(summary.rootRepliesTotal)} legal Black replies to the opening White moves. It left ${number(summary.pendingPositions)} queued positions. A queued position can have several legal replies. The search also recorded ${number(summary.unresolvedBranchStops)} branch stops. The review GUI includes exact per-start and per-interior counts with example lines.`,
  ["| Unresolved branch kind | Occurrences |","|---|---:|",...Object.entries(summary.unresolvedByKind).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`| \`${k}\` | ${number(v)} |`)].join("\n"),
  "A pending position has unexamined replies. A context stop reaches a component exit or an operation that requires information from the machine. A White input choice must be supplied by the player. A policy stop identifies a position where the fixed response is absent or fails its safety check.",
  ...(blackInputCrossing?[`In the BLACK Input lower crossing, White can take the gate bishop on (27,33), take the critical pawn on (22,33) and continue to (13,33). Across the whole \`release-14\` start the search tested ${number(blackInputCrossing.blackMoves)} Black actions, recorded ${number(blackInputCrossing.outcomesByStatus["unsupported-policy"]??0)} missing or unsafe White responses and left ${number(blackInputCrossing.pendingPositions)} positions queued. [BLACK Input release route](black-deviations.md)`]:[]),
  ...(entranceRows.length?[
    "## WHITE-input transition entrances",
    "The repeat-entry and repeat-crossing starts approach the same wall from (22,25) and (39,25). The third start begins on (39,42), immediately before the state queen captures (38,41). After a permitted bishop capture from the bridge on (36,41), White takes the wall pawn on (27,32) directly when safe. The liberation column counts a queen gaining a legal move. The move column counts her actual first move.",
    ["| Hand | Starting stage | Start | Black actions | Liberations | Queen moves | Context stops before capture | Queued |",
      "|---|---|---|---:|---:|---:|---:|---:|",...entranceRows.map(row=>"| "+row+" |")].join("\n")
  ]:[]),
  ...queueSections,
  "## Reproduction",
  ["| Black reply limit | Expanded position limit | Ply limit | Starts | Starts with a pending queue |","|---:|---:|---:|---:|---:|",...[...budgets.values()].sort((a,b)=>a.maxEdges-b.maxEdges||a.maxNodes-b.maxNodes||a.maxPlies-b.maxPlies).map(b=>`| ${number(b.maxEdges)} | ${number(b.maxNodes)} | ${number(b.maxPlies)} | ${b.starts} | ${b.open} |`)].join("\n"),
  `Collected with White policy ${report.whitePolicyVersion}, release audit ${report.releaseAuditVersion} and Node ${report.collectionRuntime.node}. The SHA-256 of the runtime and input geometry is \`${report.collectionRuntime.fingerprint}\`. Each start records the depth reached, counts and limits. The ordinary pipe starts use their own published bounds.`,
  ...reuseNote,
  "Run the full inventory using the limits in the current publication, or check one start against its stored counts and retained replays. The commands use two workers because a large search graph can occupy several GiB. Adjust the worker count to the available memory.",
  "\`\`\`powershell\nnode tools/audits/compile-white-queen-release-audit.js --workers 2 --phase-checkpoints audit-results/release-checkpoints\nnode tools/audits/compile-white-queen-release-audit.js --check-start state_blocks/jz.txt release-6\nnode tools/audits/compile-white-queen-release-audit.js --workers 2 --check\n\`\`\`",
  `The full unsampled report is stored locally at \`${publication.archivePath}\`. Its SHA-256 is \`${publication.originalReportHash}\`. The reviewer loads the compact publication directly. [Audit storage](audit-storage.md)`,
];
await writeFile(new URL("../../docs/white-queen-release-results.md",import.meta.url),sections.join("\n\n")+"\n");
