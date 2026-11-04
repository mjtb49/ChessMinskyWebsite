import {createHash} from "node:crypto";
import {decodeAuditReport} from "../dist/audit-report-view.js";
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
