import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {boardMove,finiteMoves} from "../../../src/chess/finite-review-board.js";
import {compileAuditWhitePolicy} from "../../../src/analysis/search/black-deviation-audit.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {authoredGateBishopGroups} from "../../../src/strategy/white/white-strategy.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "../../../src/analysis/components/release-invariants.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from "../../../src/analysis/components/black-component-confinement.js";
import {chooseWhiteQueenRelease,localWhiteMainLineMove,whiteReleaseSafety} from "../../../src/strategy/release/white-queen-release.js";
import {whiteQueenReleaseArrangements,compileWhiteQueenReleaseAudit} from "../../../src/analysis/search/white-queen-release-audit.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url))),inventory=whiteQueenReleaseArrangements(templates);
const sources=["transitions/diagonal_turn_r.txt","transitions/diagonal_merger_r.txt"];
const same=(a,b)=>a?.join()===b?.join();
const prefix=[[[15,15],[29,15]],[[17,13],[18,14]],[[29,15],[24,10]],[[18,14],[17,13]]];

function fixture(source,plies=4){
  const template=templates.find(t=>t.source===source),phase=inventory.get(source).find(a=>a.id==="release-1");
  const initial=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  for(const [at,piece]of phase.setup)if(piece)initial.set(at,piece);else initial.delete(at);
  const baseline=compileReleaseInvariants(template,{gateBishopGroups:authoredGateBishopGroups(source)});
  const actorLocations=releaseInvariantActorLocations(initial,{baseline}),regions=deviationRegions(template);
  const policy=compileAuditWhitePolicy(template,initial,null,phase),confinement=compileBlackComponentConfinement(template,{board:initial,regions,originalActors:baseline.actors,actorLocations});
  const options=n=>({template,baseline,actorLocations,regions,policy,history:n.history,stateQueen:n.queen,stateQueenOrigin:phase.stateQueenOrigin,
    continuation:n.continuation,mainLineMove:localWhiteMainLineMove(template,n.queen,n.board),limits:{maxNodes:64,maxWhiteMoves:128}});
  const apply=(n,move,side)=>{
    assert.ok(finiteMoves(move.from,move.piece,n.board,regions.bounds,true).has(move.to.join()));
    if(side==="W")assert.equal(checkReleaseMove(n.board,move,options(n)).ok,true);
    const next=boardMove(n.board,move.from,move.to),node={board:next.board,history:[...n.history,{...next.move,side}],
      queen:same(move.from,n.queen)?move.to:n.queen,continuation:move.release??n.continuation};
    assert.deepEqual(checkReleaseInvariants(node.board,options(node)).violations,[]);
    assert.deepEqual(checkBlackComponentConfinement(node.board,{baseline:confinement,history:node.history,allowPendingPawnCapture:side==="B"}).violations,[]);
    return node;
  };
  let node={board:initial,queen:phase.stateQueenOrigin,history:[],continuation:null};
  for(const [index,[from,to]]of prefix.slice(0,plies).entries()){
    const side=index%2?"B":"W",move=side==="W"?chooseWhiteQueenRelease(node.board,options(node)):{from,to,piece:node.board.get(from.join())};
    assert.deepEqual(move.from,from);assert.deepEqual(move.to,to);node=apply(node,move,side);
  }
  return {template,phase,options,apply,node};
}

for(const source of sources)test(`${source}: prefer the safe incoming sidestep and validate its complete suffix`,()=>{
  const f=fixture(source),n=f.node,prior=structuredClone(n.continuation),reply=chooseWhiteQueenRelease(n.board,f.options(n));
  assert.equal(reply.ok,true);assert.deepEqual(reply.from,[24,10]);assert.deepEqual(reply.to,[26,12]);
  assert.equal(reply.release.diagonalSidestep,true);assert.deepEqual(n.continuation,prior,"The supplied candidate is not mutated");
  let current=n;
  for(const move of reply.release.sequence.slice(reply.release.cursor-1)){
    const endpoint=move.piece==="queensW"&&!same(move.from,current.queen);current=f.apply(current,move,"W");
    assert.deepEqual(whiteReleaseSafety(current.board,{...f.options(current),stateQueen:endpoint?null:current.queen}).violations,[]);
  }
  assert.deepEqual(current.history.at(-1).from,[23,6]);assert.deepEqual(current.history.at(-1).to,[24,7]);
});

test("the narrow preference preserves nonqualifying moves and falls back when the destination or suffix is invalid",()=>{
  const initial=fixture(sources[0],0),first=chooseWhiteQueenRelease(initial.node.board,initial.options(initial.node));
  assert.deepEqual(first.from,[15,15]);assert.deepEqual(first.to,[29,15]);assert.equal(first.release?.diagonalSidestep,undefined);
  const capture=fixture(sources[0],2),second=chooseWhiteQueenRelease(capture.node.board,capture.options(capture.node));
  assert.deepEqual(second.from,[29,15]);assert.deepEqual(second.to,[24,10]);assert.equal(second.release?.diagonalSidestep,undefined);
  const f=fixture(sources[0]),blocked=new Map(f.node.board);blocked.set("26,12","pawnsW");
  const fallback=chooseWhiteQueenRelease(blocked,f.options({...f.node,board:blocked}));
  assert.equal(fallback.ok,true);assert.deepEqual(fallback.to,[22,12]);assert.equal(fallback.release.diagonalSidestep,undefined);
  const broken=structuredClone(f.node.continuation);broken.sequence.at(-1).from=[0,0];broken.endpoint.from=[0,0];
  const unvalidated=chooseWhiteQueenRelease(f.node.board,f.options({...f.node,continuation:broken}));
  assert.equal(unvalidated.ok,true);assert.deepEqual(unvalidated.to,[22,12]);assert.equal(unvalidated.release.diagonalSidestep,undefined);
});

test("real unrelated gate and INC releases retain their original capture and sidestep",()=>{
  for(const [source,from,to,sidestep]of [["state_blocks/gate_bottom_to_top.txt",[22,17],[19,14],[20,14]],
    ["state_caps/inc_state_top.txt",[110,40],[107,37],[108,37]]]){
    const template=templates.find(t=>t.source===source),phase=inventory.get(source)[0],board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
    for(const [at,piece]of phase.setup)if(piece)board.set(at,piece);else board.delete(at);
    const reply=chooseWhiteQueenRelease(board,{template,stateQueen:phase.stateQueenOrigin,stateQueenOrigin:phase.stateQueenOrigin,
      policy:compileAuditWhitePolicy(template,board,null,phase),mainLineMove:localWhiteMainLineMove(template,phase.stateQueenOrigin,board),limits:{maxNodes:64,maxWhiteMoves:128}});
    assert.deepEqual(reply.from,from);assert.deepEqual(reply.to,to);assert.deepEqual(reply.release.sequence[1].to,sidestep);
    assert.equal(reply.release.diagonalSidestep,undefined);
  }
});

for(const source of sources)for(const phase of ["release-1","release-2"])test(`${source}/${phase}: every finite Black continuation and pass closes without a planning stop`,()=>{
  const report=compileWhiteQueenReleaseAudit(templates,{sourceFilter:source,arrangementFilter:phase,isolateInteriors:true,allowBlackPass:true,
    maxNodes:8192,maxEdges:8192,maxPlies:128,maxPlanNodes:64,stopAfterCounterexample:true,searchOrder:"balanced"},()=>{},
    {chooseResponse:chooseWhiteQueenRelease});
  const row=report.templates[0],c=row.coverage;
  assert.equal(c.failures,0);assert.equal(c.pendingPositions,0);assert.equal(c.inconclusive,0);
  assert.equal(c.unresolvedByKind["release-planning-limit"]??0,0);assert.ok(c.abstractBlackPasses>0&&c.endpoints>0);
  assert.deepEqual(c.unresolvedByKind,phase==="release-1"?{"component-context-required":1}:{});
  assert.equal(c.searchComplete,phase==="release-2","Missing adjoining geometry remains an explicit obligation");
});
