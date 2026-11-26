import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {fourStateReplaySeeds,playFourStateSeed,recordedFourStateVariation} from "../../../src/review/march/games/march-four-live.js";
import {fourStateBoard} from "../../../tools/march/probes/probe-four-state-interiors.js";

const read=async file=>JSON.parse(await readFile(new URL("../../../src/data/"+file,import.meta.url)));
const four=expandFourStateMarch(await read("march-four-interiors.json"));
const wire=await read("march-four-seeds.json"),seeds=fourStateReplaySeeds(four,wire);

test("the portable four-state records cover every saved game and start at the original critical pawn",()=>{
  assert.equal(seeds.length,145);
  assert.equal(new Set([...seeds,...four.games].map(g=>g.id)).size,361);
  assert.deepEqual(seeds.reduce((acc,g)=>(acc[g.style]++,acc),{register:0,king:0,bishop:0}),{register:114,king:23,bishop:8});
  for(const g of seeds){
    assert.equal(g.critical.ply,g.prefix+g.moves.length);
    assert.equal(g.moves.at(-1).captured,"pawnsB");
    assert.ok(g.moves.length<=4);
  }
  assert.throws(()=>fourStateReplaySeeds(four,{...wire,evidenceSha256:"wrong"}),/different publication/);
});

test("a new four-state game physically replays the critical capture and the register roof raid",async()=>{
  const g=seeds.find(g=>g.id==="four-state-machine-ply-1-register"),{store}=await fourStateBoard(false);
  const run=await playFourStateSeed(store,four.positions[g.position],g);
  assert.equal(run.matchesRecordedMoves,true);assert.equal(run.outcome,"White captured the king");
  assert.ok(run.moves.some(m=>m.role==="Register roof capture"));
  assert.equal(run.moves.at(-1).captured,"kingsB");assert.ok(run.activations.length);
  await assert.rejects(playFourStateSeed(store,four.positions[g.position],g,{isCurrent:()=>false}),/cancelled/);
});

test("the right diagonal turn retains both physical queen choices at the lock",async()=>{
  const [g]=seeds.filter(s=>s.hasRecordedVariation),{store}=await fourStateBoard(true),position=four.positions[g.position];
  assert.equal(g.id,"four-state-machine-fifty-ply-391");
  const live=await playFourStateSeed(store,position,g),recorded=await recordedFourStateVariation(store,position,g,live);
  assert.deepEqual(live.moves[79].to,[239,78]);assert.equal(live.moves.length,178);
  assert.deepEqual(recorded.moves[79].to,[242,75]);assert.equal(recorded.moves.length,204);
  for(const game of [live,recorded])assert.equal(game.moves.at(-1).captured,"kingsB");
  assert.equal(live.matchesRecordedMoves,false);assert.equal(recorded.matchesRecordedMoves,true);
  assert.deepEqual(recorded.activations.map(a=>a.ply),[403,423,533,571]);
  const bad={...g,recordedMoveSha256:"0".repeat(64)};
  await assert.rejects(recordedFourStateVariation(store,position,bad,live),/verify/);
});
