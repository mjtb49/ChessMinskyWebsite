import {readFile,writeFile,rename,mkdir} from "node:fs/promises";
import {fileURLToPath,pathToFileURL} from "node:url";
import {dirname,resolve} from "node:path";
import {createHash} from "node:crypto";
import {compileExposedEntranceAudit} from "../dist/exposed-entrance-audit.js";

export async function compileExposedEntranceAuditFile({check=false,output=new URL("../dist/data/exposed-entrance-audit.json",import.meta.url)}={}){
  const raw=await readFile(new URL("../dist/data/templates.json",import.meta.url),"utf8"),{templates}=JSON.parse(raw);
  const sha=value=>createHash("sha256").update(value).digest("hex");
  const inputs=new Map(),pending=[new URL("../dist/exposed-entrance-audit.js",import.meta.url)];
  while(pending.length){const url=pending.pop();if(inputs.has(url.href))continue;
    const content=await readFile(url,"utf8");inputs.set(url.href,content);
    if(url.pathname.endsWith(".js"))for(const match of content.matchAll(/(?:\b(?:import|export)\s+(?:[^;]*?\s+from\s*)?|\bimport\s*\()\s*["'](\.[^"']+)["']/g))pending.push(new URL(match[1],url));}
  const hash=createHash("sha256"),root=new URL("../",import.meta.url).href;
  for(const [url,content]of [...inputs].sort(([a],[b])=>a.localeCompare(b)))hash.update(url.slice(root.length)+"\0"+content+"\0");
  const report=compileExposedEntranceAudit(templates);
  report.provenance={templatesSha256:sha(raw),runtimeSha256:hash.digest("hex"),node:process.versions.node};
  report.templates=report.templates.map((row,i)=>({...row,geometrySha256:sha(JSON.stringify(templates[i]))}));
  const json=JSON.stringify(report)+"\n";
  if(check){if(await readFile(output,"utf8")!==json)throw new Error("Exposed entrance evidence is stale; run npm run audit:exposed.");}
  else{const target=output instanceof URL?fileURLToPath(output):resolve(output),temporary=`${target}.${process.pid}.tmp`;
    // Preserve the previous policy's exact evidence before replacing its public summary.
    try{const previous=await readFile(target,"utf8");if(previous!==json){
      const archive=new URL(`../audit-results/exposed-entrance-audit-${sha(previous)}.json`,import.meta.url);
      await mkdir(dirname(fileURLToPath(archive)),{recursive:true});await writeFile(archive,previous);
    }}catch(error){if(error.code!=="ENOENT")throw error;}
    await mkdir(dirname(target),{recursive:true});await writeFile(temporary,json);await rename(temporary,target);}
  console.log(JSON.stringify(report.summary));return report;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{const args=process.argv.slice(2);if(args.some(arg=>arg!=="--check"))throw new Error("Only --check is supported.");
    const report=await compileExposedEntranceAuditFile({check:args.includes("--check")});
    if(report.status==="failure"){console.error(`${report.summary.failedEntrances} entrance defense obligations failed across ${report.summary.failedComponents} components.`);process.exitCode=1;}
  }catch(error){console.error(error.message);process.exitCode=1;}
}
