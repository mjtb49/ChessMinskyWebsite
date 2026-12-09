import {readFile,writeFile,mkdir} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
import {SparseGame} from "../../../src/chess/game.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {marchWallSector} from "../../../src/march/routes/victory-march-route.js";
import {forkMarchGame,marchHistoryFailure} from "../../../src/march/victory-march-history.js";
import {componentName} from "../../../src/ui/component-names.js";
import {crossingRookGames,packCrossingRookGames} from "../../../src/review/march/games/march-crossing-rook-replays.js";
import {localReviewBranch,localReviewChoices} from "../../../src/review/march/march-local-defense-review.js";
import {createHash} from "node:crypto";
import {collectionFingerprint,publishedFourStateBoard} from "./probe-four-state-interiors.js";
import {marchGameResult} from "../../../src/review/march/march-game-result.js";

const root=new URL("../../../",import.meta.url),same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
const source="transitions/crossing.txt";
export async function crossingRookFixture(clocked){
  const library=expandFourStateMarch(JSON.parse(await readFile(new URL("src/data/march-four-interiors.json",root))));
  const id=clocked?"four-state-machine-fifty-ply-189":"four-state-machine-ply-153",record=library.games.find(g=>g.id===id);
  const {store}=await publishedFourStateBoard(clocked),first=record.activations.find(a=>a.source===source);
  const moves=[...library.positions[record.position].mainline.slice(0,record.prefix),...record.moves];
  const at=([x,y])=>[x+first.componentOrigin[0],y+first.componentOrigin[1]],local=([x,y])=>[x-first.componentOrigin[0],y-first.componentOrigin[1]];
  const original=at([22,23]),king=store.manifest.kings.black[0],away=[king[0],king[1]-1];
  const base=new SparseGame(store),policy=new WhiteStrategy(store);
  for(const m of moves)assert.ok((await base.move(m.from,m.to)).ok);
  function position(ply){
    const game=new SparseGame(store);game.restore(base.history[ply].before);game.history=base.history.slice(0,ply);return game;
  }
  const kingWait=async game=>await game.pieceAt(...king)==="kingsB"?[king,away]:[away,king];
  return {store,first,original,record,moves,at,local,position,policy,kingWait};
}

export async function crossingRookMoves(game,rook){
  if(!rook||await game.pieceAt(...rook)!=="rooksB")return [];
  const moves=[];
  for(const ray of await game.slidingRayLimits(rook,"rooksB")){
    assert.ok(Number.isFinite(ray.distance),"The original local rook has an unbounded ray.");
    for(let n=1;n<=ray.distance;n++)moves.push([rook[0]+n*ray.dx,rook[1]+n*ray.dy]);
  }
  return moves;
}

export async function crossingLowerActivation(game,part,sector){
  const move=game.history.at(-1);
  if(move?.piece!=="queensW")return false;
  const template=game.store.templates[part[1]],local=[move.from[0]-part[2],move.from[1]-part[3]];
  if(template.pieceMap.get(local.join())!=="queensW"||marchWallSector(template,local)!==sector)return false;
  const state=await victoryMarchState(game);
  return state?.ply===game.history.length-1&&state.sector===sector&&state.part.every((value,i)=>value===part[i]);
}

// Branch every legal local rook move and the physical remote king shuttle,
// up to the configured number of Black turns. White always uses live play.
// The responder remembers earlier rook visits and releases. Distinct
// physical move histories must remain separate even if they end on the
// same board. Only the identical parent prefix is shared between children.
export async function probeRookTree(f,{start,depth=24,limit=10000,initialRook=null,verbose=false,stopAtLowerActivation=true}){
  const initialGame=f.position(start),stats={positions:0,rookMoves:0,waits:0,captures:0,passed:0,kingCaptures:0,depthLimit:0,nodeLimit:0,failures:[]};
  const initial=initialRook??f.original,rootPly=initialGame.history.length,invariants=await f.policy.worldInvariants();
  const origin=f.at([0,0]),native=f.at([21,13]);
  const parts=await f.store.componentsFor({minX:native[0],maxX:native[0],minY:native[1],maxY:native[1]});
  const part=parts.find(p=>same(p.slice(2,4),origin)&&f.store.templates[p[1]].source===source);
  assert.ok(part,"The crossing's original lower wall must exist at the recorded placement.");
  const template=f.store.templates[part[1]],lower=marchWallSector(template,[21,13]);
  assert.ok(lower&&template.pieceMap.get("21,13")==="queensW");
  async function visit(game,rook,trace){
    if(!rook){stats.captures++;return;}
    if(stopAtLowerActivation&&trace.length&&await crossingLowerActivation(game,part,lower)){stats.passed++;return;}
    if(trace.length>=depth){stats.depthLimit++;return;}
    if(stats.positions>=limit){stats.nodeLimit++;return;}
    stats.positions++;
    if(verbose&&stats.positions%50===0)console.log("positions",stats.positions,"rook moves",stats.rookMoves,"failures",stats.failures.length);
    // White's preceding move has now been played. Check the physical
    // prefix once. The live responder still evaluates both actual plies
    // and their obligations on each child's independent board.
    await invariants.inspect(game);
    const march=await victoryMarchState(game);
    if(march?.part)await marchHistoryFailure(game,march,undefined,invariants);
    const choices=(await crossingRookMoves(game,rook)).map(to=>[rook,to]);
    choices.push(await f.kingWait(game));
    for(const [from,to] of choices){
      const isRook=same(from,rook);
      const branch=forkMarchGame(game);
      invariants.inheritCheckedHistory(game,branch);
      const b=await branch.move(from,to);assert.ok(b.ok,b.message);
      if(isRook)stats.rookMoves++;else stats.waits++;
      const step=isRook?f.local(to):null,next=isRook?to:rook;
      const line=[...trace,step];
      if(branch.outcome){
        stats.failures.push({line,reason:marchGameResult(branch),ply:branch.history.length});
        continue;
      }
      const w=await f.policy.propose(branch);
      if(!w.ok||w.priorInvariantFailure){
        const failure={line,reason:w.reason,violation:w.analysis?.violations?.[0],ply:branch.history.length};
        stats.failures.push(failure);if(verbose&&stats.failures.length<=8)console.log("failure",JSON.stringify(failure));
        continue;
      }
      assert.ok((await f.policy.play(branch,w)).ok);
      const taken=w.captured==="rooksB"&&same(w.to,next);
      if(branch.outcome){
        const reason=marchGameResult(branch);
        if(reason==="White captured the king")stats.kingCaptures++;
        else stats.failures.push({line,reason,ply:branch.history.length});
      }else await visit(branch,taken?null:next,line);
    }
  }
  await visit(initialGame,initial,[]);assert.equal(initialGame.history.length,rootPly);return stats;
}

export async function playRookLine(f,start,line){
  const game=f.position(start),moves=[],king=f.store.manifest.kings.black[0];let rook=f.original;
  const save=(role,proposal)=>{
    const {from,to,piece,captured}=game.history.at(-1);
    moves.push({from,to,piece,...(captured?{captured}:{}),halfmoveClock:game.halfmoves,role,
      ...(proposal?.marchStage?{stage:proposal.marchStage}:{}),...(proposal?.marchGate?{marchGate:proposal.marchGate}:{})});
  };
  for(let i=0;i<180&&!game.outcome;i++){
    // A planned later rook move becomes a real king shuttle only after
    // White has captured that particular rook. An illegal move by a live
    // actor is still a failed patrol, with its physical ply reported.
    const step=rook&&line[i],black=step?[rook,f.at(step)]:await f.kingWait(game);
    const actor=step?"rooksB":"kingsB";
    assert.equal(await game.pieceAt(...black[0]),actor,`Missing ${actor} at ply ${game.history.length+1}`);
    const result=await game.move(...black);
    assert.ok(result.ok,`Ply ${game.history.length+1}, ${actor} ${black[0]} to ${black[1]}: ${result.message}`);
    if(step)rook=black[1];
    save(step?"Crossing rook":"HALT king");
    if(game.outcome)break;
    const w=await f.policy.propose(game);
    if(!w.ok)return {outcome:"No prescribed move",detail:w.reason,start,moves};
    assert.ok(!w.priorInvariantFailure);assert.ok((await f.policy.play(game,w)).ok);
    if(w.captured==="rooksB"&&same(w.to,rook))rook=null;
    save(w.role??"White response",w);
  }
  const march=await victoryMarchState(game);
  const activations=march.activations.map(({part,ply,origin})=>({ply:ply+1,component:componentName(f.store.templates[part[1]].source),
    source:f.store.templates[part[1]].source,componentOrigin:part.slice(2,4),queenOrigin:origin}));
  return {base:f.record.id,start,rookOrigin:f.original,king,activations,outcome:marchGameResult(game)??"Ply limit",moves};
}

async function main(){
  const options=Object.fromEntries(process.argv.slice(2).map(s=>s.replace(/^--/,"").split("=")));
  const runtime={node:process.version,sha256:await collectionFingerprint()};
  if(Object.hasOwn(options,"after-handoff")){
    const {probeHandoff}=await import("./probe-crossing-rook-handoff.js");
    await probeHandoff(options,runtime,{crossingRookFixture,crossingRookMoves,probeRookTree});
    return;
  }
  if(Object.hasOwn(options,"review-choices")){
    const read=async file=>JSON.parse(await readFile(new URL("src/data/"+file+".json",root)));
    const four=expandFourStateMarch(await read("march-four-interiors")),source=await read("march-crossing-rooks");
    const record=crossingRookGames(four,source).find(g=>g.record.id===options["review-choices"])?.record;
    assert.ok(record,"Supply a crossing game ID with --review-choices");
    const position=four.positions[record.position],{store}=await publishedFourStateBoard(position.definition.fiftyMoveRule);
    const choices=await localReviewChoices(store,position,record),from=Number(options.from??0),count=Number(options.count??choices.length);
    assert.ok([from,count].every(n=>Number.isSafeInteger(n)&&n>=0)&&from<choices.length,"Invalid range of crossing replies");
    const trials=[];
    for(const choice of choices.slice(from,from+count)){
      try{
        const branch=await localReviewBranch(store,position,record,choice);
        trials.push({choice,outcome:branch.outcome,detail:branch.detail,moves:branch.moves.slice(choice.ply-branch.prefix)});
      }catch(error){trials.push({choice,outcome:"Replay error",detail:error.message,moves:[]});}
      if(trials.length%25===0)console.log("Played",trials.length,"of",Math.min(count,choices.length-from));
    }
    const won=t=>t.outcome==="White captured the king"&&t.moves.at(-1)?.captured==="kingsB";
    const wins=trials.filter(won).length,rookMoves=trials.filter(t=>t.choice.move.piece==="rooksB").length;
    const result={source:source.fullSha256,game:record.id,runtime,from,totalChoices:choices.length,rookMoves,waits:trials.length-rookMoves,wins,trials};
    const dir=new URL("audit-results/victory-march/crossing-rook/",root),bytes=JSON.stringify(result)+"\n";
    const digest=createHash("sha256").update(bytes).digest("hex");
    await mkdir(dir,{recursive:true});await writeFile(new URL(digest+".json",dir),bytes);
    console.log(JSON.stringify({game:record.id,digest,from,available:choices.length,rookMoves,waits:result.waits,wins,
      failures:trials.filter(t=>!won(t)).map(t=>({choice:t.choice,reason:t.detail}))}));
    process.exitCode=wins===trials.length?0:1;
    return;
  }
  if(Object.hasOwn(options,"publish")){
    const wire=JSON.parse(await readFile(new URL("src/data/march-four-interiors.json",root))),four=expandFourStateMarch(wire),games=[];
    const dir=new URL("audit-results/victory-march/crossing-rook/",root);await mkdir(dir,{recursive:true});
    for(const [clocked,start,line,details] of [
      [false,209,[[23,23],[23,22],[22,22]]],
      [true,243,[[21,23],[21,24]]],
      [false,209,[[23,23],[23,22],[21,22],[22,22],[21,22],null,null],
        {id:"four-state-machine-ply-153-rook-patrol",title:"Crossing rook patrols both wings",challengePly:218}],
      [false,209,[[23,23],[23,22],[21,22],[22,22],null,null,[21,22],[21,20],[19,20]],
        {id:"four-state-machine-ply-153-rook-escape",title:"Crossing rook tries to escape through the left flank",challengePly:224}]
    ]){
      const f=await crossingRookFixture(clocked);
      try{const game=await playRookLine(f,start,line);assert.equal(game.outcome,"White captured the king",game.detail);games.push({...game,...details});}
      finally{f.policy.dispose();}
    }
    const fourStateEvidenceSha256=four.runtime.fullEvidenceSha256;
    const sha=b=>createHash("sha256").update(b).digest("hex"),full=JSON.stringify({fourStateEvidenceSha256,games})+"\n",fullSha256=sha(full);
    await writeFile(new URL(fullSha256+".json",dir),full);
    assert.equal(await collectionFingerprint(),runtime.sha256,"The strategy changed while the crossing games were being played");
    const compact={...packCrossingRookGames(four,games),fullSha256,runtime,fourStateEvidenceSha256};
    const dest=new URL("src/data/march-crossing-rooks.json",root);
    const prior=await readFile(dest).catch(e=>{if(e.code!=="ENOENT")throw e;});
    if(prior)await writeFile(new URL(sha(prior)+".json",dir),prior);
    await writeFile(dest,JSON.stringify(compact)+"\n");console.log(fullSha256);process.exit(0);
  }
  const clocked=Object.hasOwn(options,"clocked"),f=await crossingRookFixture(clocked);
  try{
    const start=Number(options.start??f.first.ply-10);
    let result;
    if(options.line)result=await playRookLine(f,start,JSON.parse(options.line));
    else if(Object.hasOwn(options,"departures")){
      const stages=[];
      for(let ply=f.first.ply-10;ply<f.moves.length;ply+=2){
        const game=f.position(ply);if(await game.pieceAt(...f.original)!=="rooksB")break;
        const branch=await probeRookTree(f,{start:ply,depth:1,verbose:true});
        stages.push({ply,stage:f.moves[ply-1].stage,...branch});
        console.log("ply",ply,"legal rook moves",branch.rookMoves,"failures",branch.failures.length);
      }
      result={stages};
    }else result=await probeRookTree(f,{start,verbose:true,depth:Number(options.depth??24),limit:Number(options.limit??10000)});
    const dir=new URL("audit-results/victory-march/crossing-rook/",root);await mkdir(dir,{recursive:true});
    const finalHash=await collectionFingerprint();
    const evidence={game:f.record.id,start,options,runtime,...(finalHash===runtime.sha256?{}:{finishedRuntimeSha256:finalHash}),...result};
    const bytes=JSON.stringify(evidence)+"\n",digest=createHash("sha256").update(bytes).digest("hex");
    const file=new URL(digest+".json",dir);await writeFile(file,bytes);
    const {moves,failures,...summary}=result;console.log(file.pathname,summary,moves?.length,failures?.length,failures?.slice(0,3));
  }finally{f.policy.dispose();}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
