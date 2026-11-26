import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {expandExitSeeds} from "../../../src/review/march/departures/march-exit-seeds.js";
import {restoreReleasePrefix} from "../../../src/review/march/departures/march-first-exit-replay.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {choicesAfterWhite} from "../../../tools/march/fixtures/march-counterplay.js";

const load=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name+".json",import.meta.url)));

test("the two critical pawns absent in the published JZ setup supply no original local replies",async()=>{
  const seeds=expandExitSeeds(await load("march-first-exit-seeds"));
  const row=seeds.cases.find(r=>r.source==="state_blocks/jz.txt" && r.id.includes("critical-both-absent"));
  const [board,marker,removed,dynamic]=seeds.starts[row.start];
  const built=await createCustomPosition(seeds.positions[board],"release-escape",await load("builder-pieces"));
  const game=await restoreReleasePrefix(built,{marker,removed,dynamic,prefix:row.prefix.map(i=>seeds.plies[i])});
  const {eligible}=await choicesAfterWhite(game,null,{radius:2,width:Infinity,scope:"contact"});
  const locals=eligible.filter(m=>m.component===row.source);
  assert.ok(locals.some(m=>m.piece==="bishopsB"));
  for(const origin of [[26,51],[76,51]]){
    const at=origin.map((v,i)=>v+row.origin[i]);
    assert.equal(await game.store.pieceAt(...at),"pawnsB");
    assert.ok(game.history[0].before.removed.has(at.join()));
    assert.ok(locals.every(move=>move.origin.join()!==origin.join()));
  }
});
