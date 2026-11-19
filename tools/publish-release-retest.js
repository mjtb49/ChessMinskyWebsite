import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {decodeAuditReport} from "../dist/audit-report-view.js";
import {auditWhiteQueenRelease, whiteQueenReleaseArrangements, combineWhiteQueenReleasePhases, compileWhiteQueenReleaseAudit,
  inventoryWhiteQueenInteriorSetups, packWhiteQueenReleaseAudit, summarizeWhiteQueenReleaseAudit} from "../dist/white-queen-release-audit.js";
import {horizontalDeviationContexts, localAuditArrangements} from "../dist/black-deviation-audit.js";
import {deviationRegions} from "../dist/black-deviation-regions.js";
import {programmedReleaseScope, releaseAuditRuntimeFingerprint, releaseExampleIds} from "./compile-white-queen-release-audit.js";
import {publishAuditReport} from "./compact-audit-publication.js";

// Input paths name independently collected, single-projection rows. A row
// retains its actual runtime even when another component changes afterwards.
const files = process.argv.slice(2);
const load = async file => JSON.parse(await readFile(file, "utf8"));
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const replayDigest = row => digest(JSON.stringify([row.arrangements,row.cases]));
const {templates} = await load(new URL("../dist/data/templates.json", import.meta.url));
if (files[0] === "--check-projection") {
  const [,source,id] = files;
  const report = decodeAuditReport(await load(new URL("../dist/data/white-queen-release-retest.json", import.meta.url)));
  const component = report.templates.find(t => t.source === source);
  const saved = component?.coverage.arrangementCoverage.find(p => p.id === id);
  if (!saved) throw new Error("Supply a component source and an exact projection ID from the retest.");
  const template = templates.find(t => t.source === source);
  const bases = whiteQueenReleaseArrangements(templates).get(source);
  const base = bases.find(a => a.id === saved.originalArrangementId);
  const context = horizontalDeviationContexts(template,templates)[0];
  const regions = deviationRegions(template,bases.map(a => a.stateQueenOrigin));
  const {phaseOptions, ...defaults} = component.effectiveOptions;
  const options = {...defaults, ...phaseOptions[source][id], arrangementFilter:id};
  const row = auditWhiteQueenRelease(template,[context ? {...base,context} : base],options,{regions});
  // Raw rows include diagnostic queue counts that the publication strips.
  const packed = packWhiteQueenReleaseAudit({templates:[row]});
  assert.deepEqual(packed.templates[0].coverage.arrangementCoverage,[saved]);
  assert.equal(replayDigest(row),report.replayDigests[source][id],"The collected setups and unsampled physical witnesses must reproduce.");
  console.log(`Verified ${source} / ${id}: ${saved.blackMoves} Black replies.`);
  process.exit(0);
}
const baselineFile = files[0] === "--baseline" ? files.splice(0,2)[1] :
  new URL("../dist/data/white-queen-release-audit.json", import.meta.url);
const baselineBytes = await readFile(baselineFile);
const baseline = decodeAuditReport(JSON.parse(baselineBytes));
const expected = new Map();
for (const template of baseline.templates) {
  for (const phase of template.coverage.arrangementCoverage) {
    const entrance = /^transitions\/transition_entrance_[lr]_with_white_input\.txt$/.test(template.source);
    const jzControl = template.source === "state_blocks/jz.txt" && phase.id.endsWith("/interior-5") &&
      ["release-4", "release-4-critical-both-absent"].includes(phase.originalArrangementId);
    if (entrance || phase.failures || phase.pendingPositions || phase.unresolvedByKind?.["release-planning-limit"] || jzControl)
      expected.set(template.source + "\n" + phase.id, phase);
  }
}
assert.equal(files.length, expected.size, "Supply both complete WHITE entrances, prior unresolved projections and both JZ controls.");
const current = await releaseAuditRuntimeFingerprint();
const rows = new Map(), runtimes = new Map(), sourceControls = new Map(), replayDigests = {};
const options = {...baseline.options, phaseOptions:{}};
const controls = ["searchOrder","stopAfterCounterexample","isolateInteriors","allowBlackPass"];
for (const file of files) {
  const {fp, source, sha, row} = await load(file);
  assert.match(fp, /^[a-f0-9]{64}$/);
  assert.equal(sha, digest(JSON.stringify(row)));
  assert.equal(source, row.source);
  assert.equal(row.coverage.arrangementCoverage.length, 1);
  const phase = row.coverage.arrangementCoverage[0];
  const key = source + "\n" + phase.id;
  const previous = expected.get(key);
  assert.ok(previous, `Unexpected or duplicate projection ${key}`);
  expected.delete(key);
  assert.ok(phase.effectiveOptions.maxEdges >= previous.effectiveOptions.maxEdges);
  // A standalone collection can use a different traversal order from its
  // predecessor. The order affects the finishing cache and depth counters.
  const recorded = row.effectiveOptions;
  const arrangement = row.arrangements[0];
  const overrides = recorded.phaseOptions?.[source];
  const limits = {...recorded, ...overrides?.[arrangement.originalReleaseArrangementId],
    ...overrides?.[arrangement.originalArrangementId], ...overrides?.[phase.id]};
  const traversal = Object.fromEntries(controls.map(field => [field,recorded[field]]));
  if (!sourceControls.has(source)) sourceControls.set(source,traversal);
  const projection = Object.fromEntries(Object.keys(phase.effectiveOptions).map(field => [field,limits[field]]));
  options.phaseOptions[source] ??= {};
  options.phaseOptions[source][phase.id] = {...projection, ...traversal,
    planningRetryLevels:phase.planningRetryLevels, edgeSchedule:limits.edgeSchedule??[]};
  if (!rows.has(source)) rows.set(source, []);
  rows.get(source).push(row);
  replayDigests[source] ??= {};
  replayDigests[source][phase.id] = replayDigest(row);
  const group = fp + "\n" + source;
  if (!runtimes.has(group)) runtimes.set(group, {fingerprint:fp, node:process.versions.node, source, projectionIds:[]});
  runtimes.get(group).projectionIds.push(phase.id);
}
assert.equal(expected.size, 0);
const report = compileWhiteQueenReleaseAudit(templates, options, () => {}, {includeSource:() => false});
const setupArrangements = localAuditArrangements(templates).arrangements;
report.templates = baseline.templates.filter(t => rows.has(t.source)).map(template => {
  const order = new Map(template.coverage.arrangementCoverage.map((p, i) => [p.id, i]));
  const phases = rows.get(template.source).sort((a,b) => order.get(a.arrangements[0].id) - order.get(b.arrangements[0].id));
  const component = combineWhiteQueenReleasePhases(phases);
  const geometry = templates.find(t => t.source === template.source);
  component.coverage.setupInventory = inventoryWhiteQueenInteriorSetups(geometry,setupArrangements.get(template.source)??[]);
  component.effectiveOptions = {...options, ...sourceControls.get(template.source),
    phaseOptions:{[template.source]:options.phaseOptions[template.source]}};
  return component;
});
report.summary = summarizeWhiteQueenReleaseAudit(report.templates);
report.scope = programmedReleaseScope(report.scope);
report.replayDigests = replayDigests;
report.scope.retest = "Both complete WHITE-input entrance inventories, all prior planning- or budget-limited projections and two JZ Interior 5 release-4 controls.";
report.scope.baselinePublicationSha256 = digest(baselineBytes);
const groups = [...runtimes.values()];
const primary = groups.find(group => group.fingerprint === current) ??
  groups.reduce((a,b) => a.projectionIds.length >= b.projectionIds.length ? a : b);
report.collectionRuntime = {fingerprint:primary.fingerprint, node:primary.node};
const additional = groups.filter(group => group.fingerprint !== primary.fingerprint);
if (additional.length) report.collectionRuntime.additionalRuntimes = additional;
const packed = packWhiteQueenReleaseAudit(report);
const published = await publishAuditReport({report:packed, output:resolve("dist/data/white-queen-release-retest.json"),
  archiveDirectory:"audit-results", extraCaseIds:releaseExampleIds(packed)});
console.log(JSON.stringify({archive:published.archivePath, bytes:published.bytes, summary:report.summary}));
