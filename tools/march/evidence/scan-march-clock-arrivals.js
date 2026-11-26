import {createHash} from "node:crypto";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
import {auditTrace,loadMarchTraceLibrary,marchTraceStore,traceCounters} from "./check-march-capture-traces.js";
import {capturePrefixHash,addCapturePly} from "../fixtures/march-capture-prefix.js";
import {clockArrival,haltClocks} from "../fixtures/march-clock-arrival.js";
import {checkClockMarks,postContactBishopMoves} from "./check-halt-clock-path.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {readMarchReplay} from "../../../src/review/march/march-physical-replay.js";

const root=new URL("../../../",import.meta.url),hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const read=name=>readFile(new URL(name,root));
async function scan(mode,checkMarks,replayFull){
  const full=mode==="full-four";
  if(replayFull&&!full)throw Error("Use --replay-full with the full-four collection.");
  let library,sourceSha256,report,reportSha256,fullEvidenceSha256;
  if(full){
    const body=await read("src/data/march-four-interiors.json"),wire=JSON.parse(body),sha=wire.runtime.fullEvidenceSha256;
    const saved=await read("audit-results/victory-march/four-interiors-"+sha+".json");assert.equal(hash(saved),sha);
    const archive=JSON.parse(saved);library=expandFourStateMarch(wire);library.games=Object.values(archive.gameSets).flat();
    sourceSha256=hash(body);fullEvidenceSha256=sha;
  }else{
    ({library,report,reportSha256}=await loadMarchTraceLibrary(mode));sourceSha256=report.sourceSha256;
  }
  const rows=[],sources=[],resultCache=new Map(),pathIssues=[];
  const stats={physical:0,measured:0,physicalAffected:0,physicalFlank:0,physicalBelow:0,physicalPort:0,
    affected:0,flank:0,below:0,port:0,physicalLocalBishopMoves:0,physicalLocalBishopContinuations:0,
    localBishopMoves:0,localBishopContinuations:0};
  const records=new Map(report?.inventory.map(g=>[g.game,g.points]));
  const physicalAudit=replayFull?{...traceCounters(),plies:0,issues:[]}:null;
  for(const g of library.games){
    if(!full&&!records.has(g.id))continue;
    const p=library.positions[g.position],store=await marchTraceStore(p),base=[...p.mainline.slice(0,g.prefix),...g.moves];
    const arrival=clockArrival(store,base,g.activationPly);
    if(physicalAudit){
      await readMarchReplay(store,p,g);
      physicalAudit.plies+=base.length;
      if(g.activations?.length)await auditTrace(store,base,g,physicalAudit,(type,details)=>{
        physicalAudit.issues.push({game:g.id,type,...details});
      });
    }
    if(checkMarks&&arrival){
      const result=checkClockMarks(store,base,g.activationPly,arrival);
      if(!result.ok)pathIssues.push({game:g.id,...result});
    }
    stats.physical++;
    if(arrival){const localBishopMoves=postContactBishopMoves(store,base,arrival);
      sources.push({game:g.id,...arrival,...(localBishopMoves?{localBishopMoves}:{})});
      stats.physicalLocalBishopMoves+=localBishopMoves;stats.physicalLocalBishopContinuations+=Number(localBishopMoves>0);
      stats.physicalAffected++;stats.physicalFlank+=Number(!!arrival.flank);
      stats.physicalBelow+=Number(!!arrival.belowLock);stats.physicalPort+=Number(!!arrival.topPort);}
    if(full)continue;
    const byPly=new Map();
    for(const point of records.get(g.id)){
      if(!byPly.has(point.ply))byPly.set(point.ply,[]);
      byPly.get(point.ply).push(point);
    }
    const prefix=capturePrefixHash(p,g,mode==="gates");
    for(const [i,m] of base.entries()){
      addCapturePly(prefix,m);
      for(const point of byPly.get(i+1)??[]){
        assert.ok(point.outcome);
        stats.measured++;if(!haltClocks(store).length)continue;
        const key=prefix.copy().update(point.chain?"chain":"single").digest("hex"),runtime=point.testedRuntime??report.runtime;
        const proof=runtime.sha256+"/"+key;
        if(!resultCache.has(proof)){
          const saved=JSON.parse(await read("audit-results/march-capture-branches/"+runtime.node+"/"+proof+".json")).trial;
          assert.equal(saved.outcome,point.outcome);assert.equal(saved.moves.length,point.plies);
          const moves=[...base.slice(0,i+1),...saved.moves],event=clockArrival(store,moves,saved.activations?.[0]?.ply);
          const progress=checkMarks&&event?checkClockMarks(store,moves,saved.activations?.[0]?.ply,event):null;
          resultCache.set(proof,{event,progress,localBishopMoves:event?postContactBishopMoves(store,moves,event):0});
        }
        const {event,progress,localBishopMoves}=resultCache.get(proof);
        if(!event)continue;
        if(progress&&!progress.ok)pathIssues.push({game:g.id,ply:point.ply,...(point.chain?{chain:true}:{}),...progress});
        stats.affected++;stats.flank+=Number(!!event.flank);stats.below+=Number(!!event.belowLock);stats.port+=Number(!!event.topPort);
        stats.localBishopMoves+=localBishopMoves;stats.localBishopContinuations+=Number(localBishopMoves>0);
        rows.push({game:g.id,ply:point.ply,...(point.chain?{chain:true}:{}),...event,...(localBishopMoves?{localBishopMoves}:{})});
      }
    }
  }
  return {mode,...(reportSha256?{reportSha256}:{fullEvidenceSha256}),sourceSha256,stats,sources,affectedPoints:rows,
    ...(checkMarks?{pathIssues}:{}),...(physicalAudit?{physicalAudit}:{})};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2),checkMarks=args.includes("--check-marked-route"),replay=args.includes("--replay-full");
  const modes=args.filter(a=>!["--check-marked-route","--replay-full"].includes(a));
  const archive=new URL("audit-results/march-clock-arrivals/",root);await mkdir(archive,{recursive:true});
  for(const mode of modes.length?modes:["standard","raids","gates","sacrifices","varied","guarded","full-four","four"]){
    const result=await scan(mode,checkMarks,replay),bytes=JSON.stringify(result)+"\n",digest=hash(bytes);
    await writeFile(new URL(digest+".json",archive),bytes);
    console.log(mode,JSON.stringify(result.stats),digest);
    if(result.pathIssues?.length){console.log("Incomplete marked routes:",result.pathIssues.length);process.exitCode=1;}
    if(result.physicalAudit?.issues.length){console.log("Clock, pipe or vacancy violations:",result.physicalAudit.issues.length);process.exitCode=1;}
  }
}
