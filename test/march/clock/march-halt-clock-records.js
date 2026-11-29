import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {clockArrival} from "../../../tools/march/fixtures/march-clock-arrival.js";
import {publishedFourStateBoard} from "../../../tools/march/probes/probe-four-state-interiors.js";
import {assertRecordedMarchClock} from "../../helpers/march-recorded-clock.js";

const wire=JSON.parse(await readFile(new URL("../../../src/data/march-four-interiors.json",import.meta.url)));
const four=expandFourStateMarch(wire),{store}=await publishedFourStateBoard(true);

// Read the physical coordinates, independently of the stage labels. A visit
// to the fifth square counts only if that queen can then be followed across
// the lower boundary. Another queen merely passing nearby is insufficient.
function exitThroughFive(moves,first,[x,y]){
  const marked=new Set();
  for(let i=first-1;i<moves.length;i++){
    const m=moves[i],from=m.from.join(),to=m.to.join(),onFile=m.to[0]===x+4;
    const atFive=marked.delete(from);
    marked.delete(to);
    if(m.piece!=="queensW"||!onFile)continue;
    if(atFive&&m.from[0]===x+4&&m.to[1]<y)return i+1;
    if(m.to[1]===y+14||atFive&&m.to[1]<y+14)marked.add(to);
  }
  return null;
}

test("the four-state START release and diagonal crossing finish through square 5 of the clock below the HALT lock",()=>{
  for(const deviation of [1,189]){
    const id="four-state-machine-fifty-ply-"+deviation,g=four.games.find(g=>g.id===id);
    const moves=[...four.positions[g.position].mainline.slice(0,g.prefix),...g.moves];
    const arrival=clockArrival(store,moves,g.activationPly);
    assert.ok(arrival?.flank,`${id} must actually take a HALT lock pawn`);
    const exitPly=exitThroughFive(moves,arrival.flank,arrival.clock);
    assert.ok(exitPly,`${id} omitted square 5 or the downward pipe after breaking the HALT lock`);
    assert.equal(moves.at(-1).captured,"kingsB");
    assertRecordedMarchClock(moves,g.activationPly);
  }
});
