import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {prepareAuditPublication,stableAuditJSON} from "../../tools/audits/compact-audit-publication.js";
import {decodeAuditReport} from "../../src/review/deviations/audit-report-view.js";
import {validateAuditPublication} from "../../tools/audits/audit-evidence-refresh.js";

const hash=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
function exceptCases(value){
  if(Array.isArray(value))return value.map(exceptCases);
  return value&&typeof value==="object"?Object.fromEntries(Object.entries(value).filter(([key])=>key!=="cases"&&key!=="publication").map(([key,item])=>[key,exceptCases(item)])):value;
}
const signature=item=>JSON.stringify([item.interiorAreaId,item.status,item.kind]);

test("radius publications retain both new-admission and existing-queen pruning examples",()=>{
  const cases=["reserve-admission","existing-queen-move"].flatMap(prunedMoveType=>[0,1].map(index=>({
    id:`${prunedMoveType}-${index}`,status:"bounded",kind:"radius-pruned-continuation",occurrences:7,
    analysis:{prunedMoveType},witness:[{side:"B",from:[index,0],to:[30,30],piece:"queensB",...(prunedMoveType==="reserve-admission"?{deploy:true}:{})}],
  })));
  const raw={templates:[{source:"fixture/radius.txt",coverage:{radiusPrunedContinuations:28,pendingPositions:0},cases}]};
  const decoded=decodeAuditReport(prepareAuditPublication(raw));
  assert.deepEqual(decoded.templates[0].coverage,raw.templates[0].coverage);
  assert.equal(decoded.templates[0].cases.length,2);
  assert.deepEqual(new Set(decoded.templates[0].cases.map(row=>row.analysis.prunedMoveType)),new Set(["reserve-admission","existing-queen-move"]));
  for(const row of decoded.templates[0].cases)assert.deepEqual(row,cases.find(original=>original.id===row.id));
});
function fixture(){
  const rows=["gate.txt","jz.txt"].map(source=>({source,options:{allowBlackPass:true,isolateInteriors:true},
    arrangements:[1,2].map(area=>({id:`release-${area}`,interiorAreaId:`${source}/area-${area}`,setup:[["1,1","queensW"]]})),
    coverage:{blackMoves:900,abstractBlackPasses:70,failures:4,arrangementCoverage:[1,2].map(area=>({id:`release-${area}`,blackMoves:450,failures:2,pendingPositions:23,unresolvedByKind:{"pending-frontier":23}}))},
    cases:[1,2].flatMap(area=>["continued","inconclusive","failure"].flatMap(status=>[0,1].map(index=>({id:`${source}/${area}/${status}/${index}`,source,interiorAreaId:`${source}/area-${area}`,status,
      kind:status==="failure"?"initially-immobile-black-piece-mobile":"pending-frontier",occurrences:index+1,
      witness:[{side:"B",kind:"pass",pass:true,role:"abstract-black-pass"},{side:"W",from:[area,1],to:[area,index+2],piece:"queensW"}],analysis:{originalActor:[3,4],violations:status==="failure"?[{kind:"initially-immobile-black-piece-mobile",origin:[3,4]}]:[]}}))))}));
  return{format:"retention-fixture/v1",summary:{blackMoves:1800,abstractBlackPasses:140,failures:8},templates:rows,
    pendingInventory:Array.from({length:117},(_,id)=>({source:id<63?"black-input":"jz",id:`release-${id}`,currentDisposition:"inconclusive",latestCompletedEvidence:{blackMoves:131072,pendingPositions:id+1}})),
    unrefreshedJzVariants:Array.from({length:336},(_,id)=>`old-${id}`)};
}

test("compact publication preserves every counter, source, pocket and unresolved ID exactly",()=>{
  const original=fixture(),publication=prepareAuditPublication(original),decoded=decodeAuditReport(publication);
  assert.deepEqual(exceptCases(decoded),exceptCases(original));
  assert.equal(decoded.pendingInventory.length,117);assert.equal(decoded.unrefreshedJzVariants.length,336);
  for(const row of decoded.templates){const full=original.templates.find(item=>item.source===row.source);
    assert.deepEqual(new Set(row.cases.map(signature)),new Set(full.cases.map(signature)));
    assert.ok(row.cases.length<full.cases.length);
    assert.deepEqual(row.cases.filter(item=>item.status==="failure"),full.cases.filter(item=>item.status==="failure"));
    for(const item of row.cases)assert.deepEqual(item,full.cases.find(before=>before.id===item.id),"Occurrences, witnesses and analysis remain actual retained evidence");
  }
  for(const sample of decoded.publication.sampling)assert.equal(sample.originalFailures,sample.publishedFailures);
});
test("compact evidence hashes distinguish sampled publication from its immutable full report",()=>{
  const original=fixture(),text=JSON.stringify(original)+"\n",publication=prepareAuditPublication(original,{rawText:text,archivePath:"audit-results/test.json"}),decoded=decodeAuditReport(publication);
  assert.equal(publication.publication.originalReportHash,createHash("sha256").update(text).digest("hex"));
  assert.equal(publication.publication.rawByteLength,Buffer.byteLength(text));
  assert.equal(publication.publication.publishedHashFormat,"sha256-stable-key-json/v1");
  const {publication:_metadata,...sampled}=decoded;
  assert.equal(publication.publication.publishedEvidenceHash,createHash("sha256").update(stableAuditJSON(sampled)).digest("hex"));
  for(const record of decoded.publication.rawRowHashes){
    assert.equal(record.rawEvidenceHash,hash(original.templates.find(row=>row.source===record.source)));
    assert.equal(record.publishedEvidenceHash,createHash("sha256").update(stableAuditJSON(decoded.templates.find(row=>row.source===record.source))).digest("hex"));
    assert.notEqual(record.rawEvidenceHash,record.publishedEvidenceHash);
  }
  assert.throws(()=>prepareAuditPublication(publication),/full original report/);
});

test("explicit additional replay IDs retain longer closed examples without changing evidence counts",()=>{
  const endpoint={interiorAreaId:"jz/interior-5",status:"endpoint",kind:"first-non-state-queen-move"};
  const original={summary:{blackMoves:200,endpoints:80,failures:1},templates:[{source:"jz.txt",options:{maxEdges:131072},
    arrangements:[{id:"pending"},{id:"closed",candidateWhiteSequence:[{from:[4,1],to:[4,2],piece:"pawnsW"}]}],
    coverage:{blackMoves:200,endpoints:80,failures:1,arrangementCoverage:[{id:"pending",pendingPositions:4},{id:"closed",pendingPositions:0}]},
    cases:[{...endpoint,id:"short",arrangementId:"pending",occurrences:50,witness:[]},
      {...endpoint,id:"closed-proof",arrangementId:"closed",occurrences:30,witness:[{side:"B",pass:true},{side:"W",from:[4,1],to:[4,2],piece:"pawnsW"}]},
      {id:"failure",status:"failure",kind:"crossing",witness:[{side:"B",from:[1,1],to:[2,2],piece:"bishopsB"}]}]}]};
  const rawText=JSON.stringify(original)+"\n",ordinary=prepareAuditPublication(original,{rawText});
  assert.deepEqual(decodeAuditReport(ordinary).templates[0].cases.map(c=>c.id),["short","failure"]);
  for(const samplingScope of ["case-array","report"]){
    const publication=prepareAuditPublication(original,{rawText,samplingScope,extraCaseIds:["closed-proof"]});
    const decoded=decodeAuditReport(publication);
    assert.deepEqual(decoded.templates[0].cases,original.templates[0].cases);
    assert.deepEqual(exceptCases(decoded),exceptCases(original));
    assert.deepEqual(publication.publication.extraCaseIds,["closed-proof"]);
    assert.equal(publication.publication.originalReportHash,ordinary.publication.originalReportHash);
    assert.equal(publication.publication.fullEvidenceSha256,ordinary.publication.fullEvidenceSha256);
    assert.doesNotThrow(()=>validateAuditPublication(publication));
  }
  assert.throws(()=>prepareAuditPublication(original,{extraCaseIds:["missing"]}),/not found/);
  assert.throws(()=>prepareAuditPublication(original,{extraCaseIds:["closed-proof","closed-proof"]}),/distinct/);
});
test("only explicitly recorded previews unused by every published case may be omitted",()=>{
  const original=fixture(),row=original.templates[0];
  row.arrangements.push({id:"unused-preview",interiorAreaId:"gate.txt/area-3",candidateWhiteSequence:[{from:[1,1],to:[2,2]}],candidateWhitePlan:{ok:true}});
  row.arrangements[0].candidateWhiteSequence=[{from:[2,2],to:[3,3]}];
  for(const item of row.cases.filter(item=>item.interiorAreaId==="gate.txt/area-1"))item.arrangementId=row.arrangements[0].id;
  const publication=prepareAuditPublication(original),decoded=decodeAuditReport(publication),omissions=decoded.publication.omittedPreviews;
  assert.deepEqual(omissions.flatMap(item=>item.arrangementIds),["unused-preview"]);
  assert.deepEqual(omissions[0].fields,["candidateWhiteSequence","candidateWhitePlan"]);
  assert.deepEqual(decoded.templates[0].arrangements[0].candidateWhiteSequence,row.arrangements[0].candidateWhiteSequence);
  const unused=decoded.templates[0].arrangements.find(item=>item.id==="unused-preview");
  assert.equal(unused.interiorAreaId,"gate.txt/area-3");assert.equal(Object.hasOwn(unused,"candidateWhiteSequence"),false);
  assert.equal(Object.hasOwn(unused,"candidateWhitePlan"),false);
});
test("live collector optional fields use the exact JSON semantics of their archived report",()=>{
  const original=fixture();original.summary.optional=undefined;original.options={optional:undefined,values:[1,undefined,3]};
  const decoded=decodeAuditReport(prepareAuditPublication(original));
  assert.deepEqual(exceptCases(decoded),exceptCases(JSON.parse(JSON.stringify(original))));
});
test("opt-in report-wide sampling shares examples across attempts while retaining all families and failures",()=>{
  const original={format:"followup-fixture/v1",summary:{blackMoves:1600},attempts:Array.from({length:16},(_,index)=>({id:`attempt-${index}`,source:index===15?"other.txt":"jz.txt",row:{
    coverage:{blackMoves:100,pendingPositions:index,failures:index<2?1:0},cases:[{
      id:`example-${index}`,arrangementId:`release-${index}@same-area`,interiorAreaId:"same-area",status:"inconclusive",kind:"pending-frontier",occurrences:index+1,
      ...(index===14?{assumptions:["The listed JZ critical pawns start absent. The setup tests the resulting local geometry."]}:{}),
      witness:[{side:"B",pass:true}],
    },...(index<2?[{id:`failure-${index}`,interiorAreaId:"same-area",status:"failure",kind:"crossing",witness:[{side:"B",from:[1,index],to:[2,index]}]}]:[])],
  }}))};
  const publication=prepareAuditPublication(original,{samplingScope:"report"}),decoded=decodeAuditReport(publication),cases=decoded.attempts.flatMap(a=>a.row.cases);
  assert.deepEqual(exceptCases(decoded),exceptCases(original));
  assert.equal(publication.publication.samplingScope,"report");
  assert.equal(cases.filter(c=>c.status==="inconclusive").length,3,"One per component, area, outcome and critical-pawn family");
  assert.deepEqual(cases.filter(c=>c.status==="failure"),original.attempts.flatMap(a=>a.row.cases).filter(c=>c.status==="failure"));
  assert.ok(decoded.attempts.some(a=>a.row.cases.length===0));
  const releaseFamily=structuredClone(original);delete releaseFamily.attempts[14].row.cases[0].assumptions;
  releaseFamily.attempts[14].row.cases[0].arrangementId="release-14-critical-both-absent@same-area";
  assert.equal(decodeAuditReport(prepareAuditPublication(releaseFamily,{samplingScope:"report"})).attempts.flatMap(a=>a.row.cases).filter(c=>c.status==="inconclusive").length,3);
  assert.equal(decodeAuditReport(prepareAuditPublication(original)).publication.sampling.reduce((sum,s)=>sum+s.publishedExamples,0),18,"The default per-array policy remains unchanged");
});

test("shared publication inventories decode losslessly and cannot override provenance headers",()=>{
  const original=fixture(),publication=prepareAuditPublication(original),decoded=decodeAuditReport(publication);
  assert.ok(publication.publication.packedInventories);
  assert.equal(publication.publication.sampling,undefined);
  assert.deepEqual(validateAuditPublication(publication).rawRowHashes,decoded.publication.rawRowHashes);
  const legacy=structuredClone(publication);
  delete legacy.publication.packedInventories;
  for(const name of ["sampling","omittedPreviews","rawRowHashes"])legacy.publication[name]=decoded.publication[name];
  assert.deepEqual(decodeAuditReport(legacy),decoded,"Legacy plain inventories remain equivalent");
  assert.doesNotThrow(()=>validateAuditPublication(legacy));
  const ambiguous=structuredClone(publication);ambiguous.publication.sampling=[];
  assert.throws(()=>decodeAuditReport(ambiguous),/inventories are inconsistent/);
  const corrupt=structuredClone(publication);
  corrupt.publication.packedInventories={sampling:[],omittedPreviews:[],rawRowHashes:[],originalReportHash:"forged"};
  assert.throws(()=>decodeAuditReport(corrupt),/inventories are inconsistent/);
  const badReference=structuredClone(publication);
  badReference.publication.packedInventories={$auditRef:999999};
  assert.throws(()=>decodeAuditReport(badReference),/reference is out of range/);
});
