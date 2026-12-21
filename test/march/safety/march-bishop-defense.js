import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {SparseGame,lockPlaybackMove,privatePlaybackMove} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {ProgrammedPlay,sameProgrammedMove} from "../../../src/playback/programmed-play.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {forkMarchGame,marchHistoryFailure,pendingMarchDefense} from "../../../src/march/victory-march-history.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {publishedFourStateBoard} from "../../../tools/march/probes/probe-four-state-interiors.js";
import {bishopCounters,checkStateQueenBishops} from "../../../tools/march/evidence/check-march-capture-traces.js";

const json=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name,import.meta.url)));
const [fixture,library,record]=await Promise.all([publishedFourStateBoard(false),json("march-four-interiors.json").then(expandFourStateMarch),json("march-bishop-defense.json")]);
const moves=[...library.positions[record.position].mainline.slice(0,record.prefix),...record.moves];

test("the trace checker recognizes the played bishop capture and flags the quiet alternative at ply 85",async()=>{
  const counts=bishopCounters(),events=[];
  const collect=(type,details)=>events.push({type,...details});
  await checkStateQueenBishops(fixture.store,record,moves,record.activationPly,counts,collect);
  assert.ok(counts.visibleGateBishopTurns>0);
  assert.ok(counts.prescribedCaptures>0);assert.deepEqual(events,[]);
  const missed=[...moves.slice(0,84),{from:[334,62],to:[334,61],piece:"queensW"}];
  await checkStateQueenBishops(fixture.store,record,missed,record.activationPly,bishopCounters(),collect);
  assert.deepEqual(events,[{type:"missedGateBishop",ply:85,wanted:[[334,64],[331,64]],recorded:[[334,62],[334,61]]}]);
});

test("the main viewer takes the entrance bishop on ply 85 and continues through the physical king capture",async()=>{
  const game=new SparseGame(fixture.store),playback=await MachinePlayback.attach(game),white=new WhiteStrategy(fixture.store);
  const player=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,whiteFor:()=>white});
  const supplied=moves.slice(0,84).map(m=>m.from+">"+m.to).join("|");
  assert.equal(createHash("sha256").update(supplied).digest("hex"),"fb8447094fd92da6ac611ae8b42e6bd4a2a34fcbe913389f4636f9008d647f68");
  try{
    for(const [i,m] of moves.entries()){
      const action=await player.refresh();
      if(game.turn==="W"||i>=84)assert.ok(sameProgrammedMove(m,action),"Ply "+(i+1)+": "+action.reason);
      if(i===84){
        assert.equal(await game.pieceAt(332,65),"pawnsW");
        assert.ok(await game.validatePattern("bishopsB",[331,64],[332,65],"pawnsW"));
        assert.deepEqual([action.from,action.to,action.captured],[[334,64],[331,64],"bishopsB"]);
        assert.equal(player.evaluate().kind,"strategy");
      }
      const result=i<84?await player.move(m.from,m.to):await player.move();
      assert.ok(result.ok,result.message);assert.equal(game.halfmoves,m.halfmoveClock);
      assert.equal(game.history.at(-1).captured,m.captured??null);
    }
    assert.equal(game.history.length,129);assert.equal(game.outcome.reason,"king-capture");
    assert.deepEqual(game.history.at(-1).to,[25,19]);
    assert.equal(game.outcome.winner,"W");assert.equal(playback.deviation.index,69);
  }finally{white.dispose();}
});

test("ignoring the threatened entrance is recorded, and Undo restores the mandatory capture",async()=>{
  const game=new SparseGame(fixture.store),white=new WhiteStrategy(fixture.store);
  try{
    for(const m of moves.slice(0,84))assert.ok((await game.move(m.from,m.to)).ok);
    const march=await victoryMarchState(game),invariants=await white.worldInvariants();
    assert.equal(march.ply+1,83);
    assert.equal(await marchHistoryFailure(game,march,()=>true,invariants),null);
    assert.ok((await game.move([334,62],[334,61])).ok);
    const ignored=await marchHistoryFailure(game,march,()=>true,invariants);
    assert.equal(ignored.status,"march-interception-missed");assert.equal(ignored.analysis.recordedPly,85);
    game.undo();
    for(const clock of [game.halfmoves,92,99]){
      const restored=forkMarchGame(game);
      restored.halfmoves=clock;
      const reply=await white.propose(restored);
      assert.deepEqual([reply.from,reply.to],[[334,64],[331,64]]);
      assert.ok((await white.play(restored,reply)).ok);
      assert.equal(restored.halfmoves,0);
    }
  }finally{white.dispose();}
});

test("a blocker on the state queen's ray prevents the interception and leaves the escape visible",async()=>{
  const game=new SparseGame(fixture.store),white=new WhiteStrategy(fixture.store);
  try{
    for(const m of moves.slice(0,84))assert.ok((await game.move(m.from,m.to)).ok);
    assert.equal(await game.pieceAt(333,64),null);
    const blocked=game.snapshot();blocked.dynamic.set("333,64","pawnsW");game.restore(blocked);
    const reply=await white.propose(game);
    assert.equal(reply.ok,false);
    assert.equal(reply.status,"march-confinement-violation");
    assert.deepEqual(reply.analysis.violations[0].origin,[330,69]);
  }finally{white.dispose();}
});

test("forked march histories preserve mandatory replies and failures independently across siblings and restored setups",async()=>{
  const game=new SparseGame(fixture.store),white=new WhiteStrategy(fixture.store);
  try{
    for(const m of moves.slice(0,84))assert.ok((await game.move(m.from,m.to)).ok);
    const march=await victoryMarchState(game),rules=await white.worldInvariants();
    const check=board=>marchHistoryFailure(board,march,()=>true,rules);
    assert.equal(await check(game),null);
    const quiet=forkMarchGame(game),defended=forkMarchGame(game);
    assert.deepEqual(pendingMarchDefense(quiet)?.target,[331,64]);
    assert.ok((await quiet.move([334,62],[334,61])).ok);
    const failure=await check(quiet);
    assert.equal(failure.status,"march-interception-missed");
    assert.deepEqual(await check(forkMarchGame(quiet)),failure);
    assert.ok((await defended.move([334,64],[331,64])).ok);
    assert.equal(await check(defended),null);assert.equal(pendingMarchDefense(defended),null);
    assert.deepEqual(pendingMarchDefense(game)?.target,[331,64]);
    for(const m of moves.slice(84,86))assert.ok((await game.move(m.from,m.to)).ok);
    assert.equal(await check(game),null);
    const edited=game.snapshot();edited.dynamic.set("110,17","queensW");
    const independent=forkMarchGame(game);independent.restore(edited);
    assert.equal((await check(independent)).status,"march-confinement-violation");
    assert.equal(await check(game),null);
    game.restore(edited);
    for(const m of moves.slice(86,88))assert.ok((await game.move(m.from,m.to)).ok);
    const restored=forkMarchGame(game),restoredFailure=await check(restored);
    assert.equal(restoredFailure.status,"march-confinement-violation");
    assert.equal(restoredFailure.analysis.recordedPly,86);
    assert.deepEqual(restoredFailure,await check(game));
    assert.equal(await defended.pieceAt(110,17),null);
  }finally{white.dispose();}
});

test("a cold march replay keeps the compact Undo boards private and checks each restored position",async()=>{
  for(const changed of ["none","exposed","restored"]){
    const game=new SparseGame(fixture.store),white=new WhiteStrategy(fixture.store);
    game.compactUndo=true;
    try{
      // The first activation is ply 83. Change only a historical board
      // before White's next turn and remove that edit one ply later.
      for(const [i,m] of moves.entries()){
        if(changed==="restored"&&(i===86||i===87)){
          const snap=game.snapshot();
          if(i===86)snap.dynamic.set("110,17","queensW");
          else snap.dynamic.delete("110,17");
          game.restore(snap);
        }
        assert.ok((await game.move(m.from,m.to)).ok);
        lockPlaybackMove(game.history.at(-1));
      }
      assert.equal(await game.pieceAt(110,17),null);
      // The board before ply 84 determines the activation audit. Opening
      // its editable maps must break the chain of compact snapshots.
      if(changed==="exposed")game.history[83].before.dynamic.set("110,17","queensW");
      const march=await victoryMarchState(game);
      const failure=await marchHistoryFailure(game,march,()=>true,await white.worldInvariants());
      if(changed==="none")assert.equal(failure,null);
      else{
        assert.equal(failure?.status,"march-confinement-violation");
        assert.equal(failure.analysis.recordedPly,changed==="exposed"?83:86);
        assert.deepEqual(failure.analysis.violations[0].to,[110,17]);
      }
      assert.ok(game.history.every((move,i)=>changed==="exposed"&&i===83||privatePlaybackMove(move,i)));
    }finally{white.dispose();}
  }
});

test("restoring an edited square rechecks its confinement even after another pair of moves",async()=>{
  for(const advance of [false,true]){
    const game=new SparseGame(fixture.store),white=new WhiteStrategy(fixture.store);
    try{
      for(const m of moves.slice(0,86))assert.ok((await game.move(m.from,m.to)).ok);
      assert.ok((await white.propose(game)).ok);
      const before=game.snapshot(),edited=game.snapshot();
      assert.equal(await game.pieceAt(110,17),null);
      edited.dynamic.set("110,17","queensW");game.restore(edited);
      if(advance)for(const m of moves.slice(86,88))assert.ok((await game.move(m.from,m.to)).ok);
      const stopped=await white.propose(game);
      assert.equal(stopped.status,"march-confinement-violation");
      assert.equal(stopped.analysis.recordedPly,86);
      assert.deepEqual(stopped.analysis.violations[0].to,[110,17]);
      if(advance){game.undo();game.undo();}
      game.restore(before);assert.ok((await white.propose(game)).ok);
    }finally{white.dispose();}
  }
});
