import assert from "node:assert/strict";
import test from "node:test";
import {choicesAfterWhite,interpositionDistances,lateFirstVacancy,progressKey,selectCandidates} from "../../../tools/march/fixtures/march-counterplay.js";
import {checkRoot} from "../../../tools/march/probes/probe-march-counterplay.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {marchMoveAllowed} from "../../../src/march/victory-march.js";
import {replayFourStateRegisterMarch} from "../../helpers/march-replay.js";

test("register interpositions use integral interior squares and stop at the first blocker",()=>{
  const leg={from:[-3,5],to:[5,5]}, diagonal={dx:1,dy:1,distance:8};
  assert.deepEqual(interpositionDistances([-5,0],diagonal,leg),[5]);
  assert.deepEqual(interpositionDistances([-5,0],{...diagonal,distance:4},leg),[]);
  assert.deepEqual(interpositionDistances([0,0],diagonal,leg),[]);
  assert.deepEqual(interpositionDistances([0,0],diagonal,{from:[0,5],to:[5,0]}),[]);
  assert.deepEqual(interpositionDistances([1,5],{dx:-1,dy:0,distance:2},leg),[1,2]);
  assert.deepEqual(interpositionDistances([6,5],{dx:-1,dy:0,distance:Infinity},leg),[2,3,4,5,6,7,8]);
});

test("physical repetition keeps changed pieces, vacated squares and native activations distinct",()=>{
  const there={piece:"queensW",from:[1,2],to:[3,2]},back={piece:"queensW",from:there.to,to:there.from};
  assert.equal(progressKey([there,back],4),progressKey([],4));
  assert.notEqual(progressKey([{...there,captured:"pawnsB"},back],4),progressKey([],4));
  assert.notEqual(progressKey([there,back],4),progressKey([],6));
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
