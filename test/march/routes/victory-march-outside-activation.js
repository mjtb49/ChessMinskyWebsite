import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {outsideMarchLibrary} from "../../../src/review/march/departures/march-outside-library.js";
import {replayOutsideEntry,verifyOutsideExit} from "../../../src/review/march/departures/march-outside-replay.js";
import {outsideCounts,outsideEntries,outsideInputs,outsideStore} from "../../../tools/march/probes/probe-march-outside-entries.js";

const {positions,pieces}=await outsideInputs();
const saved=outsideMarchLibrary(JSON.parse(await readFile(new URL("../../../src/data/march-outside-activations.json",import.meta.url))));
assert.deepEqual(saved.positions,positions);
for(const [id,{definition}] of Object.entries(positions))test(id+" receiving walls release a native queen to the exterior",async t=>{
  const store=await outsideStore(definition,pieces),strategy=new WhiteStrategy(store);
  try{
    const entries=await outsideEntries(store,id);
    assert.equal(entries.length,outsideCounts[id]);
    const published=new Map(saved.games.filter(g=>g.position===id).map(g=>[g.id,g.row]));
    assert.equal(published.size,entries.length);
    for(const {part,target} of entries){
      const local=[target[0]-part[2],target[1]-part[3]];
      await t.test(store.templates[part[1]].source+" at local "+local,async()=>{
        const replay=await replayOutsideEntry(store,strategy,part,target);
        assert.equal(replay.moves.length,replay.positions.length-1);
        assert.equal(replay.activations.length,1);
        assert.deepEqual(replay.target,replay.moves.at(-1).to);
        const row=published.get([id,...part.slice(2),...target].join("/"));
        assert.ok(row);verifyOutsideExit(row,replay);
      });
    }
  }finally{strategy.dispose();}
});
