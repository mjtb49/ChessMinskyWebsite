import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir, writeFile} from "node:fs/promises";
import {SparseGame} from "../../src/chess/game.js";
import {gameMachineSnapshot} from "../../src/playback/abstract-machine.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {presetStore} from "../../test/helpers/march-replay.js";
import {physicalProbeFingerprint} from "../march/fixtures/march-physical-fingerprint.js";
import {openingRegisterGame} from "../march/probes/probe-opening-register-relays.js";
import {WhiteStrategy} from "../../src/strategy/white/white-strategy.js";

const presets=["small-inc","small-dec","small-white-io","small-black-io","four-state-machine","four-state-machine-fifty",
  "collatz","collatz-false","universal","game-simulator"];
const values={kingsW:16,queensW:8,rooksW:4,bishopsW:2,knightsW:2,pawnsW:1};
const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const equal=(a,b)=>a[0]===b[0] && a[1]===b[1];

async function targets(game,from){
  const result=[];
  for(const ray of await game.slidingRayLimits(from,"queensB")){
    if(ray.capture)result.push({at:ray.blockerSquare,piece:await game.pieceAt(...ray.blockerSquare)});
  }
  return result;
}

async function quietStarts(game,from,stateQueen){
  const before=await targets(game,from),candidates=[];
  for(const {dx,dy,distance:limit} of await game.slidingRayLimits(from,"queensB")){
    for(const steps of [1,2,7,31,127,1021]){
      if(steps>limit)break;
      const to=[from[0]+steps*dx,from[1]+steps*dy];
      if(!to.every(Number.isSafeInteger) || await game.pieceAt(...to))continue;
      const after=new SparseGame(game.store);
      after.restore(game);
      assert.ok((await after.move(from,to)).ok);
      const threats=await targets(after,to);
      const added=threats.filter(t=>!before.some(previous=>equal(t.at,previous.at)));
      const score=added.reduce((n,t)=>n+values[t.piece],0);
      candidates.push({from,to,threats,added,score,distanceToQueen:distance(to,stateQueen),steps});
    }
  }
  return {before,candidates};
}

async function playRoots(store,invariants){
  const game=new SparseGame(store);
  const playback=await MachinePlayback.attach(game,{requireWhiteInput:true});
  const roots=[];
  for(const ply of [1,79]){
    while(game.history.length<ply && !game.outcome){
      if(playback.needsWhiteInput)assert.ok(playback.confirmWhiteInput(2).ok);
      const result=await playback.next(null,playback.needsInput?{value:17,squareOffset:3}:null);
      assert.ok(result.ok,result.message);
    }
    if(game.outcome)break;
    const initial=game.snapshot(),positions=gameMachineSnapshot(game).positions;
    const root={ply,prefix:game.history.map(m=>[m.from,m.to,m.piece,m.captured]),registers:[]};
    roots.push(root);
    for(const [register,from] of positions.slice(1).entries()){
      if(!from)continue;
      const survey=await quietStarts(game,from,positions[0]),branches=[];
      root.registers.push({register,...survey,branches});
      const attacking=[...survey.candidates].sort((a,b)=>b.score-a.score || b.added.length-a.added.length || a.steps-b.steps);
      const retreating=[...survey.candidates].sort((a,b)=>b.distanceToQueen-a.distanceToQueen || a.threats.length-b.threats.length);
      for(const [profile,order] of [["threat",attacking],["retreat",retreating]]){
        for(const candidate of order){
          if(branches.some(b=>equal(b.candidate.to,candidate.to)))continue;
          assert.ok((await game.move(from,candidate.to)).ok);
          await playback.prepare();
          if(playback.deviation?.index===ply){
            const checked=await invariants.inspect(game);
            assert.ok(checked.ok,checked.reason);
            const clockAfterStart=game.halfmoves;
            const outcome=await openingRegisterGame(store,0,"raid",{startPlayback:playback,maxPlies:ply+800});
            branches.push({profile,candidate,clockAfterStart,outcome});
          }
          while(game.history.length>ply)assert.ok(playback.previous());
          await playback.prepare();
          assert.equal(playback.paused,null);
          assert.deepEqual(game.snapshot(),initial);
          if(branches.at(-1)?.profile===profile)break;
        }
      }
    }
  }
  return roots;
}

const selected=process.argv.slice(2);
assert.ok(selected.every(id=>presets.includes(id)),"Pass one or more preset IDs, or omit them for all ten");
const runtime=await physicalProbeFingerprint(import.meta.url);
const directory=new URL("../../audit-results/quiet-register-starts/"+runtime+"/",import.meta.url);
await mkdir(directory,{recursive:true});
for(const id of selected.length?selected:presets){
  const store=await presetStore(id),white=new WhiteStrategy(store);
  let roots;
  try{
    roots=await playRoots(store,await white.worldInvariants());
  }finally{white.dispose();}
  const body=JSON.stringify({id,node:process.version,runtime,roots});
  const hash=createHash("sha256").update(body).digest("hex");
  await writeFile(new URL(id+"-"+hash+".json",directory),body);
  const endings=roots.flatMap(root=>root.registers.flatMap(r=>r.branches.map(b=>b.outcome.outcome)));
  console.log(id,hash,endings.reduce((a,e)=>(a[e]=(a[e]??0)+1,a),{}));
}
