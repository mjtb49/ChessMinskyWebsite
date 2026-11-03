// A threatened blue move is permitted; an actual blue occupant is different.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {whiteQueenReleaseArrangements} from "../dist/white-queen-release-audit.js";
import {compileAuditWhitePolicy} from "../dist/black-deviation-audit.js";
import {chooseWhiteCapture,authoredGateBishopGroups} from "../dist/white-strategy.js";
import {chooseWhiteQueenReleaseResponse} from "../dist/white-queen-release-response.js";
import {localWhiteMainLineMove,whiteReleaseSafety} from "../dist/white-queen-release.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "../dist/release-invariants.js";
import {compileGateBishopEntranceGeometry,checkBlackPieceEntrances,diagnoseGateBishopEntranceTargets} from "../dist/gate-bishop-entrance.js";
import {compileBlackComponentBoundary} from "../dist/black-component-boundary.js";
import {deviationRegions} from "../dist/black-deviation-regions.js";
import {finiteMoves,boardMove} from "../dist/finite-review-board.js";

const templates=JSON.parse(fs.readFileSync(new URL("../dist/data/templates.json",import.meta.url))).templates;
const source="state_blocks/jz.txt",template=templates.find(t=>t.source===source),inventory=whiteQueenReleaseArrangements(templates).get(source);
const regions=deviationRegions(template,inventory.map(a=>a.stateQueenOrigin)),geometry=compileGateBishopEntranceGeometry({regions});
const bounds={minX:0,minY:0,maxX:template.width-1,maxY:template.height-1},key=p=>p.join(",");

for(const phaseId of ["release-20","release-20-critical-both-absent"])for(const [path,blue]of [
  [[[60,18],[61,17],[63,19]],[66,16]],
  [[[58,70],[60,68],[63,71]],[66,68]],
])test(`${phaseId}: bishop may target blue ${blue}; White recaptures before actual entry`,()=>{
  const phase=inventory.find(a=>a.id===phaseId),original=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  let board=new Map(original);for(const[at,piece]of phase.setup??[])if(piece)board.set(at,piece);else board.delete(at);
  const baseline=compileReleaseInvariants(template,{initialBoard:original,gateBishopGroups:authoredGateBishopGroups(source)});
  const actorLocations=releaseInvariantActorLocations(board,{baseline}),policy=compileAuditWhitePolicy(template,board,null,phase);
  const entranceActors=compileBlackComponentBoundary(template,{board,originalActors:baseline.actors,actorLocations});
  let queen=phase.stateQueenOrigin,continuation=null;const history=[];
  for(let turn=0;turn<2;turn++){
    const last=history.at(-1),guardian=last?chooseWhiteCapture(board,last,policy,{history,excludedOrigins:[phase.stateQueenOrigin]}):null;
    // These are real quiet bishop turns: no guardian capture supersedes the
    // fixed release prefix. The critical pawn is absent only in that variant.
    assert.equal(Boolean(guardian?.ok),false);
    const reply=chooseWhiteQueenReleaseResponse(board,{template,stateQueen:queen,stateQueenOrigin:phase.stateQueenOrigin,history,policy,regions,baseline,actorLocations,
      continuation,mainLineMove:localWhiteMainLineMove(template,queen,board),limits:{maxNodes:64,maxWhiteMoves:128}}).reply;
    assert.equal(reply.ok,true);
    assert.deepEqual(reply.to,turn===0?[26,51]:[26,61]);
    assert.equal(reply.captured,turn===0&&phaseId==="release-20"?"pawnsB":null);
    assert.equal(finiteMoves(reply.from,reply.piece,board,bounds,true).has(key(reply.to)),true);
    assert.equal(checkReleaseMove(board,reply,{baseline,actorLocations,history}).ok,true);
    const white=boardMove(board,reply.from,reply.to);board=white.board;history.push({...white.move,side:"W"});queen=reply.to;continuation=reply.release;
    assert.equal(whiteReleaseSafety(board,{template,stateQueen:queen,history,regions,baseline,actorLocations}).ok,true);
    assert.equal(checkBlackPieceEntrances(board,{baseline:entranceActors,history,geometry}).ok,true);
    assert.equal(finiteMoves(path[turn],"bishopsB",board,bounds,true).has(key(path[turn+1])),true);
    const black=boardMove(board,path[turn],path[turn+1]);board=black.board;history.push({...black.move,side:"B"});
    assert.equal(checkReleaseInvariants(board,{baseline,actorLocations,history}).ok,true);
    assert.equal(checkBlackPieceEntrances(board,{baseline:entranceActors,history,geometry}).ok,true);
    // Retain the superseded targeting calculation only to distinguish these
    // positions from an actual entry. It must not fail the current criterion.
    const checked=diagnoseGateBishopEntranceTargets(board,{baseline,actorLocations,history,geometry});
    assert.equal(checked.ok,turn===0);
    if(turn===1){
      assert.equal(checked.violations.length,1);
      const threat=checked.violations[0];assert.deepEqual(threat.origin,path[0]);assert.deepEqual(threat.from,path[2]);assert.deepEqual(threat.to,blue);
      assert.equal(threat.requiresAdjoiningGeometry,false);assert.equal(threat.threatenedMovePlayed,false);
      assert.equal(finiteMoves(path[2],"bishopsB",board,bounds,true).has(key(blue)),true);
    }
  }
  assert.equal(history.length,4);
  // The bishop never gets another move: its prescribed queen recapture is the
  // first non-state queen endpoint. The hypothetical blue target is unplayed.
  const guardian=chooseWhiteCapture(board,history.at(-1),policy,{history,excludedOrigins:[phase.stateQueenOrigin]});
  assert.equal(guardian.ok,true);assert.equal(guardian.piece,"queensW");assert.equal(guardian.captured,"bishopsB");
  assert.equal(checkReleaseMove(board,guardian,{baseline,actorLocations,history}).ok,true);
  const after=boardMove(board,guardian.from,guardian.to),afterHistory=[...history,{...after.move,side:"W"}];
  assert.equal(checkBlackPieceEntrances(after.board,{baseline:entranceActors,history:afterHistory,geometry}).ok,true);
  assert.equal(diagnoseGateBishopEntranceTargets(after.board,{baseline,actorLocations,history:afterHistory,geometry}).ok,true);
});
