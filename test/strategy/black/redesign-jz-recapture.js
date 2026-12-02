import { bundledMachineUrl } from "../../../tools/construction/node-machine-data.js";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {MachineStrategy,ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {CaptureReview} from "../../../src/review/components/capture-review.js";
import {reviewFingerprint} from "../../../src/review/components/review-configurations.js";
import {reviewInventory} from "../../../src/review/components/review-navigation.js";

const raw=await readFile(new URL("../../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
const pieces=JSON.parse(await readFile(new URL("../../../src/data/builder-pieces.json",import.meta.url)));
const empty=JSON.stringify({format:"minsky-component-review-bundle/v1",reviews:[]});
const clone=game=>{const g=new SparseGame(game.store);g.restore(structuredClone(game.snapshot()));g.history=[...game.history];return g;};
const at=p=>({minX:p[0],maxX:p[0],minY:p[1],maxY:p[1]});

test("the latest JZ export preserves pawn markings and approves all 141 current arrangements",async()=>{
  const hash=text=>createHash("sha256").update(text.replace(/\r\n/g,"\n")).digest("hex"),bundle=JSON.parse(raw);
  assert.equal(hash(raw),"2c1dcc67f4253555b88918656166cdc86fbde0d70b0796072c20978b361a67d8");
  // Each prefix includes the seven JZDEC bottom approvals carried over after
  // the rook correction. Their permitted capture rows were identical.
  assert.equal(bundle.reviews.length,120);
  assert.equal(hash(JSON.stringify({...bundle,reviews:bundle.reviews.slice(0,115)},null,2)),"0fbda2285db7f885abb689a91a10aecdb70e47232d11a885a2c7ebbd5941f264");
  assert.equal(hash(JSON.stringify({...bundle,reviews:bundle.reviews.slice(0,116)},null,2)),"843a7827c10fca5f3f040baddf5dae63416c6f3cf3c13aeb62283741d2e253a5");
  assert.equal(hash(JSON.stringify({...bundle,reviews:bundle.reviews.slice(0,119)},null,2)),"d5228bbd2820dceed1b0d05aa7b4face09c5787693e26f34f5006ed86cc1cb89");
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const strategy=new MachineStrategy({templates},raw);
  const report=await reviewInventory(strategy.entries,id=>strategy.catalogue(strategy.entries.find(e=>e.id===id)),
    async cat=>strategy.reviews.get(await reviewFingerprint(cat))??new CaptureReview(await reviewFingerprint(cat)));
  assert.equal(report.total,141);assert.equal(report.approved,141);assert.equal(report.pending,0);assert.deepEqual(report.blocked,[]);
  const jz=report.queue.filter(row=>row.catalogue.componentSource==="state_blocks/jz.txt");
  assert.equal(jz.length,8);assert.ok(jz.every(row=>row.approved));
  const migrated=bundle.reviews.at(-1);
  const current=bundle.reviews.find(review=>review.fingerprint==="cdff36690dee70871ae0f8d01c43f4ed43523a730709831b2d285bed20cbb83d"),previous=bundle.reviews.find(review=>review.fingerprint==="2912744204f8dcad2bd4eecbda5329a1a5a8b94de1c12797da29c2665d1892b9");
  assert.equal(migrated.fingerprint,jz[0].fingerprint);
  for(const [source,oldFingerprint] of [
    ["state_blocks/jz.txt","4cd399fd06cdd6f682d43f19163c5fe91be4802a604b7a826e4787eef5900d4a"],
    ["misc/wall_hole_l.txt","6fe065398f607121810af040c8dabe345f7a1c060aa32073065ff67db004e134"],
    ["misc/wall_hole_r.txt","5cffa394156d796a9296ef6e23e8c27d9e2bca81ed68ef8e698feb55f3592289"],
  ]) {
    const row=report.queue.find(row=>row.catalogue.componentSource===source);
    const after=bundle.reviews.find(review=>review.fingerprint===row.fingerprint);
    const before=bundle.reviews.find(review=>review.fingerprint===oldFingerprint);
    assert.notEqual(after.fingerprint,before.fingerprint);
    for(const field of ["marks","lines","authors","ignoredPawns","ignoredBlackPawns","campaign"])
      assert.deepEqual(after[field],before[field],source+": "+field);
    assert.deepEqual(Object.values(after.configurationGuards),Object.values(before.configurationGuards),source+": guards");
    if(source==="state_blocks/jz.txt") {
      assert.deepEqual(after.archivedReviews,before.archivedReviews);
      assert.deepEqual(after.seen,[...before.seen,"26,60","28,60","27,50"]);
      const initial=row.catalogue.configurations.find(c=>c.label==="Initial / restored arrangement").id;
      const removed=["12,56","14,56","16,56","18,56","20,53","20,54","20,55","20,56"];
      const expected=Object.values(before.configurationUnsafe).map(squares=>squares.length===232
        ? [...squares.filter(square=>!removed.includes(square)),"25,50","25,51","26,60"].sort() : squares);
      assert.equal(after.configurationUnsafe[initial].length,227);
      assert.deepEqual(Object.values(after.configurationUnsafe),expected,"Only the initial arrangement receives the manual exclusion edits");
    } else {
      assert.deepEqual(after.seen,before.seen,source+": seen");
      assert.deepEqual(Object.values(after.configurationUnsafe),Object.values(before.configurationUnsafe),source+": exclusions");
    }
    assert.equal(Object.keys(after.phaseReviews).length,Object.keys(before.phaseReviews).length);
    const board=new Map(templates.find(t=>t.source===source).pieces.map(([x,y,p])=>[`${x},${y}`,p]));
    for(const square of after.ignoredPawns)assert.equal(board.get(square),"pawnsW",square);
    for(const square of after.ignoredBlackPawns)assert.equal(board.get(square),"pawnsB",square);
  }
  for(const field of ["marks","lines","authors","ignoredPawns","ignoredBlackPawns","campaign","archivedReviews"])
    assert.deepEqual(current[field],previous[field],field);
  assert.equal(current.seen.length,previous.seen.length+40);
  assert.ok(previous.seen.every(square=>current.seen.includes(square)),"Previously viewed squares remain recorded");
  assert.deepEqual(Object.values(current.configurationGuards),Object.values(previous.configurationGuards));
  const restored=Object.keys(current.configurationUnsafe).find(id=>current.configurationUnsafe[id].length===232);
  const addedUnsafe=["12,56","14,56","16,56","18,56","20,46","20,47","20,48","20,49","20,50",
    "20,51","20,53","20,54","20,55","20,56","22,46","22,47","26,46","26,47"];
  assert.equal(current.configurationUnsafe[restored].length,232);
  assert.ok(addedUnsafe.every(square=>current.configurationUnsafe[restored].includes(square)));
  const beforeReapproval={...current.configurationUnsafe,
    [restored]:current.configurationUnsafe[restored].filter(square=>!addedUnsafe.includes(square))};
  assert.deepEqual(Object.values(beforeReapproval),Object.values(previous.configurationUnsafe),
    "Only the initial/restored arrangement gains the 18 reviewed exclusions");
  const board=new Map(templates.find(t=>t.source==="state_blocks/jz.txt").pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  assert.equal(current.ignoredPawns.length,65);assert.equal(current.ignoredBlackPawns.length,15);
  for(const square of current.ignoredPawns)assert.equal(board.get(square),"pawnsW",square);
  for(const square of current.ignoredBlackPawns)assert.equal(board.get(square),"pawnsB",square);
});

async function fixture(value,name) {
  const definition=JSON.parse(await readFile(bundledMachineUrl("jzdec_state")));
  definition.registers[0][1]=value;
  const p=await createCustomPosition({...definition,fiftyMoveRule:false},"jz-recapture",pieces);
  const game=new SparseGame(new PositionStore(p.manifest,p.templates,"",p.chunks)),playback=await MachinePlayback.attach(game);
  for(let n=0;n<150;n++) {
    const next=playback.choices[0];
    if(next?.edge.actor==="registerQueen" && next.edge.to?.ray===name)break;
    const result=await playback.next();assert.equal(result.ok,true,result.message);
  }
  assert.equal(playback.choices[0].edge.to?.ray,name);
  const target=playback.active.instance.defenseTargets.registerPawn;
  assert.equal((await playback.next()).ok,true);
  return {game,playback,target,from:playback.active.actors.registerQueen};
}

for(const [value,name] of [[7,"JA"],[0,"JB"]]) {
  test(`${name} recapture works across all JZ bishop arrangements without saved approvals or a guard selection`,async()=>{
    const {game,target,from}=await fixture(value,name),strategy=new MachineStrategy(game.store,empty);
    const placement=(await strategy.placements(at(target))).find(p=>p.source==="state_blocks/jz.txt");
    const cat=await strategy.catalogue(strategy.entriesFor(placement.source)[0]);
    const template=game.store.templates[placement.part[1]],world=p=>p.map((v,i)=>v+placement.origin[i]);
    for(const item of cat.cases) {
      const probe=clone(game);
      for(const [k,p] of probe.dynamic)if(p==="bishopsB" && k.split(",").map(Number).every((v,i)=>v>=placement.origin[i] && v<placement.origin[i]+[template.width,template.height][i]))probe.dynamic.delete(k);
      for(const p of template.pieces.filter(p=>p[2]==="bishopsB"))probe.removed.delete(world(p.slice(0,2)).join());
      for(const [k,p] of item.setup) {
        const coordinate=world(k.split(",").map(Number)).join();
        probe.removed.add(coordinate);probe.dynamic.delete(coordinate);if(p)probe.dynamic.set(coordinate,p);
      }
      const found=await strategy.guardedJzCaptures(probe,placement,()=>true,target);
      assert.ok(found.has(target.join()),`${name}: ${item.title}`);
      assert.deepEqual(found.get(target.join()).captures[0].worldFrom,from);
      const preview=strategy.preview(found.get(target.join()));preview.next();
      assert.equal(preview.current.move.piece,"queensB");assert.equal(preview.current.move.captured,"queensW");
    }
    // Even an unlisted bishop configuration is covered by the author's rule.
    const changed=clone(game),bishop=template.pieces.find(p=>p[2]==="bishopsB");
    changed.removed.add(world(bishop.slice(0,2)).join());
    strategy.context=async()=>{throw new Error("The explicit recapture must not query a bishop approval");};
    assert.ok(await strategy.at(changed,target));
    assert.equal((await strategy.guardedJzCaptures(game,placement,()=>false,target)).size,0);
  });

  test(`${name} opponent prioritizes the legal capture, shows it green, and Undo cannot reuse a stale proposal`,async()=>{
    const {game,playback,target,from}=await fixture(value,name),strategy=new MachineStrategy(game.store,empty),opponent=new ReviewedBlackOpponent(strategy);
    const queen=machineSnapshot(game.store.manifest,game.history).positions[0];
    assert.equal((await game.move(queen,target)).ok,true);
    const square=await strategy.at(game,target);assert.ok(square);assert.equal(square.context.authorApprovedJz,true);
    const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
    assert.deepEqual(reply.from,from);assert.deepEqual(reply.to,target);
    assert.equal((await opponent.play(game,reply)).ok,true);assert.equal(game.history.at(-1).captured,"queensW");
    assert.equal(game.outcome,null,"Queen capture must not invent a win or draw");
    game.undo();assert.equal((await opponent.play(game,reply)).ok,false);
  });

  test(`${name} requires the real named-ray queen and an unobstructed capture, with no permission for nearby squares`,async()=>{
    const {game,target,from}=await fixture(value,name),strategy=new MachineStrategy(game.store,empty);
    const placement=(await strategy.placements(at(target))).find(p=>p.source==="state_blocks/jz.txt");
    const blocked=clone(game),blocker=target.map((v,i)=>v+Math.sign(from[i]-v));
    blocked.dynamic.set(blocker.join(),"pawnsB");
    assert.equal((await strategy.guardedJzCaptures(blocked,placement,()=>true,target)).size,0);
    const missing=clone(game);missing.dynamic.delete(from.join());missing.removed.add(from.join());
    missing.dynamic.set([target[0],target[1]-1].join(),"queensB");
    assert.equal((await strategy.guardedJzCaptures(missing,placement,()=>true,target)).size,0);
    const near=[target[0]-Math.sign(from[0]-target[0]),target[1]-Math.sign(from[1]-target[1])];
    assert.equal((await strategy.guardedJzCaptures(game,placement,()=>true,near)).size,0);
    const occupied=clone(game);occupied.dynamic.set(target.join(),"pawnsW");
    assert.equal((await strategy.guardedJzCaptures(occupied,placement,()=>true,target)).size,0);
    const offRay=clone(game),elsewhere=[target[0],target[1]-1];
    offRay.dynamic.delete(from.join());offRay.removed.add(from.join());offRay.dynamic.set(elsewhere.join(),"queensB");
    offRay.history.push({piece:"queensB",from,to:elsewhere,captured:null});
    assert.equal((await strategy.guardedJzCaptures(offRay,placement,()=>true,target)).size,0);
  });

  test(`${name} recapture keeps the identity of a pawn White moves next`,async()=>{
    for (const [bundle, signed] of [[raw,true], [empty,false]]) {
      const {game,playback,target}=await fixture(value,name);
      const strategy=new MachineStrategy(game.store,bundle),opponent=new ReviewedBlackOpponent(strategy);
      const placement=(await strategy.placements(at(target))).find(p=>p.source==="state_blocks/jz.txt");
      const pawn=placement.origin.map((v,i)=>v+[63,68][i]),to=[pawn[0],pawn[1]+1];
      assert.equal(await strategy.isIgnorablePawn(game,pawn),signed);
      // Free the annotated pawn on the edited board before offering the queen.
      assert.equal(await game.pieceAt(...pawn),"pawnsW");
      game.removed.add(to.join());game.dynamic.delete(to.join());
      const queen=machineSnapshot(game.store.manifest,game.history).positions[0];
      assert.ok((await game.move(queen,target)).ok);
      const capture=await opponent.propose(game,playback);
      assert.ok((await opponent.play(game,capture)).ok,capture.reason);
      assert.ok((await game.move(pawn,to)).ok);
      const result=await opponent.propose(game,playback);
      if(signed) {
        assert.ok(result.ok,result.reason);
        assert.equal(result.passCertificate,opponent.certificates.at(-1));
        assert.ok((await opponent.play(game,result)).ok);
      } else {
        assert.equal(result.ok,false);
        assert.match(result.reason,/left the certified pawn-refutation tree/);
      }
    }
  });
}
