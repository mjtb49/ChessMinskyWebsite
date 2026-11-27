import assert from "node:assert/strict";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {largeMarchDefinition} from "../../../tools/march/fixtures/march-probe-machines.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {readMarchReplay} from "../../../src/review/march/victory-march-review.js";
import {marchMoveAllowed} from "../../../src/march/victory-march.js";
import {marchTravellingSquares} from "../../../src/march/routes/victory-march-route.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {hasQueenGuard} from "../../../src/review/march/departures/march-exit-checks.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";

const load=async name=>JSON.parse(await readFile(new URL(`../../../src/data/${name}.json`,import.meta.url)));
const [collection,pieces]=await Promise.all([load("victory-march-games").then(expandMarchGames),load("builder-pieces")]);
const travelStages=new Set(["leave-wall","leave-upper-wall","clear-upper-exit","escort-wall","breach-wall","clear-pawn-file","exterior"]);

async function finishExteriorExchange(game,strategy,block,counterattack){
  async function takeRegister(target){
    const reply=await strategy.propose(game);
    assert.ok(reply.ok,reply.reason);
    assert.deepEqual([reply.captured,reply.to],["queensB",target]);
    assert.ok((await strategy.play(game,reply)).ok);
  }
  await takeRegister(block.to);
  assert.equal(await hasQueenGuard(game,block.to),false);
  assert.equal(await game.pieceAt(...counterattack.to),"queensW");
  assert.ok((await game.move(counterattack.from,counterattack.to)).ok);
  await takeRegister(counterattack.to);
  for(let ply=0;ply<200&&!game.outcome;ply++){
    const move=game.turn==="B"?await proposeDeviatorWait(game):await strategy.propose(game);
    assert.ok(move.ok,move.reason);
    const played=game.turn==="B"?await game.move(move.from,move.to):await strategy.play(game,move);
    assert.ok(played.ok,played.message);
  }
  assert.equal(game.history.at(-1).captured,"kingsB");
}
for(const [id,count,region] of [
  ["nice-5-logic",5,"logic"],["nice-5-roof",5,"exterior"],["number-9-register",9,"register"],
  ["collatz-13-exterior",13,"exterior"],["collatz-20-crossing",20,"logic"],
]){
  test(`the ${count}-state replay physically disrupts the escort in the ${region} and reaches HALT`,async()=>{
    const record=collection.games.find(g=>g.id===id);
    assert.ok(record,id);
    const {definition,mainline}=collection.positions[record.position];
    assert.deepEqual(definition,await largeMarchDefinition(record.position));
    assert.equal(definition.states.length,count);
    const {manifest,templates,chunks}=await createCustomPosition(definition,"victory-march-probe",pieces);
    const store=new PositionStore(manifest,templates,"",chunks),game=new SparseGame(store);
    const strategy=new WhiteStrategy(store),moves=[...mainline.slice(0,record.prefix),...record.moves];
    const events=record.moves.map(m=>m.interference).filter(Boolean);
    assert.ok(events.some(e=>e.kind==="block" && e.phase===region));
    if(id!=="nice-5-roof")assert.ok(events.some(e=>e.kind==="capture"));
    assert.equal(record.outcome,"White captured the king");
    const blocked=moves.findIndex(m=>m.interference?.kind==="block");
    const block=moves[blocked];
    if(id==="nice-5-logic"){
      const edited=structuredClone(record),marked=edited.moves.find(m=>m.interference?.kind==="block");
      marked.interference.intended.to=marked.to;
      await assert.rejects(readMarchReplay(store,collection,edited),/No clear White ray to block/);
    }
    if(id==="collatz-20-crossing") {
      const [first,second,partner]=moves.slice(blocked+1,blocked+4);
      assert.deepEqual([first.captured,second.captured,partner.captured],["queensB","queensW","queensB"]);
      assert.ok([first,second,partner].every(m=>m.to.join()===block.to.join()));
      assert.equal(second.interference?.phase,"logic");
    }
    try {
      for(const [index,move] of moves.entries()){
        if(move.piece==="queensW" && travelStages.has(move.stage)){
          assert.ok(await marchMoveAllowed(game,move,await victoryMarchState(game),
            {travelling:true,localGate:move.marchGate,invariants:await strategy.worldInvariants()}),`Unsafe travelling queen on ply ${index+1}`);
        }
        const event=move.interference;
        if(event){
          assert.ok(index>=record.activationPly);
          const march=await victoryMarchState(game);
          const travellers=marchTravellingSquares(game,march);
          const at=event.kind==="block"?event.intended.from:move.to;
          assert.ok(travellers.some(p=>p.join()===at.join()),`A travelling queen is involved at ply ${index+1}`);
          if(event.kind==="block"){
            const reference=new SparseGame(store);
            reference.restore(game.snapshot());reference.history=[...game.history];
            assert.ok((await reference.move(event.referenceReply.from,event.referenceReply.to)).ok);
            const plan=await strategy.propose(reference);
            assert.ok(plan.ok,plan.reason);
            // In the historical 13-state position the second register is
            // already on a traveller's rank while the first register waits.
            if(id==="collatz-13-exterior")assert.deepEqual([plan.captured,plan.to],["queensB",moves[index+2].from]);
            else assert.deepEqual({from:plan.from,to:plan.to},event.intended);
          }
        }
        const played=await game.move(move.from,move.to);
        assert.ok(played.ok,played.message);
        if(event){
          if(event.kind==="block"){
            const {from,to}=event.intended;
            assert.equal(await game.validatePattern("queensW",from,to,await game.pieceAt(...to)),false);
            if(id==="collatz-13-exterior"){
              const counterattack=moves[index+2];
              assert.equal(counterattack.interference.kind,"capture");
              await finishExteriorExchange(game,strategy,move,counterattack);
              break;
            }
            if(id==="collatz-20-crossing"){
              const defender=moves[index+2].from;
              assert.equal(await game.pieceAt(...defender),"queensB");
              assert.equal(await game.validatePattern("queensB",defender,move.to,"queensB"),true,
                "The second register already guards the blocking queen");
            }
          }
          const actual=await strategy.propose(game);
          assert.ok(actual.ok,actual.reason);
          assert.deepEqual({from:actual.from,to:actual.to},event.alternative);
          assert.deepEqual([actual.from,actual.to],[moves[index+1].from,moves[index+1].to]);
        }
      }
      assert.equal(game.outcome?.winner,"W");
    }finally{strategy.dispose();}
  });
}
