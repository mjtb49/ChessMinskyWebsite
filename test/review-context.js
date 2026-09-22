import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {additionalReviewEntries,instructionReviewArrangements,createAdditionalReviewCatalogue,snapshotReviewGeometry} from "../dist/additional-review.js";
import {registerGuardRays,externalGuard,guardAttacks,guardedMoves,configurationGuardContext} from "../dist/external-review-guards.js";
import {HORIZONTAL_CONNECTOR,connectorReviewContexts} from "../dist/connector-review-context.js";
import {blackThreats,classifyQueenCaptures,CaptureReview} from "../dist/capture-review.js";
import {analyzePawnChain} from "../dist/pawn-chain-review.js";
import {CapturePreview} from "../dist/capture-preview.js";
import {boardMove} from "../dist/finite-review-board.js";
import {reviewPolicySignature} from "../dist/review-navigation.js";
import {ReviewSession} from "../dist/component-review.js";
import {RefutationAuthor,pack} from "../dist/refutation-author.js";
const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
const entries=additionalReviewEntries(templates),recipes=instructionReviewArrangements(templates);
const catalogue=source=>createAdditionalReviewCatalogue(templates,entries.find(e=>e.source===source),recipes);
const board=pieces=>new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));

test("guard definitions match source special rays and stop at real blockers",async()=>{
  for(const [source,rays] of Object.entries(registerGuardRays)) {
    const data=JSON.parse(await readFile(new URL(`../data/components/${source}`,import.meta.url)));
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
  const source="State Blocks/JZ.txt",c=await catalogue(source),r=new CaptureReview(c.annotationFingerprint);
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
  const c=await catalogue("State Blocks/Black input gate.txt"),r=new CaptureReview(c.annotationFingerprint);
  assert.equal(c.cases.length,8);
  for(const item of c.cases) {
    r.setConfigurationGuard(item.configurationId,"S");
    const guards=configurationGuardContext(c,item,r).externalGuards;
    assert.equal(guards.length,item.setup.some(([,p])=>p==="queensB") ? 0 : 1);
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
  const c=await catalogue("State Blocks/JZ.txt"),s=await ReviewSession.create(c,c.cases[0].id);
  const tree={id:"external",caseId:s.item.id,target:[1,1],capturer:[2,2],start:{...pack(s.game),turn:"B"},nodes:[{parent:null,move:null,status:"open",notes:""}]};
  const author=new RefutationAuthor(s.game.store,tree);
  const recorded=await author.recordPawnStrategy({moves:[{externalGuard:"JA",from:[-1,70],to:[27,42],piece:"queensB",captured:"pawnsW"}]},"conditional");
  assert.equal(recorded.tree.nodes.length,1);assert.equal(recorded.tree.nodes[0].status,"open");
  assert.match(recorded.tree.nodes[0].notes,/actual queen/);
});

test("horizontal connector shows both real adjoining contexts without moving stored square coordinates",async()=>{
  const c=await catalogue(HORIZONTAL_CONNECTOR),contexts=connectorReviewContexts(templates);
  assert.equal(c.cases.length,4);assert.equal(contexts.recipes.length,4);
  assert.deepEqual(c.captureBounds,{minX:0,maxX:43,minY:62,maxY:70});
  for(const item of c.cases) {
    const b=board(snapshotReviewGeometry(c,item).pieces.map(([x,y,p])=>[x,y-32,p]));
    assert.equal(b.get("0,70"),"pawnsB");assert.equal(b.get("43,69"),"bishopsB");
    assert.ok([...b.keys()].some(k=>+k.split(",")[0]<0));assert.ok([...b.keys()].some(k=>+k.split(",")[0]>43));
  }
  const first=c.cases.find(i=>i.title.includes("First")),second=c.cases.find(i=>i.title.includes("Second"));
  assert.notEqual(first.configurationId,second.configurationId);
  const parts=JSON.parse(await readFile(new URL("../dist/data/positions/small-white-io/manifest.json",import.meta.url))).overview.components;
  const connectors=parts.filter(p=>templates[p[0]].source===HORIZONTAL_CONNECTOR);
  for(const [i,item] of [first,second].entries()) {
    const origin=connectors[i].slice(1,3),actual=new Map();
    for(const [t,x,y] of parts) for(const [px,py,p] of templates[t].pieces) {
      const at=[x+px-origin[0],y+py-origin[1]];
      if(at[0]>=-8&&at[0]<=51&&at[1]>=54&&at[1]<=78) actual.set(at.join(),p);
    }
    for(const [k,p] of item.setup) assert.equal(actual.get(k),p,`${item.title}: ${k}`);
  }
});
