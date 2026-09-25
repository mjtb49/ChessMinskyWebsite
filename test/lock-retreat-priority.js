import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createCustomPosition} from "../dist/custom-position.js";
import {PositionStore} from "../dist/position-store.js";
import {SparseGame} from "../dist/game.js";
import {MachinePlayback} from "../dist/machine-line.js";
import {MachineStrategy,ReviewedBlackOpponent} from "../dist/machine-strategy.js";

const pieces=JSON.parse(await readFile(new URL("../dist/data/builder-pieces.json",import.meta.url)));
const reviews=await readFile(new URL("../dist/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
const lockMove=p=>({from:[p[1]+5,p[2]+9],to:[p[1]+4,p[2]+8]});
const queen=game=>game.history.findLast(m=>m.piece==="queensW")?.to??game.store.manifest.markers.whiteQueenStart;

async function fixture(name,value=0) {
  const definition=JSON.parse(await readFile(new URL(`../data/machines/${name}.json`,import.meta.url)));
  definition.registers[0][1]=value;
  const p=await createCustomPosition({...definition,fiftyMoveRule:true},"retreat priority",pieces);
  const game=new SparseGame(new PositionStore(p.manifest,p.templates,"",p.chunks));
  const playback=await MachinePlayback.attach(game);
  const opponent=new ReviewedBlackOpponent(new MachineStrategy(game.store,reviews));
  const locks=p.manifest.overview.components.filter(p=>game.store.templates[p[0]].source==="Transitions/Bishop Lock.txt");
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

for(const [name,value,direction] of [
  ["Simple INC",0,-1],["Simple JZDEC",0,-1],["Simple JZDEC",1,-1],
  ["Simple INC",0,1],["Simple JZDEC",0,1],["Simple WHITE_IO",0,1],
])test(`${name} R0=${value}: ${direction<0?"upward":"downward"} retreat closes the crossed lock before another gate, including Undo`,async()=>{
  const f=await fixture(name,value),{game,playback,opponent}=f;
  const {crossing,lock}=await reachCrossing(f,direction),expected=lockMove(lock);
  const to=[expected.to[0],expected.to[1]-direction*7];
  assert.equal((await game.move(crossing.to,to)).ok,true);
  assert.equal((await opponent.strategy.at(game,to))?.captures?.length??0,0,"The retreat is not an approved local sacrifice");
  const before=game.snapshot(),history=[...game.history];
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual({from:reply.from,to:reply.to},expected,"Closure of the crossed lock has priority over a gate response");
  assert.deepEqual(game.snapshot(),before);assert.deepEqual(game.history,history);
  if(name!=="Simple WHITE_IO") {
    const gate=await opponent.prescribedDefense(game,playback,to,()=>true);
    assert.equal(gate?.ok,true,gate?.reason);assert.match(gate.reason,/ordinary bishop gate/);
    assert.notDeepEqual(gate.to,expected.to,"A real competing gate restoration remains available");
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
  const f=await fixture("Simple INC"),{game,playback,opponent,locks}=f;
  // Stop just before the first downward entrance-lock traversal.
  for(let n=0;n<8;n++)assert.equal((await playback.next()).ok,true);
  const from=queen(game),destination=playback.choices[0].to;
  const lock=locks.find(p=>p[1]+4===from[0] && destination[1]<p[2]+8 && p[2]+8<from[1]);assert.ok(lock);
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
  const f=await fixture("Simple JZDEC"),{game,playback,opponent}=f;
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
