import {crossesMarchInterior,floorFacesInterior,marchGateAt,marchGateBelow,roofOverInterior} from "../../../src/march/victory-march-interiors.js";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {decodeAuditReport} from "../../../src/review/deviations/audit-report-view.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {marchWallSector,usesForbiddenMarchPipe} from "../../../src/march/routes/victory-march-route.js";
import {canContinue,crossedOpening,hasQueenGuard} from "../../../src/review/march/departures/march-exit-checks.js";

const data=async file=>JSON.parse(await readFile(new URL(file,import.meta.url),"utf8"));
let loadingCatalog;
const placements=new Map();
const fixtures=new Map();
const at=(offset,square)=>[offset[0]+square[0],offset[1]+square[1]];
const same=(a,b)=>a?.[0]===b?.[0] && a?.[1]===b?.[1];
const kinds=new Set(["non-state-queen-liberated","first-non-state-queen-move"]);

export async function releaseEscapeCases(full=false) {
  const publication=decodeAuditReport(await data("../../../src/data/white-queen-release-audit.json"));
  const report=full?decodeAuditReport(await data("../../../"+publication.publication.archivePath)):publication;
  return report.templates.flatMap(template=>template.cases.filter(item=>kinds.has(item.kind)).map(item=>({source:template.source,item})));
}

async function catalog() {
  const pieces=await data("../../../src/data/builder-pieces.json");
  const programs=[
    [["I","increment","0",["H"]],["H","halt"]],
    [["D","jump if zero & decrement","0",["H"],["H"]],["H","halt"]],
    [["B","readblack",["H"]],["H","halt"]],
    [["I","increment","0",["W"]],["W","readwhite","1",["I"]],["J","jump if zero & decrement","0",["W"],["H"]],["H","halt"]],
    [["H","halt"],["I","increment","0",["J"]],["W","readwhite","1",["J"]],["J","jump if zero & decrement","0",["W"],["H"]],["X","readwhite","1",["J"]]],
    [["H","halt"],["J","jump if zero & decrement","0",["I"],["W"]],["W","readwhite","1",["I"]],["I","increment","0",["J"]],["X","increment","1",["J"]]],
    [["A","increment","0",["B"]],["B","increment","1",["C"]],["C","jump if zero & decrement","0",["B"],["H"]],["H","halt"]],
    [["A","increment","0",["W"]],["W","readwhite","0",["H"]],["H","halt"]]
  ];
  // Both orientations of WHITE input and both directions of the incoming
  // merger need states on the appropriate sides of the target state.
  for(const states of programs){
    const definition={name:"Release escape",start:states.find(([name])=>name!=="H")[0],
      registers:[["0",0],["1",0],["2",0]],defaultInputRegister:"0",fiftyMoveRule:true,
      states:states.map(([name,...instruction])=>({name,instruction}))};
    const fixture=await createCustomPosition(definition,"release-escape",pieces);
    fixture.definition=definition;
    const halt=fixture.manifest.overview.components.find(([id])=>fixture.templates[id].source==="state_caps/halt_state_top.txt");
    for(const [id,x,y] of fixture.manifest.overview.components){
      const source=fixture.templates[id].source;
      // Exercise departure even when the machine also supplies a clock gate
      // directly over HALT, where an immediate terminal capture can take precedence.
      if(source==="transitions/fifty_move_rule_gate.txt" && x+4===halt[1]+22)continue;
      if(!placements.has(source))placements.set(source,{fixture,offset:[x,y]});
    }
  }
}

async function fixtureFor(source,origin) {
  loadingCatalog??=catalog();
  await loadingCatalog;
  const placement=placements.get(source);
  assert.ok(placement,"Missing assembled example for "+source);
  const {fixture,offset}=placement, key=[source,origin].join("/");
  if(!fixtures.has(key)){
    const {manifest,templates,chunks}=fixture;
    const stateQueen=at(offset,origin);
    const relocated={...manifest,markers:{...manifest.markers,whiteQueenStart:stateQueen}};
    const store=new PositionStore(relocated,templates,"",chunks);
    fixtures.set(key,{definition:fixture.definition,store,strategy:new WhiteStrategy(store),offset,originalState:manifest.markers.whiteQueenStart,
      king:manifest.kings.black[0]});
  }
  return fixtures.get(key);
}

async function blackWait(game,king) {
  const other=[king[0],king[1]-1],out=await game.pieceAt(...king)==="kingsB";
  const reply=await game.move(out?king:other,out?other:king);
  assert.ok(reply.ok,"Black king shuttle: "+reply.message);
}

export async function prepareReleaseEscape({source,item}) {
  const {definition,store,strategy,offset,originalState,king}=await fixtureFor(source,item.stateQueenOrigin??[4,26]);
  const game=new SparseGame(store),world=p=>at(offset,p),marker=store.manifest.markers.whiteQueenStart;
  if(!same(marker,originalState))game.removed.add(originalState.join());
  const bishopOrigins=[],bishopTargets=[];
  for(const [square,piece] of item.setup){
    const p=world(square.split(",").map(Number));
    if(piece==="bishopsB"){bishopTargets.push(p);continue;}
    if(!piece && await game.pieceAt(...p)==="bishopsB"){bishopOrigins.push(p);continue;}
    if(piece)game.dynamic.set(p.join(),piece);else game.removed.add(p.join());
  }
  // A setup can reposition several original gate bishops. Give the world
  // safety policy their physical identities. These are setup operations,
  // before the audited alternating sequence begins.
  for(const to of bishopTargets){
    let found=false;
    for(const [i,from] of bishopOrigins.entries()){
      if(!await game.validatePattern("bishopsB",from,to,null))continue;
      game.turn="B";
      assert.ok((await game.move(from,to)).ok);
      bishopOrigins.splice(i,1);found=true;break;
    }
    assert.ok(found,"No original bishop reaches its authored setup square "+to);
  }
  assert.equal(bishopOrigins.length,0);
  game.turn="W";game.halfmoves=0;
  // Replay the audited local prefix. Its abstract Black passes have no
  // physical effect in the component. The remote HALT king supplies that
  // tempo without editing the tested board between plies.
  for(const move of item.witness){
    if(move.pass){await blackWait(game,king);continue;}
    assert.deepEqual(game.turn,move.side);
    const from=world(move.from),to=world(move.to);
    assert.equal(await game.pieceAt(...from),move.piece,"Release witness mover "+from);
    assert.equal(await game.pieceAt(...to),move.captured??null,"Release witness target "+to);
    const played=await game.move(from,to);
    assert.ok(played.ok,"Release witness: "+played.message);
  }
  if(item.liberation){
    if(game.turn==="B")await blackWait(game,king);
    const {from,to,piece,captured}=item.liberation;
    assert.equal(await game.pieceAt(...world(from)),piece);
    assert.equal(await game.pieceAt(...world(to)),captured);
    const played=await game.move(world(from),world(to));
    assert.ok(played.ok,"Recorded available queen move: "+played.message);
  }
  const march=await victoryMarchState(game);
  assert.ok(march?.part,"The audited ending did not activate a native queen");
  assert.equal(store.templates[march.part[1]].source,source);
  assert.equal(march.ply,game.history.length-1,"Stop the fixture at its first physical queen move.");
  return {definition,game,strategy,march,king};
}

const exteriors=new WeakMap();
function originalExterior(template) {
  if(exteriors.has(template))return exteriors.get(template);
  const {width,height,pieceMap}=template, seen=new Set(["-1,-1"]),queue=[[-1,-1]];
  const clock=template.source.startsWith("transitions/fifty_move_rule_gate")?deviationRegions(template):null;
  for(let i=0;i<queue.length;i++){
    const [x,y]=queue[i];
    for(const [u,v] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){
      if(u< -1||v< -1||u>width||v>height)continue;
      const k=[u,v].join();
      if(!seen.has(k)&&!pieceMap.has(k)&&!clock?.interior.has(k)&&!clock?.corridors.has(k)){seen.add(k);queue.push([u,v]);}
    }
  }
  const outside=([x,y])=>x<0||y<0||x>=width||y>=height||seen.has([x,y].join());
  exteriors.set(template,outside);
  return outside;
}

function nativeQueen(game,march,move) {
  if(move.piece!=="queensW")return false;
  let origin=move.from;
  for(let i=game.history.length-2;i>=0;i--){
    const m=game.history[i];
    if(m.piece==="queensW"&&same(m.to,origin))origin=m.from;
  }
  if(same(origin,game.store.manifest.markers.whiteQueenStart))return false;
  const [,id,x,y]=march.part, template=game.store.templates[id],local=[origin[0]-x,origin[1]-y];
  return template.pieceMap.get(local.join())==="queensW" &&
    (template.source.startsWith("transitions/fifty_move_rule_gate")||marchWallSector(template,local)===march.sector);
}

// A bishop sometimes takes an original perimeter pawn before activation.
// The first native queen recaptures *on* that hole. Her following move
// can use it directly. Check the physical crossing into the original
// exterior of the template even when no new pawn push is required.
function releaseBoundaryHoles(game,march){
  const [,id,x,y]=march.part,template=game.store.templates[id],holes=new Map();
  for(const m of game.history){
    for(const square of [m.from,m.to]){
      const original=template.pieceMap.get([square[0]-x,square[1]-y].join());
      if(original==="pawnsW"||original==="pawnsB")holes.set(square.join(),{square,white:0});
    }
  }
  return holes;
}

function usedReleaseHole(game,march,move,holes) {
  const [,id,x,y]=march.part,template=game.store.templates[id],outside=originalExterior(template);
  const dx=move.to[0]-move.from[0],dy=move.to[1]-move.from[1],length=Math.max(Math.abs(dx),Math.abs(dy));
  const u=Math.sign(dx),v=Math.sign(dy);
  return [...holes.values()].find(({square:[hx,hy]})=>{
    const d=Math.max(Math.abs(hx-move.from[0]),Math.abs(hy-move.from[1]));
    if(d>=length || move.from[0]+d*u!==hx || move.from[1]+d*v!==hy)return false;
    const file=hx-x,rank=hy-y;
    // An original Black side pawn can sit two diagonal steps inside the
    // clock's stepped shoulder. After taking it, the same native queen
    // passes the empty shoulder and reaches the genuine exterior.
    if(template.source.startsWith("transitions/fifty_move_rule_gate")&&
        outside([move.to[0]-x,move.to[1]-y]))return true;
    if(outside([move.to[0]-x,move.to[1]-y]) && outside([file+u,rank+v]))return true;
    // A large component can surround a gate with another wall below.
    // Require an actual pawn line with a native queen on its inside and
    // a move through the vacated pawn onto the open side of that shelf.
    const occupant=(a,b)=>template.pieceMap.get([a,b].join());
    if(template.source.startsWith("transitions/") && occupant(file,rank)==="pawnsB" &&
        occupant(file-u,rank-v)?.endsWith("W")){
      const area=deviationRegions(template).interior;
      // A mobile perimeter pawn can vacate by a push during the release.
      // For a diagonal exit, verify the white inner wall behind the hole
      // and two original gate-interior cells on the outward ray.
      if(area.has([file+u,rank+v].join()) && area.has([move.to[0]-x,move.to[1]-y].join()))return true;
    }
    if(occupant(file,rank)!=="pawnsW" || occupant(file+u,rank+v)?.endsWith("W") ||
        occupant(move.to[0]-x,move.to[1]-y)?.endsWith("W"))return false;
    // Clock gates also have vertical faces. A bishop can take their side
    // pawn and a native queen can recapture on it, then exit diagonally.
    const faces=template.source.startsWith("transitions/")?[[0,-1],[-1,0],[1,0],[0,1]]:[[0,-1]];
    return faces.some(([dx,dy])=>u*dx+v*dy>0 && occupant(file-dx,rank-dy)==="queensW"
      && marchWallSector(template,[file-dx,rank-dy])===march.sector
      && [-1,1].some(s=>occupant(file+s*dy,rank-s*dx)==="pawnsW"));
  });
}

export async function checkReleaseEscape(testCase) {
  const {game,strategy,march,king}=await prepareReleaseEscape(testCase);
  const activation=game.history.at(-1);
  assert.equal(await usesForbiddenMarchPipe(game,activation.from,activation.to),false,"The activating queen travelled along a forbidden pipe");
  assert.ok(game.halfmoves<100,"The quiet clock expired at activation");
  const holes=[],priorHoles=releaseBoundaryHoles(game,march);
  const [,partId,ox,oy]=march.part,template=game.store.templates[partId];
  const clock=testCase.source.startsWith("transitions/fifty_move_rule_gate");
  for(let white=1;white<=50;white++){
    await blackWait(game,king);
    assert.ok(!game.outcome,"No draws before the first exit");
    const plan=await strategy.propose(game);
    assert.ok(plan.ok,"White turn "+white+": "+plan.reason);
    const result=await strategy.play(game,plan);
    assert.ok(result.ok,result.message);
    const move=game.history.at(-1);
    assert.ok(game.halfmoves<100,"The quiet clock expired before the first departure");
    if(move.piece==="queensW")
      assert.equal(await usesForbiddenMarchPipe(game,move.from,move.to),false,"A queen travelled along a forbidden pipe before the first departure");
    if(game.outcome){
      assert.equal(game.outcome.reason,"king-capture","The game ended before the first native wall departure");
      assert.equal(game.outcome.winner,"W");
      assert.equal(move.captured,"kingsB");
      assert.ok(!plan.priorInvariantFailure,plan.priorInvariantFailure?.reason);
      return {terminal:"king-capture",white,from:move.from,to:move.to};
    }
    if(move.captured==="pawnsB" || move.captured==="pawnsW"){
      const [,id,x,y]=march.part,template=game.store.templates[id];
      const original=template.pieceMap.get([move.to[0]-x,move.to[1]-y].join());
      if(original===move.captured)priorHoles.set(move.to.join(),{square:move.to,white});
    }
    if(clock&&move.piece==="pawnsW"&&template.pieceMap.get([move.from[0]-ox,move.from[1]-oy].join())==="pawnsW")
      priorHoles.set(move.from.join(),{square:move.from,white});
    if(plan.marchStage && move.piece==="queensW")
      assert.equal(crossesMarchInterior(game.store,move.from,move.to,plan.marchGate),false,"The march ray left its permitted local passage");
    if(plan.marchStage==="open-wall"||plan.marchStage==="open-upper-wall"){
      const [,id,ox,oy]=march.part,template=game.store.templates[id];
      const [x,y]=[move.from[0]-ox,move.from[1]-oy];
      const inside=plan.marchStage==="open-wall"?floorFacesInterior(template,x,y):roofOverInterior(template,x,y);
      if(inside){
        assert.ok(plan.marchGate,"A gate-facing opening needs a specific permitted local passage");
        assert.deepEqual(plan.marchGate.slice(1,4),march.part.slice(1,4));
        const near=plan.marchStage==="open-wall"?[0,-1,1].map(d=>marchGateAt(template,march.part,x+d,y-1)):
          [marchGateBelow(template,march.part,x,y+2),...[-2,0,2].map(d=>marchGateAt(template,march.part,x+d,y+2))];
        assert.ok(near.some(g=>g?.[4]===plan.marchGate[4]),"The permitted gate adjoins the created opening");
      }
      assert.ok(white<=41,"More than forty White moves to a usable vacancy");
      holes.push({square:move.from,direction:move.piece==="pawnsW"?-1:1,white});
    }
    const native=nativeQueen(game,march,move);
    const hole=native&&(!clock||originalExterior(template)([move.to[0]-ox,move.to[1]-oy]))&&
      (holes.find(h=>crossedOpening(move,h,game.history))||usedReleaseHole(game,march,move,priorHoles));
    if(hole){
      assert.ok(hole.white<=41,"The departure used an opening reached after the vacancy budget");
      const {activations}=await victoryMarchState(game);
      assert.ok(activations.length===1||clock&&activations.every(a=>a.part.slice(1,4).join()===march.part.slice(1,4).join()),
        "Another component activated before the first departure");
      assert.ok(await canContinue(game,move,plan.marchGate),"The departing queen has no onward or sideways open square");
      if(!testCase.source.startsWith("transitions/"))
        assert.ok(await hasQueenGuard(game,move.to),"The departing queen is unguarded while all three register queens survive");
      return {white,opening:hole.white,from:move.from,to:move.to};
    }
  }
  assert.fail("No queen crossed the opening after 50 White moves");
}
