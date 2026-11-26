import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createHash } from "node:crypto";
import { gzipSync,gunzipSync } from "node:zlib";
import {Worker} from "node:worker_threads";
import { compileBlackDeviationAudit,auditBlackDeviation,localAuditArrangements,summarizeBlackDeviation,DEFAULT_DEVIATION_OPTIONS } from "../../src/analysis/search/black-deviation-audit.js";
import {isDeviationComponent} from "../../src/analysis/components/black-deviation-regions.js";
import {decodeAuditReport} from "../../src/review/deviations/audit-report-view.js";
import {auditPublicationMatches,verifyCollectedAudit} from "./audit-publication-check.js";
import {publishAuditReport} from "./compact-audit-publication.js";
import {savedLocalAuditOptions} from "./local-audit-options.js";

export const DEEP_PIPE_OPTIONS=Object.freeze({...DEFAULT_DEVIATION_OPTIONS,maxPlies:1024,maxNodes:50000,maxEdges:800000,maxFrontier:250000,maxCases:12});
const deepOutput=new URL("../../src/data/black-deviation-deep-audit.json",import.meta.url);
const checkpointRoot=new URL("../../.tmp/deviation-checkpoints/",import.meta.url);
async function engineFingerprint({portable=false}={}){
  const pending=[new URL("../../src/analysis/search/black-deviation-audit.js",import.meta.url)],files=new Map();
  while(pending.length){const url=pending.pop();if(files.has(url.href))continue;
    const content=await readFile(url,"utf8");files.set(url.href,content);
    if(url.pathname.endsWith(".js"))for(const match of content.matchAll(/(?:\b(?:import|export)\s+(?:[^;]*?\s+from\s*)?|\bimport\s*\()\s*["'](\.[^"']+)["']/g))pending.push(new URL(match[1],url));
  }
  if(portable){
    const root=fileURLToPath(new URL("../../",import.meta.url));
    const manifest=[...files].map(([url,content])=>[
      path.relative(root,fileURLToPath(url)).replaceAll("\\","/"),createHash("sha256").update(content).digest("hex")
    ]).sort();
    return createHash("sha256").update(JSON.stringify(manifest)).digest("hex");
  }
  const hash=createHash("sha256");for(const [url,content]of [...files].sort(([a],[b])=>a.localeCompare(b)))hash.update(url+"\0"+content+"\0");return hash.digest("hex");
}

// Independent standard components can use separate workers. This changes no
// search budget and never calls or resumes the archived extended pipe audit.
export async function collectBlackAudit(templates,options={}, {workers=1,onProgress=()=>{}}={}){
  if(!Number.isSafeInteger(workers)||workers<1||workers>16)throw new Error("workers must be an integer from 1 to 16");
  if(workers===1)return compileBlackDeviationAudit(templates,options,onProgress);
  const base=compileBlackDeviationAudit(templates,options,()=>{},{includeSource:()=>false});
  const sources=templates.filter(t=>isDeviationComponent(t)&&(!options.sourceFilter||t.source.includes(options.sourceFilter))).map(t=>t.source),total=sources.length;
  const groups=Array.from({length:Math.min(workers,sources.length)},()=>[]);
  sources.forEach((source,i)=>groups[i%groups.length].push(source));
  const running=[],rows=[];
  try{
    await Promise.all(groups.map(sources=>new Promise((resolve,reject)=>{
      const worker=new Worker(new URL("./black-deviation-audit-worker.js",import.meta.url),{workerData:{templates,options,sources}});
      running.push(worker);let completed=false;
      worker.on("message",message=>{if(message.type==="row"){rows.push(message.row);onProgress(message.row,rows.length,total);}else if(message.type==="complete")completed=true;});
      worker.on("error",reject);worker.on("exit",code=>completed&&code===0?resolve():reject(new Error(`Standard audit worker stopped before completion (exit ${code}).`)));
    })));
  }catch(error){await Promise.all(running.map(worker=>worker.terminate()));throw error;}
  const order=new Map(templates.map((t,i)=>[t.source,i]));rows.sort((a,b)=>order.get(a.source)-order.get(b.source));
  return {...base,templates:rows,summary:summarizeBlackDeviation(rows)};
}
// Histories share long prefixes. Store their moves once as a parent-linked
// pool, rather than repeating every witness for every pending graph state.
export function packDeviationCheckpoint(value){
  const historyPool=[],links=new Map(),moveKeys=new WeakMap();
  const node=original=>{let parent=-1;for(const move of original.history){let text=moveKeys.get(move);if(!text){text=JSON.stringify(move);moveKeys.set(move,text);}
    const key=`${parent}:${text}`;let index=links.get(key);if(index===undefined){index=historyPool.length;links.set(key,index);historyPool.push([parent,move]);}parent=index;}
    const {history,...rest}=original;return {...rest,historyRef:parent};};
  return {format:"minsky-packed-deviation-checkpoint/v1",historyPool,checkpoint:{...value,
    queues:value.queues.map(([depth,nodes])=>[depth,nodes.map(node)]),active:value.active.map(([depth,cursor])=>[depth,{...cursor,node:node(cursor.node)}])}};
}
export function unpackDeviationCheckpoint(packed){
  if(packed.format!=="minsky-packed-deviation-checkpoint/v1")throw new Error("Unsupported checkpoint encoding");
  const node=original=>{const history=[];let ref=original.historyRef;while(ref>=0){const entry=packed.historyPool[ref];if(!entry||entry[0]>=ref)throw new Error("Invalid checkpoint history pool");history.push(entry[1]);ref=entry[0];}
    const {historyRef,...rest}=original;return {...rest,history:history.reverse()};};
  return {...packed.checkpoint,queues:packed.checkpoint.queues.map(([depth,nodes])=>[depth,nodes.map(node)]),
    active:packed.checkpoint.active.map(([depth,cursor])=>[depth,{...cursor,node:node(cursor.node)}])};
}
async function writeCheckpoint(file,value){await mkdir(path.dirname(file),{recursive:true});const temporary=`${file}.${process.pid}.tmp`;
  await writeFile(temporary,gzipSync(JSON.stringify(packDeviationCheckpoint(value)),{level:3}));await rename(temporary,file);}
async function readCheckpoint(file){return unpackDeviationCheckpoint(JSON.parse(gunzipSync(await readFile(file)).toString("utf8")));}

// Each arrangement has its own resource budget/checkpoint. Merge without
// losing the global probe indices used by the browser's deterministic pages.
export function mergeArrangementAudits(results,settings){
  const merged={...results[0],effectiveOptions:settings,cases:[],probes:[],arrangements:[],coverage:{}};
  const coverage=merged.coverage;let offset=0;
  for(const result of results){
    for(const [key,value]of Object.entries(result.coverage)){
      if(typeof value==="number")coverage[key]=key==="registerQueenBudget"?value:/^(maximum|depthReached)/.test(key)?Math.max(coverage[key]??0,value):(coverage[key]??0)+value;
      else if(key==="byDepth"||key==="outcomesByKind"||key==="outcomesByStatus"||key==="setupFailuresByKind"){coverage[key]??={};for(const[k,n]of Object.entries(value))coverage[key][k]=(coverage[key][k]??0)+n;}
      else if(key==="arrangementCoverage")coverage[key]=[...(coverage[key]??[]),...value.map(stats=>({...stats,
        ...Object.fromEntries(["pawnMoves","pawnCaptures","pawnBottomEscapes","closedStates","exhaustedClosedStates","permittedCrossingEntries"].map(field=>[field,result.coverage[field]??0]))}))];
      else if(key==="truncations")coverage[key]=[...new Set([...(coverage[key]??[]),...value])].sort();
      else if(typeof value==="boolean")coverage[key]=(coverage[key]??true)&&value;
    }
    for(const entry of result.cases)merged.cases.push(Number.isSafeInteger(entry.probeIndex)?{...entry,probeIndex:entry.probeIndex+offset,id:`${result.templateId}:${entry.kind}:${entry.probeIndex+offset}`}:entry);
    merged.arrangements.push(...result.arrangements);offset+=result.coverage.probeCount;
  }
  coverage.totalArrangementCount=merged.arrangements.length;
  merged.status=coverage.failures?"failure":merged.context.required?"context-required":!coverage.searchComplete||!merged.regions.complete?"inconclusive":"bounded-no-counterexample";
  merged.probePage={offset:0,limit:0,returned:0,nextOffset:0,stoppedEarly:false,complete:coverage.searchComplete};
  return merged;
}

export async function compileDeepPipes(templates,{check=false,resumeDeep=false,seedFile=null,...options}={}){
  const inventory=localAuditArrangements(templates),fingerprint=await engineFingerprint();
  let previous=null;
  try{previous=decodeAuditReport(JSON.parse(await readFile(deepOutput,"utf8")));}catch(error){if(error.code!=="ENOENT")throw error;}
  const settings={...DEEP_PIPE_OPTIONS,...((resumeDeep||check)?previous?.options:{}),...options};
  const seeds=seedFile?JSON.parse(await readFile(seedFile,"utf8")):null;
  const base=compileBlackDeviationAudit(templates,{...settings,sourceFilter:"__empty_for_scope__"}),rows=[];
  for(const template of templates.filter(t=>/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(t.source))){
    const arrangements=[...inventory.arrangements.get(template.source)];
    const saved=seeds?.filter(item=>item.source===template.source).map(({case:entry})=>({id:"prior-interior-entry",label:"Continue the previously retained interior queen entry",
      setup:entry.setup,prefix:entry.witness,provenance:{priorWitness:entry.id},assumptions:["This exact prior witness is replayed with original actor identities, then all legal Black follow-ups are explored. The permitted queen entry is not terminal."]}))
      ??previous?.templates.find(t=>t.source===template.source)?.arrangements.filter(a=>a.prefix)??[];
    if(saved.length>1)throw new Error(`Multiple continuation seeds for ${template.source}; give each a distinct arrangement ID before auditing.`);
    if(template.source.startsWith("misc/pipe_r_")&&saved.length!==1)throw new Error("The first extended run requires --seed-file with both retained Pipe-R witnesses; later runs reuse their saved prefix arrangements.");
    arrangements.push(...saved);
    const results=[],checkpoints=[];
    for(const arrangement of arrangements){
      const name=`${template.id}-${arrangement.id}.json.gz`,file=fileURLToPath(new URL(name,checkpointRoot));
      const resume=resumeDeep?await readCheckpoint(file):null;let snapshot;
      const result=auditBlackDeviation(template,[arrangement],settings,inventory.queenStops.get(template.source),
        {fingerprint,...(resume?{resume}:{}),checkpoint:value=>snapshot=value});
      // A single longest pending line makes substantial follow-through visible
      // without publishing the frontier or pretending this branch is closed.
      let deepest=null;
      for(const[,nodes]of snapshot.queues)for(const node of nodes)if(!deepest||node.depth>deepest.depth)deepest=node;
      for(const[,cursor]of snapshot.active)if(!deepest||cursor.node.depth>deepest.depth)deepest=cursor.node;
      if(deepest&&settings.maxCases)result.cases.push({id:`${template.id}:pending-frontier:${arrangement.id}`,arrangementId:arrangement.id,status:"inconclusive",kind:"pending-frontier",
        reason:`This exact line reaches ${deepest.depth} Black turns and remains on the unexplored frontier. It is follow-through evidence, not a terminal result or containment proof.`,
        bounds:result.arrangements[0].auditBounds,setup:result.arrangements[0].setup,attackers:[],witness:deepest.history,
        queensUsed:deepest.queensUsed,sacrificedQueensBefore:deepest.sacrificedQueens,depth:deepest.depth,
        assumptions:[...(arrangement.assumptions??[]),"Exterior queen deployments and noninterfering White waits remain conditional local-model assumptions."]});
      if(!check)await writeCheckpoint(file,snapshot);snapshot=null;
      results.push(result);checkpoints.push({arrangementId:arrangement.id,file:`.tmp/deviation-checkpoints/${name}`,
        continuationEdges:result.coverage.continuationEdges,pendingStates:result.coverage.frontierRemaining,droppedStates:result.coverage.frontierDropped});
      console.log(`${template.source} / ${arrangement.id}: ${result.coverage.blackMoves} probes, depth ${result.coverage.depthReached}, ${result.coverage.failures} failures, ${result.coverage.frontierRemaining} pending, ${result.coverage.frontierDropped} omitted`);
    }
    rows.push({...mergeArrangementAudits(results,settings),continuation:{checkpoints,
      resumeCommand:`node tools/audits/compile-black-deviation-audit.js --deep-pipes --resume-deep --max-edges ${settings.maxEdges*2}`,
      note:"Private compressed checkpoints contain exact frontiers and cursors. Only the edge budget can increase on resume; changing depth, state, frontier or strategy inputs requires a fresh run. States already omitted at a depth/frontier cap remain unresolved."}});
  }
  const result={...base,options:settings,scope:{...base.scope,extended:"All four pipe crossings receive a larger bounded graph search. The two previously retained Pipe-R interior-entry lines are also replayed as exact prefixes and continued separately, with all queen resources and original actor identities preserved.",
    checkpoints:"Frontier files live only under ignored .tmp/deviation-checkpoints and are never downloaded by the website. The served artifact contains summaries, setup prefixes and representative witnesses."},templates:rows,summary:summarizeBlackDeviation(rows)};
  const json=JSON.stringify(result)+"\n";
  if(check){if(!auditPublicationMatches(JSON.parse(await readFile(deepOutput,"utf8")),result))throw new Error("Extended pipe audit is stale; another extended search requires explicit authorization.");}
  else {const published=await publishAuditReport({report:result,output:fileURLToPath(deepOutput),archiveDirectory:"audit-results",rawText:json});
    console.log(`Full evidence: ${published.archivePath}; compact publication: ${published.bytes} bytes.`);}
  console.log(JSON.stringify(result.summary));return result;
}

export async function compileAuditFile({check=false,strict=false,source=null,deepPipes=false,resumeDeep=false,seedFile=null,checkpoint=null,resume=null,workers=1,...options} = {}) {
  if(workers!==1&&(deepPipes||checkpoint||resume))throw new Error("Parallel workers apply to independent standard components only.");
  if(check&&(checkpoint||resume||resumeDeep))throw new Error("--check is read-only; do not combine it with checkpoint or resume operations.");
  if(options.probeOnly&&(deepPipes||checkpoint||resume))throw new Error("Probe pages cannot replace a persisted continuation audit; run paging without --deep-pipes or checkpoint options.");
  if(!source&&!deepPipes&&!checkpoint&&!resume){try{options={...savedLocalAuditOptions(decodeAuditReport(JSON.parse(await readFile(new URL("../../src/data/black-deviation-audit.json",import.meta.url),"utf8")))),...options};}
    catch(error){if(check||error.code!=="ENOENT")throw error;}}
  const templates=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url),"utf8")).templates;
  for(const template of templates)template.flags=JSON.parse(await readFile(new URL(`../../data/components/${template.source}`,import.meta.url),"utf8")).flags;
  if(deepPipes){const result=await compileDeepPipes(templates,{check,resumeDeep,seedFile,...options});
    if(strict&&result.templates.some(t=>t.status!=="bounded-no-counterexample"))throw new Error("Extended search still has failures, context gaps or unfinished work.");return result;}
  options={isolateInteriors:true,allowBlackPass:true,...options};
  const selected=source?templates.filter(t=>t.source.includes(source)):templates;
  if(!selected.length)throw new Error(`No template matches ${source}`);
  // Build arrangements against the complete inventory, even for a filtered run.
  let result;
  if(checkpoint||resume){
    if(!source||selected.length!==1||!options.arrangementFilter)throw new Error("Checkpoint mode requires exactly one --source and an explicit --arrangement.");
    const inventory=localAuditArrangements(templates),fingerprint=await engineFingerprint();let snapshot;
    result=compileBlackDeviationAudit(templates,{...options,sourceFilter:"__empty_for_scope__"});
    const row=auditBlackDeviation(selected[0],inventory.arrangements.get(selected[0].source),options,inventory.queenStops.get(selected[0].source),
      {fingerprint,...(resume?{resume:await readCheckpoint(resume)}:{}),checkpoint:value=>snapshot=value});
    await writeCheckpoint(checkpoint??resume,snapshot);result.templates=[row];result.summary=summarizeBlackDeviation([row]);
  }else {const fingerprint=await engineFingerprint({portable:true});result=await collectBlackAudit(templates,{...options,...(source?{sourceFilter:source}:{})},{workers,onProgress:(item,n,total)=>{
    if(!source || item.source.includes(source))console.log(`${n}/${total} ${item.source}: ${item.status}; ${item.coverage.initialLocalMovesTested} initial local moves/passes`);
  }});if(fingerprint!==await engineFingerprint({portable:true}))throw new Error("Standard audit code changed during collection; regenerate after the implementation is stable.");
    result.provenance={runtimeFingerprint:fingerprint,runtimeFingerprintKind:"SHA-256 of sorted relative module paths and their SHA-256 digests",
      node:process.versions.node,geometryAndFlagsSha256:createHash("sha256").update(JSON.stringify(templates)).digest("hex")};}
  if(source) {
    result.templates=result.templates.filter(t=>t.source.includes(source));
    result.scope.filteredSource=source;
    console.log(JSON.stringify(result.templates.map(({source,status,coverage})=>({source,status,coverage})),null,2));
    if(strict && result.templates.some(t=>!["bounded-no-counterexample","excluded"].includes(t.status)))throw new Error("Strict audit requires no local failures, inconclusive searches, or missing assembly contexts among included components.");
    return result;
  }
  const output=new URL("../../src/data/black-deviation-audit.json",import.meta.url),json=JSON.stringify(result)+"\n";
  if(check) {
    const previous=JSON.parse(await readFile(output,"utf8"));
    console.log(verifyCollectedAudit(previous,result));
  } else {const published=await publishAuditReport({report:result,output:fileURLToPath(output),archiveDirectory:"audit-results",rawText:json});
    console.log(`Full evidence: ${published.archivePath}; compact publication: ${published.bytes} bytes.`);}
  console.log(JSON.stringify(result.summary));
  if(strict && result.templates.some(t=>!["bounded-no-counterexample","excluded"].includes(t.status)))throw new Error("Strict audit requires no local failures, inconclusive searches, or missing assembly contexts among included components.");
  return result;
}

if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const args=process.argv.slice(2),options={check:args.includes("--check"),strict:args.includes("--strict"),probeOnly:args.includes("--probe-only"),deepPipes:args.includes("--deep-pipes"),resumeDeep:args.includes("--resume-deep")};
  if(args.includes("--no-pawn-compression"))options.compressForcedPawns=false;
  if(args.includes("--joint-interiors"))options.isolateInteriors=false;
  if(args.includes("--no-black-pass"))options.allowBlackPass=false;
  if(args.includes("--stop-after-counterexample"))options.stopAfterCounterexample=true;
  for(const [flag,key] of [["--max-nodes","maxNodes"],["--max-plies","maxPlies"],["--max-cases","maxCases"],
    ["--max-edges","maxEdges"],["--max-frontier","maxFrontier"],["--max-queens","maxQueens"],["--work-quantum","workQuantum"],
    ["--probe-offset","probeOffset"],["--probe-limit","probeLimit"]]) {
    const index=args.indexOf(flag);if(index>=0)options[key]=Number(args[index+1]);
  }
  const sourceIndex=args.indexOf("--source");if(sourceIndex>=0)options.source=args[sourceIndex+1];
  const workersIndex=args.indexOf("--workers");if(workersIndex>=0)options.workers=Number(args[workersIndex+1]);
  const arrangementIndex=args.indexOf("--arrangement");if(arrangementIndex>=0)options.arrangementFilter=args[arrangementIndex+1];
  for(const [flag,key]of [["--seed-file","seedFile"],["--checkpoint","checkpoint"],["--resume","resume"]]){const index=args.indexOf(flag);if(index>=0)options[key]=args[index+1];}
  try { await compileAuditFile(options); } catch(error) { console.error(error.message);process.exitCode=1; }
}
