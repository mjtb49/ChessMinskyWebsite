import {readFile,writeFile} from "node:fs/promises";
import {writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {compileWhiteQueenReleaseAudit,packWhiteQueenReleaseAudit} from "../dist/white-queen-release-audit.js";

export async function compileWhiteQueenReleaseAuditFile({check=false,source=null,checkpoint=null,...options}={}) {
  const output=new URL("../dist/data/white-queen-release-audit.json",import.meta.url);
  // A normal refresh preserves explicitly recorded phase budgets as well as a
  // check. A targeted --source diagnostic uses only its requested limits.
  if(!source){try{options={...JSON.parse(await readFile(output,"utf8")).options,...options};}catch(error){if(check||error.code!=="ENOENT")throw error;}}
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url),"utf8"));
  const completedRows=[];
  const raw=compileWhiteQueenReleaseAudit(templates,{...options,...(source?{sourceFilter:source}:{})},row=>{
    completedRows.push(row);
    if(checkpoint)writeFileSync(checkpoint,JSON.stringify({complete:false,options,templates:completedRows})+"\n");
    console.log(`${row.source}: ${row.status}; ${row.coverage.arrangements} phases, ${row.coverage.blackMoves} Black replies, ${row.coverage.endpoints} endpoints`);
  },{onProgress:phase=>console.log(`  ${phase.source} / ${phase.arrangementId}: ${phase.blackMoves} Black replies, ${phase.endpoints} endpoints, ${phase.states} expanded positions`)});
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
    else if(["--max-nodes","--max-edges","--max-plies","--max-plan-nodes"].includes(arg))options[arg.slice(2).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=Number(args[++i]);
    else throw new Error(`Unknown option: ${arg}`);
  }
  if(options.arrangementFilter&&!options.source)throw new Error("--arrangement requires --source so a diagnostic cannot replace the full report.");
  await compileWhiteQueenReleaseAuditFile(options);
}
