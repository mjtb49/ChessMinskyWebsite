import test from "node:test";
import assert from "node:assert/strict";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";

test("an approved sacrifice verifies its waits after capture, not against the live queen's ambiguous route",async()=>{
  const bounds={minX:0,minY:0,maxX:9,maxY:9};
  const pieces=[[0,0,"queensW"],[2,2,"pawnsB"],[2,1,"pawnsW"],[3,4,"pawnsB"],[8,8,"kingsB"]];
  const manifest={bounds,chunkSize:100,maxComponentWidth:10,maxComponentHeight:10,chunks:{"0,0":{file:"memory"}},
    lines:[],registerRays:{},markers:{whiteQueenStart:[0,0],registerQueens:[]},states:[],kings:{white:[],black:[[8,8]]},fiftyMoveRule:true};
  const game=new SparseGame(new PositionStore(manifest,[{source:"test",width:10,height:10,pieces}],"",{"0,0":[[0,0,0,0]]}));
  assert.equal((await game.move([0,0],[1,1])).ok,true);
  const move=(from,to,piece,captured=null)=>({from,to,piece,captured});
  const preview={nodes:[{id:0,children:[1]},
    {id:1,move:move([2,2],[1,1],"pawnsB","queensW"),children:[2]},
    {id:2,move:move([2,1],[2,2],"pawnsW"),children:[3]},
    {id:3,move:{kind:"wait"},children:[4]},
    {id:4,move:move([2,2],[2,3],"pawnsW"),children:[5]},
    {id:5,move:move([3,4],[2,3],"pawnsB","pawnsW"),children:[],endpoint:"contained"}]};
  const context={approvedPolicy:true,world:p=>p.slice(0,2),pieces,ignored:new Set(),guards:[]};
  const strategy={store:game.store,at:async()=>({captures:[{worldFrom:[2,2]}],context}),preview:()=>structuredClone(preview)};
  const opponent=new ReviewedBlackOpponent(strategy),playback={paused:true,deviation:{index:0,move:game.history[0]},sync(){}};
  opponent.nextLock=async()=>assert.fail("Do not require lock selection before accepting the queen sacrifice");
  let waits=0;
  opponent.wait=async probe=>{
    assert.equal(machineSnapshot(manifest,probe.history).positions[0],null,"Verify the waiting resource on the post-capture board");
    waits++;return {ok:true,from:[8,8],to:[8,9],reason:"A concrete enclosed-king wait"};
  };
  const before=game.snapshot(),response=await opponent.propose(game,playback);
  assert.equal(response.ok,true,response.reason);assert.equal(waits,1);assert.deepEqual(game.snapshot(),before);
  assert.deepEqual(response.from,[2,2]);assert.deepEqual(response.to,[1,1]);
  assert.equal((await opponent.play(game,response)).ok,true);
  assert.equal((await game.move([2,1],[2,2])).ok,true);
  const wait=await opponent.propose(game,playback);assert.equal(wait.ok,true,wait.reason);
  assert.equal((await opponent.play(game,wait)).ok,true);
  assert.equal((await game.move([2,2],[2,3])).ok,true);
  const capture=await opponent.propose(game,playback);assert.equal(capture.ok,true,capture.reason);
  assert.equal((await opponent.play(game,capture)).ok,true);assert.equal(game.history.at(-1).captured,"pawnsW");
});
