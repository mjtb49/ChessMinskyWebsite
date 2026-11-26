import test from "node:test";
import assert from "node:assert/strict";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";

function fixture(extra=[],enabled=true) {
  const pieces=[[8,8,"kingsB"],...extra],chunks={},metadata={};
  const templates=pieces.map(([,,piece])=>({width:1,height:1,pieces:[[0,0,piece]]}));
  pieces.forEach(([x,y],i)=>{const key=`${Math.floor(x/64)},${Math.floor(y/64)}`;
    (chunks[key]??=[]).push([i,i,x,y]);metadata[key]={};});
  const manifest={chunkSize:64,maxComponentWidth:1,maxComponentHeight:1,chunks:metadata,lines:[],
    fiftyMoveRule:enabled,kings:{white:pieces.filter(p=>p[2]==="kingsW").map(p=>p.slice(0,2)),black:[[8,8]]},
    bounds:{minX:-100,maxX:100,minY:-100,maxY:100}};
  const game=new SparseGame(new PositionStore(manifest,templates,"",chunks));
  game.turn="B";game.halfmoves=99;
  return {game,opponent:new ReviewedBlackOpponent({store:game.store})};
}

test("a verified terminal wait precedes main-line moves, input, sacrifice and defense policies",async()=>{
  const {game,opponent}=fixture();
  const response=await opponent.propose(game,{prepare(){throw Error("Do not consult nonterminal policy");}});
  assert.equal(response.ok,true);assert.match(response.reason,/draw immediately/);
  assert.deepEqual(response.from,[8,8]);assert.deepEqual(response.to,[8,9]);
  assert.equal(game.history.length,0);assert.equal(game.halfmoves,99);assert.equal(game.outcome,null);
  assert.equal((await opponent.play(game,response)).ok,true);
  assert.deepEqual(game.outcome,{result:"draw",reason:"fifty-move"});assert.equal(game.halfmoves,100);
  game.undo();assert.equal(game.halfmoves,99);assert.equal(game.outcome,null);
  assert.equal((await opponent.play(game,response)).ok,false);
});

test("disabled clocks and subthreshold clocks keep the recorded response",async()=>{
  for(const [enabled,halfmoves] of [[true,98],[false,99],[undefined,99]]) {
    const {game,opponent}=fixture([[2,2,"pawnsB"]]);
    game.store.manifest.fiftyMoveRule=enabled;game.halfmoves=halfmoves;
    const response=await opponent.propose(game,{prepare(){},sync(){},paused:false,complete:false,
      choices:[{piece:"pawnsB",from:[2,2],to:[2,1],edge:{text:"Recorded pawn move"}}]});
    assert.equal(response.reason,"Recorded pawn move");
    assert.equal((await opponent.play(game,response)).ok,true);assert.equal(game.halfmoves,0);
    assert.equal(game.outcome,null);
  }
});

test("waiting never captures a blocker and does not invent a free king move",async()=>{
  const {game,opponent}=fixture([[8,9,"pawnsW"]]);
  assert.deepEqual((await opponent.immediateFiftyMoveDraw(game)).to,[8,7]);
  const blocked=fixture([[8,9,"pawnsW"],[8,7,"pawnsB"]]);
  assert.equal(await blocked.opponent.immediateFiftyMoveDraw(blocked.game),null);
});

test("a tracked king waits back inside its enclosure; cancelled and terminal checks return nothing",async()=>{
  const {game,opponent}=fixture();game.halfmoves=97;
  assert.equal((await game.move([8,8],[8,9])).ok,true);
  game.turn="B";game.halfmoves=99;
  assert.deepEqual((await opponent.immediateFiftyMoveDraw(game)).to,[8,8]);
  assert.equal(await opponent.immediateFiftyMoveDraw(game,()=>false),null);
  game.turn="W";assert.equal(await opponent.immediateFiftyMoveDraw(game),null);
  game.turn="B";game.outcome={result:"draw",reason:"fifty-move"};
  assert.equal(await opponent.immediateFiftyMoveDraw(game),null);
});

test("an immediate king capture still takes priority over a draw",async()=>{
  const {game,opponent}=fixture([[9,8,"kingsW"]]);
  const response=await opponent.propose(game,null);assert.deepEqual(response.to,[9,8]);
  assert.equal((await opponent.play(game,response)).ok,true);
  assert.deepEqual(game.outcome,{result:"win",winner:"B",reason:"king-capture"});
});
