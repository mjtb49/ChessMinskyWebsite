import assert from "node:assert/strict";
import test from "node:test";
import { SparseGame } from "../../../src/chess/game.js";
import { liveMarchRegisters } from "../../../src/march/victory-march-escort.js";
import { proposeDeviatorWait } from "../../../src/playback/deviator-wait.js";
import { MachinePlayback } from "../../../src/playback/machine-line.js";
import { ProgrammedPlay } from "../../../src/playback/programmed-play.js";
import { WhiteStrategy } from "../../../src/strategy/white/white-strategy.js";
import { replayJzdecMarch } from "../../helpers/march-replay.js";

const breach = [185, -1308];
const waitingSquares = [[1182, -1367], [1185, -1370]];

test("a side-wall queen recapturing beyond the pawn face continues to the lock", async t => {
  const highOffer = [[-323, -1369], [371, -675]];
  const lowOffer = [[-242, -1368], [371, -755]];
  for (const [offers, stage, rank, remaining] of [
    [[lowOffer, highOffer], [-321, -1367], -677, 0],
    [[lowOffer], [-241, -1367], -757, 1],
  ]) {
    const game = await replayJzdecMarch(37);
    const white = new WhiteStrategy(game.store);
    t.after(() => white.dispose());
    const attacks = [...offers, [[1182, -1367], stage], [stage, [369, rank]], [[190, 40], [194, 36]]];
    let recaptured = false;
    let leftWall = false;
    let milestone;
    for (let turn = 0; turn < 65 && !milestone; turn++) {
      const black = attacks[turn] ?? await proposeDeviatorWait(game).then(m => [m.from, m.to]);
      assert.ok((await game.move(...black)).ok);
      const move = await white.propose(game);
      assert.ok(move.ok, move.reason);
      assert.ok(!move.priorInvariantFailure);
      const played = await white.play(game, move);
      assert.ok(played.ok, played.message);
      if (move.captured === "queensB" && move.to.join() === [369, rank].join()) {
        assert.deepEqual(move.from, [372, rank + 3]);
        assert.equal(liveMarchRegisters(game).size, remaining);
        recaptured = true;
      }
      if (recaptured && move.from.join() === [369, rank].join() && move.to[1] < rank) leftWall = true;
      milestone = played.marchMilestone;
    }
    assert.ok(recaptured && leftWall);
    assert.deepEqual(milestone?.square, [287, 65]);
  }
});

// Repeat the Black defense from the transcript at the same board events.
// The one-vacancy route reaches the pawn several plies earlier.
async function blackReply(game, counterplay, play) {
  if (await game.pieceAt(186, -1307) === "pawnsB" && await game.pieceAt(...breach) === "queensW") {
    counterplay.push("pawn takes the lead queen");
    return play([186, -1307], breach);
  }
  const last = game.history.at(-1);
  if (last.to.join() === breach.join() && last.captured === "pawnsB" &&
      game.history.at(-2)?.captured === "queensW" && await game.pieceAt(192, -1303) === "bishopsB") {
    counterplay.push("second bishop enters the pocket");
    return play([192, -1303], [191, -1304]);
  }
  for (const [index, from] of waitingSquares.entries()) {
    if (await game.pieceAt(...from) === "queensB") return play(from, waitingSquares[1 - index]);
  }
  const wait = await proposeDeviatorWait(game);
  assert.ok(wait.ok, wait.reason);
  return play(wait.from, wait.to);
}

async function finishMarch(game, playWhite, playBlack) {
  const counterplay = [];
  for (let ply = 0; ply < 200; ply++) {
    const played = game.turn === "B" ? await blackReply(game, counterplay, playBlack) : await playWhite();
    assert.ok(played.ok, `Ply ${game.history.length + 1}: ${played.message}`);
    if (played.marchMilestone) {
      const capture = game.history.at(-1);
      assert.equal(capture.captured, "pawnsB");
      assert.deepEqual(capture.to, [287, 65]);
      assert.ok(liveMarchRegisters(game).size < game.store.manifest.markers.registerQueens.length,
        "White took a physical register before finishing the march");
      assert.equal(game.outcome, null);
      return counterplay;
    }
  }
  assert.fail("The march did not reach the lock pawn within 200 further plies");
}

test("Small JZDEC viewer follows the author's Black counterplay from the preset to the lock pawn", async t => {
  const reference = await replayJzdecMarch(110);
  const game = new SparseGame(reference.store);
  const playback = await MachinePlayback.attach(game, { requireWhiteInput: true });
  const white = new WhiteStrategy(game.store);
  t.after(() => white.dispose());
  const controls = new ProgrammedPlay({
    getGame: () => game,
    getPlayback: () => playback,
    whiteFor: () => white,
    blackFor: () => assert.fail("Black must remain the first deviator"),
  });
  for (const [index, expected] of reference.history.entries()) {
    const played = game.turn === "B" ? await controls.move(expected.from, expected.to) : await controls.move();
    assert.ok(played.ok, `Ply ${index + 1}: ${played.message}`);
    const { from, to } = game.history.at(-1);
    assert.deepEqual([from, to], [expected.from, expected.to], `Author's ply ${index + 1}`);
  }
  const next = await controls.refresh();
  assert.equal(playback.deviation.index + 1, 28);
  assert.equal(controls.evaluate().firstDeviator, "B");
  assert.equal(next.kind, "response");
  assert.deepEqual([next.from, next.to], [[207, -1298], [208, -1297]]);
  const counterplay = await finishMarch(game, () => controls.move(), (from, to) => controls.move(from, to));
  assert.deepEqual(counterplay, ["pawn takes the lead queen", "second bishop enters the pocket"]);
  assert.equal(controls.evaluate().kind, "march-complete");
  t.diagnostic(`The updated vacancy route reached the lock pawn at ply ${game.history.length}.`);
});

test("Small JZDEC reaches the physical lock pawn from the author's exact ply 170", async t => {
  const game = await replayJzdecMarch(170);
  const white = new WhiteStrategy(game.store);
  t.after(() => white.dispose());
  await finishMarch(game, async () => {
    const reply = await white.propose(game);
    assert.ok(reply.ok, `Ply ${game.history.length + 1}: ${reply.reason}`);
    return white.play(game, reply);
  }, (from, to) => game.move(from, to));
  t.diagnostic(`The original ply-170 position reached the lock pawn at ply ${game.history.length}.`);
});

test("a register offer elsewhere leaves the gate escort's pawn recapture available",async t=>{
  const game=await replayJzdecMarch(165),strategy=new WhiteStrategy(game.store);
  t.after(()=>strategy.dispose());
  const playWhite=async()=>{
    const choice=await strategy.propose(game);
    assert.ok(choice.ok,choice.reason);assert.ok(!choice.priorInvariantFailure);
    const result=await strategy.play(game,choice);assert.ok(result.ok,result.message);
    return {choice,result};
  };
  assert.ok((await game.move([-242,-1368],[209,-917])).ok);
  assert.equal((await playWhite()).choice.captured,"queensB");
  assert.ok((await game.move([186,-1307],breach)).ok);
  const {choice}=await playWhite();
  assert.deepEqual([choice.from,choice.to,choice.captured],[[185,-1303],breach,"pawnsB"]);
  for(let turn=0;turn<80;turn++){
    const wait=await proposeDeviatorWait(game);
    assert.ok(wait?.from,wait?.reason);assert.ok((await game.move(wait.from,wait.to)).ok);
    const {result}=await playWhite();
    if(result.marchMilestone){
      assert.deepEqual(result.marchMilestone.square,[287,65]);
      return;
    }
  }
  assert.fail("The reopened gate did not lead to the original lock pawn");
});
