import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PositionStore} from "../dist/position-store.js";
import {SparseGame} from "../dist/game.js";
import {WhiteStrategy} from "../dist/white-strategy.js";
import {BlackDeviationSession} from "../dist/black-deviation-session.js";

const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
const base=templates.find(t=>t.source==="state_blocks/black_input_gate.txt");
const template={...base,pieces:[...base.pieces,[13,48,"queensW"],[35,48,"queensB"]],stateQueenOrigins:[[13,48]]};

async function liveFixture(){
  const offset=[100,200],shift=p=>p.map((n,i)=>n+offset[i]);
  const manifest={bounds:{minX:100,maxX:144,minY:200,maxY:317},chunkSize:512,
    chunks:{"0,0":{file:"memory"}},maxComponentWidth:45,maxComponentHeight:118,lines:[],states:[],kings:{white:[],black:[]},
    markers:{whiteQueenStart:shift([13,48])},fiftyMoveRule:false};
  const store=new PositionStore(manifest,[template],"",{"0,0":[[0,0,...offset]]}),game=new SparseGame(store);
  game.turn="B";
  for(const[from,to]of[[[17,48],[15,46]],[[13,48],[27,48]],[[35,48],[31,44]]])
    assert.equal((await game.move(shift(from),shift(to))).ok,true);
  return {game,store,shift,strategy:new WhiteStrategy(store)};
}

test("translated live BLACK input takes a route-blocking queen before an active release exists",async()=>{
  const {game,shift,strategy}=await liveFixture();
  const guardian=await strategy.proposeCapture(game);
  assert.equal(guardian.ok,true,guardian.reason);assert.deepEqual(guardian.from,shift([30,43]));
  const reply=await strategy.propose(game);
  assert.equal(reply.ok,true,reply.reason);assert.equal(reply.piece,"queensW");
  assert.deepEqual(reply.from,shift([27,48]));assert.deepEqual(reply.to,shift([31,44]));
  assert.equal(reply.endpoint,false);assert.equal((await strategy.play(game,reply)).ok,true);
  assert.equal(await game.pieceAt(...shift([30,43])),"pawnsW");
  assert.equal((await game.move(shift([15,46]),shift([17,48]))).ok,true);
  const next=await strategy.propose(game);assert.equal(next.ok,true,next.reason);
  assert.deepEqual(next.from,shift([31,44]));assert.deepEqual(next.to,shift([31,33]));
});

test("live BLACK-input route admission retains the guardian if planning supplies no alternative",async()=>{
  const {game,shift,strategy}=await liveFixture();let requests=0;
  strategy.continuation={async propose(_game,{guardianCapture}){requests++;assert.deepEqual(guardianCapture.from,shift([30,43]));return {ok:false,reason:"No supplied candidate."};}};
  const reply=await strategy.propose(game);assert.equal(requests,1);assert.equal(reply.ok,true,reply.reason);
  assert.equal(reply.piece,"pawnsW");assert.deepEqual(reply.to,shift([31,44]));
});

test("sandbox admits the same route capture before any release and preserves its pawn",()=>{
  const session=new BlackDeviationSession({template,stateQueen:[13,48],queenStops:[[13,48]],queenBudget:1});
  const first=session.play([17,48],[15,46]);assert.equal(first.ok,true,first.message);
  assert.deepEqual(first.turn.white.from,[13,48]);assert.deepEqual(first.turn.white.to,[27,48]);
  assert.equal(first.turn.white.release,undefined);
  const request=session.queenReleaseRequest([35,48],[31,44]);assert.ok(request);
  assert.deepEqual(request.options.guardianCapture.from,[30,43]);
  const result=session.play([35,48],[31,44]);assert.equal(result.ok,true,result.message);
  assert.deepEqual(result.turn.white.from,[27,48]);assert.deepEqual(result.turn.white.to,[31,44]);
  assert.equal(session.board.get("30,43"),"pawnsW");assert.equal(session.releaseStopped,false);
  assert.equal(session.releaseComplete,false);session.undo();session.redo();assert.deepEqual(session.stateQueenPosition,[31,44]);
});
