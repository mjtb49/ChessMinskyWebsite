import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {finiteMoves} from "../dist/finite-review-board.js";
import {compileAuditWhitePolicy} from "../dist/black-deviation-audit.js";
import {chooseWhiteCapture,authoredGateBishopGroups} from "../dist/white-strategy.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "../dist/release-invariants.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from "../dist/black-component-confinement.js";

const [report,corrective]=JSON.parse(await readFile(new URL("./fixtures/halt-counterexamples.json",import.meta.url)));
const key=point=>point.join(",");

test("capturing the HALT file blocker with the state queen is not a forcing king-capture repair",()=>{
  const item=corrective.runs[0].cases[0],template=corrective.fixtures[0];
  const board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  for(const [at,piece]of item.setup)if(piece===null)board.delete(at);else board.set(at,piece);
  const policy=compileAuditWhitePolicy(template,board,null,{stateQueenOrigin:item.stateQueenOrigin}),history=[];
  for(const move of item.witness.slice(0,3)){board.delete(key(move.from));board.set(key(move.to),move.piece);history.push(move);}
  const candidate={side:"W",from:[25,15],to:[25,16],piece:"queensW",captured:"queensB"};
  assert.ok(finiteMoves(candidate.from,candidate.piece,board,item.bounds).has(key(candidate.to)));
  board.delete(key(candidate.from));board.set(key(candidate.to),candidate.piece);history.push(candidate);
  const reply={side:"B",from:[24,17],to:[25,16],piece:"pawnsB",captured:"queensW"};
  assert.ok(finiteMoves(reply.from,reply.piece,board,item.bounds).has(key(reply.to)),"The original Black pawn can capture that queen immediately");
  board.delete(key(reply.from));board.set(key(reply.to),reply.piece);history.push(reply);
  assert.notEqual(chooseWhiteCapture(board,reply,policy,{history}).captured,"kingsB");
});

for(const evidence of [report,corrective])for(const run of evidence.runs)test(`${evidence===report?"original":"preventive"} HALT ${run.arrangementId} failure is legal and first occurs after the queen-release endpoint`,()=>{
  const template=evidence.fixtures.find(template=>template.source===run.source),item=run.cases[0];
  const original=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece])),board=new Map(original);
  for(const [at,piece]of item.setup)if(piece===null)board.delete(at);else board.set(at,piece);
  const baseline=compileReleaseInvariants(template,{initialBoard:original,gateBishopGroups:authoredGateBishopGroups(template.source)});
  const actorLocations=releaseInvariantActorLocations(board,{baseline});
  const confinement=compileBlackComponentConfinement(template,{board,originalActors:baseline.actors,actorLocations,regions:template.regions});
  const policy=compileAuditWhitePolicy(template,board,null,{stateQueenOrigin:item.stateQueenOrigin}),history=[];
  if(evidence===corrective)assert.deepEqual(policy.captureExceptions,[],"The later authored-target precedence correction cannot change this fixture");
  const check=blackToMove=>[...checkReleaseInvariants(board,{baseline,actorLocations,history,allowPendingKingCapture:!blackToMove}).violations,
    ...checkBlackComponentConfinement(board,{baseline:confinement,history,allowPendingPawnCapture:!blackToMove,blackToMove}).violations];
  assert.deepEqual(check(true),[]);let endpointPly=null,stateQueen=key(item.stateQueenOrigin),deployed=0;
  for(const [index,move]of item.witness.entries()){
    assert.equal(move.side,index%2?"W":"B");
    if(move.side==="W"){
      const response=chooseWhiteCapture(board,history.at(-1),policy,{history});
      if(move.kind==="wait")assert.equal(response.ok,false);
      else {
        if(index===1&&evidence===report){
          // Today's guardian immediately captures the queen that made the
          // archived second Black move. A Black wait then permits the approach.
          assert.equal(response.ok,true);
          assert.deepEqual([response.piece,response.from,response.to,response.captured],["pawnsW",[21,17],[22,18],"queensB"]);
          assert.ok(finiteMoves(response.from,response.piece,board,item.bounds).has(key(response.to)));
          assert.equal(checkReleaseMove(board,response,{baseline,actorLocations,history}).ok,true);
          const branch=new Map(board),wait={side:"B",kind:"wait",pass:true};
          branch.delete(key(response.from));branch.set(key(response.to),response.piece);
          const afterWait=chooseWhiteCapture(branch,wait,policy,{history:[...history,{...response,side:"W"},wait]});
          assert.equal(afterWait.ok,true);assert.equal(afterWait.role,"halt-continuation");
          assert.deepEqual([afterWait.from,afterWait.to],[move.from,move.to]);
        }else{
          if(index===3)assert.equal(policy.staticCaptureSquares[key(move.to)],undefined,"HALT permits these pawn-file recaptures");
          assert.equal(response.ok,true);assert.deepEqual(response.from,move.from);assert.deepEqual(response.to,move.to);
        }
        assert.equal(checkReleaseMove(board,move,{baseline,actorLocations,history}).ok,true);
      }
    }
    if(move.kind!=="wait"){
      if(move.deploy){assert.equal(move.piece,"queensB");assert.equal(board.has(key(move.from)),false);board.set(key(move.from),move.piece);deployed++;}
      assert.equal(board.get(key(move.from)),move.piece);assert.equal(board.get(key(move.to))??null,move.captured??null);
      assert.ok(finiteMoves(move.from,move.piece,board,item.bounds).has(key(move.to)),`Illegal retained ply ${index+1}`);
      if(move.side==="W"&&move.piece==="queensW"&&key(move.from)!==stateQueen)endpointPly??=index+1;
      if(key(move.from)===stateQueen)stateQueen=key(move.to);else if(key(move.to)===stateQueen)stateQueen=null;
      board.delete(key(move.from));board.set(key(move.to),move.piece);
    }
    history.push(move);const violations=check(move.side==="W");
    if(index<item.witness.length-1)assert.deepEqual(violations,[],`Earlier invariant failure at ply ${index+1}`);
    else {assert.equal(item.kind,"halt-king-left-shuffle");assert.ok(violations.some(violation=>violation.kind===item.kind));}
  }
  assert.equal(endpointPly,6);assert.equal(deployed,3);assert.equal(board.get(key(item.survivor)),"kingsB");
  assert.ok(item.witness.length>endpointPly,"This stricter standard failure must not be relabelled as a release-audit failure");
});
