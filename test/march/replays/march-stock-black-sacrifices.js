import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {readMarchReplay} from "../../../src/review/march/march-physical-replay.js";
import {playStockBlackSacrifice,smallBlackSacrificePrefix,stockBlackSacrificeCases} from "../../../src/review/march/captures/march-stock-black-sacrifices.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {ProgrammedPlay,sameProgrammedMove} from "../../../src/playback/programmed-play.js";
import {standingRegisterInterception,WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {assertRecordedMarchClock} from "../../helpers/march-recorded-clock.js";

const json=async path=>JSON.parse(await readFile(new URL("../../../src/data/"+path,import.meta.url)));
const dir="positions/small-black-io/",[manifest,{templates}]=await Promise.all([json(dir+"manifest.json"),json("templates.json")]);
const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async([k,m])=>[k,await json(dir+m.file)])));
const store=new PositionStore(manifest,templates,"",chunks);

async function played(game,from,to){
  const result=await game.move(from,to);
  assert.ok(result.ok,result.message);
}

test("an exposed register remains an interceptor through a second register's mandatory capture",async()=>{
  const target=[122,-45],game=new SparseGame(store),policy=new WhiteStrategy(store);
  try{
    for(const [from,to] of smallBlackSacrificePrefix(true))await played(game,from,to);
    // White manually advances the clock pawn while a second register comes
    // down the same diagonal and offers itself on an adjacent exposed square.
    const route=[[[-227,-941],[993,-941]],[[993,-941],[122,-70]],[[122,-70],[122,-46]]];
    for(const [i,[from,to]] of route.entries()){
      await played(game,[202,163+i],[202,164+i]);await played(game,from,to);
    }
    const adjacent=await policy.propose(game);
    assert.deepEqual([adjacent.role,adjacent.from,adjacent.to],
      ["exposed-register-queen-capture",[121,-47],[122,-46]]);
    assert.ok((await policy.play(game,adjacent)).ok);
    await played(game,[-309,-942],[-310,-943]);
    assert.equal(standingRegisterInterception(manifest.markers,game.history,target),109);
    assert.equal(standingRegisterInterception(manifest.markers,game.history,target,game.history.length,110),-1);
    const survivor=await policy.propose(game);
    assert.deepEqual([survivor.piece,survivor.from,survivor.to,survivor.captured],["queensW",[117,-50],target,"queensB"]);
    assert.ok((await policy.play(game,survivor)).ok);assert.equal(await game.pieceAt(...target),"queensW");
  }finally{policy.dispose();}
});

test("a register leaving and returning quietly restores the original exposed defender order",async()=>{
  const target=[122,-45],game=new SparseGame(store),policy=new WhiteStrategy(store);
  try{
    for(const [from,to] of smallBlackSacrificePrefix(true))await played(game,from,to);
    const m=manifest.markers;
    assert.equal(standingRegisterInterception({...m,registerQueens:m.registerQueens.slice(1)},game.history,target),-1);
    assert.equal(standingRegisterInterception({...m,whiteQueenStart:[118,-49]},game.history,target),-1);
    await played(game,[202,163],[202,164]);await played(game,target,[122,-70]);
    await played(game,[202,164],[202,165]);await played(game,[122,-70],target);
    assert.equal(standingRegisterInterception(m,game.history,target),-1);
    const fallback=await policy.propose(game);
    assert.deepEqual([fallback.piece,fallback.from,fallback.to],["pawnsW",[123,-46],target]);
    for(let i=0;i<4;i++)game.undo();
    assert.equal(standingRegisterInterception(m,game.history,target),109);
    assert.equal((await policy.propose(game)).piece,"queensW");
  }finally{policy.dispose();}
});

for(const scenario of stockBlackSacrificeCases){
  test(scenario.title+" reaches the first original lock pawn",async()=>{
    const {mainline,record}=await playStockBlackSacrifice(store,scenario);
    const replay=await readMarchReplay(store,{mainline},record);
    const arrival=scenario.interceptsQueen?110:106;
    const sacrifice=replay.moves[arrival-1],take=replay.moves[arrival];
    assert.deepEqual(sacrifice.from,[122,-70]);assert.deepEqual(sacrifice.to,[122,-45]);
    assert.equal(sacrifice.captured,scenario.interceptsQueen?"queensW":undefined);
    const queen=scenario.interceptsQueen&&!scenario.manualPawn;
    assert.deepEqual([take.piece,take.from,take.to,take.captured],[queen?"queensW":"pawnsW",queen?[117,-50]:[123,-46],[122,-45],"queensB"]);
    if(!queen)assert.ok(replay.moves.slice(arrival+2).some(m=>
      m.piece==="pawnsW" && m.from.join()==="122,-45" && m.to.join()==="122,-44"),
      "The recapturing pawn clears the diagonal before the march finishes");
    assert.deepEqual(record.milestone.pawnOrigin,[111,85]);
    const shuttleSquares=new Set(["-227,-941","-226,-940"]);
    const waitingCapture=replay.moves.findIndex(m=>m.captured==="queensB"&&shuttleSquares.has(m.to.join()));
    assert.ok(waitingCapture>=arrival,"White takes the now-reachable waiting register");
    const wait=replay.moves[waitingCapture+1];
    assert.equal(wait.role,"Black wait");
    assert.ok(!shuttleSquares.has(wait.from.join()),"Black selects a surviving piece for its next wait");
    assert.equal(replay.moves.at(-1).captured,"pawnsB");
    assert.ok(replay.moves.slice(0,record.activationPly-1).every(m=>m.halfmoveClock<100));
    assertRecordedMarchClock(replay.moves,record.activationPly);
    assert.ok(record.activations.some(a=>a.source.endsWith("_state_bottom.txt")));
  });
}

test("both exact histories keep White's programmed reply available in the main player",async()=>{
  for(const late of [true,false]){
    const game=new SparseGame(store),playback=await MachinePlayback.attach(game),white=new WhiteStrategy(store);
    const player=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,whiteFor:()=>white});
    try{
      for(const [from,to] of smallBlackSacrificePrefix(late)){
        const action=await player.refresh();
        if(game.turn==="W")assert.ok(sameProgrammedMove({from,to},action),"White at ply "+(game.history.length+1));
        const played=await player.move(from,to);assert.ok(played.ok,played.message);
      }
      const capture=await player.refresh();
      assert.deepEqual(capture.from,late?[117,-50]:[123,-46]);
      assert.equal((await player.move()).ok,true);
      assert.ok((await player.move([-227,-941],[-226,-940])).ok);
      const next=await player.refresh();
      assert.ok(next.ok,next.reason);
      assert.equal(player.evaluate().kind,"strategy");assert.equal(playback.deviation.index,31);
    }finally{white.dispose();}
  }
});
