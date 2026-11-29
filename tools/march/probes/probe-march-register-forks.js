import {createHash} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {cpus} from "node:os";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {queenBends} from "../../../src/strategy/black/queen-bends.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {localCandidates} from "../fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {checkRoot,loadGames,replayGame} from "./probe-march-counterplay.js";

const roots = {
  "two-halts-left":[127,159], "two-halts-right":[143,175], "clock-gate":[131,163],
  "nice-5-roof":[131,163], "nice-5-logic":[147,211], "collatz-13-exterior":[143,191],
  "reported-four-state-clock":[191,223], "reported-jzdec":[125,151],
};
const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const value=p=>({kingsW:1000,queensW:9,rooksW:5,bishopsW:3,knightsW:3,pawnsW:1})[p]??0;
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const id=m=>m.from+">"+m.to;

// Each original register can attack a recently moved White piece, a state
// queen or a king from any legal two-leg intersection, including distant
// quiet staging squares. Check both legs against actual intervening pieces.
async function registerForks(game,positions) {
  const targetSquares=new Map(), targets=[];
  function add(at){ if(at)targetSquares.set(at.join(),at); }
  for(const at of game.store.manifest.kings?.white??[])add(at);
  for(const [square,piece] of game.dynamic)if(piece==="kingsW")add(square.split(",").map(Number));
  add(positions[0]);
  for(const move of game.history.slice(-12))if(move.piece.endsWith("W"))add(move.to);
  for(const at of targetSquares.values()){
    const piece=await game.pieceAt(...at);
    if(piece?.endsWith("W"))targets.push({at,piece});
  }
  const moves=[];
  for(const [register,from] of positions.slice(1).entries()){
    if(!from)continue;
    const options=new Map();
    async function addMove(to){
      const key=to.join();
      if(options.has(key))return options.get(key);
      const captured=await game.pieceAt(...to);
      const move=!captured?.endsWith("B")&&await game.validatePattern("queensB",from,to,captured)
        ? {from,to,piece:"queensB",captured,register,families:["register"],threats:[]} : null;
      options.set(key,move);
      return move;
    }
    for(const ray of await game.slidingRayLimits(from,"queensB"))if(ray.capture)await addMove(ray.blockerSquare);
    for(const target of targets)for(const to of queenBends(from,target.at)){
      const move=await addMove(to);
      if(move&&await game.validatePattern("queensB",to,target.at,target.piece))move.threats.push(target);
    }
    for(const m of options.values())if(m&&(m.captured||m.threats.length))moves.push(m);
  }
  return moves;
}

function policy(gameId,profile,observations,strategy){
  return async (game,reference,settings,leg,wait,trace,remaining)=>{
    const turn=settings.depth-remaining, last=game.history.at(-1);
    const positions=machineSnapshot(game.store.manifest,game.history).positions;
    const candidates=await registerForks(game,positions);
    const parts=new Map();
    for(const at of [last.from,last.to]){
      const [x,y]=at;
      for(const p of await game.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y})){
        const [,i,ox,oy]=p,t=game.store.templates[i];
        if(x>=ox&&x<ox+t.width&&y>=oy&&y<oy+t.height)parts.set(p.slice(1).join(),p);
      }
    }
    // Both HALT chambers and the clock immediately above each king stay
    // available while the march is elsewhere on the board.
    const kings=game.store.manifest.kings?.black??[];
    for(const [i,x,y] of game.store.manifest.overview.components){
      const t=game.store.templates[i];
      if(/halt_state_top|fifty_move_rule_gate/.test(t.source)&&kings.some(k=>k[0]>=x&&k[0]<x+t.width)){
        parts.set([i,x,y].join(),[null,i,x,y]);
      }
    }
    for(const m of await localCandidates(game,parts.values()))candidates.push({...m,families:["local"]});
    if(wait?.from&&!candidates.some(m=>id(m)===id(wait))){
      candidates.push({...wait,piece:await game.pieceAt(...wait.from),families:["wait"]});
    }
    const scheduledRegister=profile==="relay"?turn%3!==2:profile==="shelter"?turn%2===0:turn%3===2;
    function score(m){
      if(m.captured==="kingsW")return 100000;
      const register=m.register!==undefined;
      if(profile==="shelter"&&m.piece==="kingsB")return -500;
      if(m.families[0]==="wait")return -100;
      const rank=value(m.captured)*10;
      if(register){
        const threats=m.threats.map(t=>value(t.piece)).sort((a,b)=>b-a);
        // Promote forks across distinct targets and rotate the attacking
        // queen every three turns so another register can support a threat.
        return (scheduledRegister?160:0)+rank+(threats[0]??0)*2+(threats[1]??0)*4+
          (threats.length>1?20:0)+(m.register===Math.floor(turn/3)%3?8:0);
      }
      const near=1/(1+distance(last.to,m.to));
      return (scheduledRegister?0:160)+rank+(/fifty_move_rule|halt_state_top/.test(m.component)?10:0)+
        (m.piece==="bishopsB"?4:m.piece==="pawnsB"?3:0)+near;
    }
    const seed=gameId+"/"+profile+"/"+turn+"/";
    const ranked=candidates.map(m=>({m,score:score(m),tie:hash(seed+id(m))}))
      .sort((a,b)=>b.score-a.score||a.tie.localeCompare(b.tie,"en"));
    // Decline an immediate physical loss whenever another enumerated move
    // survives. This also tests whether moving a pawn, bishop or register
    // uncovers a king on the far side of the machine. Every tried sibling
    // goes through the ordinary before-recapture safety and terminal checks.
    let chosen,firstSurvivor;
    const previews=[];
    for(const {m} of ranked){
      const shallow={...settings,depth:1,tail:0};
      const preview=await checkRoot(game,game.history,game.history.length,shallow,strategy,()=>({eligible:[m],selected:[m]}));
      const leaf=preview.leaves[0];
      previews.push({move:id(m),outcome:leaf.outcome,moves:leaf.moves,detail:leaf.detail});
      if(["White king capture","Bishop-lock pawn capture"].includes(leaf.outcome))continue;
      firstSurvivor??=m;
      if(profile==="shelter"&&leaf.outcome==="Continuation bound"&&
        leaf.moves[1]?.captured==="queensB"&&value(m.captured)<9)continue;
      chosen=m;break;
    }
    chosen??=firstSurvivor??ranked[0]?.m;
    observations.push({ply:game.history.length,chosen:chosen&&id(chosen),scheduledRegister,
      threats:chosen?.threats??[],previews,candidates:candidates.filter(m=>m.register!==undefined).map(m=>[id(m),m.threats])});
    return {eligible:candidates,selected:chosen?[chosen]:[]};
  };
}

const ids=process.argv.slice(2);
if(!ids.length)ids.push(...Object.keys(roots));
if(ids.some(id=>!Object.hasOwn(roots,id)))throw Error("Unknown register-fork game");
const settings={depth:160,tail:220,width:1,scope:"contact",offers:"travellers",localOnly:true};
const {library,inputs}=await loadGames(),runtime=await physicalProbeFingerprint(import.meta.url);
const dir=new URL("../../../audit-results/victory-march/register-forks/"+runtime+"/",import.meta.url);
await mkdir(dir,{recursive:true});
const started=new Date(),timings=[];
for(const gameId of ids){
  const {game,moves,seedSha256}=await replayGame(gameId,library),strategy=new WhiteStrategy(game.store);
  try {
    for(const start of roots[gameId])for(const profile of ["relay","chamber","shelter"]){
      const observations=[];
      const before=performance.now();
      const report=await checkRoot(game,moves,start,settings,strategy,policy(gameId,profile,observations,strategy));
      timings.push({gameId,start,profile,elapsedMs:Math.round(performance.now()-before)});
      const data=JSON.stringify({gameId,start,profile,settings,inputs,seedSha256,runtime,node:process.version,observations,report});
      const digest=hash(data);
      await writeFile(new URL([gameId,start,profile,digest].join("-")+".json",dir),data,{flag:"wx"})
        .catch(e=>{if(e.code!=="EEXIST")throw e;});
      console.log(gameId,start,profile,JSON.stringify(report.outcomes),report.actualBlackPlies,digest);
      if(report.leaves.some(l=>!["White king capture","Bishop-lock pawn capture"].includes(l.outcome)))process.exitCode=1;
    }
  } finally {strategy.dispose();}
}
if(runtime!==await physicalProbeFingerprint(import.meta.url))throw Error("Strategy or probe changed during this run");
// Keep runtime measurements apart from deterministic evidence hashes.
const processors=cpus();
const measurement={started,finished:new Date(),runtime,node:process.version,v8:process.versions.v8,
  platform:process.platform,arch:process.arch,processor:processors[0]?.model,logicalProcessors:processors.length,timings};
await writeFile(new URL("timings-"+started.getTime()+"-"+process.pid+".json",dir),JSON.stringify(measurement)+"\n");
