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
import {haltClockFixture} from "../../../tools/march/probes/probe-halt-clock-defenses.js";

const load=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name+".json",import.meta.url)));
const standard=expandMarchGames(await load("victory-march-games"));

test("the HALT pawn can end the game during a quiet clock approach",async()=>{
  const f=await haltClockFixture(189),game=f.base;
  try{
    const start=game.history.length;
    for(const [from,to] of [[[25,20],[25,19]],[[27,51],[27,50]],[[25,18],[25,17]]]){
      const black=await game.move(from,to);
      assert.ok(black.ok,black.message);
      const reply=await f.policy.propose(game);
      assert.ok(reply.ok&&!reply.priorInvariantFailure,reply.reason);
      assert.ok((await f.policy.play(game,reply)).ok);
    }
    assert.equal(game.outcome?.winner,"W");
    assert.ok(game.history.slice(start).some(m=>m.piece==="queensW"&&!m.captured));
    assert.equal(game.history.at(-1).piece,"pawnsW");
    const check=moves=>checkClockMarks(f.store,moves,f.record.activationPly,f.arrival);
    assert.equal(check(game.history).exit,null);
    assert.equal(check(game.history).earlyKingCapture,true);
    assert.ok(check(game.history).ok);
    // Corrupt the trace with a skipped lower exit. A later pawn win must
    // leave the recorded route error visible.
    const invalid=[...game.history.slice(0,-2),{from:f.world([4,26]),to:f.world([4,-1]),piece:"queensW"},...game.history.slice(-2)];
    assert.equal(check(invalid).prematureExit,invalid.length-2);
    assert.equal(check(invalid).ok,false);
  }finally{f.policy.dispose();}
});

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
