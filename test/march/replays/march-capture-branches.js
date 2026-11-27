import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {captureBranchBoard,captureBranchPoints,injectRegisterCapture,runCaptureBranch} from "../../../src/review/march/captures/march-capture-branch.js";
import {readMarchReplay} from "../../../src/review/march/victory-march-review.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {readMarchGameSource} from "../../../tools/march/fixtures/march-game-source.js";
import {packMarchGames} from "../../../src/review/march/march-game-library.js";

const wire=await readMarchGameSource(new URL("../../../src/data/victory-march-games.json",import.meta.url));
const games=JSON.parse(wire),load=async file=>JSON.parse(await readFile(new URL("../../../src/data/"+file,import.meta.url)));
const pieces=await load("builder-pieces.json"),stores=new Map();
async function board(record){
  const position=games.positions[record.position];
  if(!stores.has(record.position)){
    const built=await createCustomPosition(position.definition,"victory-march-probe",pieces);
    stores.set(record.position,new PositionStore(built.manifest,built.templates,"",built.chunks));
  }
  return captureBranchPoints(stores.get(record.position),position,record);
}

test("the capture inventory includes every eligible single interruption in every base game",async()=>{
  const report=await load("march-capture-tests.json");
  assert.deepEqual(packMarchGames(games,{shareReasonPatterns:true}),await load("victory-march-games.json"));
  assert.equal(report.sourceSha256,createHash("sha256").update(wire).digest("hex"));
  assert.deepEqual(report.inventory.map(row=>row.game),games.games.map(g=>g.id));
  const counts={};
  for(const row of report.inventory){
    const record=games.games.find(g=>g.id===row.game),{points}=await board(record);
    assert.equal(row.eligible,points.length);
    assert.deepEqual(row.points.filter(p=>!p.chain).map(p=>p.ply),points);
    for(const p of row.points){
      assert.ok(points.includes(p.ply));
      assert.ok(p.outcome);
      assert.ok(p.registers>=1&&p.registers<=3&&p.plies>0&&p.plies<=report.maxPlies);
      counts[p.outcome]=(counts[p.outcome]??0)+1;
      if(!["White captured the king","Bishop-lock pawn captured"].includes(p.outcome))assert.ok(p.reason);
    }
  }
  assert.deepEqual(counts,report.outcomes);
  assert.equal(report.pending,0);
  assert.equal(report.executed,Object.values(counts).reduce((sum,n)=>sum+n,0));
});

test("synthetic captures debit a real register and are confined to a labelled test replay",async()=>{
  const record=games.games.find(g=>g.id==="critical-crossing");
  const {game,points}=await board(record),ply=points[0],before=captureBranchBoard(game,ply);
  const from=machineSnapshot(before.store.manifest,before.history).positions[1];
  await assert.rejects(injectRegisterCapture(before,3));
  const move=await injectRegisterCapture(before,0);
  assert.deepEqual(move.from,from);assert.equal(await before.pieceAt(...from),null);
  assert.equal(move.to.join(),game.history[ply-1].to.join());assert.equal(before.halfmoves,0);
  let branch={...record,outcome:"Diagnostic position",moves:[...record.moves.slice(0,ply-record.prefix),move]};
  await assert.rejects(readMarchReplay(game.store,games,branch),/synthetic/);
  await readMarchReplay(game.store,games,{...branch,synthetic:true});
  const row=(await load("march-capture-tests.json")).inventory.find(r=>r.game===record.id);
  const point=row.points.find(p=>p.chain);
  const replay=await runCaptureBranch(game,record,point.ply,{chain:true});
  assert.equal(replay.outcome,point.outcome);assert.equal(replay.moves.length,point.plies);
  assert.equal(replay.simulated,point.registers);
  const captures=replay.moves.filter(m=>Number.isInteger(m.syntheticRegister));
  assert.equal(new Set(captures.map(m=>m.syntheticRegister)).size,captures.length);
});

test("all three distinct registers physically enter the chosen block and interfere with the descent",async()=>{
  for(const [name,rays] of [["three-register-logic","B"],["three-register-lower","R"]]){
    const record=games.games.find(g=>g.id===name),{game}=await board(record),entered=new Set();
    for(let i=0;i<record.moves.length;i++){
      const m=record.moves[i];if(m.role!=="Register incursion")continue;
      const positions=machineSnapshot(game.store.manifest,game.history.slice(0,record.prefix+i)).positions.slice(1);
      const id=positions.findIndex(at=>at&&at.join()===m.from.join());assert.ok(id>=0);entered.add(id);
      assert.ok(game.store.manifest.registerRays[rays].some(([x,y,dx,dy])=>[m.from,m.to].every(p=>(p[0]-x)*dy===(p[1]-y)*dx)));
    }
    assert.equal(entered.size,3);
    assert.ok(record.moves.some(m=>m.interference?.kind==="block"||m.interference?.kind==="capture"));
    assert.equal(record.moves.at(-1).captured,"kingsB");
  }
});

test("a resumed capture branch validates the historical actors, clocks and unique synthetic register identities",async()=>{
  const record=games.games.find(g=>g.id==="critical-crossing"),base=await board(record);
  const ply=base.points[0],options={chain:true,limit:10};
  const uninterrupted=await runCaptureBranch(base.game,record,ply,options);
  const verifiedPrefix=uninterrupted.moves.slice(0,5);
  assert.ok(verifiedPrefix.length>=3&&Number.isInteger(verifiedPrefix[0].syntheticRegister));
  const resumed=await runCaptureBranch(base.game,record,ply,{...options,verifiedPrefix});
  assert.deepEqual(resumed,uninterrupted);
  const invalid=structuredClone(verifiedPrefix);invalid[0].halfmoveClock++;
  await assert.rejects(runCaptureBranch(base.game,record,ply,{...options,verifiedPrefix:invalid}),/clock changed/);
});
