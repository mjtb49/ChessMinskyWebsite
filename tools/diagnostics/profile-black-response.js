import {readFile} from "node:fs/promises";
import {PositionStore} from "../../src/chess/position-store.js";
import {SparseGame} from "../../src/chess/game.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {MachineStrategy,ReviewedBlackOpponent} from "../../src/strategy/black/machine-strategy.js";
import {machineSnapshot} from "../../src/playback/abstract-machine.js";

const name=process.argv[2]??"game-simulator";
const samples=Number(process.argv[4]??1);
if(!Number.isSafeInteger(samples)||samples<1)throw new Error("Provide a positive number of response samples.");
const destination=process.argv[5]?.split(",").map(Number);
if(destination && (destination.length!==2 || !destination.every(Number.isSafeInteger)))throw new Error("Provide a destination as x,y.");
const root=new URL(`../../src/data/positions/${name}/`,import.meta.url);
const manifest=JSON.parse(await readFile(new URL("manifest.json",root)));
const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))});
const raw=await readFile(new URL("../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
const start=performance.now();
const store=new PositionStore(manifest,templates,root.href.replace(/\/$/,"")),game=new SparseGame(store);
const playback=await MachinePlayback.attach(game,{validateMoves:false,requireWhiteInput:true,lockHistory:true});
const strategy=new MachineStrategy(store,raw),opponent=new ReviewedBlackOpponent(strategy);
console.log(name,`${manifest.states.length} states; attached in ${(performance.now()-start).toFixed(0)} ms`);
for(let i=0;i<Number(process.argv[3]??0);i++){
  if(playback.needsWhiteInput)playback.confirmWhiteInput(1);
  const result=await playback.next(null,playback.needsInput?"1":null);
  if(!result.ok)throw new Error(result.message);
}
if(game.turn!=="W")throw new Error("Choose an even main-line move count");
const stats=new Map();
for(const [label,prototype,names] of [
  ["strategy",MachineStrategy.prototype,["at","context","analyze","catalogue","placements","guardedJzCaptures"]],
  ["opponent",ReviewedBlackOpponent.prototype,["propose","hasLoosePawn","criticalThreats","pawnGuarded","defendFifty","prescribedDefense","safeWait","nextLock","guarded","verifyCertificate"]],
  ["store",PositionStore.prototype,["firstOccupiedOnSegment","firstOccupiedOnRay","staticPieceAt","ensureBounds","componentsFor"]],
  ["game",SparseGame.prototype,["slidingRayLimits"]],
])for(const name of names){
  const original=prototype[name];
  prototype[name]=async function(...args){const start=performance.now();try{return await original.apply(this,args);}finally{
    const key=`${label}.${name}`,s=stats.get(key)??{calls:0,ms:0};s.calls++;s.ms+=performance.now()-start;stats.set(key,s);
  }};
}
const queen=machineSnapshot(store.manifest,game.history).positions[0];
const expected=playback.choices[0]?.to;
let moved=false;
const candidates=destination?[destination]:[[0,1],[0,-1],[1,0],[-1,0],[1,1],[-1,-1]].map(([dx,dy])=>[queen[0]+dx,queen[1]+dy]);
for(const to of candidates){
  if(expected?.every((v,i)=>v===to[i]))continue;
  if((await game.move(queen,to)).ok){console.log("Deviation",queen,"->",to);moved=true;break;}
}
if(!moved)throw new Error("No local deviation found");
stats.clear();
const reply=await opponent.propose(game,playback);
console.log("Response",JSON.stringify({ok:reply.ok,from:reply.from,to:reply.to,reason:reply.reason}));
console.log("Inclusive method timings overlap; opponent.propose is total response time.");
console.table([...stats].map(([method,s])=>({method,calls:s.calls,ms:Math.round(s.ms)})).sort((a,b)=>b.ms-a.ms));
if(samples>1){
  const times=[];
  for(let i=1;i<samples;i++){
    const start=performance.now(),next=await opponent.propose(game,playback);
    times.push(+(performance.now()-start).toFixed(3));
    if(next.ok!==reply.ok||String(next.from)!==String(reply.from)||String(next.to)!==String(reply.to)||next.reason!==reply.reason)
      throw new Error("The repeated response differs from the original selection");
  }
  console.log("Repeated selections (ms)",JSON.stringify(times));
}
