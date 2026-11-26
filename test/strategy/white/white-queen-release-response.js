import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chooseWhiteQueenReleaseResponse} from "../../../src/strategy/release/white-queen-release-response.js";
import {chooseWhiteQueenRelease,legalWhiteReleaseMove} from "../../../src/strategy/release/white-queen-release.js";
import {WhiteReleasePlanner} from "../../../src/strategy/white/white-continuation.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
function gate(){
  const template=templates.find(t=>t.source==="transitions/transition_entrance_l.txt"),
    board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  board.set("22,11","queensW");
  return {board,options:{template,stateQueen:[22,11],history:[],mainLineMove:null,limits:{maxNodes:1,maxWhiteMoves:20}}};
}

test("the shared responder retries only planning nodes and preserves caller state and all planning options",()=>{
  const board=new Map(),history=[{from:[1,1],to:[1,2],piece:"pawnsW"}],
    options={history,continuation:{opening:{kind:"blockade-pawn"}},limits:{maxNodes:64,maxWhiteMoves:12},baseline:{version:2}},
    before=structuredClone(options),calls=[],attempts=[],success={ok:true,from:[2,2],to:[3,3],piece:"queensW"};
  const result=chooseWhiteQueenReleaseResponse(board,options,{choose:(actual,received)=>{
    assert.equal(actual,board);assert.equal(received.history,history);assert.equal(received.baseline,options.baseline);
    assert.equal(received.limits.maxWhiteMoves,12);calls.push(received.limits.maxNodes);
    return received.limits.maxNodes>=1024?success:{ok:false,status:"inconclusive",candidateCount:1};
  },onAttempt:attempt=>attempts.push(attempt)});
  assert.deepEqual(calls,[64,256,1024]);assert.equal(result.reply,success);assert.equal(result.rescued,true);
  assert.deepEqual(result.attempts,attempts);assert.deepEqual(options,before);
});

test("the shared responder retains supported replies and concrete non-budget diagnoses",()=>{
  for(const reply of [{ok:true,status:"candidate-line"},{ok:false,status:"context-required"},
    {ok:false,status:"authored-choice-required"},{ok:false,status:"release-invariant-violation",invariantFailure:true}]){
    let calls=0;
    const result=chooseWhiteQueenReleaseResponse(new Map(),{continuation:{opening:{}}},{choose:()=>{calls++;return reply;}});
    assert.equal(calls,1);assert.equal(result.reply,reply);assert.equal(result.rescued,false);assert.deepEqual(result.attempts,[]);
  }
  const f=gate();f.options.limits.maxNodes=0;
  const invalid=chooseWhiteQueenReleaseResponse(f.board,f.options);
  assert.deepEqual(invalid.reply,chooseWhiteQueenRelease(f.board,f.options));assert.deepEqual(invalid.attempts,[]);
});

test("the live fallback and both browser workers read the same physical entrance move without search",async t=>{
  const {board,options}=gate(),limited=chooseWhiteQueenRelease(board,options);
  assert.equal(limited.ok,false);assert.equal(limited.status,"inconclusive");
  const result=chooseWhiteQueenReleaseResponse(board,options);
  assert.equal(result.rescued,false);assert.equal(result.reply.ok,true);assert.deepEqual(result.attempts,[]);assert.equal(result.reply.release.expandedNodes,0);
  assert.equal(legalWhiteReleaseMove(board,result.reply),true);
  assert.deepEqual(result.reply.to,[23,10]);
  const previousWorker=globalThis.Worker,previousSelf=globalThis.self;
  t.after(()=>{if(previousWorker===undefined)delete globalThis.Worker;else globalThis.Worker=previousWorker;
    if(previousSelf===undefined)delete globalThis.self;else globalThis.self=previousSelf;});
  delete globalThis.Worker;
  const planner=new WhiteReleasePlanner();
  assert.deepEqual(await planner.plan(board,options,()=>true),result.reply);
  for(const [file,data,field]of [
    ["strategy/white/white-continuation-worker.js",{board,options},"result"],
    ["review/deviations/black-deviation-sandbox-worker.js",{id:7,kind:"release",context:{board:[...board],options}},"reply"],
  ]){
    let response;globalThis.self={postMessage:value=>{response=value;}};
    await import(`../../../src/${file}`);await globalThis.self.onmessage({data});
    assert.equal(response.error,undefined,file);assert.deepEqual(response[field],result.reply,file);
  }
});
