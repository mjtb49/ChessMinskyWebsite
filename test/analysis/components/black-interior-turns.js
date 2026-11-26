import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {compileBlackComponentConfinement,checkBlackComponentConfinement,createTrustedBlackComponentConfinementChecker} from "../../../src/analysis/components/black-component-confinement.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants} from "../../../src/analysis/components/release-invariants.js";
import {authoredGateBishopGroups,chooseWhiteCapture} from "../../../src/strategy/white/white-strategy.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {boardMove,finiteMoves} from "../../../src/chess/finite-review-board.js";
import {compileAuditWhitePolicy,auditBlackDeviation} from "../../../src/analysis/search/black-deviation-audit.js";
import {auditWhiteQueenRelease} from "../../../src/analysis/search/white-queen-release-audit.js";
import {chooseWhiteQueenReleaseResponse} from "../../../src/strategy/release/white-queen-release-response.js";
import {localWhiteMainLineMove} from "../../../src/strategy/release/white-queen-release.js";
import {BlackDeviationSession} from "../../../src/review/deviations/black-deviation-session.js";
import {createReleaseInteriorTargetChecker,whiteReleaseInteriorTargets} from "../../../src/strategy/release/release-interior-targets.js";
import {checkBlackInteriorPartition} from "../../../src/analysis/components/black-interior-partition.js";

const same=(a,b)=>a?.join()===b?.join();
function fixture(){
  const template={id:"turn-aware",source:"transitions/turn-aware-interior.txt",width:12,height:10,
    pieces:[[3,4,"rooksB"],[5,4,"pawnsW"],[5,6,"queensW"],[1,1,"queensW"]]};
  const regions={source:template.source,bounds:{minX:0,minY:0,maxX:11,maxY:9},entryRays:[],corridors:new Set(),
    interiorAreas:[{id:"left",gateBishopGroups:[],runs:[[4,2,5]]},{id:"right",gateBishopGroups:[],runs:[[4,6,9]]}]};
  const board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p])),baseline=compileBlackComponentConfinement(template,{board,regions});
  const fast=createTrustedBlackComponentConfinementChecker(board,{baseline});
  const check=(position,history,blackToMove)=>{
    const options={history,blackToMove,allowPendingPawnCapture:!blackToMove};
    const checked=checkBlackComponentConfinement(position,{baseline,...options});
    assert.deepEqual(fast(position,options),checked,"Trusted selection preserves both turn states.");return checked;
  };
  return {template,regions,board,baseline,check};
}

test("an off-turn target can be removed by the immediate White response, while the public default stays strict",()=>{
  const f=fixture(),black=boardMove(f.board,[3,4],[5,4]),history=[{...black.move,side:"B"}];
  assert.ok(checkBlackComponentConfinement(black.board,{baseline:f.baseline,history}).violations.some(v=>v.kind==="black-piece-can-reach-other-interior"));
  assert.deepEqual(f.check(black.board,history,false).violations,[]);
  const white=boardMove(black.board,[5,6],[5,4]);
  assert.deepEqual(f.check(white.board,[...history,{...white.move,side:"W"}],true).violations,[]);
});

test("a White wait cannot carry a potential crossing into Black's next turn",()=>{
  const f=fixture(),black=boardMove(f.board,[3,4],[5,4]),history=[{...black.move,side:"B"},{side:"W",kind:"wait"}];
  assert.ok(f.check(black.board,history,true).violations.some(v=>v.kind==="black-piece-can-reach-other-interior"));
});

test("an actual crossing fails on White's turn and remains a failure after recapture",()=>{
  const f=fixture(),first=boardMove(f.board,[3,4],[5,4]),crossed=boardMove(first.board,[5,4],[7,4]);
  const history=[{...first.move,side:"B"},{side:"W",kind:"wait"},{...crossed.move,side:"B"}];
  assert.ok(f.check(crossed.board,history,false).violations.some(v=>v.kind==="black-piece-crossed-interior"));
  const captured=boardMove(crossed.board,[5,6],[7,4]);
  assert.ok(f.check(captured.board,[...history,{...captured.move,side:"W"}],true).violations.some(v=>v.kind==="black-piece-crossed-interior"));
});

test("White opening a wall is rejected before Black can play the new cross-interior target",()=>{
  const f=fixture(),white=boardMove(f.board,[5,4],[5,5]),history=[{...white.move,side:"W"}];
  assert.ok(f.check(white.board,history,true).violations.some(v=>v.kind==="black-piece-can-reach-other-interior"));
});

test("release planning sees a newly opened rook ray, its current blocker and the original attacker's capture",()=>{
  const f=fixture(),check=createReleaseInteriorTargetChecker(f.board,f.baseline);
  const white=boardMove(f.board,[5,4],[5,5]),history=[white.move];
  const run=(board,moves)=>check(board,moves).map(v=>v.to);
  assert.deepEqual(run(white.board,history),[[6,4],[7,4],[8,4],[9,4]]);
  const blocked=boardMove(white.board,[5,6],[7,4]),after=[...history,blocked.move];
  assert.deepEqual(run(blocked.board,after),[[6,4],[7,4]]);
  const captured=boardMove(blocked.board,[7,4],[3,4]);
  assert.deepEqual(run(captured.board,[...after,captured.move]),[]);
  const direct=whiteReleaseInteriorTargets({template:f.template,regions:f.regions,history},white.board);
  assert.deepEqual(direct(blocked.board,after),check(blocked.board,after));
});

test("a joined release worker sees original actors and current blockers beyond its moving-board crop",()=>{
  const f=fixture(),parts=[{source:f.template.source,offset:[0,0],regions:f.regions}];
  const white=boardMove(f.board,[5,4],[5,5]),history=[white.move];
  const additionalOccupancy=[[3,4,"rooksB"],[5,4,"pawnsW"]];
  const setup={parts,pieces:f.template.pieces,additionalOccupancy};
  const cropped=new Map(f.board);cropped.delete("3,4");cropped.delete("5,4");
  const check=whiteReleaseInteriorTargets({template:f.template,interiorSetup:setup},cropped);
  assert.deepEqual(check(cropped,[]),[]);
  cropped.set("5,5","pawnsW");
  assert.deepEqual(check(cropped,history).map(v=>v.to),[[6,4],[7,4],[8,4],[9,4]]);
});

test("the release destination index agrees with the full original-actor scan after physical move histories",()=>{
  const bounds={minX:0,maxX:11,minY:0,maxY:9},rows=Array.from({length:10},(_,i)=>i);
  const regions={bounds,interiorAreas:[{id:"left",gateBishopGroups:[],runs:rows.map(y=>[y,0,5])},
    {id:"right",gateBishopGroups:[],runs:rows.map(y=>[y,6,11])}]};
  const template={source:"test/two-interiors",width:12,height:10,pieces:[
    [1,7,"rooksB"],[4,7,"pawnsB"],[5,5,"pawnsB"],[8,7,"bishopsB"],[9,4,"knightsB"],[10,2,"kingsB"],
    [3,5,"pawnsW"],[6,4,"pawnsW"],[1,3,"rooksW"],[4,2,"queensW"],[11,5,"bishopsW"]]};
  const initial=new Map(template.pieces.map(([x,y,piece])=>[[x,y].join(),piece]));
  const {boundary,interiors}=compileBlackComponentConfinement(template,{board:initial,regions});
  const check=createReleaseInteriorTargetChecker(initial,{boundary,interiors});
  const destinations=violations=>violations.filter(v=>v.kind==="black-piece-can-reach-other-interior")
    .map(v=>JSON.stringify([v.actorId,v.from,v.to,v.fromArea,v.toArea])).sort();
  let seed=175,checked=0;
  for(let trial=0;trial<12;trial++){
    const history=[];let board=initial;
    for(let ply=0;ply<24;ply++){
      const reference=checkBlackInteriorPartition(board,{boundary,baseline:interiors,history});
      assert.deepEqual(destinations(check(board,history)),destinations(reference.violations));checked++;
      const side=ply%2?"B":"W",moves=[];
      for(const [square,piece] of board){
        if(!piece.endsWith(side))continue;
        const from=square.split(",").map(Number);
        for(const target of finiteMoves(from,piece,board,bounds)){
          const to=target.split(",").map(Number);
          if(board.get(target)==="kingsB")continue;
          if(side==="W"||interiors.areaAt(from)===interiors.areaAt(to))moves.push([from,to]);
        }
      }
      if(!moves.length){history.push({side,pass:true});continue;}
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const next=boardMove(board,...moves[seed%moves.length]);board=next.board;history.push({...next.move,side});
    }
  }
  assert.equal(checked,288);
});

test("standard audit, release audit and sandbox allow the immediate correct recapture",()=>{
  const f=fixture(),context={id:"turn-aware-context",bounds:f.regions.bounds,pieces:f.template.pieces,
    parts:[{source:f.template.source,width:f.template.width,height:f.template.height,offset:[0,0],regions:f.regions}]};
  const standard=auditBlackDeviation(f.template,[{id:"initial",setup:[],contextId:context.id,context}],
    {maxQueens:0,maxNodes:8,maxEdges:128,maxPlies:8,allowBlackPass:true});
  const capture=item=>item.witness.some(move=>move.side==="B"&&same(move.from,[3,4])&&same(move.to,[5,4]));
  const standardCapture=standard.cases.find(capture);assert.ok(standardCapture);
  assert.notEqual(standardCapture.status,"failure");assert.equal(standardCapture.witness.at(-1).captured,"rooksB");
  const phase={id:"start",stateQueenOrigin:[1,1],setup:[]};
  const release=auditWhiteQueenRelease(f.template,[phase],{maxNodes:8,maxEdges:128,maxPlies:8,allowBlackPass:true},{regions:f.regions,
    chooseResponse:(_board,{history})=>history.length?{ok:false,reason:"No synthetic continuation is supplied."}:
      {ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null}});
  const endpoint=release.cases.find(item=>item.status==="endpoint"&&capture(item));assert.ok(endpoint);
  assert.deepEqual(endpoint.witness.at(-1).from,[5,6]);assert.equal(endpoint.witness.at(-1).captured,"rooksB");
  const session=new BlackDeviationSession({template:f.template,regions:f.regions,queenBudget:0});
  const played=session.play([3,4],[5,4]);assert.equal(played.ok,true);assert.equal(played.turn.white.captured,"rooksB");
  assert.equal(session.releaseStopped,false);
  const waiting=new BlackDeviationSession({template:{...f.template,pieces:f.template.pieces.filter(([, ,piece])=>piece!=="queensW")},regions:f.regions,queenBudget:0});
  const stopped=waiting.play([3,4],[5,4]);assert.equal(stopped.turn.white.kind,"stopped");
  assert.ok(waiting.releaseStatus.analysis.violations.some(v=>v.kind==="black-piece-can-reach-other-interior"));
});

test("a missing White continuation leaves the off-turn target unresolved without inventing a White wait",()=>{
  const f=fixture(),template={...f.template,pieces:f.template.pieces.filter(([x,y])=>x!==5||y!==6)};
  let sawThreat=false;
  const report=auditWhiteQueenRelease(template,[{id:"start",stateQueenOrigin:[1,1],setup:[]}],
    {maxNodes:8,maxEdges:128,maxPlies:8,allowBlackPass:true},{regions:f.regions,chooseResponse:(_board,{history})=>{
      if(!history.length)return {ok:true,from:[1,1],to:[1,2],piece:"queensW",captured:null};
      const last=history.at(-1);if(same(last.from,[3,4])&&same(last.to,[5,4]))sawThreat=true;
      return {ok:false,status:"context-required",reason:"This synthetic White response needs missing context."};
    }});
  assert.equal(sawThreat,true,"The off-turn target must reach the White chooser rather than fail beforehand.");
  assert.equal(report.cases.some(item=>item.kind==="black-piece-can-reach-other-interior"),false);
  assert.ok(report.cases.some(item=>item.kind==="component-context-required"));
  assert.ok(report.cases.filter(item=>item.kind==="component-context-required").every(item=>item.witness.at(-1).side==="B"));
});

test("a standard Black-to-move setup still rejects an available cross-interior target before any move",()=>{
  const f=fixture(),template={...f.template,pieces:f.template.pieces.filter(([x,y])=>x!==5||y!==4)};
  const context={id:"invalid-turn-setup",bounds:f.regions.bounds,pieces:template.pieces,
    parts:[{source:template.source,width:template.width,height:template.height,offset:[0,0],regions:f.regions}]};
  const report=auditBlackDeviation(template,[{id:"initial",setup:[],contextId:context.id,context}],{maxQueens:0,maxNodes:4,maxEdges:16});
  const item=report.cases.find(item=>item.kind==="black-piece-can-reach-other-interior");assert.ok(item);
  assert.equal(item.status,"failure");assert.equal(item.witness.length,0);assert.equal(item.analysis.stage,"setup-invariants");
});

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
const exitPrefix=[[[13,14],[22,14]],[[14,12],[15,13]],[[22,14],[19,11]],[[15,13],[14,12]],
  [[19,11],[20,11]],[[14,12],[15,13]],[[19,10],[19,11]],[[15,13],[14,12]],
  [[20,11],[20,10]],[[14,12],[15,13]],[[20,10],[21,9]],[[15,13],[14,12]],
  [[21,9],[20,10]],[[14,12],[15,13]],[[21,8],[21,9]],[[15,13],[16,14]],[[21,7],[21,8]],[[16,14],[19,11]]];

for(const source of ["transitions/transition_exit.txt","transitions/transition_exit_with_white_input.txt",
  "transitions/transition_exit_r_with_white_input.txt"])
  for(const mirror of [false,true])test(`${source}, ${mirror?"right":"left"}: the retained recapture prefix respects the revised x22 pockets`,()=>{
    const at=([x,y])=>[mirror?44-x:x,y],template=templates.find(t=>t.source===source),origin=at([13,14]);
    const original=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p])),initial=new Map(original);
    initial.set(origin.join(),"queensW");initial.delete(at([16,14]).join());initial.set(at([14,12]).join(),"bishopsB");
    const baseline=compileReleaseInvariants(template,{initialBoard:original,gateBishopGroups:authoredGateBishopGroups(source)});
    const actorLocations=releaseInvariantActorLocations(initial,{baseline}),regions=deviationRegions(template);
    const policy=compileAuditWhitePolicy(template,initial,null,{stateQueenOrigin:origin});
    const confinement=compileBlackComponentConfinement(template,{board:initial,regions,originalActors:baseline.actors,actorLocations});
    let board=initial,history=[],queen=origin,continuation=null;
    const options=()=>({template,baseline,actorLocations,regions,policy,history,stateQueen:queen,stateQueenOrigin:origin,continuation,
      mainLineMove:localWhiteMainLineMove(template,queen,board),limits:{maxNodes:64,maxWhiteMoves:128}});
    const select=()=>{
      const last=history.at(-1),guardian=last?.side==="B"?chooseWhiteCapture(board,last,policy,{history,excludedOrigins:[origin]}):null;
      if(guardian?.ok&&(!continuation||guardian.authoredCaptureException||guardian.piece==="queensW"||guardian.captured==="kingsB"))return guardian;
      return chooseWhiteQueenReleaseResponse(board,{...options(),...(guardian?.ok?{guardianCapture:guardian}:{})}).reply;
    };
    for(const [index,pair]of exitPrefix.entries()){
      const [from,to]=pair.map(at),side=index%2?"B":"W",move=side==="W"?select():{from,to,piece:board.get(from.join())};
      assert.deepEqual(move.from,from);assert.deepEqual(move.to,to);
      assert.ok(finiteMoves(from,move.piece,board,regions.bounds,true).has(to.join()));
      const next=boardMove(board,from,to);board=next.board;history.push({...next.move,side});
      if(same(from,queen))queen=to;continuation=move.release??continuation;
      assert.deepEqual(checkReleaseInvariants(board,{baseline,actorLocations,history}).violations,[]);
      assert.deepEqual(checkBlackComponentConfinement(board,{baseline:confinement,history,allowPendingPawnCapture:side==="B",blackToMove:side==="W"}).violations,[]);
    }
    assert.deepEqual(checkBlackComponentConfinement(board,{baseline:confinement,history}).violations,[],
      "The author's x22 cut keeps the former off-turn target in this gate's own pocket, even under the strict Black-to-move check.");
    const reply=select();assert.equal(reply.ok,true,reply.reason);assert.deepEqual(reply.from,at([20,10]));assert.deepEqual(reply.to,at([19,11]));
    const next=boardMove(board,reply.from,reply.to);history.push({...next.move,side:"W"});
    assert.deepEqual(checkBlackComponentConfinement(next.board,{baseline:confinement,history,allowPendingPawnCapture:false,blackToMove:true}).violations,[]);
  });
