import {readFile} from "node:fs/promises";
import {writeFileSync,readFileSync,mkdirSync} from "node:fs";
import {pathToFileURL,fileURLToPath} from "node:url";
import {resolve,join,relative} from "node:path";
import {createHash} from "node:crypto";
import {Worker} from "node:worker_threads";
import {compileWhiteQueenReleaseAudit,packWhiteQueenReleaseAudit} from "../dist/white-queen-release-audit.js";
import {decodeAuditReport} from "../dist/audit-report-view.js";
import {auditPublicationMatches} from "./audit-publication-check.js";
import {publishAuditReport} from "./compact-audit-publication.js";
import {savedLocalAuditOptions} from "./local-audit-options.js";

// Each component owns independent phase state. Workers return raw rows; the
// main thread restores template order so serial and parallel reports are exact.
export async function collectReleaseAudit(templates,options,{workers=1,phaseCheckpoints=null,runtimeFingerprint=null,onProgress=()=>{},onPhaseProgress=()=>{}}={}) {
  if(!Number.isSafeInteger(workers)||workers<1||workers>16)throw new Error("workers must be an integer from 1 to 16");
  const cache=()=>phaseCheckpoints?releaseAuditPhaseCache(phaseCheckpoints,runtimeFingerprint):{};
  if(workers===1)return compileWhiteQueenReleaseAudit(templates,options,onProgress,{...cache(),onProgress:onPhaseProgress});
  const sources=templates.filter(t=>!options.sourceFilter||t.source.includes(options.sourceFilter)).map(t=>t.source);
  const groups=Array.from({length:Math.min(workers,sources.length)},()=>[]);
  sources.forEach((source,i)=>groups[i%groups.length].push(source));
  const running=[],rows=[];
  try {
    await Promise.all(groups.map(sources=>new Promise((resolveWorker,reject)=>{
      const worker=new Worker(new URL("./white-queen-release-worker.js",import.meta.url),{workerData:{templates,options,sources,phaseCheckpoints,runtimeFingerprint}});
      running.push(worker);let completed=false;
      worker.on("message",message=>{
        if(message.type==="row"){rows.push(message.row);onProgress(message.row);}
        else if(message.type==="progress")onPhaseProgress(message.phase);
        else if(message.type==="complete")completed=true;
      });
      worker.on("error",reject);
      worker.on("exit",code=>completed&&code===0?resolveWorker():reject(new Error(`Release audit worker stopped before completion (exit ${code}).`)));
    })));
  }catch(error){await Promise.all(running.map(worker=>worker.terminate()));throw error;}
  // Building the empty report supplies the same schema/scope as serial mode,
  // without traversing any phase. Completed rows stay in deterministic order.
  const base=compileWhiteQueenReleaseAudit(templates,options,()=>{},{includeSource:()=>false});
  const order=new Map(templates.map((t,i)=>[t.source,i]));rows.sort((a,b)=>order.get(a.source)-order.get(b.source));
  const {summarizeWhiteQueenReleaseAudit}=await import("../dist/white-queen-release-audit.js");
  return {...base,templates:rows,summary:summarizeWhiteQueenReleaseAudit(rows)};
}

export async function releaseAuditRuntimeFingerprint() {
  const root=fileURLToPath(new URL("../",import.meta.url)),pending=[new URL("../dist/white-queen-release-audit.js",import.meta.url),new URL("../dist/data/templates.json",import.meta.url)],files=new Map();
  while(pending.length){const url=pending.pop();if(files.has(url.href))continue;
    const content=await readFile(url,"utf8");files.set(url.href,content);
    if(!url.pathname.endsWith(".js"))continue;
    // Follow static and literal dynamic relative imports. This includes every
    // policy/geometry dependency actually loaded by the synchronous audit,
    // while unrelated GUI prose and saved reports cannot invalidate evidence.
    for(const match of content.matchAll(/(?:\b(?:import|export)\s+(?:[^;]*?\s+from\s*)?|\bimport\s*\()\s*["'](\.[^"']+)["']/g))pending.push(new URL(match[1],url));
  }
  const hash=createHash("sha256");hash.update(`release-phase-cache/v1\nnode:${process.versions.node}\n`);
  for(const [url,content]of [...files].sort(([a],[b])=>a.localeCompare(b)))hash.update(relative(root,fileURLToPath(url)).replaceAll("\\","/")+"\0"+content+"\0");
  return hash.digest("hex");
}

export function releaseAuditPhaseCache(directory,runtimeFingerprint,{onReuse=()=>{}}={}) {
  const folder=resolve(directory);mkdirSync(folder,{recursive:true});
  const signature=request=>createHash("sha256").update(JSON.stringify({runtimeFingerprint,...request})).digest("hex");
  const evidenceHash=row=>createHash("sha256").update(JSON.stringify(row)).digest("hex");
  const safeName=value=>String(value).replaceAll(/[^a-zA-Z0-9_-]/g,"_");
  const filename=request=>join(folder,`${safeName(request.template.source)}-${safeName(request.arrangement.id)}.json`);
  return {
    loadPhase(request){
      try{const saved=JSON.parse(readFileSync(filename(request),"utf8"));
        return saved.format==="white-release-phase-checkpoint/v1"&&saved.signature===signature(request)&&saved.row&&saved.evidenceHash===evidenceHash(saved.row)?saved.row:null;
      }catch(error){if(error.code==="ENOENT"||error instanceof SyntaxError)return null;throw error;}
    },
    savePhase(request,row){writeFileSync(filename(request),JSON.stringify({format:"white-release-phase-checkpoint/v1",signature:signature(request),evidenceHash:evidenceHash(row),row})+"\n");},
    onPhaseReused:onReuse,
  };
}

function validateRuntimeIdentity(runtime) {
  if(!runtime || typeof runtime.fingerprint!=="string" || !/^[0-9a-f]{64}$/.test(runtime.fingerprint) ||
    typeof runtime.node!=="string" || !/^\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/.test(runtime.node))
    throw new Error("Release collectionRuntime must contain a SHA-256 fingerprint and a Node version.");
}

function validateCollectionRuntime(report) {
  const runtime=report.collectionRuntime;
  validateRuntimeIdentity(runtime);
  const keys=Object.keys(runtime).sort().join(",");
  if(keys==="fingerprint,node")return;
  if(keys!=="additionalRuntimes,fingerprint,node" || !Array.isArray(runtime.additionalRuntimes) || !runtime.additionalRuntimes.length)
    throw new Error("Invalid release collectionRuntime provenance.");
  const claimed=new Set(),versions=new Map([[runtime.fingerprint,runtime.node]]);
  for(const group of runtime.additionalRuntimes){
    validateRuntimeIdentity(group);
    const row=report.templates.find(t=>t.source===group.source);
    if(Object.keys(group).sort().join(",")!=="fingerprint,node,projectionIds,source" || !Array.isArray(row?.arrangements) ||
        group.fingerprint===runtime.fingerprint || (versions.has(group.fingerprint)&&versions.get(group.fingerprint)!==group.node) ||
        !Array.isArray(group.projectionIds) || !group.projectionIds.length)
      throw new Error("Invalid release collectionRuntime projection group.");
    versions.set(group.fingerprint,group.node);
    const ids=new Set(row.arrangements.map(p=>p.id));
    for(const id of group.projectionIds){
      const key=JSON.stringify([group.source,id]);
      if(!ids.has(id) || claimed.has(key))throw new Error("Release collectionRuntime names an unknown or duplicate projection.");
      claimed.add(key);
    }
  }
}

export function verifyReleaseAuditPublication(saved,recomputed) {
  const recorded=decodeAuditReport(saved),original=recorded.collectionRuntime,current=recomputed.collectionRuntime;
  validateCollectionRuntime(recomputed);
  if(current.additionalRuntimes)throw new Error("Fresh release verification requires a single recomputation runtime.");
  if(recorded.releaseAuditVersion>=8 || original!==undefined)validateCollectionRuntime(recorded);
  const collections=original?[original,...(original.additionalRuntimes??[])]:[];
  if(collections.some(r=>r.fingerprint===current.fingerprint && r.node!==current.node))
    throw new Error("A release runtime fingerprint includes its Node version.");
  // Recreate the original evidence byte stream using its original attribution.
  // The options, every counter and every sampled or omitted witness must match.
  const comparison=original?{...recomputed,collectionRuntime:original}:recomputed;
  return {matches:auditPublicationMatches(recorded,comparison),recordedRuntime:original??null,verifiedRuntime:current};
}

export function releaseExampleIds(report) {
  // Keep an inspectable JZ witness in which the potential move reaches an empty square.
  const jz=report.templates.find(row=>row.source==="state_blocks/jz.txt");
  const example=jz?.cases.find(c=>c.kind==="non-state-queen-liberated" && c.liberation?.captured===null &&
    c.arrangementId?.endsWith("/interior-5") && c.witness?.at(-1)?.from);
  return example?[example.id]:[];
}

// The audit engine also accepts injected search-based diagnostic choosers.
// Official publications run the same fixed-route responder as the viewer.
export function programmedReleaseScope(scope) {
  return {...scope,transpositions:"The search merges positions with equivalent chess occupancy, original actor identities, Black pawn ownership, remaining White route and relevant physical history. For the central JZ route it retains the named pawn, last achieved waypoint, wall progress and genuine guardian liberations. Shorter arrivals can reopen a position. The fixed-route White responder checks the actual board on every turn. Planning-retry budgets apply only to an explicitly injected diagnostic chooser. JZ tests cover both side critical pawns present and both absent."};
}

export async function compileWhiteQueenReleaseAuditFile({check=false,source=null,checkpoint=null,phaseCheckpoints=null,workers=1,...options}={}) {
  const output=new URL("../dist/data/white-queen-release-audit.json",import.meta.url);
  // A normal refresh preserves explicitly recorded phase budgets as well as a
  // check. A targeted --source diagnostic uses only its requested limits.
  if(!source){try{options={...savedLocalAuditOptions(decodeAuditReport(JSON.parse(await readFile(output,"utf8"))),{release:true}),...options};}catch(error){if(check||error.code!=="ENOENT")throw error;}}
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url),"utf8"));
  const runtimeFingerprint=await releaseAuditRuntimeFingerprint();
  const completedRows=[];
  if(check && phaseCheckpoints)console.log("Release verification freshly collects every phase. The checkpoint directory is unused.");
  const raw=await collectReleaseAudit(templates,{...options,...(source?{sourceFilter:source}:{})},{workers,phaseCheckpoints:check?null:phaseCheckpoints,runtimeFingerprint,onProgress:row=>{
    if(checkpoint){
      completedRows.push(row);
      writeFileSync(checkpoint,JSON.stringify({complete:false,options,templates:completedRows})+"\n");
    }
    console.log(`${row.source}: ${row.status}; ${row.coverage.arrangements} phases, ${row.coverage.blackMoves} Black replies, ${row.coverage.endpoints} endpoints, ${row.coverage.tailClosed} completed finishing checks`);
  },onPhaseProgress:phase=>console.log(`  ${phase.source} / ${phase.arrangementId}: ${phase.blackMoves} Black replies, ${phase.endpoints} endpoints, ${phase.states} general positions, ${phase.tailClosed} completed finishing checks (${phase.tailEdges} replies)`)});
  if(runtimeFingerprint!==await releaseAuditRuntimeFingerprint())throw new Error("Release audit code or geometry changed during collection. Completed checkpoints remain tagged with their original inputs; rerun after the implementation is stable.");
  const report={
    ...packWhiteQueenReleaseAudit({...raw,scope:programmedReleaseScope(raw.scope)}),
    collectionRuntime:{fingerprint:runtimeFingerprint,node:process.versions.node},
  };
  if(source)console.log(JSON.stringify(report.summary));
  else if(check){
    const {matches,recordedRuntime,verifiedRuntime}=verifyReleaseAuditPublication(JSON.parse(await readFile(output,"utf8")),report);
    if(recordedRuntime)console.log(`Recorded collection runtime ${recordedRuntime.fingerprint} (Node ${recordedRuntime.node}).`);
    for(const group of recordedRuntime?.additionalRuntimes??[])console.log(`Recorded runtime ${group.fingerprint} (Node ${group.node}) collected ${group.projectionIds.length} projections of ${group.source}.`);
    console.log(`Recomputed using runtime ${verifiedRuntime.fingerprint} (Node ${verifiedRuntime.node}).`);
    if(!matches)throw new Error("Recomputed White queen release evidence differs from the publication.");
    console.log("The full release evidence digest matches.");
  }
  else {const published=await publishAuditReport({report,output:fileURLToPath(output),archiveDirectory:"audit-results",extraCaseIds:releaseExampleIds(report)});
    console.log(`Full evidence: ${published.archivePath}; compact publication: ${published.bytes} bytes.`);}
  if(checkpoint)writeFileSync(checkpoint,JSON.stringify({complete:true,report})+"\n");
  console.log(JSON.stringify(report.summary));return report;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2),options={};
  for(let i=0;i<args.length;i++){
    const arg=args[i];if(arg==="--check")options.check=true;
    else if(arg==="--joint-interiors")options.isolateInteriors=false;
    else if(arg==="--isolate-interiors")options.isolateInteriors=true;
    else if(arg==="--no-black-pass")options.allowBlackPass=false;
    else if(arg==="--allow-black-pass")options.allowBlackPass=true;
    else if(arg==="--stop-after-counterexample")options.stopAfterCounterexample=true;
    else if(arg==="--search-order")options.searchOrder=args[++i];
    else if(arg==="--source")options.source=args[++i];
    else if(arg==="--arrangement")options.arrangementFilter=args[++i];
    else if(arg==="--phase-options")options.phaseOptions=JSON.parse(await readFile(args[++i],"utf8"));
    else if(arg==="--checkpoint")options.checkpoint=args[++i];
    else if(arg==="--phase-checkpoints")options.phaseCheckpoints=args[++i];
    else if(arg==="--workers")options.workers=Number(args[++i]);
    else if(arg==="--edge-schedule")options.edgeSchedule=args[++i].split(",").map(Number);
    else if(["--max-nodes","--max-edges","--max-plies","--max-plan-nodes"].includes(arg))options[arg.slice(2).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=Number(args[++i]);
    else throw new Error(`Unknown option: ${arg}`);
  }
  if(options.arrangementFilter&&!options.source)throw new Error("--arrangement requires --source so a diagnostic cannot replace the full report.");
  await compileWhiteQueenReleaseAuditFile(options);
}
