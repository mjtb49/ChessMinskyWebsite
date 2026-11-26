import assert from "node:assert/strict";
import test from "node:test";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {ProgrammedPlay} from "../../src/playback/programmed-play.js";
import {WhiteStrategy} from "../../src/strategy/white/white-strategy.js";
import {assembledPosition} from "../../tools/audits/verify-assembled-deviations.js";
import {replayJzdecMarch} from "../helpers/jzdec-march-replay.js";

async function view(t,game){
  const playback=await MachinePlayback.attach(game);
  const white=new WhiteStrategy(game.store);
  t.after(()=>white.dispose());
  return new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,whiteFor:()=>white});
}

test("the kingless JZDEC viewer explains Black's register wait after all three registers approach the wall",async t=>{
  const game=await replayJzdecMarch(29);
  const prefix=game.history.map(move=>[move.from,move.to]);
  const approach=[
    [[1182,-1367],[216,-401]],[[203,-413],[204,-413]],
    [[-242,-1368],[1183,-1368]],[[203,-414],[203,-413]],
    [[1183,-1368],[217,-402]],[[204,-413],[204,-414]],
    [[-323,-1369],[1184,-1369]],[[204,-414],[205,-415]],
    [[1184,-1369],[218,-403]],[[205,-415],[204,-414]],
  ];
  game.reset();
  const controller=await view(t,game);
  for(const [from,to] of [...prefix,...approach]){
    const result=await controller.move(from,to);
    assert.ok(result.ok,result.message);
  }
  assert.equal(game.history.length,39);
  assert.equal(controller.evaluate().firstDeviator,"B");
  const wait=await controller.refresh();
  assert.deepEqual([wait.kind,wait.piece,wait.from,wait.to],["dummy","queensB",[218,-403],[1184,-1369]]);
  assert.match(wait.reason,/Black has no (?:living |surviving )?king|no (?:living |surviving )?Black king/i);
  assert.ok((await controller.move()).ok);
  assert.equal(controller.isDummyMove(game.history.at(-1)),true);
});

for(const id of ["four-state-machine","four-state-machine-fifty"]){
  test(`${id} shuttles the HALT king after Black's physical register deviation`,async t=>{
    const game=await assembledPosition(id),controller=await view(t,game);
    assert.ok((await controller.move([-94,-2285],[-97,-2288])).ok);
    assert.equal((await controller.refresh()).kind,"response");
    assert.ok((await controller.move()).ok);
    const wait=await controller.refresh();
    assert.deepEqual([wait.kind,wait.piece,wait.from,wait.to],["dummy","kingsB",[25,19],[25,18]]);
    assert.ok((await controller.move()).ok);
    assert.equal(await game.pieceAt(25,18),"kingsB");
  });
}
