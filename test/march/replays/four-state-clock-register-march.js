import assert from "node:assert/strict";
import test from "node:test";
import { SparseGame } from "../../../src/chess/game.js";
import { marchHistoryFailure } from "../../../src/march/victory-march-history.js";
import { originalMarchSquare, victoryMarchState } from "../../../src/march/victory-march-state.js";
import { marchExchangeState } from "../../../src/march/victory-march.js";
import { machineSnapshot } from "../../../src/playback/abstract-machine.js";
import { proposeDeviatorWait } from "../../../src/playback/deviator-wait.js";
import { MachinePlayback } from "../../../src/playback/machine-line.js";
import { ProgrammedPlay } from "../../../src/playback/programmed-play.js";
import { captureBranchBoard } from "../../../src/review/march/captures/march-capture-branch.js";
import { WhiteStrategy } from "../../../src/strategy/white/white-strategy.js";
import { replayFourStateRegisterMarch } from "../../helpers/march-replay.js";

const reference = await replayFourStateRegisterMarch();
const lead = [864, -2287], escort = [864, -2288], offer = [-27, -2287], obstruction = [-26, -2287];
const nativeRegisterCapture = [[448, -2283], [-26, -2757]];
const origin = (board, at) => originalMarchSquare(board, at, "queensW");

// Only the specified Black moves differ from the reported physical history.
// Every placement and capture, including the preparatory moves, uses game.move.
async function prepare(third, first) {
  const game = captureBranchBoard(reference, 219);
  for (const move of reference.history.slice(219)) {
    const ply = game.history.length + 1;
    let {from, to} = move;
    if (ply === 220 && third) [from, to] = [game.store.manifest.markers.registerQueens[2], third];
    if (ply === 224 && first) to = first;
    const result = await game.move(from, to);
    assert.ok(result.ok, `Setup ply ${ply}: ${result.message}`);
  }
  assert.equal(game.history.length, 228);
  assert.equal(game.store.manifest.fiftyMoveRule, true);
  assert.equal(await game.pieceAt(...offer), "queensB");
  return game;
}

const cases = [
  { name: "the reported game reunites the original pair" },
  { name: "the third register takes the queen that accepted the offer",
    third: [-27, -2327], attacks: [[3, offer, "queensW"]], survivor: escort },
  { name: "the third register takes the queen that stayed behind",
    third: [864, -2327], attacks: [[3, escort, "queensW"]], survivor: lead },
  { name: "three consecutive registers offer, obstruct the return ray and capture the queen clearing it",
    third: [-26, -2327], attacks: [[1, obstruction, null], [3, obstruction, "queensW"]], secondOffer: true, survivor: escort },
  { name: "all three registers offer themselves on consecutive turns",
    attacks: [[1, obstruction, null], [3, [-26, -2327], null]], secondOffer: true, thirdOffer: [-26, -2327] },
  { name: "a third native queen takes another register through the opening without displacing the first pair",
    attacks: [[1, nativeRegisterCapture[1], null]], guardianCapture: nativeRegisterCapture },
  { name: "the third native queen replaces the captured lead after all three registers intervene",
    third: [-27, -2327], attacks: [[1, nativeRegisterCapture[1], null], [3, offer, "queensW"]],
    guardianCapture: nativeRegisterCapture, replacesTraveller: true, survivor: escort },
  { name: "the third native queen replaces the captured escort after all three registers intervene",
    third: [864, -2327], attacks: [[1, nativeRegisterCapture[1], null], [3, escort, "queensW"]],
    guardianCapture: nativeRegisterCapture, replacesTraveller: true, survivor: lead },
  { name: "both separated queens fall and a fresh pair uses the open wall",
    third: [-27, -2327], first: [-26, 398], attacks: [[3, offer, "queensW"], [1, "last White move", "queensW"]], fresh: true },
];

for (const scenario of cases) test(`Clocked four-state march: ${scenario.name}`, async t => {
  const game = await prepare(scenario.third, scenario.first);
  const strategy = new WhiteStrategy(game.store);
  t.after(() => strategy.dispose());
  const rules = await strategy.worldInvariants();
  const firstPair = [origin(game, lead), origin(game, escort)];
  const survivor = scenario.survivor && origin(game, scenario.survivor);
  const thirdQueen = scenario.guardianCapture && origin(game, scenario.guardianCapture[0]);
  const initialWall = await victoryMarchState(game);
  const replacements = new Set(), movedOutside = new Set(), capturedQueens = [];
  let roofPly, breachOwner, recaptureOwner;
  while (!game.outcome && game.history.length < 460) {
    const ply = game.history.length + 1;
    if (game.turn === "B") {
      const attack = scenario.attacks?.[(ply - 230) / 2];
      if (attack) {
        const [register, target, victim] = attack;
        const from = machineSnapshot(game.store.manifest, game.history).positions[register];
        const to = target === "last White move" ? game.history.at(-1).to : target;
        assert.equal(await game.pieceAt(...to), victim);
        if (victim === "queensW") capturedQueens.push(origin(game, to));
        const result = await game.move(from, to);
        assert.ok(result.ok, `Register ${register}, ply ${ply}: ${result.message}`);
      } else {
        const wait = await proposeDeviatorWait(game);
        assert.ok(wait.ok, wait.reason);
        assert.ok((await game.move(wait.from, wait.to)).ok);
      }
    } else {
      const reply = await strategy.propose(game);
      assert.ok(reply.ok, `Ply ${ply}: ${reply.reason}`);
      assert.equal(reply.priorInvariantFailure, undefined);
      if (ply === 229) assert.deepEqual([reply.from, reply.to, reply.captured], [lead, offer, "queensB"]);
      if (ply === 231 && scenario.secondOffer) assert.deepEqual([reply.from, reply.to, reply.captured], [offer, obstruction, "queensB"]);
      if (ply === 231 && scenario.guardianCapture) assert.deepEqual([reply.from, reply.to, reply.captured], [...scenario.guardianCapture, "queensB"]);
      if (ply === 233 && scenario.thirdOffer) assert.deepEqual([reply.from, reply.to, reply.captured], [obstruction, scenario.thirdOffer, "queensB"]);
      if (ply > 232 && scenario.replacesTraveller && reply.captured === "queensB") recaptureOwner = origin(game, reply.from);
      if (!roofPly && reply.piece === "queensW") {
        const owner = origin(game, reply.from);
        if (reply.marchStage === "leave-wall") replacements.add(owner.join());
        if (reply.marchStage === "exterior") movedOutside.add(owner.join());
        if (reply.marchStage === "breach-wall") breachOwner = owner;
      }
      const result = await strategy.play(game, reply);
      assert.ok(result.ok, result.message);
    }
    if (game.outcome) break;
    const check = await rules.inspect(game);
    assert.ok(check.ok, JSON.stringify(check));
    const march = await victoryMarchState(game);
    assert.equal(await marchHistoryFailure(game, march, () => true, rules), null);
    if (!roofPly && march.ply !== initialWall.ply) {
      assert.equal(game.store.templates[march.part[1]].source, "misc/wall_horizontal.txt");
      if (scenario.guardianCapture && !scenario.replacesTraveller) assert.equal(await game.pieceAt(...scenario.guardianCapture[1]), "queensW");
      roofPly = game.history.length;
    }
  }
  assert.ok(roofPly, "The next horizontal wall must activate");
  assert.deepEqual(capturedQueens, firstPair.filter(at => scenario.fresh || survivor && at.join() !== survivor.join()));
  if (scenario.fresh) {
    assert.equal(replacements.size, 2);
    for (const queen of firstPair) assert.ok(!replacements.has(queen.join()));
    assert.ok(replacements.has(breachOwner.join()));
  } else {
    assert.equal(replacements.size, 0);
    if (scenario.replacesTraveller) {
      assert.deepEqual(recaptureOwner, thirdQueen);
      assert.deepEqual(movedOutside, new Set([survivor.join(), thirdQueen.join()]));
    } else if (survivor) assert.deepEqual(breachOwner, survivor);
    else for (const queen of firstPair) assert.ok(movedOutside.has(queen.join()));
  }
  assert.equal(game.outcome?.winner, "W");
  assert.equal(game.history.at(-1).captured, "kingsB");
  t.diagnostic(`Transition roof activated at ply ${roofPly}, Black king captured at ply ${game.history.length}.`);
});

test("Undo restores the correct escort identities when an older traveller also takes a register", async t => {
  const game = await prepare();
  const strategy = new WhiteStrategy(game.store);
  t.after(() => strategy.dispose());
  const capture = async (from, to) => {
    const reply = await strategy.propose(game);
    assert.deepEqual([reply.from, reply.to, reply.captured], [from, to, "queensB"]);
    assert.ok((await strategy.play(game, reply)).ok);
  };
  const formation = async board => {
    const state = await marchExchangeState(board, await victoryMarchState(board));
    return state.separatedPairs.map(pair => pair.map(at => at.join()).sort()).sort();
  };
  const current = [offer, escort].map(at => at.join()).sort();
  // A native queen physically guards this older visitor before she leaves.
  const oldTarget = [426, -1605], oldPartner = [424, -2237];
  const older = [oldTarget, oldPartner].map(at => at.join()).sort();
  await capture(lead, offer);
  assert.deepEqual(await formation(game), [current]);
  assert.ok((await game.move([-296, -2327], oldTarget)).ok);
  await capture([426, -2237], oldTarget);
  assert.deepEqual(await formation(game), [current, older].sort());
  const branch = captureBranchBoard(game, game.history.length);
  assert.deepEqual(await formation(branch), [current, older].sort());
  assert.ok(game.undo());
  assert.deepEqual(await formation(game), [current]);
  assert.ok(game.undo());
  assert.ok((await game.move([-26, 396], obstruction)).ok);
  await capture(offer, obstruction);
  assert.deepEqual(await formation(game), [[obstruction, escort].map(at => at.join()).sort()]);

  // The freshly forked game still checks its complete confinement history.
  // Trying every exterior route before the second reunion took 800k queries.
  let queries = 0;
  const segment = branch.store.firstOccupiedOnSegment;
  const counter = t.mock.method(branch.store, "firstOccupiedOnSegment", function (...args) {
    if (++queries > 9_000) assert.fail("The first reunion exhausted its segment-query budget");
    return segment.apply(this, args);
  });
  let rejoined = 0;
  while (!branch.outcome && branch.history.length < 460) {
    if (branch.turn === "B") {
      const wait = await proposeDeviatorWait(branch);
      assert.ok(wait.ok, wait.reason);
      assert.ok((await branch.move(wait.from, wait.to)).ok);
      continue;
    }
    const separated = rejoined < 2 && (await marchExchangeState(branch, await victoryMarchState(branch))).separatedPairs;
    const reply = await strategy.propose(branch);
    if (rejoined === 0) counter.mock.restore();
    assert.ok(reply.ok, reply.reason);
    assert.ok((await strategy.play(branch, reply)).ok);
    if (separated) {
      const pair = separated.find(group => group.some(at => at.join() === reply.from.join()));
      assert.ok(pair, "White moves a member of a separated pair");
      const other = pair.find(at => at.join() !== reply.from.join());
      assert.ok(await branch.validatePattern("queensW", reply.to, other, "queensW"));
      assert.equal((await formation(branch)).length, separated.length - 1);
      rejoined++;
    }
  }
  assert.equal(rejoined, 2);
  assert.equal(branch.outcome?.winner, "W");
  assert.equal(branch.history.at(-1).captured, "kingsB");
});

test("the main viewer takes the earlier register offer when playing the four-state game from the start", async t => {
  const game = new SparseGame(reference.store);
  const playback = await MachinePlayback.attach(game, {requireWhiteInput: true});
  const strategy = new WhiteStrategy(game.store);
  t.after(() => strategy.dispose());
  const controls = new ProgrammedPlay({
    getGame: () => game, getPlayback: () => playback, whiteFor: () => strategy,
    blackFor: () => assert.fail("Black is the first deviator"),
  });
  let firstOffer;
  for (const recorded of reference.history) {
    if (game.turn === "W") {
      const preview = await controls.refresh();
      if (preview.captured === "queensB") {
        assert.equal(controls.evaluate().firstDeviator, "B");
        assert.deepEqual([preview.kind, preview.from, preview.to], ["response", [448, -2285], [-94, -2285]]);
        firstOffer = preview;
        break;
      }
    }
    const played = game.turn === "W" ? await controls.move() : await controls.move(recorded.from, recorded.to);
    assert.ok(played.ok, played.message);
    const actual = game.history.at(-1);
    assert.deepEqual([actual.from, actual.to], [recorded.from, recorded.to]);
  }
  assert.ok(firstOffer, "The viewer should take the stationary register before its recorded departure");
  while (!game.outcome && game.history.length < 460) {
    const played = await controls.move();
    assert.ok(played.ok, `Ply ${game.history.length + 1}: ${played.message}`);
  }
  assert.equal(game.outcome?.winner, "W");
  assert.equal(game.history.at(-1).captured, "kingsB");
});
