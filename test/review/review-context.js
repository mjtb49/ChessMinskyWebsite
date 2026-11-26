import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {additionalReviewEntries,instructionReviewArrangements,createAdditionalReviewCatalogue,snapshotReviewGeometry} from "../../src/review/components/additional-review.js";
import {registerGuardRays,externalGuard,guardAttacks,guardedMoves,configurationGuardContext} from "../../src/review/components/external-review-guards.js";
import {HORIZONTAL_CONNECTOR,connectorReviewBounds} from "../../src/review/components/connector-review-context.js";
import {blackThreats,classifyQueenCaptures,CaptureReview} from "../../src/review/components/capture-review.js";
import {analyzePawnChain} from "../../src/strategy/black/pawn-chain-review.js";
import {CapturePreview} from "../../src/review/components/capture-preview.js";
import {boardMove} from "../../src/chess/finite-review-board.js";
import {reviewPolicySignature} from "../../src/review/components/review-navigation.js";
import {ReviewSession} from "../../src/review/components/component-review.js";
import {RefutationAuthor,pack} from "../../src/review/components/refutation-author.js";
const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
const entries=additionalReviewEntries(templates),recipes=instructionReviewArrangements(templates);
const catalogue=source=>createAdditionalReviewCatalogue(templates,entries.find(e=>e.source===source),recipes);
const board=pieces=>new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));

test("guard definitions match source special rays and stop at real blockers",async()=>{
  for(const [source,rays] of Object.entries(registerGuardRays)) {
    const data=JSON.parse(await readFile(new URL(`../../data/components/${source}`,import.meta.url)));
    for(const [name,ray] of Object.entries(rays)) {
      assert.ok(data.flags.special[ray[2]>0?"southeast":"northwest"].includes(ray.slice(0,2).join()));
      const c=await catalogue(source),g=externalGuard(source,name,c.manifest.bounds),b=board(c.geometry.pieces.map(([x,y,p])=>[x,y-32,p]));
      const attacks=[...guardAttacks(g,b,c.manifest.bounds)];assert.ok(attacks.length);
      const last=attacks.at(-1).split(",").map(Number);assert.ok(b.has(last.join()));
      assert.equal(attacks.includes(last.map((v,i)=>v+g.direction[i]).join()),false);
      assert.equal(guardedMoves(g.from,"queensB",b,c.manifest.bounds,[g]).has(g.from.map((v,i)=>v+(i===0?1:0)).join()),false);
    }
  }
});

test("guard choices belong to arrangements, without Cartesian scenarios or shared mutations",async()=>{
  const source="state_blocks/jz.txt",c=await catalogue(source),r=new CaptureReview(c.annotationFingerprint);
  assert.equal(entries.filter(e=>e.source===source).length,1);assert.equal(c.cases.length,8);
  const [a,b]=c.cases,ka=a.configurationId,kb=b.configurationId;
  r.ignoredPawns.add("1,1");r.marks.set("2,2","unsafe");
  r.configurationUnsafe[ka]=["3,3"];r.configurationUnsafe[kb]=["4,4"];
  const original=await reviewPolicySignature(c,a,r),other=await reviewPolicySignature(c,b,r);
  r.phaseReviews[ka]=original;r.phaseReviews[kb]=other;
  r.setConfigurationGuard(ka,"JA");
  assert.equal(r.phaseReviews[ka],undefined);assert.equal(r.configurationUnsafe[ka],undefined);
  assert.equal(r.phaseReviews[kb],other);assert.deepEqual(r.configurationUnsafe[kb],["4,4"]);
  assert.notEqual(await reviewPolicySignature(c,a,r),original);assert.equal(await reviewPolicySignature(c,b,r),other);
  assert.equal(configurationGuardContext(c,a,r).externalGuards[0].name,"JA");
  assert.equal(configurationGuardContext(c,b,r).externalGuards.length,0);
  r.setConfigurationGuard(kb,"JB");
  assert.equal(configurationGuardContext(c,a,r).externalGuards[0].name,"JA");
  assert.equal(configurationGuardContext(c,b,r).externalGuards[0].name,"JB");
  assert.equal(configurationGuardContext(c,"unknown",r).externalGuards.length,0);
  assert.equal(c.externalGuards,undefined,"Cached catalogue is not mutated by a selected guard");
  const restored=new CaptureReview(c.annotationFingerprint);restored.import(r.export());
  assert.deepEqual(restored.configurationGuards,r.configurationGuards);
  assert.equal(restored.marks.get("2,2"),"unsafe");assert.ok(restored.ignoredPawns.has("1,1"));
  restored.setPawnIgnored("5,5",true);assert.equal(restored.configurationGuards[ka],"JA");
  restored.setConfigurationGuard(ka,"");assert.equal(configurationGuardContext(c,a,restored).externalGuards.length,0);
  const saved=restored.export(),invalid=JSON.parse(saved);invalid.configurationGuards[ka]="JA+JB";
  assert.throws(()=>restored.import(JSON.stringify(invalid)),/guard choices/);assert.equal(restored.export(),saved);
});

test("S settings do not duplicate a register queen on X",async()=>{
  const c=await catalogue("state_blocks/black_input_gate.txt"),r=new CaptureReview(c.annotationFingerprint);
  assert.equal(c.cases.length,8);
  const x=registerGuardRays[c.componentSource].S.slice(0,2);
  assert.deepEqual(x,[35,48],"The redesigned X is the source of the S ray");
  for(const item of c.cases) {
    r.setConfigurationGuard(item.configurationId,"S");
    const guards=configurationGuardContext(c,item,r).externalGuards;
    const localQueens=item.setup.filter(([,p])=>p==="queensB");
    assert.equal(guards.length,localQueens.length ? 0 : 1);
    for(const [square] of localQueens) assert.equal(square,x.join(),"Every local register queen occupies the redesigned X, not its old square");
    if(guards.length) assert.match(guards[0].assumption,/does not assert continuous guarding/);
  }
});

test("external guard can capture the sacrificed queen with a replayable conditional certificate",()=>{
  const bounds={minX:0,minY:0,maxX:5,maxY:5},g={name:"test",from:[-1,5],direction:[1,-1],assumption:"Clear external approach"};
  const pieces=[[5,5,"queensW"],[2,2,"pawnsB"]];
  const classes=classifyQueenCaptures(pieces,bounds,[5,5],blackThreats(pieces,bounds),new Set(),{externalGuards:[g]});
  const capture=classes.get("2,2").captures.find(c=>c.externalGuard);
  assert.equal(capture.safe,true);
  const preview=new CapturePreview(pieces,bounds,[5,5],[2,2],capture);preview.next();
  assert.equal(preview.board.get("2,2"),"queensB");assert.equal(preview.board.has("-1,5"),false);
  assert.match(preview.current.text,/off-screen.*test/);
  assert.equal(classes.get("3,1")?.captures.some(c=>c.externalGuard)??false,false,"Existing pawn blocks external attacks further along the diagonal");
});

test("external queen can recapture a released pawn, is consumed, and preview checks its arrival",()=>{
  const bounds={minX:0,minY:0,maxX:6,maxY:6},g={name:"test",from:[-1,5],direction:[1,-1],assumption:"Clear external approach"};
  const pieces=[[1,1,"queensW"],[2,2,"pawnsB"],[2,1,"pawnsW"]];
  const before=board([...pieces,[...g.from,"queensB"]]),after=boardMove(before,[2,2],[1,1]).board;
  const chain=analyzePawnChain(before,after,bounds,new Set(),{externalGuards:[g],allowWaiting:false});
  assert.equal(chain.status,"contained");assert.equal(chain.moves.length,2);assert.equal(chain.moves[1].externalGuard,"test");
  const preview=new CapturePreview(pieces,bounds,[1,1],[1,1],{safe:true,from:[2,2],chain,externalGuards:[g]});
  while(preview.choices.length) preview.next();
  assert.equal(preview.board.has(g.from.join()),false);assert.equal(preview.board.get("2,2"),"queensB");
  assert.equal([...preview.board.values()].filter(p=>p==="queensB").length,1);
});

test("manual tree recorder never turns an off-screen boundary marker into a legal move",async()=>{
  const c=await catalogue("state_blocks/jz.txt"),s=await ReviewSession.create(c,c.cases[0].id);
  const tree={id:"external",caseId:s.item.id,target:[1,1],capturer:[2,2],start:{...pack(s.game),turn:"B"},nodes:[{parent:null,move:null,status:"open",notes:""}]};
  const author=new RefutationAuthor(s.game.store,tree);
  const recorded=await author.recordPawnStrategy({moves:[{externalGuard:"JA",from:[-1,70],to:[27,42],piece:"queensB",captured:"pawnsW"}]},"conditional");
  assert.equal(recorded.tree.nodes.length,1);assert.equal(recorded.tree.nodes[0].status,"open");
  assert.match(recorded.tree.nodes[0].notes,/actual queen/);
});

test("horizontal connector shows just its standalone geometry at the original coordinates",async()=>{
  const c=await catalogue(HORIZONTAL_CONNECTOR),strip=templates.find(t=>t.source===HORIZONTAL_CONNECTOR);
  assert.equal(c.cases.length,1);
  assert.deepEqual(c.sequenceBounds,connectorReviewBounds(templates));
  const pieces=snapshotReviewGeometry(c,c.cases[0]).pieces.map(([x,y,p])=>[x,y-32,p]);
  assert.deepEqual(pieces.filter(p=>p[2]!=="queensW"),strip.pieces);
  assert.deepEqual(c.cases[0].setup,[]);
});
