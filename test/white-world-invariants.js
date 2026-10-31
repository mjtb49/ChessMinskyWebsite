import test from "node:test";
import assert from "node:assert/strict";
import {SparseGame} from "../dist/game.js";
import {PositionStore} from "../dist/position-store.js";
import {compileWhiteCapturePolicy} from "../dist/white-strategy.js";
import {WhiteWorldInvariants} from "../dist/white-world-invariants.js";
import {pieceMobilityOffsets} from "../dist/release-invariants.js";

function fixture(pieces,extra={}){
  const template={source:"test/world-invariants",width:20,height:20,pieces,...extra};
  const manifest={bounds:{minX:0,minY:0,maxX:19,maxY:19},chunkSize:512,chunks:{"0,0":{file:"memory"}},
    maxComponentWidth:20,maxComponentHeight:20,lines:[],states:[],kings:{white:[],black:[]},markers:{},fiftyMoveRule:false};
  const store=new PositionStore(manifest,[template],"",{"0,0":[[0,0,0,0]]}),game=new SparseGame(store);
  const rules=new WhiteWorldInvariants(store,{policyFor:async t=>compileWhiteCapturePolicy(t)});
  return {template,store,game,rules};
}

test("every initially immobile Black nonpawn is rejected on its first available move, after either side's ply",async()=>{
  for(const piece of ["rooksB","bishopsB","knightsB","queensB","kingsB"]){
    const blockers=pieceMobilityOffsets(piece).map(([dx,dy])=>[5+dx,5+dy,"pawnsB"]);
    const {game,rules}=fixture([[5,5,piece],...blockers,[0,0,"queensW"]]);
    assert.equal((await rules.inspect(game)).ok,true);
    const from=["queensB","kingsB"].includes(piece)?[6,4]:blockers[0].slice(0,2),to=[from[0],from[1]-1];
    game.turn="B";assert.equal((await game.move(from,to)).ok,true);
    const answer=await rules.inspect(game);assert.equal(answer.ok,false,piece);assert.equal(answer.invariantFailure,true);
    assert.equal(answer.analysis.recordedPly,1);const violation=answer.analysis.violations[0];
    assert.equal(violation.piece,piece);assert.deepEqual(violation.origin,[5,5]);
    assert.ok(violation.moves.some(move=>move.to.join()===from.join()),"The newly empty first square is already a violation.");
  }
});

test("a White capture that gives a boxed rook even one recapture is rejected before execution",async()=>{
  const {game,store,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],[8,4,"knightsW"]]);
  let queries=0;const read=store.staticPieceAt.bind(store);store.staticPieceAt=async(...args)=>{queries++;return read(...args);};
  const move={from:[8,4],to:[6,5],piece:"knightsW",captured:"pawnsB"},before=game.snapshot();
  assert.equal(await game.validatePattern(move.piece,move.from,move.to,move.captured),true);
  const rejected=await rules.inspect(game,{move});assert.equal(rejected.ok,false);assert.deepEqual(rejected.analysis.rejectedCandidate,move);
  assert.deepEqual(game.snapshot(),before);assert.equal(game.history.length,0);
  assert.ok(queries<250,"The live check examines changed neighborhoods, not the entire generated board.");
  assert.equal((await game.move(move.from,move.to)).ok,true);assert.equal((await rules.inspect(game)).ok,false);
  assert.equal(game.undo(),true);assert.equal((await rules.inspect(game)).ok,true,"Undo before the violation restores validity.");
});

test("a replacement rook retains its own initially mobile identity after the boxed original was captured",async()=>{
  const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
    [8,5,"rooksB"],[7,4,"knightsW"]]);
  for(const [from,to]of [[[7,4],[5,5]],[[6,5],[6,4]],[[5,5],[7,6]],[[8,5],[5,5]]]){
    assert.equal((await game.move(from,to)).ok,true);assert.equal((await rules.inspect(game)).ok,true);
  }
  assert.equal(await game.pieceAt(5,5),"rooksB");
});

test("world gate-bishop capture checks include distant register defenders outside drawing bounds",async()=>{
  const {game,rules}=fixture([[4,4,"bishopsB"],[4,3,"rooksW"]],{gateBishopGroups:[[[4,4]]]});
  game.dynamic.set("1000,4","rooksB");
  const move={from:[4,3],to:[4,4],piece:"rooksW",captured:"bishopsB"};
  const answer=await rules.inspect(game,{move});assert.equal(answer.ok,false);
  assert.equal(answer.analysis.violations[0].kind,"defended-gate-bishop-capture");
  assert.deepEqual(answer.analysis.violations[0].defenders[0].from,[1000,4]);
  game.dynamic.set("500,4","pawnsW");assert.equal((await rules.inspect(game,{move})).ok,true,"Actual intervening blockers are respected.");
});

test("cancellation does not authorize a move or mutate the game",async()=>{
  const {game,rules}=fixture([[0,0,"queensW"]]),before=game.snapshot();
  const answer=await rules.inspect(game,{move:{from:[0,0],to:[0,1],piece:"queensW",captured:null},isCurrent:()=>false});
  assert.equal(answer.ok,false);assert.equal(answer.cancelled,true);assert.deepEqual(game.snapshot(),before);
});

test("an invalid initial sparse setup cannot be hidden by an unrelated recorded move",async()=>{
  const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],[0,0,"queensW"]]);
  game.removed.add("6,5");assert.equal((await game.move([0,0],[0,1])).ok,true);
  const answer=await rules.inspect(game);assert.equal(answer.ok,false);assert.equal(answer.analysis.setup,true);
  assert.equal(answer.analysis.recordedPly,0);assert.equal(answer.analysis.violations[0].piece,"rooksB");
});

test("removing or relocating the boxed original during setup cannot redefine it as an already-mobile piece",async()=>{
  for(const relocated of [false,true])for(const recorded of [false,true]){
    const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],[0,0,"queensW"]]);
    game.removed.add("5,5");if(relocated)game.dynamic.set("9,9","rooksB");
    if(recorded)assert.equal((await game.move([0,0],[0,1])).ok,true);
    const answer=await rules.inspect(game);assert.equal(answer.ok,false);assert.equal(answer.analysis.setup,true);
    assert.equal(answer.analysis.violations[0].kind,"release-actor-identity-unknown");
    assert.deepEqual(answer.analysis.violations[0].origin,[5,5]);
  }
});

test("an unrecorded gate-bishop relocation cannot bypass the defended-capture rule",async()=>{
  for(const recorded of [false,true]){
    const {game,rules}=fixture([[4,4,"bishopsB"],[8,7,"rooksW"],[9,9,"pawnsB"],[0,0,"queensW"]],
      {gateBishopGroups:[[[4,4]]]});
    game.removed.add("4,4");game.dynamic.set("8,8","bishopsB");
    if(recorded)assert.equal((await game.move([0,0],[0,1])).ok,true);
    const answer=await rules.inspect(game,{move:{from:[8,7],to:[8,8],piece:"rooksW",captured:"bishopsB"}});
    assert.equal(answer.ok,false);assert.equal(answer.analysis.setup,true);
    assert.equal(answer.analysis.violations[0].kind,"release-actor-identity-unknown");
    assert.deepEqual(answer.analysis.violations[0].origin,[4,4]);
  }
});
