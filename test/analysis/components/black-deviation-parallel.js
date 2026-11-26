import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {collectBlackAudit} from "../../../tools/audits/compile-black-deviation-audit.js";

test("parallel standard audit preserves every reply, witness, resource budget and component order",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const options={sourceFilter:"transitions/diagonal_turn_",maxNodes:4,maxEdges:32,maxPlies:12,maxFrontier:32};
  const serial=await collectBlackAudit(templates,options),parallel=await collectBlackAudit(templates,options,{workers:2});
  assert.equal(serial.templates.length,2);assert.deepEqual(parallel,serial);
  await assert.rejects(collectBlackAudit(templates,options,{workers:0}),/workers/);
});
