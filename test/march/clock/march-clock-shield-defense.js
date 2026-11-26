import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {after,test} from "node:test";
import {clockBishopCases} from "../../../src/review/march/games/march-clock-pair-cases.js";
import {clockReviewGames} from "../../../src/review/march/games/march-four-alternatives.js";
import {proposeVictoryMarch} from "../../../src/march/victory-march.js";
import {clockShieldDefense} from "../../../src/march/clock/victory-march-clock-defense.js";
import {forkMarchGame} from "../../../src/march/victory-march-history.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {haltClockFixture} from "../../../tools/march/probes/probe-halt-clock-defenses.js";

const fixture=await haltClockFixture(493),game=fixture.base,policy=fixture.policy;
after(()=>policy.dispose());
const wire=JSON.parse(await readFile(new URL("../../../src/data/march-halt-clock.json",import.meta.url)));
const record=clockReviewGames(fixture.data,wire).find(r=>r.id==="halt-clock-wait");
const choice=clockBishopCases(record).find(c=>c.pair==="lowerShield-34-1");
for(const move of record.moves.slice(record.start-record.prefix,choice.ply-record.prefix)){
  assert.ok((await game.move(move.from,move.to)).ok);
}
assert.ok((await game.move(choice.move.from,choice.move.to)).ok);
const gates=[{pawn:choice.second.to,mark:fixture.world([18,14])}];
const bishops=[choice.second.from],march=await victoryMarchState(game),invariants=await policy.worldInvariants();
const push={from:fixture.world([16,9]),to:fixture.world([16,10]),piece:"pawnsW",captured:null};
const guard=fixture.world([18,14]);

test("the direct march verifies the same lower-clock guardian as the live responder",async()=>{
  const expected=await policy.propose(game);
  const direct=await proposeVictoryMarch(game,march,{invariants});
  for(const reply of [expected,direct]){
    assert.ok(reply.ok,reply.reason);
    assert.deepEqual([reply.from,reply.to,reply.marchStage],[push.from,push.to,"halt-clock-release"]);
  }
  const shield=await clockShieldDefense(game,bishops,gates,{invariants,march});
  assert.equal(await shield.safe(push),true);
  assert.equal(await shield.safe(push,guard),true);
  assert.equal(await shield.safe(push,push.to),false);
  const actual=forkMarchGame(game);
  assert.ok((await actual.move(push.from,push.to)).ok);
  assert.ok((await actual.move(choice.second.from,choice.second.to)).ok);
  assert.equal(actual.history.at(-1).captured,"pawnsW");
  const capture=await policy.propose(actual);
  assert.deepEqual([capture.from,capture.to,capture.captured],[guard,choice.second.to,"bishopsB"]);
  assert.equal(game.history.length,choice.ply+1);
});

test("shield probes reuse the actual bishop capture and discard a cancelled cached answer",async()=>{
  const positions=[];let current=true;
  const shield=await clockShieldDefense(game,bishops,gates,{invariants,march,isCurrent:()=>current,
    clockGuardReply:async board=>{
      const last=board.history.at(-1);
      assert.deepEqual([last.from,last.to,last.captured],[choice.second.from,choice.second.to,"pawnsW"]);
      positions.push(board);return true;
    }});
  assert.equal(await shield.safe(push),true);
  assert.equal(await shield.safe(push,guard),true);
  assert.equal(await shield.safe(push,push.to),false);
  assert.equal(positions.length,2);
  assert.equal(positions[0],positions[1]);
  current=false;
  assert.equal(await shield.safe(push,guard),false);
  assert.equal(await shield.safe(null),false);
  assert.equal(await shield.defend([guard],()=>assert.fail("A cancelled offer was evaluated")),null);
});

test("cancellation while checking the bishop capture cannot establish cover",async()=>{
  let current=true,calls=0;
  const shield=await clockShieldDefense(game,bishops,gates,{invariants,march,isCurrent:()=>current,
    clockGuardReply:async()=>{calls++;await Promise.resolve();current=false;return true;}});
  assert.equal(await shield.safe(push),false);
  assert.equal(calls,1);
  assert.equal(await shield.safe(push),false);
});

test("the speculative shield checks both appended plies and inherits only a matching played prefix",async()=>{
  assert.ok((await invariants.inspect(game)).ok);
  const probe=Object.create(invariants),visits=[];
  probe.actorMoveViolation=(move,history)=>{
    visits.push(history.length);
    return invariants.actorMoveViolation(move,history);
  };
  const evaluate=async board=>{
    const shield=await clockShieldDefense(board,bishops,gates,{invariants:probe,
      clockGuardReply:async reply=>(await probe.inspect(reply)).ok});
    assert.equal(await shield.safe(push),true);
  };
  await evaluate(game);
  assert.deepEqual(visits,[game.history.length,game.history.length+1]);
  const replacement=forkMarchGame(game);
  assert.ok(replacement.undo());
  probe.inheritCheckedHistory(game,replacement);
  assert.equal(probe.histories.has(replacement),false);
  assert.ok((await replacement.move(choice.move.from,choice.move.to)).ok);
  assert.notEqual(replacement.history.at(-1),game.history.at(-1));
  probe.inheritCheckedHistory(game,replacement);
  assert.equal(probe.histories.has(replacement),false);
  visits.length=0;
  await evaluate(replacement);
  // Replaying the original captures can also check a defender's hypothetical
  // reply. Every actual ply in the replacement history must still be visited.
  const checked=new Set(visits);
  for(let ply=0;ply<replacement.history.length+2;ply++)assert.ok(checked.has(ply),"Unchecked ply "+(ply+1));
});
