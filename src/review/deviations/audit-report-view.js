// Publication-only decoding. Audit engines continue to produce ordinary
// objects; the browser and evidence readers restore shared replay metadata.
import {currentBlackComponentCriteriaMetadata,hasCurrentBlackComponentCriteria} from "../../analysis/components/black-component-criteria.js";
export const COMPACT_AUDIT_FORMAT="compact-audit-publication/v1";
const decodedReports=new WeakMap(),absent=Symbol("missing audit field");
const owns=(value,key)=>Object.hasOwn(value,key);

// A follow-up is measured against its own source. Changing a different
// component preserves it when each intervening publication retained the same
// unsampled source row and identifies the original baseline and runtime.
export function matchesLocalFollowupBaseline(report,followup){
  const baseline=followup?.baseline?.fullReportSha256,runtime=followup?.runtimeFingerprint;
  if(!baseline||!runtime)return false;
  if(report.publication?.originalReportHash===baseline)return report.provenance?.runtimeFingerprint===runtime;
  const refresh=report.evidenceRefresh;
  if(!refresh)return false;
  const history=[...(refresh.priorRefreshes??[]),refresh];
  const start=history.findIndex(step=>step.previousReportHash===baseline&&step.previousRuntimeFingerprint===runtime);
  if(start<0)return false;
  const sources=new Set(followup.inventory?.map(row=>row.source));
  return sources.size>0&&[...sources].every(source=>{
    const digest=report.publication?.rawRowHashes?.find(row=>row.source===source)?.rawEvidenceHash;
    return digest&&history.slice(start).every(step=>step.reusedRows?.some(row=>row.source===source&&row.evidenceHash===digest));
  });
}

// Historical replay keeps its declared target timing and partition. This
// validates the common physical criteria without claiming the newer attacker
// model was collected by that old report.
export function hasRecordedBlackComponentCriteria(rules){
  if(hasCurrentBlackComponentCriteria(rules))return true;
  if(![6,7,8,9].includes(rules?.version))return false;
  const current=currentBlackComponentCriteriaMetadata(),interior=rules.interiors;
  if(interior?.ownership!=="original-actor"||interior.registerQueens!=="exempt")return false;
  if(rules.version===8||rules.version===9){
    if(interior.partitionVersion!==(rules.version===8?2:3))return false;
    return hasCurrentBlackComponentCriteria({...rules,version:current.version,
      interiors:{...interior,partitionVersion:current.interiors.partitionVersion}});
  }
  if(rules.version===6){
    if(interior.partitionVersion!==1||interior.criterion!=="any-legal-target-in-another-original-interior-forbidden")return false;
  }else if(![1,2].includes(interior.partitionVersion)||interior.criterion!==current.interiors.criterion
    ||interior.actualCrossing!==current.interiors.actualCrossing||interior.actualOccupancy!==current.interiors.actualOccupancy)return false;
  return hasCurrentBlackComponentCriteria({...current,...rules,version:current.version,automatedAttackers:current.automatedAttackers,
    interiors:current.interiors});
}

export function decodeAuditReport(report) {
  if(!report||typeof report!=="object")return report;
  if(decodedReports.has(report))return decodedReports.get(report);
  const publication=report.publication;
  if(!publication?.format?.startsWith("compact-audit-publication/"))return report;
  if(publication.format!==COMPACT_AUDIT_FORMAT)throw new Error("Unsupported compact audit publication format.");
  const shared=publication.sharedData;
  if(!Array.isArray(shared))throw new Error("Compact audit publication is missing its shared data.");
  const resolved=new Map(),resolving=new Set();
  const fail=message=>{throw new Error(`Invalid compact audit data: ${message}`);};
  function reference(index) {
    if(!Number.isSafeInteger(index)||index<0||index>=shared.length)fail("shared reference is out of range.");
    if(resolved.has(index))return resolved.get(index);
    if(resolving.has(index))fail("cyclic shared reference.");
    resolving.add(index);const value=decode(shared[index]);resolving.delete(index);resolved.set(index,value);return value;
  }
  function table(value) {
    value=decode(value);
    if(!value||typeof value!=="object"||Array.isArray(value))fail("record table must be an object.");
    const {keys,defaults,rows}=value;
    if(!Array.isArray(keys)||!keys.every(key=>typeof key==="string")||new Set(keys).size!==keys.length
      ||!Array.isArray(defaults)||defaults.length!==keys.length||!Array.isArray(rows))fail("record table columns are inconsistent.");
    return rows.map(row=>{
      if(!Array.isArray(row))fail("record table row must be an array.");
      const values=value.dense===true?row:[...defaults],seen=new Set();
      if(value.dense===true&&row.length!==keys.length)fail("dense record table row has the wrong width.");
      for(const entry of value.dense===true?[]:row){
        if(!Array.isArray(entry)||entry.length!==2||!Number.isSafeInteger(entry[0])||entry[0]<0||entry[0]>=keys.length||seen.has(entry[0]))
          fail("record table override has an invalid or duplicate column.");
        seen.add(entry[0]);values[entry[0]]=entry[1];
      }
      return Object.fromEntries(keys.flatMap((key,index)=>values[index]===absent?[]:[[key,values[index]]]));
    });
  }
  function arrayPatch(value) {
    value=decode(value);
    if(!value||typeof value!=="object"||Array.isArray(value))fail("array patch is malformed.");
    const {base,changes}=value;
    if(!Array.isArray(changes))fail("array patch changes are not an array.");
    if(!Array.isArray(base))fail("array patch base is not an array.");
    const result=base.slice(),seen=new Set();
    for(const entry of changes){
      if(!Array.isArray(entry)||entry.length!==2||!Number.isSafeInteger(entry[0])||entry[0]<0||entry[0]>=base.length||seen.has(entry[0]))
        fail("array patch has an invalid or duplicate index.");
      seen.add(entry[0]);result[entry[0]]=entry[1];
    }
    return result;
  }
  function tuples(value) {
    value=decode(value);
    if(!value||typeof value!=="object"||Array.isArray(value))fail("tuple table is malformed.");
    const {columns}=value;
    if(!Array.isArray(columns)||!columns.length||!columns.every(column=>column===null||Array.isArray(column))
      ||owns(value,"values")===owns(value,"runs"))fail("tuple table dimensions are inconsistent.");
    const rows=[];
    const append=cells=>rows.push(columns.map((dictionary,index)=>{
      const cell=cells[index];if(dictionary===null)return cell;
      if(!Number.isSafeInteger(cell)||cell<0||cell>=dictionary.length)fail("tuple dictionary index is out of range.");
      return dictionary[cell];
    }));
    if(owns(value,"values")){
      const {values}=value;
      if(!Array.isArray(values)||values.length%columns.length!==0)fail("tuple table dimensions are inconsistent.");
      for(let offset=0;offset<values.length;offset+=columns.length)append(values.slice(offset,offset+columns.length));
    }else{
      const {runs}=value;if(!Array.isArray(runs))fail("tuple runs are not an array.");
      for(const run of runs){
        if(!Array.isArray(run)||run.length!==3)fail("tuple run is malformed.");
        const [count,first,step]=run;
        if(!Number.isSafeInteger(count)||count<1||!Array.isArray(first)||!Array.isArray(step)||first.length!==columns.length
          ||step.length!==columns.length||!first.every(Number.isSafeInteger)||!step.every(Number.isSafeInteger)
          ||!first.every((cell,index)=>Number.isSafeInteger((count-1)*step[index])&&Number.isSafeInteger(cell+(count-1)*step[index])))fail("tuple run has invalid dimensions or numeric values.");
        for(let n=0;n<count;n++)append(first.map((cell,index)=>cell+n*step[index]));
      }
    }
    return rows;
  }
  function decode(value) {
    if(!value||typeof value!=="object")return value;
    if(Array.isArray(value))return value.map(item=>decode(item));
    const keys=Object.keys(value);let result;
    if(owns(value,"$auditRef")){
      if(keys.length!==1)fail("shared reference must be a leaf.");result=reference(value.$auditRef);
    }else if(owns(value,"$auditTable")){
      if(keys.length!==1)fail("record table must be a leaf.");result=table(value.$auditTable);
    }else if(owns(value,"$auditArrayPatch")){
      if(keys.length!==1)fail("array patch must be a leaf.");result=arrayPatch(value.$auditArrayPatch);
    }else if(owns(value,"$auditTupleTable")){
      if(keys.length!==1)fail("tuple table must be a leaf.");result=tuples(value.$auditTupleTable);
    }else if(owns(value,"$auditAbsent")){
      if(keys.length!==1||value.$auditAbsent!==true)fail("missing-field marker is malformed.");result=absent;
    }else result=Object.fromEntries(Object.entries(value).map(([key,item])=>[key,decode(item)]));
    return result;
  }
  let metadata=publication;
  if(owns(publication,"packedInventories")){
    const inventories=decode(publication.packedInventories),names=["sampling","omittedPreviews","rawRowHashes"];
    if(!inventories||typeof inventories!=="object"||Array.isArray(inventories)
      ||Object.keys(inventories).length!==names.length||names.some(name=>!owns(inventories,name)||owns(publication,name)))
      fail("packed publication inventories are inconsistent.");
    const {packedInventories:_packed,...header}=publication;
    metadata={...header,...inventories};
  }
  const result=Object.fromEntries(Object.entries(report).map(([key,value])=>[key,key==="publication"?metadata:decode(value)]));
  // A marker may live in an interned table default while decoding, but it must
  // never escape into replay geometry, counters or ordinary report fields.
  const pending=Object.entries(result).filter(([key])=>key!=="publication").map(([,value])=>value),seen=new WeakSet();
  if(metadata!==publication)pending.push(metadata.sampling,metadata.omittedPreviews,metadata.rawRowHashes);
  while(pending.length){const value=pending.pop();if(value===absent)fail("missing-field marker appears outside a record table.");
    if(value&&typeof value==="object"&&!seen.has(value)){seen.add(value);for(const child of Object.values(value))pending.push(child);}}
  decodedReports.set(report,result);decodedReports.set(result,result);return result;
}
