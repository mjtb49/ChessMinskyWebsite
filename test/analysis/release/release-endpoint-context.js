import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chooseNewlyFreedWhiteQueen} from "../../../src/strategy/release/white-queen-release.js";
import {compileAuditWhitePolicy} from "../../../src/analysis/search/black-deviation-audit.js";
import {authoredGateBishopGroups} from "../../../src/strategy/white/white-strategy.js";
import {compileReleaseInvariants,releaseInvariantActorLocations} from "../../../src/analysis/components/release-invariants.js";
import {boardMove,finiteMoves} from "../../../src/chess/finite-review-board.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";

const same=(a,b)=>a&&b&&a.join()===b.join(),boardOf=pieces=>new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));

test("the conservative endpoint checker labels historical context-dependent candidates without claiming an actual escape",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const route=[[[22,11],[22,35]],[[20,13],[21,14]],[[22,35],[12,25]],[[21,14],[22,15]],
    [[12,25],[10,25]],[[22,15],[15,22]],[[12,24],[12,25]],[[15,22],[14,21]],
    [[10,25],[8,25]],[[14,21],[15,22]],[[8,25],[6,25]],[[15,22],[14,21]],
    [[12,23],[12,24]],[[14,21],[9,26]]];
  for(const side of ["r","l"]){
    const template=templates.find(t=>t.source===`transitions/transition_entrance_${side}.txt`),original=boardOf(template.pieces),origin=[22,11];
    const baseline=compileReleaseInvariants(template,{initialBoard:original,gateBishopGroups:authoredGateBishopGroups(template.source)});
    let board=new Map(original);board.delete("22,15");board.set("20,13","bishopsB");board.set(origin.join(),"queensW");
    const policy=compileAuditWhitePolicy(template,board,null,{stateQueenOrigin:origin}),actorLocations=releaseInvariantActorLocations(board,{baseline}),regions=deviationRegions(template);
    let queen=origin,history=[];
    // This is a legal historical prefix, not a claim that today's planner
    // still chooses it: the guardian-clearance shortcut now finishes earlier.
    for(const [index,[from,to]]of route.entries()){
      assert.ok(finiteMoves(from,board.get(from.join()),board,{minX:-2,minY:-2,maxX:template.width+1,maxY:template.height+1},true).has(to.join()));
      const moved=boardMove(board,from,to);board=moved.board;history.push({...moved.move,side:index%2?"B":"W"});if(same(from,queen))queen=to;
    }
    assert.deepEqual(queen,[6,25]);assert.equal(board.get("9,26"),"bishopsB");
    const before=[...board],reply=chooseNewlyFreedWhiteQueen(board,{template,stateQueen:queen,stateQueenOrigin:origin,history,policy,regions,baseline,actorLocations});
    assert.equal(reply.ok,false);assert.equal(reply.status,"context-required");assert.equal(reply.proposedMovePlayed,false);
    assert.notEqual(reply.invariantFailure,true,"A preventive planning restriction is not an observed actual-arrival violation.");
    assert.deepEqual(reply.proposedMove,{from:[11,22],to:[12,23],piece:"queensW",captured:null});
    assert.deepEqual(reply.analysis.violations,[{kind:"black-piece-needs-neighbor-context",from:[9,26],to:[-1,36],piece:"bishopsB"}]);
    assert.deepEqual([...board],before);assert.equal(history.length,14);
  }
});

test("a later fully checked queen endpoint takes priority over an earlier context-dependent candidate",()=>{
  const template={source:"test/endpoint-context",width:9,height:9,pieces:[[0,0,"queensW"],[1,1,"pawnsW"],[7,8,"queensW"],[8,8,"pawnsW"],
    [7,7,"bishopsB"],[6,8,"pawnsB"],[6,6,"pawnsB"],[8,6,"pawnsB"]]};
  let board=boardOf(template.pieces);const history=[];
  for(const[from,to]of [[[1,1],[1,2]],[[8,8],[8,9]]]){const moved=boardMove(board,from,to);board=moved.board;history.push(moved.move);}
  const reply=chooseNewlyFreedWhiteQueen(board,{template,history});
  assert.equal(reply.ok,true);assert.deepEqual(reply.from,[7,8]);assert.deepEqual(reply.to,[8,8]);
});
