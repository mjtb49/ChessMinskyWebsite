import test from "node:test";
import assert from "node:assert/strict";
import {createRegisterQueenAuditModel,registerQueenBoard,checkRegisterQueenAuditState,registerQueenDefenderSafetyContext} from "../../../src/analysis/search/register-queen-audit.js";

const knightSteps=[[1,2],[1,-2],[-1,2],[-1,-2],[2,1],[2,-1],[-2,1],[-2,-1]];
const pieces=[[4,4,"rooksB"],[4,3,"pawnsB"],[4,5,"pawnsB"],[3,4,"pawnsB"],[5,4,"queensB"],[12,10,"knightsB"],
  ...knightSteps.map(([x,y])=>[12+x,10+y,"pawnsB"]),[8,7,"queensW"],[6,4,"rooksW"]];
const template={source:"synthetic/register-sparse.txt",width:20,height:18,pieces};

test("sparse checks retain every violation and its order across unchecked edits, resident blockers, captures and replacements",()=>{
  const model=createRegisterQueenAuditModel(template);
  assert.equal(model.protectedActors.length,2);assert.equal(model.residentRegisters.length,1);
  let seed=29111;
  const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  const squares=[...new Set([...pieces.map(([x,y])=>[x,y].join()),
    ...Array.from({length:22},(_,i)=>[i%8+2,Math.floor(i/8)+3].join()),"15,12","14,12","9,10"])];
  const state={...model.root,delta:new Map(),history:[{side:"B",kind:"pass",pass:true}]};
  for(let round=0;round<260;round++){
    if(round%10===0)state.delta.clear();
    else {
      const at=squares[random(squares.length)],p=["pawnsB","queensB","queensW","pawnsW",null][random(5)];
      if(p===null)state.delta.set(at,null);
      else state.delta.set(at,p==="pawnsB"?model.eligiblePawns[random(model.eligiblePawns.length)]:
        {id:`new-${round}`,piece:p,register:p==="queensB",origin:at.split(",").map(Number)});
    }
    // Full root scans provide an independent check even when the history says
    // nothing about the actual prior board changes.
    const full=checkRegisterQueenAuditState({...model,root:state},state);
    assert.deepEqual(checkRegisterQueenAuditState(model,state),full);
    const board=registerQueenBoard(model,state),hypothetical=new Map(board),changed=new Set();
    for(let n=0;n<(round%4);n++){
      const at=squares[random(squares.length)];changed.add(at);
      if(random(2))hypothetical.delete(at);else hypothetical.set(at,"queensW");
    }
    const fullSafety=registerQueenDefenderSafetyContext(model,state).check(hypothetical);
    const indexedSafety=registerQueenDefenderSafetyContext(model,state,{indexedCaptureChanges:true}).check(hypothetical,changed);
    assert.deepEqual(indexedSafety,fullSafety);
    if(round===0)assert.equal(fullSafety.reply.piece,"queensB","A resident register queen can vacate a blockade even with an empty change set");
  }
});
