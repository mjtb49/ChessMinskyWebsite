import test from "node:test";
import assert from "node:assert/strict";
import {SparseGame} from "../../../src/chess/game.js";
import {horizontalWallDescent,marchPipeBarrier,usesForbiddenMarchPipe} from "../../../src/march/routes/victory-march-route.js";
import {presetStore} from "../../helpers/march-replay.js";

test("the Universal staging search checks actual bends without tracing every remote edge",async t=>{
  const store=await presetStore("universal"),game=new SparseGame(store);
  const id=store.templates.findIndex(tile=>tile.source==="misc/jzdec_state_middle.txt");
  const march={part:[null,id,45100,-177727],origin:[45162,-177708]},hole=[45143,-177709];
  const query=store.firstOccupiedOnRay.bind(store);
  let queries=0;
  t.mock.method(store,"firstOccupiedOnRay",(...args)=>{
    assert.ok(++queries<200,"tracing unrelated staging ranks");
    return query(...args);
  });
  async function check(gate,x,y,rank){
    const search=horizontalWallDescent(game,march);
    const {value}=await search.approaches(hole,true,()=>true,gate).next();
    assert.deepEqual(value?.to,[x,y]);
    assert.deepEqual(value.launch,[45142,-177710]);
    assert.deepEqual(value.preparation,[45142,rank]);
    assert.deepEqual(value.bend,[x,rank]);
  }
  await check(false,45129,-289290,-177727);
  await check(true,45131,-289306,-177727);
  // A placement on the bend blocks every higher turn on this file.
  game.dynamic.set("45129,-177727","queensB");
  await check(false,45129,-289290,-177772);
  game.dynamic.clear();
  await check(false,45129,-289290,-177727);
});

test("staging keeps turns beyond pipe ends and through genuine component openings",async()=>{
  for(const dx of [-1,1])for(const dy of [-1,0]){
    const x=dx*11,from=0,distance=11;
    const templates=[
      {source:"state_blocks/gate.txt",width:4,height:12},
      {source:"misc/pipe_r_leak.txt",width:30,height:9},
      {source:"single_pieces/pawn.txt",width:1,height:1}
    ];
    // Both signs of rank and a real opening across a chunk join. A crossing
    // channel and an individual piece do not mask the vertical pipe.
    const store={manifest:{chunkSize:16,lines:[[0,x,-52,0,1,104,0,0,"pipe"]]},templates,
      componentsFor:async()=>[[null,0,x-1,-3],[null,1,x-19,13],[null,2,x,-29]]};
    const ranks=Array.from({length:161},(_,i)=>80-i);
    const {reach,outside}=await marchPipeBarrier(store,from,dx,dy,100,ranks);
    assert.equal(reach,distance-1);
    const open=[];
    for(const y of ranks){
      const to=[dx*20,y+dy*20];
      if(!await usesForbiddenMarchPipe({store},[from,y],to))open.push(y);
    }
    assert.deepEqual(outside.sort((a,b)=>b-a),open);
  }
});
