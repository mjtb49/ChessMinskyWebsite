import assert from "node:assert/strict";
import test from "node:test";
import {marchTravellingSquares,nativeMarchQueen} from "../../../src/march/routes/victory-march-route.js";
import {marchExchangeState} from "../../../src/march/victory-march.js";
import {originalMarchSquare,victoryMarchState} from "../../../src/march/victory-march-state.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {replayJzdecMarch} from "../../helpers/march-replay.js";
import {replayRecovery} from "../../../tools/march/probes/probe-march-recovery.js";

const registerA=[1185,-1370],registerB=[-323,-1369];

test("a native recapture inside an adjacent side-wall rank keeps the physical sortie through that rank",async()=>{
  const result=await replayRecovery("side-wall-rank-recapture",true);
  assert.equal(result.outcome,"White captured the king",result.detail);
  assert.equal(result.firstChangedWhitePly,undefined);
  const moves=result.moves.split("|");
  assert.equal(moves[142],"1076,-1477>1075,-1476","An adjacent rank opens the face diagonally");
  assert.equal(moves[154],"1076,-1476>1076,-1475","The new native queen recaptures inside the perimeter");
  assert.equal(moves[156],"1073,-2717>1073,-2716","The opening's surviving visitor already cleared the receiving pawn file");
});

async function openPerimeter({target,staging,step,source}){
  const game=await replayJzdecMarch(165),strategy=new WhiteStrategy(game.store);
  const [x,y]=target,origins=[[x,y+1],[x-step,y+2]];
  async function play(from,to){
    const result=await game.move(from,to);
    assert.ok(result.ok,`Ply ${game.history.length+1}: ${from} to ${to}. ${result.message}`);
    return game.history.at(-1);
  }
  await play([-242,-1368],staging);
  await play([185,-1308],[185,-1307]);
  assert.equal((await play(staging,target)).captured,"rooksW");
  const capture=await strategy.propose(game);
  assert.deepEqual([capture.from,capture.to,capture.captured],[origins[0],target,"queensB"]);
  await play(capture.from,capture.to);
  await play([1182,-1367],registerA);
  const march=await victoryMarchState(game);
  assert.equal(game.store.templates[march.part[1]].source,source);
  return {game,strategy,play,march,origins};
}

for(const edge of [
  {side:"left",source:"misc/wall_hole_r.txt",step:-1,staging:[-242,-1366],target:[-24,-1148]},
  {side:"right",source:"misc/wall_hole_l.txt",step:1,staging:[1246,-1368],target:[376,-498]},
]){
  const {side,step,target:[x,y]}=edge;
  test(`a register taking the ${side} perimeter rook releases an escorted pair that opens the transition roof`,async()=>{
    const {game,strategy,play,march,origins}=await openPerimeter(edge);
    try{
      const stages=[],departures=[];
      for(let white=0;white<40;white++){
        const prior=game.history.at(-1),move=await strategy.propose(game);
        assert.ok(move.ok,move.reason);
        stages.push(move.marchStage);
        if(move.marchStage==="leave-side-wall")departures.push(originalMarchSquare(game,move.from,"queensW"));
        await play(move.from,move.to);
        if(move.marchStage==="leave-side-wall"){
          assert.ok((move.to[0]-x)*step>0);
          assert.ok(marchTravellingSquares(game,march).some(p=>p.join()===move.to.join()));
        }
        const current=await victoryMarchState(game);
        if(current.ply!==march.ply){
          assert.equal(game.store.templates[current.part[1]].source,"misc/wall_horizontal.txt");
          assert.deepEqual(departures,origins);
          assert.deepEqual(stages.slice(0,4),["clear-guardian","guard-side-wall","leave-side-wall","leave-side-wall"]);
          assert.ok(stages.includes("exterior"));
          assert.deepEqual(stages.slice(-5),["breach-wall","clear-pawn-file","push-wall-pawn","clear-guardian","activate-wall"]);
          return;
        }
        await play(prior.to,prior.from);
      }
      assert.fail("The pair did not release the roof");
    }finally{strategy.dispose();}
  });

  test(`the ${side} perimeter sends a fresh native pair after both exterior travellers are captured`,async t=>{
    const {game,strategy,play,march}=await openPerimeter(edge);
    // The left exterior path turns horizontally before climbing. On the
    // right the first visitor crosses the register diagonal immediately.
    const landing=step<0?[x+24*step,y-4]:[x+5*step,y-5];
    const [tx,ty]=landing;
    const first=step<0?[tx,registerA[1]]:[registerA[0],ty];
    const second=step<0?[tx+step*(ty-registerB[1]),registerB[1]]:[tx,registerB[1]];
    const alternate=step<0?[second[0]+step,second[1]-1]:[tx,second[1]+1];
    const departures=new Set();
    let secondAt=second,interceptions=0,roofOpened=false;
    try{
      for(let turn=1;turn<=60;turn++){
        const move=await strategy.propose(game);
        assert.ok(move.ok,move.reason);
        assert.ok(!move.priorInvariantFailure,move.priorInvariantFailure);
        if(move.marchStage==="leave-side-wall"){
          assert.ok(nativeMarchQueen(game,march,move.from));
          assert.ok((move.to[0]-x)*step>0);
          departures.add(originalMarchSquare(game,move.from,"queensW").join());
        }
        const played=await play(move.from,move.to);
        if(move.marchMilestone){
          assert.deepEqual([game.history.length,played.captured,played.to],
            [move.marchMilestone.ply,"pawnsB",move.marchMilestone.square]);
          assert.equal(roofOpened,true);
          assert.equal(interceptions,2);
          assert.equal(departures.size,4);
          t.diagnostic(`The ${side} replacements reached the lock pawn on ply ${game.history.length}.`);
          return;
        }
        const active=await victoryMarchState(game);
        if(active.ply!==march.ply && game.store.templates[active.part[1]].source==="misc/wall_horizontal.txt")roofOpened=true;

        if(turn===1)await play(registerA,first);
        else if(turn===2)await play(registerB,second);
        else if(interceptions===0 && move.to.join()===landing.join()){
          assert.equal(departures.size,2);
          assert.equal((await play(first,landing)).captured,"queensW");
          assert.ok((await marchExchangeState(game,march)).pending.has(landing.join()));
          interceptions++;
        }else if(interceptions===1){
          assert.deepEqual([move.to,move.captured],[landing,"queensB"]);
          assert.ok((await marchExchangeState(game,march)).survivors.has(landing.join()));
          assert.equal((await play(secondAt,landing)).captured,"queensW");
          assert.ok((await marchExchangeState(game,march)).lost.has(game.history.length-1));
          interceptions++;
        }else if(interceptions===0){
          const next=secondAt===second?alternate:second;
          await play(secondAt,next);
          secondAt=next;
        }else{
          const wait=await proposeDeviatorWait(game);
          assert.ok(wait.ok,wait.reason);
          await play(wait.from,wait.to);
        }
      }
      assert.fail("The fresh pair did not reach the transition lock");
    }finally{strategy.dispose();}
  });
}
