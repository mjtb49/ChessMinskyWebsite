import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {SparseGame} from "../../../src/chess/game.js";
import {findBlackKingCapture} from "../../../src/chess/king-squares.js";
import {gameMachineSnapshot} from "../../../src/playback/abstract-machine.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {ProgrammedPlay} from "../../../src/playback/programmed-play.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {presetStore} from "../../../test/helpers/march-replay.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {inspectComponentDeparture} from "./probe-march-component-starts.js";

const [preset,plyText,whiteText="2",blackText="17",offsetText="3"]=process.argv.slice(2);
const plies=plyText.split(",").map(Number),whiteInput=Number(whiteText),blackValue=Number(blackText),offset=Number(offsetText);
assert.ok(plies.every((n,i)=>Number.isSafeInteger(n)&&n%2===1&&n>0&&(!i||n>plies[i-1])));
const store=await presetStore(preset),game=new SparseGame(store),playback=await MachinePlayback.attach(game,{requireWhiteInput:true,lockHistory:true});
const white=new WhiteStrategy(store),invariants=await white.worldInvariants(),roots=[];
try{
  for(const ply of plies){
    while(game.history.length<ply){
      if(playback.needsWhiteInput)assert.ok(playback.confirmWhiteInput(whiteInput).ok);
      const step=await playback.next(null,playback.needsInput?{value:blackValue,squareOffset:offset}:null);
      assert.ok(step.ok,step.message);
    }
    const [queen]=gameMachineSnapshot(game).positions;
    const {queenOwners,candidates}=await inspectComponentDeparture(playback,queen,queen);
    assert.ok(candidates.length,"State queen has no original local Black actors in her current placement");
    const branches=[],root={ply,queen,queenOwners,branches};
    roots.push(root);
    for(const departure of candidates){
      const branch={departure};branches.push(branch);
      const step=await game.move(departure.from,departure.to);
      assert.ok(step.ok,step.message);
      await playback.prepare();
      if(game.outcome){branch.outcome="Game ended on Black's departure";branch.detail=game.outcome;}
      else if(playback.deviation?.index!==ply)branch.outcome="Recorded continuation";
      else{
        const checked=await invariants.inspect(game);
        const controls=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,whiteFor:()=>white});
        if(!checked.ok){branch.outcome="Black ply invariant failure";branch.reason=checked.reason;}
        else{
          const begin=performance.now(),reply=await controls.refresh();branch.replyMs=performance.now()-begin;
          if(!reply?.ok){branch.outcome="Missing White reply";branch.reason=reply?.reason;}
          else{
            const played=await controls.move();assert.ok(played.ok,played.message);
            const {piece,captured,from,to,whiteResponse}=game.history.at(-1);
            branch.reply={piece,captured,from,to,role:whiteResponse?.role};
            const after=game.outcome?.winner==="W"?{ok:true}:await invariants.inspect(game);
            const blackWin=await findBlackKingCapture(game);
            if(!after.ok){branch.outcome="White ply invariant failure";branch.reason=after.reason;}
            else if(blackWin){branch.outcome="Black king capture available";branch.blackWin=blackWin;}
            else branch.outcome="Safe physical reply";
          }
        }
      }
      while(game.history.length>ply)assert.ok(playback.previous());
      await playback.prepare();
      assert.equal(playback.paused,null);
    }
    console.log(preset,ply,branches.reduce((counts,b)=>(counts[b.outcome]=(counts[b.outcome]??0)+1,counts),{}));
  }
}finally{white.dispose();}
const runtime=await physicalProbeFingerprint(import.meta.url);
const directory=new URL("../../../audit-results/victory-march/component-starts/"+runtime+"/",import.meta.url);
const body=JSON.stringify({preset,plies,whiteInput,blackValue,offset,roots,runtime,node:process.version});
const hash=createHash("sha256").update(body).digest("hex");
await mkdir(directory,{recursive:true});
// The full list belongs in the hashed body. A representative survey can
// easily exceed the filesystem's limit for a single filename.
const span=plies.length===1?String(plies[0]):plies[0]+"-"+plies.at(-1)+"x"+plies.length;
await writeFile(new URL(preset+"_all_"+span+"_"+hash+".json",directory),body);
console.log(preset,hash);
if(roots.some(r=>r.branches.some(b=>!["Safe physical reply","Recorded continuation"].includes(b.outcome))))process.exitCode=1;
