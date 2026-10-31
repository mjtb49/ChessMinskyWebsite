import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {gateAnnotationDefaults} from "../dist/legacy-gate-review.js";
import {createPhaseCatalogue} from "../dist/strategy-review.js";
import {componentLineBindings} from "../dist/component-lines.js";
import {CaptureReview} from "../dist/capture-review.js";
const templates=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url))).templates;
const raw=await readFile(new URL("../dist/data/reviews/downward-gate-capture-review.json",import.meta.url),"utf8");
test("legacy gate annotations stay archived instead of translating onto redesigned pieces",async()=>{
  const catalogue=await createPhaseCatalogue(templates,componentLineBindings[0]);
  const defaults=await gateAnnotationDefaults(raw,catalogue);
  assert.equal(defaults,null);
  assert.equal(await gateAnnotationDefaults(raw,{...catalogue,bindingId:"inc-middle-down-left"}),null);
  const fresh=new CaptureReview(catalogue.annotationFingerprint,null,defaults);
  assert.equal(fresh.marks.size,0); assert.equal(fresh.ignoredPawns.size,0);
  assert.deepEqual(fresh.phaseReviews,{}); assert.deepEqual(fresh.authors,[]);
  assert.equal(await readFile(new URL("../dist/data/reviews/downward-gate-capture-review.json",import.meta.url),"utf8"),raw,"Historical evidence is not overwritten");
  const saved=new CaptureReview(catalogue.annotationFingerprint); saved.marks.set("132,29","safe");
  const storage={getItem:()=>saved.export(),setItem:()=>{}};
  const restored=new CaptureReview(catalogue.annotationFingerprint,storage,defaults);
  assert.equal(restored.marks.get("132,29"),"safe"); assert.equal(restored.marks.size,1);
});
test("review UI has no special combined-fixture entry or policy button",async()=>{
  const html=await readFile(new URL("../dist/white-deviation-review.html",import.meta.url),"utf8");
  const js=await readFile(new URL("../dist/component-review-ui.js",import.meta.url),"utf8");
  assert.doesNotMatch(html,/reviewed-gate|strategy-response|Reviewed downward gate \+ lock/);
  assert.doesNotMatch(js,/createReviewCatalogue|proposeGateResponse|reviewed-gate/);
});
