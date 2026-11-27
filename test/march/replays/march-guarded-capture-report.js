import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {unpackMarchCaptureReport} from "../../../src/review/march/captures/march-capture-report.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";

test("the supplementary guarded entrances name distinct physical captures in the four-state library",async()=>{
  const source=await readFile(new URL("../../../src/data/march-four-interiors.json",import.meta.url));
  const report=JSON.parse(await readFile(new URL("../../../src/data/four-state-guarded-capture-tests.json",import.meta.url),"utf8"));
  const library=expandFourStateMarch(JSON.parse(source)),covered=new Set(),positions=new Set();
  const ordinary=unpackMarchCaptureReport(JSON.parse(await readFile(new URL("../../../src/data/four-state-capture-tests.json",import.meta.url))));
  const eligible=new Set();
  for(const row of ordinary.inventory){
    const g=library.games.find(g=>g.id===row.game),firstBreach=row.points.find(p=>p.chain)?.ply;
    for(const p of row.points){
      if(p.chain || p.ply===firstBreach)continue;
      const m=g.moves[p.ply-g.prefix-1];
      if(m?.marchGate && m.piece==="queensW" && m.captured==="pawnsB")
        eligible.add([g.position,...m.marchGate.slice(1)].join());
    }
  }
  assert.equal(report.sourceSha256,createHash("sha256").update(source).digest("hex"));
  assert.equal(report.physicalEvidenceSha256,library.runtime.fullEvidenceSha256);
  assert.equal(report.study,"guarded-entrance-chains");assert.equal(report.maxRegisters,3);
  assert.ok(report.distinct>0);assert.equal(report.executed,report.inventory.length);assert.equal(report.pending,0);
  for(const row of report.inventory){
    const g=library.games.find(g=>g.id===row.game),[p]=row.points;
    assert.equal(row.points.length,1);assert.ok(p.chain);
    const physical=g.moves[p.ply-g.prefix-1];
    assert.equal(physical.piece,"queensW");assert.equal(physical.captured,"pawnsB");
    assert.deepEqual(physical.to,row.gate.square);assert.deepEqual(physical.marchGate.slice(2,4),row.gate.origin);
    assert.equal(physical.marchGate[4],row.gate.interior);
    assert.ok(p.plies>0&&p.plies<=report.maxPlies);assert.ok(p.registers>=1&&p.registers<=report.maxRegisters);
    positions.add(g.position);covered.add([g.position,...physical.marchGate.slice(1)].join());
  }
  assert.equal(positions.size,2);assert.equal(covered.size,report.inventory.length);assert.deepEqual(covered,eligible);
});
