import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {PositionStore} from "../../../src/chess/position-store.js";
import {usesForbiddenMarchPipe} from "../../../src/march/routes/victory-march-route.js";
import {crossingGeometryInventory} from "../../../tools/march/probes/probe-march-crossing-geometry.js";

test("multi-state approach witnesses use the physical board on distant files and both horizontal dividers", async () => {
  const id="four-state-machine-fifty", inventory=await crossingGeometryInventory(id);
  assert.equal(inventory.states,4);
  assert.deepEqual([inventory.placements,inventory.sectorsWithApproach,inventory.criticalReleaseSectorsWithApproach,
    inventory.openingsWithApproach,inventory.candidateOpenings],[104,416,33,2070,2585]);
  const load=async path=>JSON.parse(await readFile(new URL("../../../src/data/"+path,import.meta.url),"utf8"));
  const prefix="positions/"+id+"/", manifest=await load(prefix+"manifest.json"), {templates}=await load("templates.json");
  const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks)
    .map(async ([key,meta])=>[key,await load(prefix+meta.file)])));
  const store=new PositionStore(manifest,templates,"",chunks);
  const crossings=[...inventory.crossings].sort((a,b)=>a.origin[0]-b.origin[0]);
  const join=manifest.overview.components.filter(([i])=>templates[i].source==="misc/wall_left_t.txt")
    .sort((a,b)=>a[2]-b[2])[0][2];
  for (const group of [crossings.filter(p=>p.origin[1]>join),crossings.filter(p=>p.origin[1]<join)]) {
    const near=group[0],far=group.at(-1);
    assert.ok(far.origin[0]-near.origin[0]>400);
    for (const crossing of [near,far]) {
      for (const {example:{hole,launch,bend,target}} of crossing.sectors) {
        const direction=Math.sign(launch[0]-hole[0]);
        const removed=new Set([hole.join()]);
        let from;
        for (let n=1;n<=4;n++) {
          const at=[hole[0]-n*direction,hole[1]+n],piece=await store.staticPieceAt(...at);
          if (!piece) continue;
          assert.equal(piece,"queensW");
          from=at;
          break;
        }
        assert.ok(from);
        assert.equal(await store.staticPieceAt(...hole),"pawnsW");
        assert.equal(await store.staticPieceAt(...launch),null);
        assert.equal(await store.staticPieceAt(...bend),null);
        assert.equal(await store.staticPieceAt(...target),"pawnsB");
        for (const [a,b] of [[from,launch],[launch,bend],[bend,target]]) {
          assert.equal(await store.firstOccupiedOnSegment(a,b,removed),null);
          assert.equal(await usesForbiddenMarchPipe({store},a,b),false);
        }
        assert.equal(target[0],bend[0]);
      }
    }
  }
});
