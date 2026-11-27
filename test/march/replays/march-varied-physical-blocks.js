import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {runVariedBlockCases,variedBlockCases} from "../../../tools/march/probes/probe-march-varied-blocks.js";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {expandVariedBlocks} from "../../../src/review/march/games/march-varied-blocks.js";
import {unpackMarchCaptureReport} from "../../../src/review/march/captures/march-capture-report.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {readMarchReplay} from "../../../src/review/march/march-physical-replay.js";

for(const [id,offers] of variedBlockCases)test("original registers can physically obstruct the recorded queen rays in "+id,async()=>{
  const records=await runVariedBlockCases(id,offers);
  for(const row of records){
    assert.equal(row.currentWaitReply,undefined,"The obstruction must interrupt the current programmed ray.");
    const reply=row.moves[row.challengePly-row.startPly];
    assert.deepEqual([reply.to,reply.captured],[row.block,"queensB"]);
  }
});

test("the published interpositions and their actual White replies replay on their current source machines",async()=>{
  const load=async id=>JSON.parse(await readFile(new URL("../../../src/data/"+id+".json",import.meta.url)));
  const bytes=await readFile(new URL("../../../src/data/march-varied-blocks.json",import.meta.url));
  const wire=JSON.parse(bytes),standard=expandMarchGames(await load("victory-march-games")),library=expandVariedBlocks(standard,wire);
  const report=unpackMarchCaptureReport(await load("varied-capture-tests")),catalog=await load("builder-pieces"),boards=new Map();
  const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
  assert.equal(wire.sourceSha256,digest(JSON.stringify(standard)+"\n"));
  assert.equal(report.sourceSha256,digest(bytes));
  assert.equal(library.games.length,variedBlockCases.reduce((n,[,cases])=>n+cases.length,0));
  assert.deepEqual(report.inventory.map(r=>r.game),library.games.map(g=>g.id));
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
