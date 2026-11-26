import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {publishAuditReport} from "./compact-audit-publication.js";

// Publication only: this command never starts, resumes or deepens a search.
const args=process.argv.slice(2),options={};
for(let index=0;index<args.length;index++){
  const flag=args[index];
  if(!["--input","--output","--sampling-scope","--extra-case-id"].includes(flag)||!args[index+1]||args[index+1].startsWith("--"))
    throw new Error("Usage: node tools/audits/publish-audit-report.js --input <full-local.json> --output <compact-public.json> [--sampling-scope case-array|report] [--extra-case-id <id> ...]");
  const value=args[++index];
  if(flag==="--extra-case-id")(options.extraCaseIds??=[]).push(value);
  else options[flag.slice(2)]=value;
}
if(!options.input||!options.output)throw new Error("Both --input and --output are required");
if(resolve(options.input)===resolve(options.output))throw new Error("Keep the full input separate from its compact publication");
const rawText=await readFile(options.input,"utf8"),report=JSON.parse(rawText);
const result=await publishAuditReport({report,rawText,output:options.output,archiveDirectory:"audit-results",samplingScope:options["sampling-scope"]??"case-array",extraCaseIds:options.extraCaseIds??[]});
console.log(`Published ${result.bytes} bytes to ${options.output}; full evidence preserved at ${result.archivePath}.`);
