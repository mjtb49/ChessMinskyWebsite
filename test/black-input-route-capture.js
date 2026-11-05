import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chooseWhiteQueenRelease,localWhiteMainLineMove} from "../dist/white-queen-release.js";
import {chooseWhiteCapture,compileWhiteCapturePolicy} from "../dist/white-strategy.js";
import {boardMove} from "../dist/finite-review-board.js";

const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url),"utf8"));
const template=templates.find(t=>t.source==="state_blocks/black_input_gate.txt");
function fixture(){
  const board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  board.set("27,48","queensW");board.set("31,44","queensB");
  const last={side:"B",from:[35,48],to:[31,44],piece:"queensB",captured:null};
  const policy=compileWhiteCapturePolicy({...template,stateQueenOrigins:[[27,48]]});
  const guardianCapture=chooseWhiteCapture(board,last,policy,{history:[last]});
  return {board,options:{template,history:[last],stateQueen:[27,48],stateQueenOrigin:[27,48],guardianCapture,
    mainLineMove:localWhiteMainLineMove(template,[27,48],board)}};
}

test("exposed BLACK-input queen is captured by its defender, superseding the old route-square preference",()=>{
  const {board,options}=fixture(),reply=chooseWhiteQueenRelease(board,options);
  assert.equal(reply.exposedQueenPriority,true);assert.deepEqual(reply.from,[30,43]);assert.deepEqual(reply.to,[31,44]);
  assert.equal(reply.piece,"pawnsW");assert.equal(reply.captured,"queensB");
  assert.equal(reply.routeCapturePreference,undefined);
  const applied=boardMove(board,reply.from,reply.to);
  assert.equal(applied.board.get("27,48"),"queensW");
  assert.equal(applied.board.get("31,44"),"pawnsW");
  assert.equal(localWhiteMainLineMove(template,[27,48],applied.board),null,
    "Immediate capture does not claim that the old authored route remains open");
});

test("exposed BLACK-input response stays first during a release and without an authored route",()=>{
  const {board,options}=fixture();
  for(const extra of [{mainLineMove:null},{continuation:{version:1,source:template.source,endpoint:null,sequence:[],cursor:0}}]){
    const reply=chooseWhiteQueenRelease(board,{...options,...extra});
    assert.equal(reply,options.guardianCapture);assert.equal(reply.exposedQueenPriority,true);
  }
});
