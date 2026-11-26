import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {connectorReviewBounds,HORIZONTAL_CONNECTOR} from "../../src/review/components/connector-review-context.js";
import {additionalReviewEntries,createAdditionalReviewCatalogue,snapshotReviewGeometry} from "../../src/review/components/additional-review.js";
import {CaptureReview,classifyQueenCaptures,parseReviewBundle} from "../../src/review/components/capture-review.js";
import {captureReviewOptions} from "../../src/strategy/black/pawn-chain-ports.js";
import {MachineStrategy,ReviewedBlackOpponent} from "../../src/strategy/black/machine-strategy.js";
import {reviewInventory,reviewPolicySignature} from "../../src/review/components/review-navigation.js";
import {reviewFingerprint,configurationKey} from "../../src/review/components/review-configurations.js";
import {createCustomPosition} from "../../src/viewer/custom-position.js";
import {PositionStore} from "../../src/chess/position-store.js";
import {SparseGame} from "../../src/chess/game.js";
import {componentLineBindings} from "../../src/playback/component-lines.js";
import {analyzePawnChain} from "../../src/strategy/black/pawn-chain-review.js";
import {ReviewSession} from "../../src/review/components/component-review.js";
import {RefutationAuthor} from "../../src/review/components/refutation-author.js";

const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
const raw=await readFile(new URL("../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
const overlay=JSON.parse(await readFile(new URL("../../src/data/reviews/capture-redesign-overlay.json",import.meta.url)));
const builderPieces=JSON.parse(await readFile(new URL("../../src/data/builder-pieces.json",import.meta.url)));
const inside=([x,y],b)=>x>=b.minX && x<=b.maxX && y>=b.minY && y<=b.maxY;
const entry=additionalReviewEntries(templates).find(e=>e.source===HORIZONTAL_CONNECTOR);
const cat=await createAdditionalReviewCatalogue(templates,entry);
const localPieces=snapshotReviewGeometry(cat,cat.cases[0]).pieces.map(([x,y,p])=>[x,y-32,p]);

test("one standalone connector review preserves source coordinates and has no neighboring pieces",()=>{
  const strip=templates.find(t=>t.source===HORIZONTAL_CONNECTOR);
  assert.equal(cat.cases.length,1);assert.equal(cat.configurations.length,1);
  assert.deepEqual(cat.cases[0].setup,[]);
  assert.deepEqual(localPieces.filter(p=>p[2]!=="queensW"),strip.pieces);
  assert.deepEqual(cat.sequenceBounds,connectorReviewBounds(templates));
  assert.deepEqual(cat.captureBounds,{minX:0,maxX:43,minY:8,maxY:16});
  assert.deepEqual(cat.manifest.sequenceBounds,cat.captureBounds);
  assert.equal(cat.contextBoundary,undefined);
});

test("all automatic connector certificates stay inside the strip",()=>{
  const options=captureReviewOptions(cat,localPieces);
  assert.deepEqual(options.virtualPieces,[]);assert.deepEqual(options.handoffs,[]);
  const classes=classifyQueenCaptures(localPieces,cat.manifest.bounds,cat.manifest.markers.whiteQueenStart,undefined,new Set(),options);
  assert.ok(classes.get("12,11")?.safe);
  let moves=0;
  const check=chain=>{
    assert.equal(chain.handoff,undefined);
    for(const move of chain.moves??[])if(move.kind!=="wait") {
      assert.ok(inside(move.from,cat.sequenceBounds));assert.ok(inside(move.to,cat.sequenceBounds));moves++;
    }
    for(const branch of chain.branches??[])check(branch);
  };
  for(const [square,c] of classes)for(const capture of c.captures.filter(c=>c.safe)) {
    assert.ok(inside(square.split(",").map(Number),cat.sequenceBounds));
    assert.ok(inside(capture.from,cat.sequenceBounds));if(capture.chain)check(capture.chain);
  }
  assert.ok(moves>0);
});

test("a bounded pawn chain cannot escape, use an external recapturer, or hand off",()=>{
  const bounds={minX:0,maxX:2,minY:0,maxY:2};
  const after=new Map([["1,2","pawnsW"]]);
  const result=analyzePawnChain(new Map(),after,{minX:-5,maxX:5,minY:-5,maxY:5},new Set(),
    {sequenceBounds:bounds,handoffs:[{from:[1,2],to:[1,3],required:[],id:"outside"}]});
  assert.equal(result.status,"unresolved");assert.match(result.reason,/approved component bounds/);
  // Outside resources cannot supply the initial capture.
  const pieces=[[1,0,"pawnsW"],[1,1,"rooksB"],[2,1,"queensW"]];
  const classes=classifyQueenCaptures(pieces,{minX:0,maxX:3,minY:0,maxY:3},[2,1],undefined,new Set(),
    {sequenceBounds:{minX:0,maxX:2,minY:0,maxY:0}});
  assert.equal(classes.size,0,"An outside initial capturer is not a local resource");
  // Only the first square beyond the strip is newly available to this rook.
  // Clipping at the border would incorrectly call this capture harmless.
  const outward=classifyQueenCaptures([[0,0,"rooksW"],[1,0,"rooksB"],[3,3,"queensW"]],
    {minX:0,maxX:3,minY:0,maxY:3},[3,3],undefined,new Set(),
    {sequenceBounds:{minX:0,maxX:1,minY:0,maxY:1}},{target:"1,1"});
  assert.equal(outward.get("1,1").safe,false);
  assert.deepEqual(outward.get("1,1").captures[0].released.to,[2,0]);
});

test("standalone migration adds one pending connector and preserves all existing evidence",async()=>{
  const strategy=new MachineStrategy({templates},raw);
  // Reconstruct the pre-sign-off state in memory; retain the historical joins.
  strategy.reviews.get(await reviewFingerprint(cat)).phaseReviews[configurationKey(cat.cases[0])]=undefined;
  const before=[...strategy.reviews.values()].map(r=>r.export());
  const report=await reviewInventory(strategy.entries,id=>strategy.catalogue(strategy.entries.find(e=>e.id===id)),
    async c=>strategy.reviews.get(await reviewFingerprint(c))??new CaptureReview(await reviewFingerprint(c)));
  assert.equal(report.total,141);assert.equal(report.approved,140);assert.equal(report.pending,1);assert.deepEqual(report.blocked,[]);
  const row=report.queue.find(r=>!r.approved && r.catalogue.componentSource===HORIZONTAL_CONNECTOR);assert.ok(row);
  const review=strategy.reviews.get(row.fingerprint),original=parseReviewBundle(raw).find(r=>r.fingerprint===row.fingerprint);
  assert.deepEqual([...review.ignoredPawns],[...original.ignoredPawns]);
  assert.deepEqual([...review.marks],[...original.marks]);
  assert.ok(Object.keys(review.phaseReviews).length,"Keep the historical join sign-offs as evidence");
  assert.deepEqual([...strategy.reviews.values()].map(r=>r.export()),before);
});

test("one connector sign-off covers all placements and survives neighboring bishop moves and undo",async()=>{
  const ids=new Set(),joins=new Set();
  for(const targets of [[0],[1,0],[1,1,1]]) {
    const definition={name:"standalone connector",states:targets.map((t,i)=>({name:String(i),instruction:["readwhite","0",[String(t)]]})),
      start:"0",registers:[["0",0],["1",0],["2",0]],fiftyMoveRule:true};
    const p=await createCustomPosition(definition,"standalone-connector",builderPieces);
    const game=new SparseGame(new PositionStore(p.manifest,p.templates,"",p.chunks)),strategy=new MachineStrategy(game.store,raw,overlay);
    const c=await strategy.catalogue(strategy.entriesFor(HORIZONTAL_CONNECTOR)[0]);
    const review=strategy.reviews.get(await reviewFingerprint(c)),item=c.cases[0];
    const strips=p.manifest.overview.components.filter(part=>game.store.templates[part[0]].source===HORIZONTAL_CONNECTOR);
    const signature=review.phaseReviews[configurationKey(item)];
    assert.equal(signature,await reviewPolicySignature(c,item,review));
    for(const part of strips)assert.ok(await strategy.at(game,[part[1]+12,part[2]+11]),"The imported human approval enables every connector");
    delete review.phaseReviews[configurationKey(item)];
    for(const part of strips)assert.equal(await strategy.at(game,[part[1]+12,part[2]+11]),null,"Old join approvals cannot authorize the new bounded policy");
    // Restore the real human sign-off, not a fabricated approval.
    review.phaseReviews[configurationKey(item)]=signature;
    for(const part of strips) {
      const square=await strategy.at(game,[part[1]+12,part[2]+11]);assert.ok(square);
      ids.add(configurationKey(square.context.item));
      assert.ok(square.context.pieces.filter(p=>p[2]!=="queensW").every(p=>inside(p,c.sequenceBounds)));
    }
    for(const entrance of p.manifest.overview.components) {
      const template=game.store.templates[entrance[0]];
      const binding=componentLineBindings.find(b=>b.source===template.source && b.line.actors.repeatBishop);
      if(!binding)continue;
      const strip=strips.find(part=>part[1]===entrance[1]+template.width && part[2]+12===entrance[2]+binding.line.squares["4"][1]);
      assert.ok(strip);joins.add(template.source);
      const target=[strip[1]+12,strip[2]+11],initial=await strategy.at(game,target);
      const world=name=>binding.line.squares[name].map((n,i)=>n+binding.offset[i]+entrance[i+1]);
      game.turn="B";const move=await game.move(world("delta"),world("gamma"));assert.equal(move.ok,true,move.message);
      const moved=await strategy.at(game,target);assert.ok(moved);
      assert.equal(configurationKey(moved.context.item),configurationKey(item));
      const result=await strategy.analyze(game,initial.context.placement,{overlay:true});
      assert.ok(result.green.has(target.join()));
      const saved=game.snapshot();
      for(const capture of moved.captures)game.removed.add(capture.worldFrom.join());
      game.positionVersion++;game.rayCache.clear();
      assert.equal(await strategy.at(game,target),null,"Actual missing capturers are still unavailable");
      game.restore(saved);game.positionVersion++;game.rayCache.clear();
      assert.equal(game.undo(),true);assert.ok(await strategy.at(game,target));
    }
  }
  assert.equal(ids.size,1);assert.equal(joins.size,2);
});

test("manual authoring and live certificates reject connector boundary crossings",async()=>{
  const session=await ReviewSession.create(cat,cat.cases[0].id);
  const author=await RefutationAuthor.create(session.game.store,session.game,cat.manifest.markers.whiteQueenStart,[12,11],[11,10],cat.cases[0].id);
  const rejected=await author.move([0,8],[-1,9]);
  assert.equal(rejected.ok,false);assert.match(rejected.message,/connector bounds/);
  const opponent=new ReviewedBlackOpponent({store:session.game.store});
  const context={cat,world:p=>p,approvedPolicy:true};
  const preview={nodes:[{children:[1]},{move:{from:[0,8],to:[-1,9],piece:"pawnsW",captured:null},children:[]}]};
  assert.equal(await opponent.verifyCertificate(session.game,preview,context,null,()=>true),false);
  assert.match(opponent.verificationIssue,/approved bounds/);
});
