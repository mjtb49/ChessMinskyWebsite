import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readFile,writeFile,readdir,rm,mkdir} from "node:fs/promises";
import {resolve,relative,join,sep} from "node:path";
import {releaseAuditPhaseCache,releaseAuditRuntimeFingerprint,collectReleaseAudit,verifyReleaseAuditPublication} from "../tools/compile-white-queen-release-audit.js";
import {prepareAuditPublication} from "../tools/compact-audit-publication.js";

test("release phase checkpoints require identical policy inputs and intact completed evidence",async()=>{
  const workspace=resolve("."),temporary=join(workspace,".tmp");await mkdir(temporary,{recursive:true});
  const folder=await mkdtemp(join(temporary,"release-cache-test-"));
  try{
    const request={template:{source:"transitions/example.txt",pieces:[[1,1,"queensW"]]},arrangement:{id:"release-0",stateQueenOrigin:[1,1]},
      options:{maxEdges:512,edgeSchedule:[512,2048,8192]},regions:{interior:[[1,1]]}};
    const row={source:request.template.source,coverage:{blackMoves:23,pendingPositions:0},cases:[]};
    const cache=releaseAuditPhaseCache(folder,"policy-A");assert.equal(cache.loadPhase(request),null);
    cache.savePhase(request,row);assert.deepEqual(cache.loadPhase(request),row);
    assert.equal(releaseAuditPhaseCache(folder,"policy-B").loadPhase(request),null,"changed planner or geometry code cannot reuse old evidence");
    assert.equal(cache.loadPhase({...request,options:{...request.options,maxEdges:1024}}),null);
    assert.equal(cache.loadPhase({...request,regions:{interior:[[2,2]]}}),null);
    const file=join(folder,(await readdir(folder))[0]),saved=JSON.parse(await readFile(file,"utf8"));
    saved.row.coverage.blackMoves=999;await writeFile(file,JSON.stringify(saved));
    assert.equal(cache.loadPhase(request),null,"modified evidence fails its checksum even when the input signature matches");
    await writeFile(file,'{"format":');assert.equal(cache.loadPhase(request),null,"an interrupted checkpoint write is recomputed");
  }finally{
    assert.ok(relative(workspace,folder).startsWith(`.tmp${sep}`));
    await rm(folder,{recursive:true,force:true});
  }
});

test("release runtime fingerprint follows the local audit dependency graph",async()=>{
  assert.match(await releaseAuditRuntimeFingerprint(),/^[0-9a-f]{64}$/);
});

test("fresh release verification compares complete proof data and retains its recorded collection runtime",()=>{
  const original={fingerprint:"a".repeat(64),node:"22.1.0"},current={fingerprint:"b".repeat(64),node:"24.2.0"};
  const report={releaseAuditVersion:8,collectionRuntime:original,summary:{blackMoves:2},templates:[{
    source:"fixture/release.txt",coverage:{blackMoves:2},cases:[1,2].map(id=>({id:String(id),kind:"endpoint",status:"endpoint",witness:[{to:[id,1]}]})),
  }]};
  const publication=prepareAuditPublication(report),fresh={...structuredClone(report),collectionRuntime:current};
  assert.deepEqual(verifyReleaseAuditPublication(publication,fresh),{matches:true,recordedRuntime:original,verifiedRuntime:current});
  assert.equal(verifyReleaseAuditPublication(publication,report).matches,true);
  fresh.templates[0].coverage.blackMoves++;
  assert.equal(verifyReleaseAuditPublication(publication,fresh).matches,false);
  fresh.templates[0].coverage.blackMoves--;
  fresh.templates[0].cases[1].witness[0].to=[9,1];
  assert.equal(verifyReleaseAuditPublication(publication,fresh).matches,false);
  assert.throws(()=>verifyReleaseAuditPublication(publication,{...fresh,collectionRuntime:{...current,counter:42}}),/collectionRuntime/);
  assert.throws(()=>verifyReleaseAuditPublication({...report,collectionRuntime:{...original,fingerprint:"unknown"}},fresh),/collectionRuntime/);
  assert.throws(()=>verifyReleaseAuditPublication(publication,{...fresh,collectionRuntime:{...original,node:current.node}}),/Node version/);
});

test("mixed release collection identifies each separately collected projection exactly once",()=>{
  const original={fingerprint:"a".repeat(64),node:"22.1.0"},secondary={fingerprint:"b".repeat(64),node:"24.2.0"};
  const group={...secondary,source:"fixture/release.txt",projectionIds:["JZ 5"]};
  const full={releaseAuditVersion:8,templates:[{source:group.source,arrangements:[{id:"JZ 5"},{id:"JZ 6"}],cases:[]}]};
  const verify=groups=>verifyReleaseAuditPublication(prepareAuditPublication({...full,collectionRuntime:{...original,additionalRuntimes:groups}}),
    {...full,collectionRuntime:secondary});
  assert.equal(verify([group]).matches,true);
  assert.throws(()=>verify([group,group]),/duplicate projection/);
  assert.throws(()=>verify([{...group,projectionIds:["JZ 7"]}]),/unknown/);
});

test("parallel collection preserves serial report order, counts and every witness",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
  const options={sourceFilter:"transitions/diagonal_turn_",maxNodes:2,maxEdges:4,maxPlies:12};
  const serial=await collectReleaseAudit(templates,options),parallel=await collectReleaseAudit(templates,options,{workers:2});
  assert.deepEqual(parallel,serial);
  await assert.rejects(collectReleaseAudit(templates,options,{workers:0}),/workers/);
});
