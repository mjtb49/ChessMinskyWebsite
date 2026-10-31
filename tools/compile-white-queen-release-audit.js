import {readFile,writeFile} from "node:fs/promises";
import {writeFileSync,readFileSync,mkdirSync} from "node:fs";
import {pathToFileURL,fileURLToPath} from "node:url";
import {resolve,join,relative} from "node:path";
import {createHash} from "node:crypto";
import {compileWhiteQueenReleaseAudit,packWhiteQueenReleaseAudit} from "../dist/white-queen-release-audit.js";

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

export async function compileWhiteQueenReleaseAuditFile({check=false,source=null,checkpoint=null,phaseCheckpoints=null,...options}={}) {
  const output=new URL("../dist/data/white-queen-release-audit.json",import.meta.url);
  // A normal refresh preserves explicitly recorded phase budgets as well as a
  // check. A targeted --source diagnostic uses only its requested limits.
  if(!source){try{options={...JSON.parse(await readFile(output,"utf8")).options,...options};}catch(error){if(check||error.code!=="ENOENT")throw error;}}
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url),"utf8"));
  const runtimeFingerprint=phaseCheckpoints?await releaseAuditRuntimeFingerprint():null;
  const phaseCache=phaseCheckpoints?releaseAuditPhaseCache(phaseCheckpoints,runtimeFingerprint,{onReuse:phase=>console.log(`  Reused completed phase ${phase.source} / ${phase.arrangementId}`)}):{};
  const completedRows=[];
  const raw=compileWhiteQueenReleaseAudit(templates,{...options,...(source?{sourceFilter:source}:{})},row=>{
    completedRows.push(row);
    if(checkpoint)writeFileSync(checkpoint,JSON.stringify({complete:false,options,templates:completedRows})+"\n");
    console.log(`${row.source}: ${row.status}; ${row.coverage.arrangements} phases, ${row.coverage.blackMoves} Black replies, ${row.coverage.endpoints} endpoints, ${row.coverage.tailClosed} completed finishing checks`);
  },{...phaseCache,onProgress:phase=>console.log(`  ${phase.source} / ${phase.arrangementId}: ${phase.blackMoves} Black replies, ${phase.endpoints} endpoints, ${phase.states} general positions, ${phase.tailClosed} completed finishing checks (${phase.tailEdges} replies)`),
    onBudgetExtension:phase=>console.log(`  ${phase.source} / ${phase.arrangementId}: resume ${phase.pendingPositions} pending positions after ${phase.afterBlackMoves} tested replies; edge ceiling ${phase.previousMaxEdges} -> ${phase.maxEdges}`)});
  if(phaseCheckpoints&&runtimeFingerprint!==await releaseAuditRuntimeFingerprint())throw new Error("Release audit code or geometry changed during collection. Completed checkpoints remain tagged with their original inputs; rerun after the implementation is stable.");
  const report=packWhiteQueenReleaseAudit(raw);
  const json=JSON.stringify(report)+"\n";
  if(source)console.log(JSON.stringify(report.summary));
  else if(check){if(await readFile(output,"utf8")!==json)throw new Error("White queen release evidence is stale; run npm run audit:release.");}
  else await writeFile(output,json);
  if(checkpoint)writeFileSync(checkpoint,JSON.stringify({complete:true,report})+"\n");
  console.log(JSON.stringify(report.summary));return report;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2),options={};
  for(let i=0;i<args.length;i++){
    const arg=args[i];if(arg==="--check")options.check=true;
    else if(arg==="--source")options.source=args[++i];
    else if(arg==="--arrangement")options.arrangementFilter=args[++i];
    else if(arg==="--phase-options")options.phaseOptions=JSON.parse(await readFile(args[++i],"utf8"));
    else if(arg==="--checkpoint")options.checkpoint=args[++i];
    else if(arg==="--phase-checkpoints")options.phaseCheckpoints=args[++i];
    else if(arg==="--edge-schedule")options.edgeSchedule=args[++i].split(",").map(Number);
    else if(["--max-nodes","--max-edges","--max-plies","--max-plan-nodes"].includes(arg))options[arg.slice(2).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=Number(args[++i]);
    else throw new Error(`Unknown option: ${arg}`);
  }
  if(options.arrangementFilter&&!options.source)throw new Error("--arrangement requires --source so a diagnostic cannot replace the full report.");
  await compileWhiteQueenReleaseAuditFile(options);
}
