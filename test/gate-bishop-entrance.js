import test from "node:test";
import assert from "node:assert/strict";
import {compileGateBishopEntranceGeometry,checkGateBishopEntrances,checkBlackPieceEntrances} from "../dist/gate-bishop-entrance.js";
import {compileBlackComponentBoundary} from "../dist/black-component-boundary.js";
import {compileReleaseInvariants,releaseInvariantActorLocations} from "../dist/release-invariants.js";
import {finiteMoves} from "../dist/finite-review-board.js";
import {classifyDeviationSquare} from "../dist/black-deviation-regions.js";

const bounds={minX:0,maxX:8,minY:0,maxY:8};
function fixture(pieces=[[2,2,"bishopsB"]],regions={bounds,runs:{corridors:[[5,5,5]]},entryRays:[]}){
  const template={source:"synthetic/gate.txt",pieces},board=new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  const baseline=compileReleaseInvariants(template,{gateBishopGroups:[[[2,2],[3,3]]]});
  return {board,baseline,actorLocations:releaseInvariantActorLocations(board,{baseline}),history:[],geometry:compileGateBishopEntranceGeometry({regions})};
}
const check=f=>checkGateBishopEntrances(f.board,f);

test("current blue criterion permits a possible bishop target and stops only on actual blue occupancy",()=>{
  const template={source:"synthetic/current-blue.txt",width:9,height:9,pieces:[[2,2,"bishopsB"],[5,6,"queensW"]]},
    original=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p])),baseline=compileBlackComponentBoundary(template),
    geometry=compileGateBishopEntranceGeometry({regions:{bounds,runs:{corridors:[[5,5,5]]}}});
  assert.equal(checkBlackPieceEntrances(original,{baseline,geometry}).ok,true,"Targeting blue is not occupation");
  const history=[{from:[2,2],to:[5,5],piece:"bishopsB",captured:null,side:"B"}],board=new Map(original);board.delete("2,2");board.set("5,5","bishopsB");
  const result=checkBlackPieceEntrances(board,{baseline,geometry,history});
  assert.equal(result.ok,false);assert.equal(result.violations[0].kind,"black-piece-on-entrance-ray");
  assert.equal(result.violations[0].onEntrance,true);assert.deepEqual(result.violations[0].to,[5,5]);assert.equal(result.violations[0].threatenedMove,undefined);
  history.push({from:[5,6],to:[5,5],piece:"queensW",captured:"bishopsB",side:"W"});board.delete("5,6");board.set("5,5","queensW");
  assert.equal(checkBlackPieceEntrances(board,{baseline,geometry,history}).ok,true,"The earlier actual occupation must be checked before the later recapture");
});

test("current blue occupancy includes every local Black piece and exempts register queens",()=>{
  for(const piece of ["pawnsB","bishopsB","rooksB","knightsB","kingsB","queensB"]){
    const template={source:"synthetic/current-blue.txt",width:9,height:9,pieces:[[5,5,piece]]},board=new Map([["5,5",piece]]),baseline=compileBlackComponentBoundary(template),
      geometry=compileGateBishopEntranceGeometry({regions:{bounds,runs:{corridors:[[5,5,5]]}}});
    assert.equal(checkBlackPieceEntrances(board,{baseline,geometry}).ok,piece==="queensB",piece);
  }
});

test("a Black pawn may arrive on blue only until White's immediate capture, never through a wait or another move",()=>{
  const template={source:"synthetic/current-blue.txt",width:9,height:9,pieces:[[5,6,"pawnsB"],[4,4,"pawnsW"],[0,0,"queensW"]]},
    baseline=compileBlackComponentBoundary(template),geometry=compileGateBishopEntranceGeometry({regions:{bounds,runs:{corridors:[[5,5,5]]}}}),
    arrival={from:[5,6],to:[5,5],piece:"pawnsB",captured:null,side:"B"},board=new Map([["5,5","pawnsB"],["4,4","pawnsW"],["0,0","queensW"]]);
  assert.equal(checkBlackPieceEntrances(board,{baseline,geometry,history:[arrival]}).ok,true);
  let checked=checkBlackPieceEntrances(board,{baseline,geometry,history:[arrival],allowPendingPawnCapture:false});
  assert.equal(checked.violations[0].kind,"black-pawn-survived-entrance");
  const other={from:[0,0],to:[0,1],piece:"queensW",captured:null,side:"W"},afterOther=new Map(board);afterOther.delete("0,0");afterOther.set("0,1","queensW");
  assert.equal(checkBlackPieceEntrances(afterOther,{baseline,geometry,history:[arrival,other]}).violations[0].kind,"black-pawn-survived-entrance");
  const capture={from:[4,4],to:[5,5],piece:"pawnsW",captured:"pawnsB",side:"W"},afterCapture=new Map(board);afterCapture.delete("4,4");afterCapture.set("5,5","pawnsW");
  assert.equal(checkBlackPieceEntrances(afterCapture,{baseline,geometry,history:[arrival,capture]}).ok,true);
});

test("actual blue occupancy recognizes shifted finite neighbors and remote rays without inventing a move",()=>{
  const template={source:"synthetic/current-blue.txt",width:9,height:9,pieces:[[2,2,"bishopsB"]]},baseline=compileBlackComponentBoundary(template),
    geometry=compileGateBishopEntranceGeometry({components:[{offset:[100,200],regions:{bounds,runs:{corridors:[[5,5,5]]},entryRays:[{x:8,y:8,direction:1}]}}]});
  for(const to of [[105,205],[108,1000000]]){
    const board=new Map([[to.join(),"bishopsB"]]),history=[{from:[2,2],to,piece:"bishopsB",captured:null,side:"B"}];
    // Identity tracking accepts this explicit test state; move legality is a
    // separate caller check. Occupancy itself does not require unseen squares.
    const result=checkBlackPieceEntrances(board,{baseline,geometry,history});assert.equal(result.ok,false);
    assert.equal(result.violations[0].requiresAdjoiningGeometry,false);assert.deepEqual(result.violations[0].path,[to]);
  }
});

test("gate access is detected immediately after Black uncovers the line, before White can repair it",()=>{
  const f=fixture([[2,2,"bishopsB"],[3,3,"pawnsB"],[4,5,"pawnsW"]]);
  assert.equal(check(f).ok,true);
  f.board.delete("3,3");f.board.set("3,2","pawnsB");f.history.push({from:[3,3],to:[3,2],piece:"pawnsB",captured:null,side:"B"});
  const violation=check(f).violations[0];
  assert.equal(violation.kind,"gate-bishop-can-reach-entrance");assert.deepEqual(violation.origin,[2,2]);
  assert.deepEqual(violation.path,[[2,2],[5,5]]);assert.equal(violation.requiresAdjoiningGeometry,false);
  assert.equal(violation.threatenedMovePlayed,false);assert.deepEqual(violation.threatenedMove.to,[5,5]);
  f.board.set("3,3","pawnsW");assert.equal(check(f).ok,true,"A later White blocker would hide the earlier violation, so callers must check before that response");
});

test("blue endpoints permit White capture but every intervening piece and a Black endpoint block the move",()=>{
  for(const piece of ["pawnsW","pawnsB","queensW","queensB"]){
    const blocked=fixture([[2,2,"bishopsB"],[4,4,piece]]);assert.equal(check(blocked).ok,true);
    const target=fixture([[2,2,"bishopsB"],[5,5,piece]]),result=check(target);
    assert.equal(result.ok,piece.endsWith("B"));if(!result.ok)assert.equal(result.violations[0].threatenedMove.captured,piece);
  }
});

test("unbounded blue rays are intersected beyond finite clipping without asserting unseen adjoining geometry",()=>{
  const f=fixture(undefined,{bounds,runs:{corridors:[]},entryRays:[{x:1000000,y:0,direction:1}]});
  const violation=check(f).violations[0];assert.deepEqual(violation.to,[1000000,1000000]);
  assert.equal(violation.requiresAdjoiningGeometry,true);
  f.board.set("7,7","pawnsW");assert.equal(check(f).ok,true);
  const wrongDirection=fixture(undefined,{bounds,runs:{corridors:[]},entryRays:[{x:7,y:8,direction:1}]});assert.equal(check(wrongDirection).ok,true);
});

test("nearby blockers use direct occupancy and distant intersections use a bounded sparse scan",()=>{
  const nearby=fixture([[2,2,"bishopsB"],[3,3,"pawnsB"]]),original=nearby.board;let gets=0;
  nearby.board={get:at=>{gets++;return original.get(at);},*[Symbol.iterator](){throw new Error("A blocked local diagonal should not scan all board pieces");}};
  assert.equal(check(nearby).ok,true);assert.ok(gets<=2);
  const distant=fixture(undefined,{bounds,runs:{corridors:[]},entryRays:[{x:1000000,y:0,direction:1}]}),sparse=distant.board;gets=0;let scans=0;
  distant.board={get:at=>{gets++;assert.ok(gets<10,"Do not walk the remote empty ray");return sparse.get(at);},*[Symbol.iterator](){scans++;yield* sparse;}};
  assert.equal(check(distant).ok,false);assert.equal(scans,1);
});

test("original gate identity follows authored setups and history, never a replacement bishop",()=>{
  const f=fixture();f.actorLocations.set("2,2",[3,3]);f.board.delete("2,2");f.board.set("3,3","bishopsB");
  assert.deepEqual(check(f).violations[0].from,[3,3]);
  f.board.delete("3,3");f.board.set("5,5","bishopsB");f.history.push({from:[3,3],to:[5,5],piece:"bishopsB",captured:null,side:"B"});
  const occupied=check(f).violations[0];assert.equal(occupied.onEntrance,true);assert.deepEqual(occupied.path,[[5,5]]);assert.equal(occupied.threatenedMove,undefined);
  f.history.push({from:[5,6],to:[5,5],piece:"queensW",captured:"bishopsB",side:"W"},
    {from:[4,4],to:[5,5],piece:"bishopsB",captured:"queensW",side:"B"});
  assert.equal(check(f).ok,true,"The replacement has no original gate identity");
  const missing=fixture();missing.board.delete("2,2");assert.equal(check(missing).violations[0].kind,"release-actor-identity-unknown");
});

test("observed blue occupancy and an adjacent explicit capture need no unknown exterior squares",()=>{
  const regions={bounds:{minX:0,maxX:2,minY:0,maxY:2},entryRays:[{x:3,y:3,direction:1}]};
  const capture=fixture([[2,2,"bishopsB"],[3,3,"pawnsW"]],regions);
  assert.equal(check(capture).violations[0].requiresAdjoiningGeometry,false);
  capture.board.delete("2,2");capture.board.set("3,3","bishopsB");
  capture.history.push({from:[2,2],to:[3,3],piece:"bishopsB",captured:"pawnsW",side:"B"});
  const occupied=check(capture).violations[0];assert.equal(occupied.onEntrance,true);assert.equal(occupied.requiresAdjoiningGeometry,false);
});

test("joined components contribute shifted blue targets and blockers while gaps remain conditional",()=>{
  const f=fixture(undefined,{bounds:{minX:0,maxX:3,minY:0,maxY:3},runs:{corridors:[]},entryRays:[]});
  const adjoining={source:"neighbor",regions:{bounds:{minX:0,maxX:4,minY:0,maxY:4},runs:{corridors:[[1,1,1]]},entryRays:[]},offset:[4,4]};
  f.geometry=compileGateBishopEntranceGeometry({regions:{bounds:{minX:0,maxX:3,minY:0,maxY:3}},components:[adjoining]});
  const violation=check(f).violations[0];assert.deepEqual(violation.to,[5,5]);assert.equal(violation.regionSource,"neighbor");assert.equal(violation.requiresAdjoiningGeometry,false);
  f.board.set("4,4","pawnsB");assert.equal(check(f).ok,true);
  f.board.delete("4,4");adjoining.offset=[5,5];f.geometry=compileGateBishopEntranceGeometry({regions:{bounds:{minX:0,maxX:3,minY:0,maxY:3}},components:[adjoining]});
  assert.equal(check(f).violations[0].requiresAdjoiningGeometry,true);
});

test("a neighbor's blue ray remains visible beyond the selected component's first boundary step",()=>{
  const local={bounds:{minX:0,maxX:7,minY:0,maxY:10},runs:{corridors:[]},entryRays:[]};
  const f=fixture(undefined,local);
  assert.equal(finiteMoves([2,2],"bishopsB",f.board,local.bounds,true).has("9,9"),false);
  f.geometry=compileGateBishopEntranceGeometry({regions:local,components:[{source:"joined-neighbor",offset:[8,0],
    regions:{bounds:{minX:0,maxX:3,minY:0,maxY:10},runs:{corridors:[]},entryRays:[{x:1,y:10,direction:-1}]}}]});
  const violation=check(f).violations[0];assert.deepEqual(violation.to,[9,9]);assert.equal(violation.requiresAdjoiningGeometry,false);
  assert.equal(violation.regionSource,"joined-neighbor");
});

test("finite blue sets and serialized intervals agree with exhaustive legal bishop moves",()=>{
  let checked=0;
  const regions={bounds:{minX:-8,maxX:8,minY:-8,maxY:8},runs:{corridors:[[1,-3,3],[4,3,6],[-4,-4,2]]},entryRays:[{x:-3,y:0,direction:-1},{x:6,y:2,direction:1}]};
  for(let x=-2;x<=3;x++)for(let y=-2;y<=3;y++)for(const piece of [null,"pawnsW","pawnsB"]){
    if(x===2&&y===2)continue;
    const f=fixture([[2,2,"bishopsB"],...(piece?[[x,y,piece]]:[])],regions),result=check(f);
    const legal=[...finiteMoves([2,2],"bishopsB",f.board,regions.bounds)].map(at=>at.split(",").map(Number));
    const expected=legal.filter(to=>classifyDeviationSquare(regions,to)==="entry");
    assert.equal(result.ok,expected.length===0,`${x},${y}/${piece}`);
    if(!result.ok)assert.ok(expected.some(to=>to.join()===result.violations[0].to.join()));checked++;
  }
  assert.equal(checked,105);
  for(const field of ["entranceCorridors","corridors"]){const f=fixture(undefined,{bounds,[field]:field==="corridors"?new Set(["5,5"]):[[5,5]]});assert.deepEqual(check(f).violations[0].to,[5,5]);}
});
