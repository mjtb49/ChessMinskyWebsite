import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {exposedSquareView,exposedViewTemplate,analyzeExposedView,paintExposedSquares,exposedSquareNote,exposedDefenseSafetyNote,exposedSquareLabel,designatedExposedDefenders,EXPOSED_DEFENDED_COLOR,EXPOSED_VULNERABLE_COLOR,EXPOSED_UNSAFE_COLOR} from "../dist/exposed-square-view.js";
import {cachedExposedSquares,exposedDefenseAt} from "../dist/exposed-squares.js";

test("exposed view retains vulnerable targets and clips its cached drawing rows",()=>{
  const analysis={exposed:new Set(["1,2","2,2","100,200"]),defenses:new Map([["1,2",{square:[1,2],complete:true}]]),
    entranceCoverage:{applicable:true,total:3,defended:1,failures:[{},{}]}};
  const view=exposedSquareView(analysis),fills=[],ctx={fillRect(...rect){fills.push([this.fillStyle,...rect]);}};
  paintExposedSquares(ctx,view,{minX:0,maxX:4,minY:0,maxY:4},at=>at.map(n=>n*10),10);
  assert.deepEqual(fills,[[EXPOSED_DEFENDED_COLOR,10,20,10,10],[EXPOSED_VULNERABLE_COLOR,20,20,10,10]]);
  assert.match(exposedSquareNote(view),/3 exposed squares: 1 defended.*2 vulnerable.*Original entrance check: 1 of 3.*2 fail in the original geometry.*separate/);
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
  assert.match(exposedSquareNote(view),/0 vulnerable; 1 unsafe.*Purple: originally unsafe; White must never capture a Black queen/);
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

test("four remaining defenders do not recolor an originally defended target or create a new entrance failure",()=>{
  const defenders=Array.from({length:5},(_,index)=>({from:[index,index],piece:"queensW"}));
  const original={exposed:new Set(["6,6"]),defenses:new Map([["6,6",{square:[6,6],complete:true,classification:"defended",defenders}]]),
    entranceCoverage:{applicable:true,total:1,defended:1,failures:[]}};
  const current={...original,defenses:new Map([["6,6",{square:[6,6],complete:false,classification:"vulnerable",defenders:defenders.slice(1)}]]),
    entranceCoverage:{applicable:true,total:1,defended:0,failures:[{square:[6,6],reason:"fewer-than-five-sequential-defenders"}]}};
  const view=exposedSquareView(current,{originalAnalysis:original});
  assert.deepEqual(view.layers.map(layer=>layer.squares.length),[1,0,0]);
  assert.match(exposedSquareNote(view),/Original entrance check: 1 of 1.*0 fail in the original geometry/);
  assert.doesNotMatch(exposedSquareNote(view),/0 of 1|1 fail in the original geometry/);
  assert.match(exposedSquareLabel(view,[6,6]),/defended exposed square in the original geometry.*4 safe successive defenders remain.*count alone is not a failure/);
  assert.equal(current.defenses.get("6,6").defenders.length,4);assert.equal(original.defenses.get("6,6").defenders.length,5);
});

test("a later hypothetical chain problem stays informational when the original target was defended",()=>{
  const first={from:[5,5],piece:"pawnsW"},original={exposed:new Set(["6,6"]),defenses:new Map([["6,6",{square:[6,6],classification:"defended",complete:true,defenders:[first]}]])};
  const current={...original,defenses:new Map([["6,6",{square:[6,6],classification:"unsafe",complete:false,defenders:[first],
    geometricDefenderCount:4,safety:{geometricChainRejected:true,reply:{from:[3,4],to:[3,3]}}}]])};
  const view=exposedSquareView(current,{originalAnalysis:original}),record=view.analysis.defenses.get("6,6");
  assert.deepEqual(view.layers.map(layer=>layer.squares.length),[1,0,0]);
  assert.equal(record.classification,"defended");assert.equal(record.currentChainClassification,"unsafe");
  assert.deepEqual(designatedExposedDefenders(record),[first]);assert.deepEqual([...view.analysis.defendedByPiece.get("5,5")],["6,6"]);
  assert.match(exposedDefenseSafetyNote(record),/hypothetical later.*does not forbid the first actual safe capture/);
  assert.doesNotMatch(exposedDefenseSafetyNote(record),/must never capture/);
  assert.match(exposedDefenseSafetyNote({...record,currentCaptureUnsafe:true}),/every actual legal White capture is unsafe.*not a failure caused by having fewer/);
  assert.deepEqual(designatedExposedDefenders({...record,currentCaptureUnsafe:true}),[]);
});

test("the real broad analyzer distinguishes no safe current capture from a later chain shortage",()=>{
  const template={source:"test/view-rook-blockade.txt",width:10,height:10,pieces:[
    [3,7,"rooksB"],[2,7,"pawnsB"],[4,7,"pawnsB"],[3,6,"pawnsB"],[3,8,"pawnsB"],
    [2,6,"pawnsW"],[3,5,"pawnsW"],[4,6,"pawnsW"],[5,5,"bishopsW"],
    [6,4,"queensW"],[7,3,"queensW"],[8,2,"queensW"],[9,1,"queensW"]]},
    target=[4,6],original=cachedExposedSquares(template),board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  assert.equal(original.defenses.get("4,6").classification,"defended");board.set("4,6","queensB");
  for(const at of ["5,5","6,4","7,3","8,2","9,1"])board.delete(at);
  const direct=exposedDefenseAt(template,target,{board}),view=analyzeExposedView(template,{board}),record=view.analysis.defenses.get("4,6");
  assert.equal(direct.currentCaptureUnsafe,true);assert.equal(record.currentCaptureUnsafe,direct.currentCaptureUnsafe);
  assert.equal(record.classification,"defended");assert.equal(record.geometricDefenderCount,1);assert.equal(record.defenders.length,0);
  assert.ok(view.layers[0].squares.some(at=>at.join(",")==="4,6"));
  assert.match(exposedDefenseSafetyNote(record),/every actual legal White capture is unsafe.*No capture is permitted/);
  assert.doesNotMatch(exposedDefenseSafetyNote(record),/hypothetical later/);
  assert.match(exposedSquareLabel(view,target),/every actual capture is unsafe/);assert.deepEqual(designatedExposedDefenders(record),[]);
  board.delete("3,5");const depleted=analyzeExposedView(template,{board}).analysis.defenses.get("4,6");
  assert.equal(depleted.geometricDefenderCount,0);assert.equal(depleted.currentCaptureUnsafe,false,"No capturer is depletion, not an unsafe available capture");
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
