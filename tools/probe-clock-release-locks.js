import assert from "node:assert/strict";
import {prepareReleaseEscape,releaseEscapeCases} from "./march-release-escape.js";
import {marchDestination,lockFlankProgress} from "../dist/victory-march-destination.js";

const seeds=(await releaseEscapeCases(process.argv.includes("--full"))).filter(f=>f.source.startsWith("transitions/fifty_move_rule_gate"));
const summary=new Map();
let failed=0;
for(const seed of seeds){
  const counts=summary.get(seed.source)??{tested:0,captured:0,maxWhiteMoves:0};
  summary.set(seed.source,counts);counts.tested++;
  try{
    const {game,strategy,march,king}=await prepareReleaseEscape(seed);
    const [,i,x,y]=march.part,lock=marchDestination(game.store).locks.find(([u,v])=>u===x&&v===y+game.store.templates[i].height);
    assert.ok(lock,"Missing bishop lock above the released clock gate");
    for(let turn=1;;turn++){
      assert.ok(turn<=100,"No physical lock capture within 100 White turns");
      const wait=[king[0],king[1]-1],out=await game.pieceAt(...king)==="kingsB";
      assert.ok((await game.move(out?king:wait,out?wait:king)).ok);
      const plan=await strategy.propose(game);assert.ok(plan.ok,plan.reason);
      assert.ok((await strategy.play(game,plan)).ok);
      assert.ok(game.halfmoves<100&&!game.outcome,"Clock or terminal outcome before the lock");
      if(lockFlankProgress(game,lock,march.ply).capture>=0){
        counts.captured++;counts.maxWhiteMoves=Math.max(counts.maxWhiteMoves,turn);break;
      }
    }
  }catch(error){failed++;console.error(seed.item.id,error.message);}
}
console.log(JSON.stringify(Object.fromEntries(summary),null,2));
if(failed)process.exitCode=1;
