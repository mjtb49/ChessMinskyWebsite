import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {validateGuardedStateQueenMove} from "../../../src/strategy/white/white-continuation.js";
import {whitePieceAttackers,whiteQueenAttackersAfter} from "../../../src/strategy/white/white-mainline-continuation.js";
import {chooseWhiteQueenRelease} from "../../../src/strategy/release/white-queen-release.js";

function fixture(template,origin){
  const manifest={bounds:{minX:0,minY:0,maxX:template.width-1,maxY:template.height-1},chunkSize:512,
    chunks:{"0,0":{file:"memory"}},maxComponentWidth:template.width,maxComponentHeight:template.height,
    lines:[],states:[],kings:{white:[],black:[]},markers:{whiteQueenStart:origin},fiftyMoveRule:false};
  const store=new PositionStore(manifest,[template],"",{"0,0":[[0,0,0,0]]});return {store,game:new SparseGame(store)};
}
const move={from:[3,0],to:[3,3],piece:"queensW",captured:null};
function example(){
  const template={source:"state_blocks/defended_test.txt",width:10,height:10,pieces:[
    [3,0,"queensW"],[7,7,"queensB"],[2,2,"pawnsW"],[2,1,"pawnsW"],[1,0,"queensW"],
  ]};
  const endpoint={from:[1,0],to:[2,1],piece:"queensW",captured:null,actorOrigin:[1,0]};
  const certificate={version:1,source:template.source,move,branches:[{
    capture:{from:[7,7],to:[3,3],piece:"queensB",captured:"queensW"},
    recapture:{from:[2,2],to:[3,3],piece:"pawnsW",captured:"queensB",actorOrigin:[2,2]},
    continuation:[{from:[2,1],to:[2,2],piece:"pawnsW",captured:null},endpoint],endpoint,
  }]};
  return {...fixture(template,[3,0]),template,certificate};
}

test("defended-state-queen plans revalidate their capture and original-queen endpoint on a world shadow",async()=>{
  const {game,template,certificate}=example(),before=game.snapshot();
  assert.equal(await validateGuardedStateQueenMove(game,move,certificate,{template}),true);
  assert.deepEqual(game.snapshot(),before);assert.equal(game.history.length,0);
});

test("a distant attacker absent from the local certificate prevents a guarded authored move",async()=>{
  const {game,template,certificate}=example();game.dynamic.set("1000,3","rooksB");
  assert.equal((await whiteQueenAttackersAfter(game,move)).length,2);
  assert.equal(await validateGuardedStateQueenMove(game,move,certificate,{template}),false);
  game.dynamic.set("500,3","pawnsW");
  assert.equal((await whiteQueenAttackersAfter(game,move)).length,1,"The actual distant segment still respects blockers.");
  assert.equal(await validateGuardedStateQueenMove(game,move,certificate,{template}),true);
});

test("indexed attack projections retain discovered rays, edited knights and distant blockers",async()=>{
  const {template}=example();
  const {game}=fixture({...template,pieces:[...template.pieces,[4,5,"knightsB"],[3,2,"pawnsW"]]},[3,0]);
  for(let i=0;i<512;i++){
    game.dynamic.set((100+i)+",1000","bishopsB");
    game.removed.add((100+i)+",1001");
  }
  game.dynamic.set("3,-100000000000033","rooksB");
  game.dynamic.set("100000000000033,3","queensB");
  game.dynamic.set("5,4","knightsB");
  game.removed.add("4,5");
  game.removed.add("3,2");
  const check=async expected=>{
    const full=new SparseGame(game.store);
    full.restore(game);
    full.applySparseMove(move.from,move.to,move.piece,null);
    const projected=await whiteQueenAttackersAfter(game,move);
    assert.deepEqual(projected,await whitePieceAttackers(full,move.to,move.piece));
    assert.deepEqual(projected.map(m=>m.from.join()).sort(),expected.sort());
  };
  await check(["3,-100000000000033","100000000000033,3","5,4","7,7"]);
  const branch=new SparseGame(game.store);
  branch.restore(game);
  branch.dynamic.set("1000,3","pawnsW");
  game.removed.delete("3,2");game.removed.delete("4,5");
  game.dynamic.set("4,4","pawnsW");game.dynamic.delete("5,4");
  await check(["100000000000033,3","4,5"]);
  game.dynamic.set("5000,3","pawnsW");
  await check(["4,5"]);
});

test("a quiet offer cannot rely on a recapture forbidden by the original world blockade",async()=>{
  const {template,certificate}=example();
  const construction={...template,pieces:[...template.pieces,[5,4,"rooksB"],[4,4,"pawnsB"],[6,4,"pawnsB"],[5,3,"pawnsB"],[5,5,"pawnsB"]]};
  const {game}=fixture(construction,[3,0]);
  for(const square of ["4,4","5,4","5,5"])game.removed.add(square);
  assert.deepEqual((await whiteQueenAttackersAfter(game,move)).map(actor=>actor.from),[[7,7]]);
  assert.equal(await validateGuardedStateQueenMove(game,move,certificate,{template}),false);
});

test("blocked clearance and captured/replaced guardians invalidate a local capture-response plan",async()=>{
  const blocked=example();blocked.game.dynamic.set("2,1","knightsW");
  assert.equal(await validateGuardedStateQueenMove(blocked.game,move,blocked.certificate,{template:blocked.template}),false);
  const replaced=example();replaced.game.history=[
    {from:[3,3],to:[2,2],piece:"bishopsB",captured:"pawnsW"},
    {from:[1,1],to:[2,2],piece:"pawnsW",captured:"bishopsB"},
  ];
  assert.equal(await validateGuardedStateQueenMove(replaced.game,move,replaced.certificate,{template:replaced.template}),false);
  const changedQueen=example();changedQueen.certificate.branches[0].endpoint.actorOrigin=[3,0];
  assert.equal(await validateGuardedStateQueenMove(changedQueen.game,move,changedQueen.certificate,{template:changedQueen.template}),false);
});

test("a cancelled capture-response validation never authorizes the proposed move",async()=>{
  const {game,template,certificate}=example();
  assert.equal(await validateGuardedStateQueenMove(game,move,certificate,{template,isCurrent:()=>false}),false);
});

test("the live BLACK-input authored queen threat survives capture and reaches the actual wall-queen endpoint",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const original=templates.find(t=>t.source==="state_blocks/black_input_gate.txt"),pieces=new Map(original.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  pieces.set("13,48","queensW");pieces.set("15,46","bishopsB");pieces.delete("17,48");pieces.set("35,48","queensB");
  const template={...original,pieces:[...pieces].map(([at,p])=>[...at.split(',').map(Number),p])};
  const {game,store}=fixture(template,[13,48]);
  assert.equal((await game.move([13,48],[27,48])).ok,true);assert.equal((await game.move([15,46],[17,48])).ok,true);
  const strategy=new WhiteStrategy(store);const first=await strategy.propose(game);
  assert.equal(first.ok,true,first.reason);assert.deepEqual(first.to,[31,44]);assert.ok(first.guardedStateQueenMove);
  assert.equal(first.endpoint,false);assert.equal((await strategy.play(game,first)).ok,true);
  for(const [from,to,whiteFrom,whiteTo]of [
    [[35,48],[31,44],[30,43],[31,44]],
    [[17,48],[15,46],[30,42],[30,43]],
    [[15,46],[17,48],[29,41],[30,42]],
  ]){
    assert.equal((await game.move(from,to)).ok,true);const reply=await strategy.propose(game);
    assert.equal(reply.ok,true,reply.reason);assert.deepEqual(reply.from,whiteFrom);assert.deepEqual(reply.to,whiteTo);
    assert.equal((await strategy.play(game,reply)).ok,true);
  }
  assert.equal(game.history.at(-1).whiteResponse.endpoint,true);
  assert.match((await strategy.propose(game)).reason,/White must be to move/);
});

test("live exits refuse the defended gate bishop and continue the queen release without freeing fixed Black pieces",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const examples=[{side:"l",beta:[16,14],alpha:[14,12],endpoint:[[20,6],[21,7]],moves:[
    [[22,14],[19,11]],[[17,15],[17,14]],[[19,11],[20,11]],[[14,12],[17,15]],[[19,10],[19,11]],[[17,15],[18,14]],
    [[20,11],[20,10]],[[18,14],[17,13]],[[20,10],[21,9]],[[17,13],[18,12]],[[19,11],[18,12]],[[19,13],[18,12]],
    [[21,9],[20,10]],[[18,12],[18,11]],[[21,8],[21,9]],[[18,11],[18,10]],[[21,7],[21,8]],[[18,10],[18,9]]]},
    {side:"r",beta:[28,14],alpha:[30,12],endpoint:[[24,6],[24,7]],moves:[
      [[22,14],[25,11]],[[27,15],[27,14]],[[25,11],[24,11]],[[30,12],[28,14]],[[25,10],[25,11]],[[28,14],[27,13]],
      [[24,11],[24,10]],[[27,13],[26,12]],[[25,11],[26,12]],[[25,13],[26,12]],[[24,10],[23,9]],[[26,12],[26,11]],
      [[23,9],[24,10]],[[26,11],[26,10]],[[23,8],[23,9]],[[26,10],[26,9]],[[25,8],[26,9]],[[25,9],[25,8]],
      [[24,7],[25,8]],[[27,10],[26,9]]]}];
  for(const example of examples){
    const original=templates.find(t=>t.source===`transitions/transition_exit_${example.side}.txt`);
    const pieces=new Map(original.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
    pieces.set("22,14","queensW");pieces.delete(example.beta.join());pieces.set(example.alpha.join(),"bishopsB");
    const template={...original,pieces:[...pieces].map(([at,p])=>[...at.split(',').map(Number),p])};
    const {game,store}=fixture(template,[22,14]),strategy=new WhiteStrategy(store);
    // This authored phase starts after a spent external Black tempo. Retain
    // the real opening plan, then exercise every later turn through the live
    // strategy adapter, including the formerly preferred pawn/bishop captures.
    const opening=chooseWhiteQueenRelease(pieces,{template,stateQueen:[22,14],stateQueenOrigin:[22,14]});
    assert.equal(opening.ok,true);assert.deepEqual([opening.from,opening.to],example.moves[0]);
    assert.equal((await game.move(opening.from,opening.to)).ok,true);
    game.history.at(-1).whiteResponse={release:opening.release,component:[0,0,0,0],role:"queen-release",endpoint:false};
    let bishop=null;
    for(let index=1;index<example.moves.length;index++){
      const [from,to]=example.moves[index];
      if(index%2)assert.equal((await game.move(from,to)).ok,true);
      else{
        if(await game.pieceAt(...to)==="bishopsB"){
          const forbidden=await strategy.proposeCapture(game);assert.equal(forbidden.ok,false);
          assert.equal(forbidden.invariantFailure,true);
          assert.ok(forbidden.analysis.violations.some(v=>v.kind==="defended-gate-bishop-capture"));
          const reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);
          assert.notDeepEqual([reply.from,reply.to],[from,to]);assert.equal((await strategy.play(game,reply)).ok,true);
          bishop=to;break;
        }
        const reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);
        assert.deepEqual([reply.from,reply.to],[from,to]);assert.equal((await strategy.play(game,reply)).ok,true);
      }
    }
    assert.ok(bishop,"The regression reaches the first formerly accepted defended-bishop capture.");
    for(let turn=0;turn<8&&!game.history.at(-1).whiteResponse?.endpoint;turn++){
      const to=bishop.join()===example.beta.join()?example.alpha:example.beta;
      assert.equal((await game.move(bishop,to)).ok,true);bishop=to;
      const reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);
      assert.equal((await strategy.play(game,reply)).ok,true);
    }
    assert.equal(game.history.at(-1).whiteResponse.endpoint,true);
    assert.match((await strategy.propose(game)).reason,/White must be to move/);
  }
});

test("the old bishop-interposition histories stop at their earlier forbidden capture instead of accepting a later repair",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const moves=[[[13,14],[22,14]],[[14,12],[15,13]],[[22,14],[19,11]],[[15,13],[14,12]],
    [[19,11],[20,11]],[[14,12],[15,13]],[[19,10],[19,11]],[[15,13],[16,14]],[[20,11],[20,10]],[[16,14],[18,12]],
    [[19,11],[18,12]],[[19,13],[18,12]],[[20,10],[21,9]],[[18,12],[18,11]],[[21,9],[20,10]],[[18,11],[18,10]],
    [[21,8],[21,9]],[[18,10],[18,9]],[[19,8],[18,9]],[[17,10],[18,9]],[[20,7],[18,9]],[[17,11],[17,10]]];
  for(const side of ["l","r"]){
    const transform=([x,y])=>[side==="l"?x:44-x,y],origin=transform([13,14]);
    const original=templates.find(t=>t.source===`transitions/transition_exit_${side}.txt`),pieces=new Map(original.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
    pieces.set(origin.join(),"queensW");pieces.delete(transform([16,14]).join());pieces.set(transform([14,12]).join(),"bishopsB");
    const template={...original,pieces:[...pieces].map(([at,p])=>[...at.split(',').map(Number),p])};
    const {game,store}=fixture(template,origin),strategy=new WhiteStrategy(store);
    for(const [index,entry]of moves.entries()){
      const [from,to]=entry.map(transform);
      assert.equal((await game.move(from,to)).ok,true);
    }
    const reply=await strategy.propose(game);assert.equal(reply.ok,false);assert.equal(reply.invariantFailure,true);
    assert.equal(reply.analysis.recordedPly,11);
    assert.equal(reply.analysis.violations[0].kind,"defended-gate-bishop-capture");
    assert.deepEqual(reply.analysis.violations[0].to,transform([18,12]));
    assert.equal(game.history.length,moves.length,"Inspecting the invalid history never plays the later bishop block.");
  }
});
