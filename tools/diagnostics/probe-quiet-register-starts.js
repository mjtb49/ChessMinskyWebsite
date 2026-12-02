import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir, writeFile} from "node:fs/promises";
import {SparseGame} from "../../src/chess/game.js";
import {findBlackKingCapture} from "../../src/chess/king-squares.js";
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

async function immediateKingCapture(game,start) {
  const replay=new SparseGame(game.store);
  replay.restore(game.history[start].before);
  replay.history=game.history.slice(0,start);
  for(const move of game.history.slice(start)){
    const win=await findBlackKingCapture(replay);
    if(win){
      assert.ok((await replay.move(win.from,win.to)).ok);
      assert.equal(replay.outcome?.winner,"B");
      return {ply:replay.history.length,from:win.from,to:win.to,piece:win.piece};
    }
    const played=await replay.move(move.from,move.to);
    assert.ok(played.ok,played.message);
    assert.equal(replay.history.at(-1).captured,move.captured);
  }
  return null;
}

async function playRoots(store,invariants,plies,reply){
  const game=new SparseGame(store);
  const playback=await MachinePlayback.attach(game,{requireWhiteInput:true});
  const roots=[];
  for(const ply of plies){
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
            const outcome=await openingRegisterGame(store,0,reply,{startPlayback:playback,maxPlies:ply+800});
            const blackKingCapture=await immediateKingCapture(game,ply);
            branches.push({profile,candidate,clockAfterStart,outcome,blackKingCapture});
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

const args=process.argv.slice(2),selected=args.filter(arg=>!arg.startsWith("--"));
const options=args.filter(arg=>arg.startsWith("--"));
assert.ok(options.every(arg=>/^--(?:plies=\d+(?:,\d+)*|reply=(?:raid|ambush))$/.test(arg)),
  "Use --plies=1,79 and --reply=raid|ambush");
const optionValue=(name,fallback)=>options.find(arg=>arg.startsWith(name+"="))?.split("=")[1]??fallback;
const plies=optionValue("--plies","1,79").split(",").map(Number);
assert.ok(plies.every((ply,i)=>Number.isSafeInteger(ply) && ply>0 && ply%2===1 && (!i||ply>plies[i-1])),
  "Forks must be increasing odd ply numbers (Black to move)");
const reply=optionValue("--reply","raid");
assert.ok(selected.every(id=>presets.includes(id)),"Pass one or more preset IDs, or omit them for all ten");
const runtime=await physicalProbeFingerprint(import.meta.url);
const directory=new URL("../../audit-results/quiet-register-starts/"+runtime+"/",import.meta.url);
await mkdir(directory,{recursive:true});
for(const id of selected.length?selected:presets){
  const store=await presetStore(id),white=new WhiteStrategy(store);
  let roots;
  try{
    roots=await playRoots(store,await white.worldInvariants(),plies,reply);
  }finally{white.dispose();}
  const body=JSON.stringify({id,node:process.version,runtime,plies,reply,roots});
  const hash=createHash("sha256").update(body).digest("hex");
  await writeFile(new URL(id+"-"+hash+".json",directory),body);
  const branches=roots.flatMap(root=>root.registers.flatMap(r=>r.branches));
  const expected=store.manifest.states.some(state=>state[6][0]==="halt")?"White captured king":"Lock pawn captured";
  console.log(id,hash,branches.reduce((a,b)=>(a[b.outcome.outcome]=(a[b.outcome.outcome]??0)+1,a),{}));
  if(roots.length!==plies.length || roots.some(root=>root.registers.some(r=>r.branches.length!==2))
      || branches.some(b=>b.blackKingCapture || b.outcome.outcome!==expected)) process.exitCode=1;
}
