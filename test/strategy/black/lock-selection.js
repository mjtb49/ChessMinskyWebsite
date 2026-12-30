import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {MachinePlayback,clockPawnPosition} from "../../../src/playback/machine-line.js";
import {MachineStrategy,ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";

const pieces=JSON.parse(await readFile(new URL("../../../src/data/builder-pieces.json",import.meta.url)));
const reviews=await readFile(new URL("../../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
const moveFor=p=>({from:[p[1]+5,p[2]+9],to:[p[1]+4,p[2]+8]});
const stateEntranceLock=(game,locks,name)=>{
  const state=game.store.manifest.stateNames.indexOf(name);assert.notEqual(state,-1);
  // The outer entrance lock is above the state's interior and departure locks.
  const lock=locks.filter(p=>p[3].includes(state)).sort((a,b)=>b[2]-a[2])[0];assert.ok(lock);
  return moveFor(lock);
};
async function fixture(fiftyMoveRule=true,self=false,right=false,automatic=false) {
  const white="white";
  const definition={name:"WHITE lock regression",start:white,registers:[["0",0],["1",0],["2",0]],fiftyMoveRule,
    states:[{name:white,instruction:["readwhite","0",[self?white:"inc"]]},
      ...self?[]:[{name:"inc",instruction:[right?"readwhite":"increment","0",[white]]}]]};
  const p=await createCustomPosition(definition,"locks",pieces),game=new SparseGame(new PositionStore(p.manifest,p.templates,"",p.chunks));
  const playback=await MachinePlayback.attach(game,{validateMoves:automatic});
  const opponent=new ReviewedBlackOpponent(automatic?new MachineStrategy(game.store,reviews):{store:game.store});
  const locks=p.manifest.overview.components.filter(p=>game.store.templates[p[0]].source==="transitions/bishop_lock.txt");
  return {game,playback,opponent,locks};
}

for(const right of [false,true])for(const fifty of [false,true])for(const repeatFirst of [false,true])
test(`WHITE entrance 1 → ${repeatFirst?"2 → 2′":"2′ → 2"} closes the live route, then the other lock (${right?"R":"L"}, 50-move ${fifty})`,async()=>{
  const {game,playback,opponent,locks}=await fixture(fifty,false,right,true);await reachChoice(playback);
  const instance=playback.active.instance,first=instance.square(repeatFirst?"repeat":"2"),last=instance.square(repeatFirst?"2":"repeat");
  assert.equal(instance.binding.source,`transitions/transition_entrance_${right?"r":"l"}_with_white_input.txt`);
  const stateLock=name=>stateEntranceLock(game,locks,name);
  const expected=stateLock(repeatFirst?"inc":"white"),other=stateLock(repeatFirst?"white":"inc");
  const automaticReply=async expectedMove=>{
    const before=game.snapshot(),history=[...game.history],reply=await opponent.propose(game,playback);
    assert.equal(reply.ok,true,reply.reason);assert.deepEqual(game.snapshot(),before);assert.deepEqual(game.history,history);
    assert.deepEqual({from:reply.from,to:reply.to},expectedMove);
    assert.equal((await opponent.play(game,reply)).ok,true);
    return reply;
  };
  assert.equal((await game.move(playback.choices[0].from,first)).ok,true);
  await automaticReply({from:instance.square("alpha"),to:instance.square("beta")});
  assert.equal((await game.move(first,last)).ok,true);await playback.prepare();
  assert.deepEqual(await opponent.nextLock(game,playback),expected,"Only the queen's current exit square selects the first lock");
  assert.match((await automaticReply(expected)).reason,/bishop lock/);
  assert.equal((await game.move(last,first)).ok,true);
  assert.deepEqual(await opponent.nextLock(game,playback),other,"A closed first lock leaves the other route's lock");
  assert.match((await automaticReply(other)).reason,/bishop lock/);
  for(const lock of [expected,other])assert.equal(await game.pieceAt(...lock.to),"bishopsB","Both state locks eventually close");
});

test("WHITE returns below the exit lock at ply 67 in either order of the two entrance stops",async t=>{
  const definition={name:"WHITE return",start:"white",registers:[["0",0],["1",0],["2",0]],fiftyMoveRule:false,
    states:[{name:"inc",instruction:["increment","0",["white"]]},
      {name:"white",instruction:["readwhite","0",["halt"]]},{name:"halt",instruction:["halt"]}]};
  const p=await createCustomPosition(definition,"return",pieces);
  const store=new PositionStore(p.manifest,p.templates,"",p.chunks);
  const opponent=new ReviewedBlackOpponent(new MachineStrategy(store,reviews));
  const game=new SparseGame(store),playback=await MachinePlayback.attach(game,{requireWhiteInput:true,lockHistory:true});
  for(let i=0;i<52;i++){
    if(playback.needsWhiteInput)assert.ok(playback.confirmWhiteInput(2).ok);
    const step=await playback.next();assert.ok(step.ok,step.message);
  }
  assert.deepEqual(playback.choices[0].from,[330,23]);
  const next=t.mock.method(MachinePlayback.prototype,"next");
  let board;
  for(const [a,b] of [[51,65],[65,51]]){
    let from=[330,23];
    for(const to of [[330,a],[330,b],[330,79],[347,79],[347,96],[453,96],[462,96],[462,35]]){
      const step=await game.move(from,to);assert.ok(step.ok,step.message);
      await playback.prepare();
      if(game.history.length===67)break;
      if(playback.paused){
        const reply=await opponent.propose(game,playback);assert.ok(reply.ok,reply.reason);
        assert.ok((await opponent.play(game,reply)).ok);
      }else assert.ok((await playback.next()).ok);
      from=to;
    }
    assert.equal(game.history.length,67);
    assert.equal(playback.deviation.index,a===65?54:52);
    board??=game.snapshot();assert.deepEqual(game.snapshot(),board);
    next.mock.resetCalls();
    const reply=await opponent.propose(game,playback);assert.ok(reply.ok,reply.reason);
    assert.deepEqual({from:reply.from,to:reply.to},{from:[331,45],to:[330,44]});
    assert.equal(next.mock.callCount(),0,"Selecting a lock must not play future instructions");
    assert.deepEqual(game.snapshot(),board);
    assert.ok((await opponent.play(game,reply)).ok);
    assert.equal(await game.pieceAt(330,44),"bishopsB");
    game.undo();await playback.prepare();
    assert.deepEqual(await opponent.nextLock(game,playback),{from:reply.from,to:reply.to});
    while(game.history.length>52)game.undo();
    await playback.prepare();
    assert.equal(playback.whiteInputCount,2);
  }
});

test("after entering HALT there is no further lock, but a retreat still closes its entrance",async()=>{
  const definition={name:"HALT",start:"h",registers:[["0",0],["1",0],["2",0]],fiftyMoveRule:false,
    states:[{name:"h",instruction:["halt"]}]};
  const p=await createCustomPosition(definition,"halt",pieces);
  const store=new PositionStore(p.manifest,p.templates,"",p.chunks);
  const opponent=new ReviewedBlackOpponent(new MachineStrategy(store,reviews));
  const game=new SparseGame(store),playback=await MachinePlayback.attach(game);
  const lock=moveFor(store.manifest.overview.components.find(part=>store.templates[part[0]].source==="transitions/bishop_lock.txt"));
  const above=playback.choices[0].from,below=[lock.to[0],lock.to[1]-6];
  assert.ok((await game.move(above,below)).ok);await playback.prepare();
  const reply=await opponent.propose(game,playback);
  assert.equal(reply.ok,false);assert.match(reply.reason,/HALT has no further bishop lock/);
  const king=await opponent.kingWait(game);
  assert.ok((await game.move(king.from,king.to)).ok);
  assert.ok((await game.move(below,above)).ok);await playback.prepare();
  assert.deepEqual(await opponent.nextLock(game,playback),lock);
});

test("WHITE entrance cached candidates follow a later queen switch and Undo before either lock closes",async()=>{
  const {game,playback,opponent,locks}=await fixture(true,false,false,true);await reachChoice(playback);
  const instance=playback.active.instance,repeat=instance.square("repeat"),continueSquare=instance.square("2");
  assert.equal((await game.move(playback.choices[0].from,repeat)).ok,true);
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal((await game.move(repeat,continueSquare)).ok,true);await playback.prepare();
  const anchor={deviation:{...playback.deviation}},stateLock=name=>stateEntranceLock(game,locks,name);
  const continuing=stateLock("inc"),repeating=stateLock("white");
  assert.deepEqual(await opponent.nextLock(game,anchor),continuing);
  const route=opponent.lockRoute;
  // A legal register wait lets the queen switch again while both locks stay open.
  const wait=await opponent.waitWithRegister(game);assert.equal(wait.ok,true,wait.reason);
  assert.equal((await game.move(wait.from,wait.to)).ok,true);
  assert.equal((await game.move(continueSquare,repeat)).ok,true);
  assert.deepEqual(await opponent.nextLock(game,anchor),repeating,"The cached route must not retain the prior queen square");
  assert.equal(opponent.lockRoute,route,"Only route metadata is cached");
  game.undo();game.undo();
  assert.deepEqual(await opponent.nextLock(game,anchor),continuing,"Undo restores the current-square decision");
  assert.equal(opponent.lockRoute,route);
});

for(const right of [false,true])for(const repeat of [false,true])
test(`WHITE entrance cached routes follow the live ${repeat?"repeat arrival beyond the connector":"continue diagonal"} after switching (${right?"R":"L"})`,async()=>{
  const reference=await fixture(true,false,right,true);await reachChoice(reference.playback);
  const authored=[];
  for(let i=0;i<10;i++){
    const line=reference.playback.active.instance.line.id;
    const result=await reference.playback.next(i===0?(repeat?"white-repeat":"white-continue"):null);assert.equal(result.ok,true,result.message);
    authored.push({...reference.game.history.at(-1),line});
  }
  const {game,playback,opponent,locks}=await fixture(true,false,right,true);await reachChoice(playback);
  const instance=playback.active.instance,first=instance.square(repeat?"2":"repeat"),last=instance.square(repeat?"repeat":"2");
  assert.equal((await game.move(playback.choices[0].from,first)).ok,true);
  const restore=await opponent.propose(game,playback);assert.equal(restore.ok,true,restore.reason);
  assert.equal((await opponent.play(game,restore)).ok,true);
  assert.equal((await game.move(first,last)).ok,true);await playback.prepare();
  const anchor={deviation:{...playback.deviation}},expected=stateEntranceLock(game,locks,repeat?"white":"inc");
  assert.deepEqual(await opponent.nextLock(game,anchor),expected);
  const route=opponent.lockRoute;assert.equal(route.locks.length,2);
  const wait=async()=>{
    const move=await opponent.waitWithRegister(game);assert.equal(move.ok,true,move.reason);
    assert.equal((await game.move(move.from,move.to)).ok,true);
  };
  await wait();
  let checkedArrivalDeviation=false;
  for(const [i,move] of authored.slice(2).entries()){
    if(!repeat && i===0){
      const midpoint=move.from.map((v,d)=>(v+move.to[d])/2);
      assert.equal((await game.move(move.from,midpoint)).ok,true);
      assert.deepEqual(await opponent.nextLock(game,anchor),expected,"A point along the live diagonal selects continue");
      assert.equal(opponent.lockRoute,route);
      await wait();
      assert.equal((await game.move(midpoint,move.to)).ok,true);
    }else assert.equal((await game.move(move.from,move.to)).ok,true);
    if(move.line.includes("departure"))continue;
    assert.deepEqual(await opponent.nextLock(game,anchor),expected,"Leaving the entrance follows the queen's actual route");
    assert.equal(opponent.lockRoute,route,"Live route filtering preserves both cached branch candidates");
    assert.equal(route.locks.length,2);
    if(repeat && move.piece==="bishopsB" && !checkedArrivalDeviation){
      const at=game.history.findLast(m=>m.piece==="queensW").to,offPath=[at[0]+1,at[1]+1];
      assert.equal((await game.move(at,offPath)).ok,true);
      assert.deepEqual(await opponent.nextLock(game,anchor),expected,"A legal diagonal stop inside repeat arrival still selects the repeat lock");
      assert.equal(opponent.lockRoute,route);
      game.undo();assert.deepEqual(await opponent.nextLock(game,anchor),expected);
      checkedArrivalDeviation=true;
    }
  }
  assert.equal(checkedArrivalDeviation,repeat);
  // The arrival exit is beyond the connector and above its unpassed lock.
  const at=game.history.findLast(m=>m.piece==="queensW").to;
  assert.equal(at[0],expected.to[0]);assert.ok(at[1]>expected.to[1]);
  for(const lock of route.locks)assert.equal(await game.pieceAt(...moveFor(lock).to),null);
});
async function reachChoice(playback) {
  for(let i=0;i<150;i++){
    if(playback.choices.some(c=>c.edge.id==="white-repeat"))return;
    const r=await playback.next();assert.equal(r.ok,true,r.message);
  }throw new Error("WHITE choice was not reached");
}

for(const right of [false,true])for(const fifty of [false,true])
test(`WHITE retreat before crossing the first gate closes the next state, then the departure lock (${right?"R":"L"}, 50-move ${fifty})`,async()=>{
  const {game,playback,opponent,locks}=await fixture(fifty,false,right,true);await reachChoice(playback);
  const instance=playback.active.instance,world=([x,y])=>[x+instance.origin[0],y+instance.origin[1]];
  const openingLength=game.history.length,first=instance.square("1"),above=world([22,0]),nearby=world([22,-1]),below=world([22,-20]);
  const nextState=stateEntranceLock(game,locks,"inc");
  const departure=locks.filter(p=>p[1]+4===first[0] && p[2]+8<first[1]).sort((a,b)=>b[2]-a[2])[0];
  assert.ok(departure);const lower=moveFor(departure);
  assert.ok(above[1]>lower.to[1]);assert.ok(below[1]<lower.to[1]);
  assert.equal(await game.pieceAt(...instance.square("alpha")),"bishopsB");
  const propose=async expected=>{
    const before=game.snapshot(),history=[...game.history];
    const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
    assert.deepEqual({from:reply.from,to:reply.to},expected);
    assert.deepEqual(game.snapshot(),before);assert.deepEqual(game.history,history);
    assert.equal(await game.pieceAt(...instance.square("alpha")),"bishopsB","The unpassed gate stays open");
    return reply;
  };
  assert.equal((await game.move(first,above)).ok,true);
  assert.equal(await opponent.strategy.at(game,above),null,"Retreat lands outside the approved local capture policy");
  const next=await propose(nextState);await propose(nextState);
  assert.equal((await opponent.play(game,next)).ok,true);
  assert.equal((await game.move(above,nearby)).ok,true);
  const other=await propose(stateEntranceLock(game,locks,"white"));
  assert.equal((await opponent.play(game,other)).ok,true);
  assert.equal((await game.move(nearby,below)).ok,true);
  assert.equal(await opponent.strategy.at(game,below),null);
  assert.deepEqual(await opponent.nextLock(game,playback),lower,"Crossing below the outgoing lock makes that lock next");
  const close=await propose(lower);assert.equal((await opponent.play(game,close)).ok,true);
  assert.equal(await game.pieceAt(...lower.to),"bishopsB");
  const blocked=await game.move(below,first);assert.equal(blocked.ok,false,"The closed lower lock prevents reentry");
  assert.equal(await game.pieceAt(...instance.square("alpha")),"bishopsB");
  // Undo the closures and retreats, then replay from the same opening.
  while(game.history.length>openingLength)game.undo();playback.sync();await playback.prepare();
  assert.equal(playback.choices.some(c=>c.edge.id==="white-repeat"),true);
  assert.equal((await game.move(first,above)).ok,true);await playback.prepare();
  assert.deepEqual(await opponent.nextLock(game,playback),nextState,"Undo does not retain the later lower-lock decision");
  await propose(nextState);
});

for(const right of [false,true])
test(`WHITE repeating the state does not count an earlier traversal as crossing the newly opened gate (${right?"R":"L"})`,async()=>{
  const {game,playback,opponent,locks}=await fixture(true,false,right,true);await reachChoice(playback);
  const firstInstance=playback.active.instance,openingLength=game.history.length;
  assert.equal((await playback.next("white-repeat")).ok,true);await reachChoice(playback);
  const instance=playback.active.instance;
  assert.deepEqual(instance.origin,firstInstance.origin);
  assert.ok(game.history.length>openingLength);
  const openings=game.history.filter(m=>m.piece==="bishopsB"
    && m.from.every((v,i)=>v===instance.square("beta")[i]) && m.to.every((v,i)=>v===instance.square("alpha")[i]));
  assert.equal(openings.length,2,"The first gate opened separately for each WHITE traversal");
  const below=[instance.square("1")[0],instance.origin[1]];
  assert.equal((await game.move(instance.square("1"),below)).ok,true);
  assert.equal(await opponent.strategy.at(game,below),null);
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual({from:reply.from,to:reply.to},stateEntranceLock(game,locks,"inc"));
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal(await game.pieceAt(...instance.square("alpha")),"bishopsB");
});

for(const right of [false,true])
test(`WHITE retreat directly below the departure lock closes it without restoring the unpassed gate (${right?"R":"L"})`,async()=>{
  const {game,playback,opponent,locks}=await fixture(true,false,right,true);await reachChoice(playback);
  const instance=playback.active.instance,first=instance.square("1"),below=[first[0],instance.origin[1]-20];
  const lower=moveFor(locks.filter(p=>p[1]+4===first[0] && p[2]+8<first[1]).sort((a,b)=>b[2]-a[2])[0]);
  assert.equal((await game.move(first,below)).ok,true);
  assert.equal(await opponent.strategy.at(game,below),null);
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual({from:reply.from,to:reply.to},lower);
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal(await game.pieceAt(...instance.square("alpha")),"bishopsB");
  assert.equal((await game.move(below,first)).ok,false);
});

for(const right of [false,true])
test(`WHITE early gate crossing keeps capture priority and permits restoring the crossed bishop (${right?"R":"L"})`,async()=>{
  const {game,playback,opponent}=await fixture(true,false,right,true);await reachChoice(playback);
  const instance=playback.active.instance,first=instance.square("1"),above=[first[0],instance.square("beta")[1]+1];
  assert.ok(above[1]<instance.square("repeat")[1],"The queen crossed beta without reaching either named branch square");
  assert.equal((await game.move(first,above)).ok,true);
  const square=await opponent.strategy.at(game,above);assert.ok(square?.captures.length);
  const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.to,above,"Approved local capture takes priority over moving the gate or a lock");
  assert.ok(reply.startCertificate);
  // The capture decision above prepares the same live defense rules. Check
  // their gate eligibility separately: an early crossing already permits it.
  const defense=await opponent.prescribedDefense(game,playback,above,()=>true);
  assert.equal(defense?.ok,true,defense?.reason);
  assert.deepEqual({from:defense.from,to:defense.to},{from:instance.square("alpha"),to:instance.square("beta")});
});

for(const fifty of [false,true])test(`WHITE closes the continue lock when no forcing repeat cue is reachable (50-move ${fifty})`,async()=>{
  const {game,playback,opponent,locks}=await fixture(fifty);await reachChoice(playback);
  const whiteState=playback.chapters.at(-1).context.state,q=playback.choices[0].from;
  assert.equal((await game.move(q,[q[0],q[1]+1])).ok,true);await playback.prepare();
  const before=game.snapshot(),history=[...game.history],lock=await opponent.nextLock(game,playback);
  assert.ok(lock,opponent.lockIssue);
  assert.ok(locks.some(p=>!p[3].includes(whiteState) && JSON.stringify(moveFor(p))===JSON.stringify(lock)));
  assert.deepEqual(game.snapshot(),before);assert.deepEqual(game.history,history);
  assert.deepEqual(await opponent.nextLock(game,playback),lock,"Repeated lookup uses the same route");
});

test("a certificate wait can fork the live route only through the same deviation prefix",async t=>{
  const {game,playback,opponent}=await fixture();await reachChoice(playback);
  const queen=playback.choices[0].from;
  assert.ok((await game.move(queen,[queen[0],queen[1]+1])).ok);
  await playback.prepare();
  const expected=await opponent.nextLock(game,playback);
  assert.ok(expected);
  const before=game.snapshot(),probe=new SparseGame(game.store);
  probe.restore(game);probe.history=game.history.slice();
  const attach=t.mock.method(MachinePlayback,"attach");
  const select=()=>new ReviewedBlackOpponent(opponent.strategy).nextLock(probe,playback);
  assert.deepEqual(await select(),expected);
  assert.equal(attach.mock.callCount(),0,"the hypothetical wait should not replay the machine from ply zero");
  probe.history[0]={...probe.history[0]};
  assert.deepEqual(await select(),expected);
  assert.equal(attach.mock.callCount(),1,"a different prefix requires independent playback");
  assert.deepEqual(game.snapshot(),before);
});

test("a WHITE clock reset still selects a route, or closes the only remaining lock",async()=>{
  for(const cached of [false,true]){
    const {game,playback,opponent}=await fixture();await reachChoice(playback);
    if(cached){
      const q=playback.choices[0].from;assert.equal((await game.move(q,[q[0],q[1]+1])).ok,true);await playback.prepare();
      const lock=await opponent.nextLock(game,playback);assert.ok(lock);
      assert.equal((await game.move(lock.from,lock.to)).ok,true);
    }
    const pawn=clockPawnPosition(game.store.manifest,game.history);
    assert.equal((await game.move(pawn,[pawn[0],pawn[1]+1])).ok,true);await playback.prepare();
    const next=await opponent.nextLock(game,playback);
    if(cached) {
      assert.ok(next,opponent.lockIssue);
      assert.equal(await game.pieceAt(...next.from),"bishopsB","Close the other, still-open lock");
      assert.equal(await game.pieceAt(...next.to),null);
      assert.equal(opponent.lockIssue,null);
    } else {
      assert.ok(next);assert.equal(opponent.lockIssue,null);
      assert.deepEqual(next,moveFor(opponent.lockRoute.whiteChoice.branches["white-continue"][0]));
    }
    game.undo();if(cached){game.undo();playback.sync();assert.ok(await opponent.nextLock(game,playback),"Undo recomputes the live route choice");}
  }
});

test("lock candidates are rechecked after either closure, both closures, and Undo",async()=>{
  const {game,playback,opponent}=await fixture();await reachChoice(playback);
  const pawn=clockPawnPosition(game.store.manifest,game.history);
  assert.equal((await game.move(pawn,[pawn[0],pawn[1]+1])).ok,true);await playback.prepare();
  const initial=await opponent.nextLock(game,playback);assert.ok(initial);
  const candidates=opponent.lockRoute.locks.map(moveFor);assert.equal(candidates.length,2);
  for(const [i,first] of candidates.entries()) {
    assert.equal((await game.move(first.from,first.to)).ok,true);
    assert.deepEqual(await opponent.nextLock(game,playback),candidates[1-i]);
    game.undo();
    assert.deepEqual(await opponent.nextLock(game,playback),initial,"Undo restores the two-open-lock route choice");
  }
  assert.equal((await game.move(candidates[0].from,candidates[0].to)).ok,true);
  let at=clockPawnPosition(game.store.manifest,game.history);assert.equal((await game.move(at,[at[0],at[1]+1])).ok,true);
  assert.equal((await game.move(candidates[1].from,candidates[1].to)).ok,true);
  at=clockPawnPosition(game.store.manifest,game.history);assert.equal((await game.move(at,[at[0],at[1]+1])).ok,true);
  const next=await opponent.nextLock(game,playback);assert.ok(next);assert.equal(await game.pieceAt(...next.to),"bishopsB");
  opponent.waitWithRegister=async()=>({ok:true,reason:"test register wait"});
  const wait=await opponent.wait(game,playback);assert.equal(wait.ok,true,wait.reason);assert.equal(wait.reason,"test register wait");
});

test("a foreign bishop on the preferred WHITE branch does not mark its lock closed",async()=>{
  const {game,playback,opponent}=await fixture();await reachChoice(playback);
  const wait=async()=>{
    const pawn=clockPawnPosition(game.store.manifest,game.history);
    assert.ok((await game.move(pawn,[pawn[0],pawn[1]+1])).ok);await playback.prepare();
  };
  await wait();
  const preferred=await opponent.nextLock(game,playback);
  assert.equal(opponent.lockRoute.locks.length,2);
  const otherBishop=[preferred.to[0]-1,preferred.to[1]+1];
  game.dynamic.set(otherBishop.join(),"bishopsB");game.rayCache.clear();
  assert.ok((await game.move(otherBishop,preferred.to)).ok);
  await wait();
  assert.deepEqual(await opponent.nextLock(game,playback),preferred);
  assert.equal((await opponent.wait(game,playback)).ok,false);
  assert.ok(game.undo());assert.ok(game.undo());
  assert.deepEqual(await opponent.nextLock(game,playback),preferred);
  const reply=await opponent.wait(game,playback);
  assert.deepEqual({from:reply.from,to:reply.to},preferred);
});

test("refutation waits still choose a lock after the state queen is captured",async()=>{
  const {game,playback,opponent}=await fixture();await reachChoice(playback);
  const queen=playback.choices[0].from,pawn=clockPawnPosition(game.store.manifest,game.history);
  assert.equal((await game.move(pawn,[pawn[0],pawn[1]+1])).ok,true);await playback.prepare();
  assert.ok(await opponent.nextLock(game,playback));
  // Model the certificate's already-verified queen capture. The route choice
  // is irrelevant to her after capture, even though its original anchor remains.
  game.dynamic.delete(queen.join());game.removed.add(queen.join());
  game.history.push({piece:"pawnsB",from:[queen[0]+1,queen[1]+1],to:queen,captured:"queensW"});
  assert.ok(await opponent.nextLock(game,playback),opponent.lockIssue);
  assert.equal(opponent.lockIssue,null);
});

for(const right of [false,true])test(`WHITE repeat-lock selection uses both local resumption cues and live guards (${right?"R":"L"} departure)`,async()=>{
  const {game,playback,opponent}=await fixture(true,false,right);await reachChoice(playback);
  const instance=playback.active.instance,world=name=>instance.square(name);
  assert.equal(instance.binding.source,`transitions/transition_entrance_${right?"r":"l"}_with_white_input.txt`);
  assert.deepEqual(instance.line.repeatResumption.map(r=>instance.line.squares[r.cue]),[[39,25],[39,42]]);
  const index=game.history.length,anchor={deviation:{index}};
  // A legal return to the repeat route, with the earlier WHITE choice retained
  // as the deviation anchor. No White choice is played by lock selection.
  assert.equal((await game.move(playback.choices[0].from,world("repeat"))).ok,true);
  const before=game.snapshot(),history=[...game.history];
  const lower=await opponent.nextLock(game,anchor);assert.ok(lower,opponent.lockIssue);
  const route=opponent.lockRoute,higher=moveFor(route.whiteChoice.branches["white-continue"][0]);
  assert.deepEqual(lower,moveFor(route.whiteChoice.branches["white-repeat"][0]));
  assert.notDeepEqual(lower,higher);
  assert.deepEqual(game.snapshot(),before);assert.deepEqual(game.history,history);
  assert.equal(await opponent.canResumeWhiteRepeat(game,world("repeat"),instance),true,"Cue 3 is reachable and its pawn is undefended");

  // Closing either route takes precedence over the resumption test.
  for(const [first,other] of [[lower,higher],[higher,lower]]) {
    assert.equal((await game.move(first.from,first.to)).ok,true);
    assert.deepEqual(await opponent.nextLock(game,anchor),other);
    game.undo();assert.deepEqual(await opponent.nextLock(game,anchor),lower);
  }
  // A blocker denies the cue: alignment alone must not suffice.
  const blocker=world("repeat").map((v,i)=>v+(i===0?1:0));
  const saved=game.snapshot();game.dynamic.set(blocker.join(),"pawnsW");game.positionVersion++;game.rayCache.clear();
  assert.deepEqual(await opponent.nextLock(game,anchor),higher);
  game.restore(saved);game.positionVersion++;game.rayCache.clear();

  // Reach the other end of the gate by legal component moves.
  assert.equal((await game.move(world("alpha"),world("beta"))).ok,true);
  assert.equal((await game.move(world("repeat"),world("3"))).ok,true);
  assert.equal((await game.move(world("delta"),world("gamma"))).ok,true);
  const upperApproach=world("4").map((v,i)=>v-(i===1?1:0));
  assert.equal((await game.move(world("3"),upperApproach)).ok,true);
  assert.deepEqual(await opponent.nextLock(game,anchor),lower,"Cue 4 permits resumption while cue 3's pawn is guarded");
  assert.equal(opponent.lockRoute,route,"Cache only the route metadata, not the decision");
  assert.equal((await game.move(world("gamma"),world("delta"))).ok,true);
  assert.deepEqual(await opponent.nextLock(game,anchor),higher,"Cue 4's pawn is defended and the bishop blocks the path back to cue 3");
  game.undo();assert.deepEqual(await opponent.nextLock(game,anchor),lower);
  assert.equal(opponent.lockIssue,null);
});

test("a deviation inside the horizontal connector has the repeat arrival's unique next lock",async()=>{
  const {game,playback,opponent,locks}=await fixture();
  await reachChoice(playback);
  const branchIndex=game.history.length;
  for(let n=0;n<150 && playback.active.instance.line.id!=="transition-white-repeat-arrival";n++) {
    const r=await playback.next(playback.choices.find(c=>c.edge.id==="white-repeat")?.edge.id);assert.equal(r.ok,true,r.message);
  }
  assert.equal(playback.active.instance.line.id,"transition-white-repeat-arrival");
  const arrival=playback.active.instance,source="transitions/horizontal_white_input_connector.txt";
  const connector=game.store.manifest.overview.components.find(p=>game.store.templates[p[0]].source===source);
  const from=playback.choices[0].from,to=[connector[1]+Math.floor(game.store.templates[connector[0]].width/2),from[1]];
  assert.equal((await game.move(from,to)).ok,true);await playback.prepare();
  const next=await opponent.nextLock(game,playback);assert.ok(next,opponent.lockIssue);
  const exit=arrival.square("2"),expected=locks.filter(p=>p[1]+4===exit[0] && p[2]+8<exit[1])
    .sort((a,b)=>b[2]-a[2])[0];
  assert.ok(expected);assert.deepEqual(next,moveFor(expected));
  // A sacrifice into the connector wall resets the clock, but not the route.
  assert.equal((await game.move(next.from,next.to)).ok,true);
  const targets=game.store.templates[connector[0]].pieces.filter(p=>p[2]==="pawnsB")
    .map(p=>[p[0]+connector[1],p[1]+connector[2]]);
  let victim;
  for(const target of targets)if(await game.validatePattern("queensW",to,target,"pawnsB")){victim=target;break;}
  assert.ok(victim,"Find a real capturable connector wall pawn");
  assert.equal((await game.move(to,victim)).ok,true);playback.sync();
  assert.deepEqual(await opponent.nextLock(game,playback),next);assert.equal(opponent.lockIssue,null);
  // A deviation anchored before the repeat/continue choice must also respect
  // the queen's current connector, rather than replaying both old choices.
  const earlier={deviation:{index:branchIndex,move:game.history[branchIndex]}};
  assert.deepEqual(await opponent.nextLock(game,earlier),next);assert.equal(opponent.lockIssue,null);
  assert.equal(opponent.lockRoute.locks.length,1,"The connector commits to repeat even with an older route anchor");
});

test("two WHITE routes reaching the same lock remain unambiguous after a clock reset",async()=>{
  const {game,playback,opponent}=await fixture(true,true);await reachChoice(playback);
  const pawn=clockPawnPosition(game.store.manifest,game.history);assert.equal((await game.move(pawn,[pawn[0],pawn[1]+1])).ok,true);
  await playback.prepare();assert.ok(await opponent.nextLock(game,playback),opponent.lockIssue);
});

test("entering a guarded lock corridor does not advance past its blocking square; crossing and retreat do",async()=>{
  for(const beyond of [false,true]){
    const {game,playback,opponent,locks}=await fixture();
    let lock,choice;
    for(let n=0;n<100;n++){
      choice=playback.choices[0];
      if(choice?.piece==="queensW" && choice.from[0]===choice.to[0])lock=locks.find(p=>{
        const to=moveFor(p).to;return to[0]===choice.from[0] && to[1]>Math.min(choice.from[1],choice.to[1])+1 && to[1]<Math.max(choice.from[1],choice.to[1])-1;
      });
      if(lock)break;assert.equal((await playback.next()).ok,true);
    }
    assert.ok(lock);const expected=moveFor(lock),dy=Math.sign(choice.to[1]-choice.from[1]);
    const stop=[expected.to[0],expected.to[1]+(beyond?dy:-dy)];
    assert.equal((await game.move(choice.from,stop)).ok,true);await playback.prepare();
    const actual=await opponent.nextLock(game,playback);assert.ok(actual,opponent.lockIssue);
    if(!beyond)assert.deepEqual(actual,expected,"Still close this lock while its blocked square lies ahead");
    else {
      assert.notDeepEqual(actual,expected);
      assert.equal((await game.move(actual.from,actual.to)).ok,true);
      assert.equal((await game.move(stop,choice.from)).ok,true);await playback.prepare();
      assert.deepEqual(await opponent.nextLock(game,playback),expected,"Retreat makes the crossed lock relevant again");
      game.undo();game.undo();playback.sync();assert.deepEqual(await opponent.nextLock(game,playback),actual);
    }
  }
});
