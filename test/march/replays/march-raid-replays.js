import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {expandMarchRaidBranches} from "../../../src/review/march/captures/march-raid-replays.js";
import {readMarchReplay} from "../../../src/review/march/victory-march-review.js";
import {prepareMarchGateWitness} from "../../../src/review/march/captures/march-gate-witness.js";
import {captureBranchPoints} from "../../../src/review/march/captures/march-capture-branch.js";
import {readMarchGameSource} from "../../../tools/march/fixtures/march-game-source.js";

const read=name=>readFile(new URL("../../../src/data/"+name,import.meta.url));
const json=async name=>JSON.parse(await read(name));

test("all corner raids replay their standard prefix, actual register pawn capture and terminal king capture",async()=>{
  const bytes=await readMarchGameSource(new URL("../../../src/data/victory-march-games.json",import.meta.url)),standard=JSON.parse(bytes),raidBytes=await read("march-raid-branches.json"),raids=JSON.parse(raidBytes);
  assert.equal(raids.sourceSha256,createHash("sha256").update(bytes).digest("hex"));
  const captures=await json("raid-capture-tests.json");
  assert.equal(captures.pending,0);
  assert.equal(captures.sourceSha256,createHash("sha256").update(raidBytes).digest("hex"));
  const expanded=expandMarchRaidBranches(standard,raids);
  assert.equal(expanded.games.length,7);
  assert.equal(captures.inventory.length,expanded.games.length);
  const pieces=await json("builder-pieces.json"),stores=new Map();
  for(const game of expanded.games){
    const base=standard.games.find(g=>g.id===game.base);
    assert.deepEqual(game.moves.slice(0,game.startPly-base.prefix),base.moves.slice(0,game.startPly-base.prefix));
    if(!stores.has(game.position)){
      const b=await createCustomPosition(expanded.positions[game.position].definition,"victory-march-probe",pieces);
      stores.set(game.position,new PositionStore(b.manifest,b.templates,"",b.chunks));
    }
    assert.ok(game.raided);
    assert.ok(game.moves.slice(game.startPly-base.prefix).some(m=>m.role==="Register raid" && m.piece==="queensB" && m.captured==="pawnsW"));
    const replay=await readMarchReplay(stores.get(game.position),expanded,game);
    assert.equal(replay.moves.at(-1).captured,"kingsB");
    const coverage=captures.inventory.find(row=>row.game===game.id);
    const {points}=await captureBranchPoints(stores.get(game.position),expanded.positions[game.position],game);
    assert.equal(coverage.eligible,points.length);
    assert.deepEqual(coverage.points.filter(p=>!p.chain).map(p=>p.ply),points);
    assert.equal(coverage.points.filter(p=>p.chain).length,1);
  }
});

test("the conditional gate reviewer starts at the exposed pair and replays the local pawn capture through the lock",async()=>{
  const folder="positions/small-dec/",manifest=await json(folder+"manifest.json"),{templates}=await json("templates.json");
  const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async([k,c])=>[k,await json(folder+c.file)])));
  const store=new PositionStore(manifest,templates,"",chunks),record=await json("march-gate-witness.json");
  const {replay}=await prepareMarchGateWitness(store,record);
  assert.equal(replay.positions.length,replay.moves.length+1);
  const index=replay.moves.findIndex(m=>m.role==="Gate interception");
  assert.ok(index>0);
  assert.deepEqual(replay.moves[index].from,[50,-1355]);assert.deepEqual(replay.moves[index].to,replay.target);
  assert.deepEqual(replay.moves[index+1].to,replay.target);assert.equal(replay.moves[index+1].captured,"pawnsB");
  assert.deepEqual(replay.moves.at(-1).to,record.milestone.square);
  assert.equal(replay.moves.at(-1).captured,"pawnsB");

  const stock=await json("march-stock-gate.json");
  const full=await readMarchReplay(store,stock,stock.record);
  assert.equal(stock.record.prefix,13);
  assert.equal(full.moves[13].role,"Black deviation");
  for(const [ply,piece,captured,from] of [
    [187,"queensW","pawnsB",[139,-1352]],
    [188,"pawnsB","queensW",[138,-1355]],
    [189,"queensW","pawnsB",[139,-1351]]
  ]){
    const m=full.moves[ply-1];
    assert.deepEqual([m.piece,m.captured,m.from,m.to],[piece,captured,from,[139,-1356]]);
  }
  assert.equal(stock.record.milestone.ply,267);
  assert.deepEqual(full.moves.at(-1).to,[287,65]);
});
