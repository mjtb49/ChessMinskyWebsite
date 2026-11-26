import assert from "node:assert/strict";
import test from "node:test";
import { replayJzdecMarch } from "../../helpers/jzdec-march-replay.js";
import { WhiteStrategy } from "../../../src/strategy/white/white-strategy.js";
import { victoryMarchState } from "../../../src/march/victory-march-state.js";
import { marchExchangeState, marchMoveAllowed } from "../../../src/march/victory-march.js";
import { marchTravelState } from "../../../src/march/routes/victory-march-route.js";

const breach = [185, -1308], guardian = [191, -1304], native = [186, -1299];
const registerWait = [[1182, -1367], [1185, -1370]];

async function wait(game) {
  const index = await game.pieceAt(...registerWait[0]) === "queensB" ? 0 : 1;
  assert.ok((await game.move(registerWait[index], registerWait[1 - index])).ok);
}

test("a native guardian can take the JZDEC gate bishop through the opening while the survivor clears the breach", async t => {
  const game = await replayJzdecMarch(164);
  const strategy = new WhiteStrategy(game.store);
  t.after(() => strategy.dispose());
  async function follow(from, to, captured, stage) {
    const reply = await strategy.propose(game);
    assert.ok(reply.ok, reply.reason);
    assert.deepEqual([reply.from, reply.to, reply.captured], [from, to, captured]);
    if (stage) assert.equal(reply.marchStage, stage);
    assert.ok((await strategy.play(game, reply)).ok);
    return reply;
  }
  await follow([185, -1304], breach, "pawnsB");
  assert.ok((await game.move([186, -1307], breach)).ok);
  await follow([185, -1303], breach, "pawnsB");
  assert.ok((await game.move([192, -1303], guardian)).ok);
  const capture = await follow(native, guardian, "bishopsB");
  assert.deepEqual(capture.actorOrigin, native);
  await wait(game);
  const march = await victoryMarchState(game);
  const { squares, guardians } = marchTravelState(game, march);
  assert.equal(guardians.get(guardian.join())?.[4], "interior-6");
  assert.ok(!squares.some(at => at.join() === guardian.join()));
  assert.ok(squares.some(at => at.join() === breach.join()));
  assert.ok((await marchExchangeState(game, march)).survivors.has(breach.join()));
  for (const [from, to, stage] of [
    [breach, [185, -1307], "clear-pawn-file"],
    [[185, -1309], breach, "push-wall-pawn"],
    [[185, -1310], [185, -1309], "clear-guardian"],
    [[185, -1311], [185, -1310], "activate-wall"],
  ]) {
    await follow(from, to, null, stage);
    await wait(game);
  }
  assert.ok((await victoryMarchState(game)).ply > march.ply);
});

test("a guardian leaving her pocket acquires the usual escort obligation, including on a return trip", async t => {
  const game = await replayJzdecMarch(); // Manual history has no recorded strategy roles.
  const strategy = new WhiteStrategy(game.store);
  t.after(() => strategy.dispose());
  const march = await victoryMarchState(game), invariants = await strategy.worldInvariants();
  const pocket = marchTravelState(game, march).guardians.get(guardian.join());
  const guarded = [189, -1302];
  const move = (from, to) => ({from, to, piece:"queensW", captured:null});
  const allowed = (from, to) => marchMoveAllowed(game, move(from, to), march, {invariants, localGate:pocket});
  assert.ok(await allowed(guardian, guarded));
  assert.ok((await game.move(guardian, guarded)).ok);
  await wait(game);
  assert.ok(marchTravelState(game, march).squares.some(at => at.join() === guarded.join()));
  assert.equal(await game.validatePattern("queensW", guarded, guardian, null), true);
  assert.equal(await allowed(guarded, guardian), false, "The return to the unguarded square needs a physical escort.");
  assert.ok((await game.move(guarded, guardian)).ok);
  assert.ok(marchTravelState(game, march).squares.some(at => at.join() === guardian.join()));
  for (let i = 0; i < 3; i++) game.undo();
  assert.equal(marchTravelState(game, march).guardians.get(guardian.join())?.[4], "interior-6");
});
