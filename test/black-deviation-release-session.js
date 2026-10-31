import test from "node:test";
import assert from "node:assert/strict";
import {BlackDeviationSession} from "../dist/black-deviation-session.js";
import {compileWhiteCapturePolicy} from "../dist/white-strategy.js";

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
  game.play([7,7],[7,6],{releaseReply:quiet([3,3],[3,4])});
  const capture=game.play([3,7],[3,4]);assert.equal(capture.turn.black.captured,"queensW");
  assert.deepEqual(capture.turn.white.from,[2,3]);assert.equal(capture.turn.white.piece,"pawnsW");assert.equal(game.stateQueenPosition,null);
  const request=game.queenReleaseRequest([7,6],[7,5]);assert.ok(request);assert.equal(request.options.stateQueen,null);
  assert.equal(request.options.continuation.status,"continuing");
  const result=game.play([7,6],[7,5],{releaseReply:quiet([0,0],[0,1])});assert.equal(result.ok,true);assert.equal(game.releaseComplete,true);
  game.seek(1);assert.deepEqual(game.stateQueenPosition,[3,4]);game.seek(3);assert.equal(game.stateQueenPosition,null);assert.equal(game.releaseComplete,true);
});
