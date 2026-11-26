import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { ReviewDecisions, REVIEW_FORMAT } from "../../src/review/components/component-review.js";
import { createReviewCatalogue, gateReviewCases, GateReviewSession as ReviewSession } from "../helpers/gate-review-fixture.js";

const templates = JSON.parse(await readFile(new URL("../../src/data/templates.json", import.meta.url))).templates;
const catalogue = await createReviewCatalogue(templates);
const finish = async session => { while (session.nextMove) assert.equal((await session.next()).ok, true); };
function storage() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}

test("every authored gate review case executes legally, rewinds, and replays without fetching", async t => {
  t.mock.method(globalThis, "fetch", () => { throw new Error("Reviews must not fetch full machine chunks."); });
  const original = JSON.stringify(templates);
  for (const item of catalogue.cases) {
    const session = await ReviewSession.create(catalogue, item.id, { atStart: true });
    const initial = session.game.snapshot();
    t.mock.method(session.game, "recordedMove", () => { throw new Error("Review moves must be legality checked."); });
    await finish(session);
    const checks = await session.checks();
    assert.ok(checks.rows.every(row => row.pass), item.id);
    assert.equal(checks.canApprove, Boolean(item.effect), item.id);
    assert.equal(session.game.outcome, null);
    assert.equal((await session.next()).ok, false);
    while (session.game.history.length) assert.equal(session.previous(), true);
    assert.deepEqual(session.game.snapshot(), initial);
    await finish(session);
    assert.equal((await session.checks()).canApprove, Boolean(item.effect));
  }
  assert.equal(JSON.stringify(templates), original, "Source template arrays remain untouched");
});

test("review setup starts immediately before the situation and uses independent games", async () => {
  const a = await ReviewSession.create(catalogue, "post-lock-left");
  const b = await ReviewSession.create(catalogue, "post-lock-left");
  assert.equal(a.cursor, a.item.prefix.length);
  const before = b.game.snapshot();
  await finish(a);
  assert.deepEqual(b.game.snapshot(), before);
  assert.equal((await a.checks()).left, true);
  assert.equal((await a.checks()).lock, true);
});

test("unknown manual deviations stop the proposal; Undo returns to the exact reviewed line", async () => {
  const session = await ReviewSession.create(catalogue, "guard-right");
  assert.equal((await session.manual([14, 17], [18, 21])).ok, false, "Illegal experiment is rejected");
  assert.equal(session.cursor, 1);
  assert.equal((await session.manual([95, 19], [95, 18])).ok, true);
  assert.equal(session.cursor, null);
  const before = session.game.snapshot();
  assert.match((await session.next()).message, /Unclassified/);
  assert.deepEqual(session.game.snapshot(), before);
  assert.equal((await session.checks()).canApprove, false);
  session.previous();
  assert.equal(session.cursor, 1);
  assert.equal((await session.next()).ok, true);
  assert.equal((await session.checks()).canApprove, true);
});

test("manual authored moves synchronize, but altered sparse geometry cannot be approved", async () => {
  const session = await ReviewSession.create(catalogue, "guard-right");
  const next = session.nextMove;
  assert.equal((await session.manual(next.from, next.to)).ok, true);
  assert.equal((await session.checks()).canApprove, true);
  session.game.removed.add("0,0");
  assert.equal(session.complete, true);
  assert.equal((await session.checks()).canApprove, false);
  const decisions = new ReviewDecisions(catalogue);
  await assert.rejects(decisions.set(session, "approved", ""), /pass its checks/);
});

test("proposals reject changed capture targets and never guess a lock-pipe response", async () => {
  const session = await ReviewSession.create(catalogue, "gate-pawn-capture");
  await session.next();
  session.game.dynamic.set("20,15", "rooksW");
  assert.equal((await session.next()).ok, false);
  const pending = await ReviewSession.create(catalogue, "lock-pipe-unclassified");
  await finish(pending);
  assert.equal((await pending.checks()).canApprove, false);
  assert.equal((await pending.next()).ok, false);
});

test("overlapping review actions cannot execute a response twice", async () => {
  const session = await ReviewSession.create(catalogue, "guard-right");
  const lookup = session.game.pieceAt.bind(session.game);
  let release;
  session.game.pieceAt = async (...point) => {
    if (!release) await new Promise(resolve => { release = resolve; });
    return lookup(...point);
  };
  const pending = session.next();
  assert.equal((await session.next()).ok, false);
  assert.equal((await session.manual([95, 19], [95, 18])).ok, false);
  assert.equal(session.previous(), false);
  release();
  assert.equal((await pending).ok, true);
  assert.equal(session.game.history.length, 2);
});

test("approvals require completed checks, persist with notes, and export/import exactly", async () => {
  const memory = storage(), decisions = new ReviewDecisions(catalogue, memory);
  const session = await ReviewSession.create(catalogue, "quiet-approach");
  assert.equal(decisions.decision(session.item).status, "pending");
  await assert.rejects(decisions.set(session, "approved", "Too early"));
  await finish(session);
  await decisions.set(session, "approved", "Checked the free tempo; capture exceptions still separate.");
  const restored = new ReviewDecisions(catalogue, memory);
  assert.equal(restored.decision(session.item).status, "approved");
  assert.match(restored.decision(session.item).notes, /exceptions/);
  const imported = new ReviewDecisions(catalogue, storage());
  imported.import(decisions.export());
  assert.equal(imported.export(), decisions.export());
  await decisions.set(session, "rejected", "Needs a stronger condition");
  assert.equal(decisions.decision(session.item).status, "rejected");
  await decisions.set(session, "pending", "Still inspecting");
  assert.equal(decisions.decision(session.item).status, "pending");
});

test("geometry and rule changes make old approvals stale rather than silently reusing them", async () => {
  const memory = storage(), decisions = new ReviewDecisions(catalogue, memory);
  const session = await ReviewSession.create(catalogue, "guard-right"); await finish(session);
  await decisions.set(session, "approved", "Reviewed");
  const modified = structuredClone(templates);
  modified.find(item => item.source === "misc/inc_state_middle.txt").pieces[0][2] = "rooksW";
  // Change a piece inside the extracted gate, not an unrelated part of the parent.
  const piece = modified.find(item => item.source === "misc/inc_state_middle.txt").pieces.find(([x]) => x === 132);
  piece[2] = piece[2] === "rooksW" ? "queensW" : "rooksW";
  const changed = await createReviewCatalogue(modified);
  assert.equal(new ReviewDecisions(changed, memory).decision(changed.cases[0]).status, "stale");
  const oldConditions = gateReviewCases[0].conditions;
  try {
    gateReviewCases[0].conditions += " New precondition.";
    const revised = await createReviewCatalogue(templates);
    assert.equal(new ReviewDecisions(revised, memory).decision(revised.cases[0]).status, "stale");
  } finally { gateReviewCases[0].conditions = oldConditions; }
});

test("malformed imports are atomic and storage failures retain exportable decisions", async () => {
  const decisions = new ReviewDecisions(catalogue, { getItem: () => null, setItem: () => { throw new Error("Quota exceeded"); } });
  const session = await ReviewSession.create(catalogue, "guard-left"); await finish(session);
  await decisions.set(session, "approved", "Export me");
  assert.match(decisions.warning, /only in memory/);
  const before = decisions.export();
  for (const bad of ["{}", "not JSON", JSON.stringify({ format: REVIEW_FORMAT, decisions: [{ id: "missing" }] }),
    JSON.stringify({ format: REVIEW_FORMAT, decisions: [{ id: "lock-pipe-unclassified", status: "approved", fingerprint: "a".repeat(64), notes: "", reviewedAt: new Date().toISOString() }] })]) {
    assert.throws(() => decisions.import(bad)); assert.equal(decisions.export(), before);
  }
  const exported = JSON.parse(before);
  exported.decisions.push(exported.decisions[0]);
  assert.throws(() => decisions.import(JSON.stringify(exported)), /duplicate/);
  assert.equal(decisions.export(), before);
});

test("the review entry point is separate and every UI selector has an HTML element", async () => {
  const html = await readFile(new URL("../../src/white-deviation-review.html", import.meta.url), "utf8");
  const ui = await readFile(new URL("../../src/review/components/component-review-ui.js", import.meta.url), "utf8");
  const index = await readFile(new URL("../../src/index.html", import.meta.url), "utf8");
  for (const [, id] of ui.matchAll(/\$\("([a-z-]+)"\)/g)) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(index, /href="\.\/white-deviation-review.html" target="_blank" rel="noopener"/);
  assert.match(html, /Play the continuation manually/);
  assert.match(html, /id="review-context"/);
  assert.doesNotMatch(ui, /localStorage\.clear|REVIEW.*opponent/);
});
