import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {guardAttacks} from "../../src/review/components/external-review-guards.js";
import {paintCheckerboard} from "../../src/ui/interior-area-view.js";

async function renderer(file,scope) {
  const source=await readFile(new URL(`../../src/${file}`,import.meta.url),"utf8");
  const render=source.match(/^function render\(\) \{[\s\S]*?^\}/m)?.[0];
  assert.ok(render,"Test the actual canvas render function");
  vm.createContext(scope);vm.runInContext(render,scope);
  return ()=>vm.runInContext("render()",scope);
}

async function mainBoard(scale=20) {
  const calls=[],game={removed:new Set(),dynamic:new Map()};
  const scope={renderHold:false,camera:{scale},DETAIL_SCALE:3,game,context:{},
    viewBounds:()=>({}),boardToScreen:()=>[],setStatus:()=>{},
    moveAnimation:{game,move:{to:[2,2],piece:"queensW"}},
    store:{},piecesForFrame(){calls.push("visible");return {pieces:[[1,1,"pawnsB"],[2,2,"queensW"]]};},
    strategyUi:{frame(){calls.push("capture-overlay");}},
    drawPiece(x,y,piece){calls.push(`piece:${piece}`);}};
  for(const name of ["drawBackground","drawOverview","drawGuides","drawConstructionSquares",
    "drawLandmarkAttacks","drawLegalMoves","drawComponentPlayback","drawSelection","drawLandmarks","drawMoveAnimation","drawConstructionNumbers","drawBoardLabels"])
    scope[name]=()=>calls.push(name);
  const render=await renderer("viewer/app.js",scope);
  return {calls,scope,render};
}

test("board guides, attack rays and playback paths draw below pieces; markers and animation stay above",async()=>{
  const {calls,render}=await mainBoard();render();
  const piece=calls.indexOf("piece:pawnsB");
  for(const layer of ["drawGuides","capture-overlay","drawConstructionSquares","drawConstructionNumbers","drawLandmarkAttacks","drawLegalMoves","drawComponentPlayback"])
    assert.ok(calls.indexOf(layer)<piece,layer);
  for(const layer of ["drawSelection","drawLandmarks","drawMoveAnimation","drawBoardLabels"])
    assert.ok(calls.indexOf(layer)>piece,layer);
  assert.equal(calls.filter(c=>c==="visible").length,1,"No extra piece-loading pass");
  assert.ok(!calls.includes("piece:queensW"),"The moving piece is drawn only by its animation");
  assert.ok(calls.indexOf("drawConstructionNumbers")<piece,"Register/S value numbers retain their original layer below pieces");
  assert.ok(calls.indexOf("drawBoardLabels")>calls.indexOf("drawMoveAnimation"),"Greek letters, guides and other text remain above animated pieces");
  assert.ok(calls.indexOf("drawLandmarks")>calls.indexOf("drawMoveAnimation"),"Queen badges remain above animated pieces");
});

test("overview guides stay visible without loading detailed pieces, and held frames remain untouched",async()=>{
  const {calls,scope,render}=await mainBoard(1);render();
  assert.ok(calls.indexOf("drawOverview")<calls.indexOf("drawGuides"));
  assert.ok(!calls.includes("visible"));
  calls.length=0;scope.renderHold=true;render();assert.deepEqual(calls,[]);
});

test("square shading retains continuous and spaced register/S value numbers",async()=>{
  const source=await readFile(new URL("../../src/viewer/app.js",import.meta.url),"utf8"),calls=[];
  const scope={guidesVisible:true,camera:{scale:20},PIECE_RENDER_SCALE:8,
    context:{save(){},restore(){},fillRect(){calls.push("shade");},strokeRect(){},
      fillText(text){calls.push(`number:${text}`);},strokeText(){}},
    valueGuides:()=>[{base:[0,0],ray:[0,0,1,1],spacing:40,continuous:true,relevant:true},
      {base:[100,100],ray:[0,0,1,1],spacing:40,name:"R2",relevant:true}],
    viewBounds:()=>({}),visibleValueRange:g=>g.continuous?[0,0,[0,2]]:[0,0,[0,0]],
    boardToScreen:(x,y)=>[x,y],powerOfTenStride:()=>1,coordinateForValue:base=>base,
    drawOverviewLabel:labels=>calls.push(`label:${labels[0]}`)};
  vm.createContext(scope);
  for(const name of ["drawConstructionSquares","drawConstructionNumbers"])
    vm.runInContext(source.match(new RegExp(`^function ${name}\\([^]*?^\\}`,"m"))[0],scope);
  vm.runInContext("var labels=drawConstructionSquares()",scope);
  assert.equal(calls.length,4);assert.ok(calls.every(c=>c==="shade"));
  vm.runInContext("drawConstructionNumbers(labels)",scope);
  assert.deepEqual(calls.slice(4),["number:0","number:0","number:0","label:R2 0"]);
});

test("component reviewer draws transit and remote-queen guide rays below piece sprites",async()=>{
  const calls=[],scope={width:100,height:100,camera:{scale:20},$:()=>({checked:false}),document:{},paintCheckerboard,
    ctx:{fillRect(){},setLineDash(){},beginPath(){},moveTo(){},lineTo(){},stroke(){calls.push(`ray:${this.strokeStyle}`);}},
    square:()=>[0,0],point:p=>p,preview:null,animation:null,author:null,selected:[1,1],
    session:{game:{removed:new Set(),dynamic:new Map(),store:{visiblePieces:()=>({pieces:[[1,1,"pawnsB"]]})}},nextMove:null},
    catalogue:{generic:true,transit:true,route:{entry:[0,0],exit:[2,2]},manifest:{markers:{whiteQueenStart:[0,0]},bounds:{}}},
    currentGuardContext:()=>({externalGuards:[{from:[-1,-1],name:"S"}]}),
    guardAttacks:()=>new Set(["1,1"]),ignoredSquares:()=>[],ignoredBlackSquares:()=>[],
    drawCaptureOverlay:()=>calls.push("capture-overlay"),drawCoordinates:()=>{},
    drawMark(p,label){calls.push(`mark:${label}`);},drawPiece(){calls.push("piece");}};
  (await renderer("review/components/component-review-ui.js",scope))();
  const piece=calls.indexOf("piece");
  assert.ok(calls.indexOf("ray:#68d7ff")<piece,"Transit route");
  assert.ok(calls.indexOf("ray:#d385ff")<piece,"Off-screen register queen ray");
  assert.ok(calls.indexOf("mark:selected")>piece);
  for(const label of ["through entry","through exit","S · off-screen queen"])
    assert.ok(calls.indexOf(`mark:${label}`)>piece,label);
});

test("component guard rays retain offscreen blockers when the board is panned",async()=>{
  const ends=[],fixtureBounds={minX:0,minY:0,maxX:10,maxY:10},guard={from:[-1,-1],direction:[1,1],name:"S"};
  const scope={width:100,height:100,camera:{scale:20},$:()=>({checked:false}),document:{},paintCheckerboard,
    ctx:{fillRect(){},setLineDash(){},beginPath(){},moveTo(){},lineTo(...at){ends.push(at);},stroke(){}},
    square:(x,y)=>y===100?[8,8]:[10,10],point:p=>p,preview:null,animation:null,author:null,selected:null,
    session:{game:{removed:new Set(),dynamic:new Map(),store:{visiblePieces:bounds=>({pieces:bounds===fixtureBounds?[[2,2,"pawnsW"],[9,9,"pawnsB"]]:[[9,9,"pawnsB"]]})}},nextMove:null},
    catalogue:{generic:true,manifest:{markers:{whiteQueenStart:[0,0]},bounds:fixtureBounds}},
    currentGuardContext:()=>({externalGuards:[guard]}),guardAttacks,
    ignoredSquares:()=>[],ignoredBlackSquares:()=>[],drawCaptureOverlay(){},drawCoordinates(){},drawMark(){},drawPiece(){}};
  (await renderer("review/components/component-review-ui.js",scope))();
  assert.deepEqual(ends,[[2,2]],"The guard ray stops at the hidden White pawn, not at the visible Black pawn");
});
