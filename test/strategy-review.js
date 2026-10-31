import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { componentLineBindings } from "../dist/component-lines.js";
import { createPhaseCatalogue, proposeGateResponse } from "../dist/strategy-review.js";
import { createReviewCatalogue, ReviewSession } from "../dist/component-review.js";
import { CaptureReview, geometryFingerprint, trackWhitePawns, ignoredPawnSquares, parseReviewBundle } from "../dist/capture-review.js";
const templates=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url))).templates;
const shared=await readFile(new URL("../dist/data/reviews/downward-gate-capture-review.json",import.meta.url),"utf8");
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
    assert.equal(Boolean(catalogue.pendingRedesign),false,binding.id);
    for(const item of catalogue.cases) {
      const s=await ReviewSession.create(catalogue,item.id);
      assert.equal(s.cursor,item.prefix.length); assert.equal((await s.checks()).canApprove,false);
    }
    phases+=catalogue.cases.length;
  }
  assert.equal(phases,182);
});

test("redesigned transition entrances expose every legal bishop arrangement without approval",async()=>{
  const bindings=componentLineBindings.filter(binding=>binding.source.includes("transition_entrance"));
  assert.equal(bindings.length,4,"Both directions, with and without WHITE input");
  let arrangements=0;
  for(const binding of bindings) {
    // Catalogue construction replays every path with the live legality checker.
    const catalogue=await createPhaseCatalogue(templates,binding);
    assert.equal(Boolean(catalogue.pendingRedesign),false);
    assert.equal(catalogue.cases.length,binding.source.includes("white_input") ? 11 : 5,binding.id);
    assert.equal(catalogue.configurations.length,binding.source.includes("white_input") ? 3 : 2,binding.id);
    assert.ok(catalogue.cases.every(item=>!item.exceptions.includes("PENDING REDESIGN")));
    const review=new CaptureReview(catalogue.annotationFingerprint);
    assert.deepEqual(review.phaseReviews,{},"Legal main-line playback is not a capture-policy approval");
    arrangements+=catalogue.configurations.length;
  }
  assert.equal(arrangements,10);
});
test("gate fixture policy captures, guards, closes the lock and waits with checked moves",async()=>{
  const catalogue=await createReviewCatalogue(templates);
  const review=new CaptureReview(await geometryFingerprint(catalogue.geometry));
  // Synthetic unit-test assumption only: human annotations from the older
  // geometry must not be transferred to this redesigned pawn by coordinate.
  review.ignoredPawns.add("19,15");
  for(const id of ["guard-right","guard-left","quiet-approach","backtrack-entry","gate-pawn-capture","quiet-outgoing","post-lock-right","post-lock-left","post-lock-wait"]) {
    const session=await ReviewSession.create(catalogue,id);
    while(session.nextMove?.piece.endsWith("W")) assert.equal((await session.next()).ok,true);
    await session.game.store.ensureBounds(catalogue.manifest.bounds);
    const before=session.game.snapshot(), expected=session.nextMove;
    const origins=trackWhitePawns(catalogue.geometry.pieces.map(([x,y,p])=>[x,y-32,p]),session.game.history);
    const response=await proposeGateResponse(session.game,review,catalogue,ignoredPawnSquares(origins,review.ignoredPawns));
    assert.equal(response.ok,true,`${id}: ${response.reason}`);
    assert.deepEqual(session.game.snapshot(),before,"Proposal is read-only");
    assert.deepEqual(response.from,expected.from,id); assert.deepEqual(response.to,expected.to,id);
    assert.equal((await session.game.move(response.from,response.to)).ok,true);
  }
});
test("unreviewed geometry and missing critical pawns stop rather than guess",async()=>{
  const catalogue=await createReviewCatalogue(templates), s=await ReviewSession.create(catalogue,"guard-right");
  const review=new CaptureReview(await geometryFingerprint(catalogue.geometry));
  await s.game.store.ensureBounds(catalogue.manifest.bounds);
  assert.equal((await proposeGateResponse(s.game,review,{...catalogue,generic:true},new Set())).ok,false);
  assert.equal((await proposeGateResponse(s.game,new CaptureReview("wrong"),catalogue,new Set())).ok,false);
  s.game.removed.add(catalogue.landmarks.rightPawn.join(","));
  assert.match((await proposeGateResponse(s.game,review,catalogue,new Set())).reason,/critical pawn is missing/);
});
test("an ignorable pawn move spends Black's tempo on the lock, not recapture",async()=>{
  const catalogue=await createReviewCatalogue(templates), s=await ReviewSession.create(catalogue,"gate-pawn-capture");
  const review=new CaptureReview(await geometryFingerprint(catalogue.geometry));
  review.ignoredPawns.add("19,15");
  while(s.nextMove) assert.equal((await s.next()).ok,true);
  assert.equal((await s.game.move([19,15],[19,16])).ok,true);
  await s.game.store.ensureBounds(catalogue.manifest.bounds);
  const origins=trackWhitePawns(catalogue.geometry.pieces.map(([x,y,p])=>[x,y-32,p]),s.game.history);
  const response=await proposeGateResponse(s.game,review,catalogue,ignoredPawnSquares(origins,review.ignoredPawns));
  assert.equal(response.ok,true,response.reason);
  assert.deepEqual(response.from,catalogue.landmarks.lockOpen); assert.deepEqual(response.to,catalogue.landmarks.lockClosed);
  assert.match(response.reason,/Ignorable pawn/);
});
