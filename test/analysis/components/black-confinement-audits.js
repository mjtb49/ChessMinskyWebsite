import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {auditBlackDeviation,deviationRegions} from "../../../src/analysis/search/black-deviation-audit.js";
import {auditWhiteQueenRelease} from "../../../src/analysis/search/white-queen-release-audit.js";
import {finiteBlackReplies,finiteMoves,boardMove} from "../../../src/chess/finite-review-board.js";
import {compileWhiteCapturePolicy,chooseWhiteCapture,authoredGateBishopGroups} from "../../../src/strategy/white/white-strategy.js";
import {compileReleaseInvariants,releaseInvariantActorLocations} from "../../../src/analysis/components/release-invariants.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from "../../../src/analysis/components/black-component-confinement.js";

const phase={id:"start",setup:[],stateQueenOrigin:[1,7]};
const standardOptions={maxQueens:0,maxNodes:0,maxEdges:0,maxPlies:12,maxFrontier:100,maxCases:50,probeLimit:100};
const releaseOptions={maxNodes:1,maxEdges:100,maxPlies:12,maxPlanNodes:1};
const opener={ok:true,from:[1,7],to:[1,6],piece:"queensW",captured:null};
const pawnTemplate=guard=>({id:"pawn-blue",source:"transitions/confinement-regression.txt",width:12,height:12,
  flags:{pathEntrance:{north:[[4,0]]}},pieces:[[1,7,"queensW"],[5,4,"pawnsB"],[4,3,"pawnsW"],...(guard?[[3,2,"pawnsW"]]:[])]});
const blueCapture={side:"B",piece:"pawnsB",from:[5,4],to:[4,3],captured:"pawnsW"};
const wait={side:"W",kind:"wait"};
const isBlueCapture=move=>move?.piece==="pawnsB"&&move.to.join()==="4,3";

test("both audits require the immediate White capture of a pawn which actually enters blue",()=>{
  for(const guarded of [false,true]){
    const template=pawnTemplate(guarded),standard=auditBlackDeviation(template,[phase],standardOptions);
    const branch=standard.probes.find(item=>isBlueCapture(item.witness[0]));assert.ok(branch);
    if(guarded){assert.equal(branch.status,"defended");assert.equal(branch.witness[1].captured,"pawnsB");assert.deepEqual(branch.witness[1].to,[4,3]);}
    else {assert.equal(branch.status,"failure");assert.equal(branch.kind,"black-pawn-survived-entrance");
      assert.equal(branch.analysis.stage,"white-response-invariants");assert.equal(branch.witness.at(-1).kind,"wait");}
    for(const response of ["missing","elsewhere"]){
      const release=auditWhiteQueenRelease(template,[phase],releaseOptions,{chooseResponse:(board,{history})=>!history.length?opener:
        response==="missing"?{ok:false,reason:"This fixture has no programmed follow-up."}:{ok:true,from:[1,6],to:[1,7],piece:"queensW",captured:null}});
      const failed=release.cases.find(item=>item.kind==="black-pawn-survived-entrance");
      if(guarded){assert.equal(failed,undefined);assert.ok(release.coverage.whiteMoves>=2,"The actual guardian capture is played");}
      else {assert.ok(failed,response);assert.equal(failed.analysis.stage,"white-response-invariants");
        assert.equal(failed.witness.length,response==="missing"?2:3);
        assert.ok(failed.witness.some(isBlueCapture));assert.equal(failed.witness.some(move=>move.kind==="wait"),false,"The release audit never invents a chess pass");}
    }
  }
});

test("standard saved prefixes reject a White wait after pawn blue entry and retain a legal immediate capture",()=>{
  assert.throws(()=>auditBlackDeviation(pawnTemplate(false),[{...phase,prefix:[blueCapture,wait]}],standardOptions),/component confinement/);
  const white={side:"W",piece:"pawnsW",from:[3,2],to:[4,3],captured:"pawnsB"};
  const accepted=auditBlackDeviation(pawnTemplate(true),[{...phase,prefix:[blueCapture,white]}],standardOptions);
  assert.equal(accepted.coverage.setupFailures,0);assert.equal(accepted.coverage.arrangementCoverage[0].seedBlackTurns,1);
  assert.equal(accepted.coverage.failures,0);
});

test("standard saved prefixes also settle a HALT king's mandatory capture when White waits",()=>{
  const template={id:"halt-prefix",source:"state_caps/halt_state_top.txt",width:44,height:36,pieces:
    [[25,19,"kingsB"],[25,20,"rooksB"],[24,20,"pawnsB"],[26,20,"pawnsB"],[25,21,"pawnsB"],[23,19,"pawnsW"],[27,19,"pawnsW"]]};
  const king=to=>({side:"B",piece:"kingsB",from:[25,19],to,captured:null});
  assert.throws(()=>auditBlackDeviation(template,[{id:"left",setup:[],prefix:[king([25,18]),wait,
    {side:"B",piece:"kingsB",from:[25,18],to:[25,17],captured:null},wait]}],standardOptions),/HALT confinement/);
  const shuffled=auditBlackDeviation(template,[{id:"shuffle",setup:[],prefix:[king([25,18]),wait]}],standardOptions);
  assert.equal(shuffled.coverage.setupFailures,0);assert.equal(shuffled.coverage.arrangementCoverage[0].seedBlackTurns,1);
});

function bishopTemplate(piece="bishopsB",guard=true){
  const board=new Map();for(let n=1;n<=10;n++)for(const [x,y]of [[1,n],[10,n],[n,1],[n,10]])board.set(`${x},${y}`,[x,y,"pawnsW"]);
  for(const y of [1,2,3])board.delete(`4,${y}`);
  board.delete("1,6");
  for(const p of [[1,7,"queensW"],[5,5,piece],[4,4,"pawnsW"],...(guard?[[3,3,"pawnsW"]]:[])])board.set(p.slice(0,2).join(),p);
  return {id:"bishop-blue",source:piece==="queensB"?"misc/confinement-regression.txt":"transitions/confinement-regression.txt",width:12,height:12,
    flags:{pathEntrance:{north:[[4,0]]}},pieces:[...board.values()]};
}

test("both audits permit bishop targets but stop an actual blue arrival before the available pawn recapture",()=>{
  const template=bishopTemplate(),standard=auditBlackDeviation(template,[phase],standardOptions);
  assert.equal(standard.coverage.setupFailures,0,"The bishop's initial blue target is permitted");
  const branch=standard.probes.find(item=>item.witness[0]?.to.join()==="4,4");assert.ok(branch);
  assert.equal(branch.kind,"black-piece-on-entrance-ray");assert.equal(branch.witness.length,1);assert.equal(branch.witness[0].side,"B");
  assert.equal(branch.threatenedMove,undefined);assert.deepEqual(branch.analysis.violations[0].from,[4,4]);
  const release=auditWhiteQueenRelease(template,[phase],releaseOptions,{chooseResponse:(board,{history})=>history.length?{ok:false,reason:"No later synthetic response"}:opener});
  const failed=release.cases.find(item=>item.kind==="black-piece-on-entrance-ray");assert.ok(failed);
  assert.deepEqual(failed.witness.map(move=>move.side),["W","B"]);assert.deepEqual(failed.witness.at(-1).to,[4,4]);
  assert.equal(failed.analysis.stage,"black-response-invariants");assert.equal(failed.threatenedMove,undefined);
});

test("both automatic audits omit register queen motion and board interactions",()=>{
  const template=bishopTemplate("queensB",false),standard=auditBlackDeviation(template,[phase],standardOptions);
  assert.equal(standard.coverage.initialCandidates,0);
  assert.ok(standard.probes.every(item=>item.witness.every(move=>move.piece!=="queensB"&&move.captured!=="queensB")));
  const release=auditWhiteQueenRelease(template,[phase],releaseOptions,{chooseResponse:(board,{history})=>history.length?{ok:false,reason:"No later synthetic response"}:opener});
  const opened=new Map(template.pieces.filter(([, ,piece])=>piece!=="queensB").map(([x,y,piece])=>[`${x},${y}`,piece]));opened.delete("1,7");opened.set("1,6","queensW");
  const moves=finiteBlackReplies(opened,deviationRegions(template).bounds);
  assert.equal(release.coverage.arrangementCoverage[0].rootRepliesTested,moves.length);assert.equal(release.coverage.failures,0);
  assert.ok(release.cases.every(item=>item.witness.every(move=>move.piece!=="queensB"&&move.captured!=="queensB")));
});

test("the real entrance bishop may open an edge target and be recaptured before any actual escape",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="transitions/transition_entrance_r.txt"),regions=deviationRegions(template);
  const original=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece])),board=new Map(original);
  board.delete("22,15");board.set("20,13","bishopsB");
  const protectedActors=compileReleaseInvariants(template,{initialBoard:original,gateBishopGroups:authoredGateBishopGroups(template.source)});
  const baseline=compileBlackComponentConfinement(template,{board,regions,originalActors:protectedActors.actors,
    actorLocations:releaseInvariantActorLocations(board,{baseline:protectedActors})});
  const check=(position,history)=>checkBlackComponentConfinement(position,{baseline,history,allowPendingPawnCapture:false});
  assert.equal(check(board,[]).ok,true);
  const first=boardMove(board,[20,13],[21,14]),history=[{...first.move,side:"B"},wait];
  assert.equal(check(first.board,history).ok,true);
  const capture=boardMove(first.board,[21,14],[23,12]);history.push({...capture.move,side:"B"});
  assert.equal(capture.move.captured,"pawnsW");assert.equal(check(capture.board,history).ok,true,"The available bishop edge target is not an actual arrival");
  assert.equal(finiteMoves([23,12],"bishopsB",capture.board,regions.bounds).has("43,32"),true);
  const policy=compileWhiteCapturePolicy(template),reply=chooseWhiteCapture(capture.board,history.at(-1),policy,{history});
  assert.deepEqual(reply.from,[24,11]);assert.deepEqual(reply.to,[23,12]);
  const defended=boardMove(capture.board,reply.from,reply.to);
  assert.equal(check(defended.board,[...history,{...defended.move,side:"W"}]).ok,true);
  const escaped=boardMove(capture.board,[23,12],[43,32]),failed=check(escaped.board,[...history,wait,{...escaped.move,side:"B"}]);
  assert.equal(failed.ok,false);const violation=failed.violations.find(v=>v.kind==="black-piece-reached-component-boundary");
  assert.ok(violation);assert.deepEqual(violation.origin,[22,15]);assert.deepEqual(violation.to,[43,32]);
  assert.equal(violation.actualMovePlayed,true);assert.equal(violation.requiresAdjoiningGeometry,false);
  // The normal audit must now allow the motivating capture and produce its
  // immediate White recapture, rather than stopping on the available edge ray.
  const arrangement={id:"entrance-bishop-alpha",setup:[["22,15",null],["20,13","bishopsB"]],prefix:history.slice(0,2)};
  const report=auditBlackDeviation(template,[arrangement],standardOptions);
  const branch=report.probes.find(p=>p.witness[2]?.from?.join()==="21,14"&&p.witness[2]?.to?.join()==="23,12");
  assert.ok(branch);assert.equal(branch.status,"defended");assert.deepEqual(branch.witness.at(-1).from,[24,11]);
});
