import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {replayFirstExit} from "../../../src/review/march/departures/march-first-exit-replay.js";
import {firstExitLibrary} from "../../../src/review/march/departures/march-first-exit-library.js";
import {expandExitSeeds,packExitSeeds} from "../../../src/review/march/departures/march-exit-seeds.js";

const wire=JSON.parse(await readFile(new URL("../../../src/data/march-first-exit-seeds.json",import.meta.url))),data=expandExitSeeds(wire);
const pieces=JSON.parse(await readFile(new URL("../../../src/data/builder-pieces.json",import.meta.url)));
test("every retained activation-to-first-departure case is selectable in the reviewer",()=>{
  const library=firstExitLibrary(wire);
  assert.deepEqual(packExitSeeds(data),wire);
  assert.equal(library.games.length,895);
  assert.equal(new Set(library.games.map(r=>r.id)).size,895);
  assert.match(data.sourceSha256,/^[0-9a-f]{64}$/);
  for(const game of library.games){
    assert.ok(library.positions[game.position].definition.states.length);
    assert.ok(game.row.prefix.length);
  }
});
for(const [label,pick] of [
  ["a native departure",row=>row.outcome==="Native queen left the wall"&&row.source.includes("inc_state_top")],
  ["a BLACK input release",row=>row.outcome==="Native queen left the wall"&&row.source.endsWith("/black_input_gate.txt")],
  ["a clock-gate release",row=>row.outcome==="Native queen left the wall"&&row.source.includes("fifty_move_rule")]
])test("the review worker physically reconstructs "+label,async()=>{
  const row=data.cases.find(pick);assert.ok(row);
  const [board,marker,removed,dynamic]=data.starts[row.start];
  const built=await createCustomPosition(data.positions[board],"release-escape",pieces);
  const replay=await replayFirstExit(built,{row,marker,removed,dynamic,prefix:row.prefix.map(i=>data.plies[i])},50);
  assert.deepEqual(replay.moves.at(-1).to,row.to);
  assert.equal(replay.moves.length,2*row.white+1);
  assert.equal(replay.positions.length,replay.moves.length+1);
});
