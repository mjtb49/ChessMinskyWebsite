import { bundledMachineUrl } from "../../tools/construction/node-machine-data.js";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {createCustomPosition} from "../../src/viewer/custom-position.js";
import {PositionStore} from "../../src/chess/position-store.js";
import {SparseGame} from "../../src/chess/game.js";
import {MachineStrategy} from "../../src/strategy/black/machine-strategy.js";
import {CaptureReview,geometryFingerprint} from "../../src/review/components/capture-review.js";
import {reviewFingerprint} from "../../src/review/components/review-configurations.js";
import {reviewInventory,reviewPolicySignature} from "../../src/review/components/review-navigation.js";
import {REVIEW_CAMPAIGN} from "../../src/review/components/review-campaign.js";
import {configurationKey} from "../../src/review/components/review-configurations.js";
import {configurationGuardContext} from "../../src/review/components/external-review-guards.js";
import {BISHOP_LOCK_SOURCE,supportsPawnChainReview} from "../../src/strategy/black/pawn-chain-ports.js";

const raw=await readFile(new URL("../../src/data/reviews/component-reviews.json",import.meta.url),"utf8");
const templates=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url),"utf8")).templates;

test("fresh-slate reset archives v2 approvals while retaining both pawn colors and annotation drafts",()=>{
  const saved=new Map(),storage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
  const review=new CaptureReview("reset-fixture",storage);
  review.beginCampaign("component-redesign-2026-09-24-v2");
  review.setPawnIgnored("1,1",true);review.setPawnIgnored("2,2",true,"B");
  review.marks.set("3,3","unsafe");review.configurationGuards.initial="JA";
  review.phaseReviews.initial="a".repeat(64);review.configurationUnsafe.initial=["4,4"];
  const previous=JSON.parse(review.export());delete previous.archivedReviews;
  assert.equal(review.beginCampaign(REVIEW_CAMPAIGN),true);
  assert.deepEqual(review.phaseReviews,{});assert.deepEqual(review.configurationUnsafe,{});
  assert.deepEqual(review.archivedReviews,[previous]);
  assert.deepEqual([...review.ignoredPawns],["1,1"]);assert.deepEqual([...review.ignoredBlackPawns],["2,2"]);
  assert.equal(review.marks.get("3,3"),"unsafe");assert.equal(review.configurationGuards.initial,"JA");
  review.phaseReviews.initial="b".repeat(64);review.persist();
  const reloaded=new CaptureReview("reset-fixture",storage);
  assert.equal(reloaded.beginCampaign(REVIEW_CAMPAIGN),false);
  assert.equal(reloaded.phaseReviews.initial,"b".repeat(64));assert.equal(reloaded.archivedReviews.length,1);
});

test("September 24 changes require fresh sign-off even for unchanged geometry from the first redesign pass",async()=>{
  const review=new CaptureReview("unchanged-geometry");
  review.beginCampaign("component-redesign-2026-09-v1");
  const item={id:"initial",configurationFingerprint:"same-bishops"};
  const catalogue={componentSource:"misc/test.txt",cases:[item]};
  const oldSignature=await geometryFingerprint({reviewCampaign:review.campaign,policyReviewVersion:2,
    configuration:item.configurationFingerprint,marks:[],forbidden:[],ignored:[]});
  review.phaseReviews.initial=oldSignature;
  assert.notEqual(await reviewPolicySignature(catalogue,item,review),oldSignature);
  assert.equal(review.beginCampaign(REVIEW_CAMPAIGN),true);
  assert.deepEqual(review.phaseReviews,{});
  assert.equal(review.archivedReviews[0].phaseReviews.initial,oldSignature);
  assert.equal(review.beginCampaign(REVIEW_CAMPAIGN),false);
});

test("redesign campaign includes all 141 arrangements with no legacy approvals or hidden blockers",async()=>{
  const strategy=new MachineStrategy({templates},raw);
  const report=await reviewInventory(strategy.entries,id=>strategy.catalogue(strategy.entries.find(e=>e.id===id)),
    async cat=>strategy.reviews.get(await reviewFingerprint(cat))??new CaptureReview(await reviewFingerprint(cat)));
  assert.equal(report.total,141);assert.equal(report.approved,0);assert.equal(report.pending,141);
  assert.deepEqual(report.blocked,[]);
  assert.equal(report.queue.filter(q=>q.catalogue.componentSource.includes("transition_entrance")).length,10);
});

test("entrance correction revokes all ten entrance arrangements, preserving the other 131 sign-offs and drafts",async()=>{
  const code=await readFile(new URL("../../src/review/components/review-navigation.js",import.meta.url),"utf8");
  const priorFunction=code.match(/^export async function reviewPolicySignature\(.*?^\}/ms)[0]
    .replace("export ","").replace(/^    \.\.\.\(entranceCorrection \? .*\r?\n/m,"");
  const scope={geometryFingerprint,configurationGuardContext,configurationKey,BISHOP_LOCK_SOURCE,supportsPawnChainReview,REVIEW_CAMPAIGN};
  vm.createContext(scope);vm.runInContext(priorFunction,scope);
  const strategy=new MachineStrategy({templates},raw),reviews=new Map();
  const getCatalogue=id=>strategy.catalogue(strategy.entries.find(e=>e.id===id));
  const getReview=async cat=>{
    const fingerprint=await reviewFingerprint(cat);
    if(!reviews.has(fingerprint)) {
      const review=new CaptureReview(fingerprint);review.beginCampaign(REVIEW_CAMPAIGN);
      review.setPawnIgnored("1,1",true);review.setPawnIgnored("2,2",true,"B");
      review.marks.set("3,3","unsafe");reviews.set(fingerprint,review);
    }
    return reviews.get(fingerprint);
  };
  const before=await reviewInventory(strategy.entries,getCatalogue,getReview);
  for(const {catalogue,item} of before.queue) {
    const review=await getReview(catalogue);
    review.phaseReviews[configurationKey(item)]=await scope.reviewPolicySignature(catalogue,item,review);
  }
  const saved=[...reviews.values()].map(r=>r.export());
  const after=await reviewInventory(strategy.entries,getCatalogue,getReview);
  assert.equal(after.approved,131);assert.equal(after.pending,10);assert.deepEqual(after.blocked,[]);
  for(const row of after.queue)assert.equal(row.approved,!row.catalogue.componentSource.includes("transition_entrance"));
  assert.deepEqual([...reviews.values()].map(r=>r.export()),saved,"Revocation must not erase annotations or prior evidence");
});

test("live capture lookup cannot reuse a legacy signature or packaged overlay during reapproval",async()=>{
  const pieces=JSON.parse(await readFile(new URL("../../src/data/builder-pieces.json",import.meta.url),"utf8"));
  const definition=JSON.parse(await readFile(bundledMachineUrl("inc_state"),"utf8"));
  const p=await createCustomPosition({...definition,fiftyMoveRule:true},"campaign-test",pieces);
  const game=new SparseGame(new PositionStore(p.manifest,p.templates,"",p.chunks)),strategy=new MachineStrategy(game.store,raw);
  strategy.useOverlay(JSON.parse(await readFile(new URL("../../src/data/reviews/capture-overlay.json",import.meta.url),"utf8")));
  const queen=p.manifest.markers.whiteQueenStart,before=game.snapshot();
  const placements=await strategy.placements({minX:queen[0],maxX:queen[0],minY:queen[1],maxY:queen[1]});
  assert.ok(placements.length);
  for(const part of placements)assert.equal(await strategy.context(game,part,()=>true,{capturePolicy:true}),null);
  assert.equal(await strategy.at(game,queen),null);assert.deepEqual(game.snapshot(),before);
});
