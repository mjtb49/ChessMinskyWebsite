import assert from "node:assert/strict";
import {prepareReleaseEscape,releaseEscapeCases} from "../fixtures/march-release-escape.js";
import {haltClocks} from "../fixtures/march-clock-arrival.js";
import {marchDestination,nearestMarchHalt,lockFlankProgress} from "../../../src/march/routes/victory-march-destination.js";

const seeds=(await releaseEscapeCases(process.argv.includes("--full"))).filter(f=>f.source.startsWith("transitions/fifty_move_rule_gate"));
const summary=new Map();
let failed=0;
for(const seed of seeds){
  const counts=summary.get(seed.source)??{tested:0,captured:0,maxWhiteMoves:0};
  summary.set(seed.source,counts);counts.tested++;
  try{
    const {game,strategy,march,king}=await prepareReleaseEscape(seed);
    const sourceFile=march.part[2]+4,halt=nearestMarchHalt(game.store,sourceFile);
    const target=haltClocks(game.store).find(({file})=>file===halt[0]+22);
    assert.ok(target,"Missing bishop lock above the destination HALT clock");
    const locks=marchDestination(game.store).locks,opened=new Set();
    let lastFile=sourceFile;
    for(let turn=1;;turn++){
      assert.ok(turn<=100,"No physical lock capture within 100 White turns");
      const wait=[king[0],king[1]-1],out=await game.pieceAt(...king)==="kingsB";
      assert.ok((await game.move(out?king:wait,out?wait:king)).ok);
      const plan=await strategy.propose(game);assert.ok(plan.ok,plan.reason);
      assert.ok((await strategy.play(game,plan)).ok);
      assert.ok(game.halfmoves<100&&!game.outcome,"Clock or terminal outcome before the lock");
      if(plan.captured==="pawnsB"){
        for(const lock of locks){
          if(opened.has(lock)||lockFlankProgress(game,lock,march.ply).capture<0)continue;
          const file=lock[0]+4;
          assert.ok(file>=Math.min(lastFile,target.file)&&file<=Math.max(lastFile,target.file),
            "A newly attacked bishop lock lies away from HALT on file "+file);
          opened.add(lock);lastFile=file;
        }
      }
      if(opened.has(target.lock)){
        counts.captured++;counts.maxWhiteMoves=Math.max(counts.maxWhiteMoves,turn);break;
      }
    }
  }catch(error){failed++;console.error(seed.item.id,error.message);}
}
console.log(JSON.stringify(Object.fromEntries(summary),null,2));
if(failed)process.exitCode=1;
