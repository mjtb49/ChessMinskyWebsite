import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {SparseGame} from "../dist/game.js";
import {PositionStore} from "../dist/position-store.js";
import {WhiteStrategy} from "../dist/white-strategy.js";
import {marchMoveAllowed} from "../dist/victory-march.js";
import {activateMarchWall,chooseMarchHole,chooseVictoryMarchRoute,marchTravellingSquares} from "../dist/victory-march-route.js";
import {victoryMarchState} from "../dist/victory-march-state.js";

const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
const bottom=templates.find(t=>t.source==="state_caps/jzdec_state_bottom.txt");

// Conditional geometric probe. Two queens have arrived above the genuine
// JZDEC bottom, which is where the tested wall assault starts. Black waits
// outside the crop. A surviving register keeps all escort rules enabled.
async function arrivingPair(file,rank=73,template=bottom,arrivalRank=79) {
  const part=[0,0,0,0], stateQueen=[file,arrivalRank], escort=[file,arrivalRank+1], register=[351,79];
  const exterior={source:"test/visitors",width:352,height:82,pieces:[
    [...stateQueen,"queensW"],[...escort,"queensW"],[...register,"queensB"],[5,79,"knightsW"],
  ]};
  const manifest={bounds:{minX:0,maxX:351,minY:0,maxY:81},markers:{whiteQueenStart:stateQueen,registerQueens:[register]},
    chunkSize:512,maxComponentWidth:352,maxComponentHeight:82,chunks:{"0,0":{file:"memory"}},
    lines:[],states:[],kings:{black:[]},overview:{components:[[0,0,0]],walls:[]}};
  const store=new PositionStore(manifest,[template,exterior],"",{"0,0":[part,[1,1,0,0]]});
  const game=new SparseGame(store), rules=await new WhiteStrategy(store).worldInvariants();
  const options={isCurrent:()=>true,accept:async(move,context)=>marchMoveAllowed(game,move,await victoryMarchState(game),{...context,invariants:rules})};
  async function play(move) {
    const actual=await game.move(move.from,move.to);
    assert.ok(actual.ok,actual.message);
    game.turn="W"; // abstract Black wait, no change to physical occupancy
  }
  let visitors=[stateQueen,escort];
  for(let i=0;i<5;i++) {
    const choice=await activateMarchWall(game,part,[file,rank],visitors,options);
    assert.ok(choice?.ok);
    await play(choice.move);
    visitors=visitors.map(at=>at.join()===choice.move.from.join()?choice.move.to:at);
  }
  assert.deepEqual((await victoryMarchState(game)).origin,[file,rank-3]);
  return {game,options,play};
}

for(const [source,file,rank,receiver] of [
  ["jzdec",119,35,139],
  ["black_input",51,29,59],
]) {
  test(`${source} bottom opens the side of the compact gate with an accessible receiving pawn`,async()=>{
    const template=templates.find(t=>t.source===`state_caps/${source}_state_bottom.txt`);
    const {game,options,play}=await arrivingPair(file,rank,template,rank+1);
    const holes=[],breaches=[];
    for(let i=0;i<60 && holes.at(-1)?.[1]!==1;i++) {
      const march=await victoryMarchState(game), choice=await chooseVictoryMarchRoute(game,march,options);
      assert.ok(choice.ok,choice.reason);
      if(choice.stage==="open-wall") {
        holes.push(choice.move.from);
        assert.ok(game.history.length-march.ply-1<=40);
      }
      if(choice.move.captured==="pawnsB")breaches.push(choice.move.to);
      await play(choice.move);
    }
    assert.deepEqual(holes.map(p=>p[1]),[17,1]);
    assert.deepEqual(breaches,[[receiver,11]]);
  });
}

for(const [file,expectedRanks] of [[179,[49,1]],[189,[65,49,1]]]) {
  test(`JZDEC bottom reactivates the lower wall after descending from file ${file}`,async()=>{
    const {game,options,play}=await arrivingPair(file);
    const openings=[],activations=[];
    for(let i=0;i<60 && openings.at(-1)!==1;i++) {
      const march=await victoryMarchState(game);
      const choice=await chooseVictoryMarchRoute(game,march,options);
      assert.ok(choice.ok,choice.reason);
      if(choice.stage==="open-wall"){
        openings.push(choice.move.from[1]);
        assert.ok(game.history.length-march.ply-1<=40);
        activations.push(march.ply);
      }
      await play(choice.move);
    }
    assert.deepEqual(openings,expectedRanks);
    assert.equal(new Set(activations).size,openings.length);
  });
}

test("at forty intervening White moves the prepared upper face remains usable with a guarded pair",async()=>{
  const {game,options,play}=await arrivingPair(189);
  const activation=await victoryMarchState(game);
  for(let i=0;i<40;i++){
    const from=i%2?[6,81]:[5,79], to=i%2?[5,79]:[6,81];
    await play({from,to});
  }
  assert.equal(await chooseMarchHole(game,activation,[189,65],options),null);
  for(const stage of ["leave-upper-wall","clear-upper-exit","leave-upper-wall"]) {
    const result=await chooseVictoryMarchRoute(game,activation,options);
    assert.ok(result.ok,result.reason);
    assert.equal(result.stage,stage);
    await play(result.move);
  }
  const travellers=marchTravellingSquares(game,activation);
  assert.equal(travellers.length,2);
  assert.ok(await game.validatePattern("queensW",travellers[0],travellers[1],"queensB"));
});
