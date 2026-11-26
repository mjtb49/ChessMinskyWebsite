import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chooseWhiteQueenRelease,listWhiteReleaseCandidates,whiteReleaseSafety,legalWhiteReleaseMove} from "../../../src/strategy/release/white-queen-release.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseMove} from "../../../src/analysis/components/release-invariants.js";
import {authoredGateBishopGroups} from "../../../src/strategy/white/white-strategy.js";
import {boardMove} from "../../../src/chess/finite-review-board.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
const template=templates.find(t=>t.source==="state_blocks/jz.txt"),same=(a,b)=>a&&b&&a.join()===b.join();
function fixture(queen,missing){
  const board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  const baseline=compileReleaseInvariants(template,{initialBoard:board,gateBishopGroups:authoredGateBishopGroups(template.source)});
  for(const pawn of missing)board.delete(pawn.join());board.set(queen.join(),"queensW");
  return {board,template,stateQueen:queen,stateQueenOrigin:queen,history:[],baseline,actorLocations:releaseInvariantActorLocations(board,{baseline}),limits:{maxNodes:64,maxWhiteMoves:48}};
}

test("manual JZ setups retain both side-file releases when either or both critical pawns are missing",()=>{
  for(const [queen,pawn,turn,blockade]of [[[28,49],[26,51],[26,61],[27,61]],[[74,49],[76,51],[76,61],[75,61]]]){
    for(const missing of [[pawn],[[26,51],[76,51]]]){
      const f=fixture(queen,missing),reply=chooseWhiteQueenRelease(f.board,f);
      assert.equal(reply.ok,true,`${queen}, missing ${JSON.stringify(missing)}: ${reply.reason}`);
      assert.equal(reply.release.opening.kind,"critical-register-pawn");assert.equal(reply.captured,null);
      assert.deepEqual(reply.release.sequence.slice(0,3).map(move=>move.to),[pawn,turn,blockade]);
      let board=f.board,current=queen;const history=[];
      for(const[index,move]of reply.release.sequence.entries()){
        assert.equal(legalWhiteReleaseMove(board,move),true);assert.equal(checkReleaseMove(board,move,{...f,history}).ok,true);
        const endpoint=move.piece==="queensW"&&!same(move.from,current);assert.equal(endpoint,index===reply.release.sequence.length-1);
        const moved=boardMove(board,move.from,move.to);board=moved.board;history.push(moved.move);if(same(move.from,current))current=move.to;
        assert.equal(whiteReleaseSafety(board,{...f,history,stateQueen:endpoint?null:current}).ok,true);
      }
    }
  }
});

test("a state queen already on a missing JZ critical-pawn square continues up its actual side file",()=>{
  for(const[pawn,turn,blockade]of [[[26,51],[26,61],[27,61]],[[76,51],[76,61],[75,61]]]){
    const f=fixture(pawn,[pawn]),reply=chooseWhiteQueenRelease(f.board,f);
    assert.equal(reply.ok,true,reply.reason);assert.deepEqual(reply.to,turn);
    assert.deepEqual(reply.release.sequence.slice(0,2).map(move=>move.to),[turn,blockade]);
    assert.equal(reply.captured,null);
  }
});

test("missing JZ critical pawns do not authorize entering an occupied or defended side-file square",()=>{
  const occupied=fixture([28,49],[[26,51]]);occupied.board.set("26,51","pawnsW");
  assert.ok(!listWhiteReleaseCandidates(occupied.board,occupied).some(candidate=>candidate.kind==="critical-register-pawn"&&same(candidate.to,[26,51])));
  const guarded=fixture([28,49],[[26,51]]);guarded.board.set("-1,78","queensB");
  assert.ok(!listWhiteReleaseCandidates(guarded.board,guarded).some(candidate=>candidate.kind==="critical-register-pawn"&&same(candidate.to,[26,51])));
});
