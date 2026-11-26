import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {compileCaptureOverlay} from "../../tools/catalog/compile-capture-overlay.js";

test("opt-in overlay reuse retains only exact current policy keys and leaves the input unchanged",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
  const raw=await readFile(new URL("../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
  const saved=JSON.parse(await readFile(new URL("../../src/data/reviews/capture-redesign-overlay.json",import.meta.url)));
  const previous={...saved,entries:{...saved.entries,"obsolete-review-key":[]}},before=JSON.stringify(previous),events=[];
  const result=await compileCaptureOverlay(templates,raw,(source,id,n,reused)=>events.push({source,id,n,reused}),previous);
  assert.ok(events.length>0);assert.ok(events.every(e=>e.reused));
  assert.deepEqual(result,saved,"No obsolete sign-offs or unrelated cache entries are carried forward");
  assert.equal(JSON.stringify(previous),before);
});
