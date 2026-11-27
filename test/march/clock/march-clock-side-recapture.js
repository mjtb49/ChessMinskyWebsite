import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";
import {expandExitSeeds} from "../../../src/review/march/departures/march-exit-seeds.js";
import {restoreReleasePrefix} from "../../../src/review/march/departures/march-first-exit-replay.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";

const data = async name => JSON.parse(await readFile(new URL("../../../src/data/" + name, import.meta.url)));
const seeds = expandExitSeeds(await data("march-first-exit-seeds.json"));
const pieces = await data("builder-pieces.json");

// Only Black's original pieces are prescribed. The native queen's route
// must work from all three bishop-accessible pawns on the column's right
// face and with the state queen on either turn.
const cases = [
  ...[15,17].map(rank => ({
    id: "53:release-0:transitions/fifty_move_rule_gate.txt@0,0/interior-2:non-state-queen-liberated",
    breach: [25,rank],
    attacks: [[16,22,11,27],[10,14,11,15],[9,15,9,14],
      ...(rank === 15 ? [[24,12,26,14],[26,14,25,15]] : [[24,12,27,15],[27,15,25,17]]),
      [9,14,9,13],[13,27,13,26]],
  })),
  {
    id: "53:release-2:before-capture:first-non-state-queen-move",
    breach: [25,19],
    clear: [22,26],
    attacks: [[8,22,9,23],[9,23,10,24],[10,24,7,27],[30,18,28,16],[28,16,25,19],[9,15,9,14],[13,27,13,26]],
  },
  {
    id: "55:release-2:before-capture:first-non-state-queen-move",
    breach: [25,19],
    clear: [22,14],
    attacks: [[12,26,11,27],[30,18,28,16],[28,16,25,19],[13,27,13,26]],
  },
  {
    id: "53:release-8:transitions/fifty_move_rule_gate.txt@0,0/interior-1:non-state-queen-liberated",
    breach: [25,17],
    detours: [[9,14],[13,26]],
    attacks: [[12,26,11,27],[24,12,27,15],[27,15,25,17],[14,10,13,11],[13,11,14,10],
      [14,10,12,12],[12,12,13,11],[9,15,9,14],null,null,[13,27,13,26]],
  },
];

for (const {id,breach,clear,attacks,detours=[]} of cases) test(`clock side recapture on (${breach}) reaches the king from ${id}`, async t => {
  const seed = seeds.cases.find(row => row.id === id);
  const [board,marker,removed,dynamic] = seeds.starts[seed.start];
  const built = await createCustomPosition(seeds.positions[board],"release-escape",pieces);
  const game = await restoreReleasePrefix(built,{marker,removed,dynamic,prefix:seed.prefix.map(i => seeds.plies[i])});
  const {part} = await victoryMarchState(game);
  const world = ([a,b]) => [part[2]+a,part[3]+b];
  const strategy = new WhiteStrategy(game.store);
  t.after(() => strategy.dispose());
  let traveller, exited = false, cleared = false;
  const interruptions = new Map(), returns = [];
  for (let turn = 0; turn < 125 && !game.outcome; turn++) {
    const attack = attacks[turn];
    const black = attack ? {from:world(attack.slice(0,2)),to:world(attack.slice(2))} : await proposeDeviatorWait(game);
    assert.ok((await game.move(black.from,black.to)).ok);
    const white = await strategy.propose(game);
    assert.ok(white.ok,white.reason);
    assert.ok(!white.priorInvariantFailure);
    if (white.captured === "bishopsB" && String(white.to) === String(world(breach))) traveller = white.to;
    else if (traveller && String(white.from) === String(traveller)) {
      if (white.captured === "pawnsB" && detours.some(at => String(world(at)) === String(white.to))) {
        interruptions.set(String(white.to), white.from);
      }
      if (String(interruptions.get(String(white.from))) === String(white.to)) returns.push(white.from);
      traveller = white.to;
      if (white.marchStage === "clock-exit") exited = true;
    }
    if (clear && white.marchStage === "clear-clock-passage" && String(white.from) === String(world(clear))) cleared = true;
    assert.ok((await strategy.play(game,white)).ok);
  }
  assert.ok(exited,"The native queen that recaptured the bishop must reach the exterior.");
  assert.deepEqual(returns,detours.map(world),"The same traveller must return from each compulsory capture.");
  if (clear) assert.ok(cleared,"The state queen must free the occupied turn.");
  assert.deepEqual([game.outcome?.reason,game.outcome?.winner],["king-capture","W"]);
});
