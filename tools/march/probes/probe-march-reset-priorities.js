import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {SparseGame} from "../../../src/chess/game.js";
import {findBlackKingCapture} from "../../../src/chess/king-squares.js";
import {forkMarchGame} from "../../../src/march/victory-march-history.js";
import {MARCH_CLOCK_RESET_HALFMOVES} from "../../../src/march/victory-march.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {conditionalGateId,gateWitnessArrival} from "../../../src/review/march/captures/march-gate-witness.js";
import {crossingRookGames} from "../../../src/review/march/games/march-crossing-rook-replays.js";
import {clockReviewGames} from "../../../src/review/march/games/march-four-alternatives.js";
import {standingRegisterInterception,WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {loadMarchTraceLibrary,marchTraceStore} from "../evidence/check-march-capture-traces.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";

const root=new URL("../../../",import.meta.url);
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const json=async file=>JSON.parse(await readFile(new URL("src/data/"+file+".json",root)));
const modes=["standard","raids","sacrifices","varied","gates","four"];
const clocks=[MARCH_CLOCK_RESET_HALFMOVES-1,MARCH_CLOCK_RESET_HALFMOVES,MARCH_CLOCK_RESET_HALFMOVES+1,98,99];
const resets=m=>m.piece==="pawnsW"||Boolean(m.captured);
const describe=m=>m?.ok===false?{ok:false,reason:m.reason}:{
  from:m.from,to:m.to,piece:m.piece,captured:m.captured??null,role:m.role,stage:m.marchStage??m.stage??null
};
const signature=m=>JSON.stringify([m.from,m.to,m.piece,m.captured??null]);

async function gamesFor(mode,library){
  if(mode!=="four")return library.games;
  // Include three ordinary games per board, then all six clock defenses
  // and four rook defenses with their specific original actors.
  const games=Object.keys(library.positions).flatMap(position=>library.games
    .filter(g=>g.position===position&&g.activationPly)
    .sort((a,b)=>hash(a.id).localeCompare(hash(b.id),"en")).slice(0,3));
  games.push(...clockReviewGames(library,await json("march-halt-clock")));
  games.push(...crossingRookGames(library,await json("march-crossing-rooks")).map(g=>g.record));
  return games;
}

async function checkPosition(board,policy){
  assert.ok(board.halfmoves<MARCH_CLOCK_RESET_HALFMOVES,"The reference must supply an ordinary-clock decision");
  const low=await policy.propose(board);
  const result={before:board.halfmoves,ordinary:describe(low),alternatives:[],failures:[]};
  if(!low.ok||low.priorInvariantFailure){
    result.failures.push("Missing or unsafe ordinary response");return result;
  }
  const invariants=await policy.worldInvariants();
  const afterLow=forkMarchGame(board);
  assert.ok((await afterLow.move(low.from,low.to)).ok);
  const ordinaryKingReply=!afterLow.outcome && await findBlackKingCapture(afterLow);
  if(ordinaryKingReply)result.ordinaryKingReply=describe(ordinaryKingReply);
  const registers=machineSnapshot(board.store.manifest,board.history).positions.slice(1);
  const register=m=>m.captured==="queensB" && registers.some(at=>at?.join()===m.to.join());
  for(const clock of clocks){
    const fork=forkMarchGame(board);
    invariants.inheritCheckedHistory(board,fork);
    fork.halfmoves=clock;
    const high=await policy.propose(fork);
    const trial={clock,reply:describe(high)};
    result.alternatives.push(trial);
    const higherCapture=high.ok && low.captured!=="kingsB" &&
      (high.captured==="kingsB" || register(high)&&!register(low));
    if(clock>=MARCH_CLOCK_RESET_HALFMOVES && higherCapture)trial.higherCapture=true;
    // A reset never displaces a permitted natural capture or pawn move.
    // King and surviving original register captures retain their own priority.
    if((clock<MARCH_CLOCK_RESET_HALFMOVES||resets(low)&&!ordinaryKingReply&&!higherCapture) && (!high.ok||signature(high)!==signature(low))){
      result.failures.push("Priority changed at "+clock);
    }
    if(!high.ok){
      if(!high.clockResetUnavailable)result.failures.push("Missing response at "+clock);
      continue;
    }
    if(high.captured && high.captured!=="kingsB" && await invariants.staticCaptureRestriction(high.to))
      result.failures.push("Capture on a fixed restriction at "+clock);
    if(register(high)){
      const contexts=await invariants.queenTargetDefenses(fork,high.to,{includeDefenderChain:false});
      trial.exposedRegister=contexts.some(c=>c.originallyExposed);
      if(contexts.some(c=>c.defense?.unsafeInOriginalPosition))result.failures.push("Capture on an originally unsafe exposure at "+clock);
    }
    const played=await policy.play(fork,high);
    trial.after=fork.halfmoves;
    if(!played.ok||high.priorInvariantFailure)result.failures.push("Illegal move or prior invariant failure at "+clock);
    if(clock>=MARCH_CLOCK_RESET_HALFMOVES && !fork.outcome && await findBlackKingCapture(fork))
      result.failures.push("Black can immediately capture a White king at "+clock);
    if(resets(high)?fork.halfmoves!==0:fork.halfmoves!==clock+1)result.failures.push("Incorrect resulting clock at "+clock);
    if(clock>=98&&!resets(high))result.failures.push("Last safe reset opportunity passed at "+clock);
    if(high.captured==="kingsB"&&fork.outcome?.winner!=="W")result.failures.push("King capture failed to end play at "+clock);
  }
  return result;
}

function standingTargets(board){
  const {manifest}=board.store;
  return machineSnapshot(manifest,board.history).positions.slice(1)
    .filter(at=>at && standingRegisterInterception(manifest.markers,board.history,at)>=0);
}

async function probe(mode,runtime,standingOnly){
  const {library,reportSha256}=await loadMarchTraceLibrary(mode),games=[],seen=new Set();
  for(const record of await gamesFor(mode,library)){
    if(!record.activationPly)continue;
    const position=library.positions[record.position],store=await marchTraceStore(position);
    const board=record.id===conditionalGateId?(await gateWitnessArrival(store)).game:new SparseGame(store);
    const policy=new WhiteStrategy(store),moves=[...position.mainline.slice(0,record.prefix),...record.moves];
    const rows=[],groups=new Set(),start=JSON.stringify([position.definition,position.stockMachine,board.snapshot().dynamic.size?record.id:null]);
    const prefix=createHash("sha256").update(start);
    let sampled=0;
    try{
      for(const [i,m] of moves.entries()){
        if(i>=record.activationPly && m.piece.endsWith("W")){
          const group=resets(m)?[m.role,m.stage,m.piece,m.captured??"push"].join("/"):"quiet";
          const digest=prefix.copy().digest("hex");
          if(!groups.has(group)){
            groups.add(group);
            if(!seen.has(digest)){
              seen.add(digest);
              sampled++;
              const targets=standingOnly?standingTargets(board):null;
              if(!targets||targets.length){
                const row={ply:i+1,group,prefix:digest,recorded:describe(m),...await checkPosition(board,policy)};
                if(targets)row.standingTargets=targets;
                rows.push(row);
                if(row.failures.length)console.error(record.id,i+1,row.failures.join(", "));
              }
            }
          }
        }
        const played=await board.move(m.from,m.to);
        assert.ok(played.ok,record.id+" ply "+(i+1)+": "+played.message);
        assert.equal(board.history.at(-1).piece,m.piece);
        assert.equal(board.history.at(-1).captured,m.captured??null);
        assert.equal(board.halfmoves,m.halfmoveClock);
        prefix.update(signature(m));
      }
    }finally{policy.dispose();}
    games.push({id:record.id,position:record.position,sourceSha256:hash(JSON.stringify([position,record])),sampled,rows});
  }
  const rows=games.flatMap(g=>g.rows),failures=rows.filter(r=>r.failures.length);
  const result={node:process.version,runtime,mode,reportSha256,clocks,standingOnly,games};
  const archive=new URL("audit-results/victory-march/clock-priorities/",root),bytes=JSON.stringify(result)+"\n",digest=hash(bytes);
  await mkdir(archive,{recursive:true});
  await writeFile(new URL(digest+".json",archive),bytes);
  console.log(mode,games.length,"games",rows.length,"positions",failures.length,"failures",digest);
  if(failures.length)process.exitCode=1;
}

const args=process.argv.slice(2),standingOnly=args.includes("--standing-interceptions");
const chosen=args.filter(arg=>arg!=="--standing-interceptions");
if(chosen.some(mode=>!modes.includes(mode)))throw Error("Choose one or more of "+modes.join(", "));
const runtime=await physicalProbeFingerprint(import.meta.url);
for(const mode of chosen.length?chosen:modes)await probe(mode,runtime,standingOnly);
assert.equal(await physicalProbeFingerprint(import.meta.url),runtime,"Probe or physical responder changed during the comparison");
