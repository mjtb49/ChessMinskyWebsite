import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { blackThreats, CaptureReview, captureObligations, geometryFingerprint, classifyQueenCaptures, captureSquareStatus, trackWhitePawns, ignoredPawnSquares } from "../../src/review/components/capture-review.js";
import { createReviewCatalogue, GateReviewSession as ReviewSession } from "../helpers/gate-review-fixture.js";
import { SparseGame } from "../../src/chess/game.js";

const bounds = { minX: -10, maxX: 10, minY: -10, maxY: 10 };
test("toggling ignorable pawns reclassifies approved exclusions without erasing explicit red marks", () => {
  const pieces = [[5,5,"queensW"],[2,2,"pawnsB"],[2,1,"pawnsW"],[0,0,"pawnsW"]];
  const review = new CaptureReview("geometry");
  const classes = () => classifyQueenCaptures(pieces,bounds,[5,5],undefined,review.ignoredPawns);
  const status = () => captureSquareStatus(review.effectiveMarks("alpha").get("1,1"),classes().get("1,1"));
  review.forbidAmber("alpha",classes());
  review.forbidAmber("beta",classes());
  review.phaseReviews = { alpha:"a".repeat(64), beta:"b".repeat(64) };
  review.markRectangle([3,1],[3,1],"unsafe");
  // Exercise the persisted form too, including old files without new metadata.
  review.import(review.export());
  assert.equal(status(),"unsafe");
  assert.equal(review.setPawnIgnored("2,1",true),true);
  assert.equal(status(),"refutation", "another non-ignorable pawn can still capture");
  assert.deepEqual(classes().get("1,1").captures[0].released,{from:[0,0],piece:"pawnsW",to:[1,1]});
  assert.deepEqual(review.configurationUnsafe,{});
  assert.deepEqual(review.phaseReviews,{});
  review.setPawnIgnored("0,0",true);
  assert.equal(status(),"safe");
  assert.equal(review.effectiveMarks("alpha").get("3,1"),"unsafe");
  const copy = new CaptureReview("geometry"); copy.import(review.export());
  assert.deepEqual(copy.ignoredPawns,review.ignoredPawns);
  assert.equal(copy.marks.get("3,1"),"unsafe");
  review.setPawnIgnored("0,0",false);
  assert.equal(status(),"refutation");
  review.forbidAmber("alpha",classes());
  const unchanged = review.export();
  assert.equal(review.setPawnIgnored("0,0",false),false);
  assert.equal(review.export(),unchanged,"no-op must not discard approval exclusions");
});
test("only releasing ignorable pawns permits capture; other pieces still require refutation", () => {
  const pieces = [[5,5,"queensW"],[2,2,"pawnsB"],[2,1,"pawnsW"]];
  assert.equal(classifyQueenCaptures(pieces,bounds,[5,5]).get("1,1").safe,false);
  assert.equal(classifyQueenCaptures(pieces,bounds,[5,5],undefined,new Set(["2,1"])).get("1,1").safe,true);
  pieces.push([0,0,"pawnsW"]);
  assert.equal(classifyQueenCaptures(pieces,bounds,[5,5],undefined,new Set(["2,1"])).get("1,1").safe,false);
  assert.equal(classifyQueenCaptures(pieces,bounds,[5,5],undefined,new Set(["2,1","0,0"])).get("1,1").safe,true);
  pieces[2][2] = "rooksW";
  assert.equal(classifyQueenCaptures(pieces,bounds,[5,5],undefined,new Set(["2,1","0,0"])).get("1,1").safe,false);
});
test("ignorable identity follows a pawn, disappears on capture, and does not transfer to a replacement", () => {
  const pieces = [[0,0,"pawnsW"],[1,0,"pawnsW"]], ignored = new Set(["0,0"]);
  const history = [{ from:[0,0],to:[0,1],piece:"pawnsW",captured:null },
    { from:[1,2],to:[0,1],piece:"pawnsB",captured:"pawnsW" },
    { from:[1,0],to:[0,1],piece:"pawnsW",captured:"pawnsB" }];
  assert.deepEqual([...ignoredPawnSquares(trackWhitePawns(pieces,history.slice(0,1)),ignored)],["0,1"]);
  assert.equal(ignoredPawnSquares(trackWhitePawns(pieces,history),ignored).size,0);
  assert.deepEqual([...ignoredPawnSquares(trackWhitePawns(pieces,[]),ignored)],["0,0"]);
  const review = new CaptureReview("geometry"); review.ignoredPawns.add("0,0");
  const restored = new CaptureReview("geometry"); restored.import(review.export());
  assert.deepEqual(restored.ignoredPawns,review.ignoredPawns);
  const bad = JSON.parse(review.export()); bad.ignoredPawns = [null];
  assert.throws(() => restored.import(JSON.stringify(bad)));
  assert.deepEqual(restored.ignoredPawns,review.ignoredPawns);
});
test("safe annotations become green only when a harmless capturer exists; unsafe overrides", () => {
  const harmless = [[5,5,"queensW"],[2,2,"pawnsB"]];
  const safe = classifyQueenCaptures(harmless, bounds, [5,5]).get("1,1");
  assert.equal(safe.safe, true);
  assert.equal(captureSquareStatus("safe", safe), "safe");
  assert.equal(captureSquareStatus("unsafe", safe), "unsafe");
  assert.equal(captureSquareStatus("safe", undefined), "unclassified");
  const released = classifyQueenCaptures([...harmless, [2,1,"pawnsW"]], bounds, [5,5]).get("1,1");
  assert.equal(released.safe, false);
  assert.equal(captureSquareStatus("safe", released), "refutation");
  const multiple = classifyQueenCaptures([...harmless, [2,1,"pawnsW"], [0,2,"pawnsB"]], bounds, [5,5]).get("1,1");
  assert.equal(multiple.safe, true);
  assert.deepEqual(multiple.captures.map(c => c.safe), [false, true]);
});
test("previously released pawn moves are compared, not treated as newly released", () => {
  const pieces = [[5,5,"queensW"],[2,2,"pawnsB"],[-5,-5,"pawnsW"]];
  const original = JSON.stringify(pieces);
  assert.equal(classifyQueenCaptures(pieces, bounds, [5,5]).get("1,1").safe, true);
  assert.equal(JSON.stringify(pieces), original);
});
test("capture overlay uses pawn attacks, includes defenders, and stops at blockers", () => {
  const threats = blackThreats([[0,0,"rooksB"],[0,2,"pawnsB"],[2,0,"pawnsW"]], bounds);
  assert.ok(threats.has("0,2")); assert.ok(!threats.has("0,3"));
  assert.ok(threats.has("2,0")); assert.ok(!threats.has("3,0"));
  const pawns = blackThreats([[0,0,"pawnsB"]], bounds);
  assert.deepEqual([...pawns.keys()], ["-1,-1", "1,-1"]);
});
test("kings and knights have finite attacks; rays remain within review bounds", () => {
  assert.equal(blackThreats([[0,0,"kingsB"]], bounds).size, 8);
  assert.equal(blackThreats([[0,0,"knightsB"]], bounds).size, 8);
  assert.equal(blackThreats([[0,0,"queensB"]], bounds).size, 80);
});
test("rectangle annotations default safe, undo, persist, accumulate threats and round trip", () => {
  const saved = new Map(), storage = { getItem: k => saved.get(k), setItem: (k,v) => saved.set(k,v) };
  const review = new CaptureReview("geometry", storage);
  review.markRectangle([2,2], [0,0], "unsafe"); assert.equal(review.marks.size, 9);
  review.markRectangle([1,1], [1,1], "safe"); assert.equal(review.marks.get("1,1"), "safe");
  review.undo(); assert.equal(review.marks.get("1,1"), "unsafe");
  review.observe(new Map([["8,8", []]])); review.persist();
  const restored = new CaptureReview("geometry", storage); assert.equal(restored.export(), review.export());
  review.markRectangle([0,0], [2,2], "default"); assert.equal(review.marks.size, 0);
  review.undo(); assert.equal(review.marks.size, 9);
});
test("invalid import is atomic and changed geometry cannot reuse annotations", () => {
  const review = new CaptureReview("geometry"); review.markRectangle([0,0], [0,0], "unsafe");
  const previous = review.export(), data = JSON.parse(previous); data.marks.push(["bad", "safe"]);
  assert.throws(() => review.import(JSON.stringify(data))); assert.equal(review.export(), previous);
  assert.throws(() => new CaptureReview("other").import(previous));
  assert.throws(() => review.markRectangle([0,0], [1000,1000], "unsafe"));
  assert.throws(() => review.markRectangle([NaN,0], [0,0], "unsafe"));
});

test("a fresh campaign archives legacy evidence and keeps same-geometry annotations only as drafts", () => {
  const saved=new Map(), storage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
  const review=new CaptureReview("geometry",storage);
  review.markRectangle([1,1],[1,1],"unsafe");
  review.markRectangle([2,2],[2,2],"safe");
  review.ignoredPawns.add("3,3"); review.seen.add("4,4");
  review.configurationGuards={alpha:"JA",beta:"JB",gamma:"S"};
  review.phaseReviews={alpha:"a".repeat(64)};
  review.configurationUnsafe={alpha:["5,5"]};
  review.saveLine({caseId:"gate",endpoint:"contained",connection:"",explanation:"Retained example",
    moves:[{from:[1,2],to:[2,1],piece:"pawnsB",captured:"queensW"}]});
  review.authors=[{id:"prior-tree",caseId:"gate",target:[2,1],capturer:[1,2],
    start:{removed:[],dynamic:[],turn:"B",halfmoves:0,outcome:null},
    nodes:[{parent:null,move:null,status:"open",notes:"Retain my unfinished tree"}]}];
  const legacy=JSON.parse(review.export()); delete legacy.campaign; delete legacy.archivedReviews;
  review.import(JSON.stringify(legacy));
  assert.equal(review.campaign,null,"Import alone does not migrate or approve");
  assert.deepEqual(review.phaseReviews,legacy.phaseReviews);
  assert.equal(review.beginCampaign("component-redesign-v1"),true);
  assert.equal(review.campaign,"component-redesign-v1");
  assert.deepEqual(review.phaseReviews,{});
  assert.deepEqual(review.configurationUnsafe,{});
  const active=JSON.parse(review.export());
  for(const field of ["marks","seen","ignoredPawns","configurationGuards","lines","authors"])
    assert.deepEqual(active[field],legacy[field],field);
  assert.equal(review.archivedReviews.length,1);
  assert.deepEqual(review.archivedReviews[0],{...legacy,campaign:null});
  assert.equal(Object.hasOwn(review.archivedReviews[0],"archivedReviews"),false);
  const unchanged=review.export();
  assert.equal(review.beginCampaign("component-redesign-v1"),false);
  assert.equal(review.export(),unchanged,"Reloading campaign never archives twice");
  const restored=new CaptureReview("geometry",storage);
  assert.equal(restored.export(),unchanged,"Archive and drafts persist together");
  const imported=new CaptureReview("geometry"); imported.import(restored.export());
  assert.equal(imported.export(),unchanged,"Exports include the complete old evidence");
  restored.phaseReviews={beta:"b".repeat(64)};
  assert.equal(restored.beginCampaign("future-v2"),true);
  assert.equal(restored.archivedReviews.length,2);
  assert.deepEqual(restored.archivedReviews[1].phaseReviews,{beta:"b".repeat(64)});
  assert.deepEqual(restored.archivedReviews[0],review.archivedReviews[0]);
  assert.deepEqual(restored.phaseReviews,{});
});

test("campaign changes are explicit, do not inherit other geometry, and do not archive empty records", () => {
  const review=new CaptureReview("geometry");
  review.seen.add("0,0");
  assert.equal(review.beginCampaign("first"),true);
  assert.deepEqual(review.archivedReviews,[],"Observed squares alone are not a saved decision");
  const fresh=new CaptureReview("other");
  assert.throws(()=>fresh.import(review.export()),/different geometry/);
  assert.deepEqual(fresh.phaseReviews,{}); assert.equal(fresh.campaign,null);
  const unchanged=review.export();
  for(const invalid of [null,"",0,{},"bad campaign","x\n","x".repeat(129)])
    assert.throws(()=>review.beginCampaign(invalid),/campaign/);
  assert.equal(review.export(),unchanged);
});

test("archive imports validate all prior evidence atomically, without nesting or geometry relabelling", () => {
  const saved=new Map(), storage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
  const review=new CaptureReview("geometry",storage);
  review.markRectangle([1,1],[1,1],"unsafe");
  review.beginCampaign("audit-1");
  const unchanged=review.export(), stored=saved.get(review.storageKey);
  const corruptions=[
    data=>{data.campaign="invalid campaign";},
    data=>{data.archivedReviews[0].campaign=[];},
    data=>{data.archivedReviews[0].marks=[["bad","safe"]];},
    data=>{data.archivedReviews[0].phaseReviews={alpha:"invalid"};},
    data=>{data.archivedReviews[0].fingerprint="other";},
    data=>{data.archivedReviews[0].archivedReviews=[];},
    data=>{data.archivedReviews=[null];},
    data=>{data.archivedReviews={};},
    data=>{data.archivedReviews=Array.from({length:33},()=>data.archivedReviews[0]);},
  ];
  for(const corrupt of corruptions) {
    const data=JSON.parse(unchanged); corrupt(data);
    assert.throws(()=>review.import(JSON.stringify(data)));
    assert.equal(review.export(),unchanged); assert.equal(saved.get(review.storageKey),stored);
  }
  const atLimit=JSON.parse(unchanged);
  atLimit.archivedReviews=Array.from({length:32},()=>atLimit.archivedReviews[0]);
  review.import(JSON.stringify(atLimit));
  const bounded=review.export();
  assert.throws(()=>review.beginCampaign("audit-2"),/archive limit/);
  assert.equal(review.export(),bounded,"Never silently discard the oldest evidence");
  assert.throws(()=>review.import(" ".repeat(5000001)),/too large/);
  assert.equal(review.export(),bounded);
});
test("refutation examples require an explanation and pipe handoffs need a destination", () => {
  const review = new CaptureReview("geometry");
  const line = { caseId: "gate", endpoint: "pipe-handoff", connection: "", explanation: "Pawn chain continues",
    moves: [{ from: [1,1], to: [2,0], piece: "pawnsB", captured: "queensW" }] };
  assert.throws(() => review.saveLine(line));
  line.connection = "JA, next crossing, entry (4,6)"; review.saveLine(line);
  const other = new CaptureReview("geometry"); other.import(review.export()); assert.deepEqual(other.lines, [line]);
  line.explanation = ""; assert.throws(() => review.saveLine(line));
});
test("capture mobility analysis uses the exact pre-capture position without altering the game", async () => {
  const templates = JSON.parse(await readFile(new URL("../../src/data/templates.json", import.meta.url))).templates;
  const catalogue = await createReviewCatalogue(templates);
  const session = await ReviewSession.create(catalogue, "gate-pawn-capture");
  await session.game.store.ensureBounds(catalogue.manifest.bounds);
  const pieces = session.game.store.visiblePieces(catalogue.manifest.bounds, session.game.removed, session.game.dynamic).pieces;
  const classes = classifyQueenCaptures(pieces, catalogue.manifest.bounds, [22,17]);
  assert.equal(classes.get("20,15").safe, false, "The real gate capture opens a white pawn move");
  assert.ok([...classes.values()].some(c => c.safe), "The fixture also has harmless captures");
  while (session.nextMove) assert.equal((await session.next()).ok, true);
  const snapshot = session.game.snapshot(), history = session.game.history.length;
  const obligations = await captureObligations(session.game, session.game.history.at(-1));
  assert.ok(obligations.some(p => p.piece === "pawnsW" && p.from[0] === 19 && p.from[1] === 15));
  assert.deepEqual(session.game.snapshot(), snapshot); assert.equal(session.game.history.length, history);
  assert.equal(await geometryFingerprint(catalogue.geometry), await geometryFingerprint(structuredClone(catalogue.geometry)));
});

test("queen capture flags both a released pawn push and a newly available pawn capture", async () => {
  const pieces = [[0,0,"pawnsW"], [2,1,"pawnsW"], [1,1,"queensW"], [2,2,"pawnsB"]];
  const store = {
    manifest: { bounds, fiftyMoveRule: false },
    staticPieceAt: (x,y) => pieces.find(p => p[0] === x && p[1] === y)?.[2] ?? null,
    visiblePieces: (b, removed, dynamic) => {
      const all = new Map(pieces.filter(([x,y]) => !removed.has(`${x},${y}`)).map(([x,y,p]) => [`${x},${y}`,p]));
      for (const [k,p] of dynamic) all.set(k,p);
      return { pieces: [...all].map(([k,p]) => [...k.split(",").map(Number),p]), truncated: false };
    },
  };
  const game = new SparseGame(store); game.turn = "B";
  assert.equal((await game.move([2,2], [1,1])).ok, true);
  const released = await captureObligations(game, game.history.at(-1));
  assert.deepEqual(released.map(p => p.from), [[0,0],[2,1]]);
  assert.deepEqual(released[0].moves, [{ x:1,y:1,capture:true }]);
  assert.deepEqual(released[1].moves, [{ x:2,y:2,capture:false }]);
});
