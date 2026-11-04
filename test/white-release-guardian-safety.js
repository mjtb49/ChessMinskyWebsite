import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {boardMove,finiteMoves,finiteBlackReplies} from "../dist/finite-review-board.js";
import {compileAuditWhitePolicy} from "../dist/black-deviation-audit.js";
import {deviationRegions} from "../dist/black-deviation-regions.js";
import {authoredGateBishopGroups,chooseWhiteCapture} from "../dist/white-strategy.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "../dist/release-invariants.js";
import {chooseWhiteQueenRelease,localWhiteMainLineMove,whiteReleaseSafety} from "../dist/white-queen-release.js";

const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
const same=(a,b)=>a?.join()===b?.join();
// The first eight plies of the retained INC-top release-8 counterexample.
// The erroneous ninth and tenth plies are replayed explicitly below.
const prefix=[[[136,40],[136,25]],[[144,25],[140,21]],[[136,25],[150,25]],[[140,21],[141,22]],
  [[150,25],[147,22]],[[141,22],[144,25]],[[147,22],[148,22]],[[144,25],[149,20]]];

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
    const move=side==="W"?chooseWhiteQueenRelease(node.board,{...options(node),guardianCapture:node.history.length?capture(node):null}):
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

test("the full INC witness retains the unsafe guardian and the Black reply that frees its original bishop",()=>{
  const f=fixture(),n=f.node,guardian=f.capture(n);
  assert.equal(guardian.ok,true);assert.deepEqual(guardian.from,[150,19]);assert.deepEqual(guardian.to,[149,20]);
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
  assert.equal(history.length+1,10,"The original ten-ply failure remains detectable.");
});

test("release declines the latent guardian trap and every immediate Black reply preserves original immobility",()=>{
  const f=fixture(),n=f.node,guardian=f.capture(n);
  for(const live of [false,true]){
    const {baseline,actorLocations,...uncompiled}=f.options(n),options=live?uncompiled:f.options(n);
    const reply=chooseWhiteQueenRelease(n.board,{...options,guardianCapture:guardian});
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
});

test("an exhausted alternative plan preserves the guardian veto and its hypothetical Black witness",()=>{
  const f=fixture(),n=f.node;
  const reply=chooseWhiteQueenRelease(n.board,{...f.options(n),guardianCapture:f.capture(n),limits:{maxNodes:1,maxWhiteMoves:1},
    continuation:{...n.continuation,sequence:[],cursor:0,endpoint:null}});
  assert.equal(reply.ok,false);assert.equal(reply.status,"unsafe-guardian-capture");assert.equal(reply.invariantFailure,false);
  assert.equal(reply.guardianCaptureRejected,true);
  assert.deepEqual(reply.analysis.guardianRejection.rejectedCandidate.from,[150,19]);
  assert.deepEqual(reply.analysis.guardianRejection.blackReply.from,[150,20]);
  assert.ok(reply.analysis.guardianRejection.violations.some(v=>v.kind==="initially-immobile-black-piece-mobile"));
  assert.equal(n.board.get("150,19"),"pawnsW","The rejected capture remains hypothetical.");
});
