import assert from "node:assert/strict";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {registerThreats} from "../../../tools/march/fixtures/register-threats.js";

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
