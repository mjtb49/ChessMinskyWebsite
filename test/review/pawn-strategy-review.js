import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {analyzePawnChain} from "../../src/strategy/black/pawn-chain-review.js";
import {boardMove,finiteMoves} from "../../src/chess/finite-review-board.js";
import {blackThreats,classifyQueenCaptures,classifyQueenCapturesCooperatively,parseReviewBundle,CaptureReview} from "../../src/review/components/capture-review.js";
import {createThroughRouteCatalogue,throughRouteBindings} from "../../src/review/components/through-route-review.js";
import {pawnChainOptions} from "../../src/strategy/black/pawn-chain-ports.js";
import {ReviewSession} from "../../src/review/components/component-review.js";
import {RefutationAuthor} from "../../src/review/components/refutation-author.js";

const map=pieces=>new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));
const point=k=>k.split(",").map(Number);
const key=m=>`${m.from}>${m.to}`;
const bounds={minX:-2,minY:-2,maxX:8,maxY:12};
const activeMoves=(board,b,ignored)=>[...board].flatMap(([k,p])=>p==="pawnsW"&&!ignored.has(k)
  ? [...finiteMoves(point(k),p,board,b,true)].map(to=>({from:point(k),to:point(to)})) : []);

// Independent traversal checks ALL White alternatives and legal Black replies,
// not merely the displayed prefix or the search's declared success status.
function verify(certificate,start,baseline,b,ignored,chosen=false) {
  let board=new Map(start),turn="W";
  const oldMoves=new Map([...baseline].filter(([,p])=>p.endsWith("W")&&p!=="pawnsW")
    .map(([k,p])=>[k,finiteMoves(point(k),p,baseline,b,true)]));
  for (const move of certificate.moves) {
    if (move.kind==="wait") { assert.equal(turn,"B"); turn="W"; continue; }
    assert.equal(move.piece.at(-1),turn);
    if (turn==="W"&&!chosen) assert.deepEqual(activeMoves(board,b,ignored).map(key),[key(move)]);
    chosen=false;
    assert.equal(board.get(move.from.join()),move.piece);
    assert.equal(board.get(move.to.join())??null,move.captured);
    assert.ok(finiteMoves(move.from,move.piece,board,b).has(move.to.join()));
    assert.notEqual(move.captured,"kingsB");
    board=boardMove(board,move.from,move.to).board;
    for (const [k,p] of board) if (p.endsWith("W")&&p!=="pawnsW") {
      assert.ok([...finiteMoves(point(k),p,board,b,true)].every(to=>oldMoves.get(k)?.has(to)),`Freed ${p} at ${k}`);
    }
    turn=turn==="W"?"B":"W";
  }
  if (certificate.branches?.length) {
    assert.equal(turn,"W");
    const actual=certificate.branches.map(c=>key(c.moves[0]));
    assert.deepEqual(actual.sort(),activeMoves(board,b,ignored).map(key).sort(),"Every White choice needs exactly one reply branch");
    for (const branch of certificate.branches) verify(branch,board,baseline,b,ignored,true);
  } else {
    assert.equal(certificate.status,"contained");
    assert.deepEqual(activeMoves(board,b,ignored),[],"No non-ignorable pawn may be discarded at a leaf");
  }
}

test("two active pawns require both move orders; one successful White choice is insufficient",()=>{
  const before=map([[0,0,"pawnsW"],[0,2,"pawnsB"],[4,0,"pawnsW"],[4,2,"pawnsB"]]);
  const result=analyzePawnChain(before,before,bounds);
  assert.equal(result.status,"contained"); assert.equal(result.branches.length,2);
  verify(result,before,before,bounds,new Set());
  const unsafe=map([[0,0,"pawnsW"],[0,2,"pawnsB"],[1,1,"kingsB"]]);
  const failure=analyzePawnChain(unsafe,unsafe,bounds);
  assert.equal(failure.status,"failure"); assert.match(failure.reason,/captures Black's king/);
});

test("more than two pawns and large expanded certificates stay unresolved",()=>{
  const three=map([[0,0,"pawnsW"],[3,0,"pawnsW"],[6,0,"pawnsW"]]);
  assert.match(analyzePawnChain(three,three,bounds).reason,/More than 2/);
  const long=map([[0,0,"pawnsW"],[0,8,"pawnsB"],[4,0,"pawnsW"],[4,8,"pawnsB"]]);
  assert.match(analyzePawnChain(long,long,bounds,new Set(),{maxNodes:4096,maxConsecutiveWaits:128}).reason,/certificate size limit/);
});

const templates=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url))).templates;
const cat=await createThroughRouteCatalogue(templates,throughRouteBindings.find(b=>b.id==="crossing-nw"));
const pieces=cat.geometry.pieces.map(([x,y,p])=>[x,y-32,p]);
const reviews=parseReviewBundle(await readFile(new URL("../../src/data/reviews/component-reviews.json",import.meta.url),"utf8"));
// This is the redesigned crossing, not the old approved fixture. Exercise its
// actual current geometry with no inherited ignorable-pawn assumptions.
const unsignedReview=new CaptureReview(cat.annotationFingerprint);
const ignored=unsignedReview.ignoredPawns;
const branchingTargets=["23,24","27,24","20,30","30,30"];
const targets=["20,20","30,20","22,25","28,25",...branchingTargets];
const threats=blackThreats(pieces,cat.manifest.bounds);
const classes=classifyQueenCaptures(pieces,cat.manifest.bounds,cat.manifest.markers.whiteQueenStart,
  new Map(targets.map(k=>[k,threats.get(k)])),ignored,pawnChainOptions(cat,pieces));

test("redesigned crossing analysis does not inherit old geometry approvals or pawn markings",()=>{
  assert.equal(reviews.find(r=>r.fingerprint===cat.annotationFingerprint),undefined);
  assert.equal(ignored.size,0);
  assert.deepEqual(unsignedReview.phaseReviews,{});
  assert.deepEqual(unsignedReview.authors,[]);
  assert.equal(threats.has("22,28"),false,"The old regression square is no longer a sacrifice target in this design");
  assert.equal(threats.has("28,28"),false);
});

test("cooperative classification matches synchronous results and discards stale work",async()=>{
  const args=[pieces,cat.manifest.bounds,cat.manifest.markers.whiteQueenStart,
    new Map(targets.map(k=>[k,threats.get(k)])),ignored,pawnChainOptions(cat,pieces)];
  let yields=0;
  const actual=await classifyQueenCapturesCooperatively(args,{batchSize:1,yieldControl:async()=>{yields++;}});
  assert.deepEqual(actual,classes); assert.ok(yields>1);
  yields=0;
  const stale=await classifyQueenCapturesCooperatively(args,{batchSize:1,
    yieldControl:async()=>{yields++;},isCurrent:()=>yields<2});
  assert.equal(stale,null,"Never publish a partial obsolete classification");
  assert.equal(yields,2,"Stop before analyzing the remaining squares");
});

for (const target of targets) test(`crossing sacrifice (${target}) covers every pawn choice with captures searched first`,()=>{
  const classification=classes.get(target), capture=classification.captures.find(c=>c.safe);
  assert.ok(capture,target);
  const chain=capture.chain;
  assert.equal(chain.status,"contained"); assert.ok(chain.nodes<=256);
  assert.equal(chain.branchCount>0,branchingTargets.includes(target),"The rebuilt lower crossing has single-pawn chains; the upper crossing still needs all White branches");
  const before=map(pieces); before.delete(cat.manifest.markers.whiteQueenStart.join()); before.set(target,"queensW");
  const after=boardMove(before,capture.from,point(target)).board;
  verify(chain,after,before,cat.manifest.bounds,ignored);
  if (target.endsWith(",20")) {
    const x=target.startsWith("20")?19:31;
    assert.equal(chain.moves[0].from.join(),`${x},20`);
    assert.equal(chain.moves[1].piece,"pawnsB","Prefer the now-certified recapture over a waiting alternative");
  }
});

test("unmarked crossing has symmetric classifications on all paired squares",()=>{
  const queen=cat.manifest.markers.whiteQueenStart;
  const fixed=pieces.filter(([x,y])=>x!==queen[0]||y!==queen[1]);
  const all=classifyQueenCaptures(pieces,cat.manifest.bounds,queen,blackThreats(fixed,cat.manifest.bounds),new Set(),pawnChainOptions(cat,pieces));
  for(const[k,value]of all) {
    const[x,y]=point(k),mirror=all.get(`${50-x},${y}`);
    if(mirror) assert.equal(value.safe,mirror.safe,`Asymmetric classification at (${k})`);
  }
  for(const k of ["24,24","26,24"]) assert.equal(all.has(k),false,"The rebuilt central ceiling is not a queen sacrifice square");
  for(const k of ["23,24","27,24","14,16","16,16","34,16","36,16"]) {
    assert.equal(all.get(k).safe,true,k);
    assert.ok(all.get(k).captures.some(c=>c.safe&&c.chain.nodes<100));
  }
});

test("branch recording keeps both choices, checks replay, preserves waits and never grants approvals",async()=>{
  const session=await ReviewSession.create(cat,cat.cases[0].id);
  await session.game.store.ensureBounds(cat.manifest.bounds);
  const target="23,24",capture=classes.get(target).captures.find(c=>c.safe);
  const author=await RefutationAuthor.create(session.game.store,session.game,cat.manifest.markers.whiteQueenStart,
    point(target),capture.from,session.item.id);
  const original=JSON.stringify(author.tree);
  const recorded=await author.recordPawnStrategy(capture.chain,capture.chain.reason);
  assert.equal(JSON.stringify(author.tree),original);
  assert.equal(recorded.node,1);
  assert.equal(recorded.children.length,2,"Both initially active pawns are recorded");
  assert.ok(recorded.tree.nodes.every(n=>n.status==="open"));
  assert.ok(recorded.tree.nodes.some(n=>n.waitingAction==="close-next-lock"));
  assert.ok(recorded.tree.nodes.slice(1).every(n=>n.move.piece&&n.move.from&&n.move.to));
  const review=new CaptureReview("branch-test",null); recorded.saveTo(review);
  const restored=new CaptureReview("branch-test",null); restored.import(review.export());
  const replay=new RefutationAuthor(author.store,restored.authors[0]);
  for(let i=1;i<replay.tree.nodes.length;i++) {
    await replay.goTo(i);
    if(replay.tree.nodes[i].waitingAction) { assert.equal(replay.game.turn,"B"); assert.equal(replay.children.length,0); }
  }
  await assert.rejects(author.recordPawnStrategy({moves:[],branches:[{moves:[{from:[-99,-99],to:[0,0],piece:"pawnsW",captured:null}]}]},"bad"));
  assert.equal(JSON.stringify(author.tree),original,"Failed recording remains atomic");
});
