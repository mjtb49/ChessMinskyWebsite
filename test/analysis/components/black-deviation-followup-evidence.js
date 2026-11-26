import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {finiteMoves} from "../../../src/chess/finite-review-board.js";
import {compileAuditWhitePolicy} from "../../../src/analysis/search/black-deviation-audit.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {chooseWhiteCapture,authoredGateBishopGroups} from "../../../src/strategy/white/white-strategy.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "../../../src/analysis/components/release-invariants.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from "../../../src/analysis/components/black-component-confinement.js";

const fixture=JSON.parse(await readFile(new URL("../../fixtures/halt-counterexamples.json",import.meta.url)));
const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
const template=templates.find(t=>t.source===fixture.source);
const original=new Map(template.pieces.map(([x,y,piece])=>[[x,y].join(),piece]));
const {bounds,stateQueenOrigin}=fixture;
const key=at=>at.join();

function setupBoard(line) {
  const board=new Map(original);
  for(const [at,piece] of line.setup)if(piece)board.set(at,piece);else board.delete(at);
  return board;
}

function play(board,move) {
  if(move.kind==="wait")return;
  if(move.deploy){
    assert.equal(move.piece,"queensB");
    assert.ok(!board.has(key(move.from)));
    board.set(key(move.from),move.piece);
  }
  assert.equal(board.get(key(move.from)),move.piece);
  assert.equal(board.get(key(move.to))??null,move.captured);
  assert.ok(finiteMoves(move.from,move.piece,board,bounds).has(key(move.to)));
  board.delete(key(move.from));board.set(key(move.to),move.piece);
}

test("the HALT pawn on (24,17) can recapture a state queen that takes the file blocker",()=>{
  const [line]=fixture.lines,board=setupBoard(line),history=line.moves.slice(0,3);
  const policy=compileAuditWhitePolicy(template,board,null,{stateQueenOrigin});
  for(const move of history)play(board,move);
  const take={side:"W",from:[25,15],to:[25,16],piece:"queensW",captured:"queensB"};
  const recapture={side:"B",from:[24,17],to:[25,16],piece:"pawnsB",captured:"queensW"};
  play(board,take);play(board,recapture);
  assert.notEqual(chooseWhiteCapture(board,recapture,policy,{history:[...history,take,recapture]}).captured,"kingsB");
});

for(const line of fixture.lines)test("HALT mixed attack liberates a queen before the king escapes to ("+line.king+")",()=>{
  const board=setupBoard(line);
  const baseline=compileReleaseInvariants(template,{initialBoard:original,gateBishopGroups:authoredGateBishopGroups(template.source)});
  const actorLocations=releaseInvariantActorLocations(board,{baseline});
  const confinement=compileBlackComponentConfinement(template,{board,originalActors:baseline.actors,actorLocations,regions:deviationRegions(template)});
  const policy=compileAuditWhitePolicy(template,board,null,{stateQueenOrigin}),history=[];
  const violations=blackToMove=>[
    ...checkReleaseInvariants(board,{baseline,actorLocations,history,allowPendingKingCapture:!blackToMove}).violations,
    ...checkBlackComponentConfinement(board,{baseline:confinement,history,allowPendingPawnCapture:!blackToMove,blackToMove}).violations,
  ];
  assert.deepEqual(violations(true),[]);
  assert.equal(board.get("1,25"),"queensW");
  for(const [index,move] of line.moves.entries()){
    assert.equal(move.side,index%2?"W":"B");
    if(move.side==="W"){
      const reply=chooseWhiteCapture(board,history.at(-1),policy,{history});
      if(move.kind==="wait")assert.equal(reply.ok,false);
      else{
        assert.ok(reply.ok);
        assert.deepEqual([reply.from,reply.to],[move.from,move.to]);
        assert.ok(checkReleaseMove(board,move,{baseline,actorLocations,history}).ok);
      }
    }
    if(index===4)assert.equal(finiteMoves([1,25],"queensW",board,bounds).size,0);
    play(board,move);history.push(move);
    if(index===4)assert.ok(finiteMoves([1,25],"queensW",board,bounds).has("0,24"));
    if(index===5)assert.deepEqual([move.piece,move.from,move.to],["queensW",[0,25],[0,24]]);
    const after=violations(move.side==="W");
    if(index===line.moves.length-1)assert.ok(after.some(v=>v.kind==="halt-king-left-shuffle"));
    else assert.deepEqual(after,[],"Unexpected confinement failure after ply "+(index+1));
  }
  assert.equal(board.get(key(line.king)),"kingsB");
  assert.equal(line.moves.filter(m=>m.deploy).length,3);
});
