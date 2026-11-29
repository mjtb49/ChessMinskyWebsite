import test from "node:test";
import assert from "node:assert/strict";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";
import {proposeBlackTerminal,canWaitWithRegister} from "../../../src/strategy/black/terminal.js";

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

test("an unindexed enclosure supplies the same draw and king shuttles as the published index",async()=>{
  const {game,opponent}=fixture([[17,3,"kingsW"],[5,5,"bishopsB"]]);
  delete game.store.manifest.kings;
  delete game.store.manifest.bounds;
  game.turn="W";game.halfmoves=98;
  assert.ok((await game.move([17,3],[17,4])).ok);
  assert.equal(await opponent.harmlessWhiteMove(game),true);
  assert.equal(await canWaitWithRegister(game),false);
  opponent.nextLock=async()=>({from:[4,4],to:[5,5]});
  assert.deepEqual((await opponent.wait(game,null)).from,[8,8]);
  const terminal=await proposeBlackTerminal(game);
  assert.deepEqual(terminal,await opponent.propose(game,null));
  assert.deepEqual([terminal.from,terminal.to],[[8,8],[8,9]]);
  assert.ok((await opponent.play(game,terminal)).ok);
  assert.equal(game.outcome.reason,"fifty-move");
});

test("a sparsely added or removed original Black king cannot authorize a register wait",async()=>{
  const {game}=fixture();
  game.store.manifest.markers={registerQueens:[[1,1]]};
  game.store.manifest.registerRays={};
  game.store.manifest.kings.black=[];
  game.dynamic.set("4,4","kingsB");
  assert.equal(await canWaitWithRegister(game),false);
  game.dynamic.delete("4,4");
  assert.equal(await canWaitWithRegister(game),true);
  delete game.store.manifest.kings;
  game.removed.add("8,8");
  assert.equal(await canWaitWithRegister(game),false);
});

test("a king outside its original waiting cell cannot claim a terminal shuttle on reentry",async()=>{
  const {game,opponent}=fixture();
  game.halfmoves=0;
  assert.ok((await game.move([8,8],[8,9])).ok);
  game.turn="B";
  assert.ok((await game.move([8,9],[8,10])).ok);
  game.turn="B";game.halfmoves=99;
  assert.equal(await opponent.immediateFiftyMoveDraw(game),null);
});
