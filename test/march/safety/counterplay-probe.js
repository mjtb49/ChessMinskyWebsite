import assert from "node:assert/strict";
import test from "node:test";
import {choicesAfterWhite,interpositionSquares,lateFirstVacancy,progressKey,selectCandidates} from "../../../tools/march/fixtures/march-counterplay.js";
import {checkRoot,loadGames,replayGame} from "../../../tools/march/probes/probe-march-counterplay.js";
import {openingRegisterGame} from "../../../tools/march/probes/probe-opening-register-relays.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {captureBranchBoard} from "../../../src/review/march/captures/march-capture-branch.js";
import {findBlackKingCapture} from "../../../src/chess/king-squares.js";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {marchLockCapture} from "../../../src/march/routes/victory-march-destination.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {marchKingsSafeAfter,marchMoveAllowed} from "../../../src/march/victory-march.js";
import {presetStore,replayFourStateRegisterMarch} from "../../helpers/march-replay.js";

test("a register raid plays a distant physical king capture before selecting a first attack",async()=>{
  const store=await presetStore("small-inc"),game=new SparseGame(store);
  const playback=await MachinePlayback.attach(game);
  assert.ok((await playback.next()).ok);
  const king=[-910001,-810001],rook=[king[0]+17,king[1]];
  game.dynamic.set(king.join(),"kingsW");
  game.dynamic.set(rook.join(),"rooksB");
  const report=await openingRegisterGame(store,0,"raid",{startPlayback:playback,inventory:true,maxPlies:3});
  assert.equal(report.detail.winner,"B");
  assert.deepEqual(report.trace.map(m=>[m.from,m.to,m.captured]),[[rook,king,"kingsW"]]);
});

test("register interpositions use integral interior squares and stop at the first blocker",()=>{
  const leg={from:[-3,5],to:[5,5]}, diagonal={dx:1,dy:1,distance:8};
  assert.deepEqual([...interpositionSquares([-5,0],diagonal,leg)],[[0,5]]);
  assert.deepEqual([...interpositionSquares([-5,0],{...diagonal,distance:4},leg)],[]);
  assert.deepEqual([...interpositionSquares([0,0],diagonal,leg)],[]);
  assert.deepEqual([...interpositionSquares([0,0],diagonal,{from:[0,5],to:[5,0]})],[]);
  assert.deepEqual([...interpositionSquares([1,5],{dx:-1,dy:0,distance:2},leg)],[[0,5],[-1,5]]);
  assert.deepEqual([...interpositionSquares([6,5],{dx:-1,dy:0,distance:Infinity},leg)],
    [4,3,2,1,0,-1,-2].map(x=>[x,5]));
  const m=Number.MAX_SAFE_INTEGER, end={from:[m-5,0],to:[m,0]};
  assert.deepEqual([...interpositionSquares([-m,0],{dx:1,dy:0,distance:2*m,capture:true,blockerSquare:[m-2,0]},end)],
    [[m-4,0],[m-3,0],[m-2,0]]);
});

test("physical repetition keeps changed pieces, vacated squares and native activations distinct",()=>{
  const there={piece:"queensW",from:[1,2],to:[3,2]},back={piece:"queensW",from:there.to,to:there.from};
  assert.equal(progressKey([there,back],4),progressKey([],4));
  assert.notEqual(progressKey([{...there,captured:"pawnsB"},back],4),progressKey([],4));
  assert.notEqual(progressKey([there,back],4),progressKey([],6));
});

test("a kingless lock-pawn milestone cannot hide the next physical Black king capture",async t=>{
  const {library}=await loadGames(),{game,moves}=await replayGame("kingless-crossing",library);
  const start=moves.length-2,base=captureBranchBoard(game,start),policy=new WhiteStrategy(base.store);
  t.after(()=>policy.dispose());
  // The marching queen on (4,82) screens an editor-placed White king
  // until she captures the original lock pawn on (21,65).
  for(const [at,piece] of [[[3,82],"kingsW"],[[5,82],"rooksB"]]){
    assert.equal(await base.pieceAt(...at),null);base.dynamic.set(at.join(),piece);
  }
  assert.equal(await findBlackKingCapture(base),null);
  const black={...moves[start],families:["reference"]};
  const run=strategy=>checkRoot(base,moves,start,{localOnly:true,depth:1,tail:0},
    strategy,()=>({eligible:[black],selected:[black]}));
  const oldMove=moves.at(-1),probe=await run({
    worldInvariants:()=>policy.worldInvariants(),propose:async()=>({...oldMove,ok:true}),
    async play(board,move){
      const played=await board.move(move.from,move.to);
      const marchMilestone=marchLockCapture(board,move,board.history.length-1);
      assert.ok(marchMilestone);return {...played,marchMilestone};
    }
  }),line=probe.leaves[0];
  assert.equal(line.outcome,"Black king capture");
  assert.deepEqual(line.moves.map(m=>m.to),[black.to,[21,65],[3,82]]);
  assert.deepEqual(line.moves.at(-1).from,[5,82]);assert.equal(line.moves.at(-1).captured,"kingsW");

  for(const clock of [0,91,92,97,98]){
    base.halfmoves=clock;
    const {leaves:[reset]}=await run(policy);
    assert.equal(reset.outcome,"Continuation bound");
    assert.equal(reset.moves[0].clock,clock+1);
    assert.deepEqual(reset.moves[1].from,[2,184]);assert.deepEqual(reset.moves[1].to,[2,185]);
    assert.equal(reset.moves[1].clock,0);
  }

  for(const [rookMove,expectedPly,guarded] of [[null,203],[[5,83],201],[[4,82],203],[[4,82],203,true]]){
    const board=captureBranchBoard(base,start);board.halfmoves=0;
    if(guarded)board.dynamic.set("6,83","knightsB");
    let milestone;
    for(let turn=0;turn<8&&!milestone;turn++){
      const threat=turn===0?black:turn===1&&rookMove?{from:[5,82],to:rookMove}:await proposeDeviatorWait(board);
      assert.ok((await board.move(threat.from,threat.to)).ok);
      const reply=await policy.propose(board);assert.ok(reply.ok,reply.reason);
      if(turn===1&&rookMove?.[0]===4){
        assert.equal(reply.marchStage,"king-evasion");assert.deepEqual(reply.from,[3,82]);
        if(guarded){assert.deepEqual(reply.to,[2,81]);assert.equal(reply.captured,null);}
        else{assert.deepEqual(reply.to,[4,82]);assert.equal(reply.captured,"rooksB");}
      }
      const played=await policy.play(board,reply);assert.ok(played.ok);
      assert.equal(await findBlackKingCapture(board),null);
      milestone=played.marchMilestone;
    }
    assert.equal(milestone?.ply,expectedPly);assert.deepEqual(milestone.pawnOrigin,[21,65]);
  }
});

test("a remote king capture ends a restricted probe at the root or after a quiet White reply",async t=>{
  const {library}=await loadGames(),{game,moves}=await replayGame("kingless-crossing",library);
  const start=moves.length-2,policy=new WhiteStrategy(game.store);
  t.after(()=>policy.dispose());
  for(const screened of [false,true]){
    const board=captureBranchBoard(game,start);
    const king=[-10000,10000],rook=[-9998,10000],screen=[-9999,10000];
    board.dynamic.set(king.join(),"kingsW");
    board.dynamic.set(rook.join(),"rooksB");
    if(screened)board.dynamic.set(screen.join(),"rooksW");
    const wait={...moves[start],families:["reference"]};
    const quiet={ok:true,from:screen,to:[screen[0],screen[1]+1],piece:"rooksW",captured:null};
    const probe=await checkRoot(board,moves,start,{localOnly:true,depth:1,tail:0},{
      worldInvariants:()=>policy.worldInvariants(),
      propose:async()=>quiet,
      play:(board,reply)=>board.move(reply.from,reply.to),
    },()=>({eligible:[wait],selected:[wait]}));
    const [leaf]=probe.leaves;
    assert.equal(leaf.outcome,"Black king capture");
    assert.equal(probe.actualBlackPlies,screened?2:1);
    assert.equal(probe.actualWhitePlies,screened?1:0);
    assert.deepEqual([leaf.moves.at(-1).from,leaf.moves.at(-1).to],[rook,king]);
  }
});

test("a first native queen can take the same lock pawn while the earlier guardian screens a king",async t=>{
  const template={source:"transitions/bishop_lock.txt",width:20,height:20,
    pieces:[[6,7,"pawnsB"],[6,3,"queensW"],[3,6,"queensW"],[16,16,"queensW"]]};
  const manifest={bounds:{minX:0,minY:0,maxX:19,maxY:19},chunkSize:32,
    chunks:{"0,0":{file:"memory"}},maxComponentWidth:20,maxComponentHeight:20,lines:[],states:[],
    kings:{white:[],black:[]},markers:{whiteQueenStart:[16,16]},overview:{components:[[0,0,0]]},fiftyMoveRule:false};
  for(const pinned of [false,true]){
    const store=new PositionStore(manifest,[template],"",{"0,0":[[0,0,0,0]]}),game=new SparseGame(store);
    if(pinned){game.dynamic.set("5,3","kingsW");game.dynamic.set("7,3","rooksB");}
    game.turn="B";assert.ok((await game.move([6,7],[6,6])).ok);
    const policy=new WhiteStrategy(store);t.after(()=>policy.dispose());
    const reply=await policy.propose(game);assert.ok(reply.ok,reply.reason);
    assert.deepEqual(reply.from,pinned?[3,6]:[6,3]);assert.deepEqual(reply.to,[6,6]);
    assert.equal(reply.endpoint,true);assert.deepEqual(reply.marchMilestone.pawnOrigin,[6,7]);
    assert.ok((await policy.play(game,reply)).ok);
    assert.equal(await findBlackKingCapture(game),null);
  }
});

test("a quiet march waypoint keeps a rook screened before reaching the lock",async t=>{
  const {library}=await loadGames(),{game,moves}=await replayGame("kingless-crossing",library);
  const start=moves.length-3,board=captureBranchBoard(game,start),policy=new WhiteStrategy(board.store);
  t.after(()=>policy.dispose());
  for(const [at,piece] of [[[3,183],"kingsW"],[[5,183],"rooksB"]]){
    assert.equal(await board.pieceAt(...at),null);
    board.dynamic.set(at.join(),piece);
  }
  const waypoint=moves[start];
  assert.deepEqual(waypoint.from,[4,183]);assert.deepEqual(waypoint.to,[4,82]);assert.equal(waypoint.captured??null,null);
  const exposed=captureBranchBoard(board,start);
  assert.ok((await exposed.move(waypoint.from,waypoint.to)).ok);
  assert.deepEqual((await findBlackKingCapture(exposed)).to,[3,183]);

  let milestone;
  for(let turn=0;turn<4;turn++){
    const reply=await policy.propose(board);assert.ok(reply.ok,reply.reason);
    const played=await policy.play(board,reply);assert.ok(played.ok);
    assert.equal(await findBlackKingCapture(board),null);
    milestone=played.marchMilestone;if(milestone)break;
    const black=turn===0?{from:[5,183],to:[4,183]}:await proposeDeviatorWait(board);
    const attack=await board.move(black.from,black.to);assert.ok(attack.ok);
    if(turn===0)assert.equal(board.history.at(-1).captured,"queensW");
  }
  assert.equal(milestone?.ply,199);assert.deepEqual(milestone.pawnOrigin,[21,65]);
});

test("march screening checks all eight rays and keeps a legal interposition or recapture",async()=>{
  const store=new PositionStore({bounds:{minX:-12,maxX:12,minY:-12,maxY:12},chunkSize:32,
    chunks:{},lines:[],states:[],kings:{white:[],black:[]}},[],"",{});
  for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
    if(!dx&&!dy)continue;
    const board=new SparseGame(store),from=[2*dx,2*dy],attacker=[4*dx,4*dy];
    const slider=dx&&dy?"bishopsB":"rooksB";
    // Put an additional, safe king first in the sparse index.
    board.dynamic.set("11,9","kingsW");board.dynamic.set("0,0","kingsW");
    board.dynamic.set(from.join(),"queensW");board.dynamic.set(attacker.join(),slider);
    const positions=new WeakMap();
    const cases=[
      {to:[from[0]+dy,from[1]-dx],captured:null,safe:false},
      {to:[3*dx,3*dy],captured:null,safe:true},
      {to:attacker,captured:slider,safe:true},
    ];
    for(const {to,captured,safe} of cases){
      const move={piece:"queensW",from,to,captured};
      assert.equal(await marchKingsSafeAfter(board,move,()=>true,positions),safe);
      const after=new SparseGame(store);after.restore(board);
      assert.ok((await after.move(from,to)).ok);
      assert.equal(!await findBlackKingCapture(after),safe);
    }
  }
});

test("a pinned HALT traveller captures the rook or safely moves her king off a defended bishop's diagonal",async t=>{
  const {library}=await loadGames(),{game,moves}=await replayGame("clock-gate",library);
  for(const [ply,king,attacker,slider] of [
    [215,[22,17],[22,15],"rooksB"],[217,[23,15],[25,17],"bishopsB"],
  ]){
    const board=captureBranchBoard(game,ply-1),policy=new WhiteStrategy(board.store);
    t.after(()=>policy.dispose());
    board.dynamic.set(king.join(),"kingsW");
    board.dynamic.set(attacker.join(),slider);
    const pinned=moves[ply-1],unsafe=captureBranchBoard(board,board.history.length);
    assert.ok((await unsafe.move(pinned.from,pinned.to)).ok);
    assert.deepEqual((await findBlackKingCapture(unsafe)).from,attacker);

    const reply=await policy.propose(board);
    assert.equal(reply.marchStage,"release-pin",reply.reason);
    if(slider==="rooksB"){
      assert.deepEqual(reply.from,pinned.from);
      assert.deepEqual(reply.to,attacker);
    }else{
      assert.equal(reply.piece,"kingsW");
      assert.deepEqual(reply.from,king);
      assert.equal(reply.captured,null);
    }
    assert.ok((await policy.play(board,reply)).ok);
    assert.equal(await findBlackKingCapture(board),null);
    for(let j=0;j<(slider==="rooksB"?4:1);j++){
      if(board.outcome)break;
      const wait=j===0?moves[ply]:await proposeDeviatorWait(board);
      assert.ok((await board.move(wait.from,wait.to)).ok);
      const step=await policy.propose(board);
      assert.ok(step.ok,step.reason);
      if(slider==="bishopsB"){
        assert.deepEqual(step.from,pinned.from);
        assert.deepEqual(step.to,pinned.to);
      }
      assert.ok((await policy.play(board,step)).ok);
      assert.equal(await findBlackKingCapture(board),null);
    }
    if(slider==="rooksB")assert.equal(board.outcome?.winner,"W");
  }
});

test("a pinned lone exterior queen skips unreachable roof targets after unrelated clearances",async t=>{
  const {library}=await loadGames(),{game}=await replayGame("kingless-crossing",library);
  const from=[-47,195],attacker=[-47,194];
  const segment=game.store.firstOccupiedOnSegment;
  let queries=0;
  game.store.firstOccupiedOnSegment=function(...args){
    assert.ok(++queries<20000,"The exterior search repeated the blocked routes.");
    return segment.apply(this,args);
  };
  t.after(()=>{game.store.firstOccupiedOnSegment=segment;});
  for(const edited of [false,true]){
    const board=captureBranchBoard(game,168),policy=new WhiteStrategy(board.store);
    t.after(()=>policy.dispose());
    if(edited){
      board.dynamic.set("-47,196","kingsW");
      board.dynamic.set(attacker.join(),"rooksB");
    }
    queries=0;
    const move=await policy.propose(board);
    assert.ok(move.ok,move.reason);
    assert.deepEqual(move.from,from);
    assert.deepEqual(move.to,edited?attacker:[3,195]);
    assert.equal(move.marchStage,edited?"release-pin":"exterior");
    assert.ok((await policy.play(board,move)).ok);
    assert.equal(await findBlackKingCapture(board),null);
  }
});

test("the 100-ply audit deadline is a physical draw only on clocked boards",async t=>{
  const {library}=await loadGames();
  for(const [id,start,outcome] of [["unclocked-exit",87,"Quiet-move deadline"],["clock-gate",207,"Draw"]]){
    const {game,moves}=await replayGame(id,library),base=captureBranchBoard(game,start);
    const policy=new WhiteStrategy(base.store);
    t.after(()=>policy.dispose());
    const wait=await proposeDeviatorWait(base),black={...wait,families:["wait"]};
    assert.ok(wait.from && !wait.captured && wait.piece!=="pawnsB");
    base.halfmoves=99;
    const report=await checkRoot(base,moves,start,{localOnly:true,depth:1,tail:0},policy,
      ()=>({eligible:[black],selected:[black]}));
    assert.equal(report.leaves.length,1);
    assert.equal(report.leaves[0].outcome,outcome);
    assert.equal(report.actualBlackPlies,1);assert.equal(report.actualWhitePlies,0);
    assert.equal(report.leaves[0].moves[0].clock,100);
  }
});

test("a first opening can follow 40 moves spent preparing a vacancy",()=>{
  const m=stage=>({piece:"queensW",whiteResponse:{marchStage:stage}}), history=Array.from({length:41},()=>m("shift-vacancy"));
  const check=moves=>lateFirstVacancy({history:moves},{ply:0},[],0);
  assert.equal(check(history),false);
  assert.equal(check([...history,m("shift-vacancy")]),true);
  assert.equal(check([...history,m("open-wall")]),false);
  assert.equal(check([...history,m("shift-vacancy"),m("open-wall")]),true);
  assert.equal(check([m("activation"),m("open-wall"),...history]),false);
});

test("each distinct type of physical counterplay survives sampling and shared controls fork once",()=>{
  const last={from:[1,1],to:[1,2]}, local={family:"local",from:[1,4],to:[1,3]},
    pawn={family:"register",from:[10,0],to:[2,0],captured:"pawnsW"},
    queen={...pawn,to:[4,0],captured:"queensW"},block={...pawn,to:[3,0],captured:null,interposition:true},
    quiet={...pawn,to:[1,0],captured:null};
  const all=[local,{...local,family:"reference"},pawn,queen,quiet,block];
  const sample=selectCandidates(all,1,last);
  assert.equal(sample.eligible.length,5);
  assert.equal(sample.selected.length,4);
  assert.ok(sample.selected.some(m=>m.captured==="queensW"));
  assert.ok(sample.selected.some(m=>m.interposition));
  assert.deepEqual(sample.selected.find(m=>m.family==="local").families,["local","reference"]);
  assert.equal(selectCandidates(all,Infinity,last).selected.length,5);
});

test("the probe finds a distant register offer outside both the contact window and the intended march leg",async()=>{
  const game=await replayFourStateRegisterMarch(227);
  const {eligible}=await choicesAfterWhite(game,null,{radius:2,width:1,scope:"contact",offers:"travellers"});
  const offer=eligible.find(move=>move.from.join()==="-27,-2286" && move.to.join()==="-27,-2287");
  assert.deepEqual(offer.offeredTo,[[864,-2287]]);
  assert.equal(offer.captured,null);
  assert.ok(!offer.interposition);
});

test("a legal wall-pawn capture cannot mask a missed traveller register offer",async()=>{
  const game=await replayFourStateRegisterMarch(227), policy=new WhiteStrategy(game.store);
  try {
    const settings={radius:2,width:1,scope:"contact",offers:"travellers",depth:1,tail:0};
    const {eligible}=await choicesAfterWhite(game,null,settings);
    const offer=eligible.find(m=>m.from.join()==="-27,-2286" && m.to.join()==="-27,-2287");
    assert.deepEqual(offer.offeredTo,[[864,-2287]]);
    const choose=()=>({eligible:[offer],selected:[offer]});
    const run=strategy=>checkRoot(game,game.history,227,settings,strategy,choose);
    const live=await run(policy);
    assert.equal(live.leaves[0].outcome,"Continuation bound");
    assert.deepEqual(live.leaves[0].moves.at(-1).to,offer.to);
    assert.equal(live.leaves[0].moves.at(-1).captured,"queensB");

    const pawn={piece:"queensW",from:[440,-2265],to:[445,-2270],captured:"pawnsB"};
    const invariants=await policy.worldInvariants();
    const faulty=await run({
      worldInvariants:()=>invariants,
      async propose(board) {
        if(board.history.at(-1).to.join()!==offer.to.join())return policy.propose(board);
        assert.equal(await invariants.captureException(pawn),null);
        assert.ok(await marchMoveAllowed(board,pawn,await victoryMarchState(board),{invariants,prescribedCapture:true}));
        return {ok:true,...pawn};
      },
      play(){assert.fail("The checker should reject the lower-priority capture before playing it.");}
    });
    assert.equal(faulty.leaves[0].outcome,"Missed register capture");
    assert.deepEqual(faulty.leaves[0].detail.proposed,pawn);
    assert.deepEqual(faulty.leaves[0].detail.capture.from,offer.offeredTo[0]);
    assert.equal(faulty.actualWhitePlies,0);
  } finally {policy.dispose();}
});

test("the probe checks a stationary register after a physical Black king wait",async t=>{
  const game=await replayFourStateRegisterMarch(223), source=await replayFourStateRegisterMarch(227);
  const target=[-26,-2287];
  for (const [i,m] of source.history.slice(223).entries())
    assert.ok((await game.move(m.from,i===0?target:m.to)).ok);
  const wait={from:[25,19],to:[25,18],piece:"kingsB",families:["wait"]};
  const settings={depth:1,tail:0,radius:2,width:1,scope:"contact",offers:"travellers",localOnly:true};
  const strategy=new WhiteStrategy(game.store);
  t.after(()=>strategy.dispose());
  const run=policy=>checkRoot(game,game.history,227,settings,policy,()=>({eligible:[wait],selected:[wait]}));
  const live=await run(strategy);
  assert.equal(live.leaves[0].outcome,"Continuation bound");
  assert.deepEqual(live.leaves[0].moves.at(-1).to,target);
  const result=await run({
    worldInvariants:()=>strategy.worldInvariants(),
    propose:async()=>({ok:true,piece:"queensW",from:[864,-2287],to:[865,-2287],captured:null}),
    play(){assert.fail("The missed register should be recorded before White plays.");}
  });
  assert.equal(result.leaves[0].outcome,"Missed register capture");
  assert.deepEqual(result.leaves[0].detail.capture.to,target);
});
