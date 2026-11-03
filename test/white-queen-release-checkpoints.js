import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readFile,writeFile,readdir,rm,mkdir} from "node:fs/promises";
import {resolve,relative,join,sep} from "node:path";
import {releaseAuditPhaseCache,releaseAuditRuntimeFingerprint,collectReleaseAudit} from "../tools/compile-white-queen-release-audit.js";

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

test("parallel collection preserves serial report order, counts and every witness",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
  const options={sourceFilter:"transitions/diagonal_turn_",maxNodes:2,maxEdges:4,maxPlies:12};
  const serial=await collectReleaseAudit(templates,options),parallel=await collectReleaseAudit(templates,options,{workers:2});
  assert.deepEqual(parallel,serial);
  await assert.rejects(collectReleaseAudit(templates,options,{workers:0}),/workers/);
});
