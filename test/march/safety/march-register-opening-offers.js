import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {expandMarchSacrifices} from "../../../src/review/march/captures/march-sacrifice-games.js";
import {captureBranchBoard,captureBranchPoints,injectRegisterCapture,runCaptureBranch} from "../../../src/review/march/captures/march-capture-branch.js";
import {hasQueenGuard} from "../../../src/review/march/departures/march-exit-checks.js";
import {openingSacrificeCases,playOpeningSacrifice} from "../../../tools/march/fixtures/march-opening-sacrifice-cases.js";

for(const scenario of openingSacrificeCases)test(scenario[0],async()=>{
  const game=await playOpeningSacrifice(scenario);
  assert.equal(game.moves[2].role,"Register sacrifice");
  assert.equal(game.moves[3].piece,scenario[7]);
  assert.equal(game.moves[3].captured,"queensB");
  assert.equal(game.moves.at(-1).captured,"kingsB");
});

test("after the final two register interceptions a replacement pair refills the lower diagonal and captures the king",async()=>{
  const json=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name+".json",import.meta.url)));
  const [base,sacrifices,pieces]=await Promise.all([json("victory-march-games"),json("march-opening-sacrifices"),json("builder-pieces")]);
  const library=expandMarchSacrifices(expandMarchGames(base),sacrifices),record=library.games.find(r=>r.id==="three-register-logic-exit-offer");
  const position=library.positions[record.position],built=await createCustomPosition(position.definition,"victory-march-probe",pieces);
  const store=new PositionStore(built.manifest,built.templates,"",built.chunks),{game,points}=await captureBranchPoints(store,position,record);
  const ply=111;assert.ok(points.includes(ply));
  const branch=await runCaptureBranch(game,record,ply,{chain:true});
  assert.equal(branch.simulated,2);
  const i=branch.moves.findIndex(m=>m.stage==="refill-floor-diagonal");
  assert.ok(i>0);
  const refill=branch.moves[i],escort=branch.moves[i+2];
  assert.deepEqual([refill.from,refill.to,escort.from,escort.to],[[165,-262],[166,-262],[166,-262],[167,-263]]);
  const probe=captureBranchBoard(game,ply),lead=[168,-264];
  for(const m of branch.moves.slice(0,i+3)){
    if(m===refill)assert.ok(await hasQueenGuard(probe,lead));
    if(Number.isInteger(m.syntheticRegister))await injectRegisterCapture(probe,m.syntheticRegister);
    else assert.ok((await probe.move(m.from,m.to)).ok);
    if(m===refill||m===escort){
      assert.equal(await probe.pieceAt(...lead),"queensW");
      assert.ok(await hasQueenGuard(probe,lead));assert.ok(await hasQueenGuard(probe,m.to));
    }
  }
  assert.ok(!branch.invariantFailure);
  assert.equal(branch.outcome,"White captured the king");assert.equal(branch.moves.at(-1).captured,"kingsB");
});
