import test from "node:test";
import assert from "node:assert/strict";
import {EVIDENCE_REFRESH_FORMAT,evidenceRowHash,validateEvidenceRefresh,canonicalAuditEvidenceJSON,evidenceRefreshMarkdown,effectiveEvidenceRuntimeFingerprint}from "../tools/audit-evidence-refresh.js";

const hash="a".repeat(64);
function fixture(){
  const templates=[{source:"unchanged",coverage:{blackMoves:4},cases:[{witness:[{side:"B",from:[1,2],to:[1,1],piece:"pawnsB"}]}]},
    {source:"refreshed",coverage:{blackMoves:7},cases:[]}];
  return {options:{maxEdges:8},summary:{blackMoves:11},templates,evidenceRefresh:{format:EVIDENCE_REFRESH_FORMAT,
    previousRuntimeFingerprint:hash,currentRuntimeFingerprint:"b".repeat(64),previousReportHash:hash,
    refreshedSources:["refreshed"],reusedSources:["unchanged"],reusedRows:[{source:"unchanged",requestHash:hash,evidenceHash:evidenceRowHash(templates[0])}],
    changedRuntimeFiles:[{path:"dist/partition.js",beforeSha256:hash,afterSha256:"b".repeat(64)}],sourceGuardReview:"The changed branch applies only to the refreshed source."}};
}

test("selective refresh provenance preserves every canonical counter and witness",()=>{
  const report=fixture(),{evidenceRefresh,...plain}=report;
  assert.equal(validateEvidenceRefresh(report),evidenceRefresh);
  assert.equal(canonicalAuditEvidenceJSON(report),canonicalAuditEvidenceJSON(plain));
  const text=evidenceRefreshMarkdown(report).join("\n");
  assert.match(text,/1 sources rerun/);assert.match(text,/retained for 1 sources/);assert.match(text,/searches were not rerun/);
  const changed=structuredClone(report);changed.summary.blackMoves++;
  assert.notEqual(canonicalAuditEvidenceJSON(changed),canonicalAuditEvidenceJSON(report),"Only provenance may be ignored by full verification");
  changed.templates[0].cases[0].witness[0].to=[2,1];
  assert.throws(()=>canonicalAuditEvidenceJSON(changed),/retained row changed/);
});

test("selective refresh provenance rejects missing, overlapping and mismatched source evidence",()=>{
  for(const change of [r=>r.evidenceRefresh.reusedSources.push("refreshed"),r=>r.evidenceRefresh.reusedRows.pop(),
    r=>r.evidenceRefresh.reusedRows[0].requestHash="not-a-hash",r=>r.evidenceRefresh.refreshedSources=["unknown"],
    r=>r.evidenceRefresh.changedRuntimeFiles=[],r=>r.evidenceRefresh.sourceGuardReview=""]){
    const report=fixture();change(report);assert.throws(()=>validateEvidenceRefresh(report),/Invalid audit evidenceRefresh/);
  }
});

test("equivalent optimizations preserve collection fingerprints and require a connected reviewed chain",()=>{
  const report=fixture(),plain=canonicalAuditEvidenceJSON(report),collected=report.evidenceRefresh.currentRuntimeFingerprint;
  report.evidenceRefresh.runtimeEquivalences=[{fromFingerprint:collected,toFingerprint:"c".repeat(64),
    changedRuntimeFiles:[{path:"dist/coordinates.js",beforeSha256:hash,afterSha256:"d".repeat(64)}],
    justification:"Cached parsing returns a fresh array with the same numeric coordinates.",validation:["Mutation regression and exact move/result comparison passed."]}];
  assert.equal(effectiveEvidenceRuntimeFingerprint(report),"c".repeat(64));
  assert.equal(report.evidenceRefresh.currentRuntimeFingerprint,collected);
  assert.equal(canonicalAuditEvidenceJSON(report),plain);
  assert.match(evidenceRefreshMarkdown(report).join("\n"),/not rerun for those optimizations/);
  report.evidenceRefresh.runtimeEquivalences[0].fromFingerprint=hash;
  assert.throws(()=>validateEvidenceRefresh(report),/broken runtime-equivalence chain/);
});

test("partial variant deepening has an explicit scope instead of claiming a complete source rerun",()=>{
  const report=fixture();report.evidenceRefresh.refreshDescription="One projected variant was deepened; other variants and unchanged sources retain their separately identified evidence.";
  assert.equal(evidenceRefreshMarkdown(report)[0],report.evidenceRefresh.refreshDescription);
  assert.doesNotMatch(evidenceRefreshMarkdown(report).join("\n"),/sources rerun/);
  report.evidenceRefresh.refreshDescription=" ";assert.throws(()=>validateEvidenceRefresh(report),/refreshDescription/);
});

test("successive source refreshes preserve linked historical reports and runtime equivalence",()=>{
  const report=fixture(),prior=structuredClone(report.evidenceRefresh);
  prior.resultReportHash="d".repeat(64);
  prior.runtimeEquivalences=[{fromFingerprint:prior.currentRuntimeFingerprint,toFingerprint:"e".repeat(64),
    changedRuntimeFiles:[{path:"dist/parser.js",beforeSha256:hash,afterSha256:"f".repeat(64)}],
    justification:"Exact parser semantics with fresh returned arrays.",validation:["Mutation and eviction regression passed."]}];
  report.evidenceRefresh.priorRefreshes=[prior];report.evidenceRefresh.previousRuntimeFingerprint="e".repeat(64);
  report.evidenceRefresh.previousReportHash=prior.resultReportHash;report.evidenceRefresh.currentRuntimeFingerprint="c".repeat(64);
  assert.doesNotThrow(()=>validateEvidenceRefresh(report));assert.match(evidenceRefreshMarkdown(report).join("\n"),/priorRefreshes/);
  const wrongReport=structuredClone(report);wrongReport.evidenceRefresh.priorRefreshes[0].resultReportHash=hash;
  assert.throws(()=>validateEvidenceRefresh(wrongReport),/broken source-refresh history chain/);
  const wrongRuntime=structuredClone(report);wrongRuntime.evidenceRefresh.previousRuntimeFingerprint=hash;
  assert.throws(()=>validateEvidenceRefresh(wrongRuntime),/broken source-refresh history chain/);
});
