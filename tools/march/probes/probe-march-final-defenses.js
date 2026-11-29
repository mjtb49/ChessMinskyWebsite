import {createHash} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {findBlackKingCapture,findWhiteKingCapture,knightOffsets,originalKingSquares} from "../../../src/chess/king-squares.js";
import {forkMarchGame} from "../../../src/march/victory-march-history.js";
import {originalMarchSquare} from "../../../src/march/victory-march-state.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {interiorActors} from "../fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {checkRoot,loadGames,replayGame} from "./probe-march-counterplay.js";

const neighbors=[[0,1],[0,-1],[1,0],[-1,0],[1,1],[-1,-1],[1,-1],[-1,1]];
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const defaults={depth:2,tail:80,localOnly:true,offers:"travellers",offsets:[2,6,18,48],pathLimit:40,retreatRadius:3};

// Look towards the board from a destination. A slider, king or pawn can
// arrive only from a nearest occupied ray square. Knights have eight origins.
export async function blackArrivals(board,to) {
  const captured=await board.pieceAt(...to);
  if(captured?.endsWith("B"))return [];
  const origins=(await board.slidingRayLimits(to,"queensW")).filter(ray=>ray.capture).map(ray=>ray.blockerSquare);
  for(const [dx,dy] of knightOffsets){
    const from=[to[0]+dx,to[1]+dy];
    if(from.every(Number.isSafeInteger)&&await board.pieceAt(...from)==="knightsB")origins.push(from);
  }
  const result=[];
  for(const from of origins){
    const piece=await board.pieceAt(...from);
    if(piece?.endsWith("B")&&await board.validatePattern(piece,from,to,captured))result.push({from,to,piece,captured});
  }
  return result;
}

async function originalActor(board,move,registers) {
  const register=registers.findIndex(at=>at?.join()===move.from.join());
  if(register>=0 && move.piece==="queensB")return {register};
  const at=originalMarchSquare(board,move.from,move.piece);
  if(!at)return {};
  const [x,y]=at;
  for(const [,id,ox,oy] of await board.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y})){
    const template=board.store.templates[id],origin=[x-ox,y-oy];
    if(template.pieceMap.get(origin.join())!==move.piece)continue;
    const actor=interiorActors(template).find(a=>a.origin.join()===origin.join() && a.piece===move.piece);
    return {component:template.source,placement:[ox,oy],origin,interior:actor?.interior??"outside"};
  }
  return {};
}

function counterplay(strategy,observations){
  return async (board,reference,options,_leg,wait,trace)=>{
    const candidates=new Map();
    function include(move,family){
      const key=move.from+">"+move.to,existing=candidates.get(key);
      if(existing){if(!existing.families.includes(family))existing.families.push(family);}
      else candidates.set(key,{...move,families:[family]});
    }
    async function movesFrom(from,family){
      const piece=await board.pieceAt(...from);
      if(!piece?.endsWith("B"))return;
      const steps=piece==="knightsB"?knightOffsets:neighbors;
      const destinations=steps.map(([dx,dy])=>[from[0]+dx,from[1]+dy]);
      if(["bishopsB","rooksB","queensB"].includes(piece))for(const ray of await board.slidingRayLimits(from,piece)){
        for(let n=2;n<=Math.min(ray.distance,options.retreatRadius);n++)destinations.push([from[0]+n*ray.dx,from[1]+n*ray.dy]);
        if(ray.capture)destinations.push(ray.blockerSquare);
      }
      for(const to of destinations){
        if(!to.every(Number.isSafeInteger))continue;
        const captured=await board.pieceAt(...to);
        if(!captured?.endsWith("B")&&await board.validatePattern(piece,from,to,captured))include({from,to,piece,captured},family);
      }
    }
    // A geometric query on the unchanged board identifies a king already
    // under attack. The nonterminal prediction uses an actual physical wait.
    const shadow=forkMarchGame(board);
    shadow.turn="W";
    const threat=await findWhiteKingCapture(shadow);
    let predicted=threat;
    if(!predicted&&wait?.from){
      const control=forkMarchGame(board);
      const result=await control.move(wait.from,wait.to);
      if(!result.ok)throw Error("Invalid control wait: "+result.message);
      if(!control.outcome){
        const reply=await strategy.propose(control);
        if(reply.ok)predicted=reply;
      }
    }
    const blackWin=await findBlackKingCapture(board);
    if(blackWin)include(blackWin,"capture White king");
    const kings=new Map((await originalKingSquares(board.store,"B")).map(at=>[at.join(),at]));
    for(const [square,piece] of board.dynamic)if(piece==="kingsB")kings.set(square,square.split(",").map(Number));
    for(const from of kings.values())if(await board.pieceAt(...from)==="kingsB")await movesFrom(from,"king flight");
    let pathLength=null,pathChecked=0;
    if(predicted){
      const {from,to}=predicted;
      if(await board.pieceAt(...from)===predicted.piece){
        for(const m of await blackArrivals(board,from))include(m,"capture mover");
      }
      for(const m of await blackArrivals(board,to))include(m,"occupy landing");
      await movesFrom(to,"move intended victim");
      const dx=to[0]-from[0],dy=to[1]-from[1];
      if((!dx||!dy||Math.abs(dx)===Math.abs(dy))&&["queensW","rooksW","bishopsW"].includes(predicted.piece)){
        pathLength=Math.max(Math.abs(dx),Math.abs(dy))-1;
        // Walk in from each endpoint so even very long segments cost at most
        // twice pathLimit queries and retain exact landing coordinates.
        const squares=new Map();
        for(let n=1;n<=Math.min(options.pathLimit,pathLength);n++){
          for(const [end,sign] of [[from,1],[to,-1]]){
            const square=[end[0]+n*sign*Math.sign(dx),end[1]+n*sign*Math.sign(dy)];
            squares.set(square.join(),square);
          }
        }
        for(const square of squares.values()){
          for(const move of await blackArrivals(board,square))include(move,"interpose");
        }
        pathChecked=squares.size;
      }
    }
    if(reference)include(reference,"reference");
    if(wait?.from)include({...wait,piece:await board.pieceAt(...wait.from)},"wait");
    observations.push({after:trace.map(m=>m.from+">"+m.to),immediateThreat:Boolean(threat),
      prediction:predicted?[predicted.from,predicted.to,predicted.piece]:null,pathLength,pathChecked});
    const moves=[...candidates.values()];
    const registers=machineSnapshot(board.store.manifest,board.history).positions.slice(1);
    for(const move of moves)Object.assign(move,await originalActor(board,move,registers));
    return {eligible:moves,selected:moves};
  };
}

export async function probeFinalDefenses(ids,{fromActivation=false}={}){
  const settings=fromActivation?{...defaults,fromActivation:true,tail:220,offsets:[]}:defaults;
  const {library,inputs}=await loadGames(),runtime=await physicalProbeFingerprint(import.meta.url);
  const dir=new URL("../../../audit-results/victory-march/final-defenses/"+runtime+"/",import.meta.url);
  await mkdir(dir,{recursive:true});
  if(!ids.length)ids=library.games.filter(game=>game.activationPly).map(game=>game.id);
  for(const id of ids){
    const {game,moves,seedSha256,activationPly}=await replayGame(id,library),strategy=new WhiteStrategy(game.store);
    try{
      // The midpoint is another White ply measured from the physical activation.
      const roots=fromActivation?[...new Set([activationPly,activationPly+2*Math.floor((moves.length-activationPly)/4)])]:
        settings.offsets.map(offset=>moves.length-offset).filter(start=>start>=activationPly);
      for(const start of roots){
        const observations=[];
        const report=await checkRoot(game,moves,start,settings,strategy,counterplay(strategy,observations));
        const data=JSON.stringify({id,start,settings,inputs,seedSha256,runtime,node:process.version,observations,report});
        const sha=hash(data);
        try{
          await writeFile(new URL(id+"-"+start+"-"+sha+".json",dir),data,{flag:"wx"});
        }catch(error){if(error.code!=="EEXIST")throw error;}
        console.log(JSON.stringify({id,start,sha,outcomes:report.outcomes,nodes:report.nodes.length,black:report.actualBlackPlies,white:report.actualWhitePlies}));
        if(report.leaves.some(l=>!["White king capture","Bishop-lock pawn capture"].includes(l.outcome)))process.exitCode=1;
      }
    }finally{strategy.dispose();}
  }
  if(await physicalProbeFingerprint(import.meta.url)!==runtime)throw Error("Source changed during the campaign");
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2);
  if(args.some(arg=>arg.startsWith("--")&&arg!=="--from-activation"))throw Error("Unknown probe option");
  await probeFinalDefenses(args.filter(arg=>arg!=="--from-activation"),{fromActivation:args.includes("--from-activation")});
}
