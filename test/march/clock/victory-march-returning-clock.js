import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {SparseGame} from "../../../src/chess/game.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {publishedFourStateBoard} from "../../../tools/march/probes/probe-four-state-interiors.js";

for(const [prefixNumber,origin] of [[497,[21,54]],[499,[34,53]]])
test(`a register raid at four-state ply ${prefixNumber} interrupts the clock-gate release and White captures the king`,async()=>{
  const {store,id}=await publishedFourStateBoard(true),game=new SparseGame(store),strategy=new WhiteStrategy(store);
  const library=expandFourStateMarch(JSON.parse(await readFile(new URL("../../../src/data/march-four-interiors.json",import.meta.url))));
  const example=library.games.find(g=>g.id===id+"-ply-"+prefixNumber+"-register");
  assert.ok(example);
  assert.deepEqual(example.activations[0].queenOrigin,origin);
  const index=example.moves.findIndex(m=>m.role==="Register roof capture")+1;
  assert.ok(index>0);
  const prefix=[...library.positions[id].mainline.slice(0,example.prefix),...example.moves.slice(0,index)];
  try{
    for(const m of prefix)assert.ok((await game.move(m.from,m.to)).ok);
    const before=await victoryMarchState(game);
    assert.equal(store.templates[before.part[1]].source,"transitions/fifty_move_rule_gate.txt");
    const intercepted=prefix.at(-1);
    assert.equal(intercepted.piece,"queensB");assert.equal(intercepted.captured,"bishopsW");
    for(const [i,m] of example.moves.slice(index).entries()){
      if(game.turn==="B"){assert.ok((await game.move(m.from,m.to)).ok);continue;}
      const play=async()=>{
        const plan=await strategy.propose(game);assert.ok(plan.ok,plan.reason);
        assert.deepEqual([plan.from,plan.to],[m.from,m.to]);
        assert.ok((await strategy.play(game,plan)).ok);
      };
      await play();
      if(i===0){
        const after=await victoryMarchState(game);
        assert.equal(game.history.at(-1).captured,"queensB");
        assert.deepEqual(game.history.at(-1).to,intercepted.to);
        assert.equal(store.templates[after.part[1]].source,"misc/wall_horizontal.txt");
        assert.equal(after.activations.length,before.activations.length+1);
        game.undo();
        assert.equal((await victoryMarchState(game)).ply,before.ply);
        await play();
      }
    }
    assert.equal(game.outcome?.reason,"king-capture");assert.equal(game.history.at(-1).captured,"kingsB");
  }finally{strategy.dispose();}
});
