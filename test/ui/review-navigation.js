import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {reviewEntries,nextUnreviewed,reviewPolicySignature,reviewInventory} from "../../src/review/components/review-navigation.js";
import {componentLineBindings} from "../../src/playback/component-lines.js";
import {throughRouteBindings,createThroughRouteCatalogue} from "../../src/review/components/through-route-review.js";
import {CaptureReview,blackThreats,classifyQueenCaptures} from "../../src/review/components/capture-review.js";
import {pawnChainOptions} from "../../src/strategy/black/pawn-chain-ports.js";
const templates=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url))).templates;
test("default menu has one crossing and one entry per pipe arrangement, not per direction",()=>{
  const entries=reviewEntries(componentLineBindings,throughRouteBindings);
  const crossings=entries.filter(e=>e.binding.source==="transitions/crossing.txt");
  assert.equal(crossings.length,1); assert.equal(crossings[0].approaches.length,4);
  assert.equal(entries.filter(e=>e.binding.source==="misc/pipe_quantum.txt").length,1);
  assert.equal(entries.filter(e=>e.binding.source==="transitions/diagonal_pipe_quantum.txt").length,2,"NE/NW have genuinely different arrangements");
  for(const entry of entries.filter(entry=>entry.binding.repeat)){
    assert.match(entry.label,/all approaches \(33 quanta\)$/,"The route title precedes its exact size suffix");
    assert.doesNotMatch(entry.label,/^33|33 quanta.*all approaches/);
  }
});
const fake=(id,configs)=>({annotationFingerprint:id,componentSource:"misc/test.txt",
  configurations:configs.map(c=>({id:c,representative:c})),cases:configs.map(c=>({id:c,configurationId:c,configurationFingerprint:c}))});
test("next unapproved skips signed and duplicate cases, wraps, and notices edited assumptions",async()=>{
  const cats={a:fake("A",["a1","a2"]),b:fake("B",["b1"]),duplicate:fake("A",["a1","a2"])};
  const entries=Object.keys(cats).map(id=>({id}));
  const reviews=new Map(["A","B"].map(id=>[id,new CaptureReview(id)]));
  const getCat=id=>cats[id],getReview=c=>reviews.get(c.annotationFingerprint);
  const current={fingerprint:"A",configuration:"a1"};
  assert.equal((await nextUnreviewed(entries,getCat,getReview,current)).item.id,"a2");
  const sign=async c=>{ for(const item of c.cases) getReview(c).phaseReviews[item.id]=await reviewPolicySignature(c,item,getReview(c)); };
  await sign(cats.a);
  assert.equal((await nextUnreviewed(entries,getCat,getReview,current)).item.id,"b1");
  await sign(cats.b);
  assert.equal(await nextUnreviewed(entries,getCat,getReview,current),null);
  reviews.get("A").ignoredPawns.add("1,1");
  assert.equal((await nextUnreviewed(entries,getCat,getReview,{fingerprint:"B",configuration:"b1"})).item.id,"a1");
  await sign(cats.a); delete reviews.get("A").phaseReviews.a1;
  assert.equal((await nextUnreviewed(entries,getCat,getReview,current)).same,true);
  assert.equal(await nextUnreviewed([],getCat,getReview,current),null);
});
test("all crossing approaches produce identical capture policies, including waits and pipe handoffs",async()=>{
  let expected=null;
  for(const binding of throughRouteBindings.filter(b=>b.source==="transitions/crossing.txt")) {
    const cat=await createThroughRouteCatalogue(templates,binding);
    const pieces=cat.geometry.pieces.map(([x,y,p])=>[x,y-32,p]),queen=cat.manifest.markers.whiteQueenStart;
    const threats=blackThreats(pieces.filter(([x,y])=>x!==queen[0]||y!==queen[1]),cat.manifest.bounds);
    const classes=classifyQueenCaptures(pieces,cat.manifest.bounds,queen,threats,new Set(),pawnChainOptions(cat,pieces));
    const policy={bounds:cat.manifest.bounds,fingerprint:cat.annotationFingerprint,config:cat.cases[0].configurationId,classes:[...classes]};
    if(expected) assert.deepEqual(policy,expected); else expected=policy;
  }
});

test("broken components remain visible as blockers without preventing review of other arrangements",async()=>{
  const entries=[{id:"broken",label:"Broken fixture"},{id:"ready"},{id:"empty"}],review=new CaptureReview("R");
  const getCat=id=>{if(id==="broken")throw new Error("Invalid boundary");return fake("R",id==="empty"?[]:["r1"]);};
  const report=await reviewInventory(entries,getCat,()=>review);
  assert.equal(report.total,1);assert.equal(report.approved,0);assert.equal(report.pending,1);
  assert.deepEqual(report.blocked.map(b=>b.entryId),["broken","empty"]);
  assert.match(report.blocked[0].reason,/Invalid boundary/);
  let observed;
  const next=await nextUnreviewed(entries,getCat,()=>review,{fingerprint:"none",configuration:"none"},{onProgress:p=>{observed=p;}});
  assert.equal(next.entryId,"ready");assert.equal(observed.blocked.length,2);
});
