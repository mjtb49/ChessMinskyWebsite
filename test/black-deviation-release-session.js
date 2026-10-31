import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {BlackDeviationSession} from "../dist/black-deviation-session.js";
import {compileWhiteCapturePolicy} from "../dist/white-strategy.js";
import {chooseWhiteQueenRelease,WHITE_QUEEN_RELEASE_VERSION} from "../dist/white-queen-release.js";

const make=(pieces,options={})=>new BlackDeviationSession({
  template:{source:"misc/release_test.txt",width:8,height:8,pieces},queenBudget:0,queenStops:[[3,3]],
  regions:{bounds:{minX:0,minY:0,maxX:7,maxY:7},runs:{interior:[[2,2,4],[3,2,4]],corridors:[],transit:[],uncertain:[]}},...options
});
const unresolved={ok:false,reason:"No verified local continuation in this fixture.",release:{status:"inconclusive"}};
const quiet=(from,to,piece="queensW")=>({ok:true,from,to,piece,captured:null,role:"queen-release",
  reason:"Continue the checked release route.",release:{status:"continuing",sequence:[{from,to,piece,captured:null}]}});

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

test("the first guardian queen capture stops a configured experiment and Undo restores play",()=>{
  const game=make([[0,0,"queensW"],[0,3,"pawnsB"]],{stateQueen:[3,3]});
  assert.equal(game.queenReleaseRequest([0,3],[0,2]),null,"The local capture has priority over release search");
  const result=game.play([0,3],[0,2]);
  assert.deepEqual(result.turn.white.from,[0,0]);assert.equal(game.releaseComplete,true);
  assert.match(game.play([0,2],[0,3]).message,/requested endpoint/);
  game.undo();assert.equal(game.releaseComplete,false);assert.equal(game.board.get("0,3"),"pawnsB");
  game.redo();assert.equal(game.releaseComplete,true);game.reset();assert.equal(game.releaseComplete,false);
});

test("capture-only experiments retain their existing continuation convention",()=>{
  const game=make([[0,0,"queensW"],[0,3,"pawnsB"],[7,7,"pawnsB"]]);
  assert.equal(game.play([0,3],[0,2]).ok,true);assert.equal(game.releaseComplete,false);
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

test("a captured state queen retains the release obligation after a guardian pawn recaptures",()=>{
  // Conditional session fixture: this test checks identity/continuation handoff,
  // not whether the injected initial candidate is safe against every reply.
  // The real critical-pipe capture/recapture geometry is tested by the planner.
  const game=make([[0,0,"queensW"],[2,3,"pawnsW"],[3,7,"queensB"],[7,7,"pawnsB"]],{stateQueen:[3,3],queenBudget:1});
  startSupportedRelease(game);
  const recapture=game.queenReleaseRequest([3,7],[3,4]);
  assert.equal(recapture.options.stateQueen,null);assert.equal(recapture.options.guardianCapture.piece,"pawnsW");
  const capture=game.play([3,7],[3,4]);assert.equal(capture.turn.black.captured,"queensW");
  assert.deepEqual(capture.turn.white.from,[2,3]);assert.equal(capture.turn.white.piece,"pawnsW");assert.equal(game.stateQueenPosition,null);
  const request=game.queenReleaseRequest([7,6],[7,5]);assert.ok(request);assert.equal(request.options.stateQueen,null);
  assert.equal(request.options.continuation.status,"supported-prefix");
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
  assert.equal(game.history.length,1);assert.equal(game.releaseStatus.analysis.stage,"white-response");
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
    {pieces:[[0,0,"queensW"],[0,3,"pawnsB"]],from:[0,3],to:[0,2],piece:"queensW",captured:"pawnsB"},
    {pieces:[[1,2,"pawnsW"],[0,4,"kingsB"]],from:[0,4],to:[0,3],piece:"pawnsW",captured:"kingsB"},
  ]) {
    const game=make([...example.pieces,[7,7,"pawnsB"]],{stateQueen:[3,3]});startSupportedRelease(game);
    assert.equal(game.queenReleaseRequest(example.from,example.to),null);
    const result=game.play(example.from,example.to,{releaseReply:quiet([3,4],[3,5])});
    assert.equal(result.turn.white.piece,example.piece);assert.equal(result.turn.white.captured,example.captured);
    if(example.captured==="kingsB")assert.equal(game.outcome.winner,"W");else assert.equal(game.releaseComplete,true);
  }
});

test("an explicitly unsafe guardian response stops White without a pass or a fallback capture",()=>{
  const game=make([[1,1,"pawnsW"],[2,3,"pawnsB"],[7,7,"pawnsB"]],{stateQueen:[3,3]});
  startSupportedRelease(game);
  const releaseReply={ok:false,status:"unsafe-guardian-capture",reason:"The capture exposes a Black rook to the entrance ray.",
    analysis:{stage:"release-safety",violations:[{kind:"black-piece-can-reach-entrance"}]}};
  const result=game.play([2,3],[2,2],{releaseReply});
  assert.equal(result.ok,true);assert.equal(result.turn.white.kind,"stopped");assert.doesNotMatch(result.message,/passes/);
  assert.equal(game.releaseStopped,true);assert.equal(game.releaseComplete,false);assert.equal(game.outcome,null);
  assert.equal(game.board.get("2,2"),"pawnsB");assert.equal(game.board.get("1,1"),"pawnsW");
  assert.deepEqual(game.releaseStatus.analysis,releaseReply.analysis);
  assert.equal(game.queenReleaseRequest([7,6],[7,5]),null);
  assert.equal(game.play([7,6],[7,5]).ok,false);assert.equal(game.cursor,2);
  game.undo();assert.equal(game.releaseStopped,false);assert.equal(game.board.get("2,3"),"pawnsB");
  game.redo();assert.equal(game.releaseStopped,true);
  game.reset();assert.equal(game.releaseStopped,false);assert.equal(game.cursor,0);
});

test("historical transition-exit witnesses reject a defended gate-bishop capture before playing it",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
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
    const game=new BlackDeviationSession({template,queenBudget:0,queenStops:[[22,14]],stateQueen:[22,14],
      arrangement:{id:"retained-transition-exit",setup:[[example.beta.join(),null],[example.alpha.join(),"bishopsB"],["-20,-20","pawnsB"]]}});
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
