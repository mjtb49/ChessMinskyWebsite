import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createReviewCatalogue, GateReviewSession as ReviewSession } from "../helpers/gate-review-fixture.js";
import { CaptureReview } from "../../src/review/components/capture-review.js";
import { RefutationAuthor, pack } from "../../src/review/components/refutation-author.js";
const catalogue = await createReviewCatalogue(JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url))).templates);
async function setup() {
  const session = await ReviewSession.create(catalogue,"gate-pawn-capture");
  await session.game.store.ensureBounds(catalogue.manifest.bounds);
  return session;
}

test("expendable Black pawns cannot be authored, listed, or replayed as defenders",async()=>{
  const s=await setup();
  await assert.rejects(()=>RefutationAuthor.create(s.game.store,s.game,[22,17],[20,15],[19,16],s.item.id,null,{ignored:new Set(["19,16"])}),/expendable Black pawn/);
  const a=await RefutationAuthor.create(s.game.store,s.game,[22,17],[20,15],[19,16],s.item.id);
  a.tree.ignoredBlackPawns=["19,16"];
  await a.goTo(0);
  assert.ok(!(await a.legalMoves()).some(m=>m.piece==="pawnsB" && m.from.join()==="19,16"));
  assert.equal((await a.move([19,16],[20,15])).ok,false);
  await assert.rejects(()=>a.goTo(1),/expendable Black pawn/);
});
test("direct capture setup preserves the source game and retains exact sparse state", async () => {
  const s = await setup(), before = pack(s.game);
  const a = await RefutationAuthor.create(s.game.store,s.game,[22,17],[20,15],[19,16],s.item.id);
  assert.deepEqual(pack(s.game),before);
  assert.deepEqual(a.tree.source,before);
  assert.equal(await a.game.pieceAt(20,15),"pawnsB");
  assert.equal(a.game.turn,"W");
  assert.equal(a.node,1);
  assert.equal(a.tree.nodes[1].move.captured,"queensW");
  await a.goTo(0); assert.equal(await a.game.pieceAt(20,15),"queensW");
  assert.throws(() => a.approve("No capture yet"));
});
test("branching, checked replay, containment approval and persistence round trip", async () => {
  const s = await setup(), a = await RefutationAuthor.create(s.game.store,s.game,[22,17],[20,15],[19,16],s.item.id);
  const start = pack(a.game), moves = await a.legalMoves(); assert.ok(moves.length > 1);
  assert.equal((await a.move(moves[0].from,moves[0].to)).ok,true);
  const first = a.node;
  assert.throws(() => a.approve("")); a.approve("User-reviewed containment for this exact endpoint.");
  await a.back(); assert.deepEqual(pack(a.game),start);
  assert.equal((await a.move(moves[1].from,moves[1].to)).ok,true);
  await a.back(); assert.equal(a.children.length,2);
  const coverage = await a.coverage(); assert.equal(coverage.missing.length,moves.length-2);
  await a.goTo(first); assert.equal(a.tree.nodes[first].status,"contained");
  a.reopen(); assert.equal(a.tree.nodes[first].status,"open");
  const review = new CaptureReview("fixture"); a.saveTo(review);
  const copy = new CaptureReview("fixture"); copy.import(review.export());
  const replay = new RefutationAuthor(s.game.store,copy.authors[0]); await replay.goTo(first);
  assert.deepEqual(pack(replay.game),pack(a.game));
});
test("illegal imported branches fail replay atomically and malformed imports are rejected", async () => {
  const s = await setup(), a = await RefutationAuthor.create(s.game.store,s.game,[22,17],[20,15],[19,16],s.item.id);
  a.tree.nodes.push({ parent:1, move:{ from:[999,999],to:[999,1000],piece:"pawnsW",captured:null },status:"open",notes:"" });
  const before = pack(a.game); await assert.rejects(() => a.goTo(2)); assert.deepEqual(pack(a.game),before); assert.equal(a.node,1);
  const review = new CaptureReview("fixture"); a.saveTo(review);
  const data = JSON.parse(review.export()); data.authors[0].nodes[1].parent = 1;
  assert.throws(() => review.import(JSON.stringify(data)));
  assert.equal(review.authors[0].nodes[1].parent,0);
});
test("saved trees can be deleted, restored, and cannot leave dangling incoming links",async()=>{
  const s=await setup(),a=await RefutationAuthor.create(s.game.store,s.game,[22,17],[20,15],[19,16],s.item.id);
  const review=new CaptureReview("fixture"); a.saveTo(review);
  const original=review.export(),removed=review.deleteAuthor(a.tree.id);
  assert.equal(review.authors.length,0);
  review.restoreAuthor(removed); assert.equal(review.export(),original);
  assert.throws(()=>review.restoreAuthor(removed),/already exists/);
  const dependent=structuredClone(removed); dependent.id="dependent";
  dependent.nodes[1].link={treeId:removed.id,node:1}; review.restoreAuthor(dependent);
  const linked=review.export();
  assert.throws(()=>review.deleteAuthor(removed.id),/link here/); assert.equal(review.export(),linked);
  review.deleteAuthor(dependent.id); review.deleteAuthor(removed.id);
  const restored=new CaptureReview("fixture"); restored.import(review.export()); assert.equal(restored.authors.length,0);
});
