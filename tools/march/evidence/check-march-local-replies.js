import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {SparseGame} from "../../../src/chess/game.js";
import {compileBlackComponentBoundary} from "../../../src/analysis/components/black-component-boundary.js";
import {compileBlackInteriorPartition} from "../../../src/analysis/components/black-interior-partition.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {clockReviewGames} from "../../../src/review/march/games/march-four-alternatives.js";
import {crossingRookGames} from "../../../src/review/march/games/march-crossing-rook-replays.js";
import {localActors,localBlackReplies,clockBlackReply,clockKingWait} from "../../../src/review/march/games/march-clock-branches.js";
import {localReviewChoices} from "../../../src/review/march/march-local-defense-review.js";
import {forkMarchGame} from "../../../src/march/victory-march-history.js";
import {checkClockMarks} from "./check-halt-clock-path.js";
import {clockArrival} from "../fixtures/march-clock-arrival.js";
import {publishedFourStateBoard} from "../probes/probe-four-state-interiors.js";

const args=process.argv.slice(2),mode=args.shift();
const pairs=mode==="clock-pairs";
assert.ok(pairs||mode==="clock"||mode==="rook","Choose clock, clock-pairs or rook, followed by inventory or shard hashes.");
const root=new URL("../../../",import.meta.url),dir=new URL("audit-results/victory-march/"+(mode==="rook"?"crossing-rook":"halt-clock")+"/",root);
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const data=async name=>JSON.parse(await readFile(new URL("src/data/"+name+".json",root)));
const signature=m=>JSON.stringify([m.from,m.to,m.piece,m.captured??null]);
const key=(ply,m)=>ply+"/"+signature(m);
async function archive(digest){
  assert.match(digest,/^[0-9a-f]{64}$/);
  const bytes=await readFile(new URL(digest+".json",dir));
  assert.equal(sha(bytes),digest);return JSON.parse(bytes);
}

async function play(board,m,checkQuiet=true){
  const result=await board.move(m.from,m.to);
  assert.ok(result.ok,result.message);
  assert.equal(signature(board.history.at(-1)),signature(m));
  if(m.halfmoveClock!==undefined)assert.equal(board.halfmoves,m.halfmoveClock);
  if(checkQuiet)assert.ok(board.halfmoves<100,"The 100-quiet-ply clock expired.");
}

async function summarizeClock(store,position,record,shards){
  const prefix=[...position.mainline.slice(0,record.prefix),...record.moves];
  const options=(await localReviewChoices(store,position,record)).filter(c=>c.move);
  const available=new Set(options.map(c=>key(c.ply,c.move)));
  assert.equal(available.size,options.length);
  const arrival=clockArrival(store,prefix,record.activationPly),[ox,oy]=record.clock;
  const t=store.templates[store.manifest.overview.components.find(([i,x,y])=>x===ox&&y===oy&&
    store.templates[i].source.startsWith("transitions/fifty_move_rule_gate"))[0]];
  const boundary=compileBlackComponentBoundary(t),ownership=compileBlackInteriorPartition({boundary,regions:deviationRegions(t)});
  const actors=new Map(boundary.actors.map(a=>[[a.origin[0]+ox,a.origin[1]+oy].join(),ownership.actorAreas.get(a.id)?.split("/").at(-1)]));
  const rows=new Map(),runtimes=new Set();
  for(const [digest,s] of shards){
    assert.equal(s.contact,record.start);assert.equal(s.game,record.base);
    assert.equal(s.options.depth,pairs?2:1);assert.equal(s.options.continueLines,!pairs);
    assert.equal(s.options.style,record.defense);
    assert.equal(s.failures.length+s.stats.nodeStops,0);
    if(!pairs){assert.equal(s.stats.depthStops,0);assert.equal(s.stats.markedWins,s.rows.length);}
    assert.deepEqual(s.reference.map(signature),prefix.slice(record.start).map(signature));
    for(const row of s.rows){
      assert.ok(available.delete(key(row.ply,row.black)),"Duplicate or unavailable Black choice in "+digest);
      if(!rows.has(row.ply))rows.set(row.ply,[]);
      rows.get(row.ply).push(row);
    }
    runtimes.add(s.runtime);
  }
  assert.equal(available.size,0,"Some choices shown by the GUI lack a physical continuation");
  const counts=pairs?{turns:rows.size,byInterior:{},byPiece:{},first:options.length,second:0,
    terminal:0,atDepth:0}:{turns:rows.size,byInterior:{},byPiece:{},wins:0,maxPlies:0,replyPlies:0};
  const tally=(move,owners)=>{
    const piece=move.piece;
    counts.byPiece[piece]=(counts.byPiece[piece]??0)+1;
    if(piece==="kingsB")return;
    const area=owners.get(move.from.join());
    assert.ok(area,"Unknown original defender in "+record.id);
    counts.byInterior[area]=(counts.byInterior[area]??0)+1;
  };
  const relocate=(owners,move)=>{
    const src=move.from.join(),dest=move.to.join(),member=owners.has(src),area=owners.get(src);
    owners.delete(dest);
    if(member){owners.delete(src);owners.set(dest,area);}
  };
  const board=new SparseGame(store),clockActors=await localActors(store,record.clock);
  for(const m of prefix){
    const ply=board.history.length;
    for(const row of rows.get(ply)??[]){
      const branch=forkMarchGame(board),line=[row.black,row.white,...row.continuation??[]];
      tally(row.black,actors);
      if(pairs){
        await play(branch,row.black);await play(branch,row.white);
        if(!branch.outcome){
          const owners=new Map(actors);relocate(owners,row.black);relocate(owners,row.white);
          for(const second of [...await localBlackReplies(clockActors,branch),await clockKingWait(clockActors,branch)]){
            tally(second,owners);counts.second++;
          }
        }
        continue;
      }
      for(const [i,turn] of line.entries()){
        if(i&&branch.turn==="B")assert.equal(signature(turn),signature(await clockBlackReply(clockActors,branch,record.defense)));
        await play(branch,turn);
      }
      assert.equal(branch.outcome?.winner,"W");assert.equal(branch.outcome.reason,"king-capture");
      assert.equal(branch.history.at(-1).captured,"kingsB");
      const checked=checkClockMarks(store,branch.history,record.activationPly,arrival);
      assert.ok(checked.ok&&checked.exit&&checked.visited.length===5&&!checked.clearanceErrors?.length);
      assert.deepEqual([checked.visited,checked.exit],[row.marks.visited,row.marks.exit]);
      counts.wins++;counts.maxPlies=Math.max(counts.maxPlies,line.length);counts.replyPlies+=line.length;
    }
    relocate(actors,m);
    await play(board,m);
  }
  if(pairs){
    const total=field=>shards.reduce((n,[,s])=>n+s.stats[field],0);
    assert.equal(counts.first+counts.second,total("immediate"));
    assert.equal(counts.byPiece.kingsB,total("waits"));
    assert.equal(counts.first+counts.second-counts.byPiece.kingsB,total("localMoves"));
    counts.terminal=total("finished");counts.atDepth=total("depthStops");
  }else assert.equal(counts.wins,options.length);
  return {...counts,runtimes:[...runtimes].sort(),shards:shards.map(([digest])=>digest).sort()};
}

function movedRook(square,m){
  if(square===m.to.join()){assert.equal(m.captured,"rooksB");return null;}
  if(square!==m.from.join())return square;
  assert.equal(m.piece,"rooksB");return m.to.join();
}

async function summarizeRook(store,position,record,shards){
  const options=await localReviewChoices(store,position,record),available=new Map(options.map(c=>[key(c.ply,c.move),c]));
  assert.equal(available.size,options.length);
  const byPly=new Map(),runtimes=new Set();
  for(const [digest,s] of shards){
    assert.equal(s.game,record.id);assert.equal(s.wins,s.trials.length);
    assert.equal(s.totalChoices,options.length);
    for(const [i,t] of s.trials.entries()){
      const choice=key(t.choice.ply,t.choice.move),ordered=options[s.from+i];
      assert.equal(choice,key(ordered.ply,ordered.move));
      assert.ok(available.delete(choice),"Unexpected or duplicate choice in "+digest);
      assert.equal(t.outcome,"White captured the king");
      assert.equal(signature(t.moves[0]),signature(t.choice.move));
      if(!byPly.has(t.choice.ply))byPly.set(t.choice.ply,[]);
      byPly.get(t.choice.ply).push(t);
    }
    runtimes.add(s.runtime.sha256);
  }
  assert.equal(available.size,0,"Some choices offered in the GUI lack verified moves.");
  let rook=record.rookOrigin.join();
  const g=new SparseGame(store),counts={turns:byPly.size,rookMoves:0,kingWaits:0,rookTakesQueen:0,rookSurvives:0,wins:0,maxPlies:0,maxQuiet:0,replyPlies:0};
  for(const m of [...position.mainline.slice(0,record.prefix),...record.moves]){
    for(const {choice,moves} of byPly.get(g.history.length)??[]){
      assert.ok(rook&&await g.pieceAt(...rook.split(",").map(Number))==="rooksB");
      if(choice.move.piece==="rooksB"){
        assert.equal(choice.move.from.join(),rook);counts.rookMoves++;
        if(choice.move.captured==="queensW")counts.rookTakesQueen++;
      }else{assert.equal(choice.move.piece,"kingsB");counts.kingWaits++;}
      const branch=forkMarchGame(g);let current=rook;
      for(const [i,turn] of moves.entries()){
        if(i&&branch.turn==="B")assert.equal(signature(turn),signature(await clockKingWait({store},branch)));
        await play(branch,turn);counts.maxQuiet=Math.max(counts.maxQuiet,branch.halfmoves);current=movedRook(current,turn);
      }
      assert.equal(branch.outcome?.winner,"W");assert.equal(branch.outcome.reason,"king-capture");
      assert.equal(branch.history.at(-1).captured,"kingsB");
      counts.rookSurvives+=Number(!!current);counts.wins++;counts.maxPlies=Math.max(counts.maxPlies,moves.length);counts.replyPlies+=moves.length;
    }
    await play(g,m,position.definition.fiftyMoveRule||g.history.length+1>=record.activationPly);
    rook=movedRook(rook,m);
  }
  assert.equal(counts.wins,options.length);
  return {...counts,runtimes:[...runtimes].sort(),shards:shards.map(([digest])=>digest).sort()};
}

assert.ok(args.length,"Supply the SHA-256 of the verified inventory, or the contributing shard hashes.");
const four=expandFourStateMarch(await data("march-four-interiors")),wire=await data(mode==="rook"?"march-crossing-rooks":"march-halt-clock");
const games=mode==="rook"?crossingRookGames(four,wire).map(g=>g.record):clockReviewGames(four,wire),groups=new Map();
for(const id of args){
  const input=await archive(id);
  const pieces=input.groups?Object.values(input.groups).flatMap(g=>g.shards):[id];
  for(const digest of pieces){
    const s=id===digest?input:await archive(digest);
    const name=mode==="rook"?s.game:s.options.reference??(s.options.style==="recapture"?"halt-clock-recapture":"halt-clock-wait");
    const source=mode==="rook"?s.source:s.options.referenceSha256;
    if(source)assert.equal(source,wire.fullSha256);
    else assert.equal(s.fourStateEvidenceSha256,four.runtime.fullEvidenceSha256,"Local replies must use the current four-state evidence.");
    if(!groups.has(name))groups.set(name,[]);
    groups.get(name).push([digest,s]);
  }
}
assert.equal(groups.size,games.length,"Supply complete shards for each published reference.");
const stores=new Map(),result={node:process.version,source:wire.fullSha256,groups:{}};
for(const record of games){
  const pos=four.positions[record.position],clocked=pos.definition.fiftyMoveRule;
  if(!stores.has(clocked))stores.set(clocked,(await publishedFourStateBoard(clocked)).store);
  const store=stores.get(clocked),shards=groups.get(record.id);
  const summary=mode==="rook"?await summarizeRook(store,pos,record,shards):
    await summarizeClock(store,pos,{...record,base:wire.games.find(g=>g.id===record.id).base},shards);
  result.groups[record.id]=summary;
  console.log(record.id,JSON.stringify(summary));
}
const bytes=JSON.stringify(result)+"\n",digest=sha(bytes);
await writeFile(new URL(digest+".json",dir),bytes);
console.log("Verified inventory",digest);
