import {cachedExposedSquares} from "./exposed-squares.js";

// This is an independent obligation on original component geometry. A failed
// entrance does not terminate or contribute a fictitious move to a local graph.
const cache=new WeakMap();
export function auditExposedEntrances(template){
  if(cache.has(template))return cache.get(template);
  const analysis=cachedExposedSquares(template),coverage=analysis.entranceCoverage;
  const failures=coverage.failures.map(failure=>({...failure,
    defenders:analysis.defenses.get(failure.square.join(","))?.defenders??[]}));
  const complete=[...analysis.defenses.values()].filter(chain=>chain.classification==="defended");
  const representatives=[...complete].sort((a,b)=>Number(b.square.join(",")==="45,55")-Number(a.square.join(",")==="45,55")||
    a.square[1]-b.square[1]||a.square[0]-b.square[0]).slice(0,2);
  const result={version:analysis.version,applicable:coverage.applicable,
    status:!coverage.applicable?"excluded":failures.length?"failure":"passed",
    requiredDefenders:analysis.requiredDefenders,accessEdges:analysis.accessEdges,
    approachMode:analysis.approachMode,exposureDomain:analysis.exposureDomain,defenseSafety:analysis.defenseSafety,
    exposedSquares:analysis.exposed.size,defendedExposedSquares:analysis.defended.size,vulnerableExposedSquares:analysis.vulnerable.size,
    unsafeExposedSquares:analysis.unsafe.size,unsafeExposedDefenses:[...analysis.unsafe].map(square=>analysis.defenses.get(square)),
    total:coverage.total,defended:coverage.defended,notAccessible:coverage.notAccessible??[],
    entranceCountIncludingInaccessible:coverage.total+(coverage.notAccessible?.length??0),
    representativeDefenses:representatives,failures};
  cache.set(template,result);return result;
}

export function summarizeExposedEntrances(rows){
  const summary={components:0,applicableComponents:0,passedComponents:0,failedComponents:0,excludedComponents:0,
    total:0,defended:0,failedEntrances:0,notAccessible:0,exposedSquares:0,defendedExposedSquares:0,vulnerableExposedSquares:0,unsafeExposedSquares:0,failuresByReason:{}};
  for(const row of rows){const result=row.entranceExposure;if(!result)continue;
    summary.components++;summary[result.applicable?"applicableComponents":"excludedComponents"]++;
    if(result.status==="passed")summary.passedComponents++;
    if(result.status==="failure")summary.failedComponents++;
    summary.total+=result.total;summary.defended+=result.defended;summary.failedEntrances+=result.failures.length;
    summary.notAccessible+=result.notAccessible?.length??0;
    for(const field of ["exposedSquares","defendedExposedSquares","vulnerableExposedSquares","unsafeExposedSquares"])summary[field]+=result[field]??0;
    for(const failure of result.failures)summary.failuresByReason[failure.reason]=(summary.failuresByReason[failure.reason]??0)+1;
  }
  return summary;
}

export const overallAuditStatus=(localStatus,entranceExposure)=>entranceExposure?.status==="failure"?"failure":localStatus;

export function compileExposedEntranceAudit(templates){
  const rows=templates.map(template=>({source:template.source,templateId:template.id,entranceExposure:auditExposedEntrances(template)}));
  const summary=summarizeExposedEntrances(rows);
  return {format:"minsky-exposed-entrance-audit/v1",status:summary.failedEntrances?"failure":"passed",
    scope:"Original component entrances must be exposed from the permitted outside approaches and have five sequential White defenders. Every designated capture preserves original Black nonpawn immobility immediately and after every possible local Black blocker reply; register-queen replies are excluded. Defended targets have five safe captures; vulnerable targets have fewer geometric defenders but a safe complete available chain; unsafe targets lose available defenders to the immobility check and must not be captured. Original unsafe targets retain that ban after later board changes. Unsafe targets do not satisfy the entrance obligation. Already mobile gate bishops keep their permitted mobility. Transition and single-piece templates are excluded. Top state caps use south access only. This independent structural obligation does not deploy a queen or add queen moves to either local audit.",
    summary,templates:rows};
}
