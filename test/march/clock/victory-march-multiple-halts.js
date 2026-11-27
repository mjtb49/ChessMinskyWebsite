import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {SparseGame} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {readMarchReplay} from "../../../src/review/march/victory-march-review.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {twoHaltDefinition} from "../../../tools/march/fixtures/march-probe-machines.js";
import {checkClockMarks} from "../../../tools/march/evidence/check-halt-clock-path.js";
import {replayRecovery} from "../../../tools/march/probes/probe-march-recovery.js";

const pieces=JSON.parse(await readFile(new URL("../../../src/data/builder-pieces.json",import.meta.url)));

test("a compulsory remote bishop capture can activate an outer HALT wall before the king is reachable",async t=>{
  // The previous wall's visitor blocks the new departure file. Searching
  // every receiving file before parking her exhausted the full-game
  // query allowance before that decision finished.
  const segment=PositionStore.prototype.firstOccupiedOnSegment;
  let segmentQueries=0;
  PositionStore.prototype.firstOccupiedOnSegment=function(...args){
    assert.ok(++segmentQueries<=100000,"The march repeated too many physical segment queries.");
    return segment.apply(this,args);
  };
  t.after(()=>{PositionStore.prototype.firstOccupiedOnSegment=segment;});
  const replay=await replayRecovery("halt-cap-approach");
  assert.equal(replay.outcome,"White captured the king",replay.detail);
  assert.equal(replay.firstDeviation,94);
  assert.equal(replay.firstChangedWhitePly,undefined);
});

for(const clock of [false,true])for(const branch of [0,1]){
  test(`JZDEC branch ${branch} reaches its own king after a Black deviation with two HALTs, clock ${clock}`,async()=>{
    const definition=twoHaltDefinition(branch,clock);
    const {manifest,templates,chunks}=await createCustomPosition(definition,"multi-halt",pieces);
    const store=new PositionStore(manifest,templates,"",chunks);
    const game=new SparseGame(store),playback=await MachinePlayback.attach(game),strategy=new WhiteStrategy(store);
    assert.equal(manifest.kings.black.length,2);
    const target=manifest.kings.black[branch],other=manifest.kings.black[1-branch],lower=[other[0],other[1]-1];
    try {
      // Take the authored branch all the way to its own transition exit.
      while(game.turn!=="B" || !playback.active.instance.binding.id.startsWith("transition-arrive-")){
        assert.ok(game.history.length<160);
        const step=await playback.next();
        assert.ok(step.ok,step.message);
      }
      const prefix=game.history.length;
      // Moving the other king is a real missed defense. Both original kings
      // stay on the board while White releases a wall queen and breaks the lock.
      assert.ok(playback.choices.every(m=>m.from.join()!==other.join()));
      let brokeLock=false;
      // A clocked HALT can require two physical helper releases between
      // the lock breach and the king. Bound the whole game separately from
      // the fifty-move deadline, which applies after every actual ply.
      const budget=clock?160:120;
      while(!game.outcome && game.history.length<prefix+budget) {
        if(game.turn==="B"){
          const upper=await game.pieceAt(...other)==="kingsB";
          const wait=await game.move(upper?other:lower,upper?lower:other);
          assert.ok(wait.ok,wait.message);
        }else{
          const move=await strategy.propose(game,{playback});
          assert.ok(move.ok,move.reason);
          const played=await strategy.play(game,move);
          assert.ok(played.ok,played.message);
          if(move.marchStage==="bishop-lock" && move.captured==="pawnsB"){
            assert.equal(game.outcome,null);
            assert.equal(played.marchMilestone,undefined);
            brokeLock=true;
          }
        }
        assert.ok(game.halfmoves<100);
      }
      assert.ok(brokeLock);
      const {activations}=await victoryMarchState(game);
      assert.ok(activations.length>0);
      assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
      if(clock){
        const marks=checkClockMarks(store,game.history,activations[0].ply+1);
        assert.equal(marks?.visited.length,5);
        assert.ok(marks.exit);
      }
      const last=game.history.at(-1);
      assert.equal(last.captured,"kingsB");
      assert.deepEqual(last.to,target);
      assert.ok(await game.pieceAt(...other)==="kingsB" || await game.pieceAt(...lower)==="kingsB");

      const moves=game.history.map((m,i)=>({from:m.from,to:m.to,piece:m.piece,captured:m.captured,
        halfmoveClock:i+1===game.history.length?game.halfmoves:game.history[i+1].before.halfmoves}));
      const replay=await readMarchReplay(store,{mainline:moves.slice(0,prefix)},
        {moves:moves.slice(prefix),prefix,outcome:"White captured the king"});
      assert.deepEqual(replay.target,target);
      assert.deepEqual(replay.positions.at(-1).outcome,game.outcome);
      game.undo();
      assert.equal(game.outcome,null);
      assert.equal(await game.pieceAt(...target),"kingsB");
      const again=await strategy.proposeKingCapture(game);
      assert.deepEqual(again.to,target);
      assert.ok((await strategy.play(game,again)).ok);
    } finally {strategy.dispose();}
  });
}

test("a machine made entirely of HALT states enters the selected king's chamber",async()=>{
  for(const start of ["First","Second"]){
    const definition={name:"Both HALT immediately",start,registers:[["0",0],["1",0],["2",0]],
      fiftyMoveRule:true,states:["First","Second"].map(name=>({name,instruction:["halt"]}))};
    const {manifest,templates,chunks}=await createCustomPosition(definition,"only-halts",pieces);
    const game=new SparseGame(new PositionStore(manifest,templates,"",chunks)),playback=await MachinePlayback.attach(game);
    for(let n=0;n<40&&!game.outcome;n++){
      const result=await playback.next();
      assert.ok(result.ok,result.message);
    }
    const index=start==="First"?0:1;
    assert.equal(game.outcome?.winner,"W");
    assert.equal(game.history.at(-1).to[0],manifest.kings.black[index][0]);
    assert.equal(await game.pieceAt(...manifest.kings.black[1-index]),"kingsB");
  }
});
