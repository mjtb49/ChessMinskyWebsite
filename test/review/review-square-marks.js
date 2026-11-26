import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {CaptureReview,blackThreats,captureSquareStatus} from "../../src/review/components/capture-review.js";
import {MachineStrategy} from "../../src/strategy/black/machine-strategy.js";
import {configurationKey,reviewFingerprint} from "../../src/review/components/review-configurations.js";
import {reviewPolicySignature} from "../../src/review/components/review-navigation.js";

const memoryStorage=()=>{
  const saved=new Map();
  return {getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
};

test("legacy red exclusions left of JZ can be cleared, persisted, and exactly restored by Undo",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
  const raw=await readFile(new URL("../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
  const strategy=new MachineStrategy({templates},raw);
  const cat=await strategy.catalogue(strategy.entriesFor("state_blocks/jz.txt")[0]);
  const fingerprint=await reviewFingerprint(cat),storage=memoryStorage();
  const review=new CaptureReview(fingerprint,storage);
  review.import(strategy.reviews.get(fingerprint).export());
  const config=cat.configurations.find(c=>c.label==="Initial / restored arrangement");
  const item=cat.cases.find(c=>c.id===config.representative);
  // The manual review has now removed these stale exclusions. Recreate the
  // older saved state to keep testing its removal without changing the bundle.
  review.configurationUnsafe[config.id]=[...new Set([...review.configurationUnsafe[config.id],"12,56","14,56","16,56"])].sort();
  review.phaseReviews[config.id]=await reviewPolicySignature(cat,item,review);
  const before=review.export();
  const board=templates.find(t=>t.source==="state_blocks/jz.txt").pieces;
  assert.ok(!board.some(([x,y])=>x===12 && y===56));
  assert.ok(!blackThreats(board,cat.manifest.bounds,review.ignoredBlackPawns).has("12,56"));
  assert.equal(review.effectiveMarks(config.id).get("12,56"),"unsafe");
  const signature=await reviewPolicySignature(cat,item,review);
  assert.equal(review.phaseReviews[config.id],signature);

  review.markRectangle([12,56],[14,56],"default",config.id);
  assert.equal(review.effectiveMarks(config.id).has("12,56"),false);
  assert.equal(review.effectiveMarks(config.id).has("14,56"),false);
  assert.equal(review.effectiveMarks(config.id).get("16,56"),"unsafe");
  assert.equal(captureSquareStatus(review.effectiveMarks(config.id).get("12,56")),"unclassified");
  const expected=JSON.parse(before);
  expected.configurationUnsafe[config.id]=expected.configurationUnsafe[config.id].filter(k=>!["12,56","14,56"].includes(k));
  assert.deepEqual(JSON.parse(review.export()),expected,"Only the selected exclusions change; pawn markings and other arrangements remain intact");
  assert.notEqual(await reviewPolicySignature(cat,item,review),signature);
  const other=cat.cases.find(c=>configurationKey(c)!==config.id);
  assert.equal(await reviewPolicySignature(cat,other,review),review.phaseReviews[configurationKey(other)]);
  assert.equal(new CaptureReview(fingerprint,storage).export(),review.export());
  assert.equal(review.undo(),true);
  assert.equal(review.export(),before);
  assert.equal(await reviewPolicySignature(cat,item,review),signature);
  assert.equal(new CaptureReview(fingerprint,storage).export(),before);
});

for(const status of ["default","safe"])for(const activeConfiguration of ["active",null]) {
  test(`${status} board tool edits the ${activeConfiguration ? "live" : "selected"} configuration and refreshes coverage on Undo`,async()=>{
    const code=await readFile(new URL("../../src/review/components/component-review-ui.js",import.meta.url),"utf8");
    const review=new CaptureReview("paint",memoryStorage());
    review.marks.set("12,56","unsafe");
    review.configurationUnsafe={active:["12,56","16,56"],selected:["12,56","18,56"]};
    const before=review.export(),elements=new Map();let coverage=0;
    const $=id=>{if(!elements.has(id))elements.set(id,{value:status});return elements.get(id);};
    const scope={paint:null,drag:null,busy:false,selected:null,activeConfiguration,
      session:{item:{configurationId:"selected"}},configurationKey,captureReview:review,
      canvas:{setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0})},
      square:(x,y)=>[x,y],$,schedule(){},captureStatus(){},strategyCoverage:async()=>{coverage++;}};
    vm.createContext(scope);
    for(const event of ["down","up"])
      vm.runInContext(code.match(new RegExp(`^canvas\\.onpointer${event} = (?:async )?event => \\{.*?^\\};`,"ms"))[0],scope);
    vm.runInContext(code.match(/^\$\("capture-undo"\)\.onclick = .*$/m)[0],scope);
    const event={button:0,pointerId:1,clientX:12,clientY:56};
    scope.canvas.onpointerdown(event);await scope.canvas.onpointerup(event);
    const target=activeConfiguration??"selected",other=target==="active"?"selected":"active";
    assert.equal(review.configurationUnsafe[target].includes("12,56"),false);
    assert.equal(review.effectiveMarks(other).get("12,56"),"unsafe");
    assert.equal(review.marks.get("12,56"),status==="safe"?"safe":undefined);
    assert.equal(captureSquareStatus(review.effectiveMarks(target).get("12,56"),{safe:false}),"refutation","Clearing red never invents a harmless capture");
    assert.equal(coverage,1);
    await $("capture-undo").onclick();
    assert.equal(review.export(),before);assert.equal(coverage,2);
  });
}

test("marking Undo does not resurrect exclusions invalidated by new pawn or guard assumptions or reapproval",()=>{
  for(const change of [
    review=>review.setPawnIgnored("1,1",true),
    review=>review.setConfigurationGuard("active","JA"),
    review=>review.forbidAmber("active",new Map([["18,56",{safe:false}]])),
  ]) {
    const review=new CaptureReview("changed-assumptions");
    review.configurationUnsafe.active=["12,56"];
    review.markRectangle([12,56],[12,56],"default","active");
    change(review);
    const expected=structuredClone(review.configurationUnsafe);
    review.undo();assert.deepEqual(review.configurationUnsafe,expected);
  }
});
