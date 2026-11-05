import {createHash} from "node:crypto";
import {decodeAuditReport,COMPACT_AUDIT_FORMAT} from "../dist/audit-report-view.js";

export const EVIDENCE_REFRESH_FORMAT="source-selective-audit-refresh/v1";
export const METADATA_REFRESH_FORMAT="source-selective-audit-refresh/v2";
export const evidenceRowHash=row=>createHash("sha256").update(JSON.stringify(row)).digest("hex");
const digest=value=>typeof value==="string"&&/^[a-f0-9]{64}$/.test(value);
const stableValue=value=>Array.isArray(value)?value.map(stableValue):value!==null&&typeof value==="object"?Object.fromEntries(Object.keys(value).sort().map(key=>[key,stableValue(value[key])])):value;
export const stableAuditJSON=value=>JSON.stringify(stableValue(value));
export const publishedAuditHash=value=>createHash("sha256").update(stableAuditJSON(value)).digest("hex");

export function validateAuditPublication(report){
  let value=report.publication;if(value===undefined)return null;
  const invalid=message=>{throw new Error(`Invalid compact audit publication: ${message}`);};
  if(value.format!==COMPACT_AUDIT_FORMAT||value.publishedHashFormat!=="sha256-stable-key-json/v1")invalid("unsupported format");
  for(const field of ["originalReportHash","fullEvidenceSha256","publishedEvidenceHash"])if(!digest(value[field]))invalid(`invalid ${field}`);
  if(!Number.isSafeInteger(value.rawByteLength)||value.rawByteLength<0)invalid("invalid original byte length");
  const decoded=decodeAuditReport(report),{publication:_publication,...evidence}=decoded;
  value=decoded.publication;
  if(publishedAuditHash(evidence)!==value.publishedEvidenceHash)invalid("published evidence digest mismatch");
  if(!Array.isArray(value.rawRowHashes)||value.rawRowHashes.length!==(decoded.templates?.length??0))invalid("missing row provenance");
  const seen=new Set();
  for(const row of value.rawRowHashes){
    if(!row||seen.has(row.source)||!digest(row.rawEvidenceHash)||!digest(row.publishedEvidenceHash))invalid("invalid row provenance");
    seen.add(row.source);const published=decoded.templates?.find(item=>item.source===row.source);
    if(!published||publishedAuditHash(published)!==row.publishedEvidenceHash)invalid(`published row changed: ${row.source}`);
  }
  if(!Array.isArray(value.sampling)||value.sampling.some(item=>!item||!Number.isSafeInteger(item.originalExamples)||!Number.isSafeInteger(item.publishedExamples)||item.originalExamples<item.publishedExamples||item.originalFailures!==item.publishedFailures))invalid("invalid example retention inventory");
  return value;
}

// Provenance is separate from deterministic audit evidence. A later full
// --check must still compare every option, result, counter and retained move;
// only this account of how unchanged source rows were reused is omitted.
export function validateEvidenceRefresh(report){
  const publication=validateAuditPublication(report);report=decodeAuditReport(report);
  const value=report.evidenceRefresh;if(value===undefined)return null;
  const invalid=message=>{throw new Error(`Invalid audit evidenceRefresh: ${message}`);};
  if(!value||![EVIDENCE_REFRESH_FORMAT,METADATA_REFRESH_FORMAT].includes(value.format))invalid("unsupported format");
  const metadataRefresh=value.format===METADATA_REFRESH_FORMAT;
  for(const name of ["previousRuntimeFingerprint","currentRuntimeFingerprint","previousReportHash"])
    if(!digest(value[name]))invalid(`${name} must be a SHA-256 digest`);
  const sourceList=name=>{
    const list=value[name];if(!Array.isArray(list)||list.some(source=>typeof source!=="string")||new Set(list).size!==list.length)invalid(`${name} must contain distinct source names`);
    return list;
  };
  const refreshed=sourceList("refreshedSources"),reused=sourceList("reusedSources");
  const sources=new Set(report.templates.map(row=>row.source)),combined=[...refreshed,...reused];
  if(sources.size!==report.templates.length)invalid("duplicate saved source rows");
  if(new Set(combined).size!==combined.length||combined.length!==sources.size||combined.some(source=>!sources.has(source)))
    invalid("refreshed and reused sources must partition the saved source inventory");
  if(!Array.isArray(value.reusedRows)||value.reusedRows.length!==reused.length)invalid("missing unchanged-row provenance");
  const recorded=new Set();
  for(const row of value.reusedRows){
    if(!row||!reused.includes(row.source)||recorded.has(row.source)||!digest(row.requestHash)||!digest(row.evidenceHash))invalid("invalid reused row identity or digest");
    recorded.add(row.source);
    const retainedHash=publication?publication.rawRowHashes.find(item=>item.source===row.source)?.rawEvidenceHash:evidenceRowHash(report.templates.find(item=>item.source===row.source));
    if(retainedHash!==row.evidenceHash)invalid(`retained row changed: ${row.source}`);
    if(metadataRefresh&&(!digest(row.previousEvidenceHash)||!digest(row.retainedContinuationHash)
      ||!Array.isArray(row.refreshedFields)||row.refreshedFields.length!==2
      ||row.refreshedFields[0]!=="entranceExposure"||row.refreshedFields[1]!=="overallStatus"))invalid("missing continuation-reuse provenance");
    if(metadataRefresh&&!publication){
      const {entranceExposure:_exposure,overallStatus:_overall,...continuation}=report.templates.find(item=>item.source===row.source);
      if(evidenceRowHash(continuation)!==row.retainedContinuationHash)invalid(`retained continuation changed: ${row.source}`);
    }
  }
  if(metadataRefresh){
    // v2 records the old aggregate runtime digest without pretending that an
    // unavailable per-file snapshot was retained. Only structural row metadata
    // is regenerated; continuation reuse is explicitly reviewed and hashed.
    if(!Array.isArray(value.reviewedRuntimeFiles)||!value.reviewedRuntimeFiles.length||value.reviewedRuntimeFiles.some(file=>
      !file||typeof file.path!=="string"||!digest(file.afterSha256)||typeof file.review!=="string"||!file.review.trim()))invalid("missing reviewed current runtime files");
    if(value.previousRuntimeSnapshotAvailable!==false)invalid("v2 must disclose the unavailable previous per-file runtime snapshot");
    if(typeof value.refreshDescription!=="string"||!value.refreshDescription.trim())invalid("v2 must explicitly describe refreshed metadata and retained continuation evidence");
  }else if(!Array.isArray(value.changedRuntimeFiles)||!value.changedRuntimeFiles.length||value.changedRuntimeFiles.some(file=>
    !file||typeof file.path!=="string"||!digest(file.beforeSha256)||!digest(file.afterSha256)))invalid("missing reviewed runtime change hashes");
  if(typeof value.sourceGuardReview!=="string"||!value.sourceGuardReview.trim())invalid("missing source-specific change review");
  if(value.refreshDescription!==undefined&&(typeof value.refreshDescription!=="string"||!value.refreshDescription.trim()))
    invalid("refreshDescription must describe the actual refreshed scope");
  if(value.runtimeEquivalences!==undefined){
    if(!Array.isArray(value.runtimeEquivalences))invalid("runtimeEquivalences must be an array");
    let previous=value.currentRuntimeFingerprint;
    for(const step of value.runtimeEquivalences){
      if(!step||step.fromFingerprint!==previous||!digest(step.toFingerprint)||step.toFingerprint===previous)invalid("broken runtime-equivalence chain");
      if(!Array.isArray(step.changedRuntimeFiles)||!step.changedRuntimeFiles.length||step.changedRuntimeFiles.some(file=>
        !file||typeof file.path!=="string"||!digest(file.beforeSha256)||!digest(file.afterSha256)))invalid("missing equivalent-runtime file hashes");
      if(typeof step.justification!=="string"||!step.justification.trim()||!Array.isArray(step.validation)||!step.validation.length
        ||step.validation.some(item=>typeof item!=="string"||!item.trim()))invalid("missing equivalence argument or validation");
      previous=step.toFingerprint;
    }
  }
  if(value.priorRefreshes!==undefined){
    if(!Array.isArray(value.priorRefreshes))invalid("priorRefreshes must be a chronological array");
    for(const [index,prior]of value.priorRefreshes.entries()){
      // Historical row hashes refer to the preserved earlier report, not to
      // today's rows. Validate their schema and chain without pretending a
      // later source refresh left those old rows byte-identical.
      if(!prior||prior.format!==EVIDENCE_REFRESH_FORMAT||prior.priorRefreshes!==undefined)invalid("invalid historical refresh record");
      for(const name of ["previousRuntimeFingerprint","currentRuntimeFingerprint","previousReportHash","resultReportHash"])
        if(!digest(prior[name]))invalid(`historical ${name} must be a SHA-256 digest`);
      for(const name of ["refreshedSources","reusedSources"])
        if(!Array.isArray(prior[name])||prior[name].some(source=>typeof source!=="string")||new Set(prior[name]).size!==prior[name].length)invalid("invalid historical source inventory");
      const priorSources=[...prior.refreshedSources,...prior.reusedSources];
      if(new Set(priorSources).size!==priorSources.length)invalid("overlapping historical source inventory");
      if(!Array.isArray(prior.reusedRows)||prior.reusedRows.length!==prior.reusedSources.length
        ||prior.reusedRows.some(row=>!prior.reusedSources.includes(row.source)||!digest(row.requestHash)||!digest(row.evidenceHash)))invalid("missing historical row hashes");
      if(!Array.isArray(prior.changedRuntimeFiles)||!prior.changedRuntimeFiles.length||prior.changedRuntimeFiles.some(file=>
        !file||typeof file.path!=="string"||!digest(file.beforeSha256)||!digest(file.afterSha256)))invalid("missing historical runtime file hashes");
      if(typeof prior.sourceGuardReview!=="string"||!prior.sourceGuardReview.trim())invalid("missing historical change review");
      let endpoint=prior.currentRuntimeFingerprint;
      if(prior.runtimeEquivalences!==undefined){
        if(!Array.isArray(prior.runtimeEquivalences))invalid("invalid historical equivalences");
        for(const step of prior.runtimeEquivalences){
          if(!step||step.fromFingerprint!==endpoint||!digest(step.toFingerprint)||step.toFingerprint===endpoint
            ||!Array.isArray(step.changedRuntimeFiles)||!step.changedRuntimeFiles.length||step.changedRuntimeFiles.some(file=>
              !file||typeof file.path!=="string"||!digest(file.beforeSha256)||!digest(file.afterSha256))
            ||typeof step.justification!=="string"||!step.justification.trim()||!Array.isArray(step.validation)||!step.validation.length
            ||step.validation.some(item=>typeof item!=="string"||!item.trim()))invalid("broken historical equivalence chain");
          endpoint=step.toFingerprint;
        }
      }
      const next=value.priorRefreshes[index+1]??value;
      if(endpoint!==next.previousRuntimeFingerprint||prior.resultReportHash!==next.previousReportHash)invalid("broken source-refresh history chain");
    }
  }
  return value;
}

export function effectiveEvidenceRuntimeFingerprint(report){
  const value=validateEvidenceRefresh(report);
  return value?.runtimeEquivalences?.at(-1)?.toFingerprint??value?.currentRuntimeFingerprint??null;
}

export function canonicalAuditEvidenceJSON(report){
  if(report.publication)throw new Error("Canonical full evidence requires the original unsampled report; compact publications retain its fullEvidenceSha256 instead.");
  validateEvidenceRefresh(report);
  const {evidenceRefresh:_provenance,...evidence}=report;
  return JSON.stringify(evidence)+"\n";
}

export function evidenceRefreshMarkdown(report){
  const value=validateEvidenceRefresh(report);if(!value)return [];
  return [value.refreshDescription??(`This report combines ${value.refreshedSources.length} sources rerun after the latest source-specific corrections with unchanged evidence retained for ${value.reusedSources.length} sources. `+
    "The retained rows were checked against identical source inputs, regions and actor ownership, with the scoped runtime changes reviewed; those searches were not rerun. "+
    "The JSON's `evidenceRefresh` records the original and current runtime hashes, source request hashes and retained row hashes."),"",
    ...(value.priorRefreshes?.length?["Earlier source refreshes and separately checked runtime equivalences are retained in the JSON's chronological `priorRefreshes` history; their original collection and report hashes have not been replaced.",""]:[]),
    ...(value.runtimeEquivalences?.length?["Later behavior-preserving runtime optimizations were verified separately. The searches above were not rerun for those optimizations; the JSON retains the collection fingerprints and the equivalence arguments and validations.",""]:[])];
}
