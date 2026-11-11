import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {captureRestrictionReport} from "../dist/capture-restrictions.js";

const template=(pieces,source="misc/capture-test.txt",width=25,height=25)=>({source,width,height,pieces});
const boardOf=t=>new Map(t.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
const target=async(t,to,options={})=>(await captureRestrictionReport({template:t,targets:[to],...options})).targets[0];

test("Black defense alone does not prohibit a queen or ordinary rook capture",async()=>{
  for(const victim of ["queensB","rooksB"]){
    const t=template([[1,1,"pawnsW"],[2,2,victim],[3,3,"pawnsB"]]);
    const row=await target(t,[2,2]);assert.equal(row.candidates.length,1);
    assert.equal(row.candidates[0].status,"permitted");assert.equal(row.hasRestrictions,false);
  }
});

test("gate defense is checked after capture and can depend on which guardian moves",async()=>{
  const t=template([[18,13,"bishopsB"],[18,14,"queensW"],[17,12,"pawnsW"],[18,16,"rooksB"]],"state_blocks/gate_bottom_to_top.txt");
  const row=await target(t,[18,13]),queen=row.candidates.find(c=>c.piece==="queensW"),pawn=row.candidates.find(c=>c.piece==="pawnsW");
  assert.equal(queen.status,"forbidden");assert.equal(queen.reasonCode,"defended-gate-bishop");
  assert.deepEqual(queen.defenders[0].from,[18,16]);assert.match(queen.reason,/after this capture/);
  assert.equal(pawn.status,"permitted");assert.equal(row.hasRestrictions,true);
});

test("a same-square replacement bishop does not inherit the original gate restriction",async()=>{
  const t=template([[18,13,"bishopsB"],[20,15,"bishopsB"],[18,14,"queensW"],[17,12,"pawnsW"],[18,16,"rooksB"]],"state_blocks/gate_bottom_to_top.txt");
  const board=boardOf(t);board.delete("18,14");board.delete("20,15");
  const history=[{from:[18,14],to:[18,13],piece:"queensW",captured:"bishopsB"},{from:[20,15],to:[18,13],piece:"bishopsB",captured:"queensW"}];
  const row=await target(t,[18,13],{board,history});
  assert.equal(row.candidates[0].status,"permitted");assert.equal(row.hasRestrictions,false);
});

test("explicit fixture gate identities retain their post-capture defense restriction",async()=>{
  const t={...template([[2,2,"bishopsB"],[2,3,"queensW"],[2,5,"rooksB"]]),gateBishopGroups:[[[2,2]]]};
  const candidate=(await target(t,[2,2])).candidates[0];
  assert.equal(candidate.status,"forbidden");assert.equal(candidate.reasonCode,"defended-gate-bishop");
  assert.deepEqual(candidate.defenders[0].from,[2,5]);
});

test("stationary ordinary guardians are explained, but physical king capture overrides them",async()=>{
  for(const victim of ["rooksB","kingsB"]){
    const t=template([[20,22,"pawnsW"],[21,23,victim]],"transitions/crossing.txt");
    const candidate=(await target(t,[21,23])).candidates[0];
    assert.equal(candidate.status,victim==="kingsB"?"permitted":"forbidden");
    assert.equal(candidate.reasonCode,victim==="kingsB"?"terminal-king-capture":"excluded-guardian");
  }
});

test("the diagnostic gives the concrete pawn reply and original bishop that a queen capture unlocks",async()=>{
  const t=template([[2,2,"bishopsB"],[1,1,"pawnsB"],[1,3,"pawnsB"],[3,1,"pawnsB"],[3,3,"pawnsB"],
    [1,0,"pawnsW"],[1,2,"pawnsW"],[3,0,"pawnsW"],[3,2,"pawnsW"],[0,1,"queensB"]],"misc/capture-test.txt",6,6);
  const candidate=(await target(t,[0,1])).candidates.find(c=>c.from.join() === "1,0");
  assert.equal(candidate.status,"forbidden");assert.deepEqual(candidate.blackReply.from,[1,1]);assert.deepEqual(candidate.blackReply.to,[1,0]);
  assert.ok(candidate.violations.some(v=>v.piece==="bishopsB"&&v.origin.join()==="2,2"));
  assert.match(candidate.reason,/Black pawn.*\(1,1\).*\(1,0\)/);
});

test("authored entrance capture overrides defended-gate restriction without enabling a stationary guardian",async()=>{
  const t=template([[22,15,"bishopsB"],[12,23,"pawnsW"],[14,25,"pawnsB"]],"transitions/transition_entrance_r.txt",27,30);
  const board=boardOf(t);board.delete("22,15");board.set("13,24","bishopsB");
  const history=[{piece:"bishopsB",from:[22,15],to:[13,24],captured:null}];
  const c=(await target(t,[13,24],{board,history})).candidates[0];
  assert.equal(c.status,"permitted");assert.match(c.exception,/Always capture/);
});

test("state-queen planning and unsupported generic knight targets are not reported as illegal chess",async()=>{
  const t=template([[1,1,"queensW"],[2,2,"knightsB"]]);
  const c=(await target(t,[2,2],{stateQueenOrigin:[1,1]})).candidates[0];
  assert.equal(c.status,"not-prescribed");assert.match(c.reason,/does not search/);assert.match(c.reason,/not a chess-legality/);
});

test("original unsafe BLACK-input exposure remains a target prohibition",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
  const t=templates.find(t=>t.source==="state_blocks/black_input_gate.txt"),board=boardOf(t);
  const captured=board.get("39,42")??null;board.set("39,42","queensB");
  const row=await target(t,[39,42],{board,history:[{side:"B",from:[-1,-1],to:[39,42],piece:"queensB",captured}]});
  assert.equal(row.originalExposure,"unsafe");assert.ok(row.candidates.length);
  assert.ok(row.candidates.every(c=>c.status==="forbidden"&&c.reasonCode==="original-unsafe-exposed"));
});

test("empty and unreachable targets are not painted as forbidden or certified safe, and cancelled work is discarded",async()=>{
  const t=template([[1,1,"pawnsW"],[8,8,"pawnsB"]]);
  const r=await captureRestrictionReport({template:t});assert.equal(r.targets.length,1);
  assert.deepEqual(r.targets[0].candidates,[]);assert.equal(r.targets[0].hasRestrictions,false);assert.match(r.scope,/not certified safe/);
  const cancelled=await captureRestrictionReport({template:t,isCurrent:()=>false});assert.equal(cancelled.cancelled,true);assert.deepEqual(cancelled.targets,[]);
});
