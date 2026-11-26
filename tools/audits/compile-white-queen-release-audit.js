import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {writeFileSync,readFileSync,mkdirSync} from "node:fs";
import {pathToFileURL,fileURLToPath} from "node:url";
import {resolve,join,relative} from "node:path";
import {createHash} from "node:crypto";
import {Worker} from "node:worker_threads";
import {auditWhiteQueenRelease,compileWhiteQueenReleaseAudit,packWhiteQueenReleaseAudit,releaseAuditSettings,whiteQueenReleaseJobs,whiteQueenReleasePhaseRequest,combineWhiteQueenReleasePhases,whiteQueenReleaseReport,WHITE_QUEEN_RELEASE_AUDIT_VERSION,DEFAULT_RELEASE_AUDIT_OPTIONS} from "../../src/analysis/search/white-queen-release-audit.js";
import {decodeAuditReport} from "../../src/review/deviations/audit-report-view.js";
import {auditPublicationMatches} from "./audit-publication-check.js";
import {publishAuditReport} from "./compact-audit-publication.js";


// Schedule by authored start so a large component can use every worker. The
// main thread owns checkpoints and combines rows in their original order.
export async function collectReleaseAudit(templates,options,{workers=1,phaseCheckpoints=null,runtimeFingerprint=null,onProgress=()=>{},onPhaseProgress=()=>{}}={}) {
  if(!Number.isSafeInteger(workers)||workers<1||workers>16)throw new Error("workers must be an integer from 1 to 16");
  const cache=phaseCheckpoints?releaseAuditPhaseCache(phaseCheckpoints,runtimeFingerprint):null;
  if(workers===1)return compileWhiteQueenReleaseAudit(templates,options,onProgress,{...cache,onProgress:onPhaseProgress});
  options=releaseAuditSettings(options);
  const jobs=[...whiteQueenReleaseJobs(templates,options)];
  const pending=[];
  for(const job of jobs){
    job.phases=new Array(job.arrangements.length);
    job.arrangements.forEach((arrangement,index)=>{
      const request=cache&&whiteQueenReleasePhaseRequest(job,arrangement,options);
      const cached=request&&cache.loadPhase(request);
      if(cached)job.phases[index]={...cached,effectiveOptions:{...DEFAULT_RELEASE_AUDIT_OPTIONS,...options}};
      else pending.push({job,index,request});
    });
    pending.push({job,index:null});
  }
  let next=0;
  const running=[];
  try{
    await Promise.all(Array.from({length:Math.min(workers,pending.length)},()=>new Promise((done,reject)=>{
      const worker=new Worker(new URL("./white-queen-release-worker.js",import.meta.url),{workerData:{options}});
      running.push(worker);
      let task;
      function dispatch(){
        task=pending[next++];
        if(!task){worker.postMessage(null);return;}
        const {job,index}=task;
        worker.postMessage({template:job.template,regions:job.regions,...(index===null?
          {setupArrangements:job.setupArrangements,empty:!job.arrangements.length}:{arrangement:job.arrangements[index]})});
      }
      worker.on("message",result=>{
        try{
          const {job,index,request}=task;
          if(index===null){job.inventory=result.inventory;job.empty=result.empty;}
          else{
            job.phases[index]=result.row;
            if(request)cache.savePhase(request,result.row);
            onPhaseProgress(result.progress);
          }
          dispatch();
        }catch(error){reject(error);}
      });
      worker.on("error",reject);
      worker.on("exit",code=>!task&&code===0?done():reject(new Error(`Release audit worker stopped before completion (exit ${code}).`)));
      dispatch();
    })));
  }catch(error){await Promise.all(running.map(worker=>worker.terminate()));throw error;}
  const rows=jobs.map(job=>{
    const row=job.empty??combineWhiteQueenReleasePhases(job.phases);
    row.coverage.setupInventory=job.inventory;
    onProgress(row);return row;
  });
  return whiteQueenReleaseReport(rows,options);
}

export async function releaseAuditRuntimeFingerprint() {
  const root=fileURLToPath(new URL("../../",import.meta.url)),pending=[new URL("../../src/analysis/search/white-queen-release-audit.js",import.meta.url),new URL("../../src/data/templates.json",import.meta.url)],files=new Map();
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
  const reuse=runtime.verifiedReuse;
  if(Object.keys(runtime).sort().join(",")!==(reuse?"fingerprint,node,verifiedReuse":"fingerprint,node"))throw new Error("Invalid release collectionRuntime provenance.");
  if(!reuse)return;
  validateRuntimeIdentity(reuse.sourceRuntime);
  if(reuse.sourceRuntime.fingerprint===runtime.fingerprint||!/^audit-results\/release-equivalence-[a-f0-9]{64}\.json$/.test(reuse.archivePath)||
      reuse.archivePath!==`audit-results/release-equivalence-${reuse.sha256}.json`||!reuse.rationale?.trim()||!reuse.phases)throw new Error("Invalid release phase reuse provenance.");
  for(const [source,ids] of Object.entries(reuse.phases)){
    const row=report.templates.find(t=>t.source===source);
    if(!row||!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!row.arrangements.some(a=>a.id===id)))throw new Error("Unknown or duplicate phase in release reuse provenance.");
  }
  if(reuse.measurements){
    const unaccounted=new Set(Object.entries(reuse.phases).flatMap(([source,ids])=>ids.map(id=>JSON.stringify([source,id]))));
    for(const [fingerprint,sources] of Object.entries(reuse.measurements)){
      if(!/^[a-f0-9]{64}$/.test(fingerprint)||fingerprint===runtime.fingerprint)throw new Error("Invalid original measurement runtime.");
      for(const [source,rows] of Object.entries(sources))for(const [id,digest] of Object.entries(rows)){
        if(!/^[a-f0-9]{64}$/.test(digest)||!unaccounted.delete(JSON.stringify([source,id])))throw new Error("Invalid or duplicate original release measurement.");
      }
    }
    if(unaccounted.size)throw new Error("Missing original release measurement.");
  }
}

export function releasePhaseEvidenceHash(row,id){
  const phase=row.coverage.arrangementCoverage.find(p=>p.id===id);
  const arrangement=row.arrangements.find(a=>a.id===id);
  if(!phase||!arrangement)throw new Error(`Missing release evidence for ${row.source} / ${id}.`);
  return createHash("sha256").update(JSON.stringify([arrangement,phase,row.cases.filter(item=>item.arrangementId===id)])).digest("hex");
}

async function verifiedReuseFor(report,path){
  const bytes=await readFile(path);
  const proof=JSON.parse(bytes),sha256=createHash("sha256").update(bytes).digest("hex");
  const archivePath=`audit-results/release-equivalence-${sha256}.json`;
  if(resolve(path)!==resolve(archivePath)||proof.format!=="white-release-equivalence/v1"||proof.targetFingerprint!==report.collectionRuntime.fingerprint)throw new Error("The content-addressed release equivalence record must name this exact runtime.");
  const phases={},measurements={};
  for(const item of proof.phases){
    const row=report.templates.find(t=>t.source===item.source);
    if(!row||releasePhaseEvidenceHash(row,item.id)!==item.evidenceHash)throw new Error(`Independently verified phase differs from the publication: ${item.source} / ${item.id}.`);
    (phases[item.source]??=[]).push(item.id);
    if(proof.sourcePublication){
      const bySource=measurements[item.measuredRuntimeFingerprint]??={};
      (bySource[item.source]??={})[item.id]=item.measuredFullRowSha256;
    }
  }
  return {sourceRuntime:proof.sourceRuntime,rationale:proof.rationale,archivePath,sha256,phases,...(proof.sourcePublication?{measurements}:{})};
}

export function verifyReleaseAuditPublication(saved,recomputed) {
  const recorded=decodeAuditReport(saved);
  validateCollectionRuntime(recorded);
  validateCollectionRuntime(recomputed);
  const original=recorded.collectionRuntime,current=recomputed.collectionRuntime;
  if(original.fingerprint===current.fingerprint&&original.node!==current.node)throw new Error("A release runtime fingerprint includes its Node version.");
  return {matches:auditPublicationMatches(recorded,{...recomputed,collectionRuntime:original}),recordedRuntime:original,verifiedRuntime:current};
}

export function releaseExampleIds(report) {
  const cases=report.templates.find(row=>row.source==="state_blocks/jz.txt")?.cases??[];
  const interiorFive=cases.filter(item=>item.criticalPawn?.areaId?.endsWith("/interior-5"));
  const empty=interiorFive.find(item=>item.kind==="non-state-queen-liberated" && item.liberation?.captured===null);
  const authorExample=interiorFive.find(item=>item.criticalPawn.origin.join()==="65,52" &&
    item.witness[item.criticalPawn.ply-1]?.from?.join()==="68,55");
  const largestQueues=report.templates.flatMap(row=>row.coverage.arrangementCoverage.filter(phase=>phase.pendingPositions)
    .map(phase=>({row,phase}))).sort((a,b)=>b.phase.pendingPositions-a.phase.pendingPositions).slice(0,3);
  const pending=largestQueues.flatMap(({row,phase})=>{
    const pockets=row.cases.filter(item=>item.arrangementId===phase.id&&item.kind==="pending-frontier").sort((a,b)=>b.occurrences-a.occurrences);
    return [pockets[0],pockets.find(item=>item.pendingBlackReplyCursor.total-item.pendingBlackReplyCursor.offset>1)];
  });
  return [...new Set([empty,authorExample,...pending].filter(Boolean).map(item=>item.id))];
}

// The audit engine also accepts injected search-based diagnostic choosers.
// Official publications run the same fixed-route responder as the viewer.
export function programmedReleaseScope(scope) {
  return {...scope,
    counters:"The search counts every observed branch stop and queued position. The full archive groups witnesses by start, critical-pawn interior and outcome kind, with occurrence and reason counts. The compact reviewer shows a sample of those groups and retains the full counts. Unresolved includes branch stops and queued positions. Inconclusive covers uncertainty from search limits, planning, geometry and cycles. Adjoining context, player input and missing White responses are counted separately. A queued position’s replay lists its remaining legal replies. Their descendants still require examination.",
    transpositions:"The search merges positions with equivalent chess occupancy, original actor identities, Black pawn ownership, remaining White route and relevant physical history. In either WHITE-input entrance it remembers whether the state queen captured a bishop from (36,41) after taking the pawn on (38,41). That history permits a direct capture on (27,32) when safe. For the central JZ route it retains the named pawn, last achieved waypoint, wall progress and genuine guardian liberations. Shorter arrivals can reopen a position. The fixed-route White responder checks the actual board on every turn. Planning-retry budgets apply only to an explicitly injected diagnostic chooser. JZ tests cover both side critical pawns present and both absent."};
}

async function savedReleaseOptions(output){
  const report=decodeAuditReport(JSON.parse(await readFile(output,"utf8")));
  return report.releaseAuditVersion===WHITE_QUEEN_RELEASE_AUDIT_VERSION?report.options:{};
}

export async function checkPublishedReleaseStart(source,id){
  const report=decodeAuditReport(JSON.parse(await readFile(new URL("../../src/data/white-queen-release-audit.json",import.meta.url),"utf8")));
  const component=report.templates.find(t=>t.source===source);
  const expected=component?.coverage.arrangementCoverage.find(phase=>phase.id===id);
  if(!expected)throw new Error("Supply an exact component source and an authored release ID from the current inventory.");
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url),"utf8"));
  const options=releaseAuditSettings({...report.options,sourceFilter:source,arrangementFilter:id});
  const [job]=whiteQueenReleaseJobs(templates,options);
  const raw=auditWhiteQueenRelease(job.template,job.arrangements,options,{regions:job.regions});
  // The stored publication contains JSON values. In-memory optional fields
  // such as pieces on an isolated setup may have the value undefined.
  const [row]=JSON.parse(JSON.stringify(packWhiteQueenReleaseAudit({templates:[raw]}).templates));
  assert.deepEqual(row.coverage.arrangementCoverage,[expected]);
  const cases=new Map(row.cases.map(item=>[item.id,item]));
  for(const item of component.cases.filter(item=>item.arrangementId===id))assert.deepEqual(cases.get(item.id),item);
  let evidence="published counts and retained replays";
  if(report.publication?.archivePath){
    const archive=new URL("../../"+report.publication.archivePath,import.meta.url);
    if(!archive.href.startsWith(new URL("../../audit-results/",import.meta.url).href))throw new Error("Release evidence archive must be in audit-results.");
    let bytes;
    try{bytes=await readFile(archive);}catch(error){if(error.code!=="ENOENT")throw error;}
    if(bytes){
      if(createHash("sha256").update(bytes).digest("hex")!==report.publication.originalReportHash)throw new Error("Full release evidence archive failed its digest check.");
      const original=JSON.parse(bytes).templates.find(t=>t.source===source);
      assert.deepEqual(row.cases,original.cases.filter(item=>item.arrangementId===id));
      assert.deepEqual(row.arrangements,original.arrangements.filter(item=>item.id===id));
      evidence="published counts and all unsampled replays";
    }
  }
  console.log(`Verified ${source} / ${id} at its recorded bounds (${expected.blackMoves} Black replies, ${evidence}).`);
}

export async function compileWhiteQueenReleaseAuditFile({check=false,source=null,checkpoint=null,phaseCheckpoints=null,verifiedReuse=null,workers=1,...options}={}) {
  const output=new URL("../../src/data/white-queen-release-audit.json",import.meta.url);
  // A normal refresh preserves explicitly recorded phase budgets as well as a
  // check. A targeted --source diagnostic uses only its requested limits.
  if(!source){try{options={...await savedReleaseOptions(output),...options};}catch(error){if(check||error.code!=="ENOENT")throw error;}}
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url),"utf8"));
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
  const packed=packWhiteQueenReleaseAudit(raw);
  const report={
    ...packed,scope:programmedReleaseScope(packed.scope),
    collectionRuntime:{fingerprint:runtimeFingerprint,node:process.versions.node},
  };
  if(verifiedReuse){
    report.collectionRuntime.verifiedReuse=await verifiedReuseFor(report,verifiedReuse);
    validateCollectionRuntime(report);
  }
  if(source)console.log(JSON.stringify(report.summary));
  else if(check){
    const {matches,recordedRuntime,verifiedRuntime}=verifyReleaseAuditPublication(JSON.parse(await readFile(output,"utf8")),report);
    if(recordedRuntime)console.log(`Recorded collection runtime ${recordedRuntime.fingerprint} (Node ${recordedRuntime.node}).`);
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
  if(args[0]==="--check-start"){
    if(args.length!==3)throw new Error("--check-start requires a component source and a release ID.");
    await checkPublishedReleaseStart(args[1],args[2]);
  }else await runCollection(args,options);
}

async function runCollection(args,options){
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
    else if(arg==="--verified-reuse")options.verifiedReuse=args[++i];
    else if(arg==="--workers")options.workers=Number(args[++i]);
    else if(arg==="--edge-schedule")options.edgeSchedule=args[++i].split(",").map(Number);
    else if(["--max-nodes","--max-edges","--max-plies","--max-plan-nodes"].includes(arg))options[arg.slice(2).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=Number(args[++i]);
    else throw new Error(`Unknown option: ${arg}`);
  }
  if(options.arrangementFilter&&!options.source)throw new Error("--arrangement requires --source so a diagnostic cannot replace the full report.");
  await compileWhiteQueenReleaseAuditFile(options);
}
