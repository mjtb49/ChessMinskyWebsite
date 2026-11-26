import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {deviationRegions,interiorAreaAt,serializeDeviationRegions,classifyDeviationSquare} from "../../../src/analysis/components/black-deviation-regions.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from "../../../src/analysis/components/black-component-confinement.js";
import {boardMove,finiteMoves} from "../../../src/chess/finite-review-board.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
const sources=["transitions/fifty_move_rule_gate.txt","transitions/fifty_move_rule_gate_start.txt"];
const coordinates=runs=>runs.flatMap(([y,x1,x2])=>Array.from({length:x2-x1+1},(_,i)=>`${x1+i},${y}`));
const extraRightSquares=[[15,26],[16,26],[17,26],[16,25],[17,25],[17,24]];

for(const source of sources)test(`${source}: the complete right gate uses Interior 3`,()=>{
  const template=templates.find(t=>t.source===source),regions=deviationRegions(template);
  const right=regions.interiorAreas.find(area=>area.gateBishopGroups.some(group=>group.some(at=>at.join()==="30,18")));
  assert.equal(right.id,"interior-3");assert.equal(right.index,2);assert.equal(right.label,"Interior 3");
  assert.equal(interiorAreaAt(regions,[10,14]),"interior-1");
  assert.equal(interiorAreaAt(regions,[8,22]),"interior-2");
  const colored=regions.interiorAreas.flatMap(area=>coordinates(area.runs));
  assert.equal(new Set(colored).size,colored.length,"Numbering cannot create overlapping areas");
  assert.deepEqual(new Set(colored),regions.interior,"Every declared interior square has exactly one owner");
  assert.deepEqual(regions.interiorAreas.map(area=>coordinates(area.runs).length),
    [88,86,source.endsWith("_start.txt")?131:133]);
  for(const at of colored.filter(square=>square!=="18,20").map(square=>square.split(",").map(Number)).filter(([x])=>x>=18).concat(extraRightSquares))
    assert.equal(interiorAreaAt(regions,at),"interior-3",`The author assigns (${at}) to the right gate`);
  for(const at of [[15,25],[16,24],[17,23],[17,21],[18,20]])assert.equal(interiorAreaAt(regions,at),"interior-2");
  for(const square of coordinates(right.gateQuietRuns))
    assert.equal(interiorAreaAt(regions,square.split(",").map(Number)),"interior-3");
  assert.equal(coordinates(regions.blackChamberRuns).length,44,"Only the finite enclosed chamber is added");
  for(const square of coordinates(regions.blackChamberRuns)){
    assert.equal(interiorAreaAt(regions,square.split(",").map(Number)),"interior-3");
    assert.equal(regions.exterior.has(square),false);assert.equal(regions.uncertain.has(square),false);
    assert.equal(regions.corridors.has(square),false,"The chamber does not recolor a blue entrance");
  }
  for(const square of [[30,18],[24,24],[27,18],[28,17]])assert.equal(classifyDeviationSquare(regions,square),"interior");
  assert.equal(classifyDeviationSquare(regions,[4,35]),"entry");
  assert.equal(classifyDeviationSquare(regions,[32,18]),"exterior");
  for(const square of [[22,24],[21,25],[20,26],[22,22],[24,12]])if(regions.interior.has(square.join()))
    assert.equal(interiorAreaAt(regions,square),"interior-3","The right gate's adjacent colored chamber follows its identity");
  const serialized=JSON.parse(JSON.stringify(serializeDeviationRegions(regions)));
  assert.deepEqual(serialized.interiorAreas.find(area=>area.id==="interior-3").gateQuietRuns,right.gateQuietRuns);
  assert.deepEqual(serialized.blackChamberRuns,regions.blackChamberRuns);

  let board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  const baseline=compileBlackComponentConfinement(template,{board,regions});
  const from=board.get("30,18")==="bishopsB"?[30,18]:[24,12];
  const actor=baseline.boundary.actors.find(actor=>actor.origin.join()===from.join());
  const owner=baseline.interiors.actorAreas.get(actor.id);assert.ok(owner.endsWith("/interior-3"));
  const route=from[0]===24?[[30,18],[24,24],[23,23]]:[[24,24],[23,23]],history=[];
  let current=from;
  for(const to of route){
    assert.ok(finiteMoves(current,"bishopsB",board,regions.bounds,true).has(to.join()));
    const next=boardMove(board,current,to);board=next.board;history.push({...next.move,side:"B"});
    assert.deepEqual(checkBlackComponentConfinement(board,{baseline,history}).violations,[]);
    current=to;
  }
  assert.equal(history.at(-1).captured,"pawnsW");
  for(const to of [[22,24],[21,25],[20,26],[22,22]]){
    assert.ok(finiteMoves(current,"bishopsB",board,regions.bounds,true).has(to.join()));
    assert.equal(baseline.interiors.areaAt(to),owner,"Capture-exposed reachable squares still belong to the original right gate");
  }
});

test("normal and START clocks use identical numbering on every shared interior square",()=>{
  const [normal,start]=sources.map(source=>deviationRegions(templates.find(t=>t.source===source)));
  for(const square of start.interior)assert.equal(interiorAreaAt(start,square.split(",").map(Number)),interiorAreaAt(normal,square.split(",").map(Number)));
});
