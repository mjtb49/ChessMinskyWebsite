import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {SparseGame} from "../../../src/chess/game.js";
import {localBlackReplies} from "../../../src/review/march/games/march-clock-branches.js";
import {clockReviewGames} from "../../../src/review/march/games/march-four-alternatives.js";
import {haltChamber,haltChamberCases} from "../../../src/review/march/games/march-halt-chamber-replays.js";
import {localReviewBranch} from "../../../src/review/march/march-local-defense-review.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {forkMarchGame,marchHistoryFailure} from "../../../src/march/victory-march-history.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {checkClockMarks} from "../evidence/check-halt-clock-path.js";
import {collectionFingerprint,publishedFourStateBoard} from "./probe-four-state-interiors.js";

const dir=new URL("../../../audit-results/victory-march/halt-clock/",import.meta.url);
const data=name=>readFile(new URL("../../../src/data/"+name+".json",import.meta.url));
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const compact=m=>[m.from,m.to,m.piece,m.captured??null];
const bounds={blackTurns:8,nodesPerReference:3000};

async function survey(store,policy,position,record){
  const moves=[...position.mainline.slice(0,record.prefix),...record.moves];
  const marks=checkClockMarks(store,moves,record.activationPly);
  assert.equal(marks?.visited.length,5);assert.ok(marks.ok&&marks.exit);
  const mark=marks.visited[4],base=new SparseGame(store),pocket=haltChamber(store,moves);
  for(const m of moves.slice(0,mark)){
    const played=await base.move(m.from,m.to);assert.ok(played.ok,played.message);
    assert.deepEqual(compact(base.history.at(-1)),compact(m));assert.equal(base.halfmoves,m.halfmoveClock);
  }
  const invariants=await policy.worldInvariants(),line=g=>g.history.slice(mark).map(compact);
  const stats={nodes:0,choices:0,byPiece:{},wins:0,maxPlies:0};
  const wins=[],stops=[],failures=[];
  async function explore(board,depth){
    assert.equal(board.turn,"B");assert.equal(board.outcome,null);
    if(depth===bounds.blackTurns||stats.nodes>=bounds.nodesPerReference){stops.push(line(board));return;}
    stats.nodes++;
    await invariants.inspect(board);
    const failure=await marchHistoryFailure(board,await victoryMarchState(board),undefined,invariants);
    assert.ok(!failure,failure?.reason);
    const choices=await localBlackReplies(pocket,board);
    assert.ok(choices.length,"Black has no physical native HALT move before king capture");
    for(const black of choices){
      stats.choices++;stats.byPiece[black.piece]=(stats.byPiece[black.piece]??0)+1;
      const next=forkMarchGame(board);invariants.inheritCheckedHistory(board,next);
      try{
        const played=await next.move(black.from,black.to);assert.ok(played.ok,played.message);
        assert.deepEqual(compact(next.history.at(-1)),compact(black));assert.equal(next.outcome,null);
        const white=await policy.propose(next);assert.ok(white.ok&&!white.priorInvariantFailure,white.priorInvariantFailure?.reason??white.reason);
        const reply=await policy.play(next,white);assert.ok(reply.ok,reply.message);assert.ok(next.halfmoves<100);
        if(next.outcome){
          assert.equal(next.outcome.winner,"W");assert.equal(next.history.at(-1).captured,"kingsB");
          const trace=line(next);wins.push(trace);stats.wins++;stats.maxPlies=Math.max(stats.maxPlies,trace.length);
        }else await explore(next,depth+1);
      }catch(error){failures.push({line:line(next),selected:compact(black),error:error.message});}
    }
  }
  try{await explore(base,0);}catch(error){failures.push({line:[],error:error.message});}
  return {reference:record.id,mark,prefixSha256:sha(JSON.stringify(base.history.map(compact))),stats,wins,stops,failures};
}

async function checkReview(store,position,record,row){
  const remaining=new Set(row.wins.map(trace=>JSON.stringify(trace)));
  const cases=haltChamberCases(record);
  for(const choice of cases){
    assert.equal(choice.ply,row.mark);
    const branch=await localReviewBranch(store,position,record,choice);
    assert.equal(branch.outcome,"White captured the king",branch.detail);
    const moves=branch.moves.slice(choice.ply-branch.prefix);
    assert.ok(moves.filter(m=>m.piece.endsWith("B")).every(m=>m.role==="HALT chamber defense"));
    assert.ok(remaining.delete(JSON.stringify(moves.map(compact))),"Viewer produced a different chamber line at "+choice.chamber);
  }
  assert.equal(remaining.size,0,"The menu does not cover every terminal line");
  return cases.length;
}

const [fourBytes,clockBytes]=await Promise.all([data("march-four-interiors"),data("march-halt-clock")]);
const four=expandFourStateMarch(JSON.parse(fourBytes)),refs=clockReviewGames(four,JSON.parse(clockBytes));
const {store}=await publishedFourStateBoard(true),policy=new WhiteStrategy(store);
const result={bounds,runtime:await collectionFingerprint(),sources:{four:sha(fourBytes),clocks:sha(clockBytes)},references:[]};
try{
  assert.equal(refs.length,6);
  for(const record of refs){
    const position=four.positions[record.position],row=await survey(store,policy,position,record);
    if(process.argv.includes("--check-review"))row.reviewWins=await checkReview(store,position,record,row);
    result.references.push(row);console.log(record.id,row.mark,JSON.stringify(row.stats),row.stops.length,"stops,",row.failures.length,"failures");
    if(row.stops.length||row.failures.length)process.exitCode=1;
  }
}finally{policy.dispose();}
const bytes=JSON.stringify(result)+"\n",hash=sha(bytes);
await mkdir(dir,{recursive:true});await writeFile(new URL(hash+".json",dir),bytes);console.log("HALT chamber evidence",hash);
