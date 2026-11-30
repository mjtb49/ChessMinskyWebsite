import {createHash} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {clockPawnPosition} from "../../../src/chess/clock-pawn.js";
import {findWhiteKingCapture} from "../../../src/chess/king-squares.js";
import {forkMarchGame} from "../../../src/march/victory-march-history.js";
import {MARCH_CLOCK_RESET_HALFMOVES as threshold} from "../../../src/march/victory-march.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {marchTravellingSquares} from "../../../src/march/routes/victory-march-route.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";
import {captureBranchBoard} from "../../../src/review/march/captures/march-capture-branch.js";
import {queenBends} from "../../../src/strategy/black/queen-bends.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {clockPressureRelease} from "../fixtures/march-clock-pressure-roots.js";
import {localCandidates,registerCandidates} from "../fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {checkRoot,loadGames,replayGame} from "./probe-march-counterplay.js";

const cases={"release-entrance":null,"release-exit":null,"reported-four-state-clock":227,"clock-gate":167,"two-halts-right":213,"kingless-crossing":193};
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const key=m=>m.from+">"+m.to;
const same=(a,b)=>a?.join()===b?.join();
const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const describe=m=>({from:m.from,to:m.to,piece:m.piece,captured:m.captured??null,stage:m.marchStage??null,role:m.role??null});
const baseSettings={localOnly:true,offers:"travellers",scope:"contact",radius:2};

async function playPair(board,black,policy){
  const inv=await policy.worldInvariants();
  if(!(await board.move(black.from,black.to)).ok)throw Error("Illegal preparation "+key(black));
  const afterBlack=await inv.inspect(board);
  if(!afterBlack.ok)throw Error(afterBlack.reason);
  const reply=await policy.propose(board);
  if(!reply.ok||!(await policy.play(board,reply)).ok)throw Error("Missing preparation reply: "+reply.reason);
  const afterWhite=await inv.inspect(board);
  if(!afterWhite.ok)throw Error(afterWhite.reason);
}

async function dueRoot(base,start,block,policy){
  const original=captureBranchBoard(base,start),pawn=clockPawnPosition(base.store.manifest,original.history);
  const push=[pawn[0],pawn[1]+1],plans=[];
  if(block){
    for(const from of machineSnapshot(base.store.manifest,original.history).positions.slice(1).filter(Boolean)){
      for(const to of queenBends(from,push)){
        if(await original.pieceAt(...to)||!await original.validatePattern("queensB",from,to,null))continue;
        plans.push([{from,to},{from:to,to:push}]);
      }
    }
  }else plans.push([]);
  // Accept only a physically completed staging sequence with a surviving
  // blockader. The live responder decides every intervening White move.
  for(const plan of plans){
    const board=forkMarchGame(original);
    let ok=true;
    for(const move of plan){
      if(await board.pieceAt(...move.from)!=="queensB"||await board.pieceAt(...move.to)||
          !await board.validatePattern("queensB",move.from,move.to,null)){ok=false;break;}
      await playPair(board,move,policy);
    }
    if(!ok)continue;
    for(let turn=0;board.halfmoves<threshold && turn<8 && !board.outcome;turn++){
      const wait=await proposeDeviatorWait(board);
      if(!wait?.from)break;
      await playPair(board,wait,policy);
    }
    if(board.halfmoves===threshold && (!block||await board.pieceAt(...push)==="queensB"))return board;
  }
  throw Error("Could not physically reach clock "+threshold+" with block="+block);
}

async function inventory(board,wait,policy){
  const march=await victoryMarchState(board),last=board.history.at(-1);
  const parts=new Map(),nearest=new Map(),add=p=>p&&parts.set(p.slice(1,4).join(),p);
  add(march.part);
  for(const [x,y] of [last.from,last.to])for(const p of await board.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y}))add(p);
  for(const p of board.store.manifest.overview.components){
    const source=board.store.templates[p[0]].source;
    if(!/bishop_lock|fifty_move_rule_gate|halt_state_top|transition_(entrance|exit).*white_input/.test(source))continue;
    const score=distance(p.slice(1,3),last.to),old=nearest.get(source);
    if(!old||old.score>score)nearest.set(source,{p,score});
  }
  for(const {p} of nearest.values())add([null,...p]);
  const local=await localCandidates(board,parts.values());
  const probe=forkMarchGame(board);
  let leg=null;
  if(wait?.from && (await probe.move(wait.from,wait.to)).ok && !probe.outcome){
    probe.halfmoves=0;
    const normal=await policy.propose(probe);
    if(normal.ok&&normal.piece==="queensW")leg=normal;
  }
  const pawn=clockPawnPosition(board.store.manifest,board.history);
  const targets=[last.from,last.to,...(pawn?[pawn,[pawn[0],pawn[1]+1]]:[])];
  const registers=await registerCandidates(board,targets,baseSettings.radius,leg,marchTravellingSquares(board,march));
  const unique=new Map();
  for(const move of [...local,...registers]){
    const families=[move.family];
    if(move.offeredTo?.length)families.push("register offer");
    if(move.interposition)families.push("interposition");
    unique.set(key(move),{...move,families});
  }
  if(wait?.from){
    const old=unique.get(key(wait));
    if(old)old.families.push("wait");
    else unique.set(key(wait),{...wait,piece:await board.pieceAt(...wait.from),families:["wait"]});
  }
  return [...unique.values()];
}

function checkingPolicy(policy,observations){
  return {worldInvariants:()=>policy.worldInvariants(),play:(b,p)=>policy.play(b,p),async propose(board){
    const actual=await policy.propose(board);
    if(board.halfmoves<threshold || !actual.ok)return actual;
    const control=forkMarchGame(board);control.halfmoves=0;
    const normal=await policy.propose(control),win=await findWhiteKingCapture(board);
    const last=board.history.at(-1),registers=machineSnapshot(board.store.manifest,board.history).positions.slice(1);
    const register=p=>p.captured==="queensB"&&registers.some(at=>same(at,p.to));
    let issue=null;
    if(win && actual.captured!=="kingsB")issue="Missed king capture";
    else if(normal.ok && register(normal) && actual.captured!=="kingsB"&&!register(actual))issue="Missed register capture";
    else if(normal.ok && normal.captured && !actual.captured)issue="Replaced an ordinary capture with a noncapture";
    observations.push({black:key(last),ply:board.history.length,clock:board.halfmoves,
      actual:describe(actual),control:normal.ok?describe(normal):{reason:normal.reason},issue});
    return issue?{ok:false,reason:issue}:actual;
  }};
}

function representatives(sweep){
  const choices=new Map(sweep.nodes[0].candidates.map(m=>[key(m),m])),groups=new Map();
  for(const leaf of sweep.leaves){
    const [black,white]=leaf.moves;
    if(!black||!white)continue;
    const m=choices.get(key(black));
    const kind=m.offeredTo?.length?"register offer":m.interposition?"interposition":m.register!==undefined?"register "+(m.captured??"arrival"):
      m.families.includes("local")?"local "+m.piece+" "+(m.captured??"quiet"):"wait";
    const family=kind+" / "+(white.captured??white.stage??white.piece);
    if(!groups.has(family))groups.set(family,key(m));
  }
  const ranked=[...groups].sort(([ka],[kb])=>Number(!/register offer|interposition|queensB|kingsB/.test(ka))-
    Number(!/register offer|interposition|queensB|kingsB/.test(kb))||ka.localeCompare(kb,"en"));
  return new Set(ranked.slice(0,10).map(([,id])=>id));
}

// Sample different second challenges once their actual responses are known.
// Each surviving first prefix contributes at most one long continuation.
function alternateTails(report,previous){
  const usedPrefixes=new Set(),usedFamilies=new Set(),tails=new Map();
  const choices=report.leaves.filter(l=>l.outcome==="Continuation bound"&&l.moves.length===4)
    .filter(({moves:[first,,second]})=>key(second)!==previous.get(key(first)));
  const family=({moves:[,,m,w]})=>[
    m.offeredTo?.length?"offer":m.interposition?"interposition":m.families.includes("local")?m.component+"/"+m.interior:m.families[0],
    m.piece,m.captured??"quiet",w.captured??w.stage??w.piece
  ].join(" ");
  const rank=({moves:[,,m]})=>m.captured==="queensW"?0:m.interposition?1:m.offeredTo?.length?2:m.captured?3:4;
  choices.sort((a,b)=>rank(a)-rank(b)||family(a).localeCompare(family(b),"en"));
  for(const leaf of choices){
    const [first,,second]=leaf.moves,id=key(first),group=family(leaf);
    if(usedPrefixes.has(id)||usedFamilies.has(group))continue;
    usedPrefixes.add(id);usedFamilies.add(group);tails.set(id,key(second));
    if(tails.size===4)break;
  }
  return tails;
}

function followupChallenges(eligible,trace){
  const [,,second,white]=trace;
  const rank=m=>m.captured==="kingsW"?0:m.captured&&same(m.to,white.to)?1:m.captured==="queensW"?2:
    m.offeredTo?.length?3:m.interposition?4:m.captured?5:6;
  const ranked=eligible.slice().sort((a,b)=>rank(a)-rank(b)||key(a).localeCompare(key(b),"en"));
  // Try to pursue with the surviving actor and to switch to an independent
  // actor. White's physical reply may have removed the first option.
  return [ranked.find(m=>same(m.from,second.to)),ranked.find(m=>!same(m.from,second.to))].filter(Boolean);
}

const allSeconds=process.argv.includes("--all-seconds");
const allThirds=process.argv.includes("--all-thirds");
const clockLimits=process.argv.includes("--clock-limits");
if([allSeconds,allThirds,clockLimits].filter(Boolean).length>1)throw Error("Choose one clock-fork campaign");
const ids=process.argv.slice(2).filter(s=>!["--all-seconds","--all-thirds","--clock-limits"].includes(s));
if(!ids.length)ids.push(...Object.keys(cases));
const runtime=await physicalProbeFingerprint(import.meta.url),{library,inputs}=await loadGames();
const campaign=clockLimits?"clock-limits":allThirds?"clock-third-replies":allSeconds?"clock-second-replies":"clock-forks";
const out=new URL("../../../audit-results/victory-march/"+campaign+"/"+runtime+"/",import.meta.url);
await mkdir(out,{recursive:true});
for(const id of ids){
  if(!Object.hasOwn(cases,id))throw Error("Unknown game "+id);
  const release=cases[id]===null;
  const seed=release?await clockPressureRelease(id):await replayGame(id,library);
  const policy=new WhiteStrategy(seed.game.store);
  try{
    for(const prep of release?["open","blocked"]:["conditioned"]){
      const base=release?await dueRoot(seed.game,seed.starts[prep==="open"?2:1],prep==="blocked",policy):
        captureBranchBoard(seed.game,cases[id]);
      if(!release)base.halfmoves=threshold;
      const start=base.history.length,observations=[];
      const settings={...baseSettings,checkBlackKingCapture:allSeconds||allThirds||clockLimits};
      const wait=await proposeDeviatorWait(base),first=await inventory(base,wait,policy);
      const checked=checkingPolicy(policy,observations);
      if(allThirds||clockLimits){
        const {probeClockFollowups,probeClockLimits}=await import("./clock-fork-followups.js");
        const result=clockLimits?await probeClockLimits({base,first,settings,checked,threshold}):
          await probeClockFollowups({id,prep,base,first,settings,checked,
          enumerate:(board,wait)=>inventory(board,wait,policy),previousChoices:followupChallenges});
        const bytes=JSON.stringify({id,prep,start,threshold,runtime,inputs,seedSha256:seed.seedSha256,
          prepMoves:release?base.history.slice(seed.starts[prep==="open"?2:1]).map(describe):[],
          node:process.version,settings,observations,...result});
        const sha=hash(bytes);
        await writeFile(new URL([id,prep,sha].join("-")+".json",out),bytes);
        const summary=clockLimits?result.errors.length+" limit errors":
          [result.thirds,result.fourths,result.tails].filter(Boolean).map(r=>r.outcomes);
        console.log(id,prep,summary,sha);
        continue;
      }
      const sweep=await checkRoot(base,base.history,start,{...settings,depth:1,tail:0},checked,
        ()=>({eligible:first,selected:first}));
      const picked=representatives(sweep);
      const previous=new Map(),secondByFirst=new Map();
      const continuations=await checkRoot(base,base.history,start,{...settings,depth:2,tail:allSeconds?0:220},checked,
        async(board,ref,options,leg,nextWait,trace)=>{
          if(!trace.length)return {eligible:first,selected:first.filter(m=>picked.has(key(m)))};
          const eligible=await inventory(board,nextWait,policy),last=board.history.at(-1);
          const score=m=>m.captured==="kingsW"?9:same(m.to,last.to)&&m.captured?8:m.offeredTo?.length?7:m.interposition?6:
            m.captured==="queensW"?5:m.captured?4:m.families.includes("local")?2:1;
          const ranked=eligible.slice().sort((a,b)=>score(b)-score(a)||key(a).localeCompare(key(b),"en"));
          if(allSeconds&&ranked.length){
            previous.set(key(trace[0]),key(ranked[0]));
            secondByFirst.set(key(trace[0]),eligible);
          }
          return {eligible,selected:allSeconds?eligible:ranked.slice(0,1)};
        });
      let alternate;
      if(allSeconds){
        const tails=alternateTails(continuations,previous);
        if(tails.size)alternate=await checkRoot(base,base.history,start,{...settings,depth:3,tail:220},checked,
          async(board,ref,options,leg,nextWait,trace)=>{
            if(!trace.length)return {eligible:first,selected:first.filter(m=>tails.has(key(m)))};
            if(trace.length===2){
              const id=key(trace[0]),eligible=secondByFirst.get(id);
              return {eligible,selected:eligible.filter(m=>key(m)===tails.get(id))};
            }
            const eligible=await inventory(board,nextWait,policy);
            return {eligible,selected:followupChallenges(eligible,trace)};
          });
      }
      const data=JSON.stringify({id,prep,start,threshold,runtime,inputs,seedSha256:seed.seedSha256,
        prepMoves:release?base.history.slice(seed.starts[prep==="open"?2:1]).map(describe):[],
        node:process.version,observations,sweep,continuations,...(allSeconds?{previous:Object.fromEntries(previous),alternate}: {})});
      const sha=hash(data);
      try{await writeFile(new URL([id,prep,sha].join("-")+".json",out),data,{flag:"wx"});}
      catch(error){if(error.code!=="EEXIST")throw error;}
      console.log(JSON.stringify({id,prep,sha,eligible:first.length,sweep:sweep.outcomes,tail:continuations.outcomes,due:observations.length}));
      const endpoints=["White king capture","Bishop-lock pawn capture"];
      if(sweep.leaves.some(l=>![...endpoints,"Continuation bound"].includes(l.outcome))||
        continuations.leaves.some(l=>!endpoints.includes(l.outcome)&&!(allSeconds&&l.outcome==="Continuation bound"))||
        alternate?.leaves.some(l=>!endpoints.includes(l.outcome)))process.exitCode=1;
    }
  }finally{policy.dispose();}
}
if(runtime!==await physicalProbeFingerprint(import.meta.url))throw Error("Runtime changed during probe");
