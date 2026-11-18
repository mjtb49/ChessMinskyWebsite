import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createGateDemo} from "../dist/component-demo.js";
import {WhiteStrategy} from "../dist/white-strategy.js";
import {playbackStatus} from "../dist/playback-status.js";
import {WhiteContinuation,WhiteReleasePlanner} from "../dist/white-continuation.js";

const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));

test("live White responder follows the manuscript gate motif through its first non-state queen move and Undo",async()=>{
  const {game,store,playback}=await createGateDemo(templates);
  await playback.next();
  // A legal remote knight move supplies the noninterfering Black tempo assumed
  // by this witness. The separate audit challenges the local Black replies.
  game.dynamic.set("1000,1000","knightsB");
  const strategy=new WhiteStrategy(store),replies=[];let blackAt=[1000,1000];
  for(let i=0;i<20;i++) {
    const to=blackAt[0]===1000?[1002,1001]:[1000,1000];
    assert.equal((await game.move(blackAt,to)).ok,true);blackAt=to;
    const proposal=await strategy.propose(game,{playback});
    assert.equal(proposal.ok,true,proposal.reason);replies.push(proposal);
    assert.equal((await strategy.play(game,proposal)).ok,true);
    if(proposal.endpoint)break;
  }
  assert.equal(replies.length,9);
  assert.deepEqual(replies.slice(0,7).map(m=>[m.piece,m.to]),[
    ["queensW",[151,14]],["queensW",[152,14]],["pawnsW",[151,14]],
    ["queensW",[152,13]],["queensW",[153,12]],["queensW",[152,13]],["pawnsW",[153,12]],
  ]);
  assert.equal(replies.at(-1).endpoint,true);
  assert.equal(game.history.at(-1).whiteResponse.endpoint,true);
  playback.sync();assert.match(playbackStatus(playback).text,/first non-state queen.*continuation ends here/);
  const stopped=await strategy.propose(game,{playback});assert.equal(stopped.ok,false);assert.equal(stopped.endpoint,true);
  game.undo();const again=await strategy.propose(game,{playback});
  assert.match(playbackStatus(playback).text,/local release candidate/);
  assert.equal(again.ok,true,again.reason);assert.equal(again.endpoint,true);
  assert.deepEqual(again.from,replies.at(-1).from);assert.deepEqual(again.to,replies.at(-1).to);
  assert.equal((await strategy.play(game,replies.at(-1))).ok,false,"Undo invalidates the old stamped proposal");
});

test("live responder stops after a manually played non-state queen endpoint on the deviated branch",async()=>{
  const {game,store,playback}=await createGateDemo(templates);await playback.next();
  game.dynamic.set("1000,1000","knightsB");game.dynamic.set("1100,1100","queensW");
  await game.move([1000,1000],[1002,1001]);await game.move([1100,1100],[1100,1101]);
  await game.move([1002,1001],[1000,1000]);
  const reply=await new WhiteStrategy(store).propose(game,{playback});
  assert.equal(reply.ok,false);assert.equal(reply.endpoint,true);
  const detached=await new WhiteStrategy(store).propose(game);
  assert.equal(detached.ok,false);assert.equal(detached.endpoint,true);
});

test("live responder captures a gate bishop after its guard pawn moves, then returns to the release route",async()=>{
  const {game,store,playback}=await createGateDemo(templates);await playback.next();
  assert.equal((await game.move([145,18],[145,17])).ok,true);
  const strategy=new WhiteStrategy(store),first=await strategy.propose(game,{playback});
  assert.equal(first.ok,true,first.reason);assert.deepEqual(first.from,[154,17]);assert.deepEqual(first.to,[146,17]);
  assert.equal(first.captured,"bishopsB");assert.match(first.reason,/undefended gate bishop/);
  await strategy.play(game,first);
  game.dynamic.set("1000,1000","knightsB");let at=[1000,1000],complete=false;
  for(let i=0;i<15;i++) {
    const to=at[0]===1000?[1002,1001]:[1000,1000];await game.move(at,to);at=to;
    const reply=await strategy.propose(game,{playback});assert.equal(reply.ok,true,reply.reason);
    if(i===0)assert.deepEqual(reply.to,[154,17]);
    await strategy.play(game,reply);if(reply.endpoint){complete=true;break;}
  }
  assert.equal(complete,true,"The moved-guard case reaches an actual non-state queen move");
});

test("an unguarded gate bishop interrupts an active live release before the next quiet step",async()=>{
  const {game,store,playback}=await createGateDemo(templates);await playback.next();
  game.dynamic.set("1000,1000","knightsB");await game.move([1000,1000],[1002,1001]);
  const strategy=new WhiteStrategy(store);await strategy.play(game,await strategy.propose(game,{playback}));
  assert.equal((await game.move([146,17],[150,13])).ok,true);
  const reply=await strategy.propose(game,{playback});assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,[151,14]);assert.deepEqual(reply.to,[150,13]);assert.equal(reply.captured,"bishopsB");
  assert.equal(reply.release.bishopDetour,true);
});

test("broad spatial chunks never trigger planning in unrelated leaky crossings",async t=>{
  const {game,store,playback}=await createGateDemo(templates);await playback.next();
  game.dynamic.set("1000,1000","knightsB");await game.move([1000,1000],[1002,1001]);
  const index=store.templates.findIndex(t=>t.source==="misc/pipe_r_leak.txt");
  const actual=store.componentsFor.bind(store),irrelevant=[999,index,10000,10000];
  t.mock.method(store,"componentsFor",async bounds=>[...await actual(bounds),irrelevant]);
  const continuation=new WhiteContinuation(store),sources=[];
  continuation.planner.plan=async(board,options)=>{sources.push(options.template.source);return {ok:false,reason:"Fixture has no plan"};};
  await continuation.propose(game,{playback});
  assert.deepEqual(sources,["misc/inc_state_middle.txt"],"Only the actual current/target component is a planning context");
});

test("live adapters preserve a guardian veto through context, choice and planning diagnostics",async t=>{
  const {game,store,playback}=await createGateDemo(templates);await playback.next();
  game.dynamic.set("1000,1000","knightsB");await game.move([1000,1000],[1002,1001]);
  const strategy=new WhiteStrategy(store);await strategy.play(game,await strategy.propose(game,{playback}));
  await game.move([1002,1001],[1000,1000]);
  const guardian={ok:true,from:[151,13],to:[150,14],piece:"pawnsW",captured:"bishopsB"};
  t.mock.method(strategy,"proposeCapture",async()=>guardian);
  t.mock.method(await strategy.worldInvariants(),"inspect",async(_game,{move}={})=>{
    assert.equal(move,undefined,"The rejected capture must never be restored as a proposed move.");return {ok:true};
  });
  for(const status of ["context-required","authored-choice-required","inconclusive","unsafe-guardian-capture"]){
    const analysis={stage:"synthetic-adapter-diagnostic",guardianRejection:{rejectedCandidate:guardian,
      blackReply:{from:[150,15],to:[150,14],piece:"pawnsB"},violations:[{kind:"initially-immobile-black-piece-mobile"}]}};
    strategy.continuation.planner.plan=async(_board,options)=>{
      assert.deepEqual(options.guardianCapture.from,guardian.from);
      return {ok:false,status,reason:"The context is unresolved and this guardian capture is unsafe.",guardianCaptureRejected:true,analysis};
    };
    const reply=await strategy.propose(game,{playback});
    assert.equal(reply.ok,false);assert.equal(reply.status,status);assert.equal(reply.guardianCaptureRejected,true);
    assert.deepEqual(reply.analysis,analysis);assert.ok(reply.component,"The local diagnostic retains its component coordinates.");
  }
});

test("a restricted optional guardian leaves a supported alternative available",async()=>{
  const {game,store,playback}=await createGateDemo(templates);await playback.next();
  game.dynamic.set("1000,1000","knightsB");await game.move([1000,1000],[1002,1001]);
  const guardian={ok:true,from:[151,13],to:[150,14],piece:"pawnsW",captured:"bishopsB"};
  const rules={captureViolation:async(_game,move)=>move===guardian?{kind:"static-capture-restriction",reason:"Fixture blockade."}:null};
  const continuation=new WhiteContinuation(store,rules),alternate=await continuation.propose(game,{playback,guardianCapture:guardian});
  assert.equal(alternate.ok,true);assert.notDeepEqual(alternate.to,guardian.to);
  continuation.planner.plan=async()=>({ok:false,reason:"No further plan in this fixture."});
  const stopped=await continuation.propose(game,{guardianCapture:guardian});
  assert.equal(stopped.guardianCaptureRejected,true);assert.deepEqual(stopped.analysis.guardianRejection.rejectedCandidate,guardian);
});

test("live release worker is reused between turns, cancelled promptly, and disposed on replacement",async t=>{
  const previous=globalThis.Worker,workers=[];
  t.after(()=>{if(previous===undefined)delete globalThis.Worker;else globalThis.Worker=previous;});
  globalThis.Worker=class {
    constructor(){workers.push(this);this.sent=0;this.terminated=false;}
    postMessage(){this.sent++;}
    terminate(){this.terminated=true;}
    reply(result){this.onmessage?.({data:{result}});}
  };
  const planner=new WhiteReleasePlanner(),board=new Map();let current=true;
  const first=planner.plan(board,{},()=>current);workers[0].reply({ok:false,reason:"First result"});await first;
  planner.cancel();assert.equal(workers[0].terminated,false,"An idle worker retains geometry caches");
  const second=planner.plan(board,{},()=>current);assert.equal(workers.length,1);assert.equal(workers[0].sent,2);
  current=false;workers[0].reply({ok:true});assert.equal((await second).ok,false);assert.equal(workers[0].terminated,true);
  current=true;const third=planner.plan(board,{},()=>current);assert.equal(workers.length,2);
  planner.dispose();assert.equal((await third).ok,false);assert.equal(workers[1].terminated,true);
});
