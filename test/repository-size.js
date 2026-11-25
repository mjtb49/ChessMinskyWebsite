import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {checkSizeEntries,checkRepositorySize,isAuditArtifact} from "../tools/check-repository-size.js";

const policy={auditFileBytes:16,auditTotalBytes:24,newBlobBytes:32,essentialAssets:[]};
const audit=(name,bytes,changed=true)=>({path:`dist/data/${name}-audit.json`,bytes,changed});
test("audit and log ceilings include unchanged files and cannot be bypassed with an asset exception",()=>{
  assert.equal(checkSizeEntries([audit("standard",17,false)],policy).ok,false);
  const total=checkSizeEntries([audit("standard",13),audit("release",12,false)],policy);
  assert.equal(total.auditBytes,25);assert.match(total.errors.join("\n"),/unchanged files count too/);
  assert.equal(isAuditArtifact("reports/run.log"),true);
  assert.equal(isAuditArtifact("audit-results/raw.json"),true);
  assert.equal(isAuditArtifact("dist/data/assembled-boundary-verification.json"),true);
  for(const name of ["victory-march-games","march-first-exit-seeds","march-four-interiors","gate-capture-tests","four-state-guarded-capture-tests"])
    assert.equal(isAuditArtifact("dist/data/"+name+".json"),true,name);
  assert.equal(isAuditArtifact("dist/data/reviews/capture-overlay.json"),false);
  assert.throws(()=>checkSizeEntries([],{...policy,essentialAssets:[{path:"dist/data/standard-audit.json",maxBytes:100,reason:"Too large"}]}),/Invalid essential/);
});
test("essential assets need an exact path, reason and bounded allowance",()=>{
  const allowed={...policy,essentialAssets:[{path:"dist/essential.png",maxBytes:40,reason:"Required diagram"}]};
  assert.equal(checkSizeEntries([{path:"dist/essential.png",bytes:40}],allowed).ok,true);
  assert.equal(checkSizeEntries([{path:"dist/essential.png",bytes:41}],allowed).ok,false);
  assert.equal(checkSizeEntries([{path:"dist/other.png",bytes:33}],allowed).ok,false);
  assert.equal(checkSizeEntries([{path:"dist/old.png",bytes:33,changed:false}],allowed).ok,true);
  for(const entry of [{path:"dist/*.png",maxBytes:40,reason:"Pictures"},{path:"dist/a.png",maxBytes:40,reason:""}])
    assert.throws(()=>checkSizeEntries([],{...policy,essentialAssets:[entry]}),/Invalid essential/);
});
function fixture(t){
  const parent=fs.realpathSync(os.tmpdir()),cwd=fs.mkdtempSync(path.join(parent,"minsky-size-test-"));
  t.after(()=>{assert.equal(path.dirname(fs.realpathSync(cwd)),parent);fs.rmSync(cwd,{recursive:true,force:true});});
  const git=(...args)=>execFileSync("git",args,{cwd,encoding:"utf8",stdio:["ignore","pipe","pipe"]});git("init","--quiet");
  const write=(name,contents)=>{fs.mkdirSync(path.dirname(path.join(cwd,name)),{recursive:true});fs.writeFileSync(path.join(cwd,name),contents);};
  write("tools/repository-size-policy.json",JSON.stringify({...policy,newBlobBytes:1000}));git("add","tools/repository-size-policy.json");
  return{cwd,git,write};
}
test("the hook checks staged bytes and staged policy despite smaller unstaged replacements",t=>{
  const f=fixture(t);f.write("dist/data/test-audit.json","x".repeat(17));f.git("add","dist/data/test-audit.json");
  f.write("dist/data/test-audit.json","x");f.write("tools/repository-size-policy.json",JSON.stringify({...policy,auditFileBytes:100,auditTotalBytes:100,newBlobBytes:1000}));
  const staged=checkRepositorySize(f.cwd);assert.equal(staged.ok,false);assert.match(staged.errors[0],/audit-file limit/);
  assert.equal(checkRepositorySize(f.cwd,{worktree:true}).ok,true);
});
test("aggregate index checks include unchanged audit blobs and remove staged deletions",t=>{
  const f=fixture(t);f.write("tools/repository-size-policy.json",JSON.stringify({...policy,newBlobBytes:1000}));
  f.write("dist/data/first-audit.json","x".repeat(13));f.write("dist/data/second-audit.json","x".repeat(12));f.git("add",".");
  assert.equal(checkRepositorySize(f.cwd).auditBytes,25);assert.equal(checkRepositorySize(f.cwd).ok,false);
  f.git("rm","--cached","dist/data/second-audit.json");assert.equal(checkRepositorySize(f.cwd).auditBytes,13);assert.equal(checkRepositorySize(f.cwd).ok,true);
});
test("new generic staged blobs are measured without reading their unstaged replacement",t=>{
  const f=fixture(t);f.write("tools/repository-size-policy.json",JSON.stringify({...policy,newBlobBytes:200}));f.write("large.bin","x".repeat(201));f.git("add",".");f.write("large.bin","small");
  assert.equal(checkRepositorySize(f.cwd).ok,false);assert.equal(checkRepositorySize(f.cwd,{worktree:true}).ok,true);
});
test("installing the versioned hook does not overwrite an existing custom hook path",t=>{
  const f=fixture(t);f.git("config","core.hooksPath","custom-hooks");
  const installer=fileURLToPath(new URL("../tools/install-git-hooks.js",import.meta.url));
  assert.throws(()=>execFileSync(process.execPath,[installer],{cwd:f.cwd,stdio:"pipe"}),/Command failed/);
  assert.equal(f.git("config","--get","core.hooksPath").trim(),"custom-hooks");
});
