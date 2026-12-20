import assert from "node:assert/strict";
import test from "node:test";
import {marchExchangeState} from "../../../src/march/victory-march.js";
import {liveMarchRegisters,allRegistersGone} from "../../../src/march/victory-march-escort.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {replayFourStateRegisterMarch} from "../../helpers/march-replay.js";

test("escort alternatives reuse the physical register identities through replacements, branches and Undo",async()=>{
  let visits=0;
  const start=[1,3],other=[2,4],moved=[2,3];
  const history=[{from:start,to:moved,get piece(){visits++;return "queensB";}},
    {from:[2,1],to:moved,piece:"rooksW",captured:"queensB"},
    {from:other,to:moved,piece:"queensB",captured:"rooksW"}];
  const game={store:{manifest:{markers:{registerQueens:[start,other]}}},history};
  const march={ply:history.length};
  const exchange=await marchExchangeState(game,march);
  assert.deepEqual([...liveMarchRegisters(game,exchange)],[moved.join()]);
  const scanned=visits;
  for(let i=0;i<300;i++)assert.equal(allRegistersGone(game,exchange),false);
  assert.equal(visits,scanned);
  history.push({from:[3,2],to:moved,piece:"bishopsW",captured:"queensB"});
  const taken=await marchExchangeState(game,march);
  assert.equal(allRegistersGone(game,taken),true);
  assert.equal(visits,scanned);
  history.pop();
  assert.equal(allRegistersGone(game,taken),false);
  history.push({from:[3,2],to:[4,3],piece:"bishopsW"});
  assert.equal(allRegistersGone(game,taken),false);
  assert.equal(allRegistersGone(game,await marchExchangeState(game,march)),false);
});

test("a forced bishop recapture activates a different queen band while the exterior pair is split",async t=>{
  const game=await replayFourStateRegisterMarch(),strategy=new WhiteStrategy(game.store);
  t.after(()=>strategy.dispose());
  const play=async(from,to)=>{
    const result=await game.move(from,to);
    assert.ok(result.ok,result.message);
  };
  const respond=async()=>{
    const reply=await strategy.propose(game);
    assert.ok(reply.ok,reply.reason);
    assert.ok((await strategy.play(game,reply)).ok);
    return reply;
  };
  const wait=async()=>{
    const move=await proposeDeviatorWait(game);
    assert.ok(move.ok,move.reason);
    await play(move.from,move.to);
  };

  assert.equal((await respond()).captured,"queensB");
  await play([554,-2269],[553,-2268]);
  assert.equal((await respond()).captured,"bishopsB");
  const band=await victoryMarchState(game);
  assert.equal(band.ply+1,game.history.length);
  await play([-296,-2327],[825,-2327]);
  const take=await respond();
  assert.deepEqual([take.from,take.to,take.captured],[[864,-2288],[825,-2327],"queensB"]);
  await wait();
  const [split]=(await marchExchangeState(game,band)).separatedPairs;
  assert.deepEqual(new Set(split.map(at=>at.join())),new Set(["-27,-2287","825,-2327"]));
  const rejoin=await respond(),partner=split.find(at=>at.join()!==rejoin.from.join());
  assert.equal(rejoin.marchStage,"rejoin-escort");
  assert.ok(await game.validatePattern("queensW",rejoin.to,partner,"queensW"));
  assert.deepEqual((await marchExchangeState(game,band)).separatedPairs,[]);

  // Both earlier queens stay put as the newly activated band sends a fresh
  // pair and opens its receiving wall. Play each intervening Black wait.
  let latest=band;
  for(let turns=0;turns<30&&latest.ply===band.ply;turns++){
    await wait();
    await respond();
    latest=await victoryMarchState(game);
  }
  assert.ok(latest.ply>band.ply,"The new band reached the receiving wall.");
  assert.equal(await game.pieceAt(...rejoin.to),"queensW");
  assert.equal(await game.pieceAt(...partner),"queensW");
});
