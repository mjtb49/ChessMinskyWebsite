import {createHash} from "node:crypto";
import {mkdir, writeFile} from "node:fs/promises";
import {captureBranchBoard} from "../../../src/review/march/captures/march-capture-branch.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {choicesAfterWhite} from "../fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {checkRoot, loadGames, replayGame} from "./probe-march-counterplay.js";

const starts={
  "reported-jzdec":153,"reported-four-state-clock":217,"black-pipe-side":145,"jz-pipe-side":225,
  "number-9-register":203,"kingless-crossing":179,"kingless-after-exchange":179,"collatz-20-jz-branch":207,
  "three-register-lower":159,"two-halts-right":139,"nice-5-roof":173,"black-input-bypass":177,
  "collatz-20-jz-entry":325,"nice-5-logic":167,"jz-bypass":213,"register-raid":141,
  "repeated-raids":113,"three-register-logic":109,
};
const same=(a,b)=>a?.[0]===b?.[0] && a?.[1]===b?.[1];
const key=m=>m.from+">"+m.to;
const value={kingsW:100,queensW:9,rooksW:5,bishopsW:3,knightsW:3,pawnsW:1};
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const success=new Set(["White king capture","Bishop-lock pawn capture"]);
const remaining=process.argv.includes("--remaining");
const settings={depth:remaining?24:16,tail:260,width:1,radius:5,scope:"contact",offers:"travellers",checkBlackKingCapture:true};

function distinct(moves){
  return [...new Map(moves.filter(Boolean).map(m=>[key(m),m])).values()];
}

// A recorded move or physical wait can use a surviving register outside
// the generated contact squares. Preserve all the roles of the actual move.
function markRegisters(board,eligible){
  const positions=machineSnapshot(board.store.manifest,board.history).positions.slice(1);
  for(const move of eligible){
    if(move.piece!=="queensB" || move.register!==undefined)continue;
    const register=positions.findIndex(at=>same(at,move.from));
    if(register>=0){move.register=register;move.families.push("register");}
  }
  return positions;
}

// Keep early registers and move types represented even when their immediate
// captures are fewer than the arrivals beside a very long queen leg.
function survivingMoves(sweep){
  const groups=new Map();
  for(const leaf of sweep.leaves){
    if(leaf.outcome!=="Continuation bound")continue;
    const [black,white]=leaf.moves;
    if(white.captured==="queensB" && same(white.to,black.to))continue;
    const kind=black.offeredTo?.length?"offered":black.captured?"capture":black.interposition?"block":"quiet";
    const group=black.register+"/"+kind;
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push(black);
  }
  const priority=m=>[Boolean(m.offeredTo?.length),value[m.captured]??0,Boolean(m.interposition)];
  const order=(a,b)=>{const x=priority(a),y=priority(b);return y[0]-x[0]||y[1]-x[1]||y[2]-x[2]||key(a).localeCompare(key(b),"en");};
  for(const bucket of groups.values())bucket.sort(order);
  return [...groups.values()].flatMap(bucket=>{
    if(bucket[0].offeredTo?.length)return remaining?[]:bucket;
    return remaining?bucket.slice(1):bucket.slice(0,1);
  }).sort(order);
}

// After a register survives White's response, revisit its actual departure
// and arrival squares. The original identity and both paths must still exist.
async function revisit(board,opening,position,target,eligible){
  if(!position || same(position,target))return null;
  const captured=await board.pieceAt(...target);
  if(captured?.endsWith("B") || !await board.validatePattern("queensB",position,target,captured))return null;
  const present=eligible.find(m=>same(m.from,position)&&same(m.to,target));
  if(present)return present;
  const move={from:position,to:target,piece:"queensB",captured,register:opening.register,families:["register"]};
  eligible.push(move);
  return move;
}

function pressure(opening){
  return async(board,ref,options,leg,wait,trace)=>{
    const turn=trace.length/2;
    if(!turn)return {eligible:[opening],selected:[opening]};
    const {eligible}=await choicesAfterWhite(board,ref,options,leg,wait);
    const position=markRegisters(board,eligible)[opening.register];
    const returned=await revisit(board,opening,position,opening.from,eligible);
    const renewed=await revisit(board,opening,position,opening.to,eligible);
    if(turn===1 && opening.offeredTo?.length)return {eligible,selected:eligible};
    const visits=new Set(trace.filter(m=>m.piece.endsWith("B")).map(key));
    const score=m=>100*(value[m.captured]??0)+20*Number(Boolean(m.offeredTo?.length))+8*Number(Boolean(m.interposition))-
      60*Number(visits.has(key(m)));
    const ranked=[...eligible].sort((a,b)=>score(b)-score(a)||key(a).localeCompare(key(b),"en"));
    const original=ranked.find(m=>m.register===opening.register && m.captured);
    const other=ranked.find(m=>m.register!==undefined && m.register!==opening.register);
    const local=ranked.find(m=>m.families.includes("local"));
    const waiting=ranked.find(m=>m.families.includes("wait"));
    if(turn===1)return {eligible,selected:distinct([returned,original,other,local,waiting])};
    // On the first turn following an actual retreat, try the same file or
    // diagonal again. Later choose between a fresh local attack and another
    // register, retaining a physical waiting move if neither survives.
    const branch=trace[2];
    const again=turn===2 && branch.register===opening.register && same(branch.to,opening.from);
    const alternatives=turn%3===0?[local,other,original]:turn%3===1?[other,original,local]:[original,local,other];
    const selected=ranked.find(m=>m.captured==="kingsW") || (again&&renewed) || alternatives.find(Boolean) || waiting;
    return {eligible,selected:selected?[selected]:[]};
  };
}

const ids=process.argv.slice(2).filter(id=>id!=="--remaining");
if(!ids.length)ids.push(...Object.keys(starts));
if(ids.some(id=>!Object.hasOwn(starts,id)))throw Error("Unknown register-withdrawal game");
const {library,inputs}=await loadGames(),runtime=await physicalProbeFingerprint(import.meta.url);
const campaign=remaining?"register-withdrawals-remaining":"register-withdrawals";
const directory=new URL("../../../audit-results/victory-march/"+campaign+"/"+runtime+"/",import.meta.url);
await mkdir(directory,{recursive:true});
for(const id of ids){
  const firstExchange=id==="kingless-after-exchange";
  const replay=await replayGame(firstExchange?"kingless-crossing":id,library);
  let {game,moves,seedSha256}=replay,start=starts[id];
  const strategy=new WhiteStrategy(game.store);
  try{
    const setup=[];
    if(firstExchange){
      game=captureBranchBoard(game,start);
      const attack=await game.move([-301,-1022],[75,-646]);
      if(!attack.ok)throw Error(attack.message);
      const reply=await strategy.propose(game);
      if(!reply.ok||reply.captured!=="queensB")throw Error("Expected the first offered register to fall");
      if(!(await strategy.play(game,reply)).ok)throw Error("Could not play first register capture");
      setup.push(...game.history.slice(start).map(({from,to,piece,captured})=>({from,to,piece,captured})));
      start=game.history.length;
      moves=game.history;
    }
    const probe=async(board,ref,options,leg,wait)=>{
      const {eligible}=await choicesAfterWhite(board,ref,options,leg,wait);
      markRegisters(board,eligible);
      const registers=eligible.filter(m=>m.register!==undefined);
      if(!registers.length)throw Error("No register move at "+id+" "+start);
      return {eligible:registers,selected:registers};
    };
    const sweep=await checkRoot(game,moves,start,{...settings,depth:1,tail:0},strategy,probe);
    const openings=survivingMoves(sweep),extended=[];
    for(const opening of openings){
      extended.push(await checkRoot(game,moves,start,settings,strategy,pressure(opening)));
      console.log(id,key(opening),extended.at(-1).outcomes);
    }
    if(runtime!==await physicalProbeFingerprint(import.meta.url))throw Error("Runtime changed during the probe");
    const bytes=JSON.stringify({id,start,setup,inputs,runtime,seedSha256,node:process.version,settings,sweep,extended});
    const digest=sha(bytes);
    await writeFile(new URL(id+"-"+digest+".json",directory),bytes,{flag:"wx"}).catch(e=>{if(e.code!=="EEXIST")throw e;});
    console.log(id,"first replies",sweep.outcomes,"extended roots",extended.length,digest);
    if(sweep.leaves.some(l=>!success.has(l.outcome)&&l.outcome!=="Continuation bound") ||
      extended.some(r=>r.leaves.some(l=>!success.has(l.outcome))))process.exitCode=1;
  }finally{strategy.dispose();}
}
