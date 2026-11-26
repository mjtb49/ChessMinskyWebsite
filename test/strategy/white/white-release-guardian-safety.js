import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {boardMove,finiteMoves,finiteBlackReplies} from "../../../src/chess/finite-review-board.js";
import {compileAuditWhitePolicy} from "../../../src/analysis/search/black-deviation-audit.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {authoredGateBishopGroups,chooseWhiteCapture,whiteCaptureViolation,WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "../../../src/analysis/components/release-invariants.js";
import {localWhiteMainLineMove,whiteReleaseSafety} from "../../../src/strategy/release/white-queen-release.js";
import {chooseWhiteQueenReleaseResponse} from "../../../src/strategy/release/white-queen-release-response.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
const same=(a,b)=>a?.join()===b?.join();
// Current programmed responses to the INC-top bishop entering (149,20).
const prefix=[[[136,40],[136,25]],[[144,25],[140,21]],[[136,25],[150,25]],[[140,21],[141,22]],
  [[150,25],[147,22]],[[141,22],[144,25]],[[147,22],[150,25]],[[144,25],[149,20]]];
const pinnedCapture={from:[150,19],to:[149,20],piece:"pawnsW",captured:"bishopsB"};

function fixture(){
  const template=templates.find(t=>t.source==="state_caps/inc_state_top.txt"),origin=[136,40];
  const original=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p])),initial=new Map(original);
  initial.set(origin.join(),"queensW");
  const baseline=compileReleaseInvariants(template,{initialBoard:original,gateBishopGroups:authoredGateBishopGroups(template.source)});
  const actorLocations=releaseInvariantActorLocations(initial,{baseline}),regions=deviationRegions(template);
  const policy=compileAuditWhitePolicy(template,initial,null,{stateQueenOrigin:origin});
  const bounds={minX:0,minY:0,maxX:template.width-1,maxY:template.height-1};
  const options=n=>({template,policy,baseline,actorLocations,regions,history:n.history,stateQueen:n.queen,stateQueenOrigin:origin,
    continuation:n.continuation,mainLineMove:localWhiteMainLineMove(template,n.queen,n.board),limits:{maxNodes:64,maxWhiteMoves:128}});
  const capture=n=>chooseWhiteCapture(n.board,n.history.at(-1),policy,{history:n.history,excludedOrigins:[origin]});
  let node={board:initial,history:[],queen:origin,continuation:null};
  for(const [index,[from,to]]of prefix.entries()){
    const side=index%2?"B":"W";
    const move=side==="W"?chooseWhiteQueenReleaseResponse(node.board,{...options(node),guardianCapture:node.history.length?capture(node):null}).reply:
      {from,to,piece:node.board.get(from.join())};
    assert.deepEqual(move.from,from);assert.deepEqual(move.to,to);
    assert.ok(finiteMoves(from,move.piece,node.board,bounds,true).has(to.join()),"Every retained prefix move is legal.");
    const next=boardMove(node.board,from,to);
    node={board:next.board,history:[...node.history,{...next.move,side}],queen:same(from,node.queen)?to:node.queen,
      continuation:move.release??node.continuation};
    assert.deepEqual(checkReleaseInvariants(node.board,options(node)).violations,[]);
  }
  return {node,options,capture,bounds};
}

test("the INC guardian stays in front of the pawn whose push would release the original bishop",()=>{
  const f=fixture(),n=f.node,guardian=pinnedCapture;
  assert.equal(f.capture(n).ok,false);
  const violation=whiteCaptureViolation(n.board,guardian,f.options(n).policy,f.options(n));
  assert.equal(violation.kind,"unsafe-guardian-capture-reply");
  assert.deepEqual([violation.from,violation.blackReply.from,violation.blackReply.to],[[150,19],[150,20],[150,19]]);
  assert.deepEqual([violation.violations[0].origin,violation.violations[0].to],[[151,21],[150,20]]);
  assert.equal(n.board.has("148,19"),false,"An alternative pawn guardian must not be invented.");
  assert.equal(checkReleaseMove(n.board,guardian,f.options(n)).ok,true,"The immediate invariant alone misses the trap.");
  const after=boardMove(n.board,guardian.from,guardian.to),history=[...n.history,{...after.move,side:"W"}];
  assert.equal(whiteReleaseSafety(after.board,{...f.options(n),history}).ok,true);
  const replies=finiteBlackReplies(after.board,f.bounds),failures=[];
  for(const reply of replies){
    const next=boardMove(after.board,reply.from,reply.to),checked=checkReleaseInvariants(next.board,{...f.options(n),history:[...history,reply]});
    if(!checked.ok)failures.push({reply,violations:checked.violations});
  }
  assert.equal(failures.length,1,"All full-component Black replies are considered, not just the retained witness.");
  assert.deepEqual(failures[0].reply.from,[150,20]);assert.deepEqual(failures[0].reply.to,[150,19]);
  assert.ok(failures[0].violations.some(v=>v.kind==="initially-immobile-black-piece-mobile"&&same(v.origin,[151,21])&&same(v.to,[150,20])));
});

test("release declines the latent guardian trap and every immediate Black reply preserves original immobility",async()=>{
  const f=fixture(),n=f.node,guardian=f.capture(n);
  for(const precompiled of [false,true]){
    const {baseline,actorLocations,...uncompiled}=f.options(n),options=precompiled?f.options(n):uncompiled;
    const reply=chooseWhiteQueenReleaseResponse(n.board,{...options,guardianCapture:guardian}).reply;
    assert.equal(reply.ok,true,reply.reason);assert.deepEqual(reply.from,[147,21]);assert.deepEqual(reply.to,[147,22]);
    assert.equal(reply.piece,"pawnsW");assert.equal(reply.captured,null);
    const after=boardMove(n.board,reply.from,reply.to),history=[...n.history,{...after.move,side:"W"}];
    assert.deepEqual(checkReleaseInvariants(after.board,{...f.options(n),history}).violations,[],"An abstract Black pass is safe too.");
    const replies=finiteBlackReplies(after.board,f.bounds);assert.ok(replies.length>0);
    for(const black of replies){
      const next=boardMove(after.board,black.from,black.to);
      assert.deepEqual(checkReleaseInvariants(next.board,{...f.options(n),history:[...history,black]}).violations,[],JSON.stringify(black));
    }
    assert.equal(after.board.get("149,20"),"bishopsB","The invading bishop remains available to the auditor.");
    assert.equal(after.board.get("150,19"),"pawnsW","Its original pawn blocker has not been removed.");
  }
  const {template,stateQueenOrigin}=f.options(n);
  const manifest={bounds:f.bounds,chunkSize:512,chunks:{"0,0":{file:"memory"}},maxComponentWidth:template.width,
    maxComponentHeight:template.height,lines:[],states:[],kings:{white:[],black:[]},markers:{whiteQueenStart:stateQueenOrigin}};
  const store=new PositionStore(manifest,[template],"",{"0,0":[[0,0,0,0]]}),game=new SparseGame(store);
  const strategy=new WhiteStrategy(store);game.dynamic.set(stateQueenOrigin.join(),"queensW");
  for(const [from,to] of prefix){
    if(game.turn==="W"&&game.history.length){
      const reply=await strategy.propose(game);
      assert.deepEqual([reply.from,reply.to],[from,to]);assert.ok((await strategy.play(game,reply)).ok);
    }else assert.ok((await game.move(from,to)).ok);
  }
  const rules=await strategy.worldInvariants(),veto=await rules.captureViolation(game,pinnedCapture,game.history);
  assert.deepEqual([veto.blackReply.from,veto.blackReply.to,veto.violations[0].origin],[[150,20],[150,19],[151,21]]);
  const live=await strategy.propose(game);assert.deepEqual([live.piece,live.from,live.to],["pawnsW",[147,21],[147,22]]);
});

test("a one-move alternative still skips an explicitly offered pinned INC guardian",()=>{
  const f=fixture(),n=f.node;
  const options={...f.options(n),limits:{maxNodes:1,maxWhiteMoves:1},continuation:{...n.continuation,sequence:[],cursor:0,endpoint:null}};
  const normal=chooseWhiteQueenReleaseResponse(n.board,options).reply;
  const reply=chooseWhiteQueenReleaseResponse(n.board,{...options,guardianCapture:{ok:true,...pinnedCapture}}).reply;
  assert.deepEqual(reply,normal);
  assert.equal(reply.ok,true);assert.deepEqual([reply.piece,reply.from,reply.to,reply.captured],["queensW",[150,25],[154,21],null]);
  assert.equal(n.board.get("150,19"),"pawnsW","The rejected capture remains hypothetical.");
});
