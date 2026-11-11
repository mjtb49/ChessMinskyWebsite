import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {whiteGuardianExceptions,validateWhiteGuardianExceptions} from "../dist/white-guardian-exceptions.js";
import {compileWhiteCapturePolicy,chooseWhiteCapture,whiteGuardianSquares} from "../dist/white-strategy.js";
import {WhiteGuardianModel,guardianRoleName} from "../dist/white-guardian-model.js";
import {authoredGateBishopGroups} from "../dist/white-strategy.js";
import {compileReleaseInvariants,checkReleaseMove,blackDefendersAfterWhiteCapture} from "../dist/release-invariants.js";
import {compileAuditWhitePolicy,horizontalDeviationContexts} from "../dist/black-deviation-audit.js";
import {boardMove} from "../dist/finite-review-board.js";

test("every authored exception matches the expected piece in current component geometry",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url),"utf8"));
  validateWhiteGuardianExceptions(templates);
  const changed=structuredClone(templates),rule=whiteGuardianExceptions[0];
  changed.find(t=>t.source===rule.source).pieces=changed.find(t=>t.source===rule.source).pieces.filter(p=>p[0]!==23||p[1]!==12);
  assert.throws(()=>validateWhiteGuardianExceptions(changed),/no longer matches/);
});

test("transition entrance pawn (23,12) blocks ordinary captures but still takes a terminal king capture",()=>{
  for(const rule of whiteGuardianExceptions.filter(rule=>rule.id==="transition-entrance-stationary-pawn")) {
    const template={source:rule.source,width:44,height:60,pieces:[[23,12,"pawnsW"],[23,11,"rooksW"]]};
    const policy=compileWhiteCapturePolicy(template),actor=policy.actors.findIndex(a=>a.origin.join()==="23,12");
    assert.equal(policy.actors[actor].enabled,false);assert.equal(policy.actors[actor].exceptionId,rule.id);
    assert.match(guardianRoleName(policy.actors[actor]),/ordinary captures excluded/);assert.deepEqual(whiteGuardianSquares(policy,actor),[]);
    for(const captured of ["bishopsB","queensB","kingsB"]) {
      const board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));board.set("22,13",captured);
      const reply=chooseWhiteCapture(board,{piece:captured,from:[21,14],to:[22,13]},policy);
      assert.equal(reply.ok,captured==="kingsB");
      if(captured==="kingsB")assert.deepEqual(reply.from,[23,12]);
      board.delete("22,13");board.set("23,14","queensB");
      assert.equal(chooseWhiteCapture(board,{piece:"queensB",from:[24,14],to:[23,14]},policy).ok,false,"The stationary pawn still blocks its rook");
    }
    const model=new WhiteGuardianModel({template,policy,arrangement:{id:"initial"}});
    model.setFilter("excluded");assert.equal(model.actor.role,"stationary-pawn");assert.match(model.actor.reason,/must remain/);
  }
});

test("both Crossing side pawns are stationary and supply no rook recapture",()=>{
  const pieces=[[20,22,"pawnsW"],[24,22,"pawnsW"]];
  const policy=compileWhiteCapturePolicy({source:"transitions/crossing.txt",width:44,height:47,pieces});
  for(const to of [[21,23],[23,23]]) {
    const board=new Map([...pieces,[...to,"rooksB"]].map(([x,y,p])=>[`${x},${y}`,p]));
    assert.equal(chooseWhiteCapture(board,{piece:"rooksB",from:[22,23],to},policy).ok,false);
  }
  assert.ok(policy.actors.every(a=>!a.enabled&&a.exceptionId==="crossing-stationary-pawn"));
});

test("exceptions do not disable neighboring pawns or unrelated templates",()=>{
  const source=whiteGuardianExceptions[0].source,pieces=[[23,12,"pawnsW"],[21,12,"pawnsW"],[22,13,"bishopsB"]];
  const current=new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p])),move={piece:"bishopsB",from:[21,14],to:[22,13]};
  const policy=compileWhiteCapturePolicy({source,width:44,height:60,pieces});
  assert.deepEqual(chooseWhiteCapture(current,move,policy).from,[21,12]);
  const other=compileWhiteCapturePolicy({source:"Test/ordinary pawn",width:44,height:60,pieces:[pieces[0]]});
  assert.deepEqual(chooseWhiteCapture(current,move,other).from,[23,12]);
});

test("all four entrances capture the defended bishop on (13,24) with their pawn from (12,23)",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
  for(const t of templates.filter(t=>/^transitions\/transition_entrance_[rl](?:_with_white_input)?\.txt$/.test(t.source))){
    const initial=new Map(t.pieces.map(([x,y,p])=>[`${x},${y}`,p])),move={from:[22,15],to:[13,24],piece:"bishopsB",captured:null};
    const board=boardMove(initial,move.from,move.to).board,policy=compileWhiteCapturePolicy(t),history=[move];
    const reply=chooseWhiteCapture(board,move,policy,{history});
    assert.equal(reply.ok,true,t.source);assert.deepEqual(reply.from,[12,23]);assert.deepEqual(reply.to,[13,24]);
    assert.equal(reply.authoredCaptureException,"transition-entrance-recapture");
    assert.ok(blackDefendersAfterWhiteCapture(board,reply).some(defender=>defender.piece==="pawnsB"));
    assert.equal(chooseWhiteCapture(board,move,{...policy,captureExceptions:[]},{history}).ok,false,"This is the exact previously rejected capture.");
    const baseline=compileReleaseInvariants(t,{gateBishopGroups:authoredGateBishopGroups(t.source)});
    assert.equal(checkReleaseMove(board,reply,{baseline,history}).ok,true);
    const pawnBoard=new Map(initial);pawnBoard.set("13,24","pawnsB");
    assert.deepEqual(chooseWhiteCapture(pawnBoard,{piece:"pawnsB",to:[13,24]},policy).from,[12,23]);
    const displaced=new Map(board);displaced.delete("13,24");displaced.set("11,24","bishopsB");displaced.set("10,25","pawnsB");
    const otherHistory=[{...move,to:[11,24]}];
    assert.equal(chooseWhiteCapture(displaced,otherHistory[0],policy,{history:otherHistory}).authoredCaptureException,undefined,"The exception is target-specific.");
  }
});

test("joined corridor contexts translate the entrance capture exception with the component",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="transitions/horizontal_white_input_connector.txt");
  for(const context of horizontalDeviationContexts(template,templates)){
    const entrance=context.parts.find(part=>part.source.includes("transition_entrance")),shift=p=>p.map((n,i)=>n+entrance.offset[i]);
    const initial=new Map(context.pieces.map(([x,y,p])=>[`${x},${y}`,p])),move={from:shift([22,15]),to:shift([13,24]),piece:"bishopsB",captured:null};
    const board=boardMove(initial,move.from,move.to).board,policy=compileAuditWhitePolicy(template,initial,context),history=[move];
    const reply=chooseWhiteCapture(board,move,policy,{history});assert.equal(reply.ok,true);assert.deepEqual(reply.from,shift([12,23]));
    const groups=context.parts.flatMap(part=>authoredGateBishopGroups(part.source).map(group=>group.map(p=>p.map((n,i)=>n+part.offset[i]))));
    const baseline=compileReleaseInvariants(template,{initialBoard:initial,parts:context.parts,gateBishopGroups:groups});
    assert.equal(checkReleaseMove(board,reply,{baseline,history}).ok,true);
  }
});
