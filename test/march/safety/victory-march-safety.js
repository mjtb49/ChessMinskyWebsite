import assert from "node:assert/strict";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {preparePieceHistory} from "../../../src/chess/piece-origins.js";
import {findBlackKingCapture} from "../../../src/chess/king-squares.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {marchExchangeState,marchMoveAllowed,proposeVictoryMarch} from "../../../src/march/victory-march.js";
import {findEscortedMove} from "../../../src/march/victory-march-escort.js";
import {clearMarchObstruction} from "../../../src/march/victory-march-clearance.js";
import {forkMarchGame} from "../../../src/march/victory-march-history.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";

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

test("march projections use the actual branch for long-history identity checks",async t=>{
  const {game,policy,march}=position([[0,1,"queensW"],[2,1,"queensW"]]);
  t.after(()=>policy.dispose());
  game.history=Array.from({length:512},(_,i)=>{
    const side=i%2,step=Math.floor(i/2)%2,file=20+3*side;
    return {from:[file+step,step],to:[file+1-step,1-step],piece:side?"bishopsB":"bishopsW",captured:null};
  });
  game.history[1]=queenMove([11,11],[12,12]);
  const parent=preparePieceHistory(game.history),branch=forkMarchGame(game);
  const next=queenMove([12,12],[13,13]);
  branch.history.push(next);
  let actual;
  const invariants={
    staticCaptureRestriction:async()=>false,
    inspect:async(board,{lookup})=>{
      assert.ok(lookup?.matches(board.history));
      actual=lookup.originAt([13,13],"queensW");
      return {ok:false};
    },
  };
  async function check(expected){
    await marchMoveAllowed(branch,queenMove([2,1],[6,1]),march,{invariants,lookup:parent});
    assert.deepEqual(actual,expected);
  }
  await check([11,11]);
  branch.history.pop();
  await check([13,13]);
  branch.history.push(next);
  branch.history[1]=queenMove([10,10],[12,12]);
  await check([10,10]);
  assert.deepEqual(parent.originAt([12,12],"queensW"),[11,11]);
});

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

test("a physical escort outside the guardian list takes a standing register before a rook at 92",async()=>{
  const arrival=[14,1],register=[14,11],rook=[21,8],knight=[25,4],escort=[0,1];
  const {game,policy}=position([[2,1,"queensW"]],[register],[
    [...knight,"knightsW"],[...rook,"rooksB"],[21,12,"queensW"]]);
  // The editor can supply a physical escort without an original guardian role.
  const setup=game.snapshot();setup.dynamic.set(escort.join(),"queensW");game.restore(setup);
  try{
    assert.ok((await game.move([2,1],arrival)).ok);
    assert.ok((await game.move(register,arrival)).ok);
    const march=await victoryMarchState(game),rules=await policy.worldInvariants();
    assert.ok((await marchExchangeState(game,march)).pending.has(arrival.join()));
    assert.ok((await rules.queenTargetDefenses(game,arrival)).every(context=>!context.originallyExposed));
    for(let turn=0;turn<46;turn++){
      const back=turn%2;
      assert.ok((await game.move(back?[27,5]:knight,back?knight:[27,5])).ok);
      assert.ok((await game.move(back?[21,9]:rook,back?rook:[21,9])).ok);
      if(turn===0){
        const ordinary=await policy.propose(game);
        assert.deepEqual(ordinary.to,[21,9]);assert.equal(ordinary.captured,"rooksB");
      }
    }
    assert.equal(game.halfmoves,92);
    const reply=await policy.propose(game);
    assert.ok(reply.ok,reply.reason);
    assert.deepEqual(reply.from,escort);assert.deepEqual(reply.to,arrival);
    assert.equal(reply.marchStage,"escort-recapture");
    assert.ok((await policy.play(game,reply)).ok);assert.equal(game.halfmoves,0);
  }finally{policy.dispose();}
});

test("a standing ordinary register retains its preferred queen ahead of other physical defenders",async()=>{
  const arrival=[14,3],register=[14,11],left=[0,3],right=[27,3];
  for(const kind of ["guardians","state queen","unregistered escort"]){
    const wall=[[2,3,"queensW"]],extras=[[13,1,"pawnsW"],[22,8,"knightsB"]];
    if(kind==="guardians")wall.push([...left,"queensW"]);
    const rightOrigin=[27,4];
    if(kind!=="unregistered escort")extras.push([...rightOrigin,"queensW"]);
    const {game,policy}=position(wall,[register],extras);
    if(kind==="state queen")game.store.manifest.markers.whiteQueenStart=rightOrigin;
    if(kind!=="guardians"){
      const setup=game.snapshot();setup.dynamic.set(left.join(),"queensW");game.restore(setup);
    }
    try{
      assert.ok((await game.move([13,1],[13,2])).ok);
      assert.ok((await game.move([22,8],[24,9])).ok);
      if(kind!=="unregistered escort"){
        assert.ok((await game.move(rightOrigin,right)).ok);
        assert.ok((await game.move([24,9],[22,8])).ok);
      }
      assert.ok((await game.move([2,3],arrival)).ok);
      assert.ok((await game.move(register,arrival)).ok);
      const rules=await policy.worldInvariants();
      assert.ok((await rules.queenTargetDefenses(game,arrival)).every(context=>!context.originallyExposed));
      assert.ok(await game.validatePattern("pawnsW",[13,2],arrival,"queensB"));
      if(kind==="guardians")assert.deepEqual((await policy.propose(game)).from,left);
      game.halfmoves=92;
      const reply=await policy.propose(game);
      assert.ok(reply.ok,reply.reason);assert.deepEqual(reply.to,arrival);
      assert.deepEqual(reply.from,kind==="state queen"?right:left);
      assert.ok((await policy.play(game,reply)).ok);assert.equal(game.halfmoves,0);
    }finally{policy.dispose();}
  }
});

function breachedWall(registers=[[14,1],[4,-4],[26,24]],moreQueens=[],gateDefenders=[]) {
  // The first pair leaves to the right of x=3. The next two native
  // queens can emerge to its left through the very same pawn opening.
  const upper={source:"test/departure-wall",width:8,height:6,pieces:[
    ...Array.from({length:8},(_,x)=>[x,2,"pawnsW"]),
    ...[[0,3],[1,3],[2,3],[3,3],[4,3],[5,3],[6,3],[7,3],[1,4],[5,4],[6,5]].map(at=>[...at,"queensW"])
  ]};
  const lower={source:"test/lower-wall",width:8,height:6,pieces:[
    [3,5,"pawnsB"],[3,4,"pawnsW"],[3,3,"rooksW"],[3,2,"queensW"],...moreQueens
  ]};
  const outside={source:"test/registers",width:32,height:40,
    pieces:[...registers.map(([x,y])=>[x,y+6,"queensB"]),[24,30,"knightsB"],
      ...gateDefenders.map(([x,y,piece])=>[x,y+6,piece])]};
  const part=[0,0,0,0],chunks={"0,0":[part,[3,3,20,10]],"0,-1":[[1,1,0,-12],[2,2,0,-6]]};
  const manifest={bounds:{minX:-3,minY:-14,maxX:31,maxY:32},chunkSize:64,chunks:{"0,0":{file:"a"},"0,-1":{file:"b"}},
    maxComponentWidth:32,maxComponentHeight:40,lines:[],states:[],overview:{components:[[1,0,-12],[3,20,10]],walls:[]},
    markers:{registerQueens:registers,whiteQueenStart:[-1,30]},kings:{black:[[30,30]]}};
  const store=new PositionStore(manifest,[upper,lower,outside,remoteLock],"",chunks);
  return {game:new SparseGame(store),policy:new WhiteStrategy(store),registers};
}

test("a second register taking a recapturer who has regained an escort can itself be recaptured",async()=>{
  const {game,policy,registers}=breachedWall();
  const play=async(from,to)=>{const r=await game.move(from,to);assert.ok(r.ok,r.message);};
  const wait=async()=>await game.pieceAt(24,24)==="knightsB"?play([24,24],[22,23]):play([22,23],[24,24]);
  await play([3,3],[3,4]);await wait();
  await play([3,2],[3,3]);await wait();
  await play([2,3],[4,1]);await play(registers[0],[4,1]);
  await play([1,4],[4,1]);await wait();
  // The original recapturer now has a second actual traveller beside her.
  await play([4,3],[3,2]);await play(registers[1],[4,1]);
  const march=await victoryMarchState(game),exchange=await marchExchangeState(game,march);
  assert.ok(exchange.pending.has("4,1"));
  const response=await policy.propose(game);
  assert.ok(response.ok,response.reason);assert.deepEqual(response.to,[4,1]);assert.equal(response.captured,"queensB");
  assert.ok((await policy.play(game,response)).ok);
  assert.ok((await marchExchangeState(game,march)).survivors.has("4,1"));
  policy.dispose();
});

test("after the last traveller falls, a replacement from the active wall can take the interceptor immediately",async()=>{
  const {game,policy,registers}=breachedWall([[20,1],[4,-4],[30,14]]);
  const play=async(from,to)=>assert.ok((await game.move(from,to)).ok,`Stand-alone physical move ${from} to ${to}`);
  const follow=async()=>{
    const move=await policy.propose(game);
    assert.ok(move.ok,move.reason);
    assert.ok((await policy.play(game,move)).ok);
    return move;
  };
  await play([3,3],[3,4]);
  await play([24,24],[22,23]);
  const opening=await follow();
  assert.equal(opening.marchStage,"open-wall",`Expected a quiet opening, got ${opening.from} to ${opening.to}`);
  await play([22,23],[24,24]);
  const first=await follow();
  assert.equal(first.marchStage,"leave-wall");assert.deepEqual(first.from,[2,3]);
  await play(registers[0],first.to);
  const defender=await follow();
  assert.deepEqual(defender.from,[1,4]);assert.deepEqual(defender.to,first.to);
  const march=await victoryMarchState(game);
  assert.deepEqual([...(await marchExchangeState(game,march)).survivors],[first.to.join()]);
  assert.equal(march.activations.length,1);
  // The register that can take this queen again does not pin her to the
  // recapture square. Keep the same identity across a matched move and Undo.
  await play([24,24],[22,23]);
  const rules=await policy.worldInvariants();
  assert.equal(await marchMoveAllowed(game,queenMove(first.to,[8,1]),march,{invariants:rules,travelling:true}),true);
  const continuing=await follow();
  assert.deepEqual(continuing.from,first.to);
  assert.deepEqual([...(await marchExchangeState(game,march)).survivors],[continuing.to.join()]);
  assert.ok(game.undo());assert.ok(game.undo());
  await play(registers[1],defender.to);
  assert.equal((await marchExchangeState(game,march)).lost.has(game.history.length-1),true);
  const replacement=await follow();
  assert.equal(replacement.marchStage,"leave-wall");
  assert.deepEqual(replacement.from,[4,3]);assert.deepEqual(replacement.to,[2,1]);
  await play([24,24],[22,23]);
  const onward=await follow();
  assert.equal(onward.role,"march-register-capture",onward.reason);
  assert.deepEqual(onward.from,replacement.to);
  assert.deepEqual(onward.to,defender.to);
  assert.equal(onward.captured,"queensB");
  assert.equal((await victoryMarchState(game)).activations.length,1);
  await play([22,23],[24,24]);
  const next=await follow();
  assert.equal(next.piece,"queensW");
});

test("a lone recapturer clears the breached pawn file and activates the receiving wall with two registers still live",async()=>{
  const {game,policy,registers}=breachedWall([[14,1],[30,14],[31,14]]);
  const play=async(from,to)=>{const result=await game.move(from,to);assert.ok(result.ok,from+" to "+to+": "+result.message);};
  const wait=async()=>await game.pieceAt(24,24)==="knightsB"?play([24,24],[22,23]):play([22,23],[24,24]);
  const follow=async()=>{const reply=await policy.propose(game);assert.ok(reply.ok,reply.reason);await play(reply.from,reply.to);return reply;};
  await play([3,3],[3,4]);await play(registers[0],[14,-7]);
  for(const [from,to] of [[[3,2],[3,3]],[[2,3],[4,1]],[[1,4],[3,2]],[[4,1],[3,0]]]){
    await play(from,to);await wait();
  }
  await play([3,0],[3,-7]);await play([14,-7],[3,-7]);
  const take=await follow();
  assert.deepEqual([take.from,take.to,take.captured],[[3,2],[3,-7],"queensB"]);
  for(const stage of ["clear-pawn-file","push-wall-pawn","clear-guardian","activate-wall"]){
    await wait();const reply=await follow();assert.equal(reply.marchStage,stage,reply.reason);
    if(stage==="clear-pawn-file")assert.deepEqual(reply.from,take.to);
  }
  assert.equal((await victoryMarchState(game)).part[1],1);
  for(const at of registers.slice(1))assert.equal(await game.pieceAt(...at),"queensB");
});

for(const [piece,defender] of [["pawnsB",[4,-6]],["bishopsB",[8,-2]]]){
  test(`the escort retakes a ${piece} that intercepted the receiving-pawn capture, then finishes the handoff`,async()=>{
    const {game,policy}=breachedWall([[30,20],[27,18],[28,14]],[],[[...defender,piece]]);
    const play=async(a,b)=>{const r=await game.move(a,b);assert.ok(r.ok,r.message);};
    const wait=async()=>await game.pieceAt(24,24)==="knightsB"?play([24,24],[22,23]):play([22,23],[24,24]);
    for(const [from,to] of [[[3,3],[3,4]],[[3,2],[3,3]],[[2,3],[4,1]],[[1,4],[3,2]],[[4,1],[3,0]]]){
      await play(from,to);await wait();
    }
    await play([3,0],[3,-7]);await play(defender,[3,-7]);
    const march=await victoryMarchState(game);
    assert.ok((await marchExchangeState(game,march)).pending.has("3,-7"));
    const reply=await policy.propose(game);
    assert.ok(reply.ok,reply.reason);assert.deepEqual([reply.to,reply.captured],[[3,-7],piece]);
    await play(reply.from,reply.to);
    assert.ok((await marchExchangeState(game,march)).survivors.has("3,-7"));
    for(let n=0;n<12 && (await victoryMarchState(game)).part[1]===0;n++){
      await wait();const step=await policy.propose(game);assert.ok(step.ok,step.reason);await play(step.from,step.to);
    }
    assert.equal((await victoryMarchState(game)).part[1],1);
  });
}

test("a visitor from an earlier wall can clear the next pair's ray and remain guarded",async()=>{
  const {game,policy}=breachedWall(undefined,[[4,2,"queensW"]]);
  const play=async(from,to)=>{const result=await game.move(from,to);assert.ok(result.ok,from+" to "+to+": "+result.message);};
  const wait=async()=>await game.pieceAt(24,24)==="knightsB"?play([24,24],[22,23]):play([22,23],[24,24]);
  // The first sortie leaves two physical visitors in the open strip. Two
  // native queens then leave a different wall and encounter them on rank -1.
  for(const [from,to] of [
    [[3,3],[3,4]],[[3,2],[3,3]],[[2,3],[4,1]],[[1,4],[3,2]],
    [[4,1],[-4,1]],[[-4,1],[-4,-1]],[[3,2],[0,-1]],[[0,-1],[-1,-2]],[[-1,-2],[-3,-2]],
    [[3,-10],[-6,-1]],[[-6,-1],[-8,-1]],[[4,-10],[-5,-10]],[[-5,-10],[-5,-1]],[[-5,-1],[-7,-1]]
  ]){await play(from,to);await wait();}
  const march=await victoryMarchState(game),invariants=await policy.worldInvariants(),isCurrent=()=>true;
  assert.equal(march.activations.length,2);
  const acceptOn=(board,move)=>marchMoveAllowed(board,move,march,{invariants,travelling:true});
  const nextOn=async board=>{
    const move=await findEscortedMove(board,[[-7,-1],[-8,-1]],[],[-1,-1],{accept:m=>acceptOn(board,m),isCurrent});
    return move&&{ok:true,move};
  };
  assert.equal(await nextOn(game),null);
  const next=await clearMarchObstruction(game,march,await marchExchangeState(game,march),{accept:m=>acceptOn(game,m),nextOn,isCurrent});
  assert.equal(next?.stage,"clear-travel-path");assert.deepEqual(next.move.from,[-4,-1]);
  await play(next.move.from,next.move.to);await wait();
  const forward=await nextOn(game);assert.deepEqual(forward.move.to,[-1,-1]);await play(forward.move.from,forward.move.to);
  assert.equal((await victoryMarchState(game)).activations.length,2);
});

test("after both visitors die over the receiving pawn, a replacement sortie finishes that same opening",async()=>{
  const {game,policy,registers}=breachedWall([[14,1],[9,-1],[31,19]]);
  const play=async(from,to)=>{
    const result=await game.move(from,to);assert.ok(result.ok,`${from} to ${to}: ${result.message}`);
  };
  const wait=async()=>await game.pieceAt(24,24)==="knightsB"?play([24,24],[22,23]):play([22,23],[24,24]);
  await play([3,3],[3,4]);await play(registers[0],[14,-7]);
  for(const [from,to] of [[[3,2],[3,3]],[[2,3],[4,1]],[[1,4],[3,2]],[[4,1],[3,0]]]){
    await play(from,to);await wait();
  }
  await play([3,0],[3,-7]);await play([14,-7],[3,-7]);
  await play([3,2],[3,-7]);await play(registers[1],[3,-7]);
  const stages=[];
  for(let i=0;i<24;i++){
    const reply=await policy.propose(game);assert.ok(reply.ok,reply.reason);
    stages.push(reply.marchStage);
    await play(reply.from,reply.to);
    if((await victoryMarchState(game)).part[1]===1)break;
    await wait();
  }
  assert.equal((await victoryMarchState(game)).part[1],1);
  assert.ok(stages.includes("leave-wall") && stages.includes("activate-wall"),stages.join());
  assert.equal(await game.pieceAt(...registers[2]),"queensB");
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

test("the outside pawn resets on the first White turn at or above 92 quiet halfmoves",async()=>{
  const f=position([[0,1,"queensW"],[2,2,"pawnsW"]]);
  const invariants=await f.policy.worldInvariants();
  f.game.store.manifest.markers.clockPawnStart=[2,2];
  f.game.halfmoves=91;
  assert.notEqual((await proposeVictoryMarch(f.game,f.march,{invariants})).marchStage,"clock-pawn");
  for(const incoming of [92,93,98,99]){
    f.game.halfmoves=incoming;
    assert.equal(await marchMoveAllowed(f.game,queenMove([0,1],[1,2]),f.march,{invariants}),incoming<98);
    const reply=await proposeVictoryMarch(f.game,f.march,{invariants});
    assert.ok(reply.ok,reply.reason);
    assert.equal(reply.marchStage,"clock-pawn");
    assert.ok((await f.game.move(reply.from,reply.to)).ok);
    assert.equal(f.game.halfmoves,0);
    assert.ok(f.game.undo());
  }
  f.policy.dispose();
});

test("a quiet continuation at the deadline yields to a safe king capture of its attacker when no reserve pawn can move",async()=>{
  const king=[1,6],rook=[1,7];
  const {game,policy,march}=position([[0,1,"queensW"]],[],[[...king,"kingsW"],[...rook,"rooksB"]]);
  game.store.manifest.kings.white=[king];
  const quiet={ok:true,piece:"kingsW",from:king,to:[2,5],captured:null};
  try{
    const invariants=await policy.worldInvariants();
    assert.ok(await marchMoveAllowed(game,quiet,march,{invariants}));
    for(const clock of [98,99]){
      game.halfmoves=clock;
      const reply=await proposeVictoryMarch(game,march,{invariants,quietContinuation:quiet});
      assert.ok(reply.ok,reply.reason);
      assert.deepEqual([reply.from,reply.to,reply.captured],[king,rook,"rooksB"]);
      assert.ok((await game.move(reply.from,reply.to)).ok);
      assert.equal(game.halfmoves,0);
      assert.equal(await findBlackKingCapture(game),null);
      assert.ok(game.undo());
    }
  }finally{policy.dispose();}
});

for(const denial of ["available","blocked","captured","exhausted"])test("earlier opened wall clock reserve: "+denial,async()=>{
  const extras=[[14,10,"pawnsW"],[17,11,"bishopsW"]];
  if(denial!=="exhausted")extras.push([17,10,"pawnsW"]);
  const f=position([[0,1,"queensW"]],[[14,20]],extras),game=f.game;
  f.march.activations=[{part:[1,1,0,0]},{part:f.march.part}];
  for(const [from,to] of [
    [[14,10],[14,11]],[[14,20],[14,19]],[[17,11],[18,12]],
    [[14,19],denial==="available"?[14,18]:denial==="captured"?[14,11]:[14,12]],
  ])assert.ok((await game.move(from,to)).ok);
  game.halfmoves=denial==="exhausted"?98:92;
  const reply=await proposeVictoryMarch(game,f.march,{invariants:await f.policy.worldInvariants()});
  if(denial==="exhausted"){
    assert.equal(reply.ok,false);
    assert.equal(reply.clockResetUnavailable,true,reply.reason);
  }else{
    assert.ok(reply.ok,reply.reason);
    assert.equal(reply.marchStage,"clock-pawn");
    assert.deepEqual(reply.from,denial==="available"?[14,11]:[17,10]);
    assert.ok((await game.move(reply.from,reply.to)).ok);
    assert.equal(game.halfmoves,0);
  }
  f.policy.dispose();
});

for(const [name,slider,origin,attack,king] of [
  ["register queen","queensB",[18,9],[18,10],[10,10]],
  ["bishop","bishopsB",[19,15],[18,14],[10,6]],
])test(`a ${name} pin cannot turn the clock-pawn reset into a capture of White's second king`,async()=>{
  const pawn=[14,10],reserve=[3,2],extras=[...[[7,23],king].map(at=>[...at,"kingsW"]),
    [...pawn,"pawnsW"],[28,25,"knightsB"]];
  if(slider!=="queensB")extras.push([...origin,slider]);
  const {game,policy}=position([[0,1,"queensW"],[3,1,"pawnsW"]],slider==="queensB"?[origin]:[],extras);
  game.store.manifest.markers.clockPawnStart=pawn;
  game.store.manifest.kings.white=[[7,23],king];
  try{
    for(const [from,to] of [[[3,1],reserve],[[28,25],[26,24]],[[0,1],[0,2]],[origin,attack]])
      assert.ok((await game.move(from,to)).ok);
    for(const clock of [92,99]){
      game.halfmoves=clock;
      assert.ok((await game.move(pawn,[14,11])).ok);
      const winningReply=await findBlackKingCapture(game);
      assert.deepEqual(winningReply?.from,attack);
      assert.deepEqual(winningReply?.to,king);
      assert.ok((await game.move(attack,king)).ok);
      assert.deepEqual(game.outcome,{result:"win",winner:"B",reason:"king-capture"});
      assert.ok(game.undo());assert.ok(game.undo());
      const reply=await policy.propose(game);
      assert.ok(reply.ok,reply.reason);
      assert.deepEqual(reply.from,reserve);
      assert.ok((await policy.play(game,reply)).ok);
      assert.equal(game.halfmoves,0);
      assert.equal(await findBlackKingCapture(game),null);
      assert.ok(game.undo());
    }
  }finally{policy.dispose();}
});

test("a register offer cannot draw the only blocker off a king's diagonal at the reset threshold",async()=>{
  const register=[6,2],guard=[2,2],alternate=[6,5],king=[0,0],bishop=[4,4];
  for(const hasAlternate of [false,true]){
    const extras=[[...king,"kingsW"],[...bishop,"bishopsB"],[18,8,"knightsB"]];
    if(hasAlternate)extras.push([...alternate,"queensW"]);
    const {game,policy}=position([[1,1,"queensW"],[3,1,"pawnsW"]],[register],extras);
    game.store.manifest.kings.white=[king];
    game.store.manifest.markers.clockPawnStart=[3,1];
    try{
      assert.ok((await game.move([1,1],guard)).ok);
      assert.ok((await game.move([18,8],[20,9])).ok);
      game.halfmoves=93;
      assert.ok((await game.move(guard,register)).ok);
      assert.deepEqual((await findBlackKingCapture(game))?.from,bishop);
      assert.ok(game.undo());
      const reply=await policy.propose(game);
      assert.ok(reply.ok,reply.reason);
      assert.deepEqual(reply.from,hasAlternate?alternate:[3,1]);
      if(hasAlternate)assert.deepEqual(reply.to,register);
      assert.ok((await policy.play(game,reply)).ok);
      assert.equal(game.halfmoves,0);
      assert.equal(await findBlackKingCapture(game),null);
    }finally{policy.dispose();}
  }
});

test("an overlapping component keeps ownership of its pawn at the clock deadline",async()=>{
  const f=position([[0,1,"queensW"]],[[14,20]],[[1,2,"pawnsW"]]);
  assert.ok((await f.game.move([1,2],[1,3])).ok);
  assert.ok((await f.game.move([14,20],[14,19])).ok);
  f.game.halfmoves=99;
  const response=await proposeVictoryMarch(f.game,f.march,{invariants:await f.policy.worldInvariants()});
  assert.equal(response.clockResetUnavailable,true,response.reason);
  f.policy.dispose();
});

test("the HALT state queen's quiet approach uses the march clock reserve as soon as it is due",async()=>{
  for(const [clock,blocked,expected] of [[91,false,"halt-continuation"],[92,false,"clock-pawn"],[93,true,"halt-continuation"],[98,false,"clock-pawn"],[99,true,null]]){
    const extras=[[24,16,"queensW"],[25,19,"kingsB"],[18,8,"knightsB"],[20,1,"pawnsW"]];
    if(blocked)extras.push([20,2,"pawnsB"]);
    const {game,policy}=position([[0,1,"queensW"]],[],extras),manifest=game.store.manifest;
    game.store.templates[1].source="state_caps/halt_state_top.txt";
    manifest.overview.components.push([1,0,0]);
    manifest.markers.whiteQueenStart=[24,16];
    manifest.markers.clockPawnStart=[20,1];
    manifest.kings.black=[[25,19]];
    manifest.fiftyMoveRule=true;
    try{
      assert.ok((await game.move([0,1],[0,2])).ok);
      assert.ok((await game.move([18,8],[20,9])).ok);
      game.halfmoves=clock;
      const reply=await policy.propose(game);
      if(expected===null){
        assert.equal(reply.ok,false);
        assert.equal(reply.clockResetUnavailable,true,reply.reason);
        continue;
      }
      assert.ok(reply.ok,reply.reason);
      assert.equal(reply.marchStage??reply.role,expected,reply.reason);
      assert.ok((await policy.play(game,reply)).ok);
      assert.equal(game.halfmoves,expected==="clock-pawn"?0:clock+1);
    }finally{policy.dispose();}
  }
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
  // Keep this local Black queen confined. The released queen and the
  // untouched JZ guardian guard the same target from two sides of the room.
  const boundary=[];
  for(let x=0;x<=7;x++)for(let y=0;y<=8;y++){
    if(x!==0&&x!==7&&y!==0&&y!==8)continue;
    if((x===0&&(y===2||y===3)) || (x===2&&y===0))continue;
    boundary.push([x,y,"pawnsW"]);
  }
  const f=position([[0,3,"queensW"]],[],[[2,0,"queensW"],[2,6,"queensB"],...boundary]);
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
  game.halfmoves=92;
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

test("a reset turn prefers a standing ordinary register to a local capture and the outside pawn",async()=>{
  const register=[6,2],rook=[1,6],king=[4,3];
  for(const [clock,target] of [[91,rook],[92,register],[93,register],[99,register],[92,king]]){
    const extras=[[3,4,"queensW"],[13,6,"rooksB"]];
    if(target===king)extras.push([...king,"kingsB"]);
    const {game,policy}=position([[0,1,"queensW"],[3,1,"pawnsW"]],[register],extras);
    if(target===king)game.store.manifest.kings.black=[king];
    game.store.manifest.markers.clockPawnStart=[3,1];
    try{
      assert.ok((await game.move([0,1],[1,2])).ok);
      assert.ok((await game.move([13,6],rook)).ok);
      game.halfmoves=clock;
      const rules=await policy.worldInvariants();
      assert.ok((await rules.queenTargetDefenses(game,register)).every(context=>!context.originallyExposed));
      const reply=await policy.propose(game);
      assert.ok(reply.ok,reply.reason);
      assert.deepEqual(reply.to,target);
      assert.ok((await policy.play(game,reply)).ok);
      assert.equal(game.halfmoves,0);
      if(target===king)assert.equal(game.outcome?.winner,"W");
    }finally{policy.dispose();}
  }
});

test("a reset turn takes the register before a standing authored capture, then fulfills the remaining obligation",async()=>{
  const register=[6,2],entrance=[13,24];
  for(const clock of [91,92]){
    const {game,policy}=position([[0,1,"queensW"],[3,1,"pawnsW"]],[register],[
      [12,23,"pawnsW"],[...entrance,"pawnsB"],[18,8,"knightsB"]]);
    game.store.templates[1].source="transitions/transition_entrance_l.txt";
    game.store.manifest.markers.clockPawnStart=[3,1];
    try{
      assert.ok((await game.move([0,1],[1,2])).ok);
      assert.ok((await game.move([18,8],[20,9])).ok);
      game.halfmoves=clock;
      const reply=await policy.propose(game);
      assert.ok(reply.ok,reply.reason);
      assert.deepEqual(reply.to,clock<92?entrance:register);
      assert.ok((await policy.play(game,reply)).ok);
      if(clock===92){
        assert.ok((await game.move([20,9],[18,8])).ok);
        const due=await policy.propose(game);
        assert.equal(due.authoredCaptureException,"transition-entrance-recapture");
        assert.deepEqual(due.to,entrance);
      }
    }finally{policy.dispose();}
  }
});

test("a safe exposed-register capture keeps priority even when it temporarily leaves the queen without an escort",async()=>{
  const {game,policy}=position([[0,1,"queensW"],[0,2,"queensW"]],[[3,10],[6,2]]);
  assert.ok((await game.move([0,1],[1,2])).ok);
  assert.ok((await game.move([3,10],[3,4])).ok);
  const march=await victoryMarchState(game),rules=await policy.worldInvariants();
  const isolated=queenMove([1,2],[3,4],"queensB");
  assert.ok((await rules.queenTargetDefenses(game,isolated.to)).some(context=>context.originallyExposed));
  assert.ok((await rules.inspect(game,{move:isolated})).ok);
  assert.equal(await marchMoveAllowed(game,isolated,march,{invariants:rules,prescribedCapture:true}),true);
  const reply=await policy.propose(game);
  assert.equal(reply.role,"exposed-register-queen-capture",reply.reason);
  assert.deepEqual(reply.from,[1,2]);assert.deepEqual(reply.to,[3,4]);
  assert.ok((await policy.play(game,reply)).ok);
  assert.equal(await game.pieceAt(6,2),"queensB");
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
  for(const clock of [game.halfmoves,92,99]){
    const branch=forkMarchGame(game);
    branch.halfmoves=clock;
    const reply=await policy.propose(branch);
    assert.ok(reply.ok,reply.reason);assert.deepEqual(reply.to,safeTarget);
    assert.ok((await policy.play(branch,reply)).ok);
    assert.equal(branch.halfmoves,0);
    assert.equal(await branch.pieceAt(...registers[0]),"queensB");
  }
  policy.dispose();
});
