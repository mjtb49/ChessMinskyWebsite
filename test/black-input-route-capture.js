import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {blackInputRouteCapture} from "../dist/white-guardian-exceptions.js";
import {chooseWhiteQueenRelease,localWhiteMainLineMove,whiteReleaseSafety} from "../dist/white-queen-release.js";
import {chooseWhiteCapture,authoredGateBishopGroups} from "../dist/white-strategy.js";
import {whiteQueenReleaseArrangements} from "../dist/white-queen-release-audit.js";
import {compileAuditWhitePolicy} from "../dist/black-deviation-audit.js";
import {deviationRegions} from "../dist/black-deviation-regions.js";
import {boardMove,finiteBlackReplies} from "../dist/finite-review-board.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "../dist/release-invariants.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from "../dist/black-component-confinement.js";

const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url),"utf8"));
const template=templates.find(t=>t.source==="state_blocks/black_input_gate.txt");
const phase=whiteQueenReleaseArrangements(templates).get(template.source).find(p=>p.id==="release-16");
function fixture(){
  const original=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece])),initial=new Map(original);
  for(const [at,piece]of phase.setup)if(piece)initial.set(at,piece);else initial.delete(at);
  const regions=deviationRegions(template),baseline=compileReleaseInvariants(template,{initialBoard:original,gateBishopGroups:authoredGateBishopGroups(template.source)});
  const actorLocations=releaseInvariantActorLocations(initial,{baseline});
  const confinement=compileBlackComponentConfinement(template,{board:initial,regions,originalActors:baseline.actors,actorLocations});
  const policy=compileAuditWhitePolicy(template,initial,null,phase),history=[];let board=initial;
  for(const [from,to,side]of [[[13,48],[27,48],"W"],[[35,48],[31,44],"B"]]){
    const result=boardMove(board,from,to);board=result.board;history.push({...result.move,side});
  }
  const guardianCapture=chooseWhiteCapture(board,history.at(-1),policy,{history,excludedOrigins:[phase.stateQueenOrigin]});
  const options={template,regions,baseline,actorLocations,policy,history,stateQueen:[27,48],stateQueenOrigin:phase.stateQueenOrigin,guardianCapture,
    mainLineMove:localWhiteMainLineMove(template,[27,48],board),limits:{maxNodes:64,maxWhiteMoves:128}};
  return {board,options,confinement};
}

test("BLACK-input route preference admits only the exact original pawn offer and component translation",()=>{
  const {options}=fixture(),offer={source:template.source,stateQueen:options.stateQueen,guardianCapture:options.guardianCapture};
  assert.equal(offer.guardianCapture.ok,true);assert.deepEqual(offer.guardianCapture.from,[30,43]);
  assert.deepEqual(blackInputRouteCapture(offer),{from:[27,48],to:[31,44],piece:"queensW",captured:"queensB"});
  for(const change of [{source:"state_blocks/white_input.txt"},{stateQueen:[26,48]}])assert.equal(blackInputRouteCapture({...offer,...change}),null);
  for(const change of [{ok:false},{piece:"queensW"},{captured:"bishopsB"},{from:[32,43]},{to:[29,44]},
    {actorOrigin:[32,43]},{authoredCaptureException:"black-input-pawn-recapture"},{captured:"pawnsB",to:[35,78]}])
    assert.equal(blackInputRouteCapture({...offer,guardianCapture:{...offer.guardianCapture,...change}}),null,JSON.stringify(change));
  const shift=point=>[point[0]+101,point[1]-55];
  assert.deepEqual(blackInputRouteCapture({...offer,offset:[101,-55],stateQueen:shift(offer.stateQueen),guardianCapture:{...offer.guardianCapture,
    from:shift(offer.guardianCapture.from),to:shift(offer.guardianCapture.to),actorOrigin:shift([30,43])}}),
    {from:[128,-7],to:[132,-11],piece:"queensW",captured:"queensB"});
  assert.equal(blackInputRouteCapture({...offer,offset:[NaN,0]}),null);
});

test("the retained BLACK-input obstruction instead captures with the state queen and survives every immediate Black reply",()=>{
  const {board,options,confinement}=fixture();
  const pawn=boardMove(board,options.guardianCapture.from,options.guardianCapture.to);
  const originalBishop=boardMove(pawn.board,[15,46],[17,48]);
  assert.equal(localWhiteMainLineMove(template,[27,48],originalBishop.board),null,"The old guardian occupies the authored next square");
  assert.equal(originalBishop.board.get("31,44"),"pawnsW");
  const reply=chooseWhiteQueenRelease(board,options);
  assert.equal(reply.ok,true);assert.deepEqual(reply.from,[27,48]);assert.deepEqual(reply.to,[31,44]);
  assert.equal(reply.piece,"queensW");assert.equal(reply.captured,"queensB");assert.equal(reply.role,"main-line-continuation");
  assert.equal(reply.routeCapturePreference,"black-input-next-route-square");assert.equal(reply.release,undefined,"This route move is not an endpoint certificate");
  const applied=boardMove(board,reply.from,reply.to),history=[...options.history,{...applied.move,side:"W"}];
  assert.equal(applied.board.get("30,43"),"pawnsW");
  assert.deepEqual(checkReleaseMove(board,reply,options).violations,[]);
  assert.deepEqual(whiteReleaseSafety(applied.board,{...options,history,stateQueen:reply.to}).violations,[]);
  assert.deepEqual(checkBlackComponentConfinement(applied.board,{baseline:confinement,history,blackToMove:true,allowPendingPawnCapture:false}).violations,[]);
  const replies=finiteBlackReplies(applied.board,options.regions.bounds);assert.equal(replies.length,44);
  for(const black of [...replies,{side:"B",pass:true,kind:"pass"}]){
    const next=black.pass?{board:applied.board}:boardMove(applied.board,black.from,black.to),branch=[...history,{...black,side:"B"}];
    assert.deepEqual(checkReleaseInvariants(next.board,{...options,history:branch}).violations,[],JSON.stringify(black));
    assert.deepEqual(checkBlackComponentConfinement(next.board,{baseline:confinement,history:branch,blackToMove:false,allowPendingPawnCapture:true}).violations,[],JSON.stringify(black));
  }
  const bishop=boardMove(applied.board,[15,46],[17,48]),branch=[...history,{...bishop.move,side:"B"}];
  const continued=chooseWhiteQueenRelease(bishop.board,{...options,history:branch,stateQueen:[31,44],guardianCapture:null,
    mainLineMove:localWhiteMainLineMove(template,[31,44],bishop.board)});
  assert.equal(continued.ok,true);assert.deepEqual(continued.from,[31,44]);assert.deepEqual(continued.to,[31,33]);
  const continuedBoard=boardMove(bishop.board,continued.from,continued.to).board;
  assert.deepEqual(checkBlackComponentConfinement(continuedBoard,{baseline:confinement,history:[...branch,{...continued,side:"W"}],blackToMove:true,allowPendingPawnCapture:false}).violations,[]);
});

test("BLACK-input keeps the offered guardian when the exact authored route is absent, mismatched, blocked or unsafe",()=>{
  const {board,options}=fixture();
  for(const mainLineMove of [null,{...options.mainLineMove,to:[31,33]},{...options.mainLineMove,piece:"rooksW"}])
    assert.deepEqual(chooseWhiteQueenRelease(board,{...options,mainLineMove}),options.guardianCapture);
  const blocked=new Map(board);blocked.set("28,47","pawnsW");
  assert.deepEqual(chooseWhiteQueenRelease(blocked,options),options.guardianCapture);
  const defended=new Map(board);assert.equal(defended.has("29,43"),false);defended.set("29,43","knightsB");
  const proposed=boardMove(defended,[27,48],[31,44]);
  assert.ok(whiteReleaseSafety(proposed.board,{...options,stateQueen:[31,44],history:[...options.history,proposed.move]}).violations.length>0);
  assert.deepEqual(chooseWhiteQueenRelease(defended,options),options.guardianCapture);
});


test("the exact BLACK-input offer retains ordinary guardian priority during an active release",()=>{
  const {board,options}=fixture();
  const continuation={version:1,source:template.source,stateQueenOrigin:options.stateQueenOrigin,
    opening:{kind:"existing-test-candidate",from:[27,48],to:[31,44]},sequence:[],cursor:0,endpoint:null,pendingContinuation:true};
  const reply=chooseWhiteQueenRelease(board,{...options,continuation});
  assert.equal(reply.ok,true);assert.deepEqual(reply.from,[30,43]);assert.deepEqual(reply.to,[31,44]);
  assert.equal(reply.routeCapturePreference,undefined);
});
