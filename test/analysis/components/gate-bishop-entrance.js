import test from "node:test";
import assert from "node:assert/strict";
import {compileGateBishopEntranceGeometry,checkBlackPieceEntrances} from "../../../src/strategy/white/gate-bishop-entrance.js";
import {compileBlackComponentBoundary} from "../../../src/analysis/components/black-component-boundary.js";
import {classifyDeviationSquare} from "../../../src/analysis/components/black-deviation-regions.js";

const bounds={minX:0,maxX:8,minY:0,maxY:8};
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

test("a local bishop's actual square is checked against the same finite corridors and rays the viewer draws",()=>{
  const regions={bounds:{minX:-8,maxX:8,minY:-8,maxY:8},runs:{corridors:[[1,-3,3],[4,3,6],[-4,-4,2]]},
    entryRays:[{x:-3,y:0,direction:-1},{x:6,y:2,direction:1}]};
  const template={source:"synthetic/blue.txt",width:9,height:9,pieces:[[2,2,"bishopsB"]]};
  const baseline=compileBlackComponentBoundary(template),geometry=compileGateBishopEntranceGeometry({regions});
  for(let x=-9;x<=9;x++)for(let y=-9;y<=9;y++){
    const to=[x,y],history=x===2&&y===2?[]:[{side:"B",from:[2,2],to,piece:"bishopsB",captured:null}];
    const board=new Map([[to.join(),"bishopsB"]]);
    const result=checkBlackPieceEntrances(board,{baseline,geometry,history});
    assert.equal(result.ok,classifyDeviationSquare(regions,to)!=="entry",to.join());
  }
  for(const shape of [{entranceCorridors:[[2,2]]},{corridors:new Set(["2,2"])}]){
    const atStart=checkBlackPieceEntrances(new Map([["2,2","bishopsB"]]),
      {baseline,geometry:compileGateBishopEntranceGeometry({regions:{bounds,...shape}})});
    assert.deepEqual(atStart.violations[0].to,[2,2]);
  }
});
