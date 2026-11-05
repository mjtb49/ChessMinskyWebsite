import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {exposedSquareView,exposedViewTemplate,analyzeExposedView,paintExposedSquares,exposedSquareNote,exposedDefenseSafetyNote,exposedSquareLabel,designatedExposedDefenders,EXPOSED_DEFENDED_COLOR,EXPOSED_VULNERABLE_COLOR,EXPOSED_UNSAFE_COLOR} from "../dist/exposed-square-view.js";
import {cachedExposedSquares} from "../dist/exposed-squares.js";

test("exposed view retains vulnerable targets and clips its cached drawing rows",()=>{
  const analysis={exposed:new Set(["1,2","2,2","100,200"]),defenses:new Map([["1,2",{square:[1,2],complete:true}]]),
    entranceCoverage:{applicable:true,total:3,defended:1,failures:[{},{}]}};
  const view=exposedSquareView(analysis),fills=[],ctx={fillRect(...rect){fills.push([this.fillStyle,...rect]);}};
  paintExposedSquares(ctx,view,{minX:0,maxX:4,minY:0,maxY:4},at=>at.map(n=>n*10),10);
  assert.deepEqual(fills,[[EXPOSED_DEFENDED_COLOR,10,20,10,10],[EXPOSED_VULNERABLE_COLOR,20,20,10,10]]);
  assert.match(exposedSquareNote(view),/3 exposed squares: 1 defended.*2 vulnerable.*Entrance check: 1 of 3.*2 fail.*separate/);
  const legacy={pieces:[[2,3,"queensW"]],regions:{bounds:{minX:0,minY:0,maxX:7,maxY:8}}};
  assert.equal(exposedViewTemplate(legacy).width,8);assert.equal(exposedViewTemplate(legacy).height,9);
  assert.equal(exposedViewTemplate(legacy),exposedViewTemplate(legacy));assert.equal(legacy.width,undefined);
});

test("position overlays preserve the original exposed domain while updating available defenders",()=>{
  const template={source:"test/exposed-view.txt",width:8,height:8,pieces:[[3,3,"pawnsW"],[2,2,"queensW"],[1,1,"queensW"]]},
    original=cachedExposedSquares(template),board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  assert.ok(original.exposed.has("4,4"));board.set("4,4","queensB");board.delete("3,3");
  const view=analyzeExposedView(template,{board});
  assert.deepEqual(view.analysis.exposed,original.exposed);
  assert.ok(view.analysis.exposed.has("4,4"),"The arriving queen cannot erase its own exposed outline");
  assert.equal(view.analysis.exposureDomain,"supplied-original-template");
  assert.deepEqual(view.analysis.defenses.get("4,4").defenders[0].from,[2,2]);
  assert.equal(original.defenses.get("4,4").defenders[0].from[0],3,"The cached original analysis is unchanged");
});

test("unsafe geometric defender chains have a separate purple category and no prescribed captures",()=>{
  const record={square:[4,4],complete:false,defenders:[],geometricDefenderCount:5,reason:"no-five-safe-defender-chain",
    safety:{geometricChainRejected:true,reply:{from:[5,4],to:[5,3]},violations:[{kind:"initially-immobile-black-piece-mobile"}]}},
    view=exposedSquareView({exposed:new Set(["4,4"]),defenses:new Map([["4,4",record]])});
  assert.equal(view.layers[0].squares.length,0);assert.deepEqual(view.layers[1].squares,[]);assert.deepEqual(view.layers[2].squares,[[4,4]]);
  assert.match(exposedSquareNote(view),/0 vulnerable; 1 unsafe.*Purple: unsafe; White must never capture a Black queen/);
  assert.match(exposedDefenseSafetyNote(record),/would free an originally immobile Black piece.*Hypothetical Black reply.*\(5,4\) to \(5,3\).*has not been played/);
  assert.match(exposedDefenseSafetyNote({...record,complete:true}),/uses a safe alternative/);
  const restored={...record,classification:"unsafe",unsafeInOriginalPosition:true,currentClassification:"defended",complete:true,defenders:Array.from({length:5},()=>({from:[1,1],piece:"queensW"}))};
  const restoredView=exposedSquareView({exposed:new Set(["4,4"]),defenses:new Map([["4,4",restored]])});
  assert.deepEqual(restoredView.layers[2].squares,[[4,4]]);assert.deepEqual(designatedExposedDefenders(restored),[]);
  assert.match(exposedDefenseSafetyNote(restored),/original component already classified.*later defender changes do not remove/);
  const fills=[],strokes=[],ctx={fillRect(){fills.push(this.fillStyle);},strokeRect(){strokes.push(this.strokeStyle);}};
  paintExposedSquares(ctx,restoredView,{minX:0,maxX:8,minY:0,maxY:8},at=>at,10);
  assert.deepEqual(fills,[EXPOSED_UNSAFE_COLOR]);assert.deepEqual(strokes,[EXPOSED_UNSAFE_COLOR.slice(0,7)]);
});

test("the actual BLACK component shows all four author-designated categories with exact counts",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../dist/data/templates.json",import.meta.url))),template=templates.find(item=>item.source==="state_blocks/black_input_gate.txt"),
    analysis=cachedExposedSquares(template),view=exposedSquareView(analysis),red=new Set(view.layers[1].squares.map(at=>at.join(","))),green=new Set(view.layers[0].squares.map(at=>at.join(","))),purple=new Set(view.layers[2].squares.map(at=>at.join(",")));
  for(const at of ["39,41","39,42"]){assert.ok(purple.has(at));assert.ok(!red.has(at));assert.equal(analysis.defenses.get(at).geometricDefenderCount,5);
    assert.match(exposedDefenseSafetyNote(analysis.defenses.get(at)),/would free an originally immobile Black piece/);}
  assert.ok(green.has("45,55"));assert.deepEqual(analysis.defenses.get("45,55").defenders.map(item=>item.from),[[44,54],[43,53],[42,52],[41,51],[40,50]]);
  assert.ok(green.has("38,41"));assert.ok(red.has("35,49"));assert.equal(analysis.exposed.has("31,43"),false);
  assert.deepEqual(view.layers.map(layer=>layer.squares.length),[609,56,2]);
  assert.match(exposedSquareLabel(view,[39,42]),/^unsafe exposed square; White must not capture a Black queen here$/);
  assert.match(exposedSquareLabel(view,[38,41]),/^defended exposed square/);assert.match(exposedSquareLabel(view,[35,49]),/^vulnerable exposed square/);
  assert.match(exposedSquareLabel(view,[31,43]),/^not exposed; White control, outside access or component eligibility is absent$/);
  assert.equal(exposedSquareLabel(view,[1000,43]),"outside the exposure inventory; no designation is claimed");
  for(const squares of analysis.defendedByPiece.values())assert.ok(!squares.has("39,41")&&!squares.has("39,42"));
});
