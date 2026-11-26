import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {finiteMoves} from "../../../src/chess/finite-review-board.js";
import {whiteCapturersOf} from "../../../src/strategy/white/exposed-squares.js";
import {createRegisterQueenAuditModel,registerQueenBoard,applyRegisterQueenAuditMove,checkRegisterQueenAuditState,chooseRegisterQueenWhiteReply} from "../../../src/analysis/search/register-queen-audit.js";

// Three physical attacks at a target with two defenders. This checks actual
// play and depletion; no minimum defender-count obligation is imposed.
test("two safe captures consume two queens, then the third queen remains a live attacker",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
  const template=templates.find(t=>t.source==="state_blocks/gate_bottom_to_top.txt"),model=createRegisterQueenAuditModel(template,{maxQueens:3}),target=[22,5];
  let state=model.root;
  for(let index=0;index<3;index++){
    const board=registerQueenBoard(model,state),from=model.ring.find(at=>!board.has(at.join(","))
      &&finiteMoves(at,"queensB",board,model.bounds,true).has(target.join(","))&&!whiteCapturersOf(board,at,{bounds:model.bounds}).length);
    assert.ok(from,"A legal, locally uncontrolled finite-ring admission exists; prior global arrival is conditional");
    const move={side:"B",from,to:target,piece:"queensB",captured:board.get(target.join(","))??null,deploy:true,reserveAdmission:true,registerQueen:true};
    state=applyRegisterQueenAuditMove(model,state,move);assert.equal(checkRegisterQueenAuditState(model,state).ok,true);
    const reply=chooseRegisterQueenWhiteReply(model,state);assert.equal(reply.ok,true);
    if(index<2){assert.equal(reply.captured,"queensB");assert.deepEqual(reply.from,index===0?[21,4]:[23,4]);}
    else assert.equal(reply.pass,true,"An unavailable third defender is not invented");
    state=applyRegisterQueenAuditMove(model,state,reply);assert.equal(checkRegisterQueenAuditState(model,state).ok,true);
  }
  assert.equal(state.usedQueens,3);assert.equal(registerQueenBoard(model,state).get("22,5"),"queensB");
  assert.ok(finiteMoves(target,"queensB",registerQueenBoard(model,state),model.bounds,true).size>0,"The surviving queen remains able to attack; this is not an endpoint");
});
