import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {SparseGame} from "../../src/chess/game.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {expandFourStateMarch} from "../../src/review/march/games/march-four-interiors.js";
import {ProgrammedPlay,sameProgrammedMove} from "../../src/playback/programmed-play.js";
import {WhiteStrategy} from "../../src/strategy/white/white-strategy.js";
import {marchMoveAllowed,marchStateQueenBishopCapture} from "../../src/march/victory-march.js";
import {pendingMarchDefense} from "../../src/march/victory-march-history.js";
import {victoryMarchState} from "../../src/march/victory-march-state.js";
import {publishedFourStateBoard} from "../march/probes/probe-four-state-interiors.js";

const json=async name=>JSON.parse(await readFile(new URL("../../src/data/"+name,import.meta.url)));
const [data,record]=await Promise.all([json("march-four-interiors.json"),json("march-bishop-defense.json")]);
assert.equal(record.fourStateEvidenceSha256,data.runtime.fullEvidenceSha256,"Regenerate the entrance bishop replay on the current four-state machine.");
const position=expandFourStateMarch(data).positions[record.position];
const moves=[...position.mainline.slice(0,record.prefix),...record.moves];

// Use the stock viewer's lazy placement store and exposure worker.
async function browserInterception({history,id}){
  performance.setResourceTimingBufferSize(2000);
  const json=async path=>(await fetch(path)).json(),base="./data/positions/"+id;
  const [{PositionStore},{expandViewerTemplate},{SparseGame},{MachinePlayback},{ProgrammedPlay,yieldViewerControl},{WhiteStrategy},manifest,packed]=await Promise.all([
    import("./chess/position-store.js"),import("./chess/template-rows.js"),import("./chess/game.js"),import("./playback/machine-line.js"),import("./playback/programmed-play.js"),
    import("./strategy/white/white-strategy.js"),json(base+"/manifest.json"),json("./data/viewer-templates.json")]);
  const store=new PositionStore(manifest,packed.map(expandViewerTemplate),base,null,{reuseTemplateIndexes:true});
  const game=new SparseGame(store),playback=await MachinePlayback.attach(game);
  const white=new WhiteStrategy(store,null,{yieldControl:yieldViewerControl,useExposureWorker:true});
  const player=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,whiteFor:()=>white});
  try{
    for(const m of history){
      const action=await player.refresh();
      if(game.turn==="W"&&(action.from?.join()!==m.from.join()||action.to?.join()!==m.to.join()))throw Error("Unexpected move at ply "+(game.history.length+1));
      const played=await player.move(m.from,m.to);if(!played.ok)throw Error(played.message);
    }
    const start=performance.now();let last=start,maxGap=0,ticks=0;
    function tick(){const now=performance.now();maxGap=Math.max(maxGap,now-last);last=now;}
    const timer=setInterval(()=>{ticks++;tick();},8);
    try{
      const action=await player.refresh();tick();
      if(action.role!=="gate-bishop-capture")throw Error(action.reason);
      return {from:action.from,to:action.to,decisionMs:Math.round(last-start),timerTicks:ticks,longestTimerGapMs:Math.round(maxGap)};
    }finally{clearInterval(timer);}
  }finally{white.dispose();}
}

if(process.argv.includes("--browser")){
  const {withBrowser}=await import("../web/check-browser-guis.js");
  await withBrowser(async({open,evaluate,built})=>{
    await open("index.html");
    const input={history:moves.slice(0,record.challengePly),id:record.position};
    const result=await evaluate("("+browserInterception.toString()+")("+JSON.stringify(input)+")");
    assert.deepEqual([result.from,result.to],[moves[record.challengePly].from,moves[record.challengePly].to]);
    if(built){
      const releaseModules=await evaluate(`performance.getEntriesByType("resource").map(entry=>new URL(entry.name).pathname)`);
      assert.ok(releaseModules.some(url=>url.endsWith("/white-continuation-worker.js")), "The physical release must use the published worker");
      assert.ok(!releaseModules.some(url=>url.endsWith("/white-queen-release.js")), "The worker must include its local release planner");
    }
    console.log(result);
  }, {built: process.argv.includes("--built")});
}else await nodeTimings();

async function nodeTimings(){
  const {store}=await publishedFourStateBoard(position.definition.fiftyMoveRule);
  const game=new SparseGame(store),policy=new WhiteStrategy(store),invariants=await policy.worldInvariants();
  const playback=await MachinePlayback.attach(game);
  const player=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,whiteFor:()=>policy});
  const quiet=[],intercept=[],decisions=[];
  let stateQueen=store.manifest.markers.whiteQueenStart,interceptionMs;
  try{
    for(const [i,m] of moves.entries()){
      const march=await victoryMarchState(game);
      const start=performance.now(),response=await player.refresh(),decisionMs=performance.now()-start;
      if(game.turn==="W")assert.ok(sameProgrammedMove(m,response),response.reason);
      if(game.turn==="W"&&march?.part){
        if(response.role==="gate-bishop-capture")interceptionMs=decisionMs;
        decisions.push(decisionMs);
        const options={isCurrent:()=>true,invariants},pending=pendingMarchDefense(game);
        const accept=move=>marchMoveAllowed(game,move,march,{...options,prescribedCapture:true});
        for(let n=0;n<10;n++){
          const start=performance.now();
          const found=await marchStateQueenBishopCapture(game,stateQueen,options,accept,pending);
          const elapsed=performance.now()-start;
          assert.equal(Boolean(found),response.role==="gate-bishop-capture");
          (found?intercept:quiet).push(elapsed);
        }
      }
      const played=i<record.challengePly?await player.move(m.from,m.to):await player.move();
      assert.ok(played.ok,played.message);
      const actual=game.history.at(-1);
      assert.deepEqual([actual.from,actual.to],[m.from,m.to],`Recorded move at ply ${i+1}`);
      if(m.piece==="queensW"&&m.from.join()===stateQueen.join())stateQueen=m.to;
    }
    assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
  }finally{policy.dispose();}

  function summary(samples){
    samples.sort((a,b)=>a-b);
    const at=q=>Number(samples[Math.ceil(q*samples.length)-1].toFixed(3));
    return {samples:samples.length,medianMs:at(.5),p95Ms:at(.95)};
  }
  console.log(JSON.stringify({node:process.version,plies:moves.length,
    fullWhiteDecisions:summary(decisions),firstLiveInterceptionMs:Number(interceptionMs.toFixed(3)),
    warmBishopSearchWithoutTarget:summary(quiet),warmBishopSearchAndSafeCapture:summary(intercept)},null,2));
}
