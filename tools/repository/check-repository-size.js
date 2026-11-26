import fs from "node:fs";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const reviewReport=/^(?:src|dist)\/data\/[^/]*(?:audit|followup|deviation|release|assembled|march|capture-tests)[^/]*\.json$/i;
export const isAuditArtifact=name=>/^audit-results\//i.test(name)||/\.log$/i.test(name)||reviewReport.test(name);
const policyPath="tools/repository-size-policy.json";
const mib=bytes=>`${(bytes/1048576).toFixed(2)} MiB`;
const git=(cwd,args,options={})=>execFileSync("git",args,{cwd,encoding:"utf8",maxBuffer:16*1024*1024,...options});

export function checkSizeEntries(entries,policy){
  for(const key of ["auditFileBytes","auditTotalBytes","newBlobBytes"])
    if(!Number.isSafeInteger(policy[key])||policy[key]<=0)throw new Error(`Invalid size policy: ${key}`);
  if(!Array.isArray(policy.essentialAssets))throw new Error("Invalid essentialAssets allowlist");
  const allowed=new Map();
  for(const item of policy.essentialAssets){
    if(!item||typeof item.path!=="string"||!item.path||item.path.includes("\\")||item.path.startsWith("/")||item.path.split("/").includes("..")
      ||/[?*]/.test(item.path)||allowed.has(item.path)||!Number.isSafeInteger(item.maxBytes)||item.maxBytes<=0
      ||typeof item.reason!=="string"||!item.reason.trim()||isAuditArtifact(item.path))throw new Error("Invalid essential-asset exception: use one exact non-audit path, byte ceiling and reason");
    allowed.set(item.path,item);
  }
  const errors=[],auditEntries=entries.filter(item=>isAuditArtifact(item.path));
  for(const item of entries){
    if(!Number.isSafeInteger(item.bytes)||item.bytes<0)throw new Error(`Invalid blob size: ${item.path}`);
    if(isAuditArtifact(item.path)){
      if(item.bytes>policy.auditFileBytes)errors.push(`${item.path}: ${mib(item.bytes)} exceeds the ${mib(policy.auditFileBytes)} audit-file limit`);
    }else if(item.changed!==false&&item.bytes>(allowed.get(item.path)?.maxBytes??policy.newBlobBytes)){
      errors.push(`${item.path}: ${mib(item.bytes)} exceeds its ${mib(allowed.get(item.path)?.maxBytes??policy.newBlobBytes)} blob limit`);
    }
  }
  const auditBytes=auditEntries.reduce((sum,item)=>sum+item.bytes,0);
  if(auditBytes>policy.auditTotalBytes)errors.push(`All ${auditEntries.length} audit/log files total ${mib(auditBytes)}, exceeding ${mib(policy.auditTotalBytes)}; unchanged files count too`);
  return {ok:errors.length===0,errors,files:entries.length,auditFiles:auditEntries.length,auditBytes};
}

export function repositorySizeEntries(cwd,{worktree=false}={}){
  if(worktree){
    const names=[...new Set(git(cwd,["ls-files","--cached","--others","--exclude-standard","-z"]).split("\0").filter(Boolean))];
    return names.flatMap(name=>{let stat;try{stat=fs.lstatSync(path.join(cwd,name));}catch(error){if(error.code==="ENOENT")return [];throw error;}
      return stat.isFile()||stat.isSymbolicLink()?[{path:name,bytes:stat.size,changed:true}]:[];});
  }
  const changed=new Set(git(cwd,["diff","--cached","--name-only","--diff-filter=ACMR","-z"]).split("\0").filter(Boolean));
  const records=git(cwd,["ls-files","--stage","-z"]).split("\0").filter(Boolean).map(line=>{
    const tab=line.indexOf("\t"),[mode,oid,stage]=line.slice(0,tab).split(" "),name=line.slice(tab+1);
    if(stage!=="0")throw new Error(`Resolve the unmerged index before checking sizes: ${name}`);
    return {path:name,oid,mode,changed:changed.has(name)};
  }).filter(item=>item.mode!=="160000");
  if(!records.length)return [];
  const oids=[...new Set(records.map(item=>item.oid))],sizes=new Map(git(cwd,["cat-file","--batch-check=%(objectname) %(objecttype) %(objectsize)"],{input:oids.join("\n")+"\n"}).trim().split("\n").map(line=>{
    const [oid,type,size]=line.trim().split(" ");if(type!=="blob")throw new Error(`Expected staged blob: ${oid}`);return [oid,Number(size)];
  }));
  return records.map(item=>({path:item.path,bytes:sizes.get(item.oid),changed:item.changed}));
}

export function checkRepositorySize(cwd,{worktree=false}={}){
  // For the staged check both policy and file sizes come from the index. An
  // unstaged smaller working copy cannot conceal an oversized staged blob.
  const policy=JSON.parse(worktree?fs.readFileSync(path.join(cwd,policyPath),"utf8"):git(cwd,["show",":"+policyPath]));
  return checkSizeEntries(repositorySizeEntries(cwd,{worktree}),policy);
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const args=process.argv.slice(2);if(args.some(arg=>arg!=="--staged"&&arg!=="--worktree")||args.includes("--staged")&&args.includes("--worktree"))throw new Error("Usage: node tools/repository/check-repository-size.js [--staged|--worktree]");
    const worktree=args.includes("--worktree"),cwd=git(process.cwd(),["rev-parse","--show-toplevel"]).trim(),result=checkRepositorySize(cwd,{worktree});
    if(!result.ok){console.error(`Repository size check failed (${worktree?"working tree":"staged index"}):\n${result.errors.map(message=>"- "+message).join("\n")}\nKeep full audit output in ignored local storage; publish compact summaries and selected witnesses.`);process.exitCode=1;}
    else console.log(`Repository sizes OK (${worktree?"working tree":"staged index"}): ${result.auditFiles} audit/log files, ${mib(result.auditBytes)} total.`);
  }catch(error){console.error(error.message);process.exitCode=1;}
}
