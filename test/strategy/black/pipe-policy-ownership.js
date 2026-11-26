import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {MachineStrategy,ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {reviewFingerprint} from "../../../src/review/components/review-configurations.js";
import {reviewPolicySignature} from "../../../src/review/components/review-navigation.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
const original=JSON.parse(await readFile(new URL("../../../src/data/positions/four-state-machine/manifest.json",import.meta.url)));
const reviews=await readFile(new URL("../../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
const directions=[[0,1],[0,-1],[-1,1],[1,1],[-1,-1],[1,-1]];
const pipeSource=dx=>dx?"transitions/diagonal_pipe_quantum.txt":"misc/pipe_quantum.txt";
const at=p=>({minX:p[0],maxX:p[0],minY:p[1],maxY:p[1]});

function fixture(direction,component,origin,center=[0,0],full=true) {
  const [dx,dy]=direction,library=[...(full?templates:templates.filter(t=>t.source===pipeSource(dx))),component];
  const id=library.findIndex(t=>t.source===pipeSource(dx));
  const chunk=origin.map(v=>Math.floor(v/original.chunkSize)).join();
  const part=[0,library.length-1,...origin],chunks={[chunk]:[part]};
  const manifest={...original,lines:[[id,center[0]-dx*2000,center[1]-dy*2000,dx,dy,1_000_000_000,0,0]],
    chunks:{[chunk]:{file:"in-memory"}},states:[],stateEntries:[],registerRays:{},
    overview:{components:[[part[1],...origin]],walls:[]},fiftyMoveRule:false,
    maxComponentWidth:Math.max(original.maxComponentWidth,component.width),
    maxComponentHeight:Math.max(original.maxComponentHeight,component.height),
    markers:{whiteQueenStart:[-5000,5000],registerQueens:[]},kings:{white:[],black:[]}};
  const game=new SparseGame(new PositionStore(manifest,library,"",chunks));
  const strategy=new MachineStrategy(game.store,full?reviews:'{"format":"minsky-component-review-bundle/v1","reviews":[]}');
  const opponent=new ReviewedBlackOpponent(strategy);
  return {game,strategy,opponent,part};
}

for(const direction of directions)test(`pipe ${direction} respects every component's full rectangle across chunk boundaries`,async()=>{
  for(const component of templates.filter(t=>!t.source.endsWith("pipe_quantum.txt"))) {
    const origin=[-1,-1],points=[[0,0],[component.width-1,0],[0,component.height-1],
      [component.width-1,component.height-1],[Math.floor(component.width/2),Math.floor(component.height/2)]];
    for(const local of points) {
      const point=local.map((v,i)=>v+origin[i]);
      const {strategy}=fixture(direction,component,origin,point,false);
      const placements=await strategy.placements(at(point));
      assert.ok(placements.every(p=>!p.repeat),`${component.source} at ${point} inherits a generic pipe policy`);
      const outside=point.map((v,i)=>v-direction[i]*1000);
      assert.ok((await strategy.placements(at(outside))).some(p=>p.repeat),
        `${component.source}: the adjacent pipe must remain available`);
    }
  }
});

for(const direction of directions)test(`pipe ${direction} pawn annotations cannot mark a component pawn, even after it moves`,async()=>{
  const component={source:"test/unreviewed pawn",width:4,height:4,pieces:[[1,1,"pawnsW"]]};
  const {game,strategy}=fixture(direction,component,[-1,0]);
  // Exercise saved annotations even though the current pipe reviews need none.
  for(const entry of strategy.entriesFor(pipeSource(direction[0]))) {
    const cat=await strategy.catalogue(entry),review=strategy.reviews.get(await reviewFingerprint(cat));
    if(review)for(const [x,y,p] of cat.geometry.pieces)if(p==="pawnsW")review.ignoredPawns.add(`${x},${y-32}`);
  }
  const outside=[direction[0]*10,direction[1]*10+(direction[0]?1:0)];
  assert.equal(await strategy.isIgnorablePawn(game,outside),true,"A marked real pipe pawn remains ignorable");
  assert.equal(await strategy.isIgnorablePawn(game,[0,1]),false);
  assert.equal((await game.move([0,1],[0,2])).ok,true);
  assert.equal(await strategy.isIgnorablePawn(game,[0,2]),false,"Moving cannot grant another review's pawn identity");
});

test("a pipe chain cannot fall back to a generic response inside an unreviewed component",async()=>{
  const component={source:"single_pieces/unreviewed_receiver.txt",width:5,height:6,pieces:[
    [0,0,"pawnsW"],[1,1,"pawnsW"],[1,2,"pawnsB"],
    [2,2,"pawnsW"],[2,3,"pawnsB"],[3,3,"pawnsW"],[3,4,"pawnsB"]]};
  const {game,opponent}=fixture([1,1],component,[0,0]);
  const baseline=new SparseGame(game.store);baseline.restore(structuredClone(game.snapshot()));
  assert.equal((await game.move([0,0],[0,1])).ok,true);
  const handoff={from:[0,0],to:[0,1],direction:[1,1],
    required:[[1,1,"pawnsW"],[1,2,"pawnsB"],[2,2,"pawnsW"],[2,3,"pawnsB"]]};
  const before=game.snapshot();
  const reply=await opponent.continuePipe(game,{context:{world:p=>p.slice(0,2)},baseline,flowIndex:0},{handoff},null,()=>true);
  assert.equal(reply.ok,false);
  assert.match(reply.reason,/reviewed receiving-component response/);
  assert.deepEqual(game.snapshot(),before);
});

test("an active pipe certificate cannot mark another component's pawn as a harmless pass",async()=>{
  const component={source:"test/quantum-shaped owner",width:1,height:3,pieces:[[0,1,"pawnsW"],[0,2,"pawnsB"]]};
  const {game,strategy,opponent}=fixture([1,1],component,[10,10]);
  game.store.manifest.markers.whiteQueenStart=[-1,-1];game.dynamic.set("-1,-1","queensW");
  assert.equal((await game.move([-1,-1],[9,9])).ok,true);
  const placement=(await strategy.placements(at([9,9]))).find(p=>p.repeat?.[0]===1);
  let context=await strategy.context(game,placement);assert.ok(context);
  for(const p of [[10,11],[8,9]])context.review.ignoredPawns.add(context.local(p).join());
  for(const cfg of context.cat.configurations) {
    const item=context.cat.cases.find(v=>v.id===cfg.representative);
    context.review.phaseReviews[cfg.id]=await reviewPolicySignature(context.cat,item,context.review);
  }
  context=await strategy.context(game,placement,()=>true,{capturePolicy:true});assert.ok(context);
  assert.equal(context.ignoredWorld.has("10,11"),false);
  assert.equal(context.ignoredWorld.has("8,9"),true,"Keep genuine pipe pawn identities");
  assert.equal((await game.move([8,10],[9,9])).ok,true);
  opponent.certificates.push({index:1,move:game.history[1],context});
  game.dynamic.set("9,12","pawnsB");
  assert.equal((await game.move([10,11],[9,12])).ok,true);
  assert.equal(await strategy.isIgnorablePawn(game,[9,12]),false);
  assert.equal(await opponent.harmlessWhiteMove(game),false);
});
