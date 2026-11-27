import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runVariedBlockCases,variedBlockCases} from "../../../tools/march/probes/probe-march-varied-blocks.js";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {expandVariedBlocks} from "../../../src/review/march/games/march-varied-blocks.js";
import {unpackMarchCaptureReport} from "../../../src/review/march/captures/march-capture-report.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {readMarchReplay} from "../../../src/review/march/march-physical-replay.js";

for(const [id,offers] of variedBlockCases)test("original registers can physically obstruct the recorded queen rays in "+id,async()=>{
  const records=await runVariedBlockCases(id,offers);
  if(id==="collatz-20-crossing")for(const row of records){
    const reply=row.moves[row.challengePly-row.startPly];
    assert.deepEqual([reply.to,reply.captured],[row.block,"queensB"]);
  }
});

test("the published interpositions and their actual White replies replay on all five source machines",async()=>{
  const load=async id=>JSON.parse(await readFile(new URL("../../../src/data/"+id+".json",import.meta.url)));
  const wire=await load("march-varied-blocks"),library=expandVariedBlocks(expandMarchGames(await load("victory-march-games")),wire);
  const report=unpackMarchCaptureReport(await load("varied-capture-tests")),catalog=await load("builder-pieces"),boards=new Map();
  assert.equal(library.games.length,9);
  assert.equal(report.inventory.reduce((n,r)=>n+r.points.length,0),166);
  for(const g of library.games){
    const position=library.positions[g.position];
    if(!boards.has(g.position)){
      const built=await createCustomPosition(position.definition,g.position,catalog);
      boards.set(g.position,new PositionStore(built.manifest,built.templates,"",built.chunks));
    }
    const replay=await readMarchReplay(boards.get(g.position),position,g);
    const m=replay.moves[g.challengePly-1];
    assert.deepEqual(m.to,g.block);
    assert.equal(m.interference.kind,"block");
    assert.equal(m.interference.phase,g.region);
    assert.equal(replay.moves.at(-1).captured,"kingsB");
    const points=report.inventory.find(r=>r.game===g.id).points;
    assert.ok(points.every(p=>p.ply>g.startPly));
    assert.ok(points.every(p=>p.outcome==="White captured the king"&&p.registers>=1&&p.registers<=3));
  }
  assert.equal(wire.positions,undefined);
  assert.ok(wire.games.every(g=>g.moves.every(Number.isSafeInteger)));
});
