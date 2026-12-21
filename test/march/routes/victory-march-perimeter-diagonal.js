import assert from "node:assert/strict";
import test from "node:test";
import {marchTravellingSquares,nativeMarchQueen} from "../../../src/march/routes/victory-march-route.js";
import {marchExchangeState} from "../../../src/march/victory-march.js";
import {originalMarchSquare,victoryMarchState} from "../../../src/march/victory-march-state.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {replayJzdecMarch} from "../../helpers/march-replay.js";
import {replayRecovery} from "../../../tools/march/probes/probe-march-recovery.js";
import {loadGames,replayGame} from "../../../tools/march/probes/probe-march-counterplay.js";
import {captureBranchBoard} from "../../../src/review/march/captures/march-capture-branch.js";
import {playToReunion,reunionGames} from "../../../tools/march/probes/probe-march-escort-reunions.js";

const registerA=[1185,-1370],registerB=[-323,-1369];

for(const seed of reunionGames){
  const {id,start}=seed;
  test(`the exterior pair can reunite while an earlier recapturer remains apart in ${id}`,async t=>{
    const {game:base}=await replayGame(id,(await loadGames()).library);
    const game=captureBranchBoard(base,start),white=new WhiteStrategy(game.store);
    t.after(()=>white.dispose());
    await playToReunion(game,white,seed);
    for(let turn=0;turn<110;turn++){
      const wait=await proposeDeviatorWait(game);
      assert.ok(wait.ok,wait.reason);
      assert.ok((await game.move(wait.from,wait.to)).ok);
      const reply=await white.propose(game);
      assert.ok(reply.ok,reply.reason);
      assert.ok(!reply.priorInvariantFailure,reply.priorInvariantFailure?.reason);
      if(turn===0)assert.equal(reply.marchStage,"rejoin-escort");
      assert.ok((await white.play(game,reply)).ok);
      if(game.outcome){
        assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
        return;
      }
    }
    assert.fail("White did not reach a Black king");
  });
}

const upperRaids=[
  [registerA,[-238,-1370]], [[-242,-1368],[-242,-1366]], [[-242,-1366],[-24,-1148]],
  [[-238,-1370],[-25,-1157]], [registerB,[-323,-1366]], [[-323,-1366],[-25,-1068]],
];

async function upperRaidOrWait(game,turn){
  const wait=upperRaids[turn]?null:await proposeDeviatorWait(game);
  const [from,to]=upperRaids[turn]??[wait.from,wait.to];
  const black=await game.move(from,to);
  assert.ok(black.ok,black.message);
}

test("register raids can release a pair through the upper face of the outer perimeter",async t=>{
  const game=await replayJzdecMarch(147),white=new WhiteStrategy(game.store);
  t.after(()=>white.dispose());
  const exits=[],registerCaptures=[];
  let exterior=false;
  for(let turn=0;turn<60;turn++){
    await upperRaidOrWait(game,turn);
    const reply=await white.propose(game);
    assert.ok(reply.ok,reply.reason);
    assert.ok(!reply.priorInvariantFailure,reply.priorInvariantFailure?.reason);
    if(reply.captured==="queensB")registerCaptures.push(reply.to);
    if(reply.marchStage==="leave-upper-wall")exits.push(reply.from);
    if(reply.marchStage==="exterior"){
      assert.equal(exits.length,2);
      exterior=true;
    }
    assert.ok((await white.play(game,reply)).ok);
    if(reply.marchMilestone){
      assert.equal(reply.captured,"pawnsB");
      assert.equal(exterior,true);
      assert.deepEqual(registerCaptures,[[-24,-1148],[-25,-1157],[-25,-1068]]);
      return;
    }
  }
  assert.fail("The upper-face pair did not reach a lock pawn");
});

test("replacement queens follow their own side of a perimeter roof after the first visitor is captured",async t=>{
  const game=await replayJzdecMarch(147),white=new WhiteStrategy(game.store);
  t.after(()=>white.dispose());
  for(let turn=0;game.history.length<163;turn++){
    await upperRaidOrWait(game,turn);
    const reply=await white.propose(game);
    assert.ok(reply.ok,reply.reason);
    assert.ok((await white.play(game,reply)).ok);
  }
  await upperRaidOrWait(game,8);
  // Exercise the other legal launch at the same prepared rook vacancy.
  // A physical Black pawn takes this visitor before her escort departs.
  for(const [from,to] of [[[-24,-1155],[-21,-1152]],[[194,36],[193,37]],
    [[-21,-1152],[-20,-1151]],[[-19,-1150],[-20,-1151]]]){
    const move=await game.move(from,to);
    assert.ok(move.ok,move.message);
  }
  assert.equal(game.history.at(-1).captured,"queensW");
  let departures=0,exterior=false;
  for(let turn=0;turn<45;turn++){
    const reply=await white.propose(game);
    assert.ok(reply.ok,reply.reason);
    assert.ok(!reply.priorInvariantFailure);
    if(departures===2 && !exterior)assert.equal(reply.marchStage,"exterior",reply.reason);
    if(reply.marchStage==="leave-upper-wall"){
      assert.ok(reply.to[0]<reply.from[0],"The replacements used the left-hand diagonal");
      departures++;
    }
    if(reply.marchStage==="exterior")exterior=true;
    assert.ok((await white.play(game,reply)).ok);
    if(reply.marchMilestone){
      assert.equal(departures,2);
      assert.equal(exterior,true);
      assert.deepEqual(reply.marchMilestone.pawnOrigin,[21,65]);
      t.diagnostic(`The left replacement escort reached the lock pawn on ply ${reply.marchMilestone.ply}.`);
      return;
    }
    if(turn===0){
      // The intercepting pawn leaves its capture square while the new
      // lead departs. White can then follow the replacements uninterrupted.
      const push=await game.move([-20,-1151],[-20,-1152]);
      assert.ok(push.ok,push.message);
    }else await upperRaidOrWait(game,upperRaids.length);
  }
  assert.fail("The replacement escort did not reach the lock");
});

for(const {id,start,attacks,recapture,stage="leave-side-wall"} of [
  {id:"reported-jzdec",start:147,attacks:[
    [[-323,-1369],[-245,-1369]], [[-242,-1368],[-242,-1366]],
    [[-242,-1366],[-24,-1148]], [[-245,-1369],[-24,-1148]]],recapture:[-24,-1148]},
  {id:"black-input-bypass",start:135,attacks:[
    [[-94,-1072],[-255,-1072]], [[-256,-1074],[-256,-1071]],
    [[-255,-1072],[-24,-841]], [[-256,-1071],[-25,-840]]],recapture:[-25,-840]},
  {id:"reported-jzdec",start:147,attacks:[
    [[-242,-1368],[-244,-1366]], [[-323,-1369],[-323,-1366]],
    [[-244,-1366],[-25,-1147]], [[-323,-1366],[-25,-1068]]],recapture:[-25,-1068],stage:"exterior"},
  {id:"nice-5-logic",start:147,attacks:[
    [[-296,-2727],[-296,-2603]], [[-175,-2726],[-175,-2724]],
    [[-175,-2724],[-24,-2573]], [[-296,-2603],[-25,-2603]]],recapture:[-25,-2603],stage:"exterior"},
]){
  test(`the perimeter escort recovers after capturing a register at ${recapture} in ${id}`,async()=>{
    const {game:base}=await replayGame(id,(await loadGames()).library);
    const game=captureBranchBoard(base,start),strategy=new WhiteStrategy(game.store);
    try{
      for(const [from,to] of attacks){
        const attack=await game.move(from,to);
        assert.ok(attack.ok,attack.message);
        const reply=await strategy.propose(game);
        assert.ok(reply.ok,reply.reason);
        const played=await strategy.play(game,reply);
        assert.ok(played.ok,played.message);
      }
      assert.deepEqual(game.history.at(-1).to,recapture);
      assert.equal(game.history.at(-1).captured,"queensB");
      const active=await victoryMarchState(game);
      assert.equal(game.store.templates[active.part[1]].source,"misc/wall_hole_r.txt");
      for(let turn=0;turn<10;turn++){
        const wait=await proposeDeviatorWait(game);
        assert.ok(wait.ok,wait.reason);
        assert.ok((await game.move(wait.from,wait.to)).ok);
        const reply=await strategy.propose(game);
        assert.ok(reply.ok,reply.reason);
        assert.ok(!reply.priorInvariantFailure);
        assert.ok((await strategy.play(game,reply)).ok);
        if(reply.marchStage===stage){
          assert.ok(marchTravellingSquares(game,active).some(at=>at.join()===reply.to.join()));
          return;
        }
      }
      assert.fail("No native queen departed through the recovered opening");
    }finally{strategy.dispose();}
  });
}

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
  // Two registers take the pawn under the corner rook and its recapturer.
  // A third register can pull the new queen out before the ordinary exit.
  for(const raid of [false,true])test(`the ${side} wall continues from below the rook after ${raid?"three":"two"} register attacks`,async()=>{
    const game=await replayJzdecMarch(165),strategy=new WhiteStrategy(game.store);
    const foot=[x,y-1],first=[-242,-1368],last=[1182,-1367];
    const station=([,rank])=>[x+step*(foot[1]-rank),rank];
    const start=step<0?[-242,-1367]:station(first);
    const attacks=[[first,start],[registerB,station(registerB)],[start,foot],[station(registerB),foot]];
    if(raid)attacks.push([last,station(last)]);
    try{
      let crossed=false,opened=false;
      for(let turn=0;turn<50;turn++){
        const wait=attacks[turn]?null:await proposeDeviatorWait(game);
        const [from,to]=attacks[turn]??[wait.from,wait.to];
        const played=await game.move(from,to);
        assert.ok(played.ok,played.message);
        const reply=await strategy.propose(game);
        assert.ok(reply.ok,reply.reason);
        if(turn===2||turn===3){
          assert.deepEqual(reply.to,foot);
          assert.equal(reply.piece,turn===2?"rooksW":"queensW");
          assert.equal(reply.captured,"queensB");
        }
        if(turn===4){
          assert.deepEqual(reply.from,foot);
          assert.deepEqual(reply.to,raid?station(last):edge.target);
          assert.equal(reply.captured,raid?"queensB":null);
        }
        const result=await strategy.play(game,reply);
        assert.ok(result.ok,result.message);
        if(raid&&turn===4||reply.marchStage==="leave-side-wall"){
          const march=await victoryMarchState(game);
          assert.equal(game.store.templates[march.part[1]].source,edge.source);
          assert.ok(marchTravellingSquares(game,march).some(p=>p.join()===reply.to.join()));
          crossed=true;
        }
        if(reply.marchStage==="breach-wall")opened=true;
        if(result.marchMilestone){
          assert.ok(opened&&crossed);
          return;
        }
      }
      assert.fail("White did not reach a lock after the register attacks");
    }finally{strategy.dispose();}
  });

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
