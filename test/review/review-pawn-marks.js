import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {CaptureReview,blackThreats,classifyQueenCaptures,trackWhitePawns,ignoredPawnSquares,geometryFingerprint} from "../../src/review/components/capture-review.js";
import {finiteMoves} from "../../src/chess/finite-review-board.js";
import {analyzePawnChain} from "../../src/strategy/black/pawn-chain-review.js";
import {captureReviewOptions} from "../../src/strategy/black/pawn-chain-ports.js";
import {CapturePreview} from "../../src/review/components/capture-preview.js";
import {reviewPolicySignature,nextUnreviewed} from "../../src/review/components/review-navigation.js";
import {synchronizePawnMarks} from "../../src/review/components/review-pawn-marks.js";
import {componentLineBindings} from "../../src/playback/component-lines.js";
import {createPhaseCatalogue} from "../../src/review/components/strategy-review.js";
import {createThroughRouteCatalogue,throughRouteBindings} from "../../src/review/components/through-route-review.js";
import {reviewFingerprint,configurationKey} from "../../src/review/components/review-configurations.js";
import {ReviewSession,ReviewDecisions} from "../../src/review/components/component-review.js";
import {REVIEW_CAMPAIGN} from "../../src/review/components/review-campaign.js";

const bounds={minX:-4,maxX:6,minY:-4,maxY:6};
const board=pieces=>new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));
const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));

test("one board tool toggles either pawn color by identity and ignores non-pawn squares",async()=>{
  const code=await readFile(new URL("../../src/review/components/component-review-ui.js",import.meta.url),"utf8");
  const html=await readFile(new URL("../../src/white-deviation-review.html",import.meta.url),"utf8");
  assert.equal((html.match(/value="ignore-pawn"/g)??[]).length,1);
  assert.ok(!html.includes('value="ignore-black-pawn"'));
  const review=new CaptureReview("combined-tool"),changes=[],messages=[];
  const scope={paint:null,drag:null,busy:false,session:{},camera:{scale:16},author:null,
    canvas:{getBoundingClientRect:()=>({left:0,top:0})},square:(x,y)=>[x,y],
    $:()=>({value:"ignore-pawn"}),captureReview:review,
    pawnOrigins:()=>new Map([["3,4","1,1"]]),blackPawnOrigins:()=>new Map([["5,6","2,2"]]),
    captureStatus:m=>messages.push(m),shareComponentPawnMarks:async c=>changes.push(c),refresh:async()=>{}};
  vm.createContext(scope);vm.runInContext(code.match(/^canvas\.onpointerup = async event => \{.*?^\};/ms)[0],scope);
  const click=async(x,y)=>{scope.drag={moved:false};await scope.canvas.onpointerup({clientX:x,clientY:y});};
  await click(3,4);await click(5,6);
  assert.deepEqual([...review.ignoredPawns],["1,1"]);assert.deepEqual([...review.ignoredBlackPawns],["2,2"]);
  assert.deepEqual(changes.map(c=>c.color),["W","B"]);
  await click(3,4);await click(5,6);
  assert.equal(review.ignoredPawns.size,0);assert.equal(review.ignoredBlackPawns.size,0);
  assert.deepEqual(changes.map(c=>c.ignored),[true,true,false,false]);
  await click(9,9);assert.equal(changes.length,4);assert.match(messages.at(-1),/White or Black pawn/);
  assert.equal(scope.busy,false);
});

test("expendable Black pawns are transparent to White sliding attacks, inert, but obstruct Black rays",()=>{
  const pieces=[[0,0,"rooksW"],[2,0,"pawnsB"],[4,0,"rooksB"],[0,3,"queensW"]],b=board(pieces),ignored=new Set(["2,0"]);
  assert.ok(!finiteMoves([0,0],"rooksW",b,bounds).has("4,0"));
  assert.ok(finiteMoves([0,0],"rooksW",b,bounds,false,ignored).has("4,0"));
  assert.ok(finiteMoves([0,0],"rooksW",b,bounds,false,ignored).has("2,0"),"Still capturable");
  assert.ok(!finiteMoves([4,0],"rooksB",b,bounds,false,ignored).has("0,0"));
  assert.equal(finiteMoves([2,0],"pawnsB",b,bounds,false,ignored).size,0);
  const threats=blackThreats(pieces,bounds,ignored);
  assert.ok(!threats.has("0,0"));
  assert.ok(![...threats.values()].flat().some(p=>p.join()==="2,0"));
  const captures=classifyQueenCaptures(pieces,bounds,[0,3],undefined,new Set(),captureReviewOptions({},pieces,ignored));
  assert.ok(![...captures.values()].some(c=>c.captures.some(r=>r.from.join()==="2,0")),"Cannot become a sacrificial capturer even with an unfiltered threat map");
  assert.deepEqual([...b], [...board(pieces)],"The real board remains unchanged");
});

test("a marked pawn cannot be used as a shield to certify an unrelated queen capture",()=>{
  const pieces=[[0,0,"rooksW"],[2,0,"pawnsB"],[4,4,"pawnsB"],[5,3,"queensW"]];
  const query=options=>classifyQueenCaptures(pieces,bounds,[5,3],undefined,new Set(),options,{target:"5,3"}).get("5,3");
  assert.equal(query(null).safe,true);
  const capture=query(captureReviewOptions({},pieces,["2,0"]));
  assert.equal(capture.safe,false);assert.deepEqual(capture.captures[0].released.from,[0,0]);
});

test("pawn-chain recaptures cannot use an expendable pawn",()=>{
  const pieces=[[0,0,"pawnsW"],[0,1,"queensW"],[1,2,"pawnsB"]];
  const before=board(pieces),after=new Map(before);after.delete("0,1");
  const b={minX:-1,maxX:2,minY:0,maxY:3};
  assert.equal(analyzePawnChain(before,after,b,new Set(),{allowWaiting:false}).status,"contained");
  const chain=analyzePawnChain(before,after,b,new Set(),{allowWaiting:false,ignoredBlackPawns:["1,2"]});
  assert.notEqual(chain.status,"contained");assert.notEqual(chain.status,"pipe-handoff");
});

test("automatic previews reject a certificate attempting to move an expendable Black pawn",()=>{
  const pieces=[[1,2,"pawnsB"],[0,1,"queensW"]];
  const preview=new CapturePreview(pieces,bounds,[0,1],[0,1],{safe:true,from:[1,2],ignoredBlackPawns:["1,2"]});
  assert.match(preview.current.text,/Review abstraction/);
  assert.throws(()=>preview.next(),/Invalid automatic preview move/);
});

test("pawn sharing does not cross component or repeat-orientation boundaries",()=>{
  const row=(componentSource,repeat)=>({catalogue:{componentSource,route:{repeat},geometry:{pieces:[[1,33,"pawnsW"],[2,34,"pawnsB"]]}},review:new CaptureReview(`${componentSource}:${repeat}`)});
  const rows=[row("a",null),row("b",null),row("a","left"),row("a","right")];
  rows[0].review.setPawnIgnored("1,1",true);rows[0].review.setPawnIgnored("2,2",true,"B");
  synchronizePawnMarks(rows);
  for(const {review} of rows.slice(1)) {
    assert.equal(review.ignoredPawns.size,0);assert.equal(review.ignoredBlackPawns.size,0);
  }
});

test("both colors persist, empty legacy files load, and Black markings invalidate signatures and cached policies",async()=>{
  const saved=new Map(),storage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
  const review=new CaptureReview("test",storage),item={id:"initial",configurationFingerprint:"same"},cat={componentSource:"test",cases:[item]};
  review.setPawnIgnored("1,1",true);const before=await reviewPolicySignature(cat,item,review);
  review.phaseReviews.initial=before;review.configurationUnsafe.initial=["4,4"];
  review.setPawnIgnored("2,2",true,"B");
  assert.deepEqual(review.phaseReviews,{});assert.deepEqual(review.configurationUnsafe,{});
  assert.notEqual(await reviewPolicySignature(cat,item,review),before);
  const copy=new CaptureReview("test",storage);
  assert.deepEqual([...copy.ignoredPawns],["1,1"]);assert.deepEqual([...copy.ignoredBlackPawns],["2,2"]);
  const unchanged=copy.export(),bad=JSON.parse(unchanged);bad.ignoredBlackPawns=["not-a-square"];
  assert.throws(()=>copy.import(JSON.stringify(bad)),/Black pawn/);assert.equal(copy.export(),unchanged);
  delete bad.ignoredBlackPawns;copy.import(JSON.stringify(bad));assert.equal(copy.ignoredBlackPawns.size,0);
});

test("all configurations retain their component-wide White and Black pawn identities",async()=>{
  for(const binding of componentLineBindings) {
    const catalogue=await createPhaseCatalogue(templates,binding),review=new CaptureReview(await reviewFingerprint(catalogue));
    const pieces=catalogue.geometry.pieces.map(([x,y,p])=>[x,y-32,p]);
    const pawn=pieces.find(p=>p[2]==="pawnsW"),black=pieces.find(p=>p[2]==="pawnsB");
    if(!pawn || !black)continue;
    review.setPawnIgnored(pawn.slice(0,2).join(),true);review.setPawnIgnored(black.slice(0,2).join(),true,"B");
    for(const config of catalogue.configurations) {
      const session=await ReviewSession.create(catalogue,config.representative),origins=trackWhitePawns(pieces,session.game.history);
      assert.ok(ignoredPawnSquares(origins,review.ignoredPawns).size,binding.id);
      const copy=new CaptureReview(review.fingerprint);copy.import(review.export());
      assert.deepEqual(copy.ignoredPawns,review.ignoredPawns);assert.deepEqual(copy.ignoredBlackPawns,review.ignoredBlackPawns);
    }
  }
});

test("merger turning and translated straight-through views share both colors, including unmarking",async()=>{
  for(const source of ["transitions/diagonal_merger_l.txt","transitions/diagonal_merger_r.txt"]) {
    const a=await createPhaseCatalogue(templates,componentLineBindings.find(b=>b.source===source));
    const b=await createThroughRouteCatalogue(templates,throughRouteBindings.find(b=>b.source===source));
    const rows=await Promise.all([a,b].map(async catalogue=>({catalogue,review:new CaptureReview(await reviewFingerprint(catalogue))})));
    for(const color of ["W","B"]) {
      const field=color==="W"?"ignoredPawns":"ignoredBlackPawns";
      const pawn=templates.find(t=>t.source===source).pieces.find(p=>p[2]===`pawns${color}`),id=pawn.slice(0,2).join();
      rows[0].review.setPawnIgnored(id,true,color);synchronizePawnMarks(rows);
      const local=pawn.slice(0,2).map((v,i)=>v-b.route.sourceOffset[i]).join();
      assert.ok(rows[1].review[field].has(local));
      rows[1].review.setPawnIgnored(local,false,color);
      synchronizePawnMarks(rows,{review:rows[1].review,identity:local,ignored:false,color});
      assert.ok(!rows[0].review[field].has(id));assert.ok(!rows[1].review[field].has(local));
    }
  }
});

test("the actual Approve & next handler retains both colors in the first moved-bishop configuration",async()=>{
  const code=await readFile(new URL("../../src/review/components/component-review-ui.js",import.meta.url),"utf8");
  const catalogue=await createPhaseCatalogue(templates,componentLineBindings[0]),fingerprint=await reviewFingerprint(catalogue);
  const review=new CaptureReview(fingerprint);review.beginCampaign(REVIEW_CAMPAIGN);
  const pawn=catalogue.geometry.pieces.find(p=>p[2]==="pawnsW"),identity=`${pawn[0]},${pawn[1]-32}`;
  review.setPawnIgnored(identity,true);
  const black=catalogue.geometry.pieces.find(p=>p[2]==="pawnsB"),blackIdentity=`${black[0]},${black[1]-32}`;
  review.setPawnIgnored(blackIdentity,true,"B");
  const elements=new Map(),$=id=>{if(!elements.has(id))elements.set(id,{value:"",replaceChildren(){}});return elements.get(id);};
  const scope={busy:false,author:null,catalogue,captureReview:review,reviewStorage:null,sharedReviews:new Map(),
    visitedReviews:new Map([[fingerprint,review]]),REVIEW_CAMPAIGN,ReviewSession,ReviewDecisions,reviewFingerprint,geometryFingerprint,
    CaptureReview:class {constructor(){assert.fail("Do not reload or replace the live marked component during navigation");}},
    hasUnsavedNotes:()=>false,saveDraft(){},getReviewCatalogue:async()=>catalogue,
    $,shareComponentPawnMarks:async()=>{},populateReviewCases(){},
    strategyCoverage:async()=>{},focus(){},refresh:async()=>{},refreshProgress:async()=>{},drafts:new Map()};
  Object.assign(scope,{analyzing:false,captureClasses:new Map(),configurationKey,nextUnreviewed,
    navigationEntries:[{id:componentLineBindings[0].id}],inventoryReview:async()=>review,showReviewProgress(){},
    phaseSignature:item=>reviewPolicySignature(scope.catalogue,item,scope.captureReview),
    session:await ReviewSession.create(catalogue,catalogue.configurations[0].representative)});
  vm.createContext(scope);
  for(const name of ["switchReview","approveCurrent","goToNextUnreviewed"])
    vm.runInContext(code.match(new RegExp(`^async function ${name}\\(.*?^\\}`,"ms"))[0],scope);
  vm.runInContext(code.match(/^\$\("strategy-approve-next"\)\.onclick = .*$/m)[0],scope);
  await $("strategy-approve-next").onclick();
  assert.equal(scope.captureReview,review);assert.ok(scope.captureReview.ignoredPawns.has(identity));
  assert.ok(scope.captureReview.ignoredBlackPawns.has(blackIdentity));
  assert.ok(review.phaseReviews[configurationKey(catalogue.cases.find(i=>i.id===catalogue.configurations[0].representative))]);
  assert.equal(scope.session.item.id,catalogue.configurations[1].representative);
  assert.equal(scope.busy,false);
});
