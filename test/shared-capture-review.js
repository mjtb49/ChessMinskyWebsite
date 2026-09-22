import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { CaptureReview, geometryFingerprint, parseReviewBundle } from "../dist/capture-review.js";
import { createReviewCatalogue } from "../dist/component-review.js";
import {reviewEntries,reviewPolicySignature} from "../dist/review-navigation.js";
import {reviewFingerprint,configurationKey} from "../dist/review-configurations.js";
import {componentLineBindings} from "../dist/component-lines.js";
import {throughRouteBindings,createThroughRouteCatalogue} from "../dist/through-route-review.js";
import {createPhaseCatalogue} from "../dist/strategy-review.js";
import {additionalReviewEntries,instructionReviewArrangements,createAdditionalReviewCatalogue} from "../dist/additional-review.js";
const raw = await readFile(new URL("../dist/data/reviews/downward-gate-capture-review.json",import.meta.url),"utf8");
const templates = JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url),"utf8")).templates;
test("shared author classifications match current geometry and pawn identities",async () => {
  const catalogue = await createReviewCatalogue(templates), fingerprint = await geometryFingerprint(catalogue.geometry);
  const review = new CaptureReview(fingerprint,null,raw);
  assert.equal(review.marks.size,78);
  assert.equal([...review.marks.values()].filter(v=>v==='unsafe').length,32);
  assert.equal([...review.marks.values()].filter(v=>v==='safe').length,46);
  assert.equal(review.ignoredPawns.size,6);
  const pieces = new Map(catalogue.geometry.pieces.map(([x,y,p])=>[`${x},${y-32}`,p]));
  for (const id of review.ignoredPawns) assert.equal(pieces.get(id),"pawnsW",id);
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

test("completed shared baseline covers every current approvable arrangement and preserves guard choices",async()=>{
  const reviews=parseReviewBundle(await readFile(new URL("../dist/data/reviews/component-reviews.json",import.meta.url),"utf8"));
  const byFingerprint=new Map(reviews.map(r=>[r.fingerprint,r]));
  const recipes=instructionReviewArrangements(templates);
  const entries=[...reviewEntries(componentLineBindings,throughRouteBindings),...additionalReviewEntries(templates)];
  const seen=new Set(),guards=[];let approved=0,pending=0;
  for(const entry of entries) {
    const cat=entry.id.startsWith("inventory:") ? await createAdditionalReviewCatalogue(templates,entry,recipes)
      : entry.through ? await createThroughRouteCatalogue(templates,entry.binding) : await createPhaseCatalogue(templates,entry.binding);
    const fingerprint=await reviewFingerprint(cat),review=byFingerprint.get(fingerprint);
    for(const config of cat.configurations??cat.cases.map(c=>({representative:c.id}))) {
      const item=cat.cases.find(c=>c.id===config.representative),key=configurationKey(item),unique=`${fingerprint}/${key}`;
      if(seen.has(unique)) continue;seen.add(unique);
      if(cat.pendingRedesign) {pending++;continue;}
      const label=`${entry.label}: ${config.label??item.title}`;
      assert.ok(review,`Missing component review: ${label}`);
      assert.equal(review.phaseReviews[key],await reviewPolicySignature(cat,item,review),`Missing or stale sign-off: ${label}`);
      if(review.configurationGuards[key]) guards.push([cat.componentSource,config.label,review.configurationGuards[key]]);
      approved++;
    }
  }
  assert.equal(approved,134);assert.equal(pending,10);
  assert.deepEqual(guards,[
    ["State Blocks/Black input gate.txt","Initial / restored arrangement · register queen outside","S"],
    ["State Blocks/Black input gate.txt","B (26,32) · register queen outside","S"],
    ["State Blocks/JZ.txt","B (70,38)","JB"],
    ["State Blocks/JZ.txt","B (34,38)","JA"],
  ]);
});
