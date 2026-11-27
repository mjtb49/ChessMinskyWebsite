import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {clockReviewGames} from "../../../src/review/march/games/march-four-alternatives.js";
import {crossingRookGames} from "../../../src/review/march/games/march-crossing-rook-replays.js";
import {localReviewBranch,localReviewChoices,localReviewNextPosition} from "../../../src/review/march/march-local-defense-review.js";
import {clockBishopCases} from "../../../src/review/march/games/march-clock-pair-cases.js";
import {haltChamberCases} from "../../../src/review/march/games/march-halt-chamber-replays.js";
import {readMarchReplay} from "../../../src/review/march/march-physical-replay.js";
import {checkClockMarks} from "../../../tools/march/evidence/check-halt-clock-path.js";
import {publishedFourStateBoard} from "../../../tools/march/probes/probe-four-state-interiors.js";

const read=async file=>JSON.parse(await readFile(new URL("../../../src/data/"+file,import.meta.url)));
const four=expandFourStateMarch(await read("march-four-interiors.json"));
const games=clockReviewGames(four,await read("march-halt-clock.json"));
const {store}=await publishedFourStateBoard(true);

test("the HALT chamber menu starts at mark five and its original rook can repeatedly interpose",async()=>{
  for(const record of games){
    const cases=haltChamberCases(record),moves=[...four.positions[record.position].mainline.slice(0,record.prefix),...record.moves];
    assert.equal(cases.length,14);
    assert.equal(new Set(cases.map(c=>c.title)).size,14);
    assert.equal(cases[0].ply,checkClockMarks(store,moves,record.activationPly).visited[4]);
  }
  const record=games.find(g=>g.id==="halt-clock-wait"),choice=haltChamberCases(record).at(-1);
  const line=await localReviewBranch(store,four.positions[record.position],record,choice);
  const moves=line.moves.slice(choice.ply-line.prefix);
  assert.deepEqual(moves.filter((_,i)=>i%2===0).map(m=>[m.piece,m.to,m.role]),[19,20,19,20].map(y=>["rooksB",[25,y],"HALT chamber defense"]));
  assert.equal(moves.length,8);assert.equal(moves.at(-1).captured,"kingsB");
  assert.equal(line.outcome,"White captured the king",line.detail);
});

test("the reviewer runs consecutive bishop moves from the correct physical clock position",async()=>{
  const all=games.flatMap(clockBishopCases);
  assert.equal(all.length,51);
  const record=games.find(g=>g.id==="halt-clock-wait");
  const choice=clockBishopCases(record).find(c=>c.pair==="lowerShield-34-1");
  const branch=await localReviewBranch(store,four.positions[record.position],record,choice);
  assert.equal(branch.outcome,"White captured the king",branch.detail);
  const {moves}=await readMarchReplay(store,four,branch);
  assert.deepEqual(moves[choice.ply].to,choice.move.to);
  assert.deepEqual(moves[choice.ply+2].to,choice.second.to);
  assert.equal(moves[choice.ply+2].captured,"pawnsW");
  assert.equal(moves[choice.ply+3].captured,"bishopsB");
  assert.equal(moves.at(-1).captured,"kingsB");
  assert.ok(checkClockMarks(store,moves,record.activationPly).exit);
});

test("the next Black choice uses the board after the live White reply, including a king wait",async()=>{
  const record=games.find(g=>g.id==="halt-clock-wait"),position=four.positions[record.position];
  const {ply,move,second}=clockBishopCases(record).find(c=>c.pair==="lowerShield-34-1");
  const {choices:replies}=await localReviewNextPosition(store,position,record,{ply,move});
  const strike=replies.find(m=>m.from.join()===second.from.join()&&m.to.join()===second.to.join());
  assert.equal(strike?.captured,"pawnsW");
  const wait=replies.find(m=>m.piece==="kingsB");
  assert.ok(wait);
  const branch=await localReviewBranch(store,position,record,{ply,move,second:wait});
  const {moves}=await readMarchReplay(store,four,branch);
  assert.deepEqual(moves[ply+2].to,wait.to);
  assert.equal(moves.at(-1).captured,"kingsB");
  assert.ok(checkClockMarks(store,moves,record.activationPly).exit);
});

test("a named bishop pair offers each surviving local defender and the king from its physical third turn",async()=>{
  const record=games.find(g=>g.id==="halt-clock-wait"),position=four.positions[record.position];
  const pair=clockBishopCases(record).find(c=>c.pair==="lowerShield-34-1");
  const {branch:preview,choices}=await localReviewNextPosition(store,position,record,pair);
  const previewPly=preview.prefix+preview.moves.length;
  assert.equal(previewPly,pair.ply+4);
  assert.deepEqual(preview.moves.at(-4).to,pair.move.to);
  assert.deepEqual(preview.moves.at(-2).to,pair.second.to);
  assert.deepEqual(preview.moves.at(-1).to,pair.second.to);
  assert.equal(preview.moves.at(-1).captured,"bishopsB");
  assert.deepEqual(choices.map(m=>m.piece).sort(),[...Array(6).fill("bishopsB"),"kingsB","pawnsB","pawnsB"]);
  assert.ok(choices.every(m=>m.from.join()!==pair.second.to.join()));
  const third=choices.find(m=>m.from.join()==="27,51"&&m.to.join()==="27,50");
  assert.ok(third);
  const result=await localReviewBranch(store,position,record,{...pair,third});
  assert.deepEqual(result.moves.slice(0,preview.moves.length),preview.moves);
  const {moves}=await readMarchReplay(store,four,result),actual=moves[previewPly];
  assert.equal(actual.piece,third.piece);assert.deepEqual(actual.from,third.from);assert.deepEqual(actual.to,third.to);
  for(const m of moves.slice(previewPly+1).filter(m=>m.piece.endsWith("B")))assert.equal(m.role,"HALT king shuttle");
  assert.equal(moves.at(-1).captured,"kingsB");
  assert.ok(checkClockMarks(store,moves,record.activationPly).exit);
  await assert.rejects(localReviewBranch(store,position,record,{...pair,third:pair.second}),/third Black move is unavailable/);
});

test("the crossing reviewer follows the original patrolling rook and plays a selected legal alternative",async()=>{
  const {store:plain}=await publishedFourStateBoard(false);
  const [{record}]=crossingRookGames(four,await read("march-crossing-rooks.json")).filter(g=>g.record.id.endsWith("-rook-patrol"));
  const position=four.positions[record.position],choices=await localReviewChoices(plain,position,record);
  assert.ok(choices.every(c=>["rooksB","kingsB"].includes(c.move.piece)));
  const responses=choices.filter(c=>c.ply+1===record.challengePly);
  assert.ok(responses.filter(c=>c.move.piece==="rooksB").length>1);
  assert.ok(responses.some(c=>c.move.piece==="kingsB"));
  const original=record.moves[record.challengePly-record.prefix-1];
  const alternative=responses.find(c=>c.move.piece==="rooksB"&&c.move.to.join()!==original.to.join());
  const branch=await localReviewBranch(plain,position,record,alternative);
  assert.equal(branch.outcome,"White captured the king",branch.detail);
  const replay=await readMarchReplay(plain,four,branch);
  assert.equal(replay.moves[record.challengePly-1].role,"Crossing rook");
  assert.deepEqual(replay.moves[record.challengePly-1].to,alternative.move.to);
  assert.equal(replay.moves.at(-1).captured,"kingsB");
});

test("the six inspectable clock games reach the king through all five marked squares",async()=>{
  assert.equal(games.length,6);
  assert.equal(games.reduce((sum,g)=>sum+g.seedCount,0),216);
  for(const g of games){
    const replay=await readMarchReplay(store,four,g);
    const marks=checkClockMarks(store,replay.moves,g.activationPly);
    assert.equal(marks.visited.length,5);
    assert.ok(marks.exit);
    assert.equal(replay.moves.at(-1).captured,"kingsB");
    const exchanges=g.moves.filter(m=>m.role==="Clock pawn recapture");
    assert.equal(exchanges.length,g.defense==="recapture"?2:g.id==="halt-clock-opposite-gates"?1:0);
    for(const m of exchanges){assert.equal(m.piece,"pawnsB");assert.equal(m.captured,"queensW");}
    assert.ok(g.moves.filter(m=>m.role==="Local clock reply").every(m=>m.piece.endsWith("B")));
  }
});

test("the first clock reference can play its last published sustained variation",async()=>{
  const record=games.find(g=>g.id==="halt-clock-recapture");
  assert.equal(record.seedCount,48);
  const result=await localReviewBranch(store,four.positions[record.position],record,{seed:48,ply:record.start});
  const {moves}=await readMarchReplay(store,four,result);
  assert.ok(checkClockMarks(store,moves,record.activationPly).exit);
  assert.equal(result.outcome,"White captured the king");
  assert.equal(moves.at(-1).captured,"kingsB");
});

test("the reviewer enumerates the original local defenders and plays a chosen challenge through king capture",async()=>{
  const g=games.find(row=>row.defense==="recapture"),position=four.positions[g.position],choices=await localReviewChoices(store,position,g);
  const challenge=g.challengePly,black=g.moves[challenge-1-g.prefix];
  const here=choices.filter(row=>row.ply+1===challenge);
  assert.ok(here.some(row=>row.move.piece==="bishopsB"));
  assert.ok(here.some(row=>row.move.piece==="kingsB"));
  const take=here.find(row=>row.move.to.join()===black.to.join()&&row.move.from.join()===black.from.join());
  assert.ok(take);
  const branch=await localReviewBranch(store,position,g,take);
  assert.equal(branch.outcome,"White captured the king",branch.detail);
  const replay=await readMarchReplay(store,four,branch);
  assert.equal(replay.moves[challenge-1].role,"Local clock reply");
  assert.ok(checkClockMarks(store,replay.moves,branch.activationPly).exit);
});

test("a different first bishop move in the three-bishop game continues with physical king waits",async()=>{
  const g=games.find(record=>record.id==="halt-clock-opposite-gates"),position=four.positions[g.position];
  const choices=await localReviewChoices(store,position,g),first=g.moves[g.start-g.prefix];
  const other=choices.find(c=>c.ply===g.start&&c.move?.piece==="bishopsB"&&c.move.from.join()!==first.from.join());
  assert.ok(other);
  const branch=await localReviewBranch(store,position,g,other),replay=await readMarchReplay(store,four,branch);
  assert.equal(replay.moves[g.start].role,"Local clock reply");
  assert.ok(replay.moves.slice(g.start+1).filter(m=>m.piece.endsWith("B")).every(m=>m.piece==="kingsB"&&!m.captured));
  assert.ok(checkClockMarks(store,replay.moves,g.activationPly).exit);assert.equal(replay.moves.at(-1).captured,"kingsB");
});
