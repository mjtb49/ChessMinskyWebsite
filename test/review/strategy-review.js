import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { componentLineBindings } from "../../src/playback/component-lines.js";
import { createPhaseCatalogue } from "../../src/review/components/strategy-review.js";
import { ReviewSession } from "../../src/review/components/component-review.js";
import { CaptureReview, parseReviewBundle } from "../../src/review/components/capture-review.js";
const templates=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url))).templates;
const shared=await readFile(new URL("../../src/data/reviews/downward-gate-capture-review.json",import.meta.url),"utf8");
test("component bundles preserve phase sign-offs and validate every entry before import",()=>{
  const data=JSON.parse(shared); data.phaseReviews={phase:"a".repeat(64)};
  const raw=JSON.stringify({format:"minsky-component-review-bundle/v1",reviews:[data]});
  assert.equal(parseReviewBundle(raw)[0].phaseReviews.phase,"a".repeat(64));
  assert.throws(()=>parseReviewBundle(JSON.stringify({format:"minsky-component-review-bundle/v1",reviews:[data,data]})));
  data.phaseReviews.phase="invalid";
  assert.throws(()=>parseReviewBundle(JSON.stringify({format:"minsky-component-review-bundle/v1",reviews:[data]})));
});
test("every existing component route and phase initializes and replays legally without a full machine",async()=>{
  let phases=0;
  for(const binding of componentLineBindings) {
    const catalogue=await createPhaseCatalogue(templates,binding);
    for(const item of catalogue.cases) {
      const s=await ReviewSession.create(catalogue,item.id);
      assert.equal(s.cursor,item.prefix.length); assert.equal((await s.checks()).canApprove,false);
    }
    phases+=catalogue.cases.length;
  }
  assert.equal(phases,182);
});

test("transition entrances expose every legal bishop arrangement without approval",async()=>{
  const bindings=componentLineBindings.filter(binding=>binding.source.includes("transition_entrance"));
  assert.equal(bindings.length,4,"Both directions, with and without WHITE input");
  let arrangements=0;
  for(const binding of bindings) {
    // Catalogue construction replays every path with the live legality checker.
    const catalogue=await createPhaseCatalogue(templates,binding);
    assert.equal(catalogue.cases.length,binding.source.includes("white_input") ? 11 : 5,binding.id);
    assert.equal(catalogue.configurations.length,binding.source.includes("white_input") ? 3 : 2,binding.id);
    const review=new CaptureReview(catalogue.annotationFingerprint);
    assert.deepEqual(review.phaseReviews,{},"Legal main-line playback is not a capture-policy approval");
    arrangements+=catalogue.configurations.length;
  }
  assert.equal(arrangements,10);
});
