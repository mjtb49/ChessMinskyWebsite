import test from "node:test";
import assert from "node:assert/strict";
import {analyzeExposedSquares,cachedExposedSquares,exposedDefenseAt,safeSequentialDefenderChain,createDefenderSafetyContext} from "../../../src/strategy/white/exposed-squares.js";
const boardOf=template=>new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
const templateOf=pieces=>({source:"test/defender-resources.txt",width:12,height:11,pieces});

test("each original attacking Black pawn requires one more safe defender",()=>{
  const defenders=[0,1,2,3,4,5].map(n=>[n,n,"queensW"]);
  for(const [pawns,required] of [
    [[],5],[[[5,7]],6],[[[7,7]],6],[[[5,7],[7,7]],7],[[[6,7],[7,5]],5],
  ]){
    const template=templateOf([...defenders,...pawns.map(square=>[...square,"pawnsB"])]);
    const chain=cachedExposedSquares(template).defenses.get("6,6");
    assert.equal(chain.requiredDefenders,required,JSON.stringify(pawns));
    assert.equal(chain.defenders.length,Math.min(required,defenders.length));
    assert.equal(chain.classification,required===7?"vulnerable":"defended");
    if(required===7)assert.equal(chain.reason,"fewer-than-seven-sequential-defenders");
  }
});

test("moving a pawn away from or onto an attack preserves the original threshold and the live queen budget",()=>{
  for(const [from,to,otherPawns,required] of [
    [[7,7],[7,6],[],6], [[7,8],[7,7],[],5],
    [[7,7],[7,6],[[5,7,"pawnsB"]],7], [[7,8],[7,7],[[5,7,"pawnsB"]],6],
  ]){
    const target=[6,6],template=templateOf([...Array.from({length:5},(_,i)=>[i+1,i+1,"queensW"]),[...from,"pawnsB"],...otherPawns]);
    const board=boardOf(template),original=cachedExposedSquares(template);
    board.delete(from.join());board.set(to.join(),"pawnsB");board.set(target.join(),"queensB");
    const history=[{side:"B",piece:"pawnsB",from,to,captured:null}];
    const live=analyzeExposedSquares(template,{board,history,exposed:original.exposed});
    assert.equal(live.defenses.get(target.join()).requiredDefenders,required);
    const response=exposedDefenseAt(template,target,{board,history,remainingQueenBudget:2});
    assert.equal(response.requiredOriginalDefenders,required);
    assert.equal(response.originalClassification,required>5?"vulnerable":"defended");
    assert.equal(response.safeCapturers.length,1);
    assert.equal(response.practicalChain.requiredDefenders,2);
    assert.ok(response.practicalChain.complete);
  }
});

test("a consumed queen leaves four original defenders without changing the five-defender classification",()=>{
  const template=templateOf([1,2,3,4,5].map(n=>[n,n,"queensW"])),target=[6,6],board=boardOf(template);
  assert.equal(cachedExposedSquares(template).defenses.get("6,6").classification,"defended");
  board.delete("5,5");board.set("6,6","queensB");
  const history=[{side:"B",from:[6,-1],to:target,piece:"queensB",captured:null,deploy:true},
    {side:"W",from:[5,5],to:target,piece:"queensW",captured:"queensB"},
    {side:"B",from:[7,-1],to:target,piece:"queensB",captured:"queensW",deploy:true}];
  const defense=exposedDefenseAt(template,target,{board,history,remainingQueenBudget:2});
  assert.equal(defense.originalClassification,"defended");assert.equal(defense.classification,"defended");
  assert.equal(defense.originalDefenders.length,5);assert.equal(defense.currentCaptureUnsafe,false);
  assert.equal(defense.practicalChain.requiredDefenders,2);assert.equal(defense.practicalChain.defenders.length,2);assert.equal(defense.practicalDefendersSufficient,true);
  assert.deepEqual(defense.safeCapturers[0].from,[4,4]);
});

test("an unsafe hypothetical fifth capture cannot forbid a safe first capture with two queens remaining",()=>{
  const pieces=[[2,3,"bishopsB"],[1,2,"pawnsB"],[1,4,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],[1,1,"pawnsB"],[1,3,"pawnsB"],[3,3,"pawnsB"],
    ...[1,2,3,4,5,6].map(n=>[n+2,n,"queensW"])];
  const template=templateOf(pieces),target=[9,7],board=boardOf(template);
  assert.equal(cachedExposedSquares(template).defenses.get("9,7").classification,"defended");
  board.delete("8,6");board.set("9,7","queensB");
  const history=[{side:"B",from:[9,-1],to:target,piece:"queensB",captured:null,deploy:true},
    {side:"W",from:[8,6],to:target,piece:"queensW",captured:"queensB"},
    {side:"B",from:[10,-1],to:target,piece:"queensB",captured:"queensW",deploy:true}];
  const context=createDefenderSafetyContext(template,{board,history}),bounds={minX:-1,minY:-1,maxX:12,maxY:11};
  const excessive=safeSequentialDefenderChain(board,target,{count:5,bounds,context});
  assert.equal(excessive.classification,"unsafe");assert.equal(excessive.defenders.length,4);
  const defense=exposedDefenseAt(template,target,{board,history,bounds,context,remainingQueenBudget:2});
  assert.equal(defense.classification,"defended");assert.equal(defense.currentCaptureUnsafe,false);
  assert.deepEqual(defense.safeCapturers[0].from,[7,5]);assert.equal(defense.practicalChain.complete,true);
  const diagnostic=exposedDefenseAt(template,target,{board,history,bounds,context,remainingQueenBudget:5});
  assert.equal(diagnostic.practicalChain.classification,"unsafe");assert.equal(diagnostic.currentCaptureUnsafe,false);
});

test("specific unsafe capturers remain rejected when a different actual capture is safe",()=>{
  const template=templateOf([[3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],[2,2,"pawnsW"],[3,1,"pawnsW"],[4,2,"pawnsW"],[5,1,"bishopsW"],
    ...[0,1,2,3,4].map(n=>[5+n,3+n,"queensW"])]),board=boardOf(template),target=[4,2];
  assert.equal(cachedExposedSquares(template).defenses.get("4,2").classification,"defended");
  board.set("4,2","queensB");
  const defense=exposedDefenseAt(template,target,{board,remainingQueenBudget:3});
  assert.equal(defense.currentCaptureUnsafe,false);
  const dangerous=defense.captureChecks.find(check=>check.capture.from.join(",")==="3,1");
  assert.equal(dangerous.ok,false);assert.deepEqual(dangerous.reply.from,[3,2]);
  assert.ok(defense.safeCapturers.some(actor=>actor.from.join(",")==="5,1"));
  assert.equal(defense.safeCapturers.some(actor=>actor.from.join(",")==="3,1"),false);
});

test("a replacement piece on the next designated square precedes a nearer fallback capturer",()=>{
  const template=templateOf([1,2,3,4,5].map(n=>[n,n,"queensW"])),board=boardOf(template),target=[6,6];
  board.delete("5,5");board.set("4,4","bishopsW");board.set("7,5","pawnsW");board.set("6,6","queensB");
  const defense=exposedDefenseAt(template,target,{board,remainingQueenBudget:2});
  assert.deepEqual(defense.safeCapturers[0].from,[4,4]);assert.equal(defense.safeCapturers[0].piece,"bishopsW");
  assert.equal(defense.safeCapturers[1].from.join(","),"7,5");
});

test("unknown resource counts stay unknown and zero queens cannot omit a queen actually on target",()=>{
  const template=templateOf([[2,2,"pawnsW"]]),board=boardOf(template);
  board.set("3,3","queensB");const unknown=exposedDefenseAt(template,[3,3],{board});
  assert.equal(unknown.remainingQueenBudget,null);assert.equal(unknown.practicalChain,null);assert.ok(unknown.safeCapturers.length);
  assert.throws(()=>exposedDefenseAt(template,[3,3],{board,remainingQueenBudget:0}),/included/);
  board.delete("3,3");assert.equal(exposedDefenseAt(template,[3,3],{board,remainingQueenBudget:0}).practicalChain.complete,true);
});
