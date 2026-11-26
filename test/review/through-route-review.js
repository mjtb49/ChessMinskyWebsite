import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { throughRouteBindings,createThroughRouteCatalogue } from "../../src/review/components/through-route-review.js";
import { componentLineBindings } from "../../src/playback/component-lines.js";
import { createPhaseCatalogue } from "../../src/review/components/strategy-review.js";
import { ReviewSession } from "../../src/review/components/component-review.js";
import { CaptureReview } from "../../src/review/components/capture-review.js";
const templates=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url))).templates;
test("all through-routes are clear and every optional early stop is legal",async()=>{
  assert.equal(throughRouteBindings.length,24);
  for(const binding of throughRouteBindings) {
    const c=await createThroughRouteCatalogue(templates,binding);
    assert.equal(c.configurations.length,binding.source==="transitions/bishop_lock.txt" ? 2 : 1,binding.id);
    assert.equal(c.cases[0].scope,"through-route");
    for(const item of c.cases) {
      const s=await ReviewSession.create(c,item.id);
      assert.equal(s.cursor,item.prefix.length);
      if(item.scope==="post-lock") assert.notEqual(item.configurationId,c.cases[0].configurationId);
      else assert.equal(item.configurationId,c.cases[0].configurationId);
    }
  }
});
test("queen position and turn collapse to only main-line bishop arrangements",async()=>{
  const c=await createPhaseCatalogue(templates,componentLineBindings[0]);
  assert.equal(c.cases.length,5); assert.equal(c.configurations.length,2);
  assert.equal(c.cases[0].configurationId,c.cases[1].configurationId);
  assert.equal(c.cases[0].configurationId,c.cases[4].configurationId);
  assert.equal(c.cases[2].configurationId,c.cases[3].configurationId);
  assert.notEqual(c.cases[0].configurationId,c.cases[2].configurationId);
});
test("directions through one crossing share annotations and bishop approval",async()=>{
  const entries=await Promise.all(throughRouteBindings.filter(b=>b.source==="transitions/crossing.txt").map(b=>createThroughRouteCatalogue(templates,b)));
  for(const c of entries) {
    assert.equal(c.annotationFingerprint,entries[0].annotationFingerprint);
    assert.equal(c.cases[0].configurationId,entries[0].cases[0].configurationId);
  }
});
test("approval turns amber into red only for that configuration; ignorable identities are shared",()=>{
  const r=new CaptureReview("geometry"); r.ignoredPawns.add("11,19");
  r.marks.set("1,1","safe");
  r.forbidAmber("bishops-alpha",new Map([["1,1",{safe:false}],["2,2",{safe:true}]]));
  assert.equal(r.effectiveMarks("bishops-alpha").get("1,1"),"unsafe");
  assert.equal(r.effectiveMarks("bishops-beta").get("1,1"),"safe");
  assert.equal(r.effectiveMarks("bishops-alpha").has("2,2"),false);
  const copy=new CaptureReview("geometry"); copy.import(r.export());
  assert.deepEqual(copy.ignoredPawns,r.ignoredPawns);
  assert.deepEqual(copy.configurationUnsafe,r.configurationUnsafe);
});
