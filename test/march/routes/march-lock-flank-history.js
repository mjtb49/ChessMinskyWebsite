import assert from "node:assert/strict";
import test from "node:test";
import {lockFlankProgress} from "../../../src/march/routes/victory-march-destination.js";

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

test("only a marching queen physically crossing below the lock starts the final approach",()=>{
  const g=game();
  g.history.push(move("queensW",[5,5],[14,14]),move("kingsB",[1,0],[0,0]),move("queensW",[14,14],[14,29]),
    move("kingsB",[0,0],[1,0]),move("queensW",[14,29],[14,17]));
  assert.equal(lockFlankProgress(g,lock,0).contact,-1,"the original state queen made that journey");
  g.history.push(move("kingsB",[1,0],[0,0]),move("queensW",[14,42],[14,18]));
  assert.equal(lockFlankProgress(g,lock,0).contact,6);
  assert.equal(lockFlankProgress(g,lock,7).contact,-1,"before a different activation");
});
