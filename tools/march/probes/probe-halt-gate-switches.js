import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {cpus} from "node:os";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {checkRoot,loadGames,replayGame} from "./probe-march-counterplay.js";
import {localCandidates} from "../fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";

const phases=["halt-clock-entry","halt-clock-bishop"],games=["two-halts-left","two-halts-right"];
const runtime=await physicalProbeFingerprint(import.meta.url);
const dir=new URL("../../../audit-results/victory-march/halt-gate-switches/"+runtime+"/",import.meta.url);
const {library,inputs}=await loadGames();
const ids=process.argv.slice(2);
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const hash=b=>createHash("sha256").update(b).digest("hex");
const settings={depth:2,tail:0,localOnly:true};
const sustained={...settings,depth:8,tail:110};

function chooseMoves(gates,first){
  return async(board,_reference,_settings,_leg,_wait,trace)=>{
    const previous=trace.at(-2),white=trace.at(-1);
    const parts=previous?gates.filter(p=>p[2]!==previous.placement[0]):gates;
    const eligible=(await localCandidates(board,parts)).map(m=>({...m,families:["local"]}));
    assert.ok(eligible.length,"The opposite gate has no local attack");
    if(!first)return {eligible,selected:eligible};
    // In the longer lines the first move fixes an original actor and the
    // physical opening. Thereafter, alternate gates even after a capture.
    // Try to recapture White's last mover, then take queens, then disturb
    // a gate with an actor that has not used this move in the line.
    if(!previous){
      const move=eligible.find(m=>same(m.from,first.from)&&same(m.to,first.to));
      assert.ok(move,"Selected opening was not reproduced");
      return {eligible,selected:[move]};
    }
    const score=m=>120*Number(Boolean(m.captured)&&same(m.to,white.to))+
      80*Number(m.captured==="queensW")+45*Number(Boolean(m.captured))+
      20*Number(m.piece==="bishopsB")+6*Number(m.piece==="pawnsB")-
      30*trace.filter(a=>a.piece===m.piece&&same(a.from,m.from)&&same(a.to,m.to)).length;
    const selected=eligible.slice().sort((a,b)=>score(b)-score(a)).slice(0,1);
    return {eligible,selected};
  };
}

await mkdir(dir,{recursive:true});
for(const id of ids.length?ids:games){
  assert.ok(games.includes(id),"Unknown two-HALT game");
  const {game,moves,seedSha256}=await replayGame(id,library);
  const kingFiles=game.store.manifest.kings.black.map(([x])=>x);
  const gates=game.store.manifest.overview.components.filter(([i,x])=>
    game.store.templates[i].source==="transitions/fifty_move_rule_gate.txt"&&kingFiles.includes(x+7))
    .map(([i,x,y])=>[null,i,x,y]);
  assert.equal(gates.length,2);
  const strategy=new WhiteStrategy(game.store);
  try{
    for(const phase of phases){
      const start=moves.findIndex(m=>m.stage===phase)+1;
      assert.ok(start>0);
      const immediate=await checkRoot(game,moves,start,settings,strategy,chooseMoves(gates));
      const families=new Set(),lines=[];
      const options=immediate.nodes[0]?.candidates ?? [];
      // Keep the first example of every placement, pocket, piece and target
      // type (or quiet move) from the full physical first-turn inventory.
      for(const move of options){
        const tag=[move.placement,move.interior,move.piece,move.captured??"quiet"].join("/");
        if(families.has(tag))continue;
        families.add(tag);
        lines.push(await checkRoot(game,moves,start,sustained,strategy,chooseMoves(gates,move)));
      }
      assert.equal(await physicalProbeFingerprint(import.meta.url),runtime,"Source changed during probe");
      const result={runtime,inputs,seedSha256,node:process.version,cpu:cpus()[0].model,
        platform:process.platform,arch:process.arch,id,phase,start,settings,sustained,immediate,lines};
      const bytes=JSON.stringify(result),digest=hash(bytes);
      await writeFile(new URL(id+"-"+phase+"-"+digest+".json",dir),bytes);
      const failures=immediate.leaves.filter(l=>!["Continuation bound","White king capture"].includes(l.outcome));
      failures.push(...lines.flatMap(l=>l.leaves.filter(x=>x.outcome!=="White king capture")));
      console.log(id,phase,start,JSON.stringify(immediate.outcomes),lines.length,"longer lines",failures.length,"failures",digest);
      if(failures.length){console.log(failures[0].outcome,failures[0].detail ?? failures[0].moves.at(-1));process.exitCode=1;}
    }
  }finally{strategy.dispose();}
}
