import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {expandMarchRaidBranches} from "../../../src/review/march/captures/march-raid-replays.js";
import {expandMarchSacrifices} from "../../../src/review/march/captures/march-sacrifice-games.js";
import {expandVariedBlocks} from "../../../src/review/march/games/march-varied-blocks.js";
import {checkClockMarks,postContactBishopMoves} from "../../../tools/march/evidence/check-halt-clock-path.js";
import {clockArrival} from "../../../tools/march/fixtures/march-clock-arrival.js";
import {marchTraceStore} from "../../../tools/march/evidence/check-march-capture-traces.js";

const load=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name+".json",import.meta.url)));
const standard=expandMarchGames(await load("victory-march-games"));

test("the clock defense inventory counts a local bishop only after physical contact",async()=>{
  const record=standard.games.find(g=>g.id==="clock-gate"),position=standard.positions[record.position];
  const store=await marchTraceStore(position),moves=[...position.mainline.slice(0,record.prefix),...record.moves];
  const arrival=clockArrival(store,moves,record.activationPly);
  const first=Math.min(arrival.flank,arrival.belowLock,arrival.topPort),[x,y]=arrival.clock;
  const bishop={piece:"bishopsB",from:[x+8,y+22],to:[x+12,y+26]};
  const elsewhere={piece:"bishopsB",from:[x-10,y-10],to:[x-8,y-8]};
  const timeline=[...moves.slice(0,first-1),bishop,elsewhere,bishop];
  assert.equal(postContactBishopMoves(store,timeline,arrival),1);
});
for(const [filename,expand] of [["victory-march-games",()=>standard],["march-four-interiors",expandFourStateMarch],
  ["march-raid-branches",v=>expandMarchRaidBranches(standard,v)],
  ["march-opening-sacrifices",v=>expandMarchSacrifices(standard,v)],
  ["march-varied-blocks",v=>expandVariedBlocks(standard,v)]])
  test("actual five-square descent after a HALT clock contact in "+filename,async()=>{
    const data=expand(await load(filename));
    let completed=0;
    for(const record of data.games){
      const position=data.positions[record.position],store=await marchTraceStore(position);
      const moves=[...position.mainline.slice(0,record.prefix),...record.moves];
      const path=checkClockMarks(store,moves,record.activationPly);
      if(!path)continue;
      assert.ok(path.ok,record.id+" visited "+path.visited.length+" marked squares after ply "+path.first);
      if(!path.exit)continue;
      if(completed++===0){
        assert.equal(path.visited.length,5);
        assert.ok(!checkClockMarks(store,moves.slice(0,path.exit-1),record.activationPly).ok,
          "Reaching square 5 alone is insufficient until the actual downward exit.");
      }
    }
    assert.ok(completed>0);
  });
