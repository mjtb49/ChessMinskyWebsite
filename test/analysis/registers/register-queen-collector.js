import test from "node:test";
import assert from "node:assert/strict";
import {collectRegisterQueenAudit} from "../../../tools/audits/compile-register-queen-audit.js";

test("parallel register collection preserves every component, option and exact counter",async()=>{
  const templates=[
    {source:"fixtures/register-a.txt",width:5,height:5,pieces:[[2,2,"pawnsB"],[2,1,"pawnsW"]]},
    {source:"fixtures/register-b.txt",width:6,height:5,pieces:[[3,2,"pawnsB"],[3,1,"pawnsW"]]},
    {source:"transitions/excluded.txt",width:5,height:5,pieces:[]},
  ];
  const options={maxQueens:0,maxNodes:2,maxEdges:8,maxPlies:26,sourceOptions:{"fixtures/register-b.txt":{maxEdges:4}}};
  const serial=await collectRegisterQueenAudit(templates,options),seen=[];
  const parallel=await collectRegisterQueenAudit(templates,options,{workers:2,onProgress:row=>seen.push(row.source)});
  assert.deepEqual(parallel,serial);
  assert.deepEqual(seen.sort(),["fixtures/register-a.txt","fixtures/register-b.txt"]);
  assert.equal(parallel.templates[1].options.maxEdges,4);
  assert.equal(parallel.templates.length,2);
});
