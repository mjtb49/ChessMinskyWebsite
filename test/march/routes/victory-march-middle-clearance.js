import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {SparseGame} from "../../../src/chess/game.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {publishedFourStateBoard} from "../../../tools/march/probes/probe-four-state-interiors.js";

for(const resumed of [false,true])test(resumed
  ?"the protected pair can resume after a visitor has already pinned it to the middle-wall rank"
  :"two middle-wall escorts descend after the earlier visitor parks under an independent queen",async()=>{
  const {id,store}=await publishedFourStateBoard(true),game=new SparseGame(store),strategy=new WhiteStrategy(store);
  const data=expandFourStateMarch(JSON.parse(await readFile(new URL("../../../src/data/march-four-interiors.json",import.meta.url))));
  const example=data.games.find(g=>g.id===id+"-ply-77");
  const clearance=example.moves.findIndex(m=>m.stage==="clear-travel-path"&&m.from.join()==="307,-1094");
  assert.ok(clearance>0);
  const play=async(from,to)=>{const result=await game.move(from,to);assert.ok(result.ok,result.message);};
  const wait=async()=>{
    const upper=[25,19],lower=[25,18],up=await game.pieceAt(...upper)==="kingsB";
    await play(up?upper:lower,up?lower:upper);
  };
  try{
    for(const m of [...data.positions[id].mainline.slice(0,example.prefix),...example.moves.slice(0,clearance)])await play(m.from,m.to);
    if(resumed){
      // A physically legal alternate relocation temporarily leaves the
      // earlier visitor dependent on one of the current escorts.
      for(const [from,to] of [
        [[307,-1094],[306,-1094]],[[307,-1093],[307,-1095]],[[308,-1094],[308,-1095]],
        [[307,-1095],[306,-1095]],[[308,-1095],[307,-1095]],[[306,-1095],[293,-1095]],
        [[307,-1095],[306,-1095]],[[293,-1095],[292,-1095]],[[306,-1095],[307,-1095]],
        [[292,-1095],[293,-1095]]
      ]){await play(from,to);await wait();}
    }
    const moved=await strategy.propose(game);assert.ok(moved.ok,moved.reason);
    assert.equal(moved.marchStage,"clear-travel-path");
    assert.deepEqual(moved.from,resumed?[306,-1094]:[307,-1094]);
    assert.ok((await strategy.play(game,moved)).ok);await wait();
    for(let turn=0;turn<20;turn++){
      const plan=await strategy.propose(game);assert.ok(plan.ok,plan.reason);
      assert.ok((await strategy.play(game,plan)).ok);
      if(plan.captured==="pawnsB"&&plan.to.join()==="293,-2276")return;
      await wait();
    }
    assert.fail("The pair did not capture the receiving wall's pawn.");
  }finally{strategy.dispose();}
});
