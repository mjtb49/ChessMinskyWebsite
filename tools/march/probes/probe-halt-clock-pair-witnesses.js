import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {SparseGame} from "../../../src/chess/game.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {clockReviewGames} from "../../../src/review/march/games/march-four-alternatives.js";
import {clockKingWait,localActors,localBlackReplies} from "../../../src/review/march/games/march-clock-branches.js";
import {clockBishopPaths as paths,clockBishopReferences as positions} from "../../../src/review/march/games/march-clock-pair-cases.js";
import {forkMarchGame,marchHistoryFailure} from "../../../src/march/victory-march-history.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {checkClockMarks} from "../evidence/check-halt-clock-path.js";
import {clockArrival} from "../fixtures/march-clock-arrival.js";
import {publishedFourStateBoard,collectionFingerprint} from "./probe-four-state-interiors.js";
import {playClockLine} from "./probe-halt-clock-defenses.js";

const root=new URL("../../../",import.meta.url),dir=new URL("audit-results/victory-march/halt-clock/",root);
const data=async name=>JSON.parse(await readFile(new URL("src/data/"+name+".json",root)));

async function stepWhite(board,policy,moves){
  const w=await policy.propose(board);
  assert.ok(w.ok&&!w.priorInvariantFailure,w.reason??w.priorInvariantFailure?.reason);
  const played=await policy.play(board,w);
  assert.ok(played.ok,played.message);assert.ok(board.halfmoves<100);
  moves.push([w.from,w.to,w.piece,w.captured??null]);
}

async function thirdReplies(board,record,store,policy,invariants,arrival){
  const f={...await localActors(store,record.clock),policy},rows=[];
  for(const black of [...await localBlackReplies(f,board),await clockKingWait(f,board)]){
    const fork=forkMarchGame(board);invariants.inheritCheckedHistory(board,fork);
    const continuation=[];
    try{
      const b=await fork.move(black.from,black.to);assert.ok(b.ok,b.message);
      await stepWhite(fork,policy,continuation);
      if(!fork.outcome)for(const m of await playClockLine(f,fork,"wait",100))continuation.push([m.from,m.to,m.piece,m.captured??null]);
      assert.equal(fork.history.at(-1).captured,"kingsB");
      const marks=checkClockMarks(store,fork.history,record.activationPly,arrival);
      assert.ok(marks?.ok&&marks.exit&&marks.visited.length===5&&!marks.clearanceErrors?.length);
      rows.push({black,plies:fork.history.length-board.history.length,continuation});
    }catch(error){rows.push({black,error:error.message,continuation:[...continuation,...error.continuation??[]]});}
  }
  return rows;
}

async function trial(board,record,path,store,policy,invariants,finish,arrival,checkThird){
  const branch=forkMarchGame(board),moves=[];
  invariants.inheritCheckedHistory(board,branch);
  const at=p=>p.map((v,i)=>v+record.clock[i]);
  let second="played",third;
  try{
    for(let turn=0;turn<(finish?100:2)&&!branch.outcome;turn++){
      let m=turn<2?{from:at(path[turn]),to:at(path[turn+1]),piece:"bishopsB"}:await clockKingWait({store},branch);
      if(turn===1){
        const bishop=await branch.pieceAt(...m.from),target=await branch.pieceAt(...m.to);
        if(bishop!==m.piece||target?.endsWith("B")||!await branch.validatePattern(m.piece,m.from,m.to,target)){
          second="unavailable after White's response";
          m=await clockKingWait({store},branch);
        }
      }
      assert.equal(await branch.pieceAt(...m.from),m.piece);
      const played=await branch.move(m.from,m.to);assert.ok(played.ok,played.message);
      const actual=branch.history.at(-1);moves.push([actual.from,actual.to,actual.piece,actual.captured]);
      await stepWhite(branch,policy,moves);
      if(turn===1&&checkThird&&!branch.outcome)third=await thirdReplies(branch,record,store,policy,invariants,arrival);
    }
    if(finish){
      assert.equal(branch.outcome?.winner,"W","No physical king capture in 100 White turns.");
      assert.equal(branch.history.at(-1).captured,"kingsB");
      const marks=checkClockMarks(store,branch.history,record.activationPly,arrival);
      assert.ok(marks?.ok&&marks.exit&&marks.visited.length===5,"The resulting win missed a required mark or lower exit.");
    }
    const failure=third?.find(r=>r.error);
    return {ok:!failure,second,moves,...(third?{third}:{}),...(failure?{reason:failure.error}:{})};
  }catch(e){return {ok:false,second,reason:e.message,moves};}
}

const args=process.argv.slice(2),finish=args.includes("--finish"),checkThird=args.includes("--third"),only=args.find(v=>v.startsWith("--only="))?.slice(7);
assert.ok(!only||only in paths||only==="shield"||only==="lane","Unknown witness type");
const four=expandFourStateMarch(await data("march-four-interiors")),wire=await data("march-halt-clock"),refs=clockReviewGames(four,wire);
const {store}=await publishedFourStateBoard(true),policy=new WhiteStrategy(store),invariants=await policy.worldInvariants();
const result={source:wire.fullSha256,node:process.version,runtime:await collectionFingerprint(),finish,only:only??null,...(checkThird?{checkThird}:{}),rows:[]};
let expected=0;
try{
  for(const [suffix,cases] of positions){
    const record=refs.find(g=>g.id==="halt-clock-"+suffix),prefix=[...four.positions[record.position].mainline.slice(0,record.prefix),...record.moves];
    const board=new SparseGame(store),arrival=clockArrival(store,prefix,record.activationPly);
    assert.equal(record.start,arrival.flank);
    const targets=new Map();
    for(const [type,turns] of Object.entries(cases)){
      if(only&&type!==only&&!(only==="shield"&&type.endsWith("Shield"))&&!(only==="lane"&&!type.endsWith("Shield")))continue;
      for(const turn of turns)for(const path of paths[type]){
        const ply=record.start+2*turn;
        if(!targets.has(ply))targets.set(ply,[]);
        targets.get(ply).push({type,path});
        expected++;
      }
    }
    for(const m of prefix.slice(0,Math.max(0,...targets.keys()))){
      const actual=await board.move(m.from,m.to);assert.ok(actual.ok,actual.message);
      assert.equal(board.history.at(-1).captured,m.captured??null);
      const ply=board.history.length;
      if(!targets.has(ply))continue;
      await invariants.inspect(board);
      const march=await victoryMarchState(board);
      if(march?.part)assert.equal(await marchHistoryFailure(board,march,undefined,invariants),null);
      for(const {type,path} of targets.get(ply)){
        const row=await trial(board,record,path,store,policy,invariants,finish,arrival,checkThird);
        result.rows.push({reference:record.id,ply,type,path,...row});
        if(!row.ok)console.log("Failure",record.id,ply,type,path.join(" / "),row.reason);
      }
    }
    console.log(record.id,"finished",result.rows.filter(q=>q.reference===record.id).length);
  }
}finally{policy.dispose();}
assert.equal(result.rows.length,expected);
const last=await collectionFingerprint();if(last!==result.runtime)result.finishedRuntime=last;
const bytes=JSON.stringify(result)+"\n",digest=createHash("sha256").update(bytes).digest("hex");
await mkdir(dir,{recursive:true});await writeFile(new URL(digest+".json",dir),bytes);
console.log(JSON.stringify({digest,total:result.rows.length,failed:result.rows.filter(r=>!r.ok).length,
  secondPrevented:result.rows.filter(r=>r.second!=="played").length,maxPlies:Math.max(...result.rows.map(r=>r.moves.length)),
  ...(checkThird?{thirdReplies:result.rows.reduce((n,r)=>n+(r.third?.length??0),0)}:{})}));
if(result.rows.some(r=>!r.ok))process.exitCode=1;
