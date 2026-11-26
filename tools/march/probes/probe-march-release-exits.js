import {createHash} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {Worker,isMainThread,parentPort,workerData} from "node:worker_threads";
import {checkReleaseEscape,releaseEscapeCases} from "../fixtures/march-release-escape.js";

async function runCases(cases){
  const rows=[];
  for(const entry of cases){
    const {source,item}=entry;
    const row={source,id:item.id,kind:item.kind,releaseScope:item.releaseArea};
    try{
      const result=await checkReleaseEscape(entry);
      if(result.terminal)row.terminal=result;else row.exit=result;
    }catch(error){
      row.failure=error.message;
    }
    rows.push(row);
    if(rows.length===cases.length || cases[rows.length].source!==source)
      console.log(source);
  }
  return rows;
}

// Jobs in a component reuse the same assembled geometry. Balance the
// component groups by witness count and restore the input order for storage.
function distribute(cases,count){
  const sizes=new Map();
  for(const {source} of cases)sizes.set(source,(sizes.get(source)??0)+1);
  const groups=Array.from({length:count},()=>({size:0,sources:[]}));
  for(const [source,size] of [...sizes].sort((a,b)=>b[1]-a[1])){
    const least=groups.reduce((a,b)=>a.size<=b.size?a:b);
    least.sources.push(source);least.size+=size;
  }
  return groups;
}

function workerCases(full,sources){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{full,sources}});
    let result;
    worker.once("message",rows=>{result=rows;});
    worker.once("error",reject);
    worker.once("exit",code=>{
      if(code || !result)reject(new Error("The first-departure worker did not finish."));
      else resolve(result);
    });
  });
}

if(!isMainThread){
  const {full,sources}=workerData;
  const cases=(await releaseEscapeCases(full)).filter(c=>sources.includes(c.source));
  parentPort.postMessage(await runCases(cases));
}else{
  const flags=process.argv.slice(2);
  if(flags.length>1 || flags.some(flag=>flag!=="--full"))
    throw new Error("Use node tools/march/probes/probe-march-release-exits.js [--full].");
  const full=flags.includes("--full"),cases=await releaseEscapeCases(full);
  const groups=distribute(cases,full?3:2);
  const batches=await Promise.all(groups.map(g=>workerCases(full,g.sources)));
  const results=new Map(batches.flat().map(row=>[[row.source,row.id].join("/"),row]));
  const rows=cases.map(({source,item})=>{
    const row=results.get([source,item.id].join("/"));
    if(!row)throw new Error("Missing first-departure result: "+item.id);
    return row;
  });
  const report={node:process.versions.node,releaseEvidence:full?"full":"compact",
    openingLimit:40,whiteTurnLimit:50,cases:rows};
  const body=JSON.stringify(report)+"\n";
  const hash=createHash("sha256").update(body).digest("hex");
  const directory=new URL("../../../audit-results/march-first-exits/",import.meta.url);
  await mkdir(directory,{recursive:true});
  await writeFile(new URL(`${hash}.json`,directory),body);
  const success=rows.filter(row=>row.exit).length;
  const kings=rows.filter(r=>r.terminal).length;
  console.log(`${success}/${rows.length} first departures, ${kings} earlier physical king captures. audit-results/march-first-exits/${hash}.json`);
  if(success+kings!==rows.length)process.exitCode=1;
}
