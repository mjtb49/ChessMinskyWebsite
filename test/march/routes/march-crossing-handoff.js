import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {crossingRookGames} from "../../../src/review/march/games/march-crossing-rook-replays.js";
import {marchWallSector} from "../../../src/march/routes/victory-march-route.js";
import {crossingLowerActivation,crossingRookFixture} from "../../../tools/march/probes/probe-march-crossing-rook.js";

test("the crossing handoff is the original lower band's first physical queen move",async()=>{
  const f=await crossingRookFixture(false);
  try{
    const read=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name+".json",import.meta.url)));
    const four=expandFourStateMarch(await read("march-four-interiors"));
    const {record}=crossingRookGames(four,await read("march-crossing-rooks")).find(g=>g.record.id.endsWith("-rook-patrol"));
    const game=f.position(record.start),[x,y]=f.at([21,13]);
    const part=(await f.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y})).find(p=>
      p[2]===record.crossingOrigin[0]&&p[3]===record.crossingOrigin[1]&&f.store.templates[p[1]].source==="transitions/crossing.txt");
    const t=f.store.templates[part[1]],lower=marchWallSector(t,[21,13]),upper=marchWallSector(t,[22,29]);
    const move=record.activations.find(a=>a.queenOrigin[0]===x&&a.queenOrigin[1]===y).ply;
    for(const m of record.moves.slice(record.start-record.prefix,move+2-record.prefix)){
      assert.ok((await game.move(m.from,m.to)).ok);
      assert.equal(await crossingLowerActivation(game,part,lower),game.history.length===move);
    }
    game.undo();game.undo();
    assert.equal(await crossingLowerActivation(game,part,lower),true);
    assert.equal(await crossingLowerActivation(game,part,upper),false);
    assert.equal(await crossingLowerActivation(game,[part[0],part[1],part[2]+1,part[3]],lower),false);
  }finally{f.policy.dispose();}
});
