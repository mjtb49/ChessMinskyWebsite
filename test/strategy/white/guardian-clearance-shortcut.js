import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chooseWhiteQueenRelease,localWhiteMainLineMove,whiteReleaseSafety} from "../../../src/strategy/release/white-queen-release.js";
import {chooseWhiteQueenReleaseResponse} from "../../../src/strategy/release/white-queen-release-response.js";
import {createJzGuardianClearanceFixture} from "../../../tools/diagnostics/analyze-jz-guardian-clearance.js";
import {compileAuditWhitePolicy} from "../../../src/analysis/search/black-deviation-audit.js";
import {chooseWhiteCapture,authoredGateBishopGroups} from "../../../src/strategy/white/white-strategy.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "../../../src/analysis/components/release-invariants.js";
import {compileBlackComponentBoundary,checkBlackComponentBoundary} from "../../../src/analysis/components/black-component-boundary.js";
import {compileGateBishopEntranceGeometry,checkBlackPieceEntrances} from "../../../src/strategy/white/gate-bishop-entrance.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {boardMove,finiteBlackReplies,finiteMoves} from "../../../src/chess/finite-review-board.js";
import {verifyReleaseTail} from "../../../src/analysis/search/release-tail-search.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
const quiet={from:[28,18],to:[33,13],piece:"bishopsB"};
const back={from:[33,13],to:[28,18],piece:"bishopsB"};
const move=({from,to,piece,captured})=>({from,to,piece,captured:captured??null});
const bishop={from:[52,41],to:[53,42],piece:"bishopsW",captured:null};
const queen={from:[51,40],to:[52,41],piece:"queensW",captured:null};

for(const phaseId of ["release-20","release-20-critical-both-absent"]){
  test(`${phaseId}: an actual guardian vacancy admits a shorter original-queen release`,()=>{
    const f=createJzGuardianClearanceFixture(templates,{phaseId}),node=f.black(f.root,quiet),before=[...node.board];
    assert.equal(node.continuation.sequence.length-node.continuation.cursor,3);
    const reply=f.select(node);
    assert.deepEqual(move(reply),bishop);assert.deepEqual(reply.release.sequence,[bishop,queen]);
    assert.equal(reply.release.cursor,1);assert.equal(reply.release.opening.kind,"guardian-clearance");
    assert.deepEqual([...node.board],before,"Planning must leave the actual position unchanged.");
    const first=f.white(node,reply);assert.equal(first.endpoint,false);
    const afterBlack=f.black(first.node,back);assert.deepEqual(f.violations(afterBlack),[]);
    const endpoint=f.select(afterBlack);assert.deepEqual(move(endpoint),queen);
    assert.equal(f.white(afterBlack,endpoint).endpoint,true);
  });

  test(`${phaseId}: the newly unblocked Black pawn retains the prescribed rook recapture`,()=>{
    const f=createJzGuardianClearanceFixture(templates,{phaseId});
    const node=f.black(f.root,{from:[53,43],to:[53,42],piece:"pawnsB"}),reply=f.select(node);
    assert.deepEqual(move(reply),{from:[53,41],to:[53,42],piece:"rooksW",captured:"pawnsB"});
    const first=f.white(node,reply),afterBlack=f.black(first.node,quiet),endpoint=f.select(afterBlack);
    assert.deepEqual(move(endpoint),{from:[52,40],to:[53,41],piece:"queensW",captured:null});
    assert.equal(f.white(afterBlack,endpoint).endpoint,true);
  });
}

test("the shortcut preserves an already equally short continuation",()=>{
  const f=createJzGuardianClearanceFixture(templates),node=f.black(f.root,quiet);
  const continuation={...node.continuation,sequence:[bishop,queen],cursor:0,endpoint:queen,
    opening:{kind:"existing-two-move-candidate",from:bishop.from,to:bishop.to}};
  const reply=chooseWhiteQueenRelease(node.board,{...f.options(node),continuation});
  assert.deepEqual(move(reply),bishop);assert.equal(reply.release.opening.kind,"existing-two-move-candidate");
});

test("a replacement on the original guardian square cannot inherit its identity",()=>{
  const f=createJzGuardianClearanceFixture(templates),node=f.black(f.root,quiet);
  // Deliberately synthetic identity history: the board geometry is identical,
  // but this bishop is a replacement rather than the original wall guardian.
  const history=[...node.history,{from:null,to:bishop.from,piece:bishop.piece,captured:null,deploy:true}];
  const reply=chooseWhiteQueenRelease(node.board,{...f.options(node),history});
  assert.notDeepEqual(reply.from,bishop.from);
});

test("the two-move shortcut respects a one-White-move planning limit",()=>{
  const f=createJzGuardianClearanceFixture(templates),node=f.black(f.root,quiet);
  const reply=chooseWhiteQueenRelease(node.board,{...f.options(node),limits:{maxNodes:64,maxWhiteMoves:1}});
  assert.notDeepEqual(reply.from,bishop.from);
});

for(const side of ["r","l"])for(const programmed of [false,true])test(
  `Entrance-${side.toUpperCase()} ${programmed?"programmed file clearance":"historical guardian shortcut"}: all local Black replies reach a checked leaf`,()=>{
  const template=templates.find(t=>t.source===`transitions/transition_entrance_${side}.txt`),origin=[22,11],same=(a,b)=>a?.join()===b?.join();
  const original=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  const baseline=compileReleaseInvariants(template,{initialBoard:original,gateBishopGroups:authoredGateBishopGroups(template.source)});
  const initial=new Map(original);initial.delete("22,15");initial.set("20,13","bishopsB");initial.set(origin.join(),"queensW");
  const policy=compileAuditWhitePolicy(template,initial,null,{stateQueenOrigin:origin}),actorLocations=releaseInvariantActorLocations(initial,{baseline});
  const boundary=compileBlackComponentBoundary(template,{board:initial,originalActors:baseline.actors,actorLocations});
  const regions=deviationRegions(template),geometry=compileGateBishopEntranceGeometry({regions}),bounds={minX:0,minY:0,maxX:template.width-1,maxY:template.height-1};
  const options=node=>({template,policy,baseline,actorLocations,regions,stateQueen:node.queen,stateQueenOrigin:origin,history:node.history,
    continuation:node.continuation,mainLineMove:localWhiteMainLineMove(template,node.queen,node.board),limits:{maxNodes:64,maxWhiteMoves:128}});
  const select=node=>{
    const last=node.history.at(-1),capture=last?.side==="B"?chooseWhiteCapture(node.board,last,policy,{history:node.history,excludedOrigins:[origin]}):null;
    if(capture?.ok&&(capture.authoredCaptureException||capture.piece==="queensW"||capture.captured==="kingsB"))return capture;
    const current={...options(node),...(capture?.ok?{guardianCapture:capture}:{})};
    return programmed?chooseWhiteQueenReleaseResponse(node.board,current).reply:chooseWhiteQueenRelease(node.board,current);
  };
  const apply=(node,move,side)=>{
    assert.ok(finiteMoves(move.from,move.piece,node.board,bounds,true).has(move.to.join()),"Every retained move must be legal on its actual board.");
    if(side==="W")assert.equal(checkReleaseMove(node.board,move,options(node)).ok,true);
    const applied=boardMove(node.board,move.from,move.to),endpoint=side==="W"&&move.piece==="queensW"&&!same(move.from,node.queen);
    const next={board:applied.board,history:[...node.history,{...applied.move,side}],queen:same(move.from,node.queen)?move.to:node.queen,continuation:move.release??node.continuation};
    assert.deepEqual(checkReleaseInvariants(next.board,options(next)).violations,[]);
    assert.deepEqual(checkBlackPieceEntrances(next.board,{baseline:boundary,geometry,history:next.history}).violations,[]);
    assert.deepEqual(checkBlackComponentBoundary(next.board,{baseline:boundary,history:next.history}).violations,[]);
    if(side==="W")assert.equal(whiteReleaseSafety(next.board,{...options(next),stateQueen:endpoint?null:next.queen}).ok,true);
    return {node:next,endpoint};
  };
  const route=[[[22,11],[22,35]],[[20,13],[21,14]],[[22,35],[12,25]],[[21,14],[22,15]],[[12,25],[10,25]],
    [[22,15],[15,22]],[[12,24],[12,25]],[[15,22],[14,21]],[[10,25],[8,25]],[[14,21],[15,22]]];
  let root={board:initial,history:[],queen:origin,continuation:null};
  for(const[index,[from,to]]of (programmed?route.slice(0,8):route).entries()){
    const side=index%2?"B":"W",reply=side==="W"?select(root):{from,to,piece:root.board.get(from.join())};
    assert.deepEqual(reply.from,from);assert.deepEqual(reply.to,to);root=apply(root,reply,side).node;
  }
  const shortcut=select(root);
  if(programmed){assert.deepEqual(shortcut.from,[10,25]);assert.deepEqual(shortcut.to,[11,25]);}
  else assert.deepEqual(shortcut.release.sequence,[{from:[11,23],to:[12,24],piece:"bishopsW",captured:null},{from:[10,22],to:[11,23],piece:"queensW",captured:null}]);
  root=apply(root,shortcut,"W").node;
  const specialReplies=new Set(),unresolved=[];
  const result=verifyReleaseTail(root,{maxBlackTurns:programmed?4:2,maxEdges:256,moves:node=>finiteBlackReplies(node.board,bounds),advance:(node,move)=>{
    const afterBlack=apply(node,move,"B").node,reply=select(afterBlack);assert.equal(reply.ok,true);
    if(reply.authoredCaptureException)specialReplies.add("transition-entrance-recapture");
    if(reply.release?.bishopDetour)specialReplies.add("unguarded-bishop-capture");
    const response=apply(afterBlack,reply,"W");return {kind:response.endpoint?"endpoint":"continue",node:response.node};
  },onLeaf:outcome=>{if(outcome.kind==="unresolved")unresolved.push(outcome);}});
  assert.equal(result.rootRepliesTested,programmed?5:13);assert.equal(result.endpoints,programmed?13:11);assert.equal(result.failures,0);assert.equal(result.pending,0);
  // Capturing the only mobile local Black bishop leaves no next Black move.
  // An isolated fixture cannot manufacture that tempo or claim an endpoint.
  assert.equal(result.closed,false);assert.equal(result.unresolved,programmed?4:2);
  assert.ok(unresolved.every(outcome=>outcome.reason==="no-black-moves"&&finiteBlackReplies(outcome.node.board,bounds).length===0));
  if(!programmed)assert.deepEqual([...specialReplies].sort(),["transition-entrance-recapture","unguarded-bishop-capture"]);
});
