import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {fileURLToPath,pathToFileURL} from "node:url";
import {relative} from "node:path";
import {Worker} from "node:worker_threads";
import {compileRegisterQueenAudit,summarizeRegisterQueenAudit} from "../../src/analysis/search/register-queen-audit.js";
import {publishAuditReport} from "./compact-audit-publication.js";
import {verifyCollectedAudit} from "./audit-publication-check.js";
import {decodeAuditReport} from "../../src/review/deviations/audit-report-view.js";

export async function registerQueenAuditFingerprint(){
  const root=fileURLToPath(new URL("../../",import.meta.url));
  const pending=[new URL("../../src/analysis/search/register-queen-audit.js",import.meta.url),new URL("../../src/data/templates.json",import.meta.url)],files=new Map();
  while(pending.length){const url=pending.pop();if(files.has(url.href))continue;
    const content=await readFile(url,"utf8");files.set(url.href,content);
    if(url.pathname.endsWith(".js"))for(const match of content.matchAll(/(?:\b(?:import|export)\s+(?:[^;]*?\s+from\s*)?|\bimport\s*\()\s*["'](\.[^"']+)["']/g))pending.push(new URL(match[1],url));
  }
  const hash=createHash("sha256");hash.update(`register-queen-runtime/v1\nnode:${process.versions.node}\n`);
  for(const [url,content]of [...files].sort(([a],[b])=>a.localeCompare(b)))hash.update(relative(root,fileURLToPath(url)).replaceAll("\\","/")+"\0"+content+"\0");
  return hash.digest("hex");
}

export async function collectRegisterQueenAudit(templates,options={}, {workers=1,onProgress=()=>{}}={}){
  if(!Number.isSafeInteger(workers)||workers<1||workers>16)throw new Error("workers must be an integer from 1 to 16");
  if(workers===1){
    const base=compileRegisterQueenAudit(templates,options,{includeSource:()=>false}),rows=[];
    for(const template of templates)for(const row of compileRegisterQueenAudit([template],options).templates){rows.push(row);onProgress(row);}
    return {...base,templates:rows,summary:summarizeRegisterQueenAudit(rows)};
  }
  const base=compileRegisterQueenAudit(templates,options,{includeSource:()=>false});
  // Start larger boards early. Each idle worker takes the next independent
  // root, so one long search cannot leave a queue of unstarted small roots.
  const pending=[...templates].sort((a,b)=>a.pieces.length-b.pieces.length),running=[],rows=[];
  function runWorker(){
    return new Promise((resolve,reject)=>{
      const worker=new Worker(new URL("./register-queen-audit-worker.js",import.meta.url),{workerData:{options}});
      running.push(worker);
      let finished=false;
      const next=()=>{
        const template=pending.pop();
        finished=!template;
        worker.postMessage(template??null);
      };
      worker.on("message",row=>{if(row){rows.push(row);onProgress(row);}next();});
      worker.on("error",reject);
      worker.on("exit",code=>finished&&code===0?resolve():reject(new Error(`Register-queen worker stopped before completion (${code})`)));
      next();
    });
  }
  try{await Promise.all(Array.from({length:Math.min(workers,templates.length)},runWorker));}
  catch(error){await Promise.all(running.map(worker=>worker.terminate()));throw error;}
  const order=new Map(templates.map((template,index)=>[template.source,index]));rows.sort((a,b)=>order.get(a.source)-order.get(b.source));
  return {...base,templates:rows,summary:summarizeRegisterQueenAudit(rows)};
}

export async function compileRegisterQueenAuditFile({check=false,source=null,workers=4,output=null,...options}={}){
  if(check&&source)throw new Error("--check applies to the complete published inventory, not a filtered diagnostic");
  const target=output??fileURLToPath(new URL("../../src/data/register-queen-audit.json",import.meta.url));
  // Full publication and verification use the same per-source budgets.
  // A filtered probe, fresh output or explicit settings can use its own limits.
  if((check||(!source&&!output))&&!Object.keys(options).length){
    const saved=await readFile(target,"utf8").catch(error=>{
      if(!check&&error.code==="ENOENT")return null;
      throw error;
    });
    if(saved)options={...decodeAuditReport(JSON.parse(saved)).options};
  }
  const raw=await readFile(new URL("../../src/data/templates.json",import.meta.url),"utf8"),all=JSON.parse(raw).templates;
  const templates=source?all.filter(template=>template.source.includes(source)):all;
  if(!templates.length)throw new Error("No matching source");
  // Ordinary runs use 1,024 states / 20,000 edges, including pipes. They never
  // load, resume or replace the extended pipe archive or its checkpoints.
  // Per-source non-pipe limits are recorded explicitly in the publication.
  options={...options,sourceOptions:{...options.sourceOptions}};
  const runtime=await registerQueenAuditFingerprint();
  const report=await collectRegisterQueenAudit(templates,options,{workers,onProgress:row=>console.log(`${row.source}: ${row.status}; ${row.coverage.testedBlackTurns} Black turns, ${row.coverage.testedActivatedPawnMoves} enabled-pawn moves, ${row.coverage.failures} failed branches, ${row.coverage.pendingPositions} pending positions`)});
  if(runtime!==await registerQueenAuditFingerprint())throw new Error("Register-queen audit code or geometry changed during collection; rerun with stable inputs");
  report.provenance={runtimeFingerprint:runtime,templatesSha256:createHash("sha256").update(raw).digest("hex"),node:process.versions.node,
    runtimeFingerprintScheme:"register-queen-runtime/v1: relative import graph, templates and Node version"};
  if(check){console.log(verifyCollectedAudit(JSON.parse(await readFile(target,"utf8")),report));}
  else if(!source||output){const published=await publishAuditReport({report,output:target,archiveDirectory:"audit-results",rawText:JSON.stringify(report)+"\n"});
    console.log(`Full evidence: ${published.archivePath}; compact publication: ${published.bytes} bytes.`);}
  console.log(JSON.stringify(report.summary));return report;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2),options={};
  for(let i=0;i<args.length;i++){
    const arg=args[i];if(arg==="--check")options.check=true;
    else if(arg==="--source")options.source=args[++i];
    else if(arg==="--output")options.output=args[++i];
    else if(arg==="--options-file")Object.assign(options,JSON.parse(await readFile(args[++i],"utf8")));
    else if(["--workers","--max-queens","--halo","--max-nodes","--max-edges","--max-cases","--max-frontier"].includes(arg))options[arg.slice(2).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=Number(args[++i]);
    else throw new Error(`Unknown option: ${arg}`);
  }
  await compileRegisterQueenAuditFile(options);
}
