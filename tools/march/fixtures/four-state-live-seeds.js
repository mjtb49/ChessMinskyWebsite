import {createHash} from "node:crypto";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {fourStateReplaySeeds,fourStateTraceText,playFourStateSeed,recordedFourStateVariation} from "../../../src/review/march/games/march-four-live.js";
import {collectionFingerprint,fourStateBoard} from "../probes/probe-four-state-interiors.js";

const root=new URL("../../../",import.meta.url),sha=s=>createHash("sha256").update(s).digest("hex");
const seedFile=new URL("src/data/march-four-seeds.json",root);

async function liveFingerprint(){
  const hash=createHash("sha256").update(await collectionFingerprint());
  for(const name of ["src/review/march/games/march-four-live.js","src/review/march/games/march-four-continuation.js","tools/march/fixtures/four-state-live-seeds.js"]){
    hash.update(name+"\0").update(await readFile(new URL(name,root))).update("\0");
  }
  return hash.digest("hex");
}

export async function writeFourStateSeeds(compact,gameSets){
  const four=expandFourStateMarch(compact),included=new Set(four.games.map(g=>g.id)),positions={};
  for(const [position,games] of Object.entries(gameSets)){
    const styles=positions[position]={};
    for(const g of games){
      if(included.has(g.id))continue;
      const trial=four.trials.find(t=>t.position===position&&t.prefix===g.prefix);
      if(!trial?.critical||fourStateTraceText(trial.moves)!==fourStateTraceText(g.moves.slice(0,trial.moves.length)))
        throw Error("Missing the recorded critical-pawn start of "+g.id);
      const style=g.style??"king";
      (styles[style]??=[]).push([g.prefix,g.moves.length,sha(fourStateTraceText(g.moves))]);
    }
  }
  const wire={format:"four-state-march-seeds/v1",evidenceSha256:compact.runtime.fullEvidenceSha256,positions};
  // On the right-turn return the live queen now reaches the lock sooner.
  // The longer recorded continuation rejoins a neighbouring shipped game.
  const pos="four-state-machine-fifty",original=gameSets[pos]?.find(g=>g.id===pos+"-ply-391");
  const donor=four.games.find(g=>g.id===pos+"-ply-389");
  if(original&&donor&&!included.has(original.id)){
    let common=0;
    while(common<original.moves.length&&common<donor.moves.length&&
      fourStateTraceText([original.moves.at(-1-common)])===fourStateTraceText([donor.moves.at(-1-common)]))common++;
    if(common){
      const start=original.moves.length-common,donorStart=donor.moves.length-common;
      wire.recordedTails={[original.id]:[start,donor.id,donorStart]};
    }
  }
  fourStateReplaySeeds(four,wire);
  const bytes=JSON.stringify(wire)+"\n",prior=await readFile(seedFile).catch(e=>{if(e.code!=="ENOENT")throw e;});
  if(prior&&!prior.equals(Buffer.from(bytes))){
    const dir=new URL("audit-results/victory-march/",root);
    await mkdir(dir,{recursive:true});await writeFile(new URL("four-state-seeds-"+sha(prior)+".json",dir),prior);
  }
  await writeFile(seedFile,bytes);
  return wire;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const compact=JSON.parse(await readFile(new URL("src/data/march-four-interiors.json",root)));
  if(process.argv.includes("--publish")){
    const digest=compact.runtime.fullEvidenceSha256,full=await readFile(new URL("audit-results/victory-march/four-interiors-"+digest+".json",root));
    if(sha(full)!==digest)throw Error("The source four-state evidence has changed.");
    await writeFourStateSeeds(compact,JSON.parse(full).gameSets);
  }else{
    const four=expandFourStateMarch(compact),wire=JSON.parse(await readFile(seedFile)),seeds=fourStateReplaySeeds(four,wire);
    const arg=process.argv.find(s=>s.startsWith("--shard="))?.slice(8)??"0/1",[index,count]=arg.split("/").map(Number);
    if(!Number.isInteger(index)||!Number.isInteger(count)||index<0||index>=count)throw Error("Expected --shard=0/4, for example.");
    const stores=new Map(),rows=[],startFingerprint=await liveFingerprint();
    for(const [i,seed] of seeds.entries()){
      if(i%count!==index)continue;
      if(!stores.has(seed.position))stores.set(seed.position,(await fourStateBoard(four.positions[seed.position].definition.fiftyMoveRule)).store);
      const store=stores.get(seed.position),position=four.positions[seed.position];
      const game=await playFourStateSeed(store,position,seed);
      const row={id:game.id,plies:game.moves.length,outcome:game.outcome,matchesRecordedMoves:game.matchesRecordedMoves,
        playedSha256:sha(fourStateTraceText(game.moves))};
      if(seed.hasRecordedVariation){
        const recorded=await recordedFourStateVariation(store,position,seed,game);
        row.recorded={plies:recorded.moves.length,matchesRecordedMoves:recorded.matchesRecordedMoves,
          playedSha256:sha(fourStateTraceText(recorded.moves)),outcome:recorded.outcome};
      }
      rows.push(row);console.log(row.id,row.plies,row.outcome,row.matchesRecordedMoves);
    }
    const dir=new URL("audit-results/victory-march/",root);await mkdir(dir,{recursive:true});
    const full=JSON.stringify({evidenceSha256:wire.evidenceSha256,node:process.versions.node,shard:arg,
      startFingerprint,endFingerprint:await liveFingerprint(),rows})+"\n";
    await writeFile(new URL("four-state-live-"+sha(full)+".json",dir),full);console.log("Evidence",sha(full));
    if(rows.some(r=>r.outcome!=="White captured the king"||!r.matchesRecordedMoves&&!r.recorded?.matchesRecordedMoves))process.exitCode=1;
  }
}
