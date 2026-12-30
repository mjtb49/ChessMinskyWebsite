import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {BlackDeviationSession} from "../../../src/review/deviations/black-deviation-session.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";
import {whiteMainLineContinuation} from "../../../src/strategy/white/white-mainline-continuation.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {marchHistoryFailure} from "../../../src/march/victory-march-history.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
const base=templates.find(t=>t.source==="state_blocks/black_input_gate.txt");
// Experimental queens belong to the supplied position, not to the original
// component geometry from which exposed squares are designated.
const template={...base,stateQueenOrigins:[[13,48]]};

async function liveFixture(){
  const offset=[100,200],shift=p=>p.map((n,i)=>n+offset[i]);
  const manifest={bounds:{minX:100,maxX:144,minY:200,maxY:317},chunkSize:512,
    chunks:{"0,0":{file:"memory"}},maxComponentWidth:45,maxComponentHeight:118,lines:[],states:[],kings:{white:[],black:[]},
    markers:{whiteQueenStart:shift([13,48]),registerQueens:[shift([35,48])]},fiftyMoveRule:false};
  const store=new PositionStore(manifest,[template],"",{"0,0":[[0,0,...offset]]}),game=new SparseGame(store);
  game.dynamic.set(shift([13,48]).join(","),"queensW");game.dynamic.set(shift([35,48]).join(","),"queensB");
  game.turn="B";
  for(const[from,to]of[[[17,48],[15,46]],[[13,48],[27,48]],[[35,48],[31,44]]])
    assert.equal((await game.move(shift(from),shift(to))).ok,true);
  return {game,store,shift,strategy:new WhiteStrategy(store)};
}

test("translated live BLACK input immediately captures an exposed register queen with its designated pawn",async()=>{
  const {game,shift,strategy}=await liveFixture();
  const guardian=await strategy.proposeCapture(game);
  assert.equal(guardian.ok,true,guardian.reason);assert.deepEqual(guardian.from,shift([30,43]));
  const reply=await strategy.propose(game);
  assert.equal(reply.ok,true,reply.reason);assert.equal(reply.piece,"pawnsW");assert.equal(reply.exposedQueenPriority,true);
  assert.deepEqual(reply.from,shift([30,43]));assert.deepEqual(reply.to,shift([31,44]));assert.equal(reply.captured,"queensB");
  assert.equal(reply.endpoint,false);assert.equal((await strategy.play(game,reply)).ok,true);
  assert.equal(await game.pieceAt(...shift([30,43])),null);assert.equal(await game.pieceAt(...shift([31,44])),"pawnsW");
  assert.equal(await game.pieceAt(...shift([27,48])),"queensW","Exposed-square priority preserves the state queen's current position");
});

test("live BLACK-input exposed capture bypasses the route planner even before an active release",async()=>{
  const {game,shift,strategy}=await liveFixture();let requests=0;
  strategy.continuation={async propose(){requests++;throw new Error("An exposed register queen must be captured before release planning");}};
  const reply=await strategy.propose(game);assert.equal(requests,0);assert.equal(reply.ok,true,reply.reason);assert.equal(reply.exposedQueenPriority,true);
  assert.equal(reply.piece,"pawnsW");assert.deepEqual(reply.to,shift([31,44]));
});

test("sandbox immediately uses the same exposed defender without requesting a release plan",()=>{
  const session=new BlackDeviationSession({template,stateQueen:[13,48],queenStops:[[13,48]],queenBudget:1,
    arrangement:{id:"conditional-register",setup:[["35,48","queensB"]]}});
  const first=session.play([17,48],[15,46]);assert.equal(first.ok,true,first.message);
  assert.deepEqual(first.turn.white.from,[13,48]);assert.deepEqual(first.turn.white.to,[27,48]);
  assert.equal(first.turn.white.release,undefined);
  assert.equal(session.queenReleaseRequest([35,48],[31,44]),null,"The exposed capture does not invoke the continuation planner");
  const result=session.play([35,48],[31,44]);assert.equal(result.ok,true,result.message);
  assert.deepEqual(result.turn.white.from,[30,43]);assert.deepEqual(result.turn.white.to,[31,44]);assert.equal(result.turn.white.exposedQueenPriority,true);
  assert.equal(session.board.has("30,43"),false);assert.equal(session.board.get("31,44"),"pawnsW");assert.equal(session.releaseStopped,false);
  assert.equal(session.releaseComplete,false);assert.deepEqual(session.stateQueenPosition,[27,48]);
  session.undo();assert.equal(session.board.get("30,43"),"pawnsW");assert.equal(session.board.get("35,48"),"queensB");
  session.redo();assert.deepEqual(session.stateQueenPosition,[27,48]);assert.equal(session.board.get("31,44"),"pawnsW");
});

test("Black can support X, sacrifice on 9 or enter the pipe at the assembled input prompt",async t=>{
  const material=JSON.parse(await readFile(new URL("../../../src/data/builder-pieces.json",import.meta.url)));
  const machine={name:"Test input",start:"B",states:[{name:"B",instruction:["readblack",["H"]]},{name:"H",instruction:["halt"]}],
    registers:[["0",0],["1",0],["2",0]],defaultInputRegister:"0",fiftyMoveRule:true};
  const position=await createCustomPosition(machine,"input-response",material);
  const store=new PositionStore(position.manifest,position.templates,"",position.chunks),game=new SparseGame(store);
  const playback=await MachinePlayback.attach(game),white=new WhiteStrategy(store);
  t.after(()=>white.dispose());
  while(!playback.needsInput&&game.history.length<250)assert.ok((await playback.next()).ok);
  assert.ok(playback.needsInput);
  const start=game.history.length,instance=playback.active.instance,x=instance.square("X"),nine=instance.square("9");
  const local=(a,b)=>[x[0]+a-35,x[1]+b-48];
  const move=async(from,to)=>{const r=await game.move(from,to);assert.ok(r.ok,r.message);};
  const rewind=async()=>{
    while(game.history.length>start)assert.ok(game.undo());
    await playback.prepare();assert.ok(playback.needsInput);
  };
  for(const register of store.manifest.markers.registerQueens.slice(1)){
    await move(register,[x[0]+x[1]-register[1],register[1]]);
    const to=local(31,33),reply=await white.propose(game,{playback});
    assert.equal(reply.role,"main-line-continuation",reply.reason);
    assert.equal(reply.release,undefined);assert.doesNotMatch(reply.reason,/Local candidate/);
    assert.deepEqual(reply.from,nine);assert.deepEqual(reply.to,to);
    assert.equal(await game.pieceAt(...x),"queensB");
    await move(reply.from,reply.to);await move(local(23,33),local(27,29));
    const onward=await whiteMainLineContinuation(game,playback);
    assert.ok(onward.ok,onward.reason);assert.deepEqual(onward.from,to);assert.deepEqual(onward.to,local(13,33));
    await rewind();
  }
  await move(x,nine);
  const blackKing=store.manifest.kings.black[0],wait=[blackKing[0],blackKing[1]-1];
  for(const [index,[from,to]] of [[local(30,43),nine],[local(30,42),local(30,43)],[local(29,41),local(30,42)]].entries()){
    const reply=await white.propose(game,{playback});
    assert.ok(reply.ok,reply.reason);assert.deepEqual(reply.from,from);assert.deepEqual(reply.to,to);
    assert.ok((await white.play(game,reply)).ok);
    if(index===0)await move(blackKing,wait);
    if(index===1)await move(wait,blackKing);
  }
  for(const recapture of [false,true]){
    await rewind();
    const pipe=local(35,71),actor=local(34,72),guardian=local(34,70),native=local(33,69);
    await move(x,pipe);
    const take=await white.propose(game,{playback});
    assert.deepEqual(take.from,guardian);assert.deepEqual(take.to,pipe);assert.ok((await white.play(game,take)).ok);
    if(recapture)await move(actor,pipe);
    else{
      await move(blackKing,wait);
      const intercept=await white.propose(game,{playback});
      assert.deepEqual(intercept.from,pipe);assert.deepEqual(intercept.to,actor);
      assert.ok((await white.play(game,intercept)).ok);await move(wait,blackKing);
    }
    const activate=await white.propose(game,{playback});
    assert.deepEqual(activate.from,native);assert.deepEqual(activate.to,recapture?pipe:guardian);
    assert.ok((await white.play(game,activate)).ok);
    const march=await victoryMarchState(game);
    assert.ok(march?.part);assert.equal(await marchHistoryFailure(game,march,()=>true,await white.worldInvariants()),null);
    let departure=0,clearedPawn=false;
    for(let n=1;n<=200&&!game.outcome;n++){
      const black=await proposeDeviatorWait(game);
      assert.ok(black?.from,black?.reason);await move(black.from,black.to);
      const reply=await white.propose(game,{playback});
      assert.ok(reply.ok,reply.reason);assert.ok((await white.play(game,reply)).ok);
      if(reply.marchStage==="clear-roof-pawn"){
        assert.deepEqual(reply.from,actor);assert.deepEqual(reply.to,local(34,73));clearedPawn=true;
      }
      if(!departure&&reply.marchStage==="leave-upper-wall")departure=n;
    }
    assert.equal(clearedPawn,!recapture);
    assert.ok(departure>0&&departure<=40,"the original band dispatches a queen within its vacancy budget");
    assert.equal(game.outcome?.reason,"king-capture");assert.equal(game.outcome.winner,"W");
  }
  await t.test("an escort can take both queens on the S diagonal and resume with a guarded replacement",async()=>{
    await rewind();
    const helper=store.manifest.markers.registerQueens[1];
    await move(helper,[x[0]+x[1]-helper[1],helper[1]]);
    const captures=[];
    let sheltered=false,departed=false;
    for(let n=0;n<80;n++){
      const reply=await white.propose(game,{playback});
      assert.ok(reply.ok,reply.reason);
      if(reply.captured==="queensB")captures.push(reply.to);
      assert.ok((await white.play(game,reply)).ok);
      if(reply.marchStage==="rejoin-escort"){
        assert.equal(captures.length,2);
        assert.deepEqual(reply.from,x);
        const guards=await game.slidingRayLimits(reply.to,"queensB",{captureType:"queensW"});
        assert.ok(guards.some(ray=>ray.capture),"Another White queen physically guards the returning traveller");
        sheltered=true;
      }
      if(sheltered&&reply.marchStage==="leave-wall")departed=true;
      if(reply.marchStage==="activate-wall"&&captures.length===3){
        assert.equal(departed,true);
        return;
      }
      const home=await game.pieceAt(...blackKing)==="kingsB";
      await move(home?blackKing:wait,home?wait:blackKing);
    }
    assert.fail("The replacement exterior pair did not reach the next wall");
  });
});
