import {createHash} from "node:crypto";
import {decodeAuditReport} from "../../src/review/deviations/audit-report-view.js";
import {canonicalAuditEvidenceJSON,validateEvidenceRefresh} from "./audit-evidence-refresh.js";

// A compact publication cannot reconstruct omitted witnesses. Check a newly
// collected full report against the digest of the original full evidence,
// excluding only the separately validated source-refresh provenance.
export function auditPublicationMatches(saved,fullReport){
  const previous=decodeAuditReport(saved),canonical=canonicalAuditEvidenceJSON(fullReport);
  if(previous.publication){
    validateEvidenceRefresh(previous);
    const digest=previous.publication.fullEvidenceSha256;
    if(typeof digest!=="string"||!/^[a-f0-9]{64}$/.test(digest))throw new Error("Compact publication has no valid full-evidence digest");
    return createHash("sha256").update(canonical).digest("hex")===digest;
  }
  return canonicalAuditEvidenceJSON(previous)===canonical;
}

// A live runtime includes its source paths, source bytes and (for register
// audits) its Node version. Compare a fresh full run against the evidence
// using the recorded runtime label. All geometry hashes, options, scheme
// identifiers, counters and unsampled histories remain in the comparison.
export function verifyCollectedAudit(saved, fullReport) {
  const recorded = decodeAuditReport(saved);
  const original = recorded.provenance;
  const current = fullReport.provenance;
  for (const provenance of [original, current]) {
    if (!/^[a-f0-9]{64}$/.test(provenance?.runtimeFingerprint) ||
        !/^\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/.test(provenance?.node)) {
      throw new Error("Audit provenance requires a runtime SHA-256 and Node version.");
    }
  }
  const comparison = {
    ...fullReport,
    provenance: {...current, runtimeFingerprint: original.runtimeFingerprint, node: original.node},
  };
  if (!auditPublicationMatches(recorded, comparison)) {
    throw new Error("Recomputed full audit evidence differs from the saved publication.");
  }
  return `Full evidence matches. Collected on ${original.runtimeFingerprint} (Node ${original.node}). ` +
    `Verified on ${current.runtimeFingerprint} (Node ${current.node}).`;
}
