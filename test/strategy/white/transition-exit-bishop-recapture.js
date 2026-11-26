import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {boardMove,finiteBlackReplies,finiteMoves} from "../../../src/chess/finite-review-board.js";
import {compileAuditWhitePolicy} from "../../../src/analysis/search/black-deviation-audit.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from "../../../src/analysis/components/black-component-confinement.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "../../../src/analysis/components/release-invariants.js";
import {authoredGateBishopGroups,chooseWhiteCapture} from "../../../src/strategy/white/white-strategy.js";
import {chooseNewlyFreedWhiteQueen,localWhiteMainLineMove,whiteReleaseSafety} from "../../../src/strategy/release/white-queen-release.js";
import {chooseWhiteQueenReleaseResponse} from "../../../src/strategy/release/white-queen-release-response.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
const same=(a,b)=>a?.join()===b?.join();
// The retained release-4 witness reaches the choice after these twelve actual
// plies. No future Black waiting move is inserted into the candidate sequence.
const prefix=[[[31,14],[31,13]],[[16,14],[14,12]],[[31,13],[32,13]],[[14,12],[15,13]],
  [[31,12],[31,13]],[[15,13],[14,12]],[[32,13],[32,12]],[[14,12],[15,13]],
  [[32,12],[33,11]],[[28,14],[30,12]],[[33,11],[32,12]],[[15,13],[13,15]]];

function fixture(source,mirror=false){
  const at=([x,y])=>[mirror?44-x:x,y],template=templates.find(t=>t.source===source),origin=at([31,14]);
  const original=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p])),initial=new Map(original);
  assert.equal(initial.has(origin.join()),false);initial.set(origin.join(),"queensW");
  const baseline=compileReleaseInvariants(template,{initialBoard:original,gateBishopGroups:authoredGateBishopGroups(source)});
  const actorLocations=releaseInvariantActorLocations(initial,{baseline}),regions=deviationRegions(template);
  const policy=compileAuditWhitePolicy(template,initial,null,{stateQueenOrigin:origin});
  const confinement=compileBlackComponentConfinement(template,{board:initial,regions,originalActors:baseline.actors,actorLocations});
  const bounds={minX:0,minY:0,maxX:template.width-1,maxY:template.height-1};
  const options=n=>({template,baseline,actorLocations,regions,policy,history:n.history,stateQueen:n.queen,stateQueenOrigin:origin,
    continuation:n.continuation,mainLineMove:localWhiteMainLineMove(template,n.queen,n.board),limits:{maxNodes:64,maxWhiteMoves:128}});
  const select=n=>{
    const last=n.history.at(-1),capture=last?.side==="B"?chooseWhiteCapture(n.board,last,policy,{history:n.history,excludedOrigins:[origin]}):null;
    if(capture?.ok&&(!n.continuation||capture.authoredCaptureException||capture.piece==="queensW"||capture.captured==="kingsB"))return capture;
    return chooseWhiteQueenReleaseResponse(n.board,{...options(n),...(capture?.ok?{guardianCapture:capture}:{})}).reply;
  };
  const apply=(n,move,side)=>{
    assert.ok(finiteMoves(move.from,move.piece,n.board,bounds,true).has(move.to.join()),"Every actual move is legal.");
    if(side==="W")assert.deepEqual(checkReleaseMove(n.board,move,options(n)).violations,[]);
    const applied=boardMove(n.board,move.from,move.to),next={board:applied.board,history:[...n.history,{...applied.move,side}],
      queen:same(move.from,n.queen)?move.to:same(move.to,n.queen)&&applied.move.captured?null:n.queen,
      continuation:move.release??n.continuation};
    assert.deepEqual(checkReleaseInvariants(next.board,options(next)).violations,[]);
    assert.deepEqual(checkBlackComponentConfinement(next.board,{baseline:confinement,history:next.history,allowPendingPawnCapture:side==="B",blackToMove:side==="W"}).violations,[]);
    return next;
  };
  let before={board:initial,queen:origin,history:[],continuation:null};
  for(const [index,[from0,to0]]of prefix.entries()){
    const from=at(from0),to=at(to0),side=index%2?"B":"W";
    const move=side==="W"?select(before):{from,to,piece:before.board.get(from.join())};
    if(side==="W"){
      assert.equal(chooseNewlyFreedWhiteQueen(before.board,options(before)).ok,false,"No earlier requested endpoint is being ignored.");
      assert.equal(move.ok,true);assert.deepEqual(move.from,from);assert.deepEqual(move.to,to);
    }
    before=apply(before,move,side);
  }
  return {at,template,baseline,actorLocations,regions,policy,bounds,options,select,apply,before};
}

for(const source of ["transitions/transition_exit.txt","transitions/transition_exit_with_white_input.txt"])
  for(const mirror of [false,true])test(`${source}, ${mirror?"left":"right"}: recapture the invading bishop before a different bishop detour`,()=>{
    const f=fixture(source,mirror),reply=f.select(f.before);
    assert.deepEqual(reply.from,f.at([14,16]));assert.deepEqual(reply.to,f.at([13,15]));
    assert.equal(reply.piece,"bishopsW");assert.equal(reply.captured,"bishopsB");assert.deepEqual(reply.actorOrigin,f.at([14,16]));
    const first=f.apply(f.before,reply,"W");
    assert.deepEqual(whiteReleaseSafety(first.board,f.options(first)).violations,[]);
    // Exercise live play through the actual wall-queen move. A gate bishop
    // taking another pawn first gives the original guardian an immediate
    // recapture even when a wall queen can already move.
    const queue=[first],stats={states:0,edges:0,endpoints:0,externalTempo:0};
    while(queue.length){
      const n=queue.pop();assert.ok(++stats.states<10000,"The finite regression must close, not silently truncate.");
      const replies=finiteBlackReplies(n.board,f.bounds);
      if(!replies.length){stats.externalTempo++;continue;}
      for(const black of replies){
        stats.edges++;
        assert.equal(same(black.to,f.at([13,14])),false,"Black never actually reaches the problematic blue square.");
        assert.equal(same(black.from,f.at([13,16])),false,"The original pawn stays blocked throughout this continuation.");
        const afterBlack=f.apply(n,black,"B"),white=f.select(afterBlack);assert.equal(white.ok,true,white.reason);
        const afterWhite=f.apply(afterBlack,white,"W");
        if(white.piece==="queensW"&&!same(white.from,afterBlack.queen)){stats.endpoints++;continue;}
        assert.ok(afterWhite.history.length<60,"No branch is accepted merely because it reaches a ply limit.");
        queue.push(afterWhite);
      }
    }
    assert.deepEqual(stats,{states:59,edges:159,endpoints:101,externalTempo:0});
  });

test("the live history projection retains the bishop recapture, but a disabled guardian cannot gain it",()=>{
  const f=fixture("transitions/transition_exit.txt"),n=f.before;
  const guardian=chooseWhiteCapture(n.board,n.history.at(-1),f.policy,{history:n.history,excludedOrigins:[[31,14]]});
  const history=n.history.map(({side:_side,...move})=>move);
  // Live projection supplies the component/history, without the audit's
  // precompiled policy and invariant baseline.
  const {policy:_policy,baseline:_baseline,actorLocations:_locations,...liveOptions}=f.options(n);
  const live=chooseWhiteQueenReleaseResponse(n.board,{...liveOptions,history,guardianCapture:guardian}).reply;
  assert.deepEqual(live.from,[14,16]);assert.deepEqual(live.to,[13,15]);
  const policy={...f.policy,actors:f.policy.actors.map(actor=>same(actor.origin,[14,16])?{...actor,enabled:false}:actor)};
  const disabled=chooseWhiteQueenReleaseResponse(n.board,{...f.options(n),history,policy,guardianCapture:guardian}).reply;
  assert.equal(disabled.ok,true);assert.deepEqual(disabled.from,[32,12]);assert.deepEqual(disabled.to,[30,12]);
});
