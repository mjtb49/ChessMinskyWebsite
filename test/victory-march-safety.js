import assert from "node:assert/strict";
import test from "node:test";
import {SparseGame} from "../dist/game.js";
import {PositionStore} from "../dist/position-store.js";
import {WhiteStrategy} from "../dist/white-strategy.js";
import {marchExchangeState,marchMoveAllowed,proposeVictoryMarch} from "../dist/victory-march.js";
import {victoryMarchState} from "../dist/victory-march-state.js";

const remoteLock={source:"transitions/bishop_lock.txt",width:8,height:18,pieces:[[3,4,"pawnsB"],[5,4,"pawnsB"]]};

function position(wall,registers=[],extras=[]) {
  const template={source:"test/queen-wall",width:4,height:4,pieces:wall};
  const pieces={source:"test/outside",width:32,height:32,pieces:[...extras,...registers.map(at=>[...at,"queensB"])]};
  const manifest={bounds:{minX:-3,minY:-3,maxX:31,maxY:31},chunkSize:64,chunks:{"0,0":{file:"memory"}},
    maxComponentWidth:32,maxComponentHeight:32,lines:[],states:[],overview:{walls:[],components:[[2,20,10]]},
    markers:{registerQueens:registers,whiteQueenStart:[1,3]},kings:{black:[[30,30]]}};
  const part=[0,0,0,0],store=new PositionStore(manifest,[template,pieces,remoteLock],"",{"0,0":[part,[1,1,0,0],[2,2,20,10]]});
  const game=new SparseGame(store);
  return {game,policy:new WhiteStrategy(store),march:{part,ply:0,origin:[0,1]}};
}

const queenMove=(from,to,captured=null)=>({from,to,piece:"queensW",captured});

test("a travelling queen needs a physical White queen defender while any register survives",async()=>{
  const move=queenMove([0,1],[6,1]);
  for(const [markers,allowed] of [[[[26,24]],false],[[],true]]) {
    const f=position([[0,1,"queensW"],[0,2,"queensW"]],markers);
    assert.equal(await marchMoveAllowed(f.game,move,f.march,{invariants:await f.policy.worldInvariants(),travelling:true}),allowed);
  }
  const f=position([[2,1,"queensW"],[0,1,"queensW"]],[[26,24]]);
  assert.ok(await marchMoveAllowed(f.game,queenMove([2,1],[6,1]),f.march,
    {invariants:await f.policy.worldInvariants(),travelling:true}));
});

test("a quiet partner move cannot leave the other traveller unprotected",async()=>{
  const f=position([[0,1,"queensW"],[2,1,"queensW"]],[[26,24]]);
  assert.ok((await f.game.move([2,1],[6,1])).ok);
  const rules=await f.policy.worldInvariants();
  assert.equal(await marchMoveAllowed(f.game,queenMove([0,1],[1,2]),f.march,{invariants:rules}),false);
  assert.equal(await marchMoveAllowed(f.game,queenMove([0,1],[1,1]),f.march,{invariants:rules}),true);
});

test("a safe physical recapture is available even when no third White queen guards the recapturer",async()=>{
  for(const [markers,backup] of [
    [[[6,8]],false],[[[6,8],[24,24]],false],[[[6,8],[24,24]],true],
  ]) {
    const f=position([[2,1,"queensW"],[0,1,"queensW"]],markers,backup?[[10,1,"queensW"]]:[]);
    const invariants=await f.policy.worldInvariants(),move=queenMove([2,1],[6,1]);
    assert.ok(await marchMoveAllowed(f.game,move,f.march,{invariants,travelling:true}));
    assert.ok((await f.game.move(move.from,move.to)).ok);
    assert.ok((await f.game.move(markers[0],move.to)).ok);
    const reply=await proposeVictoryMarch(f.game,f.march,{invariants});
    assert.ok(reply.ok,reply.reason);
    assert.equal(reply.marchStage,"escort-recapture");
    assert.deepEqual(reply.to,move.to);
    assert.equal(reply.captured,"queensB");
  }
});

function breachedWall() {
  // The first pair leaves to the right of x=3. The next two native
  // queens can emerge to its left through the very same pawn opening.
  const upper={source:"test/departure-wall",width:8,height:6,pieces:[
    ...Array.from({length:8},(_,x)=>[x,2,"pawnsW"]),
    ...[[0,3],[1,3],[2,3],[3,3],[4,3],[5,3],[6,3],[7,3],[1,4],[5,4],[6,5]].map(at=>[...at,"queensW"])
  ]};
  const lower={source:"test/lower-wall",width:8,height:6,pieces:[
    [3,5,"pawnsB"],[3,4,"pawnsW"],[3,3,"rooksW"],[3,2,"queensW"]
  ]};
  const registers=[[14,1],[4,-4],[26,24]];
  const outside={source:"test/registers",width:32,height:40,
    pieces:[...registers.map(([x,y])=>[x,y+6,"queensB"]),[24,30,"knightsB"]]};
  const part=[0,0,0,0],chunks={"0,0":[part,[3,3,20,10]],"0,-1":[[1,1,0,-12],[2,2,0,-6]]};
  const manifest={bounds:{minX:-3,minY:-14,maxX:31,maxY:32},chunkSize:64,chunks:{"0,0":{file:"a"},"0,-1":{file:"b"}},
    maxComponentWidth:32,maxComponentHeight:40,lines:[],states:[],overview:{components:[[1,0,-12],[3,20,10]],walls:[]},
    markers:{registerQueens:registers,whiteQueenStart:[-1,30]},kings:{black:[[30,30]]}};
  const store=new PositionStore(manifest,[upper,lower,outside,remoteLock],"",chunks);
  return {game:new SparseGame(store),policy:new WhiteStrategy(store),registers};
}

test("a second register capture of the exposed recapturer restarts the pair at the latest activated wall",async()=>{
  const {game,policy,registers}=breachedWall();
  const play=async(from,to)=>assert.ok((await game.move(from,to)).ok,`Stand-alone physical move ${from} to ${to}`);
  const follow=async()=>{
    const move=await policy.propose(game);
    assert.ok(move.ok,move.reason);
    assert.ok((await policy.play(game,move)).ok);
    return move;
  };
  await play([3,3],[3,4]);
  await play([24,24],[22,23]);
  assert.equal((await follow()).marchStage,"open-wall");
  await play([22,23],[24,24]);
  const first=await follow();
  assert.equal(first.marchStage,"leave-wall");assert.deepEqual(first.from,[2,3]);
  await play(registers[0],first.to);
  const defender=await follow();
  assert.deepEqual(defender.from,[1,4]);assert.deepEqual(defender.to,first.to);
  const march=await victoryMarchState(game);
  assert.deepEqual([...(await marchExchangeState(game,march)).waiting],[first.to.join()]);
  assert.equal(march.activations.length,1);
  // If Black declines the second capture, the recapturer may wait
  // unguarded but cannot travel to another unguarded square.
  await play([24,24],[22,23]);
  const rules=await policy.worldInvariants();
  assert.equal(await marchMoveAllowed(game,queenMove(first.to,[8,1]),march,{invariants:rules,travelling:true}),false);
  const continuing=await follow();
  assert.notDeepEqual(continuing.from,first.to);
  assert.deepEqual([...(await marchExchangeState(game,march)).waiting],[first.to.join()]);
  assert.ok(game.undo());assert.ok(game.undo());
  await play(registers[1],defender.to);
  assert.equal((await marchExchangeState(game,march)).lost.has(game.history.length-1),true);
  const replacement=await follow();
  assert.equal(replacement.marchStage,"leave-wall");
  assert.deepEqual(replacement.from,[4,3]);assert.deepEqual(replacement.to,[2,1]);
  await play([24,24],[22,23]);
  const partner=await follow();
  assert.equal(partner.marchStage,"leave-wall");assert.deepEqual(partner.from,[5,4]);
  assert.equal((await victoryMarchState(game)).activations.length,1);
  await play([22,23],[24,24]);
  const onward=await follow();
  assert.equal(onward.role,"march-register-capture",onward.reason);
  assert.deepEqual(onward.from,replacement.to);
  assert.deepEqual(onward.to,defender.to);
  assert.equal(onward.captured,"queensB");
});

test("a register capture of a stationary wall queen or the state queen does not compel an escort recapture",async()=>{
  for(const victim of [[2,3],[1,3]]) {
    const f=position([[...victim,"queensW"],[victim[0],1,"queensW"],[3,0,"queensW"]],[[6,3]]);
    assert.ok((await f.game.move([3,0],[3,1])).ok);
    assert.ok((await f.game.move([6,3],victim)).ok);
    const reply=await proposeVictoryMarch(f.game,f.march,{invariants:await f.policy.worldInvariants()});
    assert.notEqual(reply.marchStage,"escort-recapture");
    assert.doesNotMatch(reply.reason,/intercepted|physical queen recapture/);
  }
});

test("escort protection cannot rely on a recapture across a forbidden pipe",async()=>{
  const f=position([[0,1,"queensW"],[2,1,"queensW"]],[[13,8]]);
  const template=f.game.store.templates[1];
  template.source="misc/pipe_l_no_leak.txt";
  // Probe an opened crossing with the file at x=11. Black can take the
  // leader on x=13. Only the rear queen on the far side could take back.
  f.game.store.manifest.lines=[[1,11,1,0,1,3,11,0,"pipe"]];
  const leader=[12,1];
  assert.ok((await f.game.move([2,1],leader)).ok);
  const move=queenMove(leader,[13,1]);
  assert.equal(await marchMoveAllowed(f.game,move,f.march,{invariants:await f.policy.worldInvariants(),travelling:true}),false);
});

test("a pawn resets the clock before Black can obtain the hundredth quiet halfmove",async()=>{
  const f=position([[0,1,"queensW"],[2,2,"pawnsW"]]);
  const invariants=await f.policy.worldInvariants();
  f.game.store.manifest.markers.clockPawnStart=[2,2];
  f.game.halfmoves=98;
  assert.equal(await marchMoveAllowed(f.game,queenMove([0,1],[1,2]),f.march,{invariants}),false);
  const reply=await proposeVictoryMarch(f.game,f.march,{invariants});
  assert.ok(reply.ok,reply.reason);
  assert.equal(reply.marchStage,"clock-pawn");
  assert.ok((await f.game.move(reply.from,reply.to)).ok);
  assert.equal(f.game.halfmoves,0);
});

test("even a quiet march cannot occupy a fixed pawn recapture restriction",async()=>{
  const f=position([[0,1,"queensW"]],[],[[6,2,"rooksB"],[6,3,"pawnsB"],[6,1,"pawnsB"],[7,2,"pawnsB"],[5,2,"pawnsB"]]);
  const rules=await f.policy.worldInvariants(),move=queenMove([0,1],[4,1]);
  assert.equal((await rules.staticCaptureRestriction(move.to)).kind,"pawn-recapture");
  assert.equal(await marchMoveAllowed(f.game,move,f.march,{invariants:rules}),false);
});

test("a capture candidate cannot activate a second crossing unless it takes the king",async()=>{
  const f=position([[0,1,"queensW"]],[],[[10,1,"queensW"],[12,1,"pawnsB"],[10,4,"kingsB"]]);
  f.game.store.templates[0].source="misc/pipe_l_leak.txt";
  f.game.store.templates[1].source="misc/pipe_r_no_leak.txt";
  const invariants=await f.policy.worldInvariants();
  const from=[10,1], pawn={from,to:[12,1],piece:"queensW",captured:"pawnsB"};
  const king={from,to:[10,4],piece:"queensW",captured:"kingsB"};
  assert.equal(await marchMoveAllowed(f.game,pawn,null,{invariants}),true);
  assert.equal(await marchMoveAllowed(f.game,pawn,f.march,{invariants}),false);
  assert.equal(await marchMoveAllowed(f.game,king,f.march,{invariants}),true);
});

for(const source of ["state_blocks/jz.txt","state_blocks/black_input_gate.txt"]) {
  test(`the march bypasses an untouched ${source} unless a prescribed capture requires its queen`,async()=>{
    const f=position([[0,1,"queensW"]],[],[[10,1,"queensW"],[12,1,"pawnsB"],[10,4,"kingsB"]]);
    f.game.store.templates[1].source=source;
    const invariants=await f.policy.worldInvariants(),from=[10,1];
    const quiet=queenMove(from,[11,1]),pawn=queenMove(from,[12,1],"pawnsB");
    const permitted=(move,march,options={})=>marchMoveAllowed(f.game,move,march,{invariants,...options});
    assert.ok(await permitted(quiet,null),"the first native release may occur here");
    assert.equal(await permitted(quiet,f.march,{prescribedCapture:true}),false);
    assert.equal(await permitted(pawn,f.march),false);
    assert.ok(await permitted(pawn,f.march,{prescribedCapture:true}));
    assert.ok(await permitted(queenMove(from,[10,4],"kingsB"),f.march));
    const visited={part:[1,1,0,0],ply:0};
    assert.ok(await permitted(quiet,{...f.march,activations:[visited,f.march]}));
  });
}

test("an escort recapture prefers a released queen over waking a BLACK input guardian",async()=>{
  const f=position([[0,1,"queensW"],[2,1,"queensW"]],[[6,8]],[[7,2,"queensW"]]);
  f.game.store.templates[1].source="state_blocks/black_input_gate.txt";
  assert.ok((await f.game.move([2,1],[6,1])).ok);
  assert.ok((await f.game.move([6,8],[6,1])).ok);
  const reply=await proposeVictoryMarch(f.game,f.march,{invariants:await f.policy.worldInvariants()});
  assert.equal(reply.marchStage,"escort-recapture",reply.reason);
  assert.deepEqual(reply.from,[0,1]);
  assert.deepEqual(reply.to,[6,1]);
});

test("the live guardian priority takes the invader with the released queen and leaves JZ closed",async()=>{
  const f=position([[0,3,"queensW"]],[],[[2,0,"queensW"],[2,6,"queensB"]]);
  f.game.store.templates[1].source="state_blocks/jz.txt";
  assert.ok((await f.game.move([0,3],[0,2])).ok);
  assert.ok((await f.game.move([2,6],[2,2])).ok);
  assert.ok(await f.game.validatePattern("queensW",[2,0],[2,2],"queensB"));
  const reply=await f.policy.propose(f.game);
  assert.ok(reply.ok,reply.reason);
  assert.deepEqual(reply.from,[0,2]);
  assert.deepEqual(reply.to,[2,2]);
  assert.ok((await f.policy.play(f.game,reply)).ok);
  assert.equal((await victoryMarchState(f.game)).activations.length,1);
});

test("the live march takes a mutually defended register after Black moves elsewhere, then takes the second register",async()=>{
  const registers=[[6,2],[6,6]];
  const {game,policy}=position([[0,1,"queensW"],[0,2,"queensW"],[3,1,"pawnsW"]],registers,[[18,8,"knightsB"]]);
  game.store.manifest.markers.clockPawnStart=[3,1];
  assert.ok((await game.move([0,1],[1,2])).ok);
  assert.ok((await game.move([18,8],[20,9])).ok);
  const rules=await policy.worldInvariants();
  for(const [i,at] of registers.entries()){
    assert.ok(await game.validatePattern("queensB",registers[1-i],at,"queensW"));
    assert.ok((await rules.queenTargetDefenses(game,at)).every(context=>!context.originallyExposed));
  }
  game.halfmoves=98;
  const first=await policy.propose(game);
  assert.equal(first.role,"march-register-capture",first.reason);
  assert.deepEqual(first.from,[1,2]);assert.deepEqual(first.to,registers[0]);
  assert.ok((await policy.play(game,first)).ok);assert.equal(game.halfmoves,0);
  assert.ok((await game.move(registers[1],registers[0])).ok);
  const second=await policy.propose(game);
  assert.deepEqual(second.from,[0,2]);assert.deepEqual(second.to,registers[0]);
  assert.ok((await policy.play(game,second)).ok);
  assert.equal(game.history.filter(move=>move.captured==="queensB").length,2);
});

test("the state queen can take a previously moved register during the march",async()=>{
  const {game,policy}=position([[0,0,"queensW"],[1,3,"queensW"],[3,0,"pawnsW"]],[[9,6]],[[18,8,"knightsB"]]);
  assert.ok((await game.move([0,0],[0,1])).ok);
  assert.ok((await game.move([9,6],[9,3])).ok);
  assert.ok((await game.move([3,0],[3,1])).ok);
  assert.ok((await game.move([18,8],[20,9])).ok);
  const reply=await policy.propose(game);
  assert.equal(reply.role,"march-register-capture",reply.reason);
  assert.deepEqual(reply.from,[1,3]);assert.deepEqual(reply.to,[9,3]);
  assert.ok((await policy.play(game,reply)).ok);
});

test("an exposed register that would strand its capturer does not hide another allowed register capture",async()=>{
  const {game,policy}=position([[0,1,"queensW"],[0,2,"queensW"]],[[3,10],[6,2]]);
  assert.ok((await game.move([0,1],[1,2])).ok);
  assert.ok((await game.move([3,10],[3,4])).ok);
  const march=await victoryMarchState(game),rules=await policy.worldInvariants();
  const isolated=queenMove([1,2],[3,4],"queensB");
  assert.ok((await rules.queenTargetDefenses(game,isolated.to)).some(context=>context.originallyExposed));
  assert.ok((await rules.inspect(game,{move:isolated})).ok);
  assert.equal(await marchMoveAllowed(game,isolated,march,{invariants:rules,prescribedCapture:true}),false);
  const reply=await policy.propose(game);
  assert.equal(reply.role,"march-register-capture",reply.reason);
  assert.deepEqual(reply.from,[1,2]);assert.deepEqual(reply.to,[6,2]);
  assert.ok((await policy.play(game,reply)).ok);
  assert.equal(await game.pieceAt(3,4),"queensB");
});

test("the march skips a register on a fixed recapture restriction and takes another",async()=>{
  const registers=[[4,1],[1,8]];
  const {game,policy}=position([[1,0,"queensW"],[1,2,"queensW"]],registers,[
    [6,2,"rooksB"],[6,3,"pawnsB"],[6,1,"pawnsB"],[7,2,"pawnsB"],[5,2,"pawnsB"],[18,8,"knightsB"]]);
  const safeTarget=[1,40];
  game.turn="B";
  assert.ok((await game.move(registers[1],safeTarget)).ok);
  assert.ok((await game.move([1,0],[1,1])).ok);
  assert.ok((await game.move([18,8],[20,9])).ok);
  const rules=await policy.worldInvariants();
  assert.equal((await rules.staticCaptureRestriction(registers[0])).kind,"pawn-recapture");
  assert.ok(await game.validatePattern("queensW",[1,1],registers[0],"queensB"));
  const reply=await policy.propose(game);
  assert.ok(reply.ok,reply.reason);assert.deepEqual(reply.to,safeTarget);
  assert.ok((await policy.play(game,reply)).ok);
  assert.equal(await game.pieceAt(...registers[0]),"queensB");
});
