import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {gateAnnotationDefaults} from "../dist/legacy-gate-review.js";
import {createPhaseCatalogue} from "../dist/strategy-review.js";
import {componentLineBindings} from "../dist/component-lines.js";
import {CaptureReview} from "../dist/capture-review.js";
const templates=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url))).templates;
const raw=await readFile(new URL("../dist/data/reviews/downward-gate-capture-review.json",import.meta.url),"utf8");
test("old gate markings translate to normal component coordinates without transferring artificial context",async()=>{
  const catalogue=await createPhaseCatalogue(templates,componentLineBindings[0]);
  const migrated=JSON.parse(await gateAnnotationDefaults(raw,catalogue));
  const old=JSON.parse(raw);
  const expected=old.marks.filter(([k])=>{const[x,y]=k.split(",").map(Number);return x>=0&&x<=30&&y>=0&&y<=35;})
    .map(([k,v])=>{const[x,y]=k.split(",").map(Number);return[`${x+132},${y}`,v];});
  assert.deepEqual(migrated.marks,expected);
  assert.deepEqual(migrated.ignoredPawns,old.ignoredPawns.map(k=>{const[x,y]=k.split(",").map(Number);return`${x+132},${y}`;}));
  assert.equal(migrated.ignoredPawns.length,6);
  assert.deepEqual(migrated.phaseReviews,{}); assert.deepEqual(migrated.authors,[]);
  assert.equal(await gateAnnotationDefaults(raw,{...catalogue,bindingId:"inc-middle-down-left"}),null);
  const saved=new CaptureReview(catalogue.annotationFingerprint); saved.marks.set("132,29","safe");
  const storage={getItem:()=>saved.export(),setItem:()=>{}};
  const restored=new CaptureReview(catalogue.annotationFingerprint,storage,JSON.stringify(migrated));
  assert.equal(restored.marks.get("132,29"),"safe"); assert.equal(restored.marks.size,1);
});
test("review UI has no special combined-fixture entry or policy button",async()=>{
  const html=await readFile(new URL("../dist/component-review.html",import.meta.url),"utf8");
  const js=await readFile(new URL("../dist/component-review-ui.js",import.meta.url),"utf8");
  assert.doesNotMatch(html,/reviewed-gate|strategy-response|Reviewed downward gate \+ lock/);
  assert.doesNotMatch(js,/createReviewCatalogue|proposeGateResponse|reviewed-gate/);
});
