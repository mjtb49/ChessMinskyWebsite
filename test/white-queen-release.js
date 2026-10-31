import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chooseWhiteQueenRelease,chooseNewlyFreedWhiteQueen,listWhiteReleaseCandidates,localWhiteMainLineMove,localWhiteExitContext,legalWhiteReleaseMove,whiteReleaseSafety} from "../dist/white-queen-release.js";
import {boardMove,finiteMoves,finiteBlackReplies} from "../dist/finite-review-board.js";
import {compileWhiteCapturePolicy,chooseWhiteCapture} from "../dist/white-strategy.js";

const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url),"utf8"));
const same=(a,b)=>a&&b&&a.join()===b.join();
function fixture(source,queen){
  const template=templates.find(t=>t.source===source),board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  if(queen){assert.ok(!board.has(queen.join())||board.get(queen.join())==="queensW");board.set(queen.join(),"queensW");}
  return {template,board,stateQueen:queen,history:[],limits:{maxNodes:8,maxWhiteMoves:20}};
}
function replay(f,reply){
  let board=f.board,queen=f.stateQueen;const history=[];
  const sequence=reply.release.sequence;assert.ok(sequence.length>1);
  for(const [index,move]of sequence.entries()){
    assert.ok(legalWhiteReleaseMove(board,move),`legal planned move ${index}: ${JSON.stringify(move)}`);
    assert.equal(board.get(move.to.join())??null,move.captured);
    const stateMove=same(move.from,queen),endpoint=move.piece==="queensW"&&!stateMove;
    assert.equal(endpoint,index===sequence.length-1,"the first non-state queen move is exactly the endpoint");
    const next=boardMove(board,move.from,move.to);board=next.board;history.push(next.move);if(stateMove)queen=move.to;
    assert.deepEqual(whiteReleaseSafety(board,{template:f.template,stateQueen:queen}).violations,[],`safe stage ${index}`);
  }
  return {board,queen,history};
}

test("standard gate follows the manuscript pawn staircase and stops at its first non-state queen",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),reply=chooseWhiteQueenRelease(f.board,f);
  assert.equal(reply.ok,true);assert.equal(reply.release.opening.kind,"critical-gate-pawn");assert.deepEqual(reply.to,[151,14]);
  assert.deepEqual(reply.release.sequence.slice(0,7).map(m=>[m.piece,m.to]),[
    ["queensW",[151,14]],["queensW",[152,14]],["pawnsW",[151,14]],["queensW",[152,13]],
    ["queensW",[153,12]],["queensW",[152,13]],["pawnsW",[153,12]]]);
  assert.equal(reply.release.status,"candidate-line");replay(f,reply);
});

test("translated and reflected gate motifs retain legal clearance sequences",()=>{
  for(const queen of [[154,17],[66,17],[96,17],[8,17]]){
    const f=fixture("misc/inc_state_middle.txt",queen),reply=chooseWhiteQueenRelease(f.board,f);
    assert.equal(reply.ok,true,`gate ${queen}`);replay(f,reply);
  }
});

test("a deferred guard-pawn push makes the gate bishop capture take priority",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),black=boardMove(f.board,[145,18],[145,17]);
  f.board=black.board;f.history=[black.move];const reply=chooseWhiteQueenRelease(f.board,f);
  assert.equal(reply.ok,true);assert.deepEqual(reply.to,[146,17]);assert.equal(reply.captured,"bishopsB");
  assert.equal(reply.release.opening.kind,"unguarded-gate-bishop");replay(f,reply);
});

test("an undefended bishop interrupts an existing pawn sequence before the next scripted move",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),first=chooseWhiteQueenRelease(f.board,f);
  let applied=boardMove(f.board,first.from,first.to);f.board=applied.board;f.history.push(applied.move);f.stateQueen=first.to;
  applied=boardMove(f.board,[146,17],[150,13]);f.board=applied.board;f.history.push(applied.move);
  const reply=chooseWhiteQueenRelease(f.board,{...f,continuation:first.release});
  assert.equal(reply.ok,true);assert.deepEqual(reply.to,[150,13]);assert.equal(reply.captured,"bishopsB");
  assert.equal(reply.release.bishopDetour,true);replay(f,reply);
});

test("a safely capturable gate bishop remains compulsory when its later release suffix is blocked",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),first=chooseWhiteQueenRelease(f.board,f);
  let applied=boardMove(f.board,first.from,first.to);f.board=applied.board;f.history.push(applied.move);f.stateQueen=first.to;
  applied=boardMove(f.board,[146,17],[150,13]);f.board=applied.board;f.history.push(applied.move);
  // A changed local fixture invalidates the later bishop-clearance step while
  // leaving the immediate gate-bishop capture legal and safe.
  f.board.set("152,10","pawnsW");f.limits={maxNodes:1,maxWhiteMoves:2};
  const reply=chooseWhiteQueenRelease(f.board,{...f,continuation:first.release});
  assert.equal(reply.ok,true);assert.deepEqual(reply.to,[150,13]);assert.equal(reply.captured,"bishopsB");
  assert.equal(reply.release.status,"inconclusive");assert.equal(reply.release.endpoint,null);assert.equal(reply.release.pendingContinuation,true);
  applied=boardMove(f.board,reply.from,reply.to);f.board=applied.board;f.history.push(applied.move);f.stateQueen=reply.to;
  const back=chooseWhiteQueenRelease(f.board,{...f,continuation:reply.release});
  assert.equal(back.ok,true);assert.deepEqual(back.to,first.to);assert.equal(back.endpointReached,undefined);assert.equal(back.release.endpoint,null);
  applied=boardMove(f.board,back.from,back.to);f.board=applied.board;f.history.push(applied.move);f.stateQueen=back.to;
  const replanned=chooseWhiteQueenRelease(f.board,{...f,continuation:back.release});
  assert.notEqual(replanned.endpointReached,true,"an exhausted supported prefix is not a non-state-queen endpoint");
});

test("both critical pipe orientations follow Q1 Q2 Q3 and the wall-pawn capture",()=>{
  for(const [source,queen,route]of [["misc/pipe_r_leak.txt",[19,37],[[19,21],[7,21],[7,28],[8,28]]],
    ["misc/pipe_l_leak.txt",[11,37],[[11,21],[23,21],[23,28],[22,28]]]]){
    const f=fixture(source,queen),reply=chooseWhiteQueenRelease(f.board,f);
    assert.equal(reply.ok,true);assert.equal(reply.release.opening.kind,"critical-pipe-crossing");
    assert.deepEqual(reply.release.sequence.slice(0,4).map(m=>m.to),route);replay(f,reply);
  }
});

test("a guarded critical crossing is not proposed as an unprotected release",()=>{
  const f=fixture("misc/pipe_r_leak.txt",[19,37]);f.board.set("18,20","queensB");
  assert.ok(!listWhiteReleaseCandidates(f.board,f).some(m=>m.kind==="critical-pipe-crossing"));
});

test("JZ critical pawn continuation follows its side file to the queen wall",()=>{
  for(const [queen,route]of [[[28,49],[[26,51],[26,61],[27,61]]],[[74,49],[[76,51],[76,61],[75,61]]]]){
    const f=fixture("state_blocks/jz.txt",queen),reply=chooseWhiteQueenRelease(f.board,f);
    assert.equal(reply.ok,true);assert.equal(reply.release.opening.kind,"critical-register-pawn");
    assert.deepEqual(reply.release.sequence.slice(0,3).map(m=>m.to),route);replay(f,reply);
  }
});

test("transition entrance blockade removal releases a queen without releasing its bishop",()=>{
  const f=fixture("transitions/transition_entrance_r.txt",[22,11]),reply=chooseWhiteQueenRelease(f.board,f);
  assert.equal(reply.ok,true);replay(f,reply);
});

test("BLACK input follows the manuscript's two pawn captures and quiet sidestep",()=>{
  const f=fixture("state_blocks/black_input_gate.txt",[27,72]),reply=chooseWhiteQueenRelease(f.board,f);
  assert.equal(reply.ok,true);assert.equal(reply.release.opening.kind,"critical-input-pawn");
  assert.deepEqual(reply.release.sequence.slice(0,3).map(m=>m.to),[[35,80],[37,80],[36,80]]);replay(f,reply);
});

test("an undefended input queen on X is captured before the same pawn-release route",()=>{
  const f=fixture("state_blocks/black_input_gate.txt",[31,44]);f.board.set("35,48","queensB");
  const reply=chooseWhiteQueenRelease(f.board,f);assert.equal(reply.ok,true);assert.equal(reply.release.opening.kind,"critical-input-queen");
  assert.equal(reply.captured,"queensB");assert.deepEqual(reply.release.sequence.slice(0,4).map(m=>m.to),[[35,48],[35,80],[37,80],[36,80]]);replay(f,reply);
});

test("critical-pipe pawn recapture remains live after the tracked state queen is captured",()=>{
  const f=fixture("misc/pipe_r_leak.txt",[19,37]);let continuation;
  for(let i=0;i<2;i++){
    const reply=chooseWhiteQueenRelease(f.board,{...f,continuation}),applied=boardMove(f.board,reply.from,reply.to);
    f.board=applied.board;f.history.push(applied.move);f.stateQueen=reply.to;continuation=reply.release;
  }
  // An already present register queen can sacrifice on the side file. These
  // moves are legal in the finite fixture; no exterior deployment is asserted.
  f.board.set("7,19","queensB");
  for(const [from,to]of [[[7,19],[7,21]],[[6,20],[7,21]]]){
    const piece=f.board.get(from.join());assert.ok(finiteMoves(from,piece,f.board,{minX:0,minY:0,maxX:30,maxY:37}).has(to.join()));
    const applied=boardMove(f.board,from,to);f.board=applied.board;f.history.push(applied.move);
  }
  f.stateQueen=null;const reply=chooseWhiteQueenRelease(f.board,{...f,continuation});
  assert.equal(reply.ok,true);assert.equal(reply.piece,"queensW");assert.equal(reply.release.stateQueenCaptured,true);
  assert.equal(reply.release.cursor,reply.release.sequence.length);assert.deepEqual(reply.to,[6,20]);
});

test("restored gate defense uses its authored main line when there is no local counterplay",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),black=boardMove(f.board,[146,17],[150,13]);f.board=black.board;
  const mainLineMove=localWhiteMainLineMove(f.template,f.stateQueen,f.board);assert.deepEqual(mainLineMove.to,[140,17]);
  const reply=chooseWhiteQueenRelease(f.board,{...f,mainLineMove});
  assert.equal(reply.ok,true);assert.equal(reply.role,"main-line-continuation");assert.deepEqual(reply.to,[140,17]);
});

test("a blocked continuation is never replayed through an intervening piece",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),first=chooseWhiteQueenRelease(f.board,f),applied=boardMove(f.board,first.from,first.to);
  f.board=applied.board;f.stateQueen=first.to;f.board.set("152,14","pawnsW");
  const next=chooseWhiteQueenRelease(f.board,{...f,continuation:first.release,limits:{maxNodes:1,maxWhiteMoves:2}});
  assert.ok(!next.ok||!same(next.to,[152,14]));
});

test("finished release plans stop, and missing state queens never borrow wall-queen identity",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),first=chooseWhiteQueenRelease(f.board,f);
  const done=chooseWhiteQueenRelease(f.board,{...f,continuation:{...first.release,cursor:first.release.sequence.length}});
  assert.equal(done.ok,false);assert.equal(done.endpointReached,true);
  const absent=chooseWhiteQueenRelease(f.board,{...f,stateQueen:null});assert.equal(absent.ok,false);
});

test("exact-position plan cache is immutable to caller edits and sensitive to black guards",()=>{
  const f=fixture("misc/pipe_r_leak.txt",[19,37]),first=chooseWhiteQueenRelease(f.board,f);
  first.release.sequence[0].to[0]=999;
  const second=chooseWhiteQueenRelease(f.board,f);assert.deepEqual(second.to,[19,21]);assert.deepEqual(second.release.sequence[0].to,[19,21]);
  f.board.set("18,20","queensB");const guarded=chooseWhiteQueenRelease(f.board,f);
  assert.ok(!guarded.ok||!same(guarded.to,[19,21]));
});

test("distant state-queen attacks use sparse segments and reject inexact coordinates",()=>{
  const template={source:"Test/distant queen",width:3,height:3,pieces:[[0,0,"bishopsB"]]},stateQueen=[1e12,1e12];
  const board=new Map([["0,0","bishopsB"],[stateQueen.join(),"queensW"]]);
  assert.ok(whiteReleaseSafety(board,{template,stateQueen}).violations.some(v=>v.kind==="state-queen-capturable"));
  assert.equal(legalWhiteReleaseMove(board,{from:stateQueen,to:[Infinity,Infinity],piece:"queensW"}),false);
});

test("the first INC Top pending frontiers have executable release or authored gate-crossing moves",()=>{
  const f=fixture("state_caps/inc_state_top.txt",[110,40]);f.limits.maxNodes=64;
  const first=chooseWhiteQueenRelease(f.board,f);assert.equal(first.ok,true);assert.deepEqual(first.to,[107,37]);replay(f,first);
  const black=boardMove(f.board,[102,40],[106,36]);f.board=black.board;
  const mainLineMove=localWhiteMainLineMove(f.template,f.stateQueen,f.board),cross=chooseWhiteQueenRelease(f.board,{...f,mainLineMove});
  assert.equal(cross.ok,true);assert.equal(cross.role,"main-line-continuation");assert.deepEqual(cross.to,[92,40]);
  const applied=boardMove(f.board,cross.from,cross.to);f.board=applied.board;f.stateQueen=cross.to;
  // The unrelated earlier guard push from the retained witness leaves the
  // missed left-pawn defense available for a local release.
  f.board=boardMove(f.board,[17,41],[17,40]).board;
  const next=chooseWhiteQueenRelease(f.board,f);assert.equal(next.ok,true);replay(f,next);
});

test("the INC Top exit-gate fallback comes from the complete instruction graph",()=>{
  const f=fixture("state_caps/inc_state_top.txt",[22,25]);
  f.board=boardMove(f.board,[14,25],[18,21]).board;
  for(const [expected,black]of [[[8,25],[[18,21],[14,25]]],[[8,40],[[16,40],[12,36]]],[[22,40],null]]){
    const mainLineMove=localWhiteMainLineMove(f.template,f.stateQueen,f.board);
    assert.deepEqual(mainLineMove?.to,expected);
    const reply=chooseWhiteQueenRelease(f.board,{...f,mainLineMove});assert.equal(reply.ok,true,reply.reason);assert.equal(reply.role,"main-line-continuation");
    f.board=boardMove(f.board,reply.from,reply.to).board;f.stateQueen=reply.to;
    if(black)f.board=boardMove(f.board,...black).board;
  }
});

test("the INC Top U-turn exit needs adjoining geometry rather than a fabricated local response",()=>{
  const f=fixture("state_caps/inc_state_top.txt",[66,14]);
  for(const movedGuard of [false,true]){
    if(movedGuard)f.board=boardMove(f.board,[17,41],[17,40]).board;
    assert.equal(localWhiteMainLineMove(f.template,f.stateQueen,f.board),null);
    const result=chooseWhiteQueenRelease(f.board,f);assert.equal(result.ok,false);assert.equal(result.status,"context-required");
    assert.deepEqual(result.context.exits,[{square:[66,0],direction:[0,-1]}]);
    assert.deepEqual(result.context.nextComponents,["misc/inc_state_middle.txt"]);
  }
  f.board.set("66,3","pawnsB");
  assert.equal(localWhiteExitContext(f.template,f.stateQueen,f.board),null,"a blocked pipe is not reported as a clear adjoining route");
});

test("a remote guardian clearance ends a release before its next state-queen step",()=>{
  const template={source:"test/remote_guardian_clearance.txt",width:50,height:15,
    pieces:[[30,10,"queensW"],[2,2,"queensW"],[3,3,"pawnsW"],[3,6,"knightsB"],[44,10,"knightsB"]]};
  let board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));const history=[];
  for(const [from,to]of [[[3,6],[4,4]],[[3,3],[4,4]],[[44,10],[46,11]]]){
    const piece=board.get(from.join());assert.ok(finiteMoves(from,piece,board,{minX:0,minY:0,maxX:49,maxY:14}).has(to.join()));
    const moved=boardMove(board,from,to);board=moved.board;history.push(moved.move);
  }
  const continuation={version:1,source:template.source,stateQueenOrigin:[30,10],opening:{kind:"blockade-pawn",from:[30,11],to:[30,10]},
    sequence:[{from:[30,10],to:[30,9],piece:"queensW",captured:null},{from:[2,2],to:[2,3],piece:"queensW",captured:null}],
    cursor:0,endpoint:{from:[2,2],to:[2,3],piece:"queensW",captured:null}};
  const reply=chooseWhiteQueenRelease(board,{template,stateQueen:[30,10],history,continuation});
  assert.equal(reply.ok,true);assert.deepEqual(reply.from,[2,2]);assert.deepEqual(reply.to,[3,3]);
  assert.equal(reply.release.sequence.length,1);assert.deepEqual(reply.release.endpoint.to,[3,3]);assert.equal(reply.release.opening.kind,"guardian-clearance");
  assert.equal(chooseNewlyFreedWhiteQueen(board,{template,stateQueen:[30,10],history:[]}).ok,false,"an unexplained empty square is not historical release evidence");
});

test("a replacement queen cannot inherit the released wall queen's identity",()=>{
  const template={source:"test/queen_replacement.txt",width:10,height:10,pieces:[[2,2,"queensW"],[3,3,"pawnsW"]]};
  const board=new Map([["2,2","queensW"],["4,4","pawnsW"]]);
  const history=[{from:[3,3],to:[4,4],piece:"pawnsW",captured:"knightsB"},
    {from:[4,3],to:[2,2],piece:"knightsB",captured:"queensW"},{from:[0,2],to:[2,2],piece:"queensW",captured:"knightsB"}];
  assert.equal(chooseNewlyFreedWhiteQueen(board,{template,history}).ok,false,"the original queen was captured; an injected same-kind replacement has no original wall identity");
});

test("a newly freed queen is refused if vacating its wall square opens a gate-bishop entrance ray",()=>{
  const template={source:"test/blocked_bishop_entrance.txt",width:8,height:8,
    pieces:[[3,3,"queensW"],[4,3,"pawnsW"],[1,1,"bishopsB"],[7,6,"queensW"]]};
  const board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));board.delete("4,3");board.set("4,4","pawnsW");
  const history=[{from:[4,3],to:[4,4],piece:"pawnsW",captured:null}],regions={bounds:{minX:0,minY:0,maxX:7,maxY:7},entryRays:[{x:4,y:4,direction:1}]};
  assert.equal(legalWhiteReleaseMove(board,{from:[3,3],to:[4,3],piece:"queensW"}),true);
  assert.equal(chooseNewlyFreedWhiteQueen(board,{template,stateQueen:[7,6],history,regions}).ok,false);
  const moved=boardMove(board,[3,3],[4,3]);
  assert.ok(whiteReleaseSafety(moved.board,{template,stateQueen:[7,6],regions}).violations.some(v=>v.kind==="black-piece-can-reach-entrance"));
});

test("cached original geometry never replaces live occupancy when a guardian vacancy is blocked again",()=>{
  const template={source:"test/live_guardian_vacancy.txt",width:12,height:12,pieces:[[2,2,"queensW"],[5,5,"pawnsW"]]};
  const board=new Map([["2,2","queensW"],["5,6","pawnsW"]]),history=[{from:[5,5],to:[5,6],piece:"pawnsW",captured:null}];
  const first=chooseNewlyFreedWhiteQueen(board,{template,history});assert.equal(first.ok,true);assert.deepEqual(first.to,[5,5]);
  board.set("3,3","pawnsW");
  assert.equal(chooseNewlyFreedWhiteQueen(board,{template,history}).ok,false,"a new intervening blocker must invalidate the cached geometry's open ray");
  board.delete("3,3");board.set("5,5","pawnsB");
  assert.equal(chooseNewlyFreedWhiteQueen(board,{template,history}).ok,false,"a newly occupied destination is no longer a guardian vacancy");
  board.delete("5,5");
  const again=chooseNewlyFreedWhiteQueen(board,{template,history});assert.equal(again.ok,true);assert.deepEqual(again.from,[2,2]);
});

test("short and sparse slider validation both use current blockers",()=>{
  for(const n of [4096,4097,1e12]){
    const board=new Map([["0,0","queensW"]]),move={from:[0,0],to:[n,n],piece:"queensW"};
    assert.equal(legalWhiteReleaseMove(board,move),true);
    board.set(`${n-1},${n-1}`,"pawnsB");assert.equal(legalWhiteReleaseMove(board,move),false);
    board.delete(`${n-1},${n-1}`);board.set(`${n},${n}`,"pawnsB");assert.equal(legalWhiteReleaseMove(board,move),true);
  }
});

test("a protected bishop attack can be evaded before resuming the same diagonal clearance endpoint",()=>{
  for(const source of ["transitions/diagonal_turn_l.txt","transitions/diagonal_merger_l.txt"]){
    const f=fixture(source,[15,15]);f.board=boardMove(f.board,[25,15],[27,13]).board;
    let continuation=null;
    const blackMoves=[[[24,16],[24,15]],[[27,13],[26,14]],[[24,15],[24,14]],[[26,14],[24,16]],[[24,16],[21,13]]];
    for(const [from,to]of blackMoves){
      const reply=chooseWhiteQueenRelease(f.board,{...f,continuation});assert.equal(reply.ok,true,reply.reason);
      continuation=reply.release;const white=boardMove(f.board,reply.from,reply.to);f.board=white.board;f.history.push(white.move);
      if(same(reply.from,f.stateQueen))f.stateQueen=reply.to;
      assert.ok(finiteMoves(from,f.board.get(from.join()),f.board,{minX:0,minY:0,maxX:f.template.width-1,maxY:f.template.height-1}).has(to.join()));
      const black=boardMove(f.board,from,to);f.board=black.board;f.history.push(black.move);
    }
    assert.deepEqual(f.stateQueen,[22,12]);
    assert.ok(whiteReleaseSafety(f.board,f).violations.some(v=>v.kind==="state-queen-capturable"));
    const fallback={from:f.stateQueen,to:[22,15],piece:"queensW"};
    const supported=chooseWhiteQueenRelease(f.board,{...f,continuation,mainLineMove:fallback});
    assert.equal(supported.role,"main-line-continuation","recovery cannot replace any already-supported response");
    const evasion=chooseWhiteQueenRelease(f.board,{...f,continuation});assert.equal(evasion.ok,true,evasion.reason);
    assert.equal(evasion.release.evasionDetour,true);assert.deepEqual(evasion.to,[21,12]);
    assert.deepEqual(evasion.release.endpoint,continuation.endpoint);replay(f,evasion);
    const white=boardMove(f.board,evasion.from,evasion.to);f.board=white.board;f.stateQueen=evasion.to;f.history.push(white.move);
    const black=boardMove(f.board,[21,13],[24,16]);f.board=black.board;f.history.push(black.move);
    const endpoint=chooseWhiteQueenRelease(f.board,{...f,continuation:evasion.release});assert.equal(endpoint.ok,true,endpoint.reason);
    assert.deepEqual(endpoint.from,[21,6]);assert.deepEqual(endpoint.to,[20,7]);
  }
});

test("START's already-present state queen receives its authored first move",()=>{
  const f=fixture("transitions/fifty_move_rule_gate_start.txt",[4,26]);
  const mainLineMove=localWhiteMainLineMove(f.template,f.stateQueen,f.board);
  assert.deepEqual(mainLineMove?.to,[22,26]);
  const reply=chooseWhiteQueenRelease(f.board,{...f,mainLineMove});assert.equal(reply.ok,true,reply.reason);
  assert.equal(reply.role,"main-line-continuation");assert.deepEqual(reply.to,[22,26]);
  f.board.set("10,26","queensB");
  assert.equal(localWhiteMainLineMove(f.template,f.stateQueen,f.board),null,"the authored initial move still respects actual blockers");
});

test("a safety-rejected authored move exposes the exact attacker and entrance ray without playing it",()=>{
  for(const [source,queen,blackMove,insert,expected]of [
    ["transitions/transition_entrance_r.txt",[22,11],[[22,15],[20,13]],null,
      {kind:"black-piece-can-reach-entrance",from:[20,13],to:[22,11],piece:"bishopsB"}],
    ["state_blocks/black_input_gate.txt",[27,48],null,[[35,48],"queensB"],
      {kind:"state-queen-capturable",from:[35,48],to:[31,44],piece:"queensB"}],
  ]){
    const f=fixture(source,queen);if(blackMove)f.board=boardMove(f.board,...blackMove).board;
    if(insert)f.board.set(insert[0].join(),insert[1]);
    const mainLineMove=localWhiteMainLineMove(f.template,f.stateQueen,f.board),before=[...f.board];
    assert.ok(mainLineMove);assert.equal(legalWhiteReleaseMove(f.board,mainLineMove),true);
    const reply=chooseWhiteQueenRelease(f.board,{...f,mainLineMove});
    assert.equal(reply.ok,false);assert.equal(reply.status,"no-local-candidate");assert.equal(reply.release,undefined);
    assert.equal(reply.analysis.stage,"release-safety");assert.deepEqual(reply.analysis.rejectedCandidate,mainLineMove);
    assert.deepEqual(reply.analysis.violations.find(v=>v.kind===expected.kind&&same(v.from,expected.from)&&same(v.to,expected.to)),expected);
    assert.ok(reply.reason.includes(`(${expected.from})`));assert.ok(reply.reason.includes(`(${reply.analysis.violations[0].to})`));
    assert.deepEqual([...f.board],before,"diagnostics must not play the rejected move");
  }
});

test("INC clearance restarts after its scripted pawn captures a bishop, with every immediate local reply checked",()=>{
  const f=fixture("state_caps/inc_state_top.txt",[92,40]);f.limits={maxNodes:64,maxWhiteMoves:48};
  f.board=boardMove(f.board,[102,40],[106,36]).board;
  const bounds={minX:0,minY:0,maxX:f.template.width-1,maxY:f.template.height-1};
  const policy=compileWhiteCapturePolicy({...f.template,stateQueenOrigins:[[92,40]],pieces:[...f.board].map(([at,piece])=>[...at.split(",").map(Number),piece])});
  const choose=(board,history,continuation)=>{
    let reply=history.at(-1)?.piece.endsWith("B")?chooseWhiteCapture(board,history.at(-1),policy,{history,excludedOrigins:[[92,40]]}):null;
    if(!reply?.ok)reply=chooseWhiteQueenRelease(board,{...f,history,continuation});
    return reply;
  };
  let continuation=null;
  const witness=[[[92,40],[97,35]],[[106,36],[102,40]],[[97,35],[95,37]],[[102,40],[96,34]],
    [[97,33],[96,34]],[[14,25],[18,21]],[[97,34],[97,35]],[[18,21],[17,22]]];
  for(const [index,[from,to]]of witness.entries()){
    const piece=f.board.get(from.join());assert.ok(finiteMoves(from,piece,f.board,bounds).has(to.join()));
    if(index%2===0){const reply=choose(f.board,f.history,continuation);assert.equal(reply.ok,true,reply.reason);
      assert.deepEqual(reply.from,from);assert.deepEqual(reply.to,to);continuation=reply.release??continuation;}
    const applied=boardMove(f.board,from,to);f.board=applied.board;f.history.push({...applied.move,side:index%2?"B":"W"});
    if(same(from,f.stateQueen))f.stateQueen=to;
  }
  assert.deepEqual(continuation.sequence[continuation.cursor].from,[97,33]);assert.equal(f.board.has("97,33"),false);
  const repaired=choose(f.board,f.history,continuation);assert.equal(repaired.ok,true,repaired.reason);
  assert.equal(repaired.release.clearanceRestart,true);assert.deepEqual(repaired.from,[97,32]);assert.deepEqual(repaired.to,[97,33]);
  assert.deepEqual(repaired.release.endpoint.from,[98,31]);assert.deepEqual(repaired.release.endpoint.to,[97,32]);replay(f,repaired);
  const after=boardMove(f.board,repaired.from,repaired.to),history=[...f.history,{...after.move,side:"W"}];
  let replies=0,endpoints=0,guardianContinuations=0;const unsupported=[];
  const moves=finiteBlackReplies(after.board,bounds);assert.ok(moves.length);
    for(const black of moves){replies++;const moved=boardMove(after.board,black.from,black.to),branch=[...history,black];
      const reply=choose(moved.board,branch,repaired.release);
      if(!reply.ok){assert.ok(reply.reason);unsupported.push({black,reason:reply.reason});continue;}
      assert.equal(legalWhiteReleaseMove(moved.board,reply),true);
      const white=boardMove(moved.board,reply.from,reply.to);
      assert.deepEqual(whiteReleaseSafety(white.board,{...f,stateQueen:f.stateQueen}).violations,[],JSON.stringify(black));
      if(reply.piece==="queensW"&&!same(reply.from,f.stateQueen)){endpoints++;continue;}
      guardianContinuations++;
      // A forced guardian recapture is a safe intermediate response, not an
      // endpoint. Its newly freed queen supplies an executable continuation;
      // further Black turns belong to the full response audit.
      const freed=chooseNewlyFreedWhiteQueen(white.board,{...f,history:[...branch,{...white.move,side:"W"}]});
      assert.equal(freed.ok,true);assert.equal(legalWhiteReleaseMove(white.board,freed),true);
      assert.deepEqual(whiteReleaseSafety(boardMove(white.board,freed.from,freed.to).board,f).violations,[]);
    }
  assert.equal(replies,34,"all legal local Black replies to the repaired pawn move are examined");
  assert.equal(guardianContinuations,1);assert.equal(endpoints,replies-guardianContinuations);assert.deepEqual(unsupported,[]);
});
