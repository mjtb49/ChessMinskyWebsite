import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { CaptureReview, geometryFingerprint, parseReviewBundle } from "../../src/review/components/capture-review.js";
import { createReviewCatalogue } from "../helpers/gate-review-fixture.js";
import {reviewEntries,reviewPolicySignature} from "../../src/review/components/review-navigation.js";
import {reviewFingerprint,configurationKey} from "../../src/review/components/review-configurations.js";
import {componentLineBindings} from "../../src/playback/component-lines.js";
import {throughRouteBindings,createThroughRouteCatalogue} from "../../src/review/components/through-route-review.js";
import {createPhaseCatalogue} from "../../src/review/components/strategy-review.js";
import {additionalReviewEntries,instructionReviewArrangements,createAdditionalReviewCatalogue} from "../../src/review/components/additional-review.js";
const raw = await readFile(new URL("../../src/data/reviews/downward-gate-capture-review.json",import.meta.url),"utf8");
const templates = JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url),"utf8")).templates;
test("local capture annotations are restored for their own component geometry",() => {
  const first=new CaptureReview("a".repeat(64)),second=new CaptureReview("b".repeat(64));
  const stored=new Map(),storage={getItem:key=>stored.get(key)??null};
  first.marks.set("132,29","safe");
  stored.set(first.storageKey,first.export());
  assert.equal(new CaptureReview(first.fingerprint,storage).marks.get("132,29"),"safe");
  const fresh=new CaptureReview(second.fingerprint,storage);
  assert.equal(fresh.marks.size,0);
  assert.equal(fresh.ignoredPawns.size,0);
  assert.deepEqual(fresh.phaseReviews,{});
});
test("historical gate evidence is preserved but cannot transfer pawn identities to the redesigned gate",async () => {
  const catalogue = await createReviewCatalogue(templates), fingerprint = await geometryFingerprint(catalogue.geometry);
  const historicalFingerprint=JSON.parse(raw).fingerprint;
  const evidence=new CaptureReview(historicalFingerprint,null,raw);
  assert.equal(evidence.marks.size,78);
  assert.equal([...evidence.marks.values()].filter(v=>v==='unsafe').length,32);
  assert.equal([...evidence.marks.values()].filter(v=>v==='safe').length,46);
  assert.equal(evidence.ignoredPawns.size,6);
  assert.notEqual(fingerprint,historicalFingerprint);
  const review=new CaptureReview(fingerprint,null,raw);
  assert.equal(review.marks.size,0); assert.equal(review.ignoredPawns.size,0);
  assert.match(review.warning,/different geometry/);
  assert.equal(review.lines.length,0); assert.equal(review.authors.length,0);
});
test("defaults initialize fresh storage but never overwrite existing work, even empty work",() => {
  const fingerprint = JSON.parse(raw).fingerprint, data = new Map();
  const storage = { getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v) };
  const fresh = new CaptureReview(fingerprint,storage,raw); assert.equal(fresh.marks.size,78);
  fresh.marks.clear(); fresh.ignoredPawns.clear(); fresh.persist();
  const existing = new CaptureReview(fingerprint,storage,raw); assert.equal(existing.marks.size,0); assert.equal(existing.ignoredPawns.size,0);
  const mismatched = new CaptureReview("different-geometry",null,raw);
  assert.equal(mismatched.marks.size,0); assert.match(mismatched.warning,/different geometry/);
});

test("the old shared baseline remains evidence but approves no redesigned-campaign arrangement",async()=>{
  const reviews=parseReviewBundle(await readFile(new URL("../../src/data/reviews/component-reviews.json",import.meta.url),"utf8"));
  const byFingerprint=new Map(reviews.map(r=>[r.fingerprint,r]));
  const recipes=instructionReviewArrangements(templates);
  const entries=[...reviewEntries(componentLineBindings,throughRouteBindings),...additionalReviewEntries(templates)];
  const originalEvidence=reviews.map(r=>r.export()),seen=new Set();let approved=0,pending=0,changed=0,entrances=0;
  for(const entry of entries) {
    const cat=entry.id.startsWith("inventory:") ? await createAdditionalReviewCatalogue(templates,entry,recipes)
      : entry.through ? await createThroughRouteCatalogue(templates,entry.binding) : await createPhaseCatalogue(templates,entry.binding);
    const fingerprint=await reviewFingerprint(cat),review=byFingerprint.get(fingerprint);
    for(const config of cat.configurations??cat.cases.map(c=>({representative:c.id}))) {
      const item=cat.cases.find(c=>c.id===config.representative),key=configurationKey(item),unique=`${fingerprint}/${key}`;
      if(seen.has(unique)) continue;seen.add(unique);
      const label=`${entry.label}: ${config.label??item.title}`;
      const current=review??new CaptureReview(fingerprint);
      if(!review)changed++;
      if(current.phaseReviews[key]===await reviewPolicySignature(cat,item,current))approved++;
      else pending++;
      if(cat.componentSource.includes("transition_entrance"))entrances++;
      assert.notEqual(current.phaseReviews[key],await reviewPolicySignature(cat,item,current),`Old approval reused: ${label}`);
    }
  }
  assert.equal(approved,0);assert.ok(pending>100);assert.ok(changed>0);assert.equal(entrances,10);
  assert.deepEqual(reviews.map(r=>r.export()),originalEvidence,"Counting progress never edits the old evidence");
});
