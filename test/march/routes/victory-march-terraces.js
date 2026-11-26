import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {roofOverInterior} from "../../../src/march/victory-march-interiors.js";
import {marchSideFaces} from "../../../src/march/routes/victory-march-edge.js";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {marchMoveAllowed} from "../../../src/march/victory-march.js";
import {activateMarchWall,chooseMarchHole,chooseVictoryMarchRoute,marchTravellingSquares} from "../../../src/march/routes/victory-march-route.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
const bottom=templates.find(t=>t.source==="state_caps/jzdec_state_bottom.txt");

// Conditional geometric probe. Two queens have arrived above the genuine
// JZDEC bottom, which is where the tested wall assault starts. Black waits
// outside the crop. A surviving register keeps all escort rules enabled.
async function arrivingPair(file,rank=73,template=bottom,arrivalRank=79,receiver=null) {
  const part=[0,0,0,0], stateQueen=[file,arrivalRank], escort=[file,arrivalRank+1], register=[351,79];
  const exterior={source:"test/visitors",width:352,height:82,pieces:[
    [...stateQueen,"queensW"],[...escort,"queensW"],[...register,"queensB"],[5,79,"knightsW"],
  ]};
  const manifest={bounds:{minX:0,maxX:351,minY:0,maxY:81},markers:{whiteQueenStart:stateQueen,registerQueens:[register]},
    chunkSize:512,maxComponentWidth:352,maxComponentHeight:82,chunks:{"0,0":{file:"memory"}},
    lines:[],states:[],kings:{black:[]},overview:{components:[[0,0,0]],walls:[]}};
  const tiles=[template,exterior],placements=[part,[1,1,0,0]];
  if(receiver){
    tiles.push({source:"test/receiving-wall",width:1,height:4,
      pieces:[[0,0,"queensW"],[0,1,"rooksW"],[0,2,"pawnsW"],[0,3,"pawnsB"]]});
    manifest.overview.components.push([2,...receiver]);placements.push([2,2,...receiver]);
  }
  const store=new PositionStore(manifest,tiles,"",{"0,0":placements});
  const game=new SparseGame(store), rules=await new WhiteStrategy(store).worldInvariants();
  const options={isCurrent:()=>true,accept:async(move,context)=>marchMoveAllowed(game,move,await victoryMarchState(game),{...context,invariants:rules})};
  async function play(move) {
    const actual=await game.move(move.from,move.to);
    assert.ok(actual.ok,actual.message);
    game.turn="W"; // abstract Black wait, no change to physical occupancy
  }
  const stages=[];
  let visitors=[stateQueen,escort];
  for(let i=0;i<15;i++) {
    const choice=await activateMarchWall(game,part,[file,rank],visitors,options);
    if(!choice){assert.equal(i,0,"A wall handoff stopped after opening the face");break;}
    assert.ok(choice.ok);
    stages.push(choice.stage);
    await play(choice.move);
    visitors=visitors.map(at=>at.join()===choice.move.from.join()?choice.move.to:at);
    if(choice.stage==="activate-wall")break;
  }
  return {game,options,play,stages};
}

for(const [source,x,y] of [["jzdec",119,35],["jzdec",189,73],["black_input",51,29]]){
  test(`${source} requires a scoped gate route for an arrival directly above the room at ${x},${y}`,async()=>{
    const t=templates.find(tile=>tile.source===`state_caps/${source}_state_bottom.txt`);
    const {game,stages}=await arrivingPair(x,y,t,y+3);
    assert.equal(roofOverInterior(t,x,y),true);
    assert.deepEqual(stages,[]);
    assert.equal(await victoryMarchState(game),null);
  });
}

test("the JZDEC corner pawn uncovers a sideways escorted exit toward a receiving wall",async()=>{
  const {game,stages,options,play}=await arrivingPair(117,51,bottom,56,[119,40]);
  assert.deepEqual(marchSideFaces(bottom).get("117,51"),{x:117,y:51,row:48,d:1});
  assert.deepEqual(stages,["breach-wall","clear-pawn-file","open-side-wall","open-side-wall","open-side-wall","activate-wall"]);
  const activation=await victoryMarchState(game);
  assert.deepEqual(activation.origin,[116,48]);
  assert.deepEqual(game.history.at(-1).to,[118,48]);
  let projectedExit=false;
  const vetoed=await chooseVictoryMarchRoute(game,activation,{...options,acceptOn:async board=>{
    assert.notEqual(board,game);
    if(await board.pieceAt(117,48)==="queensW")projectedExit=true;
    return false;
  }});
  assert.ok(projectedExit);
  assert.notEqual(vetoed.stage,"leave-side-wall");
  assert.equal(await game.pieceAt(117,48),null);
  const escort=await chooseVictoryMarchRoute(game,activation,options);
  assert.equal(escort.stage,"leave-side-wall");
  await play(escort.move);
  assert.equal(marchTravellingSquares(game,activation).length,2);
  assert.ok(["escort-wall","breach-wall"].includes((await chooseVictoryMarchRoute(game,activation,options)).stage));
});

test("a thin JZDEC receiving wall opens directly onto the machine exterior",async()=>{
  const {game,options,play,stages}=await arrivingPair(153,9,bottom,14);
  assert.equal(stages.at(-1),"activate-wall");
  const activation=await victoryMarchState(game);
  for(let white=1;white<=41;white++){
    const next=await chooseVictoryMarchRoute(game,activation,options);
    assert.ok(next.ok,next.reason);
    await play(next.move);
    if(next.stage==="open-wall"){
      assert.equal(next.move.from[1],1);
      return;
    }
  }
  assert.fail("No exterior opening within the vacancy budget");
});


test("forty moves may prepare a thin wall vacancy, and a forty-first shuffle is unavailable",async()=>{
  const {game,options,play}=await arrivingPair(153,9,bottom,14);
  const march=await victoryMarchState(game),target=[153,1];
  for(let i=0;i<36;i++)await play({from:i%2?[6,81]:[5,79],to:i%2?[5,79]:[6,81]});
  for(let i=36;i<40;i++){
    const shuffle=await chooseMarchHole(game,march,target,options);
    assert.equal(shuffle?.stage,"shift-vacancy");
    await play(shuffle.move);
  }
  assert.equal(await chooseMarchHole(game,march,[154,1],options),null);
  const prepared=await chooseMarchHole(game,march,target,options);
  assert.equal(prepared?.stage,"open-wall");
  await play(prepared.move);
  for(let q=0;q<2;q++){
    const exit=await chooseVictoryMarchRoute(game,march,options);
    assert.equal(exit.stage,"leave-wall");
    await play(exit.move);
  }
  assert.equal(marchTravellingSquares(game,march).length,2);
});
