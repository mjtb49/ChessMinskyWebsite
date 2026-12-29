import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {MachineStrategy,ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {reviewFingerprint} from "../../../src/review/components/review-configurations.js";
import {reviewPolicySignature} from "../../../src/review/components/review-navigation.js";
import {presetStore} from "../../helpers/march-replay.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
const original=JSON.parse(await readFile(new URL("../../../src/data/positions/four-state-machine/manifest.json",import.meta.url)));
const reviews=await readFile(new URL("../../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
const directions=[[0,1],[0,-1],[-1,1],[1,1],[-1,-1],[1,-1]];
const pipeSource=dx=>dx?"transitions/diagonal_pipe_quantum.txt":"misc/pipe_quantum.txt";
const at=p=>({minX:p[0],maxX:p[0],minY:p[1],maxY:p[1]});

test("the overlay covers consecutive pipe windows up to both joins in either storage direction",async()=>{
  const overlay=JSON.parse(await readFile(new URL("../../../src/data/reviews/capture-redesign-overlay.json",import.meta.url)));
  const game=new SparseGame(await presetStore("four-state-machine")),strategy=new MachineStrategy(game.store,reviews,overlay);
  for(const [x,y,dx,length] of [[132,111,1,153],[659,112,-1,132],[264,109,1,88],[747,110,-1,177]]) {
    const end=x+dx*(length-1),green=new Map();
    const field={minX:Math.min(x,end),maxX:Math.max(x,end),minY:y,maxY:y+length-1};
    for(const placement of await strategy.placements(field)) {
      const result=await strategy.analyze(game,placement,{overlay:true});
      for(const [k,v] of result?.green??[])green.set(k,v);
    }
    for(let i=0;i<length;i++) {
      const to=[x+dx*i,y+i],from=[to[0]-dx,to[1]+1];
      assert.deepEqual(green.get(to.join())?.captures[0].worldFrom,from,`Missing overlay capture at ${to}`);
      assert.deepEqual((await strategy.at(game,to))?.captures[0].worldFrom,from,`Missing live capture at ${to}`);
    }
  }
});

test("a reused approval needs the reviewed capturer and room for the state queen",async()=>{
  const game=new SparseGame(await presetStore("four-state-machine")),strategy=new MachineStrategy(game.store,reviews);
  for(const to of [[133,112],[284,263],[286,265]]) {
    const from=[to[0]-1,to[1]+1],square=await strategy.at(game,to);
    const overlay=async()=>(await strategy.analyze(game,square.context.placement,{overlay:true}))?.green.has(to.join())??false;
    assert.deepEqual(square.captures[0].worldFrom,from);
    assert.ok(await overlay());
    // Both the repeated pipe and the signed receiver can reuse a reference
    // configuration after a pawn moves. Its original capture may be gone.
    for(const [at,piece] of [[to,"pawnsW"],[from,"queensB"]]) {
      game.dynamic.set(at.join(),piece);
      assert.equal(await overlay(),false,`Unexpected overlay at ${to} after placing ${piece}`);
      assert.equal(await strategy.at(game,to),null);
      game.dynamic.delete(at.join());
      assert.ok(await overlay());
    }
  }
});

test("the overlay and playable certificate agree at both ends of diagonal joins",async()=>{
  const overlay=JSON.parse(await readFile(new URL("../../../src/data/reviews/capture-redesign-overlay.json",import.meta.url)));
  for(const [preset,joins] of [
    ["four-state-machine",[
      [[131,112],[132,111]],[[660,113],[659,112]], // NE and NW entrances
      [[394,155],[395,154]],[[483,244],[484,243]], // pipe and crossing into crossing
      [[440,287],[441,286]],[[284,265],[285,264]], // crossing and pipe into turn
    ]],
    ["small-black-io",[[[88,128],[87,127]],[[87,129],[86,128]]]], // one free pipe square
  ]) {
    const game=new SparseGame(await presetStore(preset)),strategy=new MachineStrategy(game.store,reviews,overlay);
    for(const [from,to] of joins) {
      const square=await strategy.at(game,to);
      assert.deepEqual(square?.captures[0].worldFrom,from,String(to));
      const {placement}=square.context;
      assert.ok(!placement.repeat,"A signed component owns the join");
      const result=await strategy.analyze(game,placement,{overlay:true});
      assert.deepEqual(result.green.get(to.join())?.captures[0].worldFrom,from);
      const preview=strategy.preview(square);
      for(const node of preview.nodes)preview.goTo(node.id);
    }
    const [from,to]=joins[0];
    game.dynamic.set(to.join(),"pawnsW");
    assert.equal(await strategy.at(game,to),null,"A different White occupant is not a sacrifice");
    game.dynamic.delete(to.join());
    game.removed.add(from.join());
    assert.equal(await strategy.at(game,to),null,"Cached classifications cannot supply a missing pawn");
  }
});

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
