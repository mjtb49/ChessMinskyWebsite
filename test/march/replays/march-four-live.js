import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {fourStateReplaySeeds,playFourStateSeed} from "../../../src/review/march/games/march-four-live.js";
import {publishedFourStateBoard} from "../../../tools/march/probes/probe-four-state-interiors.js";

const read=async file=>JSON.parse(await readFile(new URL("../../../src/data/"+file,import.meta.url)));
const four=expandFourStateMarch(await read("march-four-interiors.json"));
const wire=await read("march-four-seeds.json"),seeds=fourStateReplaySeeds(four,wire);

test("the portable four-state records cover every saved game and start at the original critical pawn",()=>{
  assert.equal(new Set([...seeds,...four.games].map(g=>g.id)).size,361);
  for(const [id,summary] of Object.entries(four.summary)){
    const records=[...four.games,...seeds].filter(g=>g.position===id);
    assert.equal(records.length,summary.longTrials);
    assert.deepEqual(Object.fromEntries(["king","bishop","register"].map(s=>[s,records.filter(g=>g.style===s).length])),summary.policies);
    assert.equal(summary.winningTrials,summary.longTrials);
  }
  for(const g of seeds){
    assert.equal(g.critical.ply,g.prefix+g.moves.length);
    assert.equal(g.moves.at(-1).captured,"pawnsB");
    assert.ok(g.moves.length<=4);
  }
  assert.throws(()=>fourStateReplaySeeds(four,{...wire,evidenceSha256:"wrong"}),/different publication/);
});

test("a four-state seed reproduces the measured critical capture and the register roof raid",async()=>{
  const g=seeds.find(g=>g.position==="four-state-machine"&&g.style==="register"),{store}=await publishedFourStateBoard(false);
  const run=await playFourStateSeed(store,four.positions[g.position],g);
  assert.equal(run.matchesRecordedMoves,true);assert.equal(run.outcome,"White captured the king");
  assert.ok(run.moves.some(m=>m.role==="Register roof capture"));
  assert.equal(run.moves.at(-1).captured,"kingsB");assert.ok(run.activations.length);
  await assert.rejects(playFourStateSeed(store,four.positions[g.position],g,{isCurrent:()=>false}),/cancelled/);
});

test("a clocked seed after WHITE input reproduces its measured moves through king capture",async()=>{
  const g=seeds.find(s=>s.position==="four-state-machine-fifty"&&s.prefix>218&&s.style==="king");
  const {store}=await publishedFourStateBoard(true),position=four.positions[g.position];
  const live=await playFourStateSeed(store,position,g);
  assert.equal(live.matchesRecordedMoves,true);
  assert.equal(live.moves.length,g.recordedPlies);
  assert.equal(live.moves.at(-1).captured,"kingsB");
});
