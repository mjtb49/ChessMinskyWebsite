import { bundledMachineUrl } from "../../../tools/construction/node-machine-data.js";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {MachineStrategy,ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";

const pieces=JSON.parse(await readFile(new URL("../../../src/data/builder-pieces.json",import.meta.url)));
const reviews=await readFile(new URL("../../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
const lockMove=p=>({from:[p[1]+5,p[2]+9],to:[p[1]+4,p[2]+8]});
const queen=game=>game.history.findLast(m=>m.piece==="queensW")?.to??game.store.manifest.markers.whiteQueenStart;

async function fixture(name,value=0,fiftyMoveRule=true) {
  const definition=JSON.parse(await readFile(bundledMachineUrl(name)));
  definition.registers[0][1]=value;
  const p=await createCustomPosition({...definition,fiftyMoveRule},"retreat priority",pieces);
  const game=new SparseGame(new PositionStore(p.manifest,p.templates,"",p.chunks));
  const playback=await MachinePlayback.attach(game);
  const opponent=new ReviewedBlackOpponent(new MachineStrategy(game.store,reviews));
  const locks=p.manifest.overview.components.filter(p=>game.store.templates[p[0]].source==="transitions/bishop_lock.txt");
  return {game,playback,opponent,locks};
}

async function reachCrossing(f,direction) {
  const {game,playback,locks}=f;
  for(let n=0;n<180;n++) {
    const result=await playback.next(playback.choices.some(c=>c.edge.id==="white-continue")?"white-continue":null);
    assert.equal(result.ok,true,result.message);
    if(game.turn!=="W")continue;
    const crossing=game.history.findLast(m=>m.piece==="queensW");
    const lock=locks.find(p=>Math.sign(crossing.to[1]-crossing.from[1])===direction
      && crossing.from[0]===crossing.to[0] && p[1]+4===crossing.from[0]
      && Math.min(crossing.from[1],crossing.to[1])<p[2]+8
      && p[2]+8<Math.max(crossing.from[1],crossing.to[1]));
    if(lock)return {crossing,lock};
  }
  throw Error("The authored line never crossed a lock in the requested direction");
}

async function legalWait({game,opponent}) {
  const wait=await opponent.waitWithRegister(game);assert.equal(wait.ok,true,wait.reason);
  assert.equal((await opponent.play(game,{...wait,version:game.positionVersion})).ok,true);
}

for (const replacementSquare of ["from","to"]) test("a different bishop on the lock's "+replacementSquare+" square cannot supply its waiting resource",async()=>{
  const f=await fixture("inc_state",0,false),{game,playback,opponent}=f;
  const {crossing,lock}=await reachCrossing(f,1),original=lockMove(lock);
  const replacement=original[replacementSquare];
  const knight=[original.from[0]+2,original.from[1]+1];
  const other=[replacement[0]-1,replacement[1]+1];
  game.dynamic.set(knight.join(),"knightsW");
  game.dynamic.set(other.join(),"bishopsB");
  game.rayCache.clear();
  const index=game.history.length;
  assert.ok((await game.move(knight,original.from)).ok);
  assert.equal(game.history.at(-1).captured,"bishopsB");
  assert.ok((await game.move(other,replacement)).ok);
  const landing=[original.to[0],original.to[1]-7];
  // A bishop already standing on the blocking square prevents this retreat.
  if(replacementSquare==="from") {
    assert.ok((await game.move(crossing.to,landing)).ok);
    await playback.prepare();
    assert.equal(await opponent.closeRetreatedLock(game,playback),null);
  } else assert.ok((await game.move(original.from,knight)).ok);
  // Isolate this exact lock as the selected forward resource even when the
  // queen cannot cross. Her earlier physical capture removed its bishop.
  opponent.nextLock=async()=>original;
  assert.equal((await opponent.wait(game,playback)).ok,false);
  while(game.history.length>index)assert.ok(game.undo());
  const restored=await opponent.wait(game,playback);
  assert.deepEqual({from:restored.from,to:restored.to},original);
});

for(const [name,value,direction] of [
  ["inc_state",0,-1],["jzdec_state",0,-1],["jzdec_state",1,-1],
  ["inc_state",0,1],["jzdec_state",0,1],["white_state",0,1],
])test(`${name} R0=${value}: ${direction<0?"upward":"downward"} retreat closes the crossed lock and leaves the unpassed gate open, including Undo`,async()=>{
  // In a clock-enabled cycle the first downward crossing is on move 49,
  // and retreat instead of pushing the pawn correctly permits an immediate
  // draw. Use the real exit-to-state lock without a clock for that priority
  // case; upward crossings still exercise the clock-enabled construction.
  const f=await fixture(name,value,direction>0),{game,playback,opponent}=f;
  const {crossing,lock}=await reachCrossing(f,direction),expected=lockMove(lock);
  const to=[expected.to[0],expected.to[1]-direction*7];
  assert.equal((await game.move(crossing.to,to)).ok,true);
  assert.equal((await opponent.strategy.at(game,to))?.captures?.length??0,0,"The retreat is not an approved local sacrifice");
  const before=game.snapshot(),history=[...game.history];
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual({from:reply.from,to:reply.to},expected,"Closure of the crossed lock has priority over a gate response");
  assert.deepEqual(game.snapshot(),before);assert.deepEqual(game.history,history);
  if(name!=="white_state") {
    const gate=await opponent.prescribedDefense(game,playback,to,()=>true);
    assert.equal(gate,null,"Retreat before crossing the newly opened gate does not authorize restoring that bishop");
  }
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal(await game.pieceAt(...expected.to),"bishopsB");
  assert.equal((await game.move(to,crossing.to)).ok,false,"The closed lock blocks reentry");
  game.undo();assert.equal((await opponent.play(game,reply)).ok,false,"Undo invalidates the old proposal");
  const again=await opponent.propose(game,playback);assert.equal(again.ok,true,again.reason);
  assert.deepEqual({from:again.from,to:again.to},expected);
  assert.equal((await opponent.play(game,again)).ok,true);
  const farther=[to[0],to[1]-direction*2];assert.equal((await game.move(to,farther)).ok,true);
  const next=await opponent.propose(game,playback);assert.equal(next.ok,true,next.reason);
  assert.notDeepEqual(next.from,expected.from,"The already closed lock is never closed a second time");
  assert.notDeepEqual(next.from,expected.to,"The closed lock is not reopened to restore a gate");
  assert.equal((await opponent.play(game,next)).ok,true);
  assert.equal(await game.pieceAt(...expected.to),"bishopsB");
});

test("a lock first crossed after the original deviation still gains retreat priority, and Undo removes that crossing",async()=>{
  const f=await fixture("inc_state",0,false),{game,playback,opponent,locks}=f;
  // Find the real transition-exit lock before entering the state. There is
  // no separate lock below a fifty-move component in the construction.
  let lock;
  for(let n=0;n<100;n++) {
    const move=playback.choices[0];
    lock=game.turn==="W" && move?.piece==="queensW" && locks.find(p=>
      move.from[0]===move.to[0] && p[1]+4===move.from[0] && move.to[1]<p[2]+8 && p[2]+8<move.from[1]);
    if(lock)break;
    assert.equal((await playback.next()).ok,true);
  }
  assert.ok(lock,"Reach an upcoming downward passage through a real transition-exit lock");
  const from=queen(game);
  const expected=lockMove(lock),above=[from[0],from[1]-1],below=[from[0],expected.to[1]-7],retreat=[from[0],expected.to[1]+7];
  assert.equal((await game.move(from,above)).ok,true);await playback.prepare();
  const deviation=playback.deviation;assert.ok(deviation);
  await legalWait(f);
  const beforeCrossing=game.history.length;
  assert.equal((await game.move(above,below)).ok,true);await legalWait(f);
  assert.equal((await game.move(below,retreat)).ok,true);
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual({from:reply.from,to:reply.to},expected);
  assert.equal(playback.deviation.move,deviation.move,"Later crossings do not require a new deviation anchor");
  assert.equal((await opponent.play(game,reply)).ok,true);
  while(game.history.length>beforeCrossing)game.undo();playback.sync();
  assert.equal((await game.move(above,[above[0],above[1]-1])).ok,true);await playback.prepare();
  assert.equal(await opponent.closeRetreatedLock(game,playback),null,"Undo removes the traversal, not just the closure");
});

for(const direction of [-1,1])test(`an approved sacrifice after ${direction<0?"a downward":"an upward"} lock crossing still precedes retreat closure`,async()=>{
  const f=await fixture("jzdec_state",0,direction>0),{game,playback,opponent}=f;
  const {crossing,lock}=await reachCrossing(f,direction),expected=lockMove(lock);
  const to=[expected.to[0],expected.to[1]-direction*4];
  assert.equal((await game.move(crossing.to,to)).ok,true);
  const square=await opponent.strategy.at(game,to);assert.ok(square?.captures.length);
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.match(reply.reason,/Accept the queen sacrifice/);assert.deepEqual(reply.to,to);
  assert.ok(reply.startCertificate,"The capture retains its verified continuation");
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal(game.history.at(-1).captured,"queensW");
  assert.equal(await game.pieceAt(...expected.from),"bishopsB","Capture precedence leaves the lock open");
});

test("retreating through the real clock entrance lock on move 50 gives the terminal draw priority",async()=>{
  const f=await fixture("inc_state"),{game,playback,opponent}=f;
  const {crossing,lock}=await reachCrossing(f,-1),expected=lockMove(lock);
  assert.equal(game.halfmoves,98,"The real exit lock is crossed when entering the clock gate on move 49");
  assert.equal((await game.move(crossing.to,[expected.to[0],expected.to[1]+7])).ok,true);
  const reply=await opponent.propose(game,playback);
  assert.equal(reply.ok,true,reply.reason);assert.match(reply.reason,/draw immediately/);
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.deepEqual(game.outcome,{result:"draw",reason:"fifty-move"});
  assert.equal(await game.pieceAt(...expected.from),"bishopsB","A terminal draw needs no lock closure");
});
