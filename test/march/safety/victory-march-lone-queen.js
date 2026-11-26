import assert from "node:assert/strict";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {allRegistersGone,findEscortedMove} from "../../../src/march/victory-march-escort.js";
import {chooseVictoryMarchRoute} from "../../../src/march/routes/victory-march-route.js";

async function openedWall(extra=[]) {
  const tile=(source,pieces)=>({source,width:16,height:21,pieces});
  const wall=tile("test/upper",[[4,0,"pawnsW"],[5,0,"pawnsW"],[5,1,"queensW"],
    [4,1,"queensW"],[3,2,"queensW"]]);
  const below=tile("test/lower",[[6,0,"queensW"],[6,1,"rooksW"],[6,2,"pawnsW"],[6,3,"pawnsB"]]);
  const actors=tile("test/actors",[[3,18,"queensB"],[4,15,"bishopsW"],...extra]);
  const part=[0,0,0,12], manifest={bounds:{minX:0,minY:0,maxX:16,maxY:34},lines:[],chunkSize:64,
    maxComponentHeight:21,maxComponentWidth:16,chunks:{"0,0":{file:"memory"}},markers:{registerQueens:[[3,18]]},
    overview:{components:[[0,0,12],[1,0,0]],walls:[]}};
  const game=new SparseGame(new PositionStore(manifest,[wall,below,actors],"",{"0,0":[part,[1,1,0,0],[2,2,0,0]]}));
  const march={part,ply:0,origin:[5,13]};
  for(const [from,to] of [[[5,13],[5,14]],[[3,18],[3,14]],[[4,15],[3,14]]]) {
    assert.ok((await game.move(from,to)).ok);
  }
  assert.ok(allRegistersGone(game),"the register moved before its physical capture");
  game.turn="W"; // Black waits outside the local position
  assert.ok((await game.move([5,12],[5,13])).ok);
  game.turn="W";
  const options={isCurrent:()=>true,accept:async move=>await game.pieceAt(...move.from)===move.piece
    && !move.captured?.endsWith("W") && await game.validatePattern(move.piece,move.from,move.to,move.captured)};
  const first=await chooseVictoryMarchRoute(game,march,options);
  assert.equal(first.stage,"leave-wall");
  assert.deepEqual(first.move.to,[6,11]);
  assert.ok((await game.move(first.move.from,first.move.to)).ok);
  game.turn="W";
  return {game,march,options};
}

test("the surviving wall queen can breach the next wall when Black traded the last register for her escort",async()=>{
  const {game,march,options}=await openedWall();
  const reply=await chooseVictoryMarchRoute(game,march,options);
  assert.equal(reply.stage,"breach-wall",reply.reason);
  assert.deepEqual(reply.move,{piece:"queensW",from:[6,11],to:[6,3],captured:"pawnsB"});
  assert.ok((await game.move(reply.move.from,reply.move.to)).ok);
});

test("an unescorted landing after the final register trade still cannot concede the queen to a knight",async()=>{
  const {game,march,options}=await openedWall([[8,4,"knightsB"]]);
  const attacked={from:[6,11],to:[6,3],piece:"queensW",captured:"pawnsB"};
  const reply=await chooseVictoryMarchRoute(game,march,options);
  assert.notDeepEqual(reply.move,attacked);
  assert.equal(reply.ok,false,"moving around cannot remove the knight's defense of the only target");
  assert.equal(await findEscortedMove(game,[attacked.from],[],attacked.to,options),null);
  game.store.manifest.markers.registerQueens.push([10,16]);
  assert.equal(allRegistersGone(game),false,"a missing marker has no recorded register capture");
  assert.equal(await findEscortedMove(game,[attacked.from],[],[6,10],options),null);
});
