import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {SparseGame} from "../dist/game.js";
import {PositionStore} from "../dist/position-store.js";
import {WhiteStrategy,compileWhiteCapturePolicy,chooseWhiteCapture} from "../dist/white-strategy.js";
import {registerQueenBudget} from "../dist/black-deviation-regions.js";

const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));

function localGame(source,setup=[],markers={}) {
  const original=templates.find(t=>t.source===source),base=new Map(original.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  for(const [at,piece]of setup)if(piece===null)base.delete(at);else base.set(at,piece);
  const template={...original,pieces:[...base].map(([at,piece])=>[...at.split(",").map(Number),piece])};
  const manifest={bounds:{minX:0,minY:0,maxX:template.width-1,maxY:template.height-1},chunkSize:512,
    chunks:{"0,0":{file:"memory"}},maxComponentWidth:template.width,maxComponentHeight:template.height,lines:[],states:[],fiftyMoveRule:false,markers,
    kings:{white:template.pieces.filter(p=>p[2]==="kingsW").map(p=>p.slice(0,2)),black:template.pieces.filter(p=>p[2]==="kingsB").map(p=>p.slice(0,2))}};
  const store=new PositionStore(manifest,[template],"",{"0,0":[[0,0,0,0]]}),game=new SparseGame(store);game.turn="B";
  return {base,template,game,strategy:new WhiteStrategy(store)};
}

test("the actual Black-input reduction is stopped by its surviving displaced queen in live and offline policy",async()=>{
  const {game,template,strategy}=localGame("state_blocks/black_input_gate.txt",[["35,48","queensB"]]);
  const policy=compileWhiteCapturePolicy(template);
  for(const [from,to,guardian,original]of [
    [[35,80],[35,79],[36,78],[36,78]],
    [[37,80],[38,79],[38,78],[38,78]],
    [[36,79],[36,78],[37,77],[37,77]],
    [[35,48],[35,79],[36,78],[37,77]],
  ]) {
    assert.equal((await game.move(from,to)).ok,true);
    const reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);
    assert.deepEqual(reply.from,guardian);assert.deepEqual(reply.actorOrigin,original);
    const board=new Map(game.store.visiblePieces(game.store.manifest.bounds,game.removed,game.dynamic).pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
    const offline=chooseWhiteCapture(board,game.history.at(-1),policy,{history:game.history});
    assert.deepEqual(offline.from,guardian);assert.deepEqual(offline.actorOrigin,original);
    assert.equal((await strategy.play(game,reply)).ok,true);
  }
  assert.equal(await game.pieceAt(35,79),"queensW");
  assert.equal((await game.move([35,79],[34,79])).ok,false,"The Black queen was captured before it could enter the interior");
});

test("the actual HALT state queen continues from its captured pawn and legally takes the king",async()=>{
  const {game,strategy}=localGame("state_caps/halt_state_top.txt",[["24,16","queensW"],["25,19",null],["25,18","kingsB"]],{whiteQueenStart:[24,16]});
  assert.equal((await game.move([25,18],[25,19])).ok,true);
  let reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);
  assert.equal(reply.role,"halt-continuation");assert.deepEqual(reply.from,[24,16]);assert.deepEqual(reply.to,[25,15]);assert.equal(reply.captured,null);
  assert.equal((await strategy.play(game,reply)).ok,true);
  assert.equal((await game.move([25,19],[25,18])).ok,true);
  reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);
  assert.equal(reply.captured,"kingsB");assert.deepEqual(reply.actorOrigin,[24,16]);
  assert.equal((await strategy.play(game,reply)).ok,true);
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

function crossingGame() {
  const template=templates.find(t=>t.source==="transitions/crossing.txt");
  const origin=[127,-128],size=512,chunk="0,-1";
  const manifest={bounds:{minX:origin[0],minY:origin[1],maxX:origin[0]+template.width,maxY:origin[1]+template.height},
    chunkSize:size,chunks:{[chunk]:{file:"in-memory"}},maxComponentWidth:template.width,maxComponentHeight:template.height,
    lines:[],kings:{white:[],black:[]},markers:{},fiftyMoveRule:false};
  const store=new PositionStore(manifest,[template],"",{[chunk]:[[0,0,...origin]]});
  const game=new SparseGame(store);game.turn="B";
  return {game,strategy:new WhiteStrategy(store),point:([x,y])=>[x+origin[0],y+origin[1]]};
}

for(const [to,guardian,piece] of [
  [[22,24],[22,25],"queensW"],
])test(`crossing rook deviation to ${to} has its manuscript recapture in a translated live component`,async()=>{
  const {game,strategy,point}=crossingGame();
  assert.equal((await game.move(point([22,23]),point(to))).ok,true);
  const proposal=await strategy.propose(game);
  assert.equal(proposal.ok,true,proposal.reason);assert.deepEqual(proposal.from,point(guardian));
  assert.equal(proposal.piece,piece);assert.equal(proposal.captured,"rooksB");
  assert.equal((await strategy.play(game,proposal)).ok,true);
  assert.equal(await game.pieceAt(...point(to)),piece);
  assert.equal(game.history.length,2);
  game.undo();game.undo();
  assert.equal(await game.pieceAt(...point([22,23])),"rooksB");
  assert.equal(await game.pieceAt(...point(guardian)),piece);
});

for(const [to,stationaryPawn] of [[[23,23],[24,22]],[[21,23],[20,22]]])
test(`Crossing rook deviation to ${to} never draws the excluded pawn off ${stationaryPawn}`,async()=>{
  const {game,strategy,point}=crossingGame();
  assert.equal((await game.move(point([22,23]),point(to))).ok,true);
  const proposal=await strategy.propose(game);
  assert.equal(proposal.ok,false,"The authored exception forbids the otherwise legal pawn capture");
  assert.equal(await game.pieceAt(...point(stationaryPawn)),"pawnsW");
  assert.equal(await game.pieceAt(...point(to)),"rooksB");assert.equal(game.history.length,1);
});

test("crossing rook's harmless internal retreat is unsupported rather than an invented White move",async()=>{
  const {game,strategy,point}=crossingGame();
  assert.equal((await game.move(point([22,23]),point([22,22]))).ok,true);
  const before=game.snapshot(),proposal=await strategy.propose(game);
  assert.equal(proposal.ok,false);assert.deepEqual(game.snapshot(),before);
  assert.equal(game.history.length,1);
});

for(const artifact of ["black-deviation-audit.json","black-deviation-deep-audit.json"])
test(`every saved deviation witness in ${artifact} replays legally in the independent live move engine`,async()=>{
  const report=JSON.parse(await readFile(new URL(`../dist/data/${artifact}`,import.meta.url)));
  let replayed=0;
  for(const component of report.templates)for(const witness of component.cases) {
    const context=witness.contextId?component.contexts?.find(context=>context.id===witness.contextId):null;
    if(witness.contextId)assert.ok(context,`${component.source}: missing joined boundary context ${witness.contextId}`);
    const base=new Map((context?.pieces??component.pieces).map(([x,y,piece])=>[`${x},${y}`,piece]));
    for(const [key,piece] of witness.setup??[])if(piece===null)base.delete(key);else base.set(key,piece);
    for(const [x,y,piece] of witness.attackers??[])base.set(`${x},${y}`,piece);
    const residentQueens=[...base.values()].filter(piece=>piece==="queensB").length;
    const queenBudget=registerQueenBudget(component);
    assert.ok(residentQueens<=queenBudget,`${component.source}: resident queen budget`);
    const game=new SparseGame({manifest:{bounds:witness.bounds,kings:{white:[],black:[]}},
      staticPieceAt:async(x,y)=>base.get(`${x},${y}`)??null});
    game.turn="B";let deployed=0,stateQueenAt=witness.stateQueenOrigin??null;
    for(const move of witness.witness) {
      const label=`${component.source} / ${witness.id} / ${move.side} ${move.from} -> ${move.to}`;
      assert.equal(game.turn,move.side,label);
      if(move.kind==="wait") {
        // Explicit local abstraction, not an asserted legal chess pass.
        assert.equal(move.side,"W",label);game.turn="B";continue;
      }
      if(move.deploy) {
        assert.equal(move.side,"B",label);assert.equal(move.piece,"queensB",label);
        assert.equal(await game.pieceAt(...move.from),null,label);
        game.dynamic.set(move.from.join(","),"queensB");deployed++;
        assert.ok(residentQueens+deployed<=queenBudget,label);
      }
      assert.equal(await game.pieceAt(...move.from),move.piece,label);
      assert.equal(await game.pieceAt(...move.to),move.captured??null,label);
      const stateQueenMoved=stateQueenAt?.join()===move.from.join();
      const result=await game.move(move.from,move.to);
      assert.equal(result.ok,true,`${label}: ${result.message}`);
      if(move.side==="W"&&!move.captured) {
        assert.equal(component.source,"state_caps/halt_state_top.txt",label);
        assert.equal(move.role,"halt-continuation",label);
        assert.deepEqual(move.from,[24,16],label);assert.deepEqual(move.to,[25,15],label);
        assert.equal(stateQueenMoved,true,label);
        assert.deepEqual(move.actorOrigin,witness.stateQueenOrigin,label);
        assert.equal(base.get(witness.stateQueenOrigin.join()),"queensW",label);
      } else if(move.side==="W")assert.ok(move.captured.endsWith("B"),label);
      if(stateQueenMoved)stateQueenAt=move.to;
      else if(stateQueenAt?.join()===move.to.join())stateQueenAt=null;
    }
    if(witness.survivor)assert.ok((await game.pieceAt(...witness.survivor))?.endsWith("B"),witness.id);
    if(witness.kind==="pawn-bottom-escape"){
      assert.equal(witness.survivor[1],witness.bottomRow,witness.id);
      assert.equal(witness.bottomRow,witness.pawnOwner.minY,witness.id);
      assert.equal(await game.pieceAt(...witness.survivor),"pawnsB",witness.id);
    }
    if(/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(component.source))assert.notEqual(witness.kind,"surviving-interior-queen","Permitted pipe entries must continue");
    if(witness.terminal)assert.deepEqual(game.outcome,{result:"win",winner:witness.winner,reason:"king-capture"},
      `${component.source} / ${witness.id}: the saved terminal capture must actually finish the game`);
    replayed++;
  }
  assert.ok(replayed>0,"The report must contain actual inspectable witness sequences");
  if(artifact.includes("deep")){
    assert.equal(report.templates.length,4);
    const seeded=report.templates.flatMap(t=>t.coverage.arrangementCoverage.filter(a=>a.seedBlackTurns>0));
    assert.equal(seeded.length,2);assert.deepEqual(seeded.map(a=>a.seedBlackTurns).sort((a,b)=>a-b),[17,23]);
    assert.ok(seeded.every(a=>a.depthReached>a.seedBlackTurns&&a.continuationEdges>0),"Both formerly terminal entries receive actual continuation searches");
    const pending=report.templates.flatMap(t=>t.cases.filter(c=>c.kind==="pending-frontier"));
    assert.equal(pending.length,6);assert.ok(pending.every(c=>c.depth>=40));
    assert.ok(pending.filter(c=>c.arrangementId==="prior-interior-entry").every(c=>c.depth>=100),"Deep seeded follow-through is directly inspectable and independently replayed");
  }
});
