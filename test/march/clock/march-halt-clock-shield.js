import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {clockKingWait} from "../../../src/review/march/games/march-clock-branches.js";
import {clockReviewGames} from "../../../src/review/march/games/march-four-alternatives.js";
import {forkMarchGame} from "../../../src/march/victory-march-history.js";
import {MARCH_CLOCK_RESET_HALFMOVES} from "../../../src/march/victory-march.js";
import {checkClockMarks} from "../../../tools/march/evidence/check-halt-clock-path.js";
import {haltClockFixture} from "../../../tools/march/probes/probe-halt-clock-defenses.js";

test("the marked HALT-clock route survives a bishop taking or declining either shielding pawn",async t=>{
  const f=await haltClockFixture(493),wire=JSON.parse(await readFile(new URL("../../../src/data/march-halt-clock.json",import.meta.url)));
  const ref=clockReviewGames(f.data,wire).find(g=>g.id==="halt-clock-wait");
  const prefix=ref.moves.slice(ref.start-ref.prefix),g=f.base;
  const gates=[
    {name:"upper",turn:14,bishop:[12,26],strike:[8,22],shield:[7,23]},
    {name:"lower",turn:33,bishop:[10,14],strike:[14,10],shield:[15,11]}
  ];
  async function white(board){
    const w=await f.policy.propose(board);
    assert.ok(w.ok&&!w.priorInvariantFailure,`White ply ${board.history.length+1}: ${w.reason}`);
    const played=await f.policy.play(board,w);assert.ok(played.ok,played.message);assert.ok(board.halfmoves<100);
    return w;
  }
  try{
    for(const gate of gates)for(const offset of [0,1]){
      const target=ref.start+2*(gate.turn+offset);
      while(g.history.length<target){
        const m=prefix[g.history.length-ref.start];
        const played=await g.move(m.from,m.to);assert.ok(played.ok,played.message);
        assert.equal(g.history.at(-1).captured,m.captured??null);
      }
      for(const response of ["bishop takes","Black waits","bishop takes after clock reset"])await t.test(gate.name+" at ply "+target+", "+response,async()=>{
        const board=forkMarchGame(g);
        const bishop=f.world(gate.bishop),strike=f.world(gate.strike),shield=f.world(gate.shield);
        assert.equal(await board.pieceAt(...shield),"pawnsW");
        assert.ok((await board.move(bishop,strike)).ok);
        if(response==="bishop takes after clock reset")board.halfmoves=MARCH_CLOCK_RESET_HALFMOVES;
        await white(board);
        if(response==="bishop takes after clock reset")assert.equal(board.halfmoves,0);
        if(response!=="Black waits"){
          const black=await board.move(strike,shield);assert.ok(black.ok,black.message);
          assert.equal(board.history.at(-1).captured,"pawnsW");
          const reply=await white(board);
          assert.equal(reply.captured,"bishopsB");assert.deepEqual(reply.to,shield);
        }
        for(let n=0;n<100&&!board.outcome;n++){
          const wait=await clockKingWait(f,board);
          assert.ok((await board.move(wait.from,wait.to)).ok);
          await white(board);
        }
        assert.equal(board.outcome?.winner,"W");assert.equal(board.history.at(-1).captured,"kingsB");
        const marks=checkClockMarks(f.store,board.history,ref.activationPly,f.arrival);
        assert.ok(marks?.ok&&marks.exit&&marks.visited.length===5);
      });
    }
  }finally{f.policy.dispose();}
});
