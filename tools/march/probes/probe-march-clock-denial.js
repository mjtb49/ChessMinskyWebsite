import {createHash} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {cpus} from "node:os";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {clockPawnTarget} from "../../../src/playback/machine-line.js";
import {MARCH_CLOCK_RESET_HALFMOVES} from "../../../src/march/victory-march.js";
import {queenBends} from "../../../src/strategy/black/queen-bends.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {interpositionSquares} from "../fixtures/march-counterplay.js";
import {clockPressureRelease} from "../fixtures/march-clock-pressure-roots.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {checkRoot,loadGames,replayGame} from "./probe-march-counterplay.js";

const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const same=(a,b)=>a?.[0]===b?.[0] && a?.[1]===b?.[1];
const cases=["jz-bypass","black-input-bypass","kingless-crossing","collatz-20-jz-branch",
  "nice-5-roof","number-9-register","two-halts-left","two-halts-right","release-entrance","release-exit"];
const settings={depth:24,tail:250,width:1,scope:"contact",offers:"travellers",localOnly:false};

// Replay both from activation and shortly before the largest quiet clock on
// the recorded route. Each root is an actual Black turn with its full history.
function roots(moves,activation){
  let peak=0,atPeak=activation,clock=0;
  for(let i=0;i<moves.length;i++){
    const m=moves[i];
    clock=m.captured||m.piece.startsWith("pawns")?0:clock+1;
    if(i+1>=activation && i%2===0 && clock>peak){peak=clock;atPeak=i+1;}
  }
  return [...new Set([activation,Math.max(activation,atPeak-12)])];
}

function policy(profile,observations){
  return async (game,reference,options,leg,wait)=>{
    const target=clockPawnTarget(game.store.manifest,game.history);
    const pawn=target&&!target.captured?target.position:null;
    const push=pawn&&[pawn[0],pawn[1]+1];
    const registers=machineSnapshot(game.store.manifest,game.history).positions.slice(1);
    const candidates=new Map();
    const held=push&&registers.some(from=>from&&same(from,push));
    const reserves=[];
    if(profile==="reserve")for(const [square,piece] of game.dynamic){
      if(piece!=="pawnsW")continue;
      const at=square.split(",").map(Number);
      if(!same(at,pawn))reserves.push([at[0],at[1]+1]);
    }
    for(const [register,from] of registers.entries()){
      if(!from)continue;
      async function add(to,priority,family){
        if(same(from,to))return;
        const key=from+">"+to,existing=candidates.get(key);
        if(existing&&existing.priority>=priority)return;
        const captured=await game.pieceAt(...to);
        if(captured?.endsWith("B") || !await game.validatePattern("queensB",from,to,captured))return;
        candidates.set(key,{from,to,piece:"queensB",captured,register,priority,families:[family]});
      }
      const rays=await game.slidingRayLimits(from,"queensB");
      for(const ray of rays)if(ray.capture && await game.pieceAt(...ray.blockerSquare)==="kingsW")
        await add(ray.blockerSquare,100,"king capture");
      if(held&&same(from,push))continue;
      if(reserves.some(at=>same(from,at)))continue;
      if(pawn){
        for(const [at,score,role] of [[pawn,profile==="capture"?60:30,"clock capture"],
          [push,profile==="capture"?30:60,"clock blockade"]]){
          if(held&&profile!=="capture")continue;
          await add(at,score+10,role);
          for(const bend of queenBends(from,at)){
            if(await game.validatePattern("queensB",bend,at,await game.pieceAt(...at))){
              await add(bend,score,role+" approach");
            }
          }
        }
      }
      for(const at of reserves){
        if(await game.pieceAt(...at))continue;
        await add(at,50,"reserve blockade");
        for(const bend of queenBends(from,at)){
          if(await game.validatePattern("queensB",bend,at,null))
            await add(bend,40,"reserve blockade approach");
        }
      }
      if(leg)for(const ray of rays)for(const at of interpositionSquares(from,ray,leg))
        await add(at,20,"march interposition");
    }
    if(wait?.from&&!candidates.has(wait.from+">"+wait.to)){
      candidates.set(wait.from+">"+wait.to,{...wait,piece:await game.pieceAt(...wait.from),priority:0,families:["wait"]});
    }
    const eligible=[...candidates.values()];
    const ranked=eligible.map(m=>({m,tie:hash(profile+"/"+game.history.length+"/"+m.from+">"+m.to)}))
      .sort((a,b)=>b.m.priority-a.m.priority||a.tie.localeCompare(b.tie,"en"));
    observations.push({ply:game.history.length,pawn,held,clock:game.halfmoves,selected:ranked[0]?.m.families[0]});
    return {eligible,selected:ranked.length?[ranked[0].m]:[]};
  };
}

const ids=process.argv.slice(2);
if(!ids.length)ids.push(...cases);
const {library,inputs}=await loadGames(),runtime=await physicalProbeFingerprint(import.meta.url);
const dir=new URL("../../../audit-results/victory-march/clock-denial/"+runtime+"/",import.meta.url);
await mkdir(dir,{recursive:true});
const started=new Date(),timings=[];
for(const id of ids){
  const {game,moves,activationPly,seedSha256,seedId,starts}=await clockPressureRelease(id)??await replayGame(id,library);
  const strategy=new WhiteStrategy(game.store);
  try{
    for(const start of starts??roots(moves,activationPly))for(const profile of ["capture","block","reserve"]){
      const observations=[],before=performance.now();
      const report=await checkRoot(game,moves,start,settings,strategy,policy(profile,observations));
      // Every root is an active Black turn. Check both attacking turns and
      // the wait tail, using the clock after Black's actual move. These
      // particular fixtures have sufficient safe resets at the threshold.
      const due=[];
      for(const leaf of report.leaves)for(let i=1;i<leaf.moves.length;i+=2){
        const clock=leaf.moves[i-1].clock,white=leaf.moves[i];
        if(clock>=MARCH_CLOCK_RESET_HALFMOVES)due.push({ply:start+i+1,clock,from:white.from,to:white.to,
          piece:white.piece,captured:white.captured??null,after:white.clock});
      }
      const data=JSON.stringify({id,start,profile,settings,inputs,runtime,seedSha256,seedId,
        resetAt:MARCH_CLOCK_RESET_HALFMOVES,due,observations,report});
      const digest=hash(data);
      await writeFile(new URL([id,start,profile,digest].join("-")+".json",dir),data,{flag:"wx"}).catch(e=>{if(e.code!=="EEXIST")throw e;});
      const peak=Math.max(...observations.map(o=>o.clock),...report.leaves.flatMap(l=>l.moves.map(m=>m.clock)));
      timings.push({id,start,profile,ms:Math.round(performance.now()-before)});
      console.log(id,start,profile,JSON.stringify(report.outcomes),"peak",peak,digest);
      if(report.leaves.some(l=>!["White king capture","Bishop-lock pawn capture"].includes(l.outcome)))process.exitCode=1;
      if(due.some(reply=>reply.after!==0)){
        console.error(id,start,profile,"missed known clock reset",due.filter(reply=>reply.after!==0));
        process.exitCode=1;
      }
    }
  }finally{strategy.dispose();}
}
if(runtime!==await physicalProbeFingerprint(import.meta.url))throw Error("Strategy or probe changed during the run");
await writeFile(new URL("timings-"+started.getTime()+"-"+process.pid+".json",dir),
  JSON.stringify({started,finished:new Date(),runtime,node:process.version,platform:process.platform,processor:cpus()[0].model,timings}));
