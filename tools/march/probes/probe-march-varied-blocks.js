import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {mkdir,writeFile} from "node:fs/promises";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {componentName} from "../../../src/ui/component-names.js";
import {packVariedBlocks} from "../../../src/review/march/games/march-varied-blocks.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";
import {captureBranchBoard,captureBranchPoints} from "../../../src/review/march/captures/march-capture-branch.js";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {usesForbiddenMarchPipe} from "../../../src/march/routes/victory-march-route.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";

// Seeded alternatives to the primary game's block square. Each tuple gives
// the completed source ply, original register index and physical interposition.
export const seed="2026-11-25:legal-crossing-obstructions:1";
export const variedBlockCases=[
  ["nice-5-logic",[[141,1,[163,-2388],"register"],[171,2,[-47,-2478],"exterior"]]],
  ["number-9-register",[[213,2,[-47,-6126],"exterior"]]],
  ["collatz-13-exterior",[[87,2,[3239,-5216],"register"],[217,0,[3373,-8709],"exterior"],
    [217,0,[3373,-8709],"exterior",{from:[-256,-8711],to:[3375,-8711],wait:[[100,19],[104,23]]}]]],
  ["collatz-20-crossing",[[169,2,[1483,-14255],"exterior"],[143,2,[1483,-12516],"register"]]],
  ["collatz-20-jz-branch",[[205,1,[4649,-9430],"register"]]]
];
const load=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name+".json",import.meta.url)));
const [library,catalog]=await Promise.all([load("victory-march-games").then(expandMarchGames),load("builder-pieces")]);
const same=(a,b)=>a&&b&&a.join()===b.join();
const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));

async function playWhite(game,strategy){
  const move=await strategy.propose(game);
  assert.ok(move.ok,move.reason);assert.ok(!move.priorInvariantFailure,move.priorInvariantFailure?.reason);
  if(move.piece==="queensW")assert.equal(await usesForbiddenMarchPipe(game,move.from,move.to),false);
  const played=await strategy.play(game,move);assert.ok(played.ok,played.message);
  return move;
}

async function blackReply(game,waits,ply){
  const [stateQueen,...registers]=machineSnapshot(game.store.manifest,game.history).positions,captures=[];
  for(const from of registers.filter(Boolean))for(const ray of await game.slidingRayLimits(from,"queensB")){
    if(!ray.capture||!Number.isFinite(ray.distance))continue;
    const to=[from[0]+ray.dx*ray.distance,from[1]+ray.dy*ray.distance],victim=await game.pieceAt(...to);
    if(victim!=="kingsW"&&(victim!=="queensW"||same(to,stateQueen)))continue;
    const priority=createHash("sha256").update(seed+ply+from.join()+to.join()).digest("hex");
    captures.push({from,to,king:victim==="kingsW",priority});
  }
  if(captures.length)return captures.sort((a,b)=>Number(b.king)-Number(a.king)||a.priority.localeCompare(b.priority))[0];
  for(const {from,to,piece} of waits)if(await game.pieceAt(...from)===piece&&!await game.pieceAt(...to)
    &&await game.validatePattern(piece,from,to,null))return {from,to};
  return proposeDeviatorWait(game);
}

export async function runVariedBlockCases(id,offers){
  const records=[];
  const record=library.games.find(g=>g.id===id),position=library.positions[record.position];
  const built=await createCustomPosition(position.definition,"victory-march-probe",catalog);
  const store=new PositionStore(built.manifest,built.templates,"",built.chunks);
  const {game:base,moves}=await captureBranchPoints(store,position,record),strategy=new WhiteStrategy(store),waits=[];
  for(const m of record.moves.filter(m=>["HALT king","Gate bishop","Black wait"].includes(m.role)&&!m.captured))
    for(const [from,to] of [[m.from,m.to],[m.to,m.from]])if(!waits.some(w=>same(w.from,from)&&same(w.to,to)))waits.push({from,to,piece:m.piece});
  try{
    for(const [ply,register,block,region,guard] of offers){
      const game=captureBranchBoard(base,ply-(guard?2:0)),wait=guard?.wait??[moves[ply].from,moves[ply].to];
      const startPly=game.history.length,suffix=[];
      function save(role,proposal){
        const {from,to,piece,captured}=game.history.at(-1);
        suffix.push({from,to,piece,...(captured?{captured}:{}),halfmoveClock:game.halfmoves,role,...(proposal?.marchStage?{stage:proposal.marchStage}:{}),...(proposal?.marchGate?{marchGate:proposal.marchGate}:{})});
      }
      if(guard){
        assert.ok(machineSnapshot(store.manifest,game.history).positions.slice(1).some(p=>same(p,guard.from)));
        assert.ok((await game.move(guard.from,guard.to)).ok);
        save("Register deployment");const move=await playWhite(game,strategy);save(move.role??"White response",move);
      }
      const compared=captureBranchBoard(game,game.history.length);
      assert.ok((await compared.move(...wait)).ok);
      const control=await strategy.propose(compared);assert.ok(control.ok,control.reason);
      // The challenge was chosen on the reference game's ray. A newer march
      // can send another pair after the recorded wait. The separately prepared
      // guarded position has no corresponding White move in the base history.
      const intended=guard?control:moves[ply+1];
      assert.equal(intended.piece,"queensW");
      assert.equal(await compared.pieceAt(...intended.from),"queensW");
      const target=await compared.pieceAt(...intended.to);
      assert.ok(await compared.validatePattern("queensW",intended.from,intended.to,target),"The reference ray is clear after the wait");
      assert.ok((await strategy.play(compared,control)).ok,"The current response to the control wait is playable");
      assert.ok(!same(block,intended.from)&&!same(block,intended.to));
      const delta=p=>[p[0]-intended.from[0],p[1]-intended.from[1]],direction=delta(intended.to),offset=delta(block);
      assert.equal(direction[0]*offset[1]-direction[1]*offset[0],0,"Register lies on the intended queen ray");
      assert.equal(distance(intended.from,block)+distance(block,intended.to),distance(intended.from,intended.to));
      const from=machineSnapshot(store.manifest,game.history).positions[register+1];
      assert.equal(await game.pieceAt(...block),null);
      assert.ok((await game.move(from,block)).ok);
      assert.equal(await game.validatePattern("queensW",intended.from,intended.to,target),false,"The physical register obstructs the reference ray");
      save("Register block");
      const challengePly=game.history.length;
      if(guard)assert.ok(await game.validatePattern("queensB",guard.to,block,"queensB"));
      for(let n=0;n<360&&!game.outcome;n++){
        if(game.turn==="W"){
          const move=await playWhite(game,strategy);save(move.role??"White response",move);
        }
        else{
          const black=await blackReply(game,waits,n);
          assert.ok(black?.from,black?.reason);assert.ok((await game.move(black.from,black.to)).ok);
          const played=game.history.at(-1);
          save(played.piece==="queensB"&&played.captured?"Register interception":played.piece==="kingsB"?"HALT king":played.piece==="bishopsB"?"Gate bishop":"Black wait");
        }
        assert.ok(game.halfmoves<100);
      }
      assert.equal(game.outcome?.reason,"king-capture",id+" after ply "+ply);
      assert.equal(game.outcome.winner,"W");
      const active=await victoryMarchState(game);
      const activations=active.activations.map(({part,ply,origin})=>({ply:ply+1,component:componentName(store.templates[part[1]].source),source:store.templates[part[1]].source,componentOrigin:part.slice(2,4),queenOrigin:origin}));
      records.push({id:id+"-block-"+ply+(guard?"-guarded":""),base:id,startPly,challengePly,region,guarded:Boolean(guard),block,register,
        intended:[intended.from,intended.to],wait,...(!same(intended.from,control.from)||!same(intended.to,control.to)?{currentWaitReply:[control.from,control.to]}:{}),
        moves:suffix,activations,outcome:"White captured the king"});
    }
  }finally{strategy.dispose();}
  return records;
}

export async function collectVariedBlocks(){
  const games=[],responderSha256=await physicalProbeFingerprint(import.meta.url);
  for(const [id,offers] of variedBlockCases){const rows=await runVariedBlockCases(id,offers);games.push(...rows);console.log(id,rows.length);}
  const hash=s=>createHash("sha256").update(s).digest("hex");
  assert.equal(await physicalProbeFingerprint(import.meta.url),responderSha256,"The physical responder changed during the interpositions.");
  const data={sourceSha256:hash(JSON.stringify(library)+"\n"),seed,node:process.versions.node,responderSha256,continuationLimit:360,games};
  const body=JSON.stringify(data)+"\n",fullSha256=hash(body),root=new URL("../../../",import.meta.url);
  const archive=new URL("audit-results/victory-march/varied-physical/",root);await mkdir(archive,{recursive:true});
  await writeFile(new URL(fullSha256+".json",archive),body);
  const compact=packVariedBlocks(library,{...data,fullSha256});
  const rendered=JSON.stringify(compact)+"\n",file=new URL((process.argv.includes("--publish")?"src/data/":".tmp/")+"march-varied-blocks.json",root);
  if(process.argv.includes("--publish")){const old=await readFile(file).catch(e=>{if(e.code!=="ENOENT")throw e;});if(old)await writeFile(new URL(hash(old)+".json",archive),old);}
  await writeFile(file,rendered);console.log(hash(rendered),Buffer.byteLength(rendered));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await collectVariedBlocks();
