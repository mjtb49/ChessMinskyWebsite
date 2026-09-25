import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {MachineStrategy,ReviewedBlackOpponent} from "../dist/machine-strategy.js";
import {createCustomPosition} from "../dist/custom-position.js";
import {PositionStore} from "../dist/position-store.js";
import {SparseGame} from "../dist/game.js";
import {MachinePlayback} from "../dist/machine-line.js";
import {machineSnapshot} from "../dist/abstract-machine.js";
import {CaptureReview} from "../dist/capture-review.js";
import {reviewFingerprint} from "../dist/review-configurations.js";
import {reviewInventory} from "../dist/review-navigation.js";

const raw=await readFile(new URL("../dist/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
const pieces=JSON.parse(await readFile(new URL("../dist/data/builder-pieces.json",import.meta.url)));
const empty=JSON.stringify({format:"minsky-component-review-bundle/v1",reviews:[]});
const clone=game=>{const g=new SparseGame(game.store);g.restore(structuredClone(game.snapshot()));g.history=[...game.history];return g;};
const at=p=>({minX:p[0],maxX:p[0],minY:p[1],maxY:p[1]});

test("human export is preserved and changed component arrangements require fresh review",async()=>{
  assert.equal(createHash("sha256").update(raw.replace(/\r\n/g,"\n")).digest("hex"),"f8b4e1d848a9a085bfcd341fc53a5a873e8dfea3af86baf2a2d8287bb2b5c1aa");
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
  const strategy=new MachineStrategy({templates},raw);
  const report=await reviewInventory(strategy.entries,id=>strategy.catalogue(strategy.entries.find(e=>e.id===id)),
    async cat=>strategy.reviews.get(await reviewFingerprint(cat))??new CaptureReview(await reviewFingerprint(cat)));
  assert.equal(report.total,141);assert.equal(report.approved,126);assert.equal(report.pending,15);assert.deepEqual(report.blocked,[]);
  const pendingBySource={};
  for(const item of report.queue.filter(item=>!item.approved)) {
    const source=item.catalogue.componentSource;
    pendingBySource[source]=(pendingBySource[source]??0)+1;
  }
  assert.deepEqual(pendingBySource,{
    "Transitions/50-Move-Rule Gate .txt":5,
    "Transitions/50-Move-Rule Gate-START.txt":4,
    "Transitions/Transition Entrance-R with White Input.txt":3,
    "Transitions/Transition Entrance-L with White Input.txt":3,
  });
});

async function fixture(value,name) {
  const definition=JSON.parse(await readFile(new URL("../data/machines/Simple JZDEC.json",import.meta.url)));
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
    const placement=(await strategy.placements(at(target))).find(p=>p.source==="State Blocks/JZ.txt");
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
    const placement=(await strategy.placements(at(target))).find(p=>p.source==="State Blocks/JZ.txt");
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
}
