import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readdir,readFile,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {unpackMarchCaptureReport} from "../../../src/review/march/captures/march-capture-report.js";
import {conditionalGateId,gateRecords,gateWitnessArrival} from "../../../src/review/march/captures/march-gate-witness.js";
import {SparseGame} from "../../../src/chess/game.js";
import {standingRegisterInterception,WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {expandMarchRaidBranches} from "../../../src/review/march/captures/march-raid-replays.js";
import {marchSideFaces} from "../../../src/march/routes/victory-march-edge.js";
import {MARCH_CLOCK_RESET_HALFMOVES} from "../../../src/march/victory-march.js";
import {marchWallSector,usesForbiddenMarchPipe} from "../../../src/march/routes/victory-march-route.js";
import {capturePrefixHash,addCapturePly} from "../fixtures/march-capture-prefix.js";
import {readMarchReplay} from "../../../src/review/march/march-physical-replay.js";
import {readMarchGameSource} from "../fixtures/march-game-source.js";

const root=new URL("../../../",import.meta.url),read=name=>readFile(new URL(name,root));
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const data=name=>["victory-march-games","march-opening-sacrifices"].includes(name)
  ?readMarchGameSource(new URL("src/data/"+name+".json",root)):read("src/data/"+name+".json");
const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
const all=["standard","raids","gates","four","guarded","sacrifices","varied"];
let catalog;
const openStages=new Set(["open-wall","open-upper-wall"]),exitStages=new Set(["leave-wall","leave-upper-wall","leave-side-wall"]);
const setups=new Map(),rayCaches=new WeakMap(),dir="audit-results/march-capture-branches/";

export async function loadMarchTraceLibrary(mode){
  const filenames={standard:["march-capture-tests","victory-march-games"],raids:["raid-capture-tests","march-raid-branches"],
    gates:["gate-capture-tests","march-stock-gate"],four:["four-state-capture-tests","march-four-interiors"],
    guarded:["four-state-guarded-capture-tests","march-four-interiors"],sacrifices:["sacrifice-capture-tests","march-opening-sacrifices"],
    varied:["varied-capture-tests","march-varied-blocks"]};
  const [reportFile,sourceFile]=filenames[mode],[index,bytes]=await Promise.all([data(reportFile),data(sourceFile)]);
  const wire=JSON.parse(bytes),report=unpackMarchCaptureReport(JSON.parse(index));
  let library=wire;
  if(mode==="gates"){
    const gate=await data("march-gate-witness"),manifest=JSON.parse(await data("positions/small-dec/manifest"));
    assert.equal(report.sourceSha256,hash(Buffer.concat([bytes,gate])));
    library=gateRecords(manifest,JSON.parse(gate),wire);
  }else{
    assert.equal(report.sourceSha256,hash(bytes));
    if(mode==="raids"){
      const main=await data("victory-march-games");assert.equal(wire.sourceSha256,hash(main));
      library=expandMarchRaidBranches(JSON.parse(main),wire);
    }else if(mode==="varied"){
      const main=await data("victory-march-games");assert.equal(wire.sourceSha256,hash(main));
      const {expandVariedBlocks}=await import("../../../src/review/march/games/march-varied-blocks.js");
      library=expandVariedBlocks(JSON.parse(main),wire);
    }else if(mode==="sacrifices"){
      const main=await data("victory-march-games"),{expandMarchGames}=await import("../../../src/review/march/march-game-library.js");
      assert.equal(expandMarchGames(wire).sourceSha256,hash(main));
      const {expandMarchSacrifices}=await import("../../../src/review/march/captures/march-sacrifice-games.js");
      library=expandMarchSacrifices(JSON.parse(main),wire);
    }else if(mode==="four"||mode==="guarded")library=expandFourStateMarch(wire);
  }
  return {library,report,reportSha256:hash(index)};
}

export async function marchTraceStore(position){
  const id=position.stockMachine??JSON.stringify(position.definition);
  if(setups.has(id))return setups.get(id);
  let built;
  if(position.stockMachine){
    const prefix="positions/"+position.stockMachine+"/",manifest=JSON.parse(await data(prefix+"manifest"));
    const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async([k,c])=>
      [k,JSON.parse(await read("src/data/"+prefix+c.file))])));
    built={manifest,templates:JSON.parse(await data("templates")).templates,chunks};
  }else built=await createCustomPosition(position.definition,"victory-march-probe",catalog??=JSON.parse(await data("builder-pieces")));
  const store=new PositionStore(built.manifest,built.templates,"",built.chunks);
  if(setups.size>=3)setups.delete(setups.keys().next().value);
  setups.set(id,store);return store;
}

function auditWindows(moves,activations,store,stats,problem){
  const whites=[0],origins=new Map(),queenMoves=new Map();
  for(const [i,m] of moves.entries()){
    whites.push(whites[i]+Number(m.piece.endsWith("W")));
    if(m.captured==="queensW")origins.delete(m.to.join());
    if(m.piece==="queensW"){
      const from=origins.get(m.from.join())??m.from;
      origins.delete(m.from.join());origins.set(m.to.join(),from);queenMoves.set(i,from);
    }
  }
  for(const [i,a] of activations.entries()){
    assert.deepEqual(moves[a.ply-1].from,a.queenOrigin);
    const template=store.templates.find(t=>t.source===a.source),[x,y]=a.componentOrigin;
    const local=p=>[p[0]-x,p[1]-y],sector=marchWallSector(template,local(a.queenOrigin));
    assert.equal(template.pieceMap.get(local(a.queenOrigin).join()),"queensW","Native ownership at activation ply "+a.ply);
    const end=(activations[i+1]?.ply??moves.length+1)-1;
    const first=moves[a.ply-1];
    let alreadyOpen=a.source==="misc/wall_vertical.txt" && first.captured==="queensB" &&
      template.pieceMap.get(local(first.to).join())==="pawnsW";
    if(!alreadyOpen && first.stage==="activate-wall")for(const f of marchSideFaces(template).values()){
      const u=x+f.x,v=y+f.row,d=(u-first.from[0])*f.d;
      if(d<=0||(first.to[0]-u)*f.d<0||first.from[1]+d*Math.sign(first.to[1]-first.from[1])!==v)continue;
      if(moves.slice(0,a.ply-1).some(m=>m.piece==="pawnsW"&&same(m.from,[u,v])&&same(m.to,[u,v+1]))){
        alreadyOpen=true;break;
      }
    }
    if(alreadyOpen){stats.openAtActivation++;continue;}
    let observed=false;
    for(let j=a.ply;j<end;j++){
      const m=moves[j],turns=whites[j+1]-whites[a.ply];
      let evidence;
      if(openStages.has(m.stage)&&template.pieceMap.get(local(m.from).join())===m.piece &&
          m.from[0]===m.to[0] && m.to[1]-m.from[1]===(m.stage==="open-wall"?1:-1) &&
          m.piece===(m.stage==="open-wall"?"pawnsW":"rooksW"))evidence="createdOpening";
      if(!evidence && exitStages.has(m.stage) && m.piece==="queensW"){
        const at=local(queenMoves.get(j));
        if(template.pieceMap.get(at.join())==="queensW" && marchWallSector(template,at)===sector)evidence="nativeDeparture";
      }
      if(!evidence)continue;
      observed=true;stats[evidence]++;
      // The opening turn or the actual departure certifies availability by
      // its immediately preceding White turn. Earlier availability may be
      // invisible in the move log (e.g. an old opening or an interruption).
      const priorTurns=turns-1;
      stats.maxObservedUpperBound=Math.max(stats.maxObservedUpperBound,priorTurns);
      if(priorTurns>40)problem("vacancyUpperBound",{activation:a.ply,ply:j+1,priorTurns,evidence,source:a.source});
      break;
    }
    if(!observed){
      stats.noDirectEvidence++;
      const kind=i+1<activations.length?"handoff":moves.at(-1)?.captured==="kingsB"?"kingCapture":"otherEnding";
      const k=a.source+"/"+kind,old=stats.unobserved[k]??{episodes:0,maxTurns:0};
      const turns=whites[end]-whites[a.ply];
      old.episodes++;old.maxTurns=Math.max(old.maxTurns,turns);stats.unobserved[k]=old;
      if(turns>40)problem("unobservedOver40",{activation:a.ply,ply:end,turns,source:a.source});
    }
  }
}

export async function auditTrace(store,moves,trial,stats,problem){
  if(!trial.activations.length)throw Error("Capture trial has no native activation.");
  if(!rayCaches.has(store))rayCaches.set(store,new Map());
  const first=trial.activations[0].ply,rayCache=rayCaches.get(store);
  const clockRule=store.manifest.fiftyMoveRule===true?"clocked":"unclocked",group=stats.boards[clockRule];
  group.traces++;
  let clock=0,marchQuiet=0,stateQueen=store.manifest.markers.whiteQueenStart,over=false;
  for(const [i,m] of moves.entries()){
    const reset=m.captured||m.piece.startsWith("pawns");
    if(i>=first && m.piece.endsWith("W") && clock>=MARCH_CLOCK_RESET_HALFMOVES){
      group.dueWhiteTurns++;
      if(!reset)group.deferredWhiteTurns++;
    }
    clock=reset?0:clock+1;
    assert.equal(clock,m.halfmoveClock,"Halfmove clock at ply "+(i+1));
    if(m.piece==="queensW" && same(m.from,stateQueen))stateQueen=m.to;
    else if(m.captured==="queensW"&&same(m.to,stateQueen))stateQueen=null;
    if(i+1<first)continue;
    marchQuiet=reset?0:marchQuiet+1;
    stats.maxClock=Math.max(stats.maxClock,clock);stats.maxMarchOnly=Math.max(stats.maxMarchOnly,marchQuiet);
    group.maxClock=Math.max(group.maxClock,clock);
    if(clock>=100 && !over)problem("quietClock",{ply:i+1,clock,marchQuiet});
    over=clock>=100;
    if(m.piece!=="queensW")continue;
    const state=same(m.to,stateQueen);
    if(state)stats.stateQueenMoves++;else stats.checkedQueenMoves++;
    const k=m.from.join()+"/"+m.to.join();
    if(!rayCache.has(k))rayCache.set(k,await usesForbiddenMarchPipe({store},m.from,m.to));
    if(rayCache.get(k))problem("forbiddenPipe",{ply:i+1,from:m.from,to:m.to,stateQueen:!!state});
  }
  auditWindows(moves,trial.activations,store,stats,problem);
}

export function traceCounters(){
  const board=()=>({traces:0,maxClock:0,dueWhiteTurns:0,deferredWhiteTurns:0});
  return {maxClock:0,maxMarchOnly:0,boards:{clocked:board(),unclocked:board()},
    checkedQueenMoves:0,stateQueenMoves:0,openAtActivation:0,createdOpening:0,nativeDeparture:0,noDirectEvidence:0,unobserved:{},
    maxObservedUpperBound:0};
}

function auditIssues(){
  return {quietClock:0,forbiddenPipe:0,vacancyUpperBound:0,unobservedOver40:0};
}

// Only the live march's ordering of an exposed register exchange changed.
// Reconstruct the position of each potentially affected reply in a measured
// suffix. An actually available, safe queen is what requires a fresh trial.
async function checkMarchRecaptureOrder(store,base,record,plies,moves,stats,problem) {
  let game,policy,history,cursor=0;
  try{
    for(let i=0;i<moves.length;i++){
      const m=moves[i],index=plies+i;
      if(index<=record.activationPly || m.captured!=="queensB" ||
          m.piece==="queensW" || m.role!=="exposed-register-queen-capture")continue;
      history??=plies?[...base.slice(0,plies),...moves]:moves;
      const hit=standingRegisterInterception(store.manifest.markers,history,m.to,index,record.activationPly);
      if(hit<0)continue;
      stats.nonQueenExchanges++;
      const delayed=index-hit>1;
      if(delayed){
        stats.delayedExchanges++;
        stats.maxInterveningPlies=Math.max(stats.maxInterveningPlies,index-hit-1);
        if(stats.delayedExamples.length<5)stats.delayedExamples.push({game:record.id,point:plies,
          interceptionPly:hit+1,replyPly:index+1,to:m.to});
      }
      if(!game){
        game=record.id===conditionalGateId?(await gateWitnessArrival(store)).game:new SparseGame(store);
        for(const p of base.slice(0,plies))assert.ok(game.recordedMove(p.from,p.to,p.piece,p.captured).ok);
      }
      while(cursor<i){
        const p=moves[cursor++];assert.ok(game.recordedMove(p.from,p.to,p.piece,p.captured).ok);
      }
      let queenAvailable=false;
      for(const ray of await game.slidingRayLimits(m.to,"queensB")){
        if(ray.capture && await game.pieceAt(m.to[0]+ray.dx*ray.distance,m.to[1]+ray.dy*ray.distance)==="queensW"){
          queenAvailable=true;break;
        }
      }
      if(!queenAvailable)continue;
      stats.withQueenOnRay++;
      if(delayed)stats.delayedWithQueenOnRay++;
      policy??=new WhiteStrategy(store);
      const reply=await policy.propose(game);
      if(reply.ok && reply.piece==="queensW" && reply.captured==="queensB" && same(reply.to,m.to)){
        problem("changedRecapture",{ply:index+1,interceptionPly:hit+1,from:m.from,queen:reply.from,to:m.to});break;
      }
    }
  }finally{policy?.dispose();}
}

export const bishopCounters=()=>({activeWhiteTurns:0,visibleGateBishopTurns:0,prescribedCaptures:0});
export async function checkStateQueenBishops(store,record,moves,start,stats,problem){
  const game=record.id===conditionalGateId?(await gateWitnessArrival(store)).game:new SparseGame(store);
  let state=store.manifest.markers.whiteQueenStart,visible=null,policy,invariants;
  const onRay=at=>state && at && (at[0]===state[0] || at[1]===state[1] || Math.abs(at[0]-state[0])===Math.abs(at[1]-state[1]));
  try{
    for(const [i,m] of moves.entries()){
      if(i>=start && state && m.piece.endsWith("W")){
        stats.activeWhiteTurns++;
        if(visible===null){
          visible=false;
          for(const ray of await game.slidingRayLimits(state,"queensW")){
            if(!ray.capture)continue;
            const to=[state[0]+ray.dx*ray.distance,state[1]+ray.dy*ray.distance];
            if(await game.pieceAt(...to)!=="bishopsB")continue;
            policy??=new WhiteStrategy(store);
            invariants??=await policy.worldInvariants();
            if(await invariants.mobileGateBishop(to,game.history)){visible=true;break;}
          }
        }
        if(visible){
          stats.visibleGateBishopTurns++;
          const move=await policy.propose(game);
          if(move.ok && move.captured==="bishopsB" && same(move.from,state)){
            stats.prescribedCaptures++;
            if(!same(move.from,m.from)||!same(move.to,m.to))
              problem("missedGateBishop",{ply:i+1,wanted:[move.from,move.to],recorded:[m.from,m.to]});
          }
        }
      }
      // A stationary queen sees exactly the same eight first occupants until
      // a move starts or ends on one of her lines. A visible target still
      // needs a fresh full priority/safety decision on every White turn.
      if(visible!==null && (onRay(m.from)||onRay(m.to)))visible=null;
      if(same(state,m.from))state=m.to;
      else if(same(state,m.to)&&m.captured)state=null;
      assert.ok(game.recordedMove(m.from,m.to,m.piece,m.captured).ok);
    }
  }finally{policy?.dispose();}
}

async function audit(mode,physicalOnly=false,pendingRuntime=null,checkRecaptures=false,replay=false,checkBishops=false){
  const {library,report,reportSha256}=await loadMarchTraceLibrary(mode),proof=createHash("sha256"),fileLists=new Map();
  const stats={collection:mode,scope:physicalOnly?"physical":"physical and simulated",reportSha256,sourceSha256:report.sourceSha256,recorded:0,newCheckpoints:0,pending:0,
    ...traceCounters(),issues:auditIssues(),affectedPoints:[],witnesses:[],
    physical:{games:0,withoutNativeActivation:0,...traceCounters(),issues:auditIssues(),affectedGames:[]}};
  const recaptureCounters=()=>({nonQueenExchanges:0,withQueenOnRay:0,delayedExchanges:0,delayedWithQueenOnRay:0,
    maxInterveningPlies:0,delayedExamples:[]});
  if(checkRecaptures){stats.recaptures=recaptureCounters();stats.issues.changedRecapture=0;}
  if(checkRecaptures && physicalOnly){
    stats.physical.recaptures=recaptureCounters();stats.physical.issues.changedRecapture=0;
  }
  if(replay){
    stats.replayed={traces:0,plies:0};stats.issues.physicalReplay=0;
    stats.physical.replayed={traces:0,plies:0};stats.physical.issues.physicalReplay=0;
  }
  if(checkBishops){
    stats.gateBishops=bishopCounters();stats.physical.gateBishops=bishopCounters();
    stats.issues.missedGateBishop=0;stats.physical.issues.missedGateBishop=0;
  }
  for(const row of report.inventory){
    const record=library.games.find(g=>g.id===row.game),pos=library.positions[record.position],store=await marchTraceStore(pos);
    const base=[...pos.mainline.slice(0,record.prefix),...record.moves],prefix=capturePrefixHash(pos,record,mode==="gates");
    stats.physical.games++;const sourceEvents=[];
    const initialBoard=async()=>record.id===conditionalGateId?(await gateWitnessArrival(store)).game:new SparseGame(store);
    if(replay)try{
      await readMarchReplay(store,pos,record,await initialBoard());
      stats.physical.replayed.traces++;stats.physical.replayed.plies+=base.length;
    }catch(error){stats.physical.issues.physicalReplay++;sourceEvents.push({type:"physicalReplay",detail:error.message});}
    if(record.activations?.length){
      const physicalProblem=(type,items)=>{
        stats.physical.issues[type]++;sourceEvents.push({type,...items});
      };
      await auditTrace(store,base,record,stats.physical,physicalProblem);
      if(checkBishops)await checkStateQueenBishops(store,record,base,record.activationPly,stats.physical.gateBishops,physicalProblem);
      if(checkRecaptures && physicalOnly)await checkMarchRecaptureOrder(store,[],record,0,base,stats.physical.recaptures,physicalProblem);
    }else stats.physical.withoutNativeActivation++;
    if(sourceEvents.length)stats.physical.affectedGames.push({game:record.id,events:sourceEvents});
    if(physicalOnly||!row.points.length)continue;
    const byPly=new Map();
    for(const point of row.points){
      if(!byPly.has(point.ply))byPly.set(point.ply,[]);
      byPly.get(point.ply).push(point);
    }
    for(const [i,m] of base.entries()){
      addCapturePly(prefix,m);
      for(const point of byPly.get(i+1)??[]){
        const key=prefix.copy().update(point.chain?"chain":"single").digest("hex");
        const versions=[point.testedRuntime??report.runtime];
        if(!point.outcome&&pendingRuntime&&pendingRuntime!==report.runtime.sha256)versions.push({node:report.runtime.node,sha256:pendingRuntime});
        let saved,version;
        for(const candidate of versions){
          const folder=dir+candidate.node+"/"+candidate.sha256+"/";
          if(!fileLists.has(folder))fileLists.set(folder,new Set(await readdir(new URL(folder,root))));
          if(fileLists.get(folder).has(key+".json")){
            saved=await read(folder+key+".json");version=candidate;break;
          }
        }
        if(!saved){assert.ok(!point.outcome,"Missing the published full trace "+key);stats.pending++;continue;}
        const {trial}=JSON.parse(saved);
        if(point.outcome)assert.deepEqual([trial.outcome,trial.moves.length,trial.simulated],[point.outcome,point.plies,point.registers]);
        proof.update(key).update(version.sha256).update(hash(saved));
        if(point.outcome)stats.recorded++;else stats.newCheckpoints++;
        const checked=[...base.slice(0,point.ply),...trial.moves],events=[];
        const problem=(type,items)=>{
          stats.issues[type]++;
          events.push({type,...items});
          if(stats.witnesses.filter(w=>w.type===type).length<10)stats.witnesses.push({type,game:row.game,point:point.ply,chain:!!point.chain,...items});
        };
        await auditTrace(store,checked,trial,stats,problem);
        if(checkBishops)await checkStateQueenBishops(store,record,checked,Math.max(trial.activations[0].ply,point.ply),stats.gateBishops,problem);
        if(checkRecaptures)await checkMarchRecaptureOrder(store,base,record,point.ply,trial.moves,stats.recaptures,problem);
        if(replay){
          const start=await initialBoard();
          try{
            // Start from the matching original board. The reader verifies the
            // piece, capture and clock at each ply, all injected identities,
            // and the actual terminal king or first original lock pawn.
            await readMarchReplay(store,{mainline:[]},{...trial,prefix:0,moves:checked,synthetic:true},start);
            stats.replayed.traces++;stats.replayed.plies+=checked.length;
          }catch(error){problem("physicalReplay",{detail:error.message});}
        }
        if(events.length)stats.affectedPoints.push({game:row.game,ply:point.ply,chain:!!point.chain,
          types:[...new Set(events.map(e=>e.type))],events});
      }
    }
  }
  if(!physicalOnly)assert.equal(stats.recorded,report.executed);
  return {...stats,traceSetSha256:proof.digest("hex")};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2),modes=args.filter(s=>all.includes(s));
  const extra=args.find(s=>s.startsWith("--pending-runtime="))?.slice(18);
  if(extra&&!/^[0-9a-f]{64}$/.test(extra)||args.some(s=>!all.includes(s)&&!["--complete","--physical-only","--check-recaptures","--check-gate-bishops","--replay","--pending-runtime="+extra].includes(s)))
    throw Error("Use a capture collection, optionally --complete, --physical-only, --check-recaptures, --check-gate-bishops, --replay or --pending-runtime=<SHA-256>.");
  await mkdir(new URL("audit-results/march-capture-checks/",root),{recursive:true});
  for(const mode of modes.length?modes:all){
    const result=await audit(mode,args.includes("--physical-only"),extra,args.includes("--check-recaptures"),args.includes("--replay"),args.includes("--check-gate-bishops")),bytes=JSON.stringify(result)+"\n",digest=hash(bytes);
    await writeFile(new URL("audit-results/march-capture-checks/"+digest+".json",root),bytes);
    console.log(JSON.stringify({...result,affectedPoints:result.affectedPoints.length,archiveSha256:digest}));
    if(Object.values(result.issues).some(Boolean)||Object.values(result.physical.issues).some(Boolean)
        ||args.includes("--complete")&&result.pending)process.exitCode=1;
  }
}
