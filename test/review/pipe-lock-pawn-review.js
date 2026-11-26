import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {throughRouteBindings,createThroughRouteCatalogue} from "../../src/review/components/through-route-review.js";
import {ReviewSession} from "../../src/review/components/component-review.js";
import {CaptureReview,blackThreats,classifyQueenCaptures,geometryFingerprint} from "../../src/review/components/capture-review.js";
import {pawnChainOptions,supportsPawnChainReview,reviewBishopLock,BISHOP_LOCK_SOURCE} from "../../src/strategy/black/pawn-chain-ports.js";
import {reviewPolicySignature,nextUnreviewed} from "../../src/review/components/review-navigation.js";
import {REVIEW_CAMPAIGN} from "../../src/review/components/review-campaign.js";
import {CapturePreview} from "../../src/review/components/capture-preview.js";
import {finiteMoves,withPawnWallContinuations,boardMove} from "../../src/chess/finite-review-board.js";
import {analyzePawnChain} from "../../src/strategy/black/pawn-chain-review.js";

const templates=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url))).templates;
const sources=["l_leak","l_no_leak","r_leak","r_no_leak"].map(n=>`misc/pipe_${n}.txt`).concat(BISHOP_LOCK_SOURCE);

for(const source of sources) test(`${source}: chains and previews cover both approaches and every bishop arrangement`,async()=>{
  const bindings=throughRouteBindings.filter(b=>b.source===source);
  assert.equal(bindings.length,2);
  let expected;
  for(const binding of bindings) {
    const cat=await createThroughRouteCatalogue(templates,binding);
    assert.equal(supportsPawnChainReview(cat),true);
    assert.equal(cat.configurations.length,source===BISHOP_LOCK_SOURCE?2:1);
    const policies=[];
    for(const configuration of cat.configurations) {
      const session=await ReviewSession.create(cat,configuration.representative);
      await session.game.store.ensureBounds(cat.manifest.bounds);
      const pieces=session.game.store.visiblePieces(cat.manifest.bounds,session.game.removed,session.game.dynamic).pieces;
      const queen=session.positionOf(cat.manifest.markers.whiteQueenStart,"queensW");
      const threats=blackThreats(pieces.filter(([x,y])=>x!==queen[0]||y!==queen[1]),cat.manifest.bounds);
      const options=pawnChainOptions(cat,pieces);
      if(source===BISHOP_LOCK_SOURCE) {
        assert.equal(options.waitingLock.closed,configuration.label.startsWith("Locked"));
        assert.equal(options.waitingLock.external,undefined,"Never substitute an external closure for the real bishop");
      } else assert.equal(options.waitingLock.external,true);
      assert.deepEqual(options.handoffs,[],"No fabricated diagonal exit ports");
      const classes=classifyQueenCaptures(pieces,cat.manifest.bounds,queen,threats,new Set(),options);
      let chains=0;
      for(const [target,classification] of classes) for(const capture of classification.captures) {
        if(capture.chain) chains++;
        if(!capture.safe) continue;
        const preview=new CapturePreview(pieces,cat.manifest.bounds,queen,target.split(",").map(Number),capture);
        for(const node of preview.nodes) preview.goTo(node.id); // Every branch is concretely legal.
        if(source===BISHOP_LOCK_SOURCE) assert.ok(preview.nodes.every(n=>n.move?.action!=="close-next-lock"));
      }
      assert.ok(chains>0,"Actually run the pawn search on this geometry");
      // The two exposed endpoint pawns are blocked by lazy pipe occupancy,
      // not by user-provided ignorable-pawn assertions.
      const board=new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p])); board.delete(queen.join());
      const occupied=withPawnWallContinuations(board,options.pawnWallContinuations);
      assert.equal([...board].filter(([k,p])=>p==="pawnsW" && finiteMoves(k.split(",").map(Number),p,occupied,cat.manifest.bounds,true).size).length,0);
      const ignored=new Set();
      const marked=classifyQueenCaptures(pieces,cat.manifest.bounds,queen,threats,ignored,options);
      let certified=0,waiting=0,localClosure=0;
      for(const [target,classification] of marked) for(const capture of classification.captures) {
        if(!capture.safe || !capture.chain) continue;
        certified++; waiting+=capture.chain.waits;
        const preview=new CapturePreview(pieces,cat.manifest.bounds,queen,target.split(",").map(Number),capture);
        for(const node of preview.nodes) {
          preview.goTo(node.id);
          if(source===BISHOP_LOCK_SOURCE) {
            assert.notEqual(node.move?.action,"close-next-lock");
            const lock=reviewBishopLock(cat);
            if(node.move?.piece==="bishopsB" && node.move.from.join()===lock.from.join() && node.move.to.join()===lock.to.join() && !node.move.captured) localClosure++;
          }
        }
      }
      assert.ok(certified>0,"Generate and replay successful multi-move chains, not only direct captures");
      if(source===BISHOP_LOCK_SOURCE && !options.waitingLock.closed) assert.ok(localClosure>0,"Open-lock strategies really move the local bishop");
      else assert.ok(waiting>0,"Exercise king waits / external lock obligations");
      policies.push({id:configuration.id,classes:[...classes],marked:[...marked]});
    }
    if(expected) assert.deepEqual(policies,expected,"Strategy is independent of approach direction");
    else expected=policies;
  }
});

test("Pipe-L (leak) sacrifice (13,29) is refuted without ignoring endpoint pawns",async()=>{
  const cat=await createThroughRouteCatalogue(templates,throughRouteBindings.find(b=>b.source===sources[0]));
  const pieces=cat.geometry.pieces.map(([x,y,p])=>[x,y-32,p]),queen=cat.manifest.markers.whiteQueenStart;
  const options=pawnChainOptions(cat,pieces),threats=new Map([["13,29",[[14,30]]]]);
  assert.deepEqual(options.pawnWallContinuations.map(w=>[w.x,w.startY]),[[12,41],[14,41]]);
  const empty=new Map(),wall=withPawnWallContinuations(empty,options.pawnWallContinuations);
  assert.equal(wall.get("12,1000000000"),"pawnsW"); assert.equal(empty.size,0,"No pipe materialization");
  assert.equal(wall.has("13,1000000000"),false,"The center passage remains open");
  const classify=opts=>classifyQueenCaptures(pieces,cat.manifest.bounds,queen,threats,new Set(),opts).get("13,29").captures[0];
  assert.equal(classify({...options,pawnWallContinuations:[]}).chain.status,"unresolved");
  const capture=classify(options);
  assert.equal(capture.safe,true); assert.equal(capture.chain.status,"contained");
  assert.deepEqual(capture.chain.moves.map(m=>[m.from,m.to,m.captured]),[
    [[14,29],[14,30],null],[[15,31],[14,30],"pawnsW"],[[15,30],[15,31],null]
  ]);
  const preview=new CapturePreview(pieces,cat.manifest.bounds,queen,[13,29],capture);
  while(preview.choices.length) preview.next();
  assert.match(preview.current.endpoint,/continuing vertical pipe/);
  assert.equal(preview.board.get("15,31"),"pawnsW");
  assert.equal(finiteMoves([15,31],"pawnsW",withPawnWallContinuations(preview.board,options.pawnWallContinuations),cat.manifest.bounds,true).size,0);
});

test("pipe context never hides damage, omitted pawn captures, overlap, or unrelated escapes",async()=>{
  const cat=await createThroughRouteCatalogue(templates,throughRouteBindings.find(b=>b.source===sources[0]));
  const pieces=cat.geometry.pieces.map(([x,y,p])=>[x,y-32,p]),queen=cat.manifest.markers.whiteQueenStart;
  const options=pawnChainOptions(cat,pieces);
  const before=new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p])); before.delete(queen.join()); before.set("13,29","queensW");
  const after=boardMove(before,[14,30],[13,29]).board;
  for(const change of [b=>b.delete("12,40"),b=>b.set("13,42","pawnsB"),b=>b.set("12,41","queensB"),b=>b.set("2,43","pawnsW")]) {
    const damaged=new Map(after); change(damaged);
    assert.equal(analyzePawnChain(before,damaged,cat.manifest.bounds,new Set(),options).status,"unresolved");
  }
  const missing=pieces.filter(([x,y])=>x!==12||y!==40);
  assert.equal(pawnChainOptions(cat,missing).pawnWallContinuations.length,1,"No continuation inferred past a missing terminal pawn");
  assert.equal(pawnChainOptions({componentSource:"misc/unknown.txt"},pieces).pawnWallContinuations.length,0);
});

test("vertical boundary ports and wall spacing match the generator data",async()=>{
  const quantum=JSON.parse(await readFile(new URL("../../data/components/misc/pipe_quantum.txt",import.meta.url)));
  assert.deepEqual(quantum.startingPosition,{"0,0":"pawnsW","2,0":"pawnsW"});
  assert.deepEqual(quantum.flags.path.north,["1,0"]);
  for(const source of sources) {
    const template=templates.find(t=>t.source===source);
    const data=JSON.parse(await readFile(new URL(`../../data/components/${source}`,import.meta.url)));
    const cat=await createThroughRouteCatalogue(templates,throughRouteBindings.find(b=>b.source===source));
    const options=pawnChainOptions(cat,cat.geometry.pieces.map(([x,y,p])=>[x,y-32,p]));
    assert.equal(options.pawnWallContinuations.length,2);
    const upperY=options.pawnWallContinuations[0].startY-1+cat.route.sourceOffset[1];
    const centerX=(options.pawnWallContinuations[0].x+options.pawnWallContinuations[1].x)/2+cat.route.sourceOffset[0];
    assert.ok(data.flags.path.north.includes(`${centerX},${upperY}`),source);
    for(const wall of options.pawnWallContinuations) for(const [x,y,p] of wall.required)
      assert.ok(template.pieces.some(t=>t[0]===x+cat.route.sourceOffset[0]&&t[1]===y+cat.route.sourceOffset[1]&&t[2]===p));
  }
});

test("open/locked configurations share annotations but require separate approval and queue entries",async()=>{
  const binding=throughRouteBindings.find(b=>b.id==="bishop-lock-through");
  const cat=await createThroughRouteCatalogue(templates,binding);
  const [open,locked]=cat.configurations;
  const lock=reviewBishopLock(cat);
  assert.deepEqual(open.bishops,[lock.from.join()]); assert.deepEqual(locked.bishops,[lock.to.join()]);
  const review=new CaptureReview(cat.annotationFingerprint);
  review.ignoredPawns.add("test-pawn-identity");
  review.marks.set("1,1","unsafe");
  const openItem=cat.cases.find(i=>i.id===open.representative), lockedItem=cat.cases.find(i=>i.id===locked.representative);
  review.phaseReviews[open.id]=await reviewPolicySignature(cat,openItem,review);
  const next=await nextUnreviewed([{id:binding.id}],()=>cat,()=>review,{fingerprint:cat.annotationFingerprint,configuration:open.id});
  assert.equal(next.item.id,lockedItem.id);
  assert.equal(review.phaseReviews[locked.id],undefined);
  const reverse=await createThroughRouteCatalogue(templates,throughRouteBindings.find(b=>b.id===`${binding.id}-reverse`));
  assert.equal(reverse.annotationFingerprint,cat.annotationFingerprint);
  assert.equal(reverse.configurations[1].id,locked.id);
  review.phaseReviews[locked.id]=await reviewPolicySignature(cat,lockedItem,review);
  assert.equal(await nextUnreviewed([{id:binding.id}],()=>cat,()=>review,{fingerprint:cat.annotationFingerprint,configuration:open.id}),null);
});

test("the reapproval campaign changes every sign-off while preserving checker-specific versions",async()=>{
  for(const [source,version] of [[BISHOP_LOCK_SOURCE,8],[sources[0],4],["transitions/fifty_move_rule_gate.txt",6],["misc/inc_state_middle.txt",2]]) {
    const review=new CaptureReview("fixture"),item={configurationId:"bishop",configurationFingerprint:"fixed"};
    const signature=await reviewPolicySignature({componentSource:source},item,review);
    assert.equal(signature,await geometryFingerprint({reviewCampaign:REVIEW_CAMPAIGN,policyReviewVersion:version,configuration:"fixed",marks:[],forbidden:[],ignored:[]}));
    assert.notEqual(signature,await geometryFingerprint({policyReviewVersion:version,configuration:"fixed",marks:[],forbidden:[],ignored:[]}),"Old approvals do not apply even to unchanged geometry");
  }
  assert.equal(supportsPawnChainReview({componentSource:"misc/inc_state_middle.txt"}),false);
});
