import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {localActors,clockBlackReply as blackReply,clockKingWait as wait,clockReplayActivations,localBlackReplies as localClockReplies,seededClockDefense} from "../../../src/review/march/games/march-clock-branches.js";
import {packFourAlternatives} from "../../../src/review/march/games/march-four-alternatives.js";
import {checkClockMarks} from "../evidence/check-halt-clock-path.js";
import {SparseGame} from "../../../src/chess/game.js";
import {forkMarchGame,marchHistoryFailure} from "../../../src/march/victory-march-history.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {clockArrival} from "../fixtures/march-clock-arrival.js";
import {collectionFingerprint,publishedFourStateBoard} from "./probe-four-state-interiors.js";
import {haltChamber} from "../../../src/review/march/games/march-halt-chamber-replays.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";

const root=new URL("../../../",import.meta.url);
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const compact=m=>({from:m.from,to:m.to,piece:m.piece,...(m.captured?{captured:m.captured}:{}),
  ...(m.role?{role:m.role}:{}),...(m.marchStage?{stage:m.marchStage}:{}),...(m.marchGate?{marchGate:m.marchGate}:{})});

export async function haltClockFixture(deviation=189){
  const data=expandFourStateMarch(JSON.parse(await readFile(new URL("src/data/march-four-interiors.json",root))));
  const record=data.games.find(g=>g.id===`four-state-machine-fifty-ply-${deviation}`);
  assert.ok(record,"No saved four-state game for that deviation");
  const {store}=await publishedFourStateBoard(true),base=new SparseGame(store);
  const moves=[...data.positions[record.position].mainline.slice(0,record.prefix),...record.moves];
  const arrival=clockArrival(store,moves,record.activationPly);
  assert.ok(arrival?.flank,"The selected game must physically breach the HALT lock");
  for(const m of moves.slice(0,arrival.flank))assert.ok((await base.move(m.from,m.to)).ok);
  const clock=await localActors(store,arrival.clock),[ox,oy]=arrival.clock;
  return {...clock,base,data,record,arrival,local:([x,y])=>[x-ox,y-oy],world:([u,v])=>[ox+u,oy+v],policy:new WhiteStrategy(store)};
}
export {localClockReplies};

function fork(game){const copy=new SparseGame(game.store);copy.restore(game.snapshot());copy.history=game.history.slice();return copy;}

async function playPair(f,game,black){
  const b=await game.move(black.from,black.to);assert.ok(b.ok,b.message);
  assert.equal(game.outcome,null,"Black ended the game");
  const w=await f.policy.propose(game);
  assert.ok(w.ok,w.reason);assert.ok(!w.priorInvariantFailure,w.priorInvariantFailure?.reason);
  const played=await f.policy.play(game,w);assert.ok(played.ok,played.message);
  assert.ok(game.halfmoves<100);
  return compact(w);
}

// Supplement the complete immediate-reply sweep with continued physical
// games: either take every offered gate exchange, or allow an outside tempo.
export async function playClockLine(f,game,style,limit,visit,referenceMoves=null){
  const moves=[];
  try{
    for(let turn=0;turn<limit&&!game.outcome;turn++){
      if(visit)await visit(game,turn);
      const black=referenceMoves?referenceMoves[2*turn]:await blackReply(f,game,style);
      assert.ok(black,"The reference ended before a physical king capture");
      let white;
      try{white=await playPair(f,game,black);}catch(error){error.lastBlack=compact(black);throw error;}
      if(referenceMoves){
        const expected=referenceMoves[2*turn+1];
        assert.deepEqual([white.from,white.to,white.piece,white.captured??null],[expected.from,expected.to,expected.piece,expected.captured??null]);
      }
      moves.push({...compact(black),halfmoveClock:game.history.at(-1).before.halfmoves},
        {...white,halfmoveClock:game.halfmoves});
    }
    assert.equal(game.outcome?.reason,"king-capture","The local line did not reach the king within its turn budget");
  }catch(error){error.continuation=moves;throw error;}
  return moves;
}

export async function surveyClock(f,{style="recapture",limit=100,from=0,count=Infinity,continueLines=false,depth=1,nodeLimit=1000,verbose=false}={},referenceMoves=null){
  const rows=[],failures=[];
  const stats={referencePositions:0,expanded:0,localMoves:0,waits:0,immediate:0,finished:0,markedWins:0,earlyWins:0,depthStops:0,nodeStops:0};
  const invariants=await f.policy.worldInvariants();
  const failure=(ply,line,e)=>{
    failures.push({ply,line,reason:e.message,...(e.lastBlack?{lastBlack:e.lastBlack}:{}),...(e.continuation?{continuation:e.continuation}:{})});
    if(verbose&&failures.length<=12)console.log("failure",ply,JSON.stringify(line),e.message);
  };
  async function explore(board,remaining,line,ply){
    if(stats.expanded>=nodeLimit){stats.nodeStops++;return;}
    stats.expanded++;
    await invariants.inspect(board);
    const march=await victoryMarchState(board);
    if(march?.part)await marchHistoryFailure(board,march,undefined,invariants);
    const choices=await localClockReplies(f,board);
    for(const m of [...choices,await wait(f,board)]){
      if(m.role)stats.waits++;else stats.localMoves++;
      const probe=forkMarchGame(board),trace=[...line,compact(m)];
      invariants.inheritCheckedHistory(board,probe);
      try{
        const w=await playPair(f,probe,m);stats.immediate++;
        const row={ply,black:compact(m),white:w};
        if(!line.length)rows.push(row);
        if(!probe.outcome&&remaining>1){await explore(probe,remaining-1,trace,ply);continue;}
        if(continueLines&&!probe.outcome)row.continuation=await playClockLine(f,probe,style,limit);
        if(probe.outcome){
          assert.equal(probe.outcome.winner,"W");
          assert.equal(probe.history.at(-1).captured,"kingsB");
          row.marks=checkClockMarks(f.store,probe.history,f.record.activationPly);
          assert.ok(row.marks?.ok,"The played win bypassed the marked HALT clock");
          if(row.marks.exit)stats.markedWins++;else stats.earlyWins++;
          stats.finished++;
        }
        else stats.depthStops++;
      }catch(e){failure(ply,trace,e);}
    }
  }
  let reference;
  try{
    reference=await playClockLine(f,fork(f.base),style,limit,async(game,turn)=>{
      if(turn<from||turn>=from+count)return;
      if(verbose&&turn%5===0)console.log("reference turn",turn,"checked",stats.immediate,"local replies and waits");
      stats.referencePositions++;await explore(game,depth,[],game.history.length);
    },referenceMoves);
  }catch(error){failure(null,[],error);}
  return {stats,reference,rows,failures};
}

// Let the king, its rook and its pawns play before White completes the clock,
// interleaving their moves with the bishops and pawns of the clock itself.
function combinedDefense(clock,chamber,seed){
  const profile=["chamber","clock","switch","mixed"][seed%4],visits=new Map();
  let turn=0;
  return async game=>{
    const candidates=[];
    for(const [area,fixture] of [["clock",clock],["chamber",chamber]]){
      for(const move of await localClockReplies(fixture,game))candidates.push({area,move});
    }
    const waiting=await proposeDeviatorWait(game);
    const key=m=>m.from+">"+m.to;
    if(waiting?.from&&!candidates.some(({move})=>key(move)===key(waiting)))candidates.push({area:"wait",move:waiting});
    const preferred=profile==="switch"?(turn%2?"clock":"chamber"):profile;
    const score=({area,move})=>{
      const id=key(move);
      const noise=parseInt(sha([seed,turn,id].join("/")).slice(0,8),16)/2**32;
      return 85*noise+68*Number(preferred===area)+12*Number(move.piece==="pawnsB")+
        180*Number(move.captured==="queensW")+1000*Number(move.captured==="kingsW")+
        25*Number(!!move.captured)-45*Number(area==="wait")-35*(visits.get(id)??0);
    };
    const ranked=candidates.map(candidate=>({...candidate,score:score(candidate)})).sort((a,b)=>b.score-a.score);
    assert.ok(ranked.length,"Black has no physical clock, chamber or waiting move");
    const {area,move}=ranked[0],id=key(move);
    visits.set(id,(visits.get(id)??0)+1);turn++;
    return {...move,role:area+" defense"};
  };
}

// Play sustained legal local resistance. Bias the sample toward a guard pawn
// taking the offered queen, or a bishop repeatedly changing the same gate.
// Every other original local move still has a chance to be selected.
export async function surveyClockVariations(f,{firstSeed,seeds,limit,chamber=false}){
  const stats={games:0,kingCaptures:0,fiveMarks:0,earlyKingCaptures:0,plies:0},failures=[],games=[];
  const pocket=chamber&&haltChamber(f.store,[...f.data.positions[f.record.position].mainline.slice(0,f.record.prefix),...f.record.moves]);
  for(let seed=firstSeed;seed<firstSeed+seeds;seed++){
    const board=fork(f.base),moves=[],choose=pocket?combinedDefense(f,pocket,seed):seededClockDefense(f,seed);
    stats.games++;
    try{
      for(let turn=0;turn<limit&&!board.outcome;turn++){
        const black=await choose(board);
        moves.push(compact(black));
        moves.push(await playPair(f,board,black));
      }
      assert.equal(board.outcome?.reason,"king-capture","Turn budget reached");
      assert.equal(board.outcome.winner,"W");stats.kingCaptures++;
      const marks=checkClockMarks(f.store,board.history,f.record.activationPly);
      assert.ok(marks?.ok,"Clock clearance or lower exit failed before the king capture.");
      if(marks.exit)stats.fiveMarks++;
      else stats.earlyKingCaptures++;
    }catch(error){failures.push({seed,reason:error.message});}
    games.push({seed,moves});stats.plies+=moves.length;
  }
  return {stats,failures,games};
}

// At each turn play every local reply and a distant wait on independent real
// boards. Choose the one that leaves White least advanced after her actual
// response. Opening orders exercise both gates and the third central bishop.
export const resistingClockOpenings={
  upperFirst:[[[12,26],[9,23]],[[9,15],[9,14]]],
  lowerFirst:[[[10,14],[11,15]],[[13,27],[13,26]]],
  centerFirst:[[[24,12],[30,18]],[[12,26],[16,22]]],
  lowerGuard:[[[9,15],[9,14]],[[24,12],[29,17]]],
  upperGuard:[[[13,27],[13,26]],[[10,14],[14,10]]],
};

const sameSquare=(a,b)=>a[0]===b[0]&&a[1]===b[1];
function lexLess(a,b){
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]<b[i];
  return false;
}

export async function surveyResistingClock(f,{opening,limit=100}){
  const initial=resistingClockOpenings[opening];assert.ok(initial,"Unknown clock opening");
  const moves=[],choices=[],stats={blackTurns:0,candidates:0,localBishopMoves:0,localPawnMoves:0,queenCaptures:0,oppositeGateMoves:0};
  let game=fork(f.base);
  for(let turn=0;turn<limit&&!game.outcome;turn++){
    const replies=[...await localClockReplies(f,game),await wait(f,game)];
    const line=checkClockMarks(f.store,game.history,f.record.activationPly,f.arrival),activeUpper=line.visited.length<3;
    const preferred=initial[turn]?.map(f.world),selected=preferred&&replies.find(m=>sameSquare(m.from,preferred[0])&&sameSquare(m.to,preferred[1]));
    const previous=game.history.at(-1),lastLocal=f.local(previous.to);
    let best;
    for(const black of replies){
      const probe=fork(game);let white;
      try{white=await playPair(f,probe,black);}
      catch(error){return {stats,moves,choices,failure:{atPly:game.history.length+1,black:compact(black),reason:error.message}};}
      stats.candidates++;
      if(selected&&black!==selected)continue;
      const local=f.local(black.to),isUpper=local[1]>19,other=black.piece!=="kingsB"&&isUpper!==activeUpper;
      const progress=checkClockMarks(f.store,probe.history,f.record.activationPly,f.arrival);
      const blockedMark=activeUpper?26:14,blocks=black.piece==="bishopsB"&&local[1]===blockedMark&&local[0]>4&&local[0]<22;
      const lostBishop=white.captured==="bishopsB",tookQueen=black.captured==="queensW";
      const nearLast=Math.max(Math.abs(lastLocal[0]-local[0]),Math.abs(lastLocal[1]-local[1]));
      // Occupying the active lane delays its next mark. Among equivalent
      // results prefer a disruptive move by Black's other gate or guard pawn.
      const score=[Number(!!probe.outcome),Number(!!progress.exit),progress.visited.length,Number(lostBishop),-Number(tookQueen),
        -Number(blocks),-Number(other),-Number(black.piece==="pawnsB"),Number(black.piece==="kingsB"),-Math.min(nearLast,32)];
      if(!best||lexLess(score,best.score))best={probe,black,white,score,other};
    }
    assert.ok(best);const {probe,black,white,other}=best;
    game=probe;stats.blackTurns++;stats.localBishopMoves+=Number(black.piece==="bishopsB");stats.localPawnMoves+=Number(black.piece==="pawnsB");
    stats.queenCaptures+=Number(black.captured==="queensW");stats.oppositeGateMoves+=Number(other);
    choices.push(replies.length);moves.push(compact(black),white);
  }
  const marks=checkClockMarks(f.store,game.history,f.record.activationPly,f.arrival);
  if(!marks.ok||game.outcome?.winner!=="W"||game.history.at(-1).captured!=="kingsB")
    return {moves,stats,choices,marks,failure:{reason:"Turn bound or invalid clock route before the king capture"}};
  return {moves,stats,choices,marks};
}

// First interfere from a different gate immediately after a critical pawn
// capture. On the next turn Black switches the attacked bishop, advances its
// guard, or waits. Continue every distinct combination physically to the king.
export async function surveyCrossGateReplies(f,limit=100){
  const gates=[{mark:[4,26],pawn:[7,23],guard:[13,27],bishop:[[12,26],[8,22]]},
    {mark:[18,14],pawn:[15,11],guard:[9,15],bishop:[[10,14],[14,10]]}];
  const central=[[24,12],[30,18]],rows=[],failures=[],seen=new Set();
  const stats={referenceGates:0,firstReplies:0,games:0,kingCaptures:0,whiteTurns:0,maxTurns:0};
  const switchMoves=(legal,ends)=>legal.filter(m=>m.piece==="bishopsB"&&ends.every(p=>
    sameSquare(p,f.local(m.from))||sameSquare(p,f.local(m.to))));
  const guardMoves=(legal,from)=>legal.filter(m=>m.piece==="pawnsB"&&sameSquare(from,f.local(m.from)));
  const reference=await playClockLine(f,fork(f.base),"wait",limit,async(board)=>{
    const last=board.history.at(-1),side=gates.findIndex(g=>sameSquare(g.mark,f.local(last.from))&&
      sameSquare(g.pawn,f.local(last.to))&&last.captured==="pawnsB"&&last.piece==="queensW");
    if(side<0||seen.has(side))return;
    seen.add(side);stats.referenceGates++;
    const active=gates[side],other=gates[1-side],legal=await localClockReplies(f,board);
    const probes=[...switchMoves(legal,other.bishop),...guardMoves(legal,other.guard),...switchMoves(legal,central)];
    for(const first of probes){
      const ahead=fork(board);let white;
      try{white=await playPair(f,ahead,first);}catch(error){failures.push({at:board.history.length+1,first:compact(first),reason:error.message});continue;}
      stats.firstReplies++;
      const next=await localClockReplies(f,ahead),switches=switchMoves(next,active.bishop);
      const alternate=next.find(m=>m.piece==="bishopsB"&&active.bishop.some(p=>sameSquare(p,f.local(m.from)))&&!switches.includes(m));
      const replies=[...switches,...(alternate?[alternate]:[]),...guardMoves(next,active.guard),await wait(f,ahead)];
      for(const second of replies){
        const line=fork(ahead),row={at:board.history.length+1,side,first:compact(first),white,second:compact(second)};
        stats.games++;
        try{
          row.response=await playPair(f,line,second);
          row.continuation=await playClockLine(f,line,"recapture",limit-2);
          row.marks=checkClockMarks(f.store,line.history,f.record.activationPly);
          assert.ok(row.marks?.ok,"Clock clearance or lower exit failed before the king capture");
          assert.equal(line.outcome?.winner,"W");assert.equal(line.history.at(-1).captured,"kingsB");
          const turns=(line.history.length-board.history.length)/2;
          stats.kingCaptures++;stats.whiteTurns+=turns;stats.maxTurns=Math.max(stats.maxTurns,turns);
        }catch(error){failures.push({...row,reason:error.message,continuation:error.continuation,lastBlack:error.lastBlack});}
        rows.push(row);
      }
    }
  });
  return {reference,stats,rows,failures};
}

async function publishClockExamples(){
  const games=[];
  let four;
  const references=[[189,"recapture",0],[493,"wait",96],[497,"wait",24],["497-register","wait",24],["505-register","wait",24]];
  for(const [deviation,style,seedCount] of references){
    const f=await haltClockFixture(deviation);
    try{
      const start=f.base.history.length,board=fork(f.base),moves=await playClockLine(f,board,style,100);
      const trace=[...f.base.history,...moves],marks=checkClockMarks(f.store,trace,f.record.activationPly);
      assert.ok(marks?.exit&&marks.visited.length===5,"Review game must traverse all five marks and exit");
      const recaptures=moves.flatMap((m,i)=>m.role==="Clock pawn recapture"?[start+i+1]:[]);
      if(style==="recapture")assert.equal(recaptures.length,2,"Both original guard pawns must physically recapture");
      const preopened=seedCount===24,title=preopened?"Previously opened clock · deviation at ply "+deviation.toString().split("-")[0]+
        (deviation.toString().endsWith("-register")?" with a register raid":" with a king wait"):undefined;
      four=f.data;games.push({base:f.record.id,id:"halt-clock-"+(preopened?deviation:style),start,clock:f.arrival.clock,style,seedCount,title,fifthMark:marks.visited[4],challengePly:recaptures[0]??marks.visited[0],
        activations:await clockReplayActivations(board),outcome:"White captured the king",moves});
    }finally{f.policy.dispose();}
  }
  const f=await haltClockFixture(189);
  try{
    const challenge=await surveyResistingClock(f,{opening:"upperFirst"});
    assert.ok(!challenge.failure,challenge.failure?.reason);
    const board=fork(f.base),moves=[];
    for(const m of challenge.moves){
      const played=await board.move(m.from,m.to),actual=board.history.at(-1);
      assert.ok(played.ok,played.message);assert.equal(m.piece,actual.piece);assert.equal(m.captured??null,actual.captured);
      const role=m.role??(m.piece.endsWith("W")?"White response":
        m.piece==="pawnsB"&&m.captured==="queensW"?"Clock pawn recapture":"Local clock reply");
      moves.push({...m,role,halfmoveClock:board.halfmoves});
    }
    assert.equal(board.outcome?.winner,"W");
    const marks=checkClockMarks(f.store,board.history,f.record.activationPly);
    assert.ok(marks.exit&&marks.visited.length===5);
    games.push({base:f.record.id,id:"halt-clock-opposite-gates",start:f.base.history.length,clock:f.arrival.clock,
      style:"wait",seedCount:0,title:"Upper bishop recloses while the lower gate attacks",challengePly:f.base.history.length+1,fifthMark:marks.visited[4],
      detail:"Black moves both guard pawns and all three bishops. The upper guard takes a released queen and White recaptures. If you choose a different Black move, Black waits with the king on subsequent turns.",
      activations:await clockReplayActivations(board),outcome:"White captured the king",moves});
  }finally{f.policy.dispose();}
  const dir=new URL("audit-results/victory-march/halt-clock/",root);await mkdir(dir,{recursive:true});
  const fourStateEvidenceSha256=four.runtime.fullEvidenceSha256;
  const dest=new URL("src/data/march-halt-clock.json",root),full=JSON.stringify({fourStateEvidenceSha256,games})+"\n",fullSha256=sha(full);
  const prior=await readFile(dest).catch(e=>{if(e.code!=="ENOENT")throw e;});
  if(prior)await writeFile(new URL(sha(prior)+".json",dir),prior);
  await writeFile(new URL(fullSha256+".json",dir),full);
  await writeFile(dest,JSON.stringify({...packFourAlternatives(four,games),fullSha256,fourStateEvidenceSha256,reviewSeeds:{"halt-clock-recapture":48}})+"\n");
  console.log(fullSha256);
}

if(process.argv.includes("--publish")&&process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  await publishClockExamples();
}else if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=Object.fromEntries(process.argv.slice(2).map(s=>s.slice(2).split("=")));
  const deviation=args.deviation??"189";
  assert.match(deviation,/^\d+(?:-register|-bishop)?$/,"Expected a four-state deviation number, optionally followed by -register or -bishop");
  const f=await haltClockFixture(deviation);
  const options=Object.hasOwn(args,"cross-gates")?{crossGates:true,limit:Number(args.turns??100)}:
    Object.hasOwn(args,"resist")?{opening:args.resist,limit:Number(args.turns??100)}:
    Object.hasOwn(args,"seeds")?{firstSeed:Number(args.seed??1),seeds:Number(args.seeds),limit:Number(args.turns??125),...(Object.hasOwn(args,"chamber")?{chamber:true}:{})}:{style:args.style??"recapture",from:Number(args.from??0),count:Number(args.count??100),
    limit:Number(args.turns??100),depth:Number(args.depth??1),nodeLimit:Number(args.nodes??10000),continueLines:Object.hasOwn(args,"continue"),verbose:Object.hasOwn(args,"verbose")};
  try{
    if("crossGates" in options)assert.ok(Number.isSafeInteger(options.limit)&&options.limit>=2);
    else if("opening" in options){assert.ok(Object.hasOwn(resistingClockOpenings,options.opening));assert.ok(Number.isSafeInteger(options.limit)&&options.limit>0);}
    else if("seeds" in options)assert.ok([options.firstSeed,options.seeds,options.limit].every(n=>Number.isSafeInteger(n)&&n>0),"Seed, sample count and turn limit must be positive integers");
    else{
      assert.ok(["recapture","wait"].includes(options.style),"Choose recapture or wait for the reference defense");
      assert.ok([options.from,options.count].every(n=>Number.isSafeInteger(n)&&n>=0),"Start and count must be nonnegative integers");
      assert.ok([options.limit,options.depth,options.nodeLimit].every(n=>Number.isSafeInteger(n)&&n>0),"Turn, depth and node budgets must be positive integers");
    }
    const runtime=await collectionFingerprint();
    const sources=["tools/march/probes/probe-halt-clock-defenses.js","src/review/march/games/march-clock-branches.js","tools/march/evidence/check-halt-clock-path.js",
      ...(options.chamber?["src/review/march/games/march-halt-chamber-replays.js","src/playback/deviator-wait.js"]:[])];
    const collector=Object.fromEntries(await Promise.all(sources.map(async path=>[path,sha(await readFile(new URL(path,root)))])));
    let result;
    if("crossGates" in options)result=await surveyCrossGateReplies(f,options.limit);
    else if("opening" in options){
      const line=await surveyResistingClock(f,options);
      result={...line,failures:line.failure?[line.failure]:[]};
    }else if("seeds" in options)result=await surveyClockVariations(f,options);
    else{
      let referenceMoves=null;
      if(args.reference){
        const {clockReviewGames}=await import("../../../src/review/march/games/march-four-alternatives.js");
        const publication=JSON.parse(await readFile(new URL("src/data/march-halt-clock.json",root)));
        const game=clockReviewGames(f.data,publication).find(g=>g.id===args.reference);
        assert.ok(game&&game.position===f.record.position&&game.prefix===f.record.prefix&&game.start===f.arrival.flank,"The chosen clock reference must share the physical deviation");
        options.reference=game.id;options.referenceSha256=publication.fullSha256;
        referenceMoves=game.moves.slice(game.start-game.prefix);
      }
      result=await surveyClock(f,options,referenceMoves);
    }
    const row={game:f.record.id,contact:f.arrival.flank,clock:f.arrival.clock,node:process.version,runtime,collector,fourStateEvidenceSha256:f.data.runtime.fullEvidenceSha256,options,...result};
    const bytes=JSON.stringify(row)+"\n",dir=new URL("audit-results/victory-march/halt-clock/",root);
    await mkdir(dir,{recursive:true});await writeFile(new URL(sha(bytes)+".json",dir),bytes);
    console.log(JSON.stringify({sha256:sha(bytes),stats:row.stats,failures:row.failures.length,
      first:row.failures.slice(0,3).map(({continuation,...f})=>({...f,last:continuation?.slice(-3)})),referencePlies:row.reference?.length}));
    if(row.failures.length||row.stats.nodeStops)process.exitCode=1;
  }finally{f.policy.dispose();}
}
