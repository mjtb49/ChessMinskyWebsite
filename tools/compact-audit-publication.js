import {createHash} from "node:crypto";
import {readFile,writeFile,mkdir,rename} from "node:fs/promises";
import {basename,join,dirname} from "node:path";
import {canonicalAuditEvidenceJSON,evidenceRowHash,stableAuditJSON,validateAuditPublication} from "./audit-evidence-refresh.js";
export {stableAuditJSON} from "./audit-evidence-refresh.js";

export const COMPACT_AUDIT_PUBLICATION_FORMAT="compact-audit-publication/v1";
const sha=value=>createHash("sha256").update(value).digest("hex");
const absent={$auditAbsent:true};
const object=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);

function exampleSignature(example,source){
  const area=example.interiorAreaId??example.interiorScope?.areaId??example.arrangementId?.split("@").slice(1).join("@")??null;
  const criticalFamily=example.arrangementId?.includes("critical-both-absent")||example.assumptions?.some(text=>typeof text==="string"&&text.includes("JZ critical pawns start absent"))?"both-absent":"present-or-other";
  const prunedMoveType=example.analysis?.prunedMoveType??null;
  return JSON.stringify([source,area,example.status,example.kind,criticalFamily,prunedMoveType]);
}

function reportRepresentatives(report){
  const representatives=new Map(),failures=new Set();
  const visit=(value,source=null)=>{
    if(Array.isArray(value)){value.forEach(item=>visit(item,source));return;}
    if(!object(value))return;
    source=value.source??source;
    for(const[key,item]of Object.entries(value)){
      if(key==="cases"&&Array.isArray(item))for(const example of item){
        if(example.status==="failure"){failures.add(example);continue;}
        const signature=exampleSignature(example,source),size=JSON.stringify(example).length,previous=representatives.get(signature);
        if(!previous||size<previous.size)representatives.set(signature,{example,size});
      }
      visit(item,source);
    }
  };
  visit(report);
  return new Set([...failures,...[...representatives.values()].map(item=>item.example)]);
}

function requestedExamples(report,ids){
  if(!Array.isArray(ids)||ids.some(id=>typeof id!=="string"||!id.length)||new Set(ids).size!==ids.length)
    throw new Error("extraCaseIds must contain distinct nonempty case IDs");
  const requested=new Set(ids),found=new Map();
  const visit=value=>{
    if(!value||typeof value!=="object")return;
    if(Array.isArray(value)){value.forEach(visit);return;}
    for(const[key,item]of Object.entries(value)){
      if(key==="cases"&&Array.isArray(item))for(const example of item)if(requested.has(example.id)){
        if(found.has(example.id))throw new Error(`Requested case ID is not unique: ${example.id}`);
        found.set(example.id,example);
      }
      visit(item);
    }
  };
  if(ids.length)visit(report);
  for(const id of ids)if(!found.has(id))throw new Error(`Requested case ID was not found: ${id}`);
  return new Set(found.values());
}

// Sampling changes only retained example inventories. Coverage, frequencies,
// options, original identifiers, and every failure witness remain untouched.
function sampleExamples(value,sampling,path="$",source=null,globalSelection=null,extraSelection=new Set()){
  if(Array.isArray(value))return value.map((item,index)=>sampleExamples(item,sampling,`${path}[${index}]`,source,globalSelection,extraSelection));
  if(!object(value))return value;
  source=value.source??source;
  const result={};
  for(const[key,item]of Object.entries(value)){
    if(key==="cases"&&Array.isArray(item)){
      const representatives=new Map(),kept=[];
      for(const example of item){
        const signature=exampleSignature(example,source);
        if(example.status==="failure"){kept.push(example);continue;}
        const size=JSON.stringify(example).length,previous=representatives.get(signature);
        if(!previous||size<previous.size)representatives.set(signature,{example,size});
      }
      const selected=globalSelection??new Set([...kept,...[...representatives.values()].map(entry=>entry.example)]);
      kept.splice(0,kept.length,...item.filter(example=>selected.has(example)||extraSelection.has(example)));
      sampling.push({path:`${path}.cases`,source,originalExamples:item.length,publishedExamples:kept.length,originalFailures:item.filter(x=>x.status==="failure").length,publishedFailures:kept.filter(x=>x.status==="failure").length});
      result[key]=kept.map((entry,index)=>sampleExamples(entry,sampling,`${path}.cases[${index}]`,source,globalSelection,extraSelection));
    }else result[key]=sampleExamples(item,sampling,`${path}.${key}`,source,globalSelection,extraSelection);
  }
  return result;
}

function recordTables(value){
  if(!value||typeof value!=="object")return value;
  if(!Array.isArray(value))return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,recordTables(item)]));
  if(value.length>=16&&value.every(row=>Array.isArray(row)&&row.length===value[0].length&&row.length>0&&row.every(cell=>cell===null||["number","string","boolean"].includes(typeof cell)))){
    const columns=value[0].map((_,index)=>{const entries=[...new Set(value.map(row=>row[index]))];return entries.every(cell=>typeof cell==="string")&&entries.length<value.length/2?entries:null;});
    const encoded=value.map(row=>row.map((cell,index)=>columns[index]?columns[index].indexOf(cell):cell)),values=encoded.flat();
    let table={$auditTupleTable:{columns,values}};
    if(values.every(Number.isSafeInteger)){
      const runs=[];
      for(let index=0;index<encoded.length;){
        const first=encoded[index],step=index+1<encoded.length?encoded[index+1].map((cell,column)=>cell-first[column]):first.map(()=>0);
        let count=Math.min(2,encoded.length-index);
        while(index+count<encoded.length&&encoded[index+count].every((cell,column)=>cell===first[column]+count*step[column]))count++;
        runs.push([count,first,step]);index+=count;
      }
      const ranged={$auditTupleTable:{columns,runs}};
      if(JSON.stringify(ranged).length<JSON.stringify(table).length)table=ranged;
    }
    if(JSON.stringify(table).length<JSON.stringify(value).length)return table;
  }
  const items=value.map(recordTables);
  if(items.length<3||!items.every(object)||items.some(item=>Object.keys(item).some(key=>key.startsWith("$audit"))))return items;
  const keys=[...new Set(items.flatMap(Object.keys))];
  if(keys.length>256)return items;
  const defaults=keys.map(key=>{
    const counts=new Map();let best=absent,bestCount=0;
    for(const item of items){const value=Object.hasOwn(item,key)?item[key]:absent,id=JSON.stringify(value),entry=counts.get(id)??{value,count:0};entry.count++;counts.set(id,entry);if(entry.count>bestCount){best=entry.value;bestCount=entry.count;}}
    return best;
  });
  const encodedDefaults=defaults.map(JSON.stringify);
  const rows=items.map(item=>keys.flatMap((key,index)=>{const value=Object.hasOwn(item,key)?item[key]:absent;return JSON.stringify(value)===encodedDefaults[index]?[]:[[index,value]];}));
  const sparse={$auditTable:{keys,defaults,rows}},dense={$auditTable:{keys,defaults,dense:true,rows:items.map(item=>keys.map(key=>Object.hasOwn(item,key)?item[key]:absent))}};
  const table=JSON.stringify(dense).length<JSON.stringify(sparse).length?dense:sparse;
  return JSON.stringify(table).length<JSON.stringify(items).length?table:items;
}

function shareRepeated(value){
  const counts=new Map();
  const scan=item=>{
    if(item&&typeof item==="object")for(const child of Object.values(item))scan(child);
    const key=JSON.stringify(item);
    if(key.length>=48||typeof item==="string"&&key.length>=20)counts.set(key,(counts.get(key)??0)+1);
  };scan(value);
  const indexes=new Map(),sharedData=[],arrayBases=new Map();
  const encode=item=>{
    const key=JSON.stringify(item);
    const count=counts.get(key)??0;
    // Short, frequently repeated source/area names also save space. For
    // strings use the actual reference width, so two short occurrences do
    // not become a larger dictionary entry plus two references.
    if(count>1&&(key.length>=48||(count-1)*key.length>count*JSON.stringify({$auditRef:indexes.get(key)??sharedData.length}).length+1)){
      if(indexes.has(key))return {$auditRef:indexes.get(key)};
      const index=sharedData.length;indexes.set(key,index);sharedData.push(null);
      sharedData[index]=children(item);return {$auditRef:index};
    }
    return children(item);
  };
  const array=item=>{
    const encoded=item.map(encode);
    if(encoded.length<24)return encoded;
    const signatures=encoded.map(JSON.stringify),bases=arrayBases.get(encoded.length)??[];
    let best=null,bestChanges=null;
    for(const base of bases){
      const changes=[];
      for(let index=0;index<signatures.length;index++){
        if(signatures[index]!==base.signatures[index])changes.push([index,encoded[index]]);
        if(changes.length>encoded.length/4)break;
      }
      if(changes.length<=encoded.length/4&&(!bestChanges||changes.length<bestChanges.length)){best=base;bestChanges=changes;}
    }
    if(best){
      const patch={$auditArrayPatch:{base:{$auditRef:best.index},changes:bestChanges}};
      if(JSON.stringify(patch).length<JSON.stringify(encoded).length)return patch;
    }
    const index=sharedData.length;sharedData.push(encoded);
    bases.push({index,signatures});if(bases.length>24)bases.shift();arrayBases.set(encoded.length,bases);
    return {$auditRef:index};
  };
  const children=item=>Array.isArray(item)?array(item):object(item)?Object.fromEntries(Object.entries(item).map(([key,child])=>[key,encode(child)])):item;
  return {report:encode(value),sharedData};
}

export function prepareAuditPublication(report,{rawText=JSON.stringify(report)+"\n",archivePath=null,samplingScope="case-array",extraCaseIds=[]}={}){
  if(!["case-array","report"].includes(samplingScope))throw new Error(`Unknown case sampling scope: ${samplingScope}`);
  if(report.publication)throw new Error("Publication requires the full original report, not a previously compact publication");
  const serializedReport=JSON.parse(rawText);
  if(JSON.stringify(serializedReport)!==JSON.stringify(report))throw new Error("The archived raw JSON must describe the exact full report being published");
  report=serializedReport;
  const extraSelection=requestedExamples(report,extraCaseIds);
  const sampling=[],sampled=sampleExamples(report,sampling,"$",null,samplingScope==="report"?reportRepresentatives(report):null,extraSelection);
  const omittedPreviews=[];
  const prunePreviews=(value,path="$")=>{
    if(!value||typeof value!=="object")return;
    if(Array.isArray(value)){value.forEach((item,index)=>prunePreviews(item,`${path}[${index}]`));return;}
    if(Array.isArray(value.arrangements)&&Array.isArray(value.cases)){
      const retained=new Set(value.cases.map(example=>example.arrangementId));const ids=[];
      for(const arrangement of value.arrangements)if(!retained.has(arrangement.id)&&(arrangement.candidateWhiteSequence!==undefined||arrangement.candidateWhitePlan!==undefined)){
        delete arrangement.candidateWhiteSequence;delete arrangement.candidateWhitePlan;ids.push(arrangement.id);
      }
      if(ids.length)omittedPreviews.push({path:`${path}.arrangements`,source:value.source??null,count:ids.length,arrangementIds:ids,fields:["candidateWhiteSequence","candidateWhitePlan"],reason:"No published case uses this arrangement; full candidate previews remain in the local archive."});
    }
    for(const[key,child]of Object.entries(value))prunePreviews(child,`${path}.${key}`);
  };prunePreviews(sampled);
  const rawRowHashes=(report.templates??[]).map(row=>({source:row.source,rawEvidenceHash:evidenceRowHash(row),publishedEvidenceHash:sha(stableAuditJSON(sampled.templates.find(item=>item.source===row.source)))}));
  // Provenance inventories repeat the same source and arrangement identifiers
  // as the evidence. Share their encoding too, without sampling or dropping
  // any inventory entry. Public header hashes remain directly readable.
  const {report:{evidence:encoded,inventories:packedInventories},sharedData}=shareRepeated(recordTables({
    evidence:sampled,inventories:{sampling,omittedPreviews,rawRowHashes},
  }));
  const fullEvidenceSha256=sha(report.templates?canonicalAuditEvidenceJSON(report):JSON.stringify(report)+"\n");
  return {...encoded,publication:{format:COMPACT_AUDIT_PUBLICATION_FORMAT,originalReportHash:sha(rawText),rawByteLength:Buffer.byteLength(rawText),fullEvidenceSha256,archivePath,description:"Compact review publication: every aggregate counter and phase/pocket inventory is exact; case examples are sampled by component, interior, status, kind and critical-pawn setup family. Every failure witness is retained. Example occurrences are original, not reweighted. Candidate previews without a published replay are archived rather than published. The content-addressed local archive holds the full unsampled report; raw hashes describe that archive, not these publication bytes."+(extraCaseIds.length?" Additional explicitly selected examples are listed in extraCaseIds.":""),...(samplingScope==="report"?{samplingScope}:{}),...(extraCaseIds.length?{extraCaseIds:[...extraCaseIds]}:{}),publishedHashFormat:"sha256-stable-key-json/v1",packedInventories,publishedEvidenceHash:sha(stableAuditJSON(sampled)),sharedData}};
}

export async function publishAuditReport({report,output,archiveDirectory="audit-results",rawText,maxBytes=3*1024*1024,samplingScope="case-array",extraCaseIds=[]}){
  rawText??=JSON.stringify(report)+"\n";
  const hash=sha(rawText),archivePath=join(archiveDirectory,`${basename(output,".json")}-${hash}.json`);
  await mkdir(archiveDirectory,{recursive:true});
  try{await writeFile(archivePath,rawText,{flag:"wx"});}catch(error){if(error.code!=="EEXIST")throw error;const saved=await readFile(archivePath);if(sha(saved)!==hash)throw new Error(`Archive digest mismatch: ${archivePath}`);}
  const publication=prepareAuditPublication(report,{rawText,archivePath:archivePath.replaceAll("\\","/"),samplingScope,extraCaseIds});
  validateAuditPublication(publication);
  const text=JSON.stringify(publication)+"\n",bytes=Buffer.byteLength(text);
  if(bytes>maxBytes)throw new Error(`Compact audit ${output} is ${bytes} bytes; limit ${maxBytes}`);
  await mkdir(dirname(output),{recursive:true});
  const temporary=`${output}.publication-${process.pid}.tmp`;await writeFile(temporary,text);await rename(temporary,output);
  return {report:publication,archivePath,bytes,originalReportHash:hash};
}
