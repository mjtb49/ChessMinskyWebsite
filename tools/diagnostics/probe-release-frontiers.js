// Reconstruct the published pending positions in the sandbox, including their
// White replies. Branch at the saved Black cursor and optionally again on the
// next Black turn. The remaining moves in each line use a deterministic policy.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {compileAuditWhitePolicy} from "../../src/analysis/search/black-deviation-audit.js";
import {whiteQueenReleaseArrangements} from "../../src/analysis/search/white-queen-release-audit.js";
import {deviationRegions} from "../../src/analysis/components/black-deviation-regions.js";
import {localAuditSetup,scopedBlackReplies} from "../../src/analysis/components/interior-analysis.js";
import {trackReleaseInvariantActors} from "../../src/analysis/components/release-actor-tracking.js";
import {decodeAuditReport} from "../../src/review/deviations/audit-report-view.js";
import {deviationPendingReplies} from "../../src/review/deviations/black-deviation-review.js";
import {BlackDeviationSession} from "../../src/review/deviations/black-deviation-session.js";
import {physicalProbeFingerprint} from "../march/fixtures/march-physical-fingerprint.js";

const root=new URL("../../",import.meta.url);
const sha=value=>createHash("sha256").update(value).digest("hex");
const compact=move=>({from:move?.from??null,to:move?.to??null,piece:move?.piece??null,captured:move?.captured??null,...(move?.pass?{pass:true}:{})});
const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];
const args={source:"state_blocks/jz.txt",report:"compact",fork:1,turns:14};
for(const option of process.argv.slice(2)){
  const match=/^--(source|report|fork|turns|index)=(.+)$/.exec(option);
  if(!match)throw Error("Expected --source=PATH --report=compact|full --fork=1|2 --turns=N [--index=N].");
  const [,key,value]=match;
  args[key]=["index","fork","turns"].includes(key)?Number(value):value;
}
if(!["state_blocks/jz.txt","state_blocks/black_input_gate.txt"].includes(args.source)||
   !["compact","full"].includes(args.report)||![1,2].includes(args.fork)||!Number.isSafeInteger(args.turns)||args.turns<args.fork||
   (args.index!==undefined&&(!Number.isSafeInteger(args.index)||args.index<0)))throw Error("Invalid release frontier selection.");

function scopeAfterCapture(session,existing){
  if(existing)return existing;
  const {history,stateQueenOrigin,boundaryBaseline,interiorBaseline}=session;
  let queen=stateQueenOrigin;
  for(const [index,move] of history.entries()){
    if(!move.from||move.piece!=="queensW"||!same(move.from,queen))continue;
    queen=move.to;
    if(move.captured!=="pawnsB")continue;
    const {actors,actorLocations}=boundaryBaseline;
    const pawn=trackReleaseInvariantActors(actors,actorLocations,history.slice(0,index))
      .find(state=>state.actor.piece==="pawnsB"&&state.at&&same(state.at,move.to));
    const areaId=pawn&&interiorBaseline.actorAreas.get(pawn.actor.id);
    if(!areaId)throw Error("Missing original interior for the pawn on "+move.to);
    return {areaId,strictOriginalActors:true,actors:actors.filter(actor=>interiorBaseline.actorAreas.get(actor.id)===areaId)
      .map(actor=>({...actor,start:actorLocations.get(actor.id),areaId}))};
  }
  return null;
}

function pressure(replies,white,id,first,second,turn){
  const suffix=new Set((white.release?.sequence??[]).slice(-4).map(move=>move.to?.join()));
  const emphasis=(first+second)%3;
  let best,bestScore=-1;
  for(const move of replies){
    let rank=0;
    if(move.captured==="queensW")rank=5;
    else if(move.captured)rank=4;
    else if(suffix.has(move.to?.join()))rank=3;
    else if([move.piece==="pawnsB",move.piece==="bishopsB",move.pass][emphasis])rank=2;
    const tie=Number.parseInt(sha(id+":"+first+":"+turn+":"+JSON.stringify(compact(move))).slice(0,8),16)/2**32;
    if(rank+tie>bestScore){bestScore=rank+tie;best=move;}
  }
  assert.ok(best,"Black has at least the abstract pass");
  return best;
}

function takeTurn(session,move){
  const result=move?.pass||!move?session.pass():session.play(move.from,move.to);
  assert.ok(result.ok,result.message);
  const {black,white}=result.turn;
  const outcome=session.outcome?session.outcome.winner==="W"?"White king capture":"Black king capture":session.releaseComplete?"queen move":
    white.kind==="pass"||white.kind==="stopped"?session.releaseStatus?.status??white.kind:null;
  return {black:compact(black),white:compact(white),outcome,...(outcome&& !session.releaseComplete&&!session.outcome?{reason:white.reason}:{})};
}

function probe(item,row,template,phases,regions){
  const phase=phases.find(phase=>phase.id===item.arrangementId);
  const setup=localAuditSetup(template.pieces,phase.setup),policy=compileAuditWhitePolicy(template,setup.board,null,phase);
  const session=new BlackDeviationSession({template,arrangement:{...phase,setup:setup.setup},policy,regions,
    queenStops:[phase.stateQueenOrigin],stateQueen:phase.stateQueenOrigin,queenBudget:0});
  // The audit starts on White's turn after an outside tempo. The opening
  // sandbox pass supplies that tempo and changes no square of the position.
  for(let i=0;i<item.witness.length;i+=2){
    const turn=takeTurn(session,item.witness[i-1]);
    assert.deepEqual(turn.white,compact(item.witness[i]),item.id+" differs at White ply "+(i+1));
    assert.equal(turn.outcome,null,item.id+" settled in its saved prefix");
  }
  const start=session.cursor,openings=deviationPendingReplies({template:row,item}),branches=[];
  const replyMoves=()=>scopedBlackReplies(session.board,item.bounds,{scope:scopeAfterCapture(session,item.interiorScope),
    history:session.history,allowBlackPass:true,registerQueens:false,protectedQueenOrigins:setup.protectedQueenOrigins});
  const firstTurnEndpoints=[];
  for(const [first,opening] of openings.entries()){
    session.seek(start);
    let choices=[opening],prefix=[];
    if(args.fork===2){
      const played=takeTurn(session,opening);
      if(played.outcome){firstTurnEndpoints.push(played);continue;}
      prefix=[played];
      choices=replyMoves();
    }
    const fork=session.cursor;
    for(const [second,nextMove] of choices.entries()){
      session.seek(fork);
      const line=[...prefix],candidates=[];
      let move=nextMove;
      while(line.length<args.turns){
        const played=takeTurn(session,move);
        line.push(played);
        if(played.outcome||line.length===args.turns)break;
        const replies=replyMoves();
        candidates.push(replies.length);
        move=pressure(replies,session.turns[session.cursor-1].white,item.id,first,second,line.length-1);
      }
      branches.push({line,candidates,outcome:line.at(-1).outcome??"turn limit"});
    }
  }
  return {id:item.id,arrangement:item.arrangementId,area:item.releaseArea,prefixPlies:item.witness.length,
    cursor:item.pendingBlackReplyCursor,firstReplies:openings.length,closedBeforeSecond:firstTurnEndpoints.length,firstTurnEndpoints,branches};
}

const runtime=await physicalProbeFingerprint(import.meta.url),published=await readFile(new URL("src/data/white-queen-release-audit.json",root));
const publication=JSON.parse(published),bytes=args.report==="full"?await readFile(new URL(publication.publication.archivePath,root)):published;
if(args.report==="full")assert.equal(sha(bytes),publication.publication.fullEvidenceSha256);
const templateBytes=await readFile(new URL("src/data/templates.json",root)),{templates}=JSON.parse(templateBytes);
const template=templates.find(template=>template.source===args.source),row=decodeAuditReport(JSON.parse(bytes)).templates.find(row=>row.source===args.source);
const phases=whiteQueenReleaseArrangements(templates).get(args.source),regions=deviationRegions(template,phases.map(phase=>phase.stateQueenOrigin));
const pending=row.cases.filter(item=>item.kind==="pending-frontier");
if(args.index!==undefined&&!pending[args.index])throw Error("No retained frontier at index "+args.index);
const cases=[];
for(const item of args.index===undefined?pending:[pending[args.index]]){
  const result=probe(item,row,template,phases,regions);
  cases.push(result);
  const counts={};for(const branch of [...result.firstTurnEndpoints,...result.branches])counts[branch.outcome]=(counts[branch.outcome]??0)+1;
  console.log(item.id,JSON.stringify(counts));
}
const finalRuntime=await physicalProbeFingerprint(import.meta.url);
assert.equal(finalRuntime,runtime,"The release responder or the probe changed during the run.");
const evidence=JSON.stringify({node:process.version,runtime,finalRuntime,inputSha256:sha(bytes),templateSha256:sha(templateBytes),settings:args,cases});
const digest=sha(evidence),directory=new URL("audit-results/pre-march-frontiers/",root);
await mkdir(directory,{recursive:true});await writeFile(new URL(digest+".json",directory),evidence);
console.log("Release frontier SHA-256 "+digest);
