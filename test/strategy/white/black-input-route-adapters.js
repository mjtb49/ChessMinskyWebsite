import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {BlackDeviationSession} from "../../../src/review/deviations/black-deviation-session.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
const base=templates.find(t=>t.source==="state_blocks/black_input_gate.txt");
// Experimental queens belong to the supplied position, not to the original
// component geometry from which exposed squares are designated.
const template={...base,stateQueenOrigins:[[13,48]]};

async function liveFixture(){
  const offset=[100,200],shift=p=>p.map((n,i)=>n+offset[i]);
  const manifest={bounds:{minX:100,maxX:144,minY:200,maxY:317},chunkSize:512,
    chunks:{"0,0":{file:"memory"}},maxComponentWidth:45,maxComponentHeight:118,lines:[],states:[],kings:{white:[],black:[]},
    markers:{whiteQueenStart:shift([13,48]),registerQueens:[shift([35,48])]},fiftyMoveRule:false};
  const store=new PositionStore(manifest,[template],"",{"0,0":[[0,0,...offset]]}),game=new SparseGame(store);
  game.dynamic.set(shift([13,48]).join(","),"queensW");game.dynamic.set(shift([35,48]).join(","),"queensB");
  game.turn="B";
  for(const[from,to]of[[[17,48],[15,46]],[[13,48],[27,48]],[[35,48],[31,44]]])
    assert.equal((await game.move(shift(from),shift(to))).ok,true);
  return {game,store,shift,strategy:new WhiteStrategy(store)};
}

test("translated live BLACK input immediately captures an exposed register queen with its designated pawn",async()=>{
  const {game,shift,strategy}=await liveFixture();
  const guardian=await strategy.proposeCapture(game);
  assert.equal(guardian.ok,true,guardian.reason);assert.deepEqual(guardian.from,shift([30,43]));
  const reply=await strategy.propose(game);
  assert.equal(reply.ok,true,reply.reason);assert.equal(reply.piece,"pawnsW");assert.equal(reply.exposedQueenPriority,true);
  assert.deepEqual(reply.from,shift([30,43]));assert.deepEqual(reply.to,shift([31,44]));assert.equal(reply.captured,"queensB");
  assert.equal(reply.endpoint,false);assert.equal((await strategy.play(game,reply)).ok,true);
  assert.equal(await game.pieceAt(...shift([30,43])),null);assert.equal(await game.pieceAt(...shift([31,44])),"pawnsW");
  assert.equal(await game.pieceAt(...shift([27,48])),"queensW","Exposed-square priority preserves the state queen's current position");
});

test("live BLACK-input exposed capture bypasses the route planner even before an active release",async()=>{
  const {game,shift,strategy}=await liveFixture();let requests=0;
  strategy.continuation={async propose(){requests++;throw new Error("An exposed register queen must be captured before release planning");}};
  const reply=await strategy.propose(game);assert.equal(requests,0);assert.equal(reply.ok,true,reply.reason);assert.equal(reply.exposedQueenPriority,true);
  assert.equal(reply.piece,"pawnsW");assert.deepEqual(reply.to,shift([31,44]));
});

test("sandbox immediately uses the same exposed defender without requesting a release plan",()=>{
  const session=new BlackDeviationSession({template,stateQueen:[13,48],queenStops:[[13,48]],queenBudget:1,
    arrangement:{id:"conditional-register",setup:[["35,48","queensB"]]}});
  const first=session.play([17,48],[15,46]);assert.equal(first.ok,true,first.message);
  assert.deepEqual(first.turn.white.from,[13,48]);assert.deepEqual(first.turn.white.to,[27,48]);
  assert.equal(first.turn.white.release,undefined);
  assert.equal(session.queenReleaseRequest([35,48],[31,44]),null,"The exposed capture does not invoke the continuation planner");
  const result=session.play([35,48],[31,44]);assert.equal(result.ok,true,result.message);
  assert.deepEqual(result.turn.white.from,[30,43]);assert.deepEqual(result.turn.white.to,[31,44]);assert.equal(result.turn.white.exposedQueenPriority,true);
  assert.equal(session.board.has("30,43"),false);assert.equal(session.board.get("31,44"),"pawnsW");assert.equal(session.releaseStopped,false);
  assert.equal(session.releaseComplete,false);assert.deepEqual(session.stateQueenPosition,[27,48]);
  session.undo();assert.equal(session.board.get("30,43"),"pawnsW");assert.equal(session.board.get("35,48"),"queensB");
  session.redo();assert.deepEqual(session.stateQueenPosition,[27,48]);assert.equal(session.board.get("31,44"),"pawnsW");
});
