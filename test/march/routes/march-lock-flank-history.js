import assert from "node:assert/strict";
import test from "node:test";
import {lockFlankProgress} from "../../../src/march/routes/victory-march-destination.js";
import {SparseGame,lockPlaybackMove} from "../../../src/chess/game.js";
import {preparePieceHistory} from "../../../src/chess/piece-origins.js";

const lock=[10,20],game=()=>({history:[],store:{manifest:{markers:{whiteQueenStart:[5,5]}}}});
const move=(piece,from,to,captured=null)=>({piece,from,to,captured});

test("a clock lock follows its original pawn through replacement, capture and Undo",()=>{
  const g=game();
  g.history.push(move("pawnsB",[13,24],[13,23]),move("queensW",[10,25],[10,24]),move("pawnsB",[13,25],[13,24]));
  const subject=()=>lockFlankProgress(g,lock,0);
  assert.deepEqual(subject().pawns,[[13,23],[15,24]]);
  g.history.push(move("queensW",[10,24],[13,24],"pawnsB"));
  assert.equal(subject().capture,-1,"the replacement is foreign to the lock");
  g.history.push(move("kingsB",[1,0],[0,0]),move("queensW",[13,24],[13,23],"pawnsB"));
  assert.equal(subject().contact,5);
  g.history.pop();assert.equal(subject().contact,-1);
  assert.deepEqual(subject().pawns,[[13,23],[15,24]]);
});

test("a long recorded approach tracks quiet flank moves both before and after a history checkpoint",()=>{
  for(const advance of [5,2051]){
    const g=new SparseGame(game().store);
    g.compactUndo=true;
    const play=(piece,from,to,captured)=>{
      assert.ok(g.recordedMove(from,to,piece,captured).ok);
      lockPlaybackMove(g.history.at(-1));
    };
    let king=1;
    for(let i=0;i<2200;i++){
      if(i===advance)play("pawnsB",[13,24],[13,23]);
      else if(i%2){play("kingsB",[king,0],[1-king,0]);king=1-king;}
      else if(i%4)play("queensW",[6,5],[5,5]);
      else play("queensW",[5,5],[6,5]);
    }
    const first=g.history.length;
    play("queensW",[13,17],[13,23],"pawnsB");
    const lookup=preparePieceHistory(g.history);
    const prefix=lookup.quietPrefix([5,5],lookup.firstTouchBlock([[13,24]]));
    assert.equal(prefix?.length??0,advance<2048?0:2048);
    const indexed=lockFlankProgress(g,lock,first,lookup);
    assert.equal(indexed.contact,first);
    assert.deepEqual(indexed.pawns,[null,[15,24]]);
    assert.deepEqual(indexed,lockFlankProgress({store:g.store,history:g.history},lock,first));
  }
});

test("only a marching queen physically crossing below the lock starts the final approach",()=>{
  const g=game();
  g.history.push(move("queensW",[5,5],[14,14]),move("kingsB",[1,0],[0,0]),move("queensW",[14,14],[14,29]),
    move("kingsB",[0,0],[1,0]),move("queensW",[14,29],[14,17]));
  assert.equal(lockFlankProgress(g,lock,0).contact,-1,"the original state queen made that journey");
  g.history.push(move("kingsB",[1,0],[0,0]),move("queensW",[14,42],[14,18]));
  assert.equal(lockFlankProgress(g,lock,0).contact,6);
  assert.equal(lockFlankProgress(g,lock,7).contact,-1,"before a different activation");
});
