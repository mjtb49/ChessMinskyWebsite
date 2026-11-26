import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {additionalReviewEntries,instructionReviewArrangements,createAdditionalReviewCatalogue,snapshotReviewGeometry,matchesReviewConfiguration} from "../../src/review/components/additional-review.js";
import {componentLineBindings} from "../../src/playback/component-lines.js";
import {throughRouteBindings} from "../../src/review/components/through-route-review.js";
import {createPhaseCatalogue} from "../../src/review/components/strategy-review.js";
import {ReviewSession} from "../../src/review/components/component-review.js";
import {reviewPolicySignature,nextUnreviewed} from "../../src/review/components/review-navigation.js";
import {CaptureReview} from "../../src/review/components/capture-review.js";
import {RefutationAuthor,pack} from "../../src/review/components/refutation-author.js";
import {finiteMoves} from "../../src/chess/finite-review-board.js";

const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
const entries=additionalReviewEntries(templates),arrangements=instructionReviewArrangements(templates);
const catalogues=new Map(await Promise.all(entries.filter(e=>!e.guard).map(async e=>[e.source,await createAdditionalReviewCatalogue(templates,e,arrangements)])));

test("inventory omits single pieces and initializes each distinct component snapshot without fake moves",async()=>{
  const covered=new Set([...componentLineBindings,...throughRouteBindings,...entries].map(e=>e.source));
  assert.deepEqual(templates.filter(t=>!covered.has(t.source) && !t.source.startsWith("single_pieces/")).map(t=>t.source),[]);
  assert.equal(entries.some(e=>e.source.startsWith("single_pieces/")),false);
  assert.equal(entries.find(e=>e.source==="state_blocks/jz.txt").label,"State Blocks · JZ block");
  assert.equal(entries.find(e=>e.source==="state_blocks/black_input_gate.txt").label,"State Blocks · Black input block");
  for(const catalogue of catalogues.values()) {
    assert.equal(new Set(catalogue.cases.map(c=>c.configurationId)).size,catalogue.cases.length);
    for(const item of catalogue.cases) {
      const session=await ReviewSession.create(catalogue,item.id);
      await session.game.store.ensureBounds(catalogue.manifest.bounds);
      const actual=session.game.store.visiblePieces(catalogue.manifest.bounds,session.game.removed,session.game.dynamic);
      assert.equal(actual.truncated,false); assert.equal(session.game.history.length,0);
      const expected=snapshotReviewGeometry(catalogue,item).pieces.map(([x,y,p])=>[x,y-32,p]);
      assert.deepEqual(actual.pieces.sort(),expected.sort());
      assert.equal(catalogue.configurations.filter(c=>matchesReviewConfiguration(c,actual.pieces)).length,1,item.title);
      assert.equal(matchesReviewConfiguration(catalogue.configurations.find(c=>c.id===item.configurationId),actual.pieces),true);
      if(item.setup.length) assert.ok(item.witness?.path.length || item.contextWitness,"No invented off-main-line bishop combinations");
    }
  }
});

test("retired wall gates and king box are absent from the refreshed template inventory",()=>{
  const retired=["misc/wall_gate_bottom_to_top.txt","misc/wall_gate_empty.txt","misc/wall_gate_top_to_bottom.txt","misc/white_king_box.txt"];
  assert.deepEqual(templates.filter(t=>retired.includes(t.source)),[]);
  assert.deepEqual(entries.filter(e=>retired.includes(e.source)),[]);
});

test("new gate snapshots contain precisely one legally relocated bishop, not combinations",()=>{
  for(const [source,recipes] of arrangements) {
    const template=templates.find(t=>t.source===source);
    const board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
    for(const recipe of recipes) {
      const removed=recipe.setup.filter(([k,p])=>p===null && board.get(k)==="bishopsB");
      const added=recipe.setup.filter(([,p])=>p==="bishopsB");
      assert.equal(removed.length,added.length,source); assert.ok(added.length<=1,source);
      if(added.length) assert.ok(finiteMoves(removed[0][0].split(",").map(Number),"bishopsB",board,
        {minX:0,minY:0,maxX:template.width,maxY:template.height}).has(added[0][0]),source);
    }
  }
});

test("INC top shares annotations and old approvals, adding only its two omitted exit bishops",async()=>{
  const expanded=catalogues.get("state_caps/inc_state_top.txt");
  const oldIds=new Set();
  const review=new CaptureReview(expanded.annotationFingerprint);
  for(const binding of componentLineBindings.filter(b=>b.source===expanded.componentSource)) {
    const old=await createPhaseCatalogue(templates,binding);
    assert.equal(old.annotationFingerprint,expanded.annotationFingerprint);
    for(const item of old.cases) {
      oldIds.add(item.configurationId);
      const now=expanded.cases.find(c=>c.configurationId===item.configurationId);
      assert.ok(now); assert.equal(await reviewPolicySignature(old,item,review),await reviewPolicySignature(expanded,now,review));
    }
  }
  assert.equal(expanded.cases.filter(c=>!oldIds.has(c.configurationId)).length,2);
  assert.equal(expanded.cases.length,6);
});

test("BLACK input distinguishes X occupied, and never combines that queen with earlier/later gate phases",()=>{
  const c=catalogues.get("state_blocks/black_input_gate.txt");
  assert.equal(c.configurations.length,8);
  const onX=c.configurations.filter(g=>g.context.some(([k,p])=>k==="35,48" && p==="queensB"));
  assert.equal(onX.length,3);
  for(const g of onX) {
    const item=c.cases.find(i=>i.configurationId===g.id);
    const moved=item.setup.filter(([,p])=>p==="bishopsB").map(([k])=>k);
    assert.ok(moved.every(k=>["23,59","15,46"].includes(k)));
  }
  assert.equal(catalogues.get("state_blocks/jz.txt").configurations.length,8);
  assert.equal(catalogues.get("state_blocks/gate_bottom_to_top.txt").configurations.length,3);
});

test("HALT separates king and captured pawn context; terminal king capture is not a defensive approval",()=>{
  const c=catalogues.get("state_caps/halt_state_top.txt");
  assert.equal(c.pawnChainReview,false,"HALT's local king must not become an assumed external waiting resource");
  assert.equal(c.cases.length,4);
  const template=templates.find(t=>t.source===c.componentSource);
  const fixed=new Map(c.geometry.pieces.map(([x,y,p])=>[`${x},${y-32}`,p]));
  for(const [x,y,piece] of template.pieces) assert.equal(fixed.get(`${x},${y}`),piece,"The entire HALT cap, including its appendage, belongs to the review");
  for(const item of c.cases) {
    const pieces=snapshotReviewGeometry(c,item).pieces;
    assert.equal(pieces.filter(p=>p[2]==="kingsB").length,1);
    assert.match(item.exceptions,/winning for White/);
  }
});

test("snapshot setup survives saved author trees reopened using the shared immutable template",async()=>{
  const c=catalogues.get("state_blocks/black_input_gate.txt");
  const item=c.cases.find(i=>i.setup.some(([k,p])=>k==="35,48" && p==="queensB"));
  const s=await ReviewSession.create(c,item.id), initial=await ReviewSession.create(c,c.cases[0].id);
  assert.deepEqual(s.game.store.templates[0].pieces,initial.game.store.templates[0].pieces);
  const tree={id:"snapshot",caseId:item.id,target:[0,0],capturer:[0,1],start:pack(s.game),nodes:[{parent:null,move:null,status:"open",notes:""}]};
  const author=new RefutationAuthor(initial.game.store,tree);
  assert.equal(await author.game.pieceAt(35,48),"queensB");
  assert.deepEqual(pack(author.game),pack(s.game));
});

test("next-unreviewed visits new snapshots; annotations persist across configurations without auto approval",async()=>{
  const c=catalogues.get("state_blocks/jz.txt"),review=new CaptureReview(c.annotationFingerprint);
  review.ignoredPawns.add("0,0");
  const e=[{id:c.bindingId}]; let item=c.cases[0];
  assert.deepEqual(review.phaseReviews,{});
  for(let n=0;n<c.cases.length;n++) {
    review.phaseReviews[item.configurationId]=await reviewPolicySignature(c,item,review);
    const next=await nextUnreviewed(e,()=>c,()=>review,{fingerprint:c.annotationFingerprint,configuration:item.configurationId});
    if(n===c.cases.length-1) assert.equal(next,null); else item=next.item;
  }
  const imported=new CaptureReview(c.annotationFingerprint); imported.import(review.export());
  assert.deepEqual(imported.phaseReviews,review.phaseReviews); assert.deepEqual(imported.ignoredPawns,review.ignoredPawns);
});
