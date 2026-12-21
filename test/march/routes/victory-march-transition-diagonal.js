import assert from "node:assert/strict";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {originalMarchSquare} from "../../../src/march/victory-march-state.js";
import {transitionInterior} from "../../../src/march/victory-march.js";
import {continueDiagonalGate,resumeTransitionDiagonal} from "../../../src/march/routes/victory-march-transition-wall.js";
import {presetStore} from "../../helpers/march-replay.js";

test("the two actual Simulator crossing diagonals reach their own exit and use its physical pawn release",async()=>{
  const store=await presetStore("game-simulator");
  const id=store.templates.findIndex(t=>t.source==="transitions/crossing.txt"),march={part:[null,id,35068,33381],ply:0};
  const lanes=[
    {from:[35090,33403],bottom:[1790,103],upper:[1791,104],pawn:[1791,103],aside:[1792,103]},
    {from:[35088,33405],bottom:[68390,103],upper:[68389,104],pawn:[68389,103],aside:[68388,103]},
  ];
  for(const {from,bottom,upper,pawn,aside} of lanes)for(const blocked of [false,true]){
    const game=new SparseGame(store);
    game.dynamic.set(from.join(),"queensW");
    if(blocked)game.dynamic.set(bottom.join(),"pawnsW");
    game.history.push({from:[25,18],to:[25,19],piece:"kingsB",captured:null});
    const active={actors:[from],owns:p=>originalMarchSquare(game,p,"queensW")?.join()===from.join()};
    const context={acceptOn:()=>true,isCurrent:()=>true,invariants:{staticCaptureRestriction:()=>false},inside:transitionInterior};
    const run=await resumeTransitionDiagonal(game,march,active,{halt:bottom},context);
    assert.deepEqual(run.move.to,blocked?upper:bottom);
    assert.equal((await game.move(from,run.move.to)).ok,true);
    active.actors=[run.move.to];
    game.history.push({virtual:true});
    // The same safety check covers the live capture and every projected
    // clearance. Rejecting either must rule out the proposed entry.
    for(const live of [true,false]){
      let denied=false;
      const acceptOn=board=>{
        if((game===board)!==live)return true;
        denied=true;
        return false;
      };
      assert.equal(await continueDiagonalGate(game,march,active,{halt:bottom},{...context,acceptOn}),null);
      assert.ok(denied);
    }
    const release=()=>continueDiagonalGate(game,march,active,{halt:bottom},context);
    const take=await release();
    assert.deepEqual(take.move,{from:run.move.to,to:pawn,piece:"queensW",captured:"pawnsB"});
    // A real Black reply can change the next prescribed position.
    game.turn="W";assert.ok((await game.move(take.move.from,pawn)).ok);active.actors=[pawn];
    assert.deepEqual((await release()).move.to,aside);
    game.dynamic.set(aside.join(),"knightsB");
    assert.equal(await release(),null);
  }
  // Both diagonals meet at the center. A physical obstruction partway down
  // the preferred lane prevents the flight even when its exit is open.
  const game=new SparseGame(store),from=[35090,33403];
  game.dynamic.set(from.join(),"queensW");
  game.dynamic.set([from[0]-15000,from[1]-15000].join(),"pawnsW");
  const active={actors:[from],owns:p=>p.join()===from.join()};
  const context={acceptOn:()=>true,isCurrent:()=>true,invariants:{staticCaptureRestriction:()=>false},inside:transitionInterior};
  const diverted=await resumeTransitionDiagonal(game,march,active,{halt:lanes[0].bottom},context);
  assert.deepEqual(diverted.move.to,lanes[1].bottom);
});
