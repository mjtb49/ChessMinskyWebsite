import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {referenceClassifications} from "../helpers/reference-capture-classifier.js";
import {classifyQueenCaptures,blackThreats,CaptureReview} from "../../src/review/components/capture-review.js";
import {MachineStrategy} from "../../src/strategy/black/machine-strategy.js";
import {reviewFingerprint} from "../../src/review/components/review-configurations.js";
import {snapshotReviewGeometry} from "../../src/review/components/additional-review.js";
import {captureReviewOptions} from "../../src/strategy/black/pawn-chain-ports.js";
import {externalGuard} from "../../src/review/components/external-review-guards.js";

test("cached actor/shield alignment preserves every classification on mixed deterministic boards",()=>{
  let seed=17;const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  const kinds=["pawnsW","rooksW","bishopsW","queensW","knightsW","kingsW","pawnsB","rooksB","bishopsB","knightsB"];
  for(let n=0;n<24;n++) {
    const board=new Map([["0,0","queensW"]]);
    for(let i=0;i<24;i++){const k=`${random(11)-5},${random(11)-5}`;if(k!=="0,0")board.set(k,kinds[random(kinds.length)]);}
    const pieces=[...board].map(([k,p])=>[...k.split(",").map(Number),p]),ignored=new Set(pieces.filter(p=>p[2]==="pawnsW" && random(2)).map(p=>p.slice(0,2).join()));
    const ignoredBlackPawns=pieces.filter(p=>p[2]==="pawnsB" && random(2)).map(p=>p.slice(0,2).join());
    const args=[pieces,{minX:-5,maxX:5,minY:-5,maxY:5},[0,0],undefined,ignored,{ignoredBlackPawns,maxNodes:16,maxDepth:4}];
    assert.deepEqual(classifyQueenCaptures(...args),referenceClassifications(...args));
  }
});

test("approved top and guarded JZ reviews produce identical full capture records and pawn certificates",async t=>{
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
  const raw=await readFile(new URL("../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
  const strategy=new MachineStrategy({templates},raw);
  for(const source of ["state_caps/inc_state_top.txt","state_blocks/jz.txt"]) {
    const cat=await strategy.catalogue(strategy.entriesFor(source)[0]),fingerprint=await reviewFingerprint(cat);
    const review=strategy.reviews.get(fingerprint)??new CaptureReview(fingerprint),item=cat.cases[0];
    const pieces=snapshotReviewGeometry(cat,item).pieces.map(([x,y,p])=>[x,y-32,p]);
    const guards=source.includes("jz")?[externalGuard(source,"JA",cat.manifest.bounds)]:[];
    const options=captureReviewOptions({...cat,externalGuards:guards},pieces,review.ignoredBlackPawns);
    const queen=cat.manifest.markers.whiteQueenStart,threats=blackThreats(pieces.filter(p=>p[0]!==queen[0]||p[1]!==queen[1]),cat.manifest.bounds,review.ignoredBlackPawns);
    const args=[pieces,cat.manifest.bounds,queen,threats,review.ignoredPawns,options,source.includes("jz")?{target:"26,51"}:{}];
    let start=performance.now();const expected=referenceClassifications(...args),old=performance.now()-start;
    start=performance.now();const actual=classifyQueenCaptures(...args),current=performance.now()-start;
    assert.deepEqual(actual,expected);t.diagnostic(`${source}: reference ${Math.round(old)}ms; cached ${Math.round(current)}ms; identical ${actual.size} squares`);
  }
});
