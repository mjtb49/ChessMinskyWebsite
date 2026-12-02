import assert from "node:assert/strict";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {registerThreats} from "../../../tools/march/fixtures/register-threats.js";
import {registerCandidates} from "../../../tools/march/fixtures/march-counterplay.js";

test("a capture or interposition can offer a register along the file it vacates", async () => {
  const from = [0,0], travellers = [[0,-3],[2,2],[4,2]];
  const manifest = {chunks:{},chunkSize:16,lines:[],registerRays:{R:[]},markers:{registerQueens:[from]}};
  const game = new SparseGame(new PositionStore(manifest, [], ""));
  game.turn = "B";
  game.dynamic.set(from.join(),"queensB");
  for (const at of travellers) game.dynamic.set(at.join(),"queensW");
  game.dynamic.set("0,4","pawnsW");
  const before = game.snapshot();
  const moves = await registerCandidates(game,[],0,{from:[-2,2],to:[2,2]},travellers);
  const take = moves.find(move => move.to.join()==="0,4");
  const block = moves.find(move => move.to.join()==="0,2");
  assert.equal(take.captured,"pawnsW");
  assert.deepEqual(take.offeredTo,travellers.slice(0,2));
  assert.equal(block.interposition,true);
  assert.deepEqual(block.offeredTo,travellers.slice(0,2));
  assert.deepEqual(game.snapshot(),before);
  // The farther traveller supplies the station geometrically, but her
  // own ray is blocked. Only the newly uncovered traveller reaches it.
  game.dynamic.set("1,2","rooksW");
  const quiet = (await registerCandidates(game,[],0,null,travellers))
    .find(move => move.to.join()==="0,2");
  assert.deepEqual(quiet.offeredTo,travellers.slice(0,1));
});

test("a register fork sees through its vacated square and stops at the nearer victim", async () => {
  const bounds = {minX:-20, maxX:20, minY:-20, maxY:20};
  const store = new PositionStore({bounds,chunkSize:16,chunks:{},lines:[]}, [], "");
  const game = new SparseGame(store);
  const from = [0,0], targets = [
    {at:[2,2],piece:"queensW"}, {at:[4,2],piece:"rooksW"}, {at:[0,-5],piece:"pawnsW"},
  ];
  game.dynamic.set(from.join(),"queensB");
  game.turn="B";
  for (const {at,piece} of targets) game.dynamic.set(at.join(),piece);
  const baseline = game.snapshot();
  for (const collinear of [false,true]) {
    const stations = await registerThreats(game,[from],targets,{collinear});
    const fork = stations.find(m=>m.to.join()==="0,2");
    assert.deepEqual(fork.threats, [targets[0],targets[2]]);
    for (const m of stations) {
      const after = new SparseGame(store);
      after.restore(baseline);
      assert.ok((await after.move(from,m.to)).ok);
      const visible = new Set((await after.slidingRayLimits(m.to,"queensB"))
        .filter(ray=>ray.capture).map(ray=>ray.blockerSquare.join()));
      assert.deepEqual(m.threats,targets.filter(t=>visible.has(t.at.join())));
    }
  }
  assert.deepEqual(game.snapshot(),baseline);
});
