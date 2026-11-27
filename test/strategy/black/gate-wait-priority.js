import { bundledMachineUrl } from "../../../tools/construction/node-machine-data.js";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {MachineStrategy,ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";
import {mainLineDefenseRules,applicableDefenseRules,registerThreatRules,leakSquares} from "../../../src/strategy/black/main-line-defense.js";

const pieces=JSON.parse(await readFile(new URL("../../../src/data/builder-pieces.json",import.meta.url)));
const reviews=await readFile(new URL("../../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
const same=(a,b)=>a?.join()===b?.join();
const lockMove=p=>({from:[p[1]+5,p[2]+9],to:[p[1]+4,p[2]+8]});
const clone=game=>{const copy=new SparseGame(game.store);copy.restore(structuredClone(game.snapshot()));copy.history=[...game.history];return copy;};

async function capturable(game,to) {
  for(const ray of await game.slidingRayLimits(to,"queensW")) {
    if(!ray.capture || !Number.isFinite(ray.distance))continue;
    const from=[to[0]+ray.dx*ray.distance,to[1]+ray.dy*ray.distance],piece=await game.pieceAt(...from);
    if(piece?.endsWith("B") && await game.validatePattern(piece,from,to,"queensW"))return true;
  }
  return false;
}

async function initialFixture(fiftyMoveRule=false) {
  const definition=JSON.parse(await readFile(bundledMachineUrl("inc_state")));
  const position=await createCustomPosition({...definition,fiftyMoveRule},"gate waits",pieces);
  const game=new SparseGame(new PositionStore(position.manifest,position.templates,"",position.chunks));
  const playback=await MachinePlayback.attach(game),opponent=new ReviewedBlackOpponent(new MachineStrategy(game.store,reviews));
  return {game,playback,opponent};
}

for(const [steps,name] of [[2,"leftward upper"],[6,"rightward lower"]]) {
  test(`a move inside the ${name} INC gate, before its return square, closes the next lock`,async()=>{
    const {game,playback,opponent}=await initialFixture();
    for(let i=0;i<steps;i++)assert.equal((await playback.next()).ok,true);
    const from=game.history.findLast(move=>move.piece==="queensW").to,opening=game.history.at(-1),toward=playback.choices[0].to;
    const to=from.map((n,i)=>n+Math.sign(toward[i]-n));
    assert.equal((await game.move(from,to)).ok,true);await playback.prepare();
    const expected=await opponent.nextLock(game,playback),reply=await opponent.propose(game,playback);
    assert.equal(reply.ok,true,reply.reason);assert.match(reply.reason,/Close the next bishop lock/);
    assert.deepEqual({from:reply.from,to:reply.to},expected);
    assert.equal((await opponent.play(game,reply)).ok,true);
    assert.equal(await game.pieceAt(...opening.to),"bishopsB");
  });
}

for(const [steps,target,name] of [[0,[5,26],"upper"],[6,[17,14],"lower"]]) {
  test(`a move on the near side of the open ${name} clock gate closes the next lock immediately`,async()=>{
    const {game,playback,opponent}=await initialFixture(true),instance=playback.active.instance;
    for(let i=0;i<steps;i++)assert.equal((await playback.next()).ok,true);
    const from=game.history.findLast(move=>move.piece==="queensW")?.to??game.store.manifest.markers.whiteQueenStart;
    const to=target.map((n,i)=>n+instance.origin[i]);
    assert.equal((await game.move(from,to)).ok,true);await playback.prepare();
    const expected=await opponent.nextLock(game,playback),reply=await opponent.propose(game,playback);
    assert.equal(reply.ok,true,reply.reason);assert.match(reply.reason,/Close the next bishop lock/);
    assert.deepEqual({from:reply.from,to:reply.to},expected);
  });
}

test("a state queen stopping on the open gate's return square is captured before any lock closes",async()=>{
  const {game,playback,opponent}=await initialFixture();
  for(let i=0;i<2;i++)assert.equal((await playback.next()).ok,true);
  const opening=game.history.at(-1),queen=game.history.at(-2).to;
  assert.equal((await game.move(queen,opening.from)).ok,true);
  const reply=await opponent.propose(game,playback);
  assert.equal(reply.ok,true,reply.reason);assert.deepEqual(reply.from,opening.to);assert.deepEqual(reply.to,opening.from);
  assert.ok(reply.startCertificate,"The state-queen capture retains its approved continuation");
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal(game.history.at(-1).captured,"queensW");
});

for(const right of [false,true]) {
  test(`a non-WHITE transition entrance (${right?"R":"L"}) also leaves its unpassed bishop open`,async()=>{
    const states=[{name:"start",instruction:["increment","0",["next"]]},
      {name:"next",instruction:["increment","0",["start"]]}];
    if(!right)states.reverse();
    const position=await createCustomPosition({name:"entrance wait",start:"start",states,
      registers:[["0",0],["1",0],["2",0]],fiftyMoveRule:false},"entrance wait",pieces);
    const game=new SparseGame(new PositionStore(position.manifest,position.templates,"",position.chunks));
    const playback=await MachinePlayback.attach(game),opponent=new ReviewedBlackOpponent(new MachineStrategy(game.store,reviews));
    for(let i=0;i<100;i++) {
      if(playback.active.instance.line.id.startsWith("transition-departure")
        && game.history.at(-1)?.piece==="bishopsB" && same(game.history.at(-1).to,playback.active.instance.square("alpha")))break;
      assert.equal((await playback.next()).ok,true);
    }
    const instance=playback.active.instance;
    assert.equal(instance.binding.source,`transitions/transition_entrance_${right?"r":"l"}.txt`);
    const queen=instance.square("1"),to=[queen[0],instance.origin[1]];
    assert.equal((await game.move(queen,to)).ok,true);await playback.prepare();
    assert.equal(await capturable(game,to),false,"This retreat stops above the departure lock and outside capture squares");
    const nextState=game.store.manifest.stateNames.indexOf("next");
    const lock=game.store.manifest.overview.components.filter(part=>game.store.templates[part[0]].source==="transitions/bishop_lock.txt"
      && part[3].includes(nextState)).sort((a,b)=>b[2]-a[2])[0];
    const reply=await opponent.propose(game,playback);
    assert.equal(reply.ok,true,reply.reason);assert.deepEqual({from:reply.from,to:reply.to},lockMove(lock));
    assert.equal((await opponent.play(game,reply)).ok,true);
    assert.equal(await game.pieceAt(...instance.square("alpha")),"bishopsB");
  });
}

// Exercise every bishop opening in one full instruction visit, using actual
// generated boards and legal history. The alternative move retraces only a
// few squares of its incoming pipe; it cannot cross the gate's return square.
for(const [name,value,minimum,fiftyMoveRule=false] of [["inc_state",0,11],["jzdec_state",0,14],
  ["jzdec_state",1,15],["black_state",0,15],["white_state",0,11],["inc_state",0,17,true]]) {
  test(`${name} R0=${value}${fiftyMoveRule?" with clock delays":""}: each unpassed instruction gate gives Black the next lock, not a bishop restoration`,async()=>{
    const definition=JSON.parse(await readFile(bundledMachineUrl(name)));
    definition.registers[0][1]=value;
    const position=await createCustomPosition({...definition,fiftyMoveRule},"gate waits",pieces);
    const game=new SparseGame(new PositionStore(position.manifest,position.templates,"",position.chunks));
    const playback=await MachinePlayback.attach(game),rules=mainLineDefenseRules(playback),checked=new Set(),directions=new Set();
    while(playback.active.instance.line.id.startsWith("fifty-"))assert.equal((await playback.next()).ok,true);
    for(let ply=0;ply<160;ply++) {
      const choice=playback.choices[0];
      if(!playback.active.instance.line.id.endsWith("traversal"))break;
      const restore=choice?.piece==="bishopsB" && rules.find(rule=>rule.actor.piece==="bishopsB"
        && same(rule.start,choice.from) && same(rule.to,rule.start) && !same(choice.to,rule.start)
        && rule.instance===playback.active.instance);
      assert.equal((await playback.next(null,playback.needsInput?3:null)).ok,true);
      if(!restore || checked.has(restore.start.join()))continue;
      const lastQueen=game.history.findLast(move=>move.piece==="queensW"),from=lastQueen.to;
      const direction=from.map((n,i)=>Math.sign(lastQueen.from[i]-n));
      const instruction=restore.instance,exit=instruction.square("exit-upper-2");
      const lock=game.store.manifest.overview.components.find(part=>game.store.templates[part[0]].source==="transitions/bishop_lock.txt"
        && part[1]+4===exit[0] && part[2]>exit[1]);
      assert.ok(lock,"The instruction has a real upcoming transition-entrance lock");
      let inspected=false;
      for(let distance=1;distance<=7;distance++) {
        const to=from.map((n,i)=>n+direction[i]*distance);
        if(await game.pieceAt(...to) || !await game.validatePattern("queensW",from,to,null))continue;
        const probe=clone(game),line=await MachinePlayback.attach(probe,{validateMoves:false});
        assert.equal((await probe.move(from,to)).ok,true);await line.prepare();line.sync();
        if(await capturable(probe,to))continue;
        const opponent=new ReviewedBlackOpponent(new MachineStrategy(probe.store,reviews));
        opponent.defensePlayback=line;opponent.defenseRules=mainLineDefenseRules(line);
        if(!await opponent.guarded(probe) || (await registerThreatRules(probe,applicableDefenseRules(line,probe),to,leakSquares(probe.store))).length)continue;
        assert.ok(line.paused);
        const reply=await opponent.propose(probe,line);
        assert.equal(reply.ok,true,`${instruction.line.id} ${choice.edge.actor}: ${reply.reason}`);
        assert.deepEqual({from:reply.from,to:reply.to},lockMove(lock),`${choice.edge.actor}: leave the unpassed gate open`);
        assert.match(reply.reason,/Close the next bishop lock/);
        assert.equal((await opponent.play(probe,reply)).ok,true);
        assert.equal(await probe.pieceAt(...choice.to),"bishopsB");
        probe.undo();const again=await opponent.propose(probe,line);
        assert.deepEqual({from:again.from,to:again.to},lockMove(lock),"Undo restores the same unpassed-gate obligation");
        checked.add(restore.start.join());directions.add(Math.sign(restore.cue[0]-restore.start[0]));inspected=true;break;
      }
      assert.equal(inspected,true,`No quiet incoming-pipe regression found for ${choice.edge.actor}`);
      // On the actual forward crossing, the prescribed pawn defense still
      // restores this very bishop. This is checked independently of the
      // fast path which simply dispatches recorded main-line moves.
      const crossing=clone(game),crossLine=await MachinePlayback.attach(crossing);
      assert.equal((await crossLine.next()).ok,true);
      const opponent=new ReviewedBlackOpponent(new MachineStrategy(crossing.store,reviews));
      const reply=await opponent.prescribedDefense(crossing,crossLine,crossing.history.at(-1).to,()=>true);
      assert.equal(reply?.ok,true,reply?.reason);assert.deepEqual(reply.from,choice.to);assert.deepEqual(reply.to,restore.start);
    }
    assert.equal(checked.size,minimum,"Every gate-opening phase in the authored instruction was exercised");
    assert.deepEqual([...directions].sort(),[-1,1],"Both horizontal gate orientations are exercised");
  });
}
