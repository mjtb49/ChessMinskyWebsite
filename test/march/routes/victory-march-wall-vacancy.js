import assert from "node:assert/strict";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {chooseMarchHole,chooseMarchHoles,marchWallSector} from "../../../src/march/routes/victory-march-route.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {replayJzdecMarch} from "../../helpers/march-replay.js";

function nativeGaps(game,march) {
  const [,id,x,y]=march.part,t=game.store.templates[id];
  return [...game.removed].filter(cell=>{
    if(game.dynamic.has(cell))return false;
    const [u,v]=cell.split(",").map(Number);
    return marchWallSector(t,[u-x,v-y])===march.sector;
  });
}

test("the JZDEC side release carries one vacancy through the bottom cap to the floor",async()=>{
  const game=await replayJzdecMarch(110),march=await victoryMarchState(game),strategy=new WhiteStrategy(game.store);
  let gap=[208,-1297];
  try{
    assert.deepEqual(nativeGaps(game,march),[gap.join()]);
    for(let white=1;white<=40;white++){
      const black=game.history.at(-1),move=await strategy.propose(game);
      assert.ok(move.ok,move.reason);
      if(white===1)assert.deepEqual([move.from,move.to],[[207,-1298],gap]);
      assert.deepEqual(move.to,gap);
      assert.ok((await strategy.play(game,move)).ok);
      if(move.marchStage==="open-wall"){
        assert.deepEqual(move.from,[189,-1302]);
        assert.deepEqual(nativeGaps(game,march),[]);
        return;
      }
      assert.equal(move.marchStage,"shift-vacancy");
      gap=move.from;
      assert.deepEqual(nativeGaps(game,march),[gap.join()]);
      assert.ok((await game.move(black.to,black.from)).ok);
    }
    assert.fail("The floor must open within the 40-move vacancy budget");
  }finally{strategy.dispose();}
});

test("the JZDEC vacancy search skips disconnected bands and keeps the reachable floor in a mixed list",async()=>{
  const game=await replayJzdecMarch(110),march=await victoryMarchState(game);
  const remote=[[178,-1318],[35,-1350],[123,-1350]];
  for(const at of remote)assert.equal(await game.pieceAt(...at),"pawnsW");
  let visits=0;
  const options={localGate:[...march.part,"interior-6"],accept:()=>true,checkpoint:async()=>{visits++;}};
  assert.equal(await chooseMarchHoles(game,march,remote,options),null);
  assert.equal(visits,0);
  const route=await chooseMarchHoles(game,march,[...remote,[189,-1302]],options);
  assert.deepEqual([route.move.from,route.move.to],[[207,-1298],[208,-1297]]);
});

test("a projected vacancy belongs to its own band even before its shuffle is added to history",async()=>{
  const game=await replayJzdecMarch(110),march=await victoryMarchState(game),after=new SparseGame(game.store);
  const floor=[189,-1302],options={localGate:[...march.part,"interior-6"],accept:()=>true};
  after.restore(game.snapshot());
  after.history=game.history.slice();
  after.applySparseMove([207,-1298],[208,-1297],"queensW",null);
  const route=await chooseMarchHole(after,march,floor,options);
  assert.deepEqual(route.move.to,[207,-1298]);
  assert.deepEqual(nativeGaps(after,march),["207,-1298"]);
  assert.deepEqual(nativeGaps(game,march),["208,-1297"]);
  // There are empty native cells in previously activated placements too.
  assert.ok(march.activations.slice(0,-1).some(wall=>nativeGaps(after,wall).length));
  // If every safe shuffle into the native gap is ruled out, the boundary
  // square can still serve as a starting point within the same budget.
  const fallback=await chooseMarchHole(after,march,floor,{...options,
    accept:move=>move.to.join()==="209,-1297"});
  assert.equal(fallback.stage,"shift-vacancy");
  assert.deepEqual(fallback.move.to,[209,-1297]);
});
