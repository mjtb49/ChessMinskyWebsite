import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {loadMarchGateWitness} from "../../../src/review/march/captures/march-gate-witness.js";
import {readMarchReplay} from "../../../src/review/march/march-physical-replay.js";
import {captureBranchBoard,injectRegisterCapture} from "../../../src/review/march/captures/march-capture-branch.js";
import {gateCapturePoints} from "../../../src/review/march/captures/march-gate-captures.js";
import {safeSoloLanding} from "../../../src/march/victory-march-escort.js";
import {marchExchangeState} from "../../../src/march/victory-march.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";

test("both stock Small JZDEC gate replays expose their own register capture points and physical continuations",async t=>{
  t.mock.method(globalThis,"fetch",async url=>new Response(await readFile(new URL(url))));
  const library=await loadMarchGateWitness(),messages=[];
  globalThis.self={postMessage:value=>messages.push(structuredClone(value))};
  try{
    await import("../../../src/review/march/captures/march-capture-worker.js");
    for(const [i,record] of library.games.entries()){
      const position=library.positions[record.position];
      await self.onmessage({data:{position,record}});
      const inventory=messages.pop();assert.equal(inventory.error,undefined);
      const points=inventory.points.filter(p=>!p.chain);
      assert.deepEqual([points.length,points[0].ply,points.at(-1).ply],i?[101,31,257]:[72,11,165]);
      assert.equal(inventory.points.length,points.length+1);
      const point=points.at(-1);
      await self.onmessage({data:{position,record,point}});
      const {error,branch}=messages.pop();assert.equal(error,undefined);
      assert.ok(branch.synthetic);
      const prepared=await library.preparedReplay(branch);
      const replay=prepared.replay??await readMarchReplay(prepared.store,position,branch);
      const take=replay.moves[point.ply];
      assert.equal(take.syntheticRegister,0);assert.equal(take.captured,"queensW");
      assert.deepEqual(take.to,replay.moves[point.ply-1].to);
      assert.equal(replay.positions[0].dynamic.size,i?0:2);
      assert.equal(replay.positions[point.ply+1].dynamic.get(take.to.join()),"queensB");
      assert.equal(replay.moves.length,record.prefix+branch.moves.length);
    }
  }finally{delete globalThis.self;}
});

test("after three interceptors the gate stays playable against a register that holds or vacates the breach",async t=>{
  t.mock.method(globalThis,"fetch",async url=>new Response(await readFile(new URL(url))));
  const library=await loadMarchGateWitness(),record=library.games[0],position=library.positions[record.position];
  const {store}=await library.preparedReplay(record),base=await gateCapturePoints(store,position,record);
  const game=captureBranchBoard(base.game,95),strategy=new WhiteStrategy(store);
  const play=async()=>{
    const plan=await strategy.propose(game);assert.ok(plan.ok,plan.reason);
    assert.ok((await strategy.play(game,plan)).ok);return plan;
  };
  try{
    for(let register=0;register<3;register++){await injectRegisterCapture(game,register);await play();}
    assert.ok((await game.move([12,36],[16,40])).ok);
    const approach=await play();assert.deepEqual(approach.to,[51,-1351]);
    const breach={from:approach.to,to:[51,-1356],piece:"queensW",captured:"queensB"};
    const exchange=await marchExchangeState(game,await victoryMarchState(game));
    assert.equal(await safeSoloLanding(game,breach,exchange),false);
    assert.equal(await safeSoloLanding(game,breach,exchange,approach.marchGate),true);
    // Black leaves the register at the gate. White must make its allowed
    // capture even though the local pawn can recapture her immediately.
    assert.ok((await game.move([16,40],[12,36])).ok);
    const take=await play();assert.equal(take.captured,"queensB");assert.deepEqual(take.to,breach.to);
    assert.ok((await game.move([50,-1355],breach.to)).ok);
    let handoff;
    for(let n=0;n<25;n++){
      const move=await play();
      if(move.marchStage==="activate-wall"){handoff=move;break;}
      const up=await game.pieceAt(16,40)==="bishopsB";
      assert.ok((await game.move(up?[16,40]:[12,36],up?[12,36]:[16,40])).ok);
    }
    assert.ok(handoff,"A fresh wall queen takes over after the last survivor is lost.");
  }finally{strategy.dispose();}
});
