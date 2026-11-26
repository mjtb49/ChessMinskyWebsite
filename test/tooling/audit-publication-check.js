import test from "node:test";
import assert from "node:assert/strict";
import {prepareAuditPublication} from "../../tools/audits/compact-audit-publication.js";
import {decodeAuditReport} from "../../src/review/deviations/audit-report-view.js";
import {auditPublicationMatches} from "../../tools/audits/audit-publication-check.js";

function fixture(){
  return {format:"fixture/v1",summary:{blackMoves:3},templates:[{source:"fixture/component.txt",
    coverage:{blackMoves:3},cases:[0,1,2].map(index=>({id:`case-${index}`,status:"continued",kind:"quiet-local-move",
      witness:[{side:"B",piece:"bishopsB",from:[0,0],to:[index+1,index+1]}]}))}]};
}

test("full-evidence checks cover omitted witnesses, not just the published sample",()=>{
  const full=fixture(),publication=prepareAuditPublication(full);
  assert.equal(decodeAuditReport(publication).templates[0].cases.length,1);
  assert.equal(auditPublicationMatches(publication,full),true);
  const changed=structuredClone(full);changed.templates[0].cases[2].witness[0].to=[8,8];
  assert.deepEqual(decodeAuditReport(prepareAuditPublication(changed)).templates[0].cases,
    decodeAuditReport(publication).templates[0].cases);
  assert.equal(auditPublicationMatches(publication,changed),false);
  changed.summary.blackMoves++;
  assert.equal(auditPublicationMatches(publication,changed),false);
});

test("legacy reports remain comparable and a missing full-evidence digest is rejected",()=>{
  const full=fixture();assert.equal(auditPublicationMatches(full,structuredClone(full)),true);
  const changed=structuredClone(full);changed.templates[0].coverage.blackMoves++;
  assert.equal(auditPublicationMatches(full,changed),false);
  const publication=prepareAuditPublication(full);delete publication.publication.fullEvidenceSha256;
  assert.throws(()=>auditPublicationMatches(publication,full),/full-evidence digest|fullEvidenceSha256/);
});
