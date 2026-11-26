import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {gateWitnessArrival,gateWitnessTarget} from "../../../src/review/march/captures/march-gate-witness.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";

test("the stock JZDEC pair opens the confined shelf and selects the defended pawn beside the entrance",async()=>{
  const json=async path=>JSON.parse(await readFile(new URL("../../../src/data/"+path,import.meta.url)));
  const prefix="positions/small-dec/";
  const [manifest,{templates},record]=await Promise.all([json(prefix+"manifest.json"),json("templates.json"),json("march-gate-witness.json")]);
  const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async([k,m])=>[k,await json(prefix+m.file)])));
  const store=new PositionStore(manifest,templates,"",chunks),{game,part}=await gateWitnessArrival(store);
  const policy=new WhiteStrategy(store),decisions=[];
  try{
    for(const move of record.moves){
      const opening=move.stage==="open-wall" && move.from.join()==="47,-1350";
      const breach=move.stage==="breach-wall" && move.to.join()===gateWitnessTarget.join();
      if(opening || breach){
        const plan=await policy.propose(game);
        assert.ok(plan.ok,plan.reason);
        assert.deepEqual([plan.marchStage,plan.from,plan.to],[move.stage,move.from,move.to]);
        assert.deepEqual(plan.marchGate.slice(1),[...part.slice(1),"interior-1"]);
        decisions.push(plan.marchStage);
        if(breach){
          assert.equal(await game.pieceAt(50,-1355),"pawnsB");
          assert.equal(plan.captured,"pawnsB");
          break;
        }
      }
      assert.ok((await game.move(move.from,move.to)).ok);
    }
    assert.deepEqual(decisions,["open-wall","breach-wall"]);
  }finally{policy.dispose();}
});
