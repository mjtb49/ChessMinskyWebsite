import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {boardMove,finiteMoves} from "../../../src/chess/finite-review-board.js";
import {compileAuditWhitePolicy} from "../../../src/analysis/search/black-deviation-audit.js";
import {authoredGateBishopGroups,chooseWhiteCapture,WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {chooseWhiteQueenReleaseResponse} from "../../../src/strategy/release/white-queen-release-response.js";
import {WHITE_QUEEN_RELEASE_VERSION,localWhiteMainLineMove,chooseWhiteQueenRelease} from "../../../src/strategy/release/white-queen-release.js";
import {blackDefendersAfterWhiteCapture,compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "../../../src/analysis/components/release-invariants.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from "../../../src/analysis/components/black-component-confinement.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {scopedBlackReplies} from "../../../src/analysis/components/interior-analysis.js";
import {auditWhiteQueenRelease,whiteQueenReleaseArrangements} from "../../../src/analysis/search/white-queen-release-audit.js";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
const original=templates.find(template=>template.source==="state_blocks/jz.txt");
const originalPhases=whiteQueenReleaseArrangements(templates).get(original.source);
const origin=[48,55],key=point=>point.join(",");
// In this conditional position the state queen and the wall bishop can both
// recapture on (59,48). The ordinary authored route instead turns on (55,49).
const twoCapturers=[[[48,55],[54,49]],[[62,55],[57,50]],[[54,49],[57,46]],[[57,50],[59,48]]];
const mutualBishopLine=[[[48,55],[54,49]],[[62,55],[57,50]],[[54,49],[55,49]],[[40,55],[50,45]],
  [[55,49],[55,43]],[[50,45],[56,51]],[[55,43],[56,44]],[[57,50],[59,48]]];
function fixture(edits=[],line=twoCapturers){
  const pieces=new Map(original.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  for(const [at,piece]of edits)if(piece===null)pieces.delete(at);else pieces.set(at,piece);
  const template={...original,pieces:[...pieces].map(([at,piece])=>[...at.split(",").map(Number),piece])},initial=new Map(pieces);initial.set(key(origin),"queensW");
  const policy=compileAuditWhitePolicy(template,initial,null,{stateQueenOrigin:origin});
  const baseline=compileReleaseInvariants(template,{gateBishopGroups:authoredGateBishopGroups(template.source)});
  const actorLocations=releaseInvariantActorLocations(initial,{baseline}),regions=deviationRegions(template);
  const options=node=>({template,policy,baseline,actorLocations,regions,history:node.history,stateQueen:node.queen,stateQueenOrigin:origin,
    continuation:node.continuation,mainLineMove:localWhiteMainLineMove(template,node.queen,node.board),limits:{maxNodes:64,maxWhiteMoves:128}});
  const choose=node=>{let guardian=node.history.length?chooseWhiteCapture(node.board,node.history.at(-1),policy,{history:node.history,excludedOrigins:[origin]}):{ok:false};
    if(!guardian.ok||node.continuation?.version===WHITE_QUEEN_RELEASE_VERSION&&guardian.piece!=="queensW"&&!guardian.authoredCaptureException&&guardian.captured!=="kingsB")
      return chooseWhiteQueenReleaseResponse(node.board,{...options(node),...(guardian.ok?{guardianCapture:guardian}:{})}).reply;
    return guardian;};
  const apply=(node,move,side)=>{const next=boardMove(node.board,move.from,move.to);return{board:next.board,history:[...node.history,{...next.move,side}],
    queen:key(move.from)===key(node.queen)?move.to:node.queen,continuation:move.release??node.continuation};};
  let node={board:initial,history:[],queen:origin,continuation:null};
  for(const [index,[from,to]]of line.entries()){
    const move=index===0?choose(node):{from,to};assert.deepEqual(move.from,from);assert.deepEqual(move.to,to);
    assert.ok(finiteMoves(from,node.board.get(key(from)),node.board,regions.bounds,true).has(key(to)));
    node=apply(node,move,index%2?"B":"W");
  }
  const guardian=chooseWhiteCapture(node.board,node.history.at(-1),policy,{history:node.history,excludedOrigins:[origin]});
  return{template,initial,policy,baseline,actorLocations,regions,options,choose,apply,node,guardian};
}

test("JZ keeps the prescribed bishop recapture that blocks the critical pawn and frees a wall queen",()=>{
  const f=fixture(),reply=f.choose(f.node);assert.equal(reply.guardianBishopRecapture,true);
  assert.equal(reply.piece,"bishopsW");assert.deepEqual(reply.from,[60,47]);assert.deepEqual(reply.to,[59,48]);assert.deepEqual(reply.actorOrigin,[60,47]);
  const after=f.apply(f.node,reply,"W");assert.equal(after.board.get("59,48"),"bishopsW");assert.equal(after.board.has("60,47"),false);
  assert.equal(finiteMoves([59,49],"pawnsB",after.board,f.regions.bounds).has("59,48"),false);
});

test("the earlier state-queen detour really lets a Black pawn wake the original immobile bishop",()=>{
  const f=fixture();let node=f.node;
  const moves=[[[57,46],[59,48],"W"],[[40,55],[45,50],"B"],[[59,48],[57,46],"W"],[[59,49],[59,48],"B"]];
  for(const [index,[from,to,side]]of moves.entries()){
    assert.ok(finiteMoves(from,node.board.get(key(from)),node.board,f.regions.bounds,true).has(key(to)));
    node=f.apply(node,{from,to},side);const check=checkReleaseInvariants(node.board,{baseline:f.baseline,actorLocations:f.actorLocations,history:node.history});
    if(index<3)assert.equal(check.ok,true);
    else assert.ok(check.violations.some(violation=>violation.kind==="initially-immobile-black-piece-mobile"
      &&key(violation.origin)==="60,50"&&violation.destinations.some(to=>key(to)==="59,49")));
  }
});

test("every full-board Black reply after the actual JZ guardian choice reaches a checked queen endpoint",()=>{
  const f=fixture(),root=f.apply(f.node,f.choose(f.node),"W");
  const confinement=compileBlackComponentConfinement(f.template,{board:f.initial,regions:f.regions,originalActors:f.baseline.actors,actorLocations:f.actorLocations});
  const fullCheck=(node,blackToMove)=>{
    assert.equal(checkReleaseInvariants(node.board,{baseline:f.baseline,actorLocations:f.actorLocations,history:node.history,allowPendingKingCapture:!blackToMove}).ok,true);
    assert.equal(checkBlackComponentConfinement(node.board,{baseline:confinement,history:node.history,blackToMove,allowPendingPawnCapture:!blackToMove}).ok,true);
  };
  fullCheck(root,true);const replies=scopedBlackReplies(root.board,f.regions.bounds,{history:root.history,allowBlackPass:true});
  assert.equal(replies.length,60);assert.equal(replies.filter(move=>move.pass).length,1);
  for(const black of replies){const node=black.pass?{...root,history:[...root.history,black]}:f.apply(root,black,"B");fullCheck(node,false);
    const white=f.choose(node);assert.equal(white.ok,true,white.reason);assert.equal(white.piece,"queensW");assert.notDeepEqual(white.from,node.queen);
    assert.equal(checkReleaseMove(node.board,white,{baseline:f.baseline,actorLocations:f.actorLocations,history:node.history}).ok,true);
    assert.ok(finiteMoves(white.from,white.piece,node.board,f.regions.bounds,true).has(key(white.to)));fullCheck(f.apply(node,white,"W"),true);
  }
});

test("the pawn-taking bishop must be the actual target of an enabled original guardian",()=>{
  const f=fixture(),base=f.options(f.node),choose=changes=>chooseWhiteQueenReleaseResponse(f.node.board,{...base,guardianCapture:f.guardian,...changes}).reply;
  assert.deepEqual(f.choose({...f.node,continuation:null}).from,[60,47]);
  assert.deepEqual(choose({continuation:null}).from,[60,47]);
  assert.notEqual(choose({guardianCapture:{...f.guardian,to:[58,49]}}).guardianBishopRecapture,true);
  const disabled={...f.policy,actors:f.policy.actors.map(actor=>key(actor.origin)==="60,47"?{...actor,enabled:false}:actor)};
  assert.notEqual(choose({policy:disabled}).guardianBishopRecapture,true);
  const verified=choose({guardianCapture:{...f.guardian,actorOrigin:[1,1]}});assert.deepEqual(verified.actorOrigin,[60,47]);
});

test("the immediate wall recapture still takes priority when no queen is liberated",()=>{
  const f=fixture(),board=new Map(f.node.board);board.set("60,46","pawnsW");board.set("61,46","pawnsW");
  const reply=chooseWhiteQueenReleaseResponse(board,{...f.options({...f.node,board}),guardianCapture:f.guardian}).reply;
  assert.equal(reply.guardianBishopRecapture,true);assert.deepEqual(reply.from,[60,47]);assert.deepEqual(reply.to,[59,48]);
});

test("a guardian shortcut that exposes an original immobile actor on Black's next move is rejected",()=>{
  const f=fixture([["60,48","pawnsB"],["61,49","bishopsB"],["62,48","pawnsB"],["62,50","pawnsB"]]);
  assert.equal(f.guardian.ok,false);
  const after=f.apply(f.node,{from:[60,47],to:[59,48]},"W"),pushed=f.apply(after,{from:[60,48],to:[60,47]},"B");
  assert.ok(checkReleaseInvariants(pushed.board,{baseline:f.baseline,actorLocations:f.actorLocations,history:pushed.history}).violations
    .some(violation=>violation.kind==="initially-immobile-black-piece-mobile"&&key(violation.origin)==="61,49"));
  assert.notEqual(f.choose(f.node).guardianBishopRecapture,true);
});

test("a second original guardian recaptures when the first would let a pawn release a trapped bishop",()=>{
  // The extra Black pawns hold the bishop on (57,47). Only the White pawn on
  // (58,47) stops the Black pawn above it from vacating that bishop's diagonal.
  const edits=[["58,47","pawnsW"],["57,47","bishopsB"],["59,45",null],["59,47",null],
    ...["56,45","56,46","56,47","56,48","58,45","58,46","58,48"].map(at=>[at,"pawnsB"])];
  const f=fixture(edits,mutualBishopLine),target=[59,48],first={from:[58,47],to:target,piece:"pawnsW",captured:"bishopsB"};
  assert.ok(f.policy.actors.some(a=>a.enabled&&key(a.origin)==="58,47"));
  assert.equal(f.policy.staticCaptureSquares[key(target)],undefined);
  assert.ok(finiteMoves(first.from,first.piece,f.node.board,f.regions.bounds).has(key(target)));
  assert.ok(checkReleaseMove(f.node.board,first,f.options(f.node)).ok);
  const unsafe=f.apply(f.node,first,"W"),push={from:[58,48],to:[58,47]};
  assert.ok(finiteMoves(push.from,"pawnsB",unsafe.board,f.regions.bounds).has(key(push.to)));
  const after=f.apply(unsafe,push,"B");
  assert.ok(checkReleaseInvariants(after.board,f.options(after)).violations.some(v=>
    v.kind==="initially-immobile-black-piece-mobile"&&key(v.origin)==="57,47"));
  assert.deepEqual(f.guardian.from,[60,47],"ordinary guardian selection tries the next eligible original actor");
  const chosen=f.choose(f.node);assert.deepEqual(chosen.from,[60,47]);assert.deepEqual(chosen.to,target);
  assert.deepEqual(chosen.actorOrigin,[60,47]);assert.equal(chosen.captured,"bishopsB");
  const safe=f.apply(f.node,chosen,"W");assert.equal(safe.board.get("58,47"),"pawnsW");
  assert.equal(finiteMoves(push.from,"pawnsB",safe.board,f.regions.bounds).has(key(push.to)),false);
});

for(const phaseId of ["release-4","release-4-critical-both-absent"]){
  test(`JZ ${phaseId} immediately recaptures a mutually guarded gate bishop and liberates its wall queens`,async()=>{
    const phase=originalPhases.find(p=>p.id===phaseId);
    const regions=deviationRegions(original,originalPhases.map(p=>p.stateQueenOrigin)),world=([x,y])=>[x+100,y+200];
    const store=new PositionStore({bounds:{minX:95,minY:195,maxX:200,maxY:300},chunkSize:512,
      maxComponentWidth:original.width,maxComponentHeight:original.height,chunks:{"0,0":{file:"memory"}},lines:[],states:[],
      markers:{whiteQueenStart:world(origin),registerQueens:[]},kings:{white:[],black:[]}},[original],"",{"0,0":[[0,0,100,200]]});
    const game=new SparseGame(store),strategy=new WhiteStrategy(store),initial=new Map(original.pieces.map(([x,y,p])=>[[x,y].join(),p]));
    for(const [square,piece] of phase.setup){
      const at=world(square.split(",").map(Number)).join();
      if(piece){initial.set(square,piece);game.dynamic.set(at,piece);}else{initial.delete(square);game.removed.add(at);}
    }
    // The viewer represents the audit's initial White turn by a distant Black tempo.
    game.dynamic.set("1000,1100","knightsB");game.turn="B";
    assert.ok((await game.move([1000,1100],[1001,1102])).ok);
    const black=mutualBishopLine.filter((_,i)=>i%2===1);
    const white=[...mutualBishopLine.filter((_,i)=>i%2===0).map(([,to])=>to),[59,48]],history=[];
    let position=initial,beforeCapture;
    function record(from,to,side){
      const next=boardMove(position,from,to);position=next.board;history.push({...next.move,side});
    }
    for(let i=0;i<white.length;i++){
      if(i){const [from,to]=black[i-1];assert.ok((await game.move(world(from),world(to))).ok);record(from,to,"B");}
      const reply=await strategy.propose(game);assert.ok(reply.ok,reply.reason);assert.deepEqual(reply.to,world(white[i]));
      if(i<4)assert.equal(reply.piece,"queensW");
      if(i===4){
        beforeCapture=position;assert.equal(initial.get("60,47"),"bishopsW");assert.deepEqual(reply.from,world([60,47]));
        assert.equal(reply.piece,"bishopsW");assert.equal(reply.captured,"bishopsB");
        assert.deepEqual(blackDefendersAfterWhiteCapture(position,{from:[60,47],to:[59,48],piece:"bishopsW"}).map(d=>d.from),[[56,51]]);
        assert.deepEqual(history.at(-1),{from:[57,50],to:[59,48],piece:"bishopsB",captured:"pawnsW",side:"B"});
      }
      assert.ok((await strategy.play(game,reply)).ok);record([reply.from[0]-100,reply.from[1]-200],white[i],"W");
    }
    const recapture=history.at(-1);
    for(const queen of [[60,46],[61,46]]){
      assert.equal(initial.get(key(queen)),"queensW");
      assert.equal(finiteMoves(queen,"queensW",beforeCapture,regions.bounds).size,0);
      assert.ok(finiteMoves(queen,"queensW",position,regions.bounds).has(key(recapture.from)));
    }
    assert.equal(finiteMoves([59,49],"pawnsB",position,regions.bounds).has("59,48"),false);
    const baseline=compileReleaseInvariants(original,{gateBishopGroups:authoredGateBishopGroups(original.source)});
    const actorLocations=releaseInvariantActorLocations(initial,{baseline});
    const confinement=compileBlackComponentConfinement(original,{board:initial,regions,originalActors:baseline.actors,actorLocations});
    function safe(board,history,blackToMove){
      assert.ok(checkReleaseInvariants(board,{baseline,actorLocations,history}).ok);
      assert.ok(checkBlackComponentConfinement(board,{baseline:confinement,history,blackToMove,allowPendingPawnCapture:!blackToMove}).ok);
    }
    safe(position,history,true);
    const replies=scopedBlackReplies(position,regions.bounds,{history,allowBlackPass:true,registerQueens:false});
    assert.equal(replies.length,56);assert.equal(replies.filter(m=>m.pass).length,1);
    assert.ok(replies.some(m=>key(m.from??[])==="56,51"&&key(m.to)==="59,48"));
    for(const reply of replies){
      const after=reply.pass?position:boardMove(position,reply.from,reply.to).board;
      safe(after,[...history,reply],false);
    }
    // Select this physical history through the real release audit. Other Black
    // choices stop at the next planner call to keep this a conditional test.
    let auditReached=false;
    const matches=(move,expected)=>expected&&move.piece===expected.piece&&key(move.from??[])===key(expected.from)&&key(move.to??[])===key(expected.to);
    auditWhiteQueenRelease(original,[phase],{isolateInteriors:true,arrangementFilter:phaseId,
      maxNodes:512,maxEdges:1024,maxPlies:10,maxPlanNodes:64,planningRetryLevels:[]},{regions,chooseResponse:(board,options)=>{
        if(!options.history.every((move,i)=>matches(move,history[i])))return {ok:false,status:"unsupported",reason:"Different Black reply."};
        const reply=chooseWhiteQueenRelease(board,options);
        if(options.history.length===8){assert.ok(matches(reply,recapture));auditReached=true;}
        return reply;
      }});
    assert.ok(auditReached,"the audit followed all eight physical plies before the same ninth-ply recapture");
  });
}
