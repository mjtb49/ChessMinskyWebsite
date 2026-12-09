import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {crossingRookGames} from "../../../src/review/march/games/march-crossing-rook-replays.js";
import {forkMarchGame} from "../../../src/march/victory-march-history.js";
import {collectionFingerprint} from "./probe-four-state-interiors.js";
import {marchGameResult} from "../../../src/review/march/march-game-result.js";

const root=new URL("../../../",import.meta.url);
const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
const distance=(a,b)=>Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1]);
const plans={
  "lower left":[[21,20],[19,20],[19,19],[18,19],[18,18]],
  "lower right":[[23,20],[25,20],[25,19],[26,19],[26,18]],
  "upper left":[[21,24],[20,24],[19,25],[18,26]],
  "upper right":[[23,24],[24,24],[25,25],[26,26]],
  "two wings":[[23,22],[23,20],[21,20],[21,22],[23,22],[23,24],[21,24],[21,22]]
};

// All choices in the bounded tree are played. Longer targeted games rank
// legal rook turns by distance to a declared waypoint, visit count and
// physical captures. A captured rook leaves Black its original king shuttle.
function reachedPhase(phase,stage,captured){
  return phase==="lower exit"&&stage==="bishop-lock"||
    phase==="first lock"&&stage==="bishop-lock"&&captured==="pawnsB"||
    phase==="HALT"&&stage==="halt";
}

async function playPlan(f,position,original,first,waypoints,maxTurns,invariants,rookMoves,patrolUntil=null,alreadyReached=false){
  const game=forkMarchGame(position),visits=new Map(),moves=[];
  invariants.inheritCheckedHistory(position,game);
  let rook=original,goal=0,maxRun=0,run=0,patrolling=!!patrolUntil&&!alreadyReached,attackPly=alreadyReached?position.history.length:null;
  for(let turn=0;turn<maxTurns&&!game.outcome;turn++){
    let target;
    if(patrolling&&rook){
      target=f.at([f.local(rook)[0]===21?23:21,22]);
      assert.ok((await rookMoves(game,rook)).some(to=>same(to,target)),"The patrol rank is blocked.");
    }else if(!turn&&!patrolUntil)target=first;
    else if(rook){
      const local=f.local(rook);
      if(same(local,waypoints[goal]))goal=(goal+1)%waypoints.length;
      let best=Infinity;
      for(const to of await rookMoves(game,rook)){
        const n=visits.get(to.join())??0,capture=await game.pieceAt(...to);
        const score=distance(f.local(to),waypoints[goal])+2*n-(capture?.endsWith("W")?1:0);
        if(score<best){best=score;target=to;}
      }
    }
    const black=target?[rook,target]:await f.kingWait(game);
    const played=await game.move(...black);
    assert.ok(played.ok,played.message);
    moves.push(simple(game.history.at(-1)));
    if(target){rook=target;visits.set(target.join(),(visits.get(target.join())??0)+1);maxRun=Math.max(maxRun,++run);}else run=0;
    if(game.outcome)break;
    const w=await f.policy.propose(game);
    if(!w.ok||w.priorInvariantFailure)return {outcome:"blocked",reason:w.reason,violation:w.analysis?.violations?.[0],moves,maxRun};
    assert.ok((await f.policy.play(game,w)).ok);
    moves.push(simple(game.history.at(-1),w.marchStage));
    if(rook&&w.captured==="rooksB"&&same(w.to,rook))rook=null;
    if(patrolling&&reachedPhase(patrolUntil,w.marchStage,w.captured)){
      patrolling=false;attackPly=game.history.length;
    }
  }
  const outcome=marchGameResult(game)??"turn limit";
  return {outcome,moves,maxRun,rookSurvived:!!rook,...(patrolUntil?{patrolUntil,attackPly}:{})};
}

function simple(m,stage){
  return {from:m.from,to:m.to,piece:m.piece,...(m.captured?{captured:m.captured}:{}),...(stage?{stage}:{})};
}

export async function probeHandoff(options,runtime,{crossingRookFixture,crossingRookMoves,probeRookTree}){
  const f=await crossingRookFixture(false),read=async name=>JSON.parse(await readFile(new URL("src/data/"+name+".json",root)));
  try{
    const four=expandFourStateMarch(await read("march-four-interiors")),wire=await read("march-crossing-rooks");
    const record=crossingRookGames(four,wire).find(g=>g.record.id==="four-state-machine-ply-153-rook-patrol").record;
    const lower=record.activations.find(a=>same(a.componentOrigin,record.crossingOrigin)&&a.queenOrigin[1]-record.crossingOrigin[1]<18);
    assert.ok(lower,"The physical patrol must activate the lower crossing wall.");
    const start=Number(options.start??lower.ply),depth=Number(options.depth??4),limit=Number(options.limit??250),turns=Number(options.turns??70);
    assert.ok([start,depth,limit,turns].every(n=>Number.isSafeInteger(n)&&n>0)&&start>=lower.ply&&start<record.prefix+record.moves.length);
    const position=f.position(record.prefix);
    let rook=f.original;
    for(const move of record.moves.slice(0,start-record.prefix)){
      const played=await position.move(move.from,move.to);
      assert.ok(played.ok,played.message);
      const actual=position.history.at(-1);
      assert.equal(actual.piece,move.piece);assert.equal(actual.captured??null,move.captured??null);
      if(actual.piece==="rooksB"&&same(actual.from,rook))rook=actual.to;
      else assert.ok(actual.captured!=="rooksB"||!same(actual.to,rook),"The original crossing rook has already been taken.");
    }
    assert.equal(position.turn,"B");
    assert.equal(await position.pieceAt(...rook),"rooksB");
    const invariants=await f.policy.worldInvariants(),optionsTested={start,depth,limit,turns};
    assert.ok((await invariants.inspect(position)).ok);
    const result={game:record.id,source:wire.fullSha256,runtime,options:optionsTested,activation:lower.ply,rook,plans,samples:[]};
    const late=Object.hasOwn(options,"late-attacks");
    if(!late&&!Object.hasOwn(options,"lines-only")){
      const fixture={...f,position:()=>forkMarchGame(position)};
      result.tree=await probeRookTree(fixture,{start,depth,limit,initialRook:rook,stopAtLowerActivation:false,verbose:true});
      console.log("Handoff tree",JSON.stringify(result.tree));
    }
    if(late){
      for(const phase of ["lower exit","first lock","HALT","king capture"]){
        for(const plan of phase==="king capture"?["patrol"]:["lower left","lower right"]){
          const points=plan==="patrol"?[]:[[plan==="lower left"?21:23,22],...plans[plan]];
          const alreadyReached=record.moves.slice(lower.ply-record.prefix,start-record.prefix)
            .some(m=>reachedPhase(phase,m.stage,m.captured));
          const trial=await playPlan(f,position,rook,null,points,turns,invariants,crossingRookMoves,phase,alreadyReached);
          result.samples.push({plan,...trial});
        }
      }
    }else if(!Object.hasOwn(options,"tree-only")){
      const choices=[...await crossingRookMoves(position,rook),null];
      for(const first of choices){
        for(const [plan,points] of Object.entries(plans)){
          const trial=await playPlan(f,position,rook,first,points,turns,invariants,crossingRookMoves);
          result.samples.push({first:first?f.local(first):null,plan,...trial});
        }
        console.log("Handoff samples",result.samples.length,"of",choices.length*Object.keys(plans).length);
      }
    }
    const final=await collectionFingerprint();
    if(runtime.sha256!==final)result.finishedRuntimeSha256=final;
    const bytes=JSON.stringify(result)+"\n",digest=createHash("sha256").update(bytes).digest("hex");
    const dir=new URL("audit-results/victory-march/crossing-rook/",root);
    await mkdir(dir,{recursive:true});await writeFile(new URL(digest+".json",dir),bytes);
    const wins=result.samples.filter(s=>s.outcome==="White captured the king").length;
    console.log(JSON.stringify({digest,start,tree:result.tree,samples:result.samples.length,wins,
      maxConsecutiveRookMoves:Math.max(0,...result.samples.map(s=>s.maxRun)),survivingRooks:result.samples.filter(s=>s.rookSurvived).length,
      sampleFailures:result.samples.filter(s=>s.outcome!=="White captured the king").map(s=>[s.first,s.plan,s.outcome,s.reason])}));
    if(result.tree?.failures.length||wins!==result.samples.length)process.exitCode=1;
  }finally{f.policy.dispose();}
}
