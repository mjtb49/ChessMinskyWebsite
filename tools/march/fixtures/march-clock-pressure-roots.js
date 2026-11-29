import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {expandExitSeeds} from "../../../src/review/march/departures/march-exit-seeds.js";
import {restoreReleasePrefix} from "../../../src/review/march/departures/march-first-exit-replay.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";
import {MARCH_CLOCK_RESET_HALFMOVES} from "../../../src/march/victory-march.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {releasePressure} from "./release-pressure.js";

const sources={
  "release-entrance":"15:release-0:transitions/transition_entrance_l_with_white_input.txt",
  "release-exit":"20:release-2:transitions/transition_exit_with_white_input.txt",
};

export async function clockPressureRelease(id){
  if(!Object.hasOwn(sources,id))return null;
  const data=new URL("../../../src/data/",import.meta.url);
  const bytes=await readFile(new URL("march-first-exit-seeds.json",data));
  const seeds=expandExitSeeds(JSON.parse(bytes));
  const seedId=sources[id]+"@0,0/interior-1:non-state-queen-liberated";
  const row=seeds.cases.find(c=>c.id===seedId);
  const [position,marker,removed,dynamic]=seeds.starts[row.start];
  const pieces=JSON.parse(await readFile(new URL("builder-pieces.json",data)));
  const built=await createCustomPosition(seeds.positions[position],"release-escape",pieces);
  const game=await restoreReleasePrefix(built,{marker,removed,dynamic,prefix:row.prefix.map(i=>seeds.plies[i])});
  const settings={localOnly:true,radius:0,scope:"contact",width:1};
  const choose=releasePressure(seedId,"pawns"),strategy=new WhiteStrategy(game.store);
  const trace=[],starts=[];
  // The last root leaves Black two physical moves to stage and occupy the
  // exterior pawn's push square before White's first reset opportunity.
  const clockRoots=[60,MARCH_CLOCK_RESET_HALFMOVES-8,MARCH_CLOCK_RESET_HALFMOVES-2];
  try{
    // Rebuild the published pawn-pressure line using the live responder.
    // The branches begin near the actual deadline, not a synthetic clock.
    for(let turn=0;turn<320;turn++){
      if(game.halfmoves>=clockRoots[starts.length]){
        starts.push(game.history.length);
        if(starts.length===3)break;
      }
      const wait=await proposeDeviatorWait(game);
      const black=turn<100?(await choose(game,null,settings,null,wait,trace)).selected[0]:wait;
      if(!(await game.move(black.from,black.to)).ok)throw Error("Invalid physical challenge in "+id);
      const white=await strategy.propose(game);
      if(!(await strategy.play(game,white)).ok)throw Error("Missing source-line reply in "+id);
      trace.push(black,white);
    }
    if(starts.length!==3)throw Error("Could not reconstruct three deadline roots for "+id);
    const moves=game.history.map(m=>({...m,role:m.whiteResponse?.role,stage:m.whiteResponse?.marchStage}));
    return {game,moves,starts,seedId,seedSha256:createHash("sha256").update(bytes).digest("hex")};
  }finally{strategy.dispose();}
}
