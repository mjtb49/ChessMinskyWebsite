import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {BlackDeviationSession} from "../../../src/review/deviations/black-deviation-session.js";
import {compileWhiteCapturePolicy} from "../../../src/strategy/white/white-strategy.js";
import {chooseWhiteQueenRelease,legalWhiteReleaseMove,WHITE_QUEEN_RELEASE_VERSION} from "../../../src/strategy/release/white-queen-release.js";

const make=(pieces,options={})=>new BlackDeviationSession({
  template:{source:"misc/release_test.txt",width:10,height:10,pieces},queenBudget:0,queenStops:[[3,3]],
  regions:{bounds:{minX:0,minY:0,maxX:9,maxY:9},runs:{interior:[[2,2,4],[3,2,4]],corridors:[],transit:[],uncertain:[]}},...options
});
const unresolved={ok:false,reason:"No verified local continuation in this fixture.",release:{status:"inconclusive"}};

test("after a JZ gate-bishop capture White rejoins the authored route at (55,49)",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="state_blocks/jz.txt"),stateQueen=[48,55];
  const session=new BlackDeviationSession({template,stateQueen,queenBudget:0,queenStops:[stateQueen]});
  assert.deepEqual(session.pass().turn.white.to,[54,49]);
  const bishop=session.play([62,55],[56,49]).turn.white;
  assert.equal(bishop.captured,"bishopsB");
  const turn=session.play([40,55],[50,45]).turn.white;
  assert.equal(turn.piece,"queensW");
  assert.deepEqual(turn.to,[55,49]);
  const capture=session.pass().turn.white;
  assert.deepEqual(capture.to,[55,43]);
  assert.equal(capture.captured,"pawnsB");
  const freed={from:[53,40],to:[54,41],piece:"queensW"};
  for(let i=0;i<3&&!legalWhiteReleaseMove(session.board,freed);i++)assert.ok(session.pass().ok);
  assert.ok(legalWhiteReleaseMove(session.board,freed),"the wall opens by White's seventh actual turn");
});

test("taking the bishop that obstructs the JZ shortcut opens the direct capture without a return",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="state_blocks/jz.txt"),stateQueen=[48,55];
  const session=new BlackDeviationSession({template,stateQueen,queenBudget:0,queenStops:[stateQueen]});
  assert.deepEqual(session.pass().turn.white.to,[54,49]);
  assert.deepEqual(session.pass().turn.white.to,[55,49]);
  const bishop=session.play([62,55],[55,48]).turn.white;
  assert.deepEqual(bishop.to,[55,48]);assert.equal(bishop.captured,"bishopsB");
  const pawn=session.pass().turn.white;
  assert.deepEqual(pawn.from,[55,48]);assert.deepEqual(pawn.to,[55,43]);assert.equal(pawn.captured,"pawnsB");
  assert.deepEqual(session.pass().turn.white.to,[56,44]);
});

test("Figure 27 opens the wall through x27 while the two pawns below the fork stay put",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="transitions/fifty_move_rule_gate.txt"),stateQueen=[22,26];
  const session=new BlackDeviationSession({template,stateQueen,queenBudget:0,queenStops:[stateQueen]});
  const freed={from:[28,26],to:[27,27],piece:"queensW"};
  assert.equal(legalWhiteReleaseMove(session.board,freed),false);
  let turns=0;
  while(turns<5&&!legalWhiteReleaseMove(session.board,freed)){
    const {ok,turn}=session.pass();
    assert.ok(ok);
    if(turns===0){
      assert.deepEqual(turn.white.to,[23,25]);
      assert.equal(turn.white.captured,"pawnsB");
    }
    assert.equal(session.board.get("23,24"),"pawnsW");
    assert.equal(session.board.get("23,23"),"pawnsW");
    turns++;
  }
  assert.ok(legalWhiteReleaseMove(session.board,freed),"the original wall queen can move after at most five White turns");
  const {turn}=session.pass();
  assert.deepEqual(turn.white.from,freed.from);
  assert.deepEqual(turn.white.to,freed.to);
});
const quiet=(from,to,piece="queensW")=>({ok:true,from,to,piece,captured:null,role:"queen-release",
  reason:"Continue the checked release route.",release:{status:"continuing",sequence:[{from,to,piece,captured:null}]}});

test("Black pass reaches the release worker with coordless history and preserves its continuation",()=>{
  const game=make([[0,0,"queensW"]],{stateQueen:[3,3]}),before=new Map(game.board);
  const request=game.queenReleaseRequest(null,null,{pass:true});assert.equal(request.options.history.at(-1).pass,true);
  assert.deepEqual(request.options.stateQueen,[3,3]);assert.deepEqual(structuredClone(request).options.history,request.options.history);
  const result=game.pass({releaseReply:quiet([3,3],[3,4])});assert.equal(result.ok,true);assert.deepEqual(game.stateQueenPosition,[3,4]);
  const next=game.queenReleaseRequest(null,null,{pass:true});assert.deepEqual(next.options.continuation,result.turn.white.release);
  game.undo();assert.deepEqual(game.board,before);assert.deepEqual(game.stateQueenPosition,[3,3]);game.redo();assert.deepEqual(game.stateQueenPosition,[3,4]);
});

test("state queen setup preserves components and guardian identity restrictions",()=>{
  const game=make([[0,0,"queensW"],[2,3,"pawnsW"]]);
  assert.equal(game.configureStateQueen([3,3]).ok,true);
  assert.equal(game.board.get("3,3"),"queensW");assert.equal(game.board.get("0,0"),"queensW");
  assert.equal(game.policy.actors.find(actor=>actor.origin.join(",")==="3,3").enabled,false);
  assert.equal(game.configureStateQueen([2,3]).ok,false,"An occupied square cannot erase a guardian");
  assert.equal(game.configureStateQueen([-1,3]).ok,false,"Exterior state-queen setup is excluded");
  assert.deepEqual(game.stateQueenPosition,[3,3]);
  assert.equal(game.configureStateQueen(null).ok,true);assert.equal(game.board.has("3,3"),false);
  assert.equal(game.board.get("0,0"),"queensW");
});

test("an injected state queen cannot answer as an ordinary capture guardian",()=>{
  const game=make([[3,5,"pawnsB"]],{stateQueen:[3,3]});
  const context=game.queenReleaseRequest([3,5],[3,4]);
  assert.ok(context);assert.deepEqual(context.options.stateQueen,[3,3]);
  const result=game.play([3,5],[3,4],{releaseReply:unresolved});
  assert.equal(result.turn.white.kind,"pass");assert.equal(result.turn.release.status,"inconclusive");
  assert.equal(game.board.get("3,4"),"pawnsB");assert.deepEqual(game.stateQueenPosition,[3,3]);
});

test("a rejected guardian stops the sandbox even when the main diagnostic asks for context or planning",()=>{
  for(const status of ["context-required","authored-choice-required","inconclusive","unsafe-guardian-capture"]){
    const game=make([[7,7,"pawnsB"]],{stateQueen:[3,3]});
    const analysis={stage:"synthetic-adapter-diagnostic",guardianRejection:{rejectedCandidate:{from:[2,2],to:[1,3],piece:"pawnsW"},
      blackReply:{from:[2,3],to:[2,2],piece:"pawnsB"},violations:[{kind:"initially-immobile-black-piece-mobile"}]}};
    const result=game.play([7,7],[7,6],{releaseReply:{ok:false,status,guardianCaptureRejected:true,analysis,reason:"An unsafe guardian has no supplied alternative."}});
    assert.equal(result.ok,true);assert.equal(result.turn.white.kind,"stopped");assert.doesNotMatch(result.message,/passes/);
    assert.equal(game.releaseStopped,true);assert.equal(game.releaseStatus.status,status);assert.equal(game.releaseStatus.guardianCaptureRejected,true);
    assert.deepEqual(game.releaseStatus.analysis,analysis);assert.equal(game.board.get("7,6"),"pawnsB");
    assert.equal(game.play([7,6],[7,5]).ok,false);
    game.undo();assert.equal(game.releaseStopped,false);game.redo();assert.equal(game.releaseStopped,true);
  }
});

test("the first guardian queen capture stops a configured experiment and Undo restores play",()=>{
  const game=make([[1,0,"queensW"],[1,3,"pawnsB"]],{stateQueen:[3,3]});
  assert.equal(game.queenReleaseRequest([1,3],[1,2]),null,"The local capture has priority over release search");
  const result=game.play([1,3],[1,2]);
  assert.deepEqual(result.turn.white.from,[1,0]);assert.equal(game.releaseComplete,true);
  assert.match(game.play([1,2],[1,3]).message,/completes the local release test/);
  game.undo();assert.equal(game.releaseComplete,false);assert.equal(game.board.get("1,3"),"pawnsB");
  game.redo();assert.equal(game.releaseComplete,true);game.reset();assert.equal(game.releaseComplete,false);
});

test("capture-only experiments retain their existing continuation convention",()=>{
  const game=make([[1,0,"queensW"],[1,3,"pawnsB"],[7,7,"pawnsB"]]);
  assert.equal(game.play([1,3],[1,2]).ok,true);assert.equal(game.releaseComplete,false);
  assert.equal(game.play([7,7],[7,6]).ok,true);
});

test("quiet release moves track the state queen and preserve the endpoint through Undo and Redo",()=>{
  const game=make([[0,0,"queensW"],[7,7,"pawnsB"]],{stateQueen:[3,3]});
  const first=game.play([7,7],[7,6],{releaseReply:quiet([3,3],[3,4])});
  assert.equal(first.ok,true);assert.equal(game.releaseComplete,false);assert.deepEqual(game.stateQueenPosition,[3,4]);
  const request=game.queenReleaseRequest([7,6],[7,5]);
  assert.deepEqual(request.options.stateQueen,[3,4]);assert.deepEqual(request.options.stateQueenOrigin,[3,3]);
  assert.deepEqual(request.options.continuation,first.turn.white.release);
  const second=game.play([7,6],[7,5],{releaseReply:quiet([0,0],[0,1])});
  assert.equal(second.ok,true);assert.equal(game.releaseComplete,true);assert.deepEqual(game.stateQueenPosition,[3,4]);
  game.seek(0);assert.deepEqual(game.stateQueenPosition,[3,3]);assert.equal(game.board.get("0,0"),"queensW");
  game.seek(2);assert.equal(game.releaseComplete,true);assert.equal(game.board.get("0,1"),"queensW");
});

test("invalid state queen setup is transactional even when a restart was requested",()=>{
  const game=make([[7,7,"pawnsB"]],{stateQueen:[3,3]});
  game.play([7,7],[7,6],{releaseReply:unresolved});const before=new Map(game.board);
  assert.equal(game.configureStateQueen([99,99],{restart:true}).ok,false);
  assert.equal(game.cursor,1);assert.deepEqual(game.board,before);
  assert.equal(game.configureStateQueen([2,2],{restart:true}).ok,true);
  assert.equal(game.cursor,0);assert.equal(game.board.get("7,7"),"pawnsB");assert.deepEqual(game.stateQueenPosition,[2,2]);
});

test("turns validate worker-proposed quiet responses before committing either move",()=>{
  const game=make([[7,7,"pawnsB"],[3,4,"pawnsW"]],{stateQueen:[3,3]}),before=new Map(game.board);
  assert.throws(()=>game.play([7,7],[7,6],{releaseReply:quiet([3,3],[3,5])}),/invalid response/);
  assert.deepEqual(game.board,before);assert.equal(game.cursor,0);
});

test("disabling an experimental relocation restores an arrangement's original state queen",()=>{
  const template={source:"misc/release_test.txt",width:8,height:8,pieces:[[3,3,"queensW"],[0,0,"queensW"]],stateQueenOrigins:[[3,3]]};
  const game=make(template.pieces,{template,policy:compileWhiteCapturePolicy(template)});
  assert.equal(game.configureStateQueen([2,2]).ok,true);assert.equal(game.board.has("3,3"),false);
  assert.deepEqual(game.stateQueenPosition,[2,2]);assert.equal(game.configureStateQueen(null).ok,true);
  assert.equal(game.board.get("3,3"),"queensW");assert.equal(game.board.has("2,2"),false);
  assert.deepEqual(game.policy.stateQueenOrigins,[[3,3]]);
});

test("a legal authored fallback is accepted without claiming a release endpoint",()=>{
  const game=make([[7,7,"pawnsB"]],{stateQueen:[3,3]});
  const reply={ok:true,from:[3,3],to:[3,4],piece:"queensW",captured:null,role:"main-line-continuation",
    status:"bounded-no-local-plan",reason:"Continue the authored White route."};
  assert.equal(game.play([7,7],[7,6],{releaseReply:reply}).ok,true);
  assert.equal(game.releaseComplete,false);assert.deepEqual(game.stateQueenPosition,[3,4]);
  assert.equal(game.releaseStatus.status,"bounded-no-local-plan");
});

test("a captured state queen retains the release obligation after an immediate exposed-square pawn recapture",()=>{
  // Conditional session fixture: this test checks identity/continuation handoff,
  // not whether the injected initial candidate is safe against every reply.
  // The real critical-pipe capture/recapture geometry is tested by the planner.
  const game=make([[0,0,"queensW"],[2,3,"pawnsW"],[3,7,"queensB"],[7,7,"pawnsB"]],{stateQueen:[3,3],queenBudget:1});
  startSupportedRelease(game);
  const recapture=game.queenReleaseRequest([3,7],[3,4]);
  assert.equal(recapture,null,"The exposed-square capture happens immediately without a planner request");
  const capture=game.play([3,7],[3,4]);assert.equal(capture.turn.black.captured,"queensW");
  assert.deepEqual(capture.turn.white.from,[2,3]);assert.equal(capture.turn.white.piece,"pawnsW");assert.equal(capture.turn.white.exposedQueenPriority,true);
  assert.equal(capture.turn.white.release,undefined);assert.equal(game.stateQueenPosition,null);assert.equal(game.releaseComplete,false);
  const request=game.queenReleaseRequest([7,6],[7,5]);assert.ok(request);assert.equal(request.options.stateQueen,null);
  assert.deepEqual(request.options.stateQueenOrigin,[3,3]);assert.equal(request.options.continuation.status,"supported-prefix");
  assert.deepEqual(request.options.continuation,game.turns[0].white.release,"The immediate recapture preserves the preceding release continuation");
  const result=game.play([7,6],[7,5],{releaseReply:quiet([0,0],[0,1])});assert.equal(result.ok,true);assert.equal(game.releaseComplete,true);
  game.seek(1);assert.deepEqual(game.stateQueenPosition,[3,4]);game.seek(3);assert.equal(game.stateQueenPosition,null);assert.equal(game.releaseComplete,true);
});

function startSupportedRelease(game) {
  const reply=quiet([3,3],[3,4]);
  reply.release={...reply.release,version:WHITE_QUEEN_RELEASE_VERSION,source:game.template.source,
    stateQueenOrigin:[3,3],opening:{kind:"critical-gate-pawn",from:[3,3],to:[3,4]},
    cursor:1,status:"supported-prefix",endpoint:null,pendingContinuation:true};
  assert.equal(game.play([7,7],[7,6],{releaseReply:reply}).ok,true);
}

const immobilizedRookPieces=[[3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],[7,7,"pawnsB"]];

test("Black gaining any move with an originally immobile non-pawn stops the sandbox immediately",()=>{
  const game=make(immobilizedRookPieces);
  assert.equal(game.releaseStopped,false);
  const result=game.play([3,2],[3,1]);
  assert.equal(result.ok,true);assert.equal(result.turn.white.kind,"stopped");assert.equal(game.releaseStopped,true);
  assert.equal(result.turn.white.from,undefined);assert.equal(game.history.length,1);
  assert.equal(game.board.get("3,1"),"pawnsB");assert.equal(game.board.get("3,3"),"rooksB");
  assert.equal(game.releaseStatus.invariantFailure,true);assert.equal(game.releaseStatus.analysis.stage,"after-black");
  assert.equal(game.outcome,null);assert.equal(game.play([3,3],[3,2]).ok,false);
  game.undo();assert.equal(game.releaseStopped,false);game.redo();assert.equal(game.releaseStopped,true);
});

test("an actual White pass cannot leave the HALT king outside its two shuffle squares",()=>{
  // Deliberately omit White capturers to test settling a pending king reply,
  // independently of the real HALT chamber's available pawn capture.
  const template={source:"state_caps/halt_state_top.txt",width:44,height:36,
    pieces:[[25,19,"kingsB"],[25,20,"rooksB"],[24,20,"pawnsB"],[26,20,"pawnsB"],[25,21,"pawnsB"]]};
  const game=new BlackDeviationSession({template,queenBudget:0});
  const shuffle=game.play([25,19],[25,18]);assert.equal(shuffle.ok,true);assert.equal(shuffle.turn.white.kind,"pass");
  assert.equal(game.releaseStopped,false);
  const departure=game.play([25,18],[25,17]);assert.equal(departure.ok,true);assert.equal(departure.turn.white.kind,"stopped");
  assert.equal(game.releaseStatus.analysis.stage,"after-white-pass");
  assert.equal(game.releaseStatus.analysis.violations[0].kind,"halt-king-left-shuffle");
  assert.equal(game.board.get("25,17"),"kingsB");assert.equal(game.history.length,2);
  game.undo();assert.equal(game.releaseStopped,false);game.redo();assert.equal(game.releaseStopped,true);
});

test("HALT original rook may shuttle, but its actual departure stops the interactive experiment",()=>{
  const template={source:"state_caps/halt_state_top.txt",width:44,height:36,
    pieces:[[25,19,"kingsB"],[25,20,"rooksB"],[24,20,"pawnsB"],[26,20,"pawnsB"],[25,21,"pawnsB"],[23,19,"pawnsW"],[27,19,"pawnsW"]]};
  const game=new BlackDeviationSession({template,queenBudget:0});
  for(const [from,to]of [[[25,19],[25,18]],[[25,20],[25,19]],[[25,19],[25,20]],[[25,20],[25,19]]]){
    assert.equal(game.play(from,to).ok,true);assert.equal(game.releaseStopped,false);
  }
  const result=game.play([25,19],[24,19]);assert.equal(result.ok,true);assert.equal(result.turn.white.kind,"stopped");
  assert.equal(game.releaseStatus.analysis.violations[0].kind,"halt-rook-left-shuffle");
  game.undo();assert.equal(game.releaseStopped,false);game.redo();assert.equal(game.releaseStopped,true);
});

// These isolated policy fixtures have a real inner pawn perimeter so a blue
// target does not simultaneously create unrelated access to the outer edge.
const blueFixture=(pieces,extra={})=>{
  const board=new Map();for(let n=1;n<=10;n++)for(const [x,y]of [[1,n],[10,n],[n,1],[n,10]])board.set(`${x},${y}`,[x,y,"pawnsW"]);
  for(const p of pieces)board.set(p.slice(0,2).join(),p);
  return new BlackDeviationSession({template:{source:"test/gate-blue-session.txt",width:12,height:12,pieces:[...board.values()],gateBishopGroups:[[[2,2],[4,4]]]},
    queenBudget:0,regions:{bounds:{minX:0,maxX:11,minY:0,maxY:11},runs:{corridors:[[2,6,6]],interior:[],transit:[],uncertain:[]}},...extra});
};

test("targeting blue is allowed, but actual bishop entry stops before White can recapture",()=>{
  const game=blueFixture([[2,2,"bishopsB"]]);assert.equal(game.releaseStopped,false);
  assert.equal(game.play([2,2],[4,4]).ok,true);assert.equal(game.releaseStopped,false,"The bishop can target blue without entering it");
  const result=game.play([4,4],[6,2]);assert.equal(result.ok,true);assert.equal(result.turn.white.kind,"stopped");
  assert.equal(game.board.get("6,2"),"bishopsB");assert.equal(game.board.get("5,1"),"pawnsW");assert.equal(game.history.length,2);
  const diagnostic=game.releaseStatus;assert.equal(diagnostic.analysis.stage,"after-black");assert.equal(diagnostic.invariantFailure,true);
  assert.equal(diagnostic.analysis.violations[0].kind,"black-piece-on-entrance-ray");assert.equal(diagnostic.analysis.threatenedMove,undefined);
  game.undo();assert.equal(game.releaseStopped,false);game.redo();assert.equal(game.releaseStopped,true);
});

test("a setup on blue is rejected while an authored setup merely targeting blue is permitted",()=>{
  const targeting=blueFixture([[2,2,"bishopsB"]],{arrangement:{id:"bishop-alpha",setup:[["2,2",null],["4,4","bishopsB"]]}});
  assert.equal(targeting.releaseStopped,false);
  const occupied=blueFixture([[6,2,"bishopsB"]]);assert.equal(occupied.releaseStopped,true);assert.equal(occupied.releaseStatus.analysis.stage,"setup");
  assert.equal(occupied.releaseStatus.analysis.violations[0].kind,"black-piece-on-entrance-ray");assert.equal(occupied.history.length,0);
});

test("a local pawn may enter blue only when White immediately captures it",()=>{
  const capture=blueFixture([[6,3,"pawnsB"]]);assert.equal(capture.releaseStopped,false);
  const result=capture.play([6,3],[6,2]);assert.equal(result.ok,true);assert.equal(capture.releaseStopped,false);
  assert.equal(result.turn.white.captured,"pawnsB");assert.deepEqual(result.turn.white.to,[6,2]);
  const pass=make([[4,5,"pawnsB"]],{regions:{bounds:{minX:0,minY:0,maxX:9,maxY:9},runs:{corridors:[[4,4,4]]}}});
  assert.equal(pass.play([4,5],[4,4]).ok,true);assert.equal(pass.releaseStopped,true);
  assert.equal(pass.releaseStatus.analysis.stage,"after-white-pass");assert.equal(pass.releaseStatus.analysis.violations[0].kind,"black-pawn-survived-entrance");
  pass.undo();assert.equal(pass.releaseStopped,false);pass.redo();assert.equal(pass.releaseStopped,true);
  const elsewhere=make([[4,5,"pawnsB"]],{stateQueen:[3,3],regions:{bounds:{minX:0,minY:0,maxX:9,maxY:9},runs:{corridors:[[4,4,4]],interior:[[3,3,3]]}}});
  elsewhere.play([4,5],[4,4],{releaseReply:quiet([3,3],[3,4])});assert.equal(elsewhere.releaseStopped,true);
  assert.equal(elsewhere.releaseStatus.analysis.stage,"after-white");assert.equal(elsewhere.releaseStatus.analysis.violations[0].kind,"black-pawn-survived-entrance");
});

test("a White recapture may open an edge target, but the subsequent actual Black arrival fails",()=>{
  const pieces=[[2,2,"bishopsB"],[4,4,"pawnsW"],[3,6,"pawnsB"],[1,1,"pawnsW"],[3,1,"pawnsW"],[1,3,"pawnsW"]];
  const game=new BlackDeviationSession({template:{source:"test/boundary-session",width:8,height:8,pieces},queenBudget:0,
    regions:{bounds:{minX:0,maxX:7,minY:0,maxY:7},runs:{corridors:[[6,6,6]]}}});
  assert.equal(game.releaseStopped,false);const result=game.play([3,6],[3,5]);assert.equal(result.ok,true);
  assert.deepEqual(result.turn.white.from,[4,4]);assert.deepEqual(result.turn.white.to,[3,5]);
  assert.equal(game.releaseStopped,false);assert.equal(game.history.length,2);
  assert.equal(game.play([2,2],[7,7]).ok,true);assert.equal(game.releaseStopped,true);
  assert.equal(game.history.length,3);assert.equal(game.releaseStatus.analysis.stage,"after-black");
  assert.equal(game.releaseStatus.analysis.violations[0].kind,"black-piece-reached-component-boundary");
  assert.deepEqual(game.releaseStatus.analysis.violations[0].to,[7,7]);assert.equal(game.releaseStatus.analysis.violations[0].actualMovePlayed,true);
  game.undo();assert.equal(game.releaseStopped,false);game.redo();assert.equal(game.releaseStopped,true);
});

test("an empty exterior boundary landing remains conditional on adjoining geometry",()=>{
  const game=new BlackDeviationSession({template:{source:"test/boundary-context",width:8,height:8,pieces:[[4,0,"pawnsB"],[4,4,"queensB"]]},queenBudget:1,
    regions:{bounds:{minX:0,maxX:7,minY:0,maxY:7},runs:{corridors:[]}}});
  assert.equal(game.releaseStopped,false,"Setup only rejects definite violations, matching the standard audit");
  assert.equal(game.play([4,4],[4,3]).ok,true);assert.equal(game.releaseStopped,false);
  assert.equal(game.play([4,0],[4,-1]).ok,true);assert.equal(game.releaseStopped,true);
  assert.equal(game.releaseStatus.status,"context-required");assert.equal(game.releaseStatus.invariantFailure,false);
  assert.equal(game.releaseStatus.analysis.violations[0].kind,"black-piece-reached-component-boundary");
});

test("joined-component blue corridors check actual local Black occupancy across supplied components",()=>{
  const template={source:"test/main",width:32,height:60,pieces:[]},regions={bounds:{minX:0,maxX:31,minY:0,maxY:59},runs:{corridors:[]}},
    parts=[{source:template.source,offset:[0,0],width:32,height:60,regions},
      {source:"test/neighbor",offset:[32,0],width:10,height:60,regions:{bounds:{minX:0,maxX:9,minY:0,maxY:59},runs:{corridors:[[31,6,6]]}}}],
    context={parts,pieces:[[38,31,"pawnsB"],[38,30,"pawnsW"]],bounds:{minX:0,maxX:41,minY:0,maxY:59}},
    game=new BlackDeviationSession({template,arrangement:{id:"joined",setup:[],context},regions,queenBudget:0,policy:compileWhiteCapturePolicy(template)});
  assert.equal(game.releaseStopped,true);const violation=game.releaseStatus.analysis.violations[0];assert.equal(violation.kind,"black-pawn-survived-entrance");
  assert.deepEqual(violation.to,[38,31]);assert.equal(violation.regionSource,"test/neighbor");assert.equal(violation.requiresAdjoiningGeometry,false);
});

test("edited setups cannot rebaseline an already released or relocated immobile Black piece",()=>{
  for(const setup of [[["3,2",null]],[["3,3",null],["5,5","rooksB"]]]) {
    const game=make(immobilizedRookPieces,{arrangement:{id:"invalid-invariant-setup",setup}});
    assert.equal(game.releaseStopped,true);assert.ok(game.setupFailure);
    assert.equal(game.releaseStatus.invariantFailure,true);assert.equal(game.releaseStatus.analysis.stage,"setup");
    assert.equal(game.cursor,0);assert.equal(game.play([7,7],[7,6]).ok,false);
    game.reset();assert.equal(game.releaseStopped,true,"Reset retains the selected invalid setup and original baseline");
  }
});

test("a White proposal that frees an originally immobile Black piece is rejected before it is played",()=>{
  const game=make(immobilizedRookPieces,{stateQueen:[1,0],queenStops:[[1,0]]});
  const releaseReply={...quiet([1,0],[3,2]),captured:"pawnsB"};
  const result=game.play([7,7],[7,6],{releaseReply});
  assert.equal(result.ok,true);assert.equal(result.turn.white.kind,"stopped");assert.equal(game.releaseStopped,true);
  assert.equal(game.board.get("1,0"),"queensW");assert.equal(game.board.get("3,2"),"pawnsB");
  assert.equal(game.history.length,1);assert.equal(game.releaseStatus.analysis.stage,"static-capture-restriction");
  assert.equal(game.releaseStatus.analysis.candidatePlayed,false);
  assert.deepEqual(game.releaseStatus.analysis.rejectedCandidate.from,[1,0]);
  assert.equal(game.releaseComplete,false);assert.equal(game.outcome,null);
});

test("only an active release compares non-queen captures with a newly freed endpoint",()=>{
  const pieces=[[1,1,"pawnsW"],[2,3,"pawnsB"],[7,7,"pawnsB"]];
  const ordinary=make(pieces,{stateQueen:[3,3]});
  assert.equal(ordinary.queenReleaseRequest([2,3],[2,2]),null);
  assert.equal(ordinary.play([2,3],[2,2],{releaseReply:quiet([3,3],[3,4])}).turn.white.piece,"pawnsW");

  const active=make(pieces,{stateQueen:[3,3]});startSupportedRelease(active);
  const request=active.queenReleaseRequest([2,3],[2,2]);
  assert.equal(request.options.continuation.status,"supported-prefix");
  assert.equal(request.options.guardianCapture.piece,"pawnsW");
  const reply=chooseWhiteQueenRelease(new Map(request.board),request.options);
  assert.equal(reply,request.options.guardianCapture,"Keep the original capture when no wall queen is freed");
  const result=active.play([2,3],[2,2],{releaseReply:reply});
  assert.deepEqual(result.turn.white.from,[1,1]);assert.equal(active.releaseComplete,false);
});

test("queen endpoints and Black-king captures retain priority throughout an active release",()=>{
  for(const example of [
    {pieces:[[2,0,"queensW"],[2,3,"pawnsB"]],from:[2,3],to:[2,2],piece:"queensW",captured:"pawnsB"},
    {pieces:[[4,2,"pawnsW"],[5,4,"kingsB"]],from:[5,4],to:[5,3],piece:"pawnsW",captured:"kingsB"},
  ]) {
    const game=make([...example.pieces,[7,7,"pawnsB"]],{stateQueen:[3,3]});startSupportedRelease(game);
    assert.equal(game.queenReleaseRequest(example.from,example.to),null);
    const result=game.play(example.from,example.to,{releaseReply:quiet([3,4],[3,5])});
    assert.equal(result.turn.white.piece,example.piece);assert.equal(result.turn.white.captured,example.captured);
    if(example.captured==="kingsB")assert.equal(game.outcome.winner,"W");else assert.equal(game.releaseComplete,true);
  }
});

test("a conservative target-only rejection stops planning without reporting an actual blue-entry failure",()=>{
  const game=make([[1,1,"pawnsW"],[2,3,"pawnsB"],[7,7,"pawnsB"]],{stateQueen:[3,3]});
  startSupportedRelease(game);
  const releaseReply={ok:false,status:"unsafe-guardian-capture",reason:"The capture exposes a Black rook to the entrance ray.",
    analysis:{stage:"release-safety",violations:[{kind:"black-piece-can-reach-entrance"}]}};
  const result=game.play([2,3],[2,2],{releaseReply});
  assert.equal(result.ok,true);assert.equal(result.turn.white.kind,"stopped");assert.doesNotMatch(result.message,/passes/);
  assert.equal(game.releaseStopped,true);assert.equal(game.releaseComplete,false);assert.equal(game.outcome,null);
  assert.equal(game.board.get("2,2"),"pawnsB");assert.equal(game.board.get("1,1"),"pawnsW");
  assert.deepEqual(game.releaseStatus.analysis,{...releaseReply.analysis,hypotheticalPreventiveCheck:true});
  assert.equal(game.releaseStatus.status,"bounded-no-local-plan");assert.equal(game.releaseStatus.invariantFailure,false);
  assert.equal(game.queenReleaseRequest([7,6],[7,5]),null);
  assert.equal(game.play([7,6],[7,5]).ok,false);assert.equal(game.cursor,2);
  game.undo();assert.equal(game.releaseStopped,false);assert.equal(game.board.get("2,3"),"pawnsB");
  game.redo();assert.equal(game.releaseStopped,true);
  game.reset();assert.equal(game.releaseStopped,false);assert.equal(game.cursor,0);
});

test("historical transition-exit witnesses reject a defended gate-bishop capture before playing it",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const examples=[{side:"l",beta:[16,14],alpha:[14,12],forbidden:[[19,11],[18,12]],moves:[
    [[22,14],[19,11]],[[17,15],[17,14]],[[19,11],[20,11]],[[14,12],[17,15]],[[19,10],[19,11]],[[17,15],[18,14]],
    [[20,11],[20,10]],[[18,14],[17,13]],[[20,10],[21,9]],[[17,13],[18,12]]]},
    {side:"r",beta:[28,14],alpha:[30,12],forbidden:[[25,11],[26,12]],moves:[
      [[22,14],[25,11]],[[27,15],[27,14]],[[25,11],[24,11]],[[30,12],[28,14]],[[25,10],[25,11]],[[28,14],[27,13]],
      [[24,11],[24,10]],[[27,13],[26,12]]]}];
  for(const example of examples) {
    const template=templates.find(t=>t.source===`transitions/transition_exit_${example.side}.txt`);
    // This explicitly conditional local fixture supplies one actual exterior
    // pawn tempo before the retained White-first witness. It does not insert
    // a chess pass or assert reachability from an assembled machine's start.
    const context={parts:[{source:template.source,offset:[0,0],width:template.width,height:template.height},
      {source:"test/conditional-tempo",offset:[-30,-30],width:20,height:20,regions:{bounds:{minX:0,maxX:19,minY:0,maxY:19},runs:{corridors:[]}}}],
      pieces:[...template.pieces,[-20,-20,"pawnsB"]],bounds:{minX:-30,minY:-30,maxX:template.width-1,maxY:template.height-1}};
    const game=new BlackDeviationSession({template,queenBudget:0,queenStops:[[22,14]],stateQueen:[22,14],policy:compileWhiteCapturePolicy(template),
      arrangement:{id:"retained-transition-exit",setup:[[example.beta.join(),null],[example.alpha.join(),"bishopsB"]],context}});
    const opening=game.play([-20,-20],[-20,-21]);
    assert.deepEqual([opening.turn.white.from,opening.turn.white.to],example.moves[0]);
    for(let index=1;index<example.moves.length;index+=2) {
      const [from,to]=example.moves[index],last=index===example.moves.length-1;
      const request=game.queenReleaseRequest(from,to);
      // The serialized request is the same boundary used by the sandbox worker.
      const cloned=request&&structuredClone(request);
      let releaseReply=cloned?chooseWhiteQueenRelease(new Map(cloned.board),cloned.options):undefined;
      if(last) {
        const [captureFrom,captureTo]=example.forbidden;
        const afterBlack=new Map(request.board),guardian={ok:true,from:captureFrom,to:captureTo,
          piece:afterBlack.get(captureFrom.join()),captured:afterBlack.get(captureTo.join()),role:"fixed-guardian",reason:"Historical capture proposal."};
        assert.equal(guardian.captured,"bishopsB");
        assert.ok(!releaseReply.ok||releaseReply.from.join()!==guardian.from.join()||releaseReply.to.join()!==guardian.to.join(),
          "The planner must not select the defended bishop capture");
        // Independently enforce the rule at the worker boundary, even if an
        // outdated or malformed worker supplies the historical guardian move.
        releaseReply=guardian;
      }
      const result=game.play(from,to,{releaseReply});assert.equal(result.ok,true,result.message);
      if(last)assert.equal(result.turn.white.kind,"stopped");
      else assert.deepEqual([result.turn.white.from,result.turn.white.to],example.moves[index+1]);
      assert.equal(game.releaseComplete,false);
    }
    const stoppedBoard=new Map(game.board);assert.equal(game.releaseStopped,true);assert.equal(game.outcome,null);
    assert.equal(game.board.get(example.forbidden[0].join()),"pawnsW");assert.equal(game.board.get(example.forbidden[1].join()),"bishopsB");
    assert.ok(game.releaseStatus.analysis.violations.some(item=>item.kind==="defended-gate-bishop-capture"));
    game.undo();assert.equal(game.releaseStopped,false);game.redo();assert.equal(game.releaseStopped,true);
    assert.deepEqual(game.board,stoppedBoard);assert.match(game.play([-20,-21],[-20,-22]).message,/stopped/);
  }
});
