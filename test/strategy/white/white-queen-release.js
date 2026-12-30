import {chooseWhiteQueenReleaseResponse} from "../../../src/strategy/release/white-queen-release-response.js";
import {committedJzRoutes,jzDualGateProgress,jzGuardianLiberations} from "../../../src/strategy/release/jz-dual-gate.js";
import {whiteQueenReleaseArrangements} from "../../../src/analysis/search/white-queen-release-audit.js";
import {localAuditSetup} from "../../../src/analysis/components/interior-analysis.js";
import {compileComponentWhitePolicy} from "../../../src/strategy/white/component-white-policy.js";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chooseWhiteQueenRelease,chooseNewlyFreedWhiteQueen,listWhiteReleaseCandidates,localWhiteMainLineMove,localWhiteMainLineChoices,localWhiteExitContext,legalWhiteReleaseMove,whiteReleaseSafety} from "../../../src/strategy/release/white-queen-release.js";
import {boardMove,finiteMoves,finiteBlackReplies} from "../../../src/chess/finite-review-board.js";
import {compileWhiteCapturePolicy,chooseWhiteCapture,authoredGateBishopGroups,WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {compileReleaseInvariants,checkReleaseInvariants,checkReleaseMove,releaseInvariantActorLocations} from "../../../src/analysis/components/release-invariants.js";
import {whiteReleaseInteriorTargets} from "../../../src/strategy/release/release-interior-targets.js";
import {gateGuardObligations} from "../../../src/analysis/components/black-deviation-obligations.js";
import {horizontalDeviationContexts} from "../../../src/analysis/search/black-deviation-audit.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
const same=(a,b)=>a&&b&&a.join()===b.join();
const programmed=(board,options)=>chooseWhiteQueenReleaseResponse(board,options).reply;
function fixture(source,queen){
  const template=templates.find(t=>t.source===source),board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  if(queen){assert.ok(!board.has(queen.join())||board.get(queen.join())==="queensW");board.set(queen.join(),"queensW");}
  return {template,board,stateQueen:queen,history:[],limits:{maxNodes:64,maxWhiteMoves:20}};
}

test("JZ takes the direct file to the author's blockade pawn and clears it before moving a wall queen",()=>{
  const f=fixture("state_blocks/jz.txt",[48,55]),reply=chooseWhiteQueenRelease(f.board,f);
  assert.equal(reply.ok,true,reply.reason);
  const sequence=reply.release.sequence;
  assert.deepEqual(sequence.slice(0,5).map(move=>[move.piece,move.to,move.captured]),[
    ["queensW",[54,49],"pawnsB"],["queensW",[55,49],null],["queensW",[55,43],"pawnsB"],
    ["queensW",[56,44],null],["pawnsW",[55,43],null]]);
  assert.equal(sequence[5].from[1],41);
  assert.deepEqual(sequence[5].to,[55,42]);
  assert.equal(sequence.length,7);
  const endpoint=sequence.at(-1);
  const before=sequence.slice(0,-1).reduce((board,move)=>boardMove(board,move.from,move.to).board,f.board);
  assert.equal(endpoint.piece,"queensW");
  assert.ok(finiteMoves(endpoint.from,endpoint.piece,before,{minX:0,minY:0,maxX:f.template.width-1,maxY:f.template.height-1}).has(endpoint.to.join()));
});

test("a second JZ bishop or pawn obstructing a bishop-capture return still leads to the original wall queen",()=>{
  for(const [phase,replies,whiteDestinations] of [
    ["release-3",[[[40,55],[49,46]],[[49,46],[50,45]],[[62,55],[55,48]]],
      [[48,55],[54,49],[50,45],[53,48],[53,49],[55,49],[55,48],[55,43],[56,44],[55,43],[55,42],[54,41]]],
    ["release-3",[[[62,55],[57,50]],[[40,55],[50,45]],[[57,50],[56,51]]],
      [[48,55],[54,49],[50,45],[51,45],[53,47],[53,49],[55,49],[55,43],[56,44],[55,43],[55,42],[54,41]]],
    ["release-3",[[[62,55],[64,53]],[[40,55],[48,47]],[[48,47],[47,48]],[[47,48],[50,45]],
      [[50,45],[55,50]],[[55,50],[56,49]],[[64,53],[62,55]]],
      [[48,55],[54,49],[55,49],[55,43],[56,44],[55,43],[56,49],[56,48],[55,42],[54,41]]],
    ["release-4",[[[39,56],[39,55]],[[63,56],[63,55]],[[62,55],[56,49]],[[40,55],[50,45]],[[50,45],[55,50]]],
      [[54,49],[55,49],[55,43],[56,44],[56,49],[56,48],[55,43],[55,42],[54,41]]],
    ["release-4",[[[62,55],[57,50]],[[40,55],[50,45]],[[50,45],[54,49]],[[54,49],[56,47]],[[57,50],[58,49]]],
      [[54,49],[55,49],[55,43],[56,44],[56,47],[56,48],[55,43],[55,42],[54,41]]],
    ["release-17",[[[39,56],[39,55]],[[50,45],[40,55]],[[39,55],[39,54]]],
      [[34,55],[37,52],[40,55],[39,54],[37,52],[36,52],[37,52],[36,51],[35,50],[36,51],[35,50],[35,49],[35,48]]],
    ["release-3",[[[39,56],[39,55]],[[62,55],[55,48]],[[63,56],[63,55]]],
      [[48,55],[40,55],[48,55],[39,55],[39,54],[37,52],[36,52],[37,52],[36,51],[35,50],[36,51],[35,50],[35,49],[35,48]]],
    ["release-3",[[[39,56],[39,55]],[[63,56],[63,55]],[[39,55],[39,54]],[[63,55],[63,54]]],
      [[48,55],[40,55],[62,55],[40,55],[39,54],[37,52],[36,52],[37,52],[36,51],[35,50],[36,51],[35,50],[35,49],[35,48]]],
  ])checkReleaseLine("state_blocks/jz.txt",phase,replies,whiteDestinations);
});

test("an interposed pawn after a gate-bishop capture and an attacked sidestep keep the original release file",()=>{
  checkReleaseLine("misc/inc_state_middle.txt","release-1",[
    [[145,18],[145,17]],[[150,13],[146,17]],[[145,17],[145,16]],
  ],[[140,17],[143,14],[146,17],[145,16],[142,13],[141,12],[142,13],[141,12],[141,11],[141,10]]);
  checkReleaseLine("state_blocks/jz.txt","release-2",[[[62,66],[58,70]]],
    [[53,65],[48,70],[53,65],[53,64],[53,63],[52,62]]);
  checkReleaseLine("state_caps/inc_state_top.txt","release-10",[
    [[145,26],[145,25]],[[140,21],[144,25]],[[145,25],[145,24]],
  ],[[150,25],[147,22],[144,25],[147,22],[147,21],[147,20],[147,19],[147,18],[146,17]]);
  checkReleaseLine("state_blocks/black_input_gate.txt","release-16",[
    [[18,49],[18,48]],[[15,46],[17,48]],[[18,48],[18,47]],
  ],[[27,48],[22,43],[17,48],[22,43],[22,42],[22,41]]);
});

test("the BLACK input state queen captures a pawn obstructing the traversal to the final gate",()=>{
  checkReleaseLine("state_blocks/black_input_gate.txt","release-18",[
    [[22,34],[22,33]],[[23,33],[27,29]],
  ],[[31,44],[31,33],[22,33],[13,33],[18,28],[16,30],[18,28],[18,27],[18,26],[18,25]]);
  checkReleaseLine("state_blocks/black_input_gate.txt","release-16",[
    [[15,46],[17,48]],[[23,33],[27,29]],[[18,18],[18,17]],[[27,29],[23,33]],[[17,17],[15,15]],
  ],[[27,48],[31,44],[31,33],[13,33],[13,17],[18,17],[23,17],[20,14],[21,14],
    [20,14],[21,13],[22,12],[21,13],[22,12],[22,11],[22,10]]);
});

test("after taking the BLACK Input bishop on (27,33), White takes the intervening pawn and clears file 18",async()=>{
  const source="state_blocks/black_input_gate.txt",origin=[13,63];
  const replies=[[[17,48],[15,46]],[[15,46],[17,48]],[[23,33],[25,31]],
    [[25,31],[26,32]],[[26,32],[27,33]],[[22,34],[22,33]]];
  const destinations=[[13,48],[27,48],[31,44],[31,33],[13,33],[27,33],[22,33],[13,33],
    [18,28],[16,30],[18,28],[18,27],[18,26],[18,25]];
  checkReleaseLine(source,"release-14",replies,destinations,{guardians:true});

  const template=templates.find(t=>t.source===source);
  const manifest={bounds:{minX:0,minY:0,maxX:template.width-1,maxY:template.height-1},chunkSize:512,
    chunks:{"0,0":{file:"memory"}},maxComponentWidth:template.width,maxComponentHeight:template.height,
    lines:[],states:[],kings:{white:[],black:[]},markers:{whiteQueenStart:origin}};
  const store=new PositionStore(manifest,[template],"",{"0,0":[[0,0,0,0]]}),game=new SparseGame(store);
  const strategy=new WhiteStrategy(store);
  game.dynamic.set(origin.join(),"queensW");game.dynamic.set("1000,1000","knightsB");
  assert.ok((await game.move(origin,destinations[0])).ok);
  let knight=[1000,1000];
  for(let i=1;i<destinations.length;i++){
    const to=knight[0]===1000?[1002,1001]:[1000,1000];
    const black=replies[i-1]??[knight,to];
    if(!replies[i-1])knight=to;
    assert.ok((await game.move(...black)).ok);
    const reply=await strategy.propose(game);
    assert.deepEqual(reply.to,destinations[i],reply.reason);
    if(i===5){assert.equal(reply.piece,"queensW");assert.equal(reply.captured,"bishopsB");}
    if(i===6){assert.deepEqual(reply.from,[27,33]);assert.equal(reply.captured,"pawnsB");}
    if(i===destinations.length-1){assert.deepEqual(reply.from,[19,24]);assert.equal(reply.endpoint,true);}
    assert.ok((await strategy.play(game,reply)).ok);
  }
});

test("a wall pawn that already recaptured a gate bishop lets the next pawn advance into its vacated square",()=>{
  checkReleaseLine("state_caps/inc_state_top.txt","release-11",[
    [[140,21],[144,25]],[[144,25],[148,21]],[[145,26],[145,25]],[[145,25],[145,24]],
  ],[[147,22],[150,25],[148,21],[147,22],[147,20],[147,19],[147,18],[146,17]],{guardians:true});
});

function checkReleaseLine(source,phase,replies,whiteDestinations,{guardians=false}={}){
  const template=templates.find(t=>t.source===source);
  const arrangement=whiteQueenReleaseArrangements(templates).get(source).find(a=>a.id===phase);
  const initial=localAuditSetup(template.pieces,arrangement.setup);
  const policy=compileComponentWhitePolicy(template,initial.board,null,arrangement),history=[];
  const baseline=compileReleaseInvariants(template,{initialBoard:initial.originalBoard,gateBishopGroups:authoredGateBishopGroups(source)});
  const actorLocations=releaseInvariantActorLocations(initial.board,{baseline});
  const checkInteriorTargets=whiteReleaseInteriorTargets({template,baseline,actorLocations},initial.board);
  let board=initial.board,queen=arrangement.stateQueenOrigin,continuation=null;
  for(const [i,to] of whiteDestinations.entries()){
    const guardianCapture=guardians?chooseWhiteCapture(board,history.at(-1)??{pass:true},policy,
      {history,baseline,actorLocations,excludedOrigins:[arrangement.stateQueenOrigin]}):null;
    const reply=programmed(board,{template,policy,history,continuation,baseline,actorLocations,checkInteriorTargets,stateQueen:queen,stateQueenOrigin:arrangement.stateQueenOrigin,
      guardianCapture,mainLineMove:localWhiteMainLineMove(template,queen,board)});
    assert.deepEqual(reply.to,to,`${source} ${phase} White turn ${i+1}: ${reply.reason}`);
    if(i===whiteDestinations.length-1){assert.equal(reply.piece,"queensW");assert.notDeepEqual(reply.from,queen);}
    const next=boardMove(board,reply.from,to);board=next.board;history.push({...next.move,side:"W"});
    if(same(reply.from,queen))queen=to;
    continuation=reply.release??continuation;
    if(replies[i]){
      const [from,destination]=replies[i];
      const bounds={minX:0,minY:0,maxX:template.width-1,maxY:template.height-1};
      assert.ok(finiteMoves(from,board.get(from.join()),board,bounds).has(destination.join()),`Illegal Black move ${from} to ${destination}`);
      const black=boardMove(board,from,destination);board=black.board;history.push({...black.move,side:"B"});
    }else history.push({side:"B",pass:true});
  }
}

test("JZ captures its advancing target immediately with the original wall rook and frees the queen behind it",()=>{
  const template=templates.find(t=>t.source==="state_blocks/jz.txt");
  const a=whiteQueenReleaseArrangements(templates).get(template.source).find(a=>a.id==="release-4");
  const initial=localAuditSetup(template.pieces,a.setup),policy=compileComponentWhitePolicy(template,initial.board,null,a);
  const baseline=compileReleaseInvariants(template,{initialBoard:initial.originalBoard,gateBishopGroups:authoredGateBishopGroups(template.source)});
  const actorLocations=releaseInvariantActorLocations(initial.board,{baseline}),checkInteriorTargets=whiteReleaseInteriorTargets({template,baseline,actorLocations},initial.board);
  let board=initial.board,queen=a.stateQueenOrigin,history=[],continuation=null;
  const play=(from,to,side)=>{
    const next=boardMove(board,from,to);board=next.board;history.push({...next.move,side});
    if(next.move.piece==="queensW"&&same(from,queen))queen=to;
  };
  const respond=()=>{
    const guardian=chooseWhiteCapture(board,history.at(-1)??{pass:true},policy,{history,baseline,actorLocations,excludedOrigins:[a.stateQueenOrigin]});
    return programmed(board,{template,history,stateQueen:queen,stateQueenOrigin:a.stateQueenOrigin,policy,baseline,actorLocations,checkInteriorTargets,
      mainLineMove:localWhiteMainLineMove(template,queen,board),continuation,...(guardian.ok?{guardianCapture:guardian}:{})});
  };
  for(const [whiteTo,blackFrom,blackTo] of [
    [[54,49],[40,55],[50,45]], [[50,45],[62,55],[55,48]], [[53,48],[55,48],[57,46]],
    [[53,49],[57,46],[55,44]], [[55,49],[55,44],[56,43]], [[56,43],[55,43],[55,42]],
  ]){
    const reply=respond();assert.deepEqual(reply.to,whiteTo,reply.reason);
    play(reply.from,whiteTo,"W");continuation=reply.release??continuation;
    play(blackFrom,blackTo,"B");
  }
  const afterPush={board,queen,history:[...history],continuation};
  for(const delayed of [false,true]){
    ({board,queen,continuation}=afterPush);history=[...afterPush.history];
    if(delayed){play([55,49],[58,46],"W");history.push({side:"B",pass:true});}
    const take=respond();assert.deepEqual([take.piece,take.from,take.to,take.captured],["rooksW",[55,41],[55,42],"pawnsB"]);
    play(take.from,take.to,"W");continuation=take.release;history.push({side:"B",pass:true});
    const freed=respond();assert.deepEqual([freed.piece,freed.from,freed.to],["queensW",[54,40],[55,41]]);
  }
});

test("a blocked JZ file uses (58,46) and a newly open file shortens a saved long route",()=>{
  const f=fixture("state_blocks/jz.txt",[48,55]);
  f.board.set("55,47","pawnsW");  // Conditional blocker on the shortcut, outside both diagonal legs.
  const choice=chooseWhiteQueenRelease(f.board,f);
  assert.equal(choice.ok,true,choice.reason);
  const sequence=choice.release.sequence;
  assert.deepEqual(sequence.slice(0,6).map(move=>move.to),[[54,49],[55,49],[58,46],[55,43],[56,44],[55,43]]);
  const history=sequence.slice(0,2).map(m=>({...m,side:"W"}));
  const board=history.reduce((b,m)=>boardMove(b,m.from,m.to).board,f.board);
  const options={...f,stateQueen:[55,49],stateQueenOrigin:[48,55],history,continuation:{...choice.release,cursor:2}};
  assert.deepEqual(chooseWhiteQueenRelease(board,options).to,[58,46]);
  // Reopen the same cursor on the actual unobstructed geometry.
  board.delete("55,47");
  const direct=chooseWhiteQueenRelease(board,options);
  assert.deepEqual(direct.from,[55,49]);assert.deepEqual(direct.to,[55,43]);
  assert.equal(direct.captured,"pawnsB");
});

test("a manual critical capture from another square enters the same JZ route",()=>{
  const f=fixture("state_blocks/jz.txt",[53,48]),target=[54,49];
  assert.ok(legalWhiteReleaseMove(f.board,{from:f.stateQueen,to:target,piece:"queensW"}));
  const taken=boardMove(f.board,f.stateQueen,target);
  const next=chooseWhiteQueenRelease(taken.board,{...f,stateQueenOrigin:f.stateQueen,stateQueen:target,history:[{...taken.move,side:"W"}]});
  assert.ok(next.ok,next.reason);
  assert.deepEqual(next.release.sequence.slice(0,4).map(move=>move.to),[[55,49],[55,43],[56,44],[55,43]]);
});

test("blocking both named JZ approaches stops White even when another pawn is legally capturable",()=>{
  const f=fixture("state_blocks/jz.txt",[48,55]),origin=f.stateQueen,turn=[55,49];
  const capture=boardMove(f.board,origin,[54,49]),side=boardMove(capture.board,[54,49],turn);
  const history=[capture.move,side.move];
  side.board.set("55,48","pawnsW");side.board.set("56,48","pawnsW");
  const alternative={from:turn,to:[51,49],piece:"queensW",captured:"pawnsB"};
  assert.ok(legalWhiteReleaseMove(side.board,alternative));
  const stale={version:1,source:f.template.source,stateQueenOrigin:origin,opening:{kind:"blockade-pawn",...alternative},
    cursor:0,sequence:[alternative],endpoint:null};
  for(const continuation of [null,stale]){
    const options={...f,stateQueen:turn,stateQueenOrigin:origin,continuation,history,mainLineMove:alternative};
    const blocked=programmed(side.board,options);
    assert.equal(blocked.jzDualGateCommitted,true);assert.equal(blocked.ok,false);assert.equal(blocked.to,undefined);
    side.board.delete("55,48");
    const resumed=programmed(side.board,options);
    assert.deepEqual(resumed.to,[55,43]);assert.equal(resumed.captured,"pawnsB");
    side.board.set("55,48","pawnsW");
  }
  assert.equal(jzDualGateProgress(f.template,[capture.move],[47,55]),null,"A different queen made the capture");
  assert.equal(jzDualGateProgress(f.template,[{...capture.move,captured:null}],origin),null,"A quiet arrival is not a capture");
});

test("two gate bishop captures and a discarded saved plan still lead back to the JZ turn on (55,49)",()=>{
  const f=fixture("state_blocks/jz.txt",[48,55]);let board=f.board;
  const history=[];
  for(const [i,[from,to]] of [
    [[48,55],[54,49]],[[40,55],[50,45]],[[54,49],[50,45]],[[62,55],[55,48]],
    [[50,45],[53,48]],[[55,48],[58,51]],[[53,48],[53,49]],[[58,51],[56,49]],
    [[53,49],[56,49]],[[39,56],[39,55]],[[56,49],[53,49]],[[39,55],[39,54]],
  ].entries()){
    const next=boardMove(board,from,to);board=next.board;history.push({...next.move,side:i%2?"B":"W"});
  }
  const resumed=programmed(board,{...f,stateQueenOrigin:f.stateQueen,stateQueen:[53,49],history,continuation:null});
  assert.equal(resumed.jzDualGateCommitted,true);assert.deepEqual(resumed.to,[55,49]);
});

test("a second bishop captured on the original JZ critical square cannot rewind the target",()=>{
  const f=fixture("state_blocks/jz.txt",[48,55]),origin=f.stateQueen;
  for(const [path,expectedStage] of [
    [[[[48,55],[54,49]],[[62,55],[55,48]],[[54,49],[55,48]],[[40,55],[50,45]],
      [[55,48],[55,49]],[[50,45],[54,49]],[[55,49],[54,49]]],"pawn"],
    [[[[48,55],[54,49]],null,[[54,49],[55,49]],[[40,55],[50,45]],
      [[55,49],[55,43]],[[62,55],[55,48]],[[55,43],[55,48]],[[50,45],[54,49]],[[55,48],[54,49]],[[39,56],[39,55]]],"aside"],
  ]){
    let board=f.board;const history=[];
    for(const [i,m] of path.entries()){
      if(!m){history.push({side:"B",pass:true});continue;}
      const next=boardMove(board,...m);board=next.board;history.push({...next.move,side:i%2?"B":"W"});
    }
    if(history.at(-1).side==="W")history.push({side:"B",pass:true});
    const progress=jzDualGateProgress(f.template,history,origin);
    assert.equal(progress.stage,expectedStage);
    assert.deepEqual(progress.anchor,expectedStage==="pawn"?[55,49]:[55,43]);
    const step=programmed(board,{...f,stateQueenOrigin:origin,stateQueen:[54,49],history});
    assert.deepEqual(step.to,[55,49]);assert.equal(step.captured,null);
  }
});

test("a JZ guardian capture only credits a queen that was physically blockaded before that capture",()=>{
  const before=new Map();
  for(let x=9;x<=11;x++)for(let y=9;y<=11;y++)before.set([x,y].join(),"pawnsW");
  before.set("10,10","queensW");before.set("11,10","bishopsW");before.set("12,11","bishopsB");
  before.set("13,9","knightsB");
  const capture=boardMove(before,[11,10],[12,11]),reply=boardMove(capture.board,[13,9],[11,10]);
  const history=[{pass:true},capture.move,reply.move];
  assert.deepEqual(jzGuardianLiberations(reply.board,history,0),[{from:[10,10],to:[11,10],piece:"queensW",captured:null}]);
  reply.board.delete("9,9");
  assert.deepEqual(jzGuardianLiberations(reply.board,history,0),[],"The queen already had a diagonal move before the guardian left");
});

test("a replacement pawn on (55,43) cannot inherit the JZ target's identity",()=>{
  const f=fixture("state_blocks/jz.txt",[48,55]),turn=[55,49];
  const moves=[
    {piece:"queensW",from:[48,55],to:[54,49],captured:"pawnsB"},
    {piece:"queensW",from:[54,49],to:turn},
    {piece:"pawnsW",from:[55,42],to:[56,43],captured:"bishopsB"},
    {piece:"pawnsB",from:[55,43],to:[55,42]},
    {piece:"bishopsW",from:[54,42],to:[55,43]},
    {piece:"pawnsB",from:[56,44],to:[55,43],captured:"bishopsW"},
  ];
  const replacementTaken={piece:"queensW",from:turn,to:[55,43],captured:"pawnsB"};
  const first=boardMove(f.board,f.stateQueen,[54,49]),atTurn=boardMove(first.board,[54,49],turn);
  atTurn.board.set("55,42","pawnsB");
  assert.ok(legalWhiteReleaseMove(atTurn.board,replacementTaken));
  const waiting=jzDualGateProgress(f.template,moves,f.stateQueen);
  const routes=[...committedJzRoutes(atTurn.board,turn,waiting)];
  assert.ok(routes.every(([move])=>move.piece!=="queensW"||!same(move.to,[55,43])));
  const progress=jzDualGateProgress(f.template,[...moves,replacementTaken],f.stateQueen);
  assert.equal(progress.stage,"pawn");assert.deepEqual(progress.targetPawn,[55,42]);
  const originalTaken={piece:"rooksW",from:[55,41],to:[55,42],captured:"pawnsB"};
  const cleared=jzDualGateProgress(f.template,[...moves,originalTaken],f.stateQueen);
  assert.equal(cleared.stage,"wall");assert.equal(cleared.targetPawn,null);
});

test("revisiting the same BLACK-input pawn opening keeps the position-based manuscript continuation",()=>{
  const f=fixture("state_blocks/black_input_gate.txt",[27,72]),origin=f.stateQueen;
  let board=f.board,queen=origin;const history=[];
  for(const to of [[35,80],[37,80],[36,80],[37,80]]){
    assert.ok(legalWhiteReleaseMove(board,{from:queen,to,piece:"queensW"}));
    const played=boardMove(board,queen,to);
    history.push({...played.move,side:"W"},{side:"B",kind:"pass",pass:true});
    board=played.board;queen=to;
    if(to.join()==="37,80"){
      const response=chooseWhiteQueenRelease(board,{...f,history,stateQueen:queen,stateQueenOrigin:origin});
      assert.equal(response.ok,true,response.reason);
      assert.deepEqual(response.to,[36,80]);assert.equal(response.captured,null);
      assert.equal(response.release.opening.kind,"critical-input-pawn");
    }
  }
});

test("a saved release continuation drops legal extra pawn pushes when a different blocker can free the queen now",()=>{
  const surrounds=[[3,3],[3,4],[3,5],[4,3],[4,5],[5,3],[5,4],[5,5]];
  const template={source:"synthetic/two-pawn-release.txt",width:12,height:12,
    pieces:[[10,10,"queensW"],[4,4,"queensW"],[9,3,"pawnsW"],...surrounds.map(at=>[...at,"pawnsW"])]};
  const original=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  const setup=boardMove(original,[9,3],[9,4]);
  const quiet=(from,to,piece="pawnsW")=>({from,to,piece,captured:null});
  const sequence=[setup.move,quiet([9,4],[9,5]),quiet([9,5],[9,6]),quiet([4,5],[4,6]),quiet([4,4],[4,5],"queensW")];
  const continuation={source:template.source,version:1,stateQueenOrigin:[10,10],opening:{kind:"guardian-clearance",from:[9,3],to:[9,4]},
    sequence,cursor:1,endpoint:sequence.at(-1)};
  const history=[{...setup.move,side:"W"},{side:"B",kind:"pass",pass:true}];
  assert.ok(legalWhiteReleaseMove(setup.board,sequence[1]),"the old pawn push is still physically legal");
  const reply=programmed(setup.board,{template,stateQueen:[10,10],history,continuation});
  assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.release.sequence,sequence.slice(-2));
  assert.deepEqual(reply.from,[4,5]);assert.deepEqual(reply.to,[4,6]);
});

test("an unsafe last-resort release move remains an unresolved obligation when no safe replacement exists",()=>{
  const template={source:"synthetic/cross-pocket-fallback.txt",width:6,height:6,pieces:[[2,2,"queensW"]]};
  const board=new Map([["2,2","queensW"]]);
  const mainLineMove={from:[2,2],to:[2,3],piece:"queensW",captured:null};
  const options={template,stateQueen:[2,2],mainLineMove};
  assert.equal(chooseWhiteQueenRelease(board,options).ok,true);
  const violation={kind:"black-piece-can-reach-other-interior",actualMovePlayed:false};
  const refused=chooseWhiteQueenRelease(board,{...options,checkInteriorTargets:next=>next.get("2,3")==="queensW"?[violation]:[]});
  assert.equal(refused.ok,false);
  assert.equal(refused.guardianCaptureRejected,true);
  assert.equal(refused.analysis.candidatePlayed,false);
  assert.deepEqual(refused.analysis.violations,[violation]);
  assert.deepEqual([...board],[["2,2","queensW"]]);
});
test("INC's sacrificed bishop can take the state queen directly to her next staircase move",()=>{
  const original=fixture("misc/inc_state_middle.txt",[154,17]);
  const initial=chooseWhiteQueenRelease(original.board,original);
  for(const [sacrifice,expected] of [[[149,14],[152,14]],[[150,13],[151,14]]]){
    const f={...original,history:[]};
    const white=boardMove(f.board,initial.from,initial.to);
    assert.ok(finiteMoves([146,17],"bishopsB",white.board,{minX:0,minY:0,maxX:f.template.width-1,maxY:f.template.height-1}).has(sacrifice.join()));
    const black=boardMove(white.board,[146,17],sacrifice);
    f.history.push({...white.move,side:"W"},{...black.move,side:"B"});
    f.board=black.board;f.stateQueen=initial.to;
    const reply=chooseWhiteQueenRelease(f.board,{...f,continuation:initial.release});
    assert.equal(reply.captured,"bishopsB");assert.deepEqual(reply.to,sacrifice);replay(f,reply);
    const steps=reply.release.sequence;
    assert.deepEqual(steps[1].to,expected);
    const quicker=sacrifice[0]===149;
    assert.deepEqual(steps.slice(quicker?1:2).map(m=>[m.piece,m.to,m.captured]),
      initial.release.sequence.slice(1).map(m=>[m.piece,m.to,m.captured]));
    assert.equal(steps.length,quicker?9:10);
    const captured=boardMove(f.board,reply.from,reply.to);
    const next=chooseWhiteQueenRelease(captured.board,{...f,stateQueen:reply.to,history:[...f.history,{...captured.move,side:"W"},{side:"B",pass:true}],
      continuation:reply.release});
    assert.deepEqual(next.to,expected);
  }
});

test("a gate-bishop capture need not be followed by a return when only a pawn and wall pieces remain",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),start=chooseWhiteQueenRelease(f.board,f);
  const sequence=start.release.sequence;
  for(let i=0;i<6;i++){
    const move=sequence[i],next=boardMove(f.board,move.from,move.to);f.board=next.board;f.history.push({...next.move,side:"W"});
    if(same(move.from,f.stateQueen))f.stateQueen=move.to;
    if(i<5)f.history.push({side:"B",pass:true});
  }
  assert.ok(finiteMoves([146,17],"bishopsB",f.board,{minX:0,minY:0,maxX:f.template.width-1,maxY:f.template.height-1}).has("150,13"));
  const black=boardMove(f.board,[146,17],[150,13]);f.board=black.board;f.history.push({...black.move,side:"B"});
  const reply=chooseWhiteQueenRelease(f.board,{...f,continuation:{...start.release,cursor:6}});
  assert.equal(reply.captured,"bishopsB");replay(f,reply);
  assert.deepEqual(reply.release.sequence.slice(1),sequence.slice(6));
  assert.equal(reply.release.sequence.length,4);
  assert.deepEqual(reply.release.sequence[1].from,[153,11]);
});

test("a saved version-1 named gate detour also skips its unnecessary queen return",async()=>{
  // This is the complete original 31ef46 release record after the real INC
  // bishop capture, including the cursor, with no edits to the stored route.
  const saved=JSON.parse(await readFile(new URL("../../fixtures/inc-middle-bishop-return.json",import.meta.url)));
  const f=fixture(saved.source,saved.stateQueenOrigin);
  const history=[["W",[154,17],[151,14]],["B",[146,17],[149,14]],["W",[151,14],[149,14]]];
  for(const [side,from,to] of history){
    const step=boardMove(f.board,from,to);f.board=step.board;f.history.push({...step.move,side});
    if(side==="W")f.stateQueen=to;
  }
  f.history.push({side:"B",pass:true});
  assert.equal(saved.cursor,1);assert.deepEqual(saved.sequence[1].to,[151,14]);
  assert.ok(legalWhiteReleaseMove(f.board,saved.sequence[1]));
  const reply=chooseWhiteQueenRelease(f.board,{...f,continuation:saved});
  assert.deepEqual(reply.from,[149,14]);assert.deepEqual(reply.to,[152,14]);
  assert.deepEqual(reply.release.sequence.slice(1),saved.sequence.slice(3));
  replay(f,reply);
});

test("a generic saved line removes an optional queen round trip and interleaved quiet pawn push",()=>{
  const neighbors=[[3,3],[3,4],[3,5],[4,3],[4,5],[5,3],[5,4],[5,5]];
  const template={source:"synthetic/quiet-detours.txt",width:12,height:12,pieces:[[10,10,"queensW"],[4,4,"queensW"],[9,3,"pawnsW"],
    ...neighbors.map(square=>[...square,"pawnsW"])]};
  const board=new Map(template.pieces.map(([x,y,piece])=>[[x,y].join(),piece]));
  const move=(piece,from,to)=>({piece,from,to,captured:null});
  const sequence=[move("queensW",[10,10],[8,10]),move("pawnsW",[9,3],[9,4]),move("queensW",[8,10],[10,10]),
    move("pawnsW",[4,5],[4,6]),move("queensW",[4,4],[4,5])];
  const continuation={source:template.source,version:1,stateQueenOrigin:[10,10],opening:{kind:"blockade-pawn",from:[10,10],to:[8,10]},
    sequence,cursor:0,endpoint:sequence.at(-1)};
  const reply=programmed(board,{template,stateQueen:[10,10],history:[],continuation});
  assert.deepEqual(reply.release.sequence,sequence.slice(-2));
  assert.deepEqual(reply.from,[4,5]);assert.deepEqual(reply.to,[4,6]);
});

test("an attacked entrance queen preserves a shorter pawn clearance already opened beside her",()=>{
  const f=fixture("transitions/transition_entrance_r.txt",[22,35]),origin=f.stateQueen;
  // The authored phase starts with the original bishop on its other gate square.
  const setup=boardMove(f.board,[22,15],[20,13]);f.board=setup.board;f.history.push({...setup.move,side:"B"});
  let continuation=null;
  const select=()=>programmed(f.board,{...f,stateQueenOrigin:origin,continuation});
  const white=to=>{
    const reply=select();assert.equal(reply.ok,true,reply.reason);assert.deepEqual(reply.to,to);
    const played=boardMove(f.board,reply.from,reply.to);f.board=played.board;f.history.push({...played.move,side:"W"});
    if(same(reply.from,f.stateQueen))f.stateQueen=reply.to;
    continuation=reply.release;return reply;
  };
  const black=(from,to)=>{
    assert.ok(finiteMoves(from,"bishopsB",f.board,{minX:0,minY:0,maxX:f.template.width-1,maxY:f.template.height-1}).has(to.join()));
    const played=boardMove(f.board,from,to);f.board=played.board;f.history.push({...played.move,side:"B"});
  };
  white([12,25]);black([20,13],[22,15]);white([10,25]);black([22,15],[11,26]);
  const escape=white([11,24]);assert.equal(escape.captured,null);assert.equal(escape.release.evasionDetour,true);
  black([11,26],[14,23]);assert.equal(white([12,25]).piece,"pawnsW");
  assert.equal(finiteMoves([14,23],"bishopsB",f.board,{minX:0,minY:0,maxX:f.template.width-1,maxY:f.template.height-1}).has("11,26"),false,
    "the advancing White pawn now blocks the bishop's former return");
  f.history.push({side:"B",pass:true});assert.equal(white([12,24]).piece,"pawnsW");
  const opened=chooseNewlyFreedWhiteQueen(f.board,f);
  assert.equal(opened.ok,true);assert.deepEqual(opened.from,[11,22]);assert.deepEqual(opened.to,[12,23]);
});

function replay(f,reply){
  let board=f.board,queen=f.stateQueen;const history=[];
  const sequence=reply.release.sequence;assert.ok(sequence.length>1);
  for(const [index,move]of sequence.entries()){
    assert.ok(legalWhiteReleaseMove(board,move),`legal planned move ${index}: ${JSON.stringify(move)}`);
    assert.equal(board.get(move.to.join())??null,move.captured);
    const stateMove=same(move.from,queen),endpoint=move.piece==="queensW"&&!stateMove;
    assert.equal(endpoint,index===sequence.length-1,"the first non-state queen move is exactly the endpoint");
    const next=boardMove(board,move.from,move.to);board=next.board;history.push(next.move);if(stateMove)queen=move.to;
    assert.deepEqual(whiteReleaseSafety(board,{template:f.template,stateQueen:queen,history:[...f.history,...history]}).violations,[],`safe stage ${index}`);
  }
  return {board,queen,history};
}

test("standard gate follows the manuscript pawn staircase and stops at its first non-state queen",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),reply=chooseWhiteQueenRelease(f.board,f);
  assert.equal(reply.ok,true);assert.equal(reply.release.opening.kind,"critical-gate-pawn");assert.deepEqual(reply.to,[151,14]);
  assert.deepEqual(reply.release.sequence.slice(0,7).map(m=>[m.piece,m.to]),[
    ["queensW",[151,14]],["queensW",[152,14]],["pawnsW",[151,14]],["queensW",[152,13]],
    ["queensW",[153,12]],["queensW",[152,13]],["pawnsW",[153,12]]]);
  assert.equal(reply.release.status,"candidate-line");replay(f,reply);
});

test("translated and reflected gate motifs retain legal clearance sequences",()=>{
  for(const queen of [[154,17],[66,17],[96,17],[8,17]]){
    const f=fixture("misc/inc_state_middle.txt",queen),reply=chooseWhiteQueenRelease(f.board,f);
    assert.equal(reply.ok,true,`gate ${queen}`);replay(f,reply);
  }
});

test("a deferred guard-pawn push makes the gate bishop capture take priority",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),black=boardMove(f.board,[145,18],[145,17]);
  f.board=black.board;f.history=[black.move];const reply=chooseWhiteQueenRelease(f.board,f);
  assert.equal(reply.ok,true);assert.deepEqual(reply.to,[146,17]);assert.equal(reply.captured,"bishopsB");
  assert.equal(reply.release.opening.kind,"unguarded-gate-bishop");replay(f,reply);
});

test("the release worker retains a supplied gate bishop identity outside the template's default groups",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),black=boardMove(f.board,[145,18],[145,17]);
  const policy=compileWhiteCapturePolicy({...f.template,stateQueenOrigins:[f.stateQueen]});
  const result=programmed(black.board,{...f,template:{...f.template,gateBishopGroups:[]},history:[black.move],policy});
  assert.ok(result.ok,result.reason);
  assert.deepEqual(result.from,[154,17]);assert.deepEqual(result.to,[146,17]);assert.equal(result.captured,"bishopsB");
});

test("an undefended bishop interrupts an existing pawn sequence before the next scripted move",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),first=chooseWhiteQueenRelease(f.board,f);
  let applied=boardMove(f.board,first.from,first.to);f.board=applied.board;f.history.push(applied.move);f.stateQueen=first.to;
  applied=boardMove(f.board,[146,17],[150,13]);f.board=applied.board;f.history.push(applied.move);
  const reply=chooseWhiteQueenRelease(f.board,{...f,continuation:first.release});
  assert.equal(reply.ok,true);assert.deepEqual(reply.to,[150,13]);assert.equal(reply.captured,"bishopsB");
  assert.equal(reply.release.bishopDetour,true);replay(f,reply);
});

test("a safely capturable gate bishop remains compulsory when its later release suffix is blocked",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),first=chooseWhiteQueenRelease(f.board,f);
  let applied=boardMove(f.board,first.from,first.to);f.board=applied.board;f.history.push(applied.move);f.stateQueen=first.to;
  applied=boardMove(f.board,[146,17],[150,13]);f.board=applied.board;f.history.push(applied.move);
  // A changed local fixture invalidates the later bishop-clearance step while
  // leaving the immediate gate-bishop capture legal and safe.
  f.board.set("152,10","pawnsW");f.limits={maxNodes:1,maxWhiteMoves:2};
  const reply=chooseWhiteQueenRelease(f.board,{...f,continuation:first.release});
  assert.equal(reply.ok,true);assert.deepEqual(reply.to,[150,13]);assert.equal(reply.captured,"bishopsB");
  assert.equal(reply.release.status,"inconclusive");assert.equal(reply.release.endpoint,null);assert.equal(reply.release.pendingContinuation,true);
  applied=boardMove(f.board,reply.from,reply.to);f.board=applied.board;f.history.push(applied.move);f.stateQueen=reply.to;
  const back=chooseWhiteQueenRelease(f.board,{...f,continuation:reply.release});
  assert.equal(back.ok,true);assert.deepEqual(back.to,first.to);assert.equal(back.endpointReached,undefined);assert.equal(back.release.endpoint,null);
  applied=boardMove(f.board,back.from,back.to);f.board=applied.board;f.history.push(applied.move);f.stateQueen=back.to;
  const replanned=chooseWhiteQueenRelease(f.board,{...f,continuation:back.release});
  assert.notEqual(replanned.endpointReached,true,"an exhausted supported prefix is not a non-state-queen endpoint");
});

test("both critical pipe orientations follow Q1 Q2 Q3 and the wall-pawn capture",()=>{
  for(const [source,queen,route]of [["misc/pipe_r_leak.txt",[19,37],[[19,21],[7,21],[7,28],[8,28]]],
    ["misc/pipe_l_leak.txt",[11,37],[[11,21],[23,21],[23,28],[22,28]]]]){
    const f=fixture(source,queen),reply=chooseWhiteQueenRelease(f.board,f);
    assert.equal(reply.ok,true);assert.equal(reply.release.opening.kind,"critical-pipe-crossing");
    assert.deepEqual(reply.release.sequence.slice(0,4).map(m=>m.to),route);replay(f,reply);
  }
});

test("a guarded critical crossing is not proposed as an unprotected release",()=>{
  const f=fixture("misc/pipe_r_leak.txt",[19,37]);f.board.set("18,20","queensB");
  assert.ok(!listWhiteReleaseCandidates(f.board,f).some(m=>m.kind==="critical-pipe-crossing"));
});

test("JZ critical pawn continuation follows its side file to the queen wall",()=>{
  for(const [queen,route]of [[[28,49],[[26,51],[26,61],[27,61]]],[[74,49],[[76,51],[76,61],[75,61]]]]){
    const f=fixture("state_blocks/jz.txt",queen),reply=chooseWhiteQueenRelease(f.board,f);
    assert.equal(reply.ok,true);assert.equal(reply.release.opening.kind,"critical-register-pawn");
    assert.deepEqual(reply.release.sequence.slice(0,3).map(m=>m.to),route);replay(f,reply);
  }
});

test("a distant pawn push on the same diagonal cannot block a local entrance clearance",()=>{
  for(const hand of ["l","r"])for(const input of ["","_with_white_input"]){
    const f=fixture(`transitions/transition_entrance_${hand}${input}.txt`,[22,11]);
    if(input){
      const ctx=horizontalDeviationContexts(f.template,templates)[0];
      f.board=new Map(ctx.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
      f.board.set(f.stateQueen.join(),"queensW");
    }
    // The local board has no wall or bishop route at that distant vacancy.
    // The pawn still belongs to the physical history of the whole machine.
    f.history.push({from:[125,110],to:[125,111],piece:"pawnsW"});
    const bishop=boardMove(f.board,[22,15],[19,18]);
    f.history.push(bishop.move);f.board=bishop.board;f.stateQueenOrigin=f.stateQueen;
    const path=input?[[24,9],[25,10],[25,9],[25,8]]:[[27,10],[26,10],[27,10],[27,9],[26,8]];
    for(const to of [[23,10],[25,10],...path]){
      const reply=programmed(f.board,f);assert.ok(reply.ok,reply.reason);
      assert.deepEqual(reply.to,to);
      const played=boardMove(f.board,reply.from,to);
      if(same(reply.from,f.stateQueen))f.stateQueen=to;
      f.board=played.board;f.continuation=reply.release;
      f.history.push(played.move,{side:"B",pass:true});
    }
    assert.equal(f.board.get(path.at(-1).join()),"queensW");
  }
});

test("transition entrance blockade removal releases a queen without releasing its bishop",()=>{
  const f=fixture("transitions/transition_entrance_r.txt",[22,11]),reply=chooseWhiteQueenRelease(f.board,f);
  assert.equal(reply.ok,true);assert.equal(reply.release.sequence.length,6,"stop after the shorter clearance instead of capturing three unnecessary pawns");replay(f,reply);
});

test("BLACK input follows the manuscript's two pawn captures and quiet sidestep",()=>{
  const f=fixture("state_blocks/black_input_gate.txt",[27,72]),reply=chooseWhiteQueenRelease(f.board,f);
  assert.equal(reply.ok,true);assert.equal(reply.release.opening.kind,"critical-input-pawn");
  assert.deepEqual(reply.release.sequence.slice(0,3).map(m=>m.to),[[35,80],[37,80],[36,80]]);replay(f,reply);
});

test("an undefended input queen on X is captured before the same pawn-release route",()=>{
  const f=fixture("state_blocks/black_input_gate.txt",[31,44]);f.board.set("35,48","queensB");
  const reply=programmed(f.board,f);assert.equal(reply.ok,true);assert.equal(reply.release.opening.kind,"critical-input-queen");
  assert.equal(reply.captured,"queensB");assert.deepEqual(reply.release.sequence.slice(0,4).map(m=>m.to),[[35,48],[35,80],[37,80],[36,80]]);replay(f,reply);
});

test("a second register following the BLACK input queen cannot strand the state queen at the wall",()=>{
  const f=fixture("state_blocks/black_input_gate.txt",[31,44]);
  f.stateQueenOrigin=f.stateQueen;
  f.board.set("35,48","queensB");
  // The second register enters along S after the first has been taken.
  for(const [to,black] of [[[35,48],null],[[35,80],[[41,42],[35,48]]],[[37,80],[[35,48],[35,80]]]]){
    const reply=programmed(f.board,f);
    assert.ok(reply.ok,reply.reason);
    assert.deepEqual(reply.to,to);
    const white=boardMove(f.board,reply.from,reply.to);
    f.board=white.board;f.history.push(white.move);f.stateQueen=to;f.continuation=reply.release;
    if(!black){
      assert.equal(f.board.has("41,42"),false);
      f.board.set("41,42","queensB");
      f.history.push({side:"B",piece:"queensB",deploy:true,to:[41,42]});
    }else{
      const step=boardMove(f.board,...black);
      f.board=step.board;f.history.push(step.move);
    }
  }
  const recovery=programmed(f.board,f);
  assert.ok(recovery.ok,recovery.reason);
  assert.equal(recovery.captured,"queensB");
  assert.deepEqual(recovery.release.sequence.map(m=>m.to),[[35,80],[36,80],[37,80],[37,79]]);
  replay(f,recovery);
  const guarded=new Map(f.board);guarded.set("35,48","queensB");
  const rejected=programmed(guarded,f);
  assert.ok(!rejected.ok||!same(rejected.to,[35,80]),"the capture leaves the state queen attacked");
  const blocked=new Map(f.board);blocked.set("37,79","knightsW");
  const interrupted=programmed(blocked,f);
  assert.ok(!interrupted.ok||!same(interrupted.to,[35,80]),"the forced clearance must still reach a wall queen");
});

test("critical-pipe pawn recapture remains live after the tracked state queen is captured",()=>{
  const f=fixture("misc/pipe_r_leak.txt",[19,37]);let continuation;
  for(let i=0;i<2;i++){
    const reply=chooseWhiteQueenRelease(f.board,{...f,continuation}),applied=boardMove(f.board,reply.from,reply.to);
    f.board=applied.board;f.history.push(applied.move);f.stateQueen=reply.to;continuation=reply.release;
  }
  // An already present register queen can sacrifice on the side file. These
  // moves are legal in the finite fixture; no exterior deployment is asserted.
  f.board.set("7,19","queensB");
  for(const [from,to]of [[[7,19],[7,21]],[[6,20],[7,21]]]){
    const piece=f.board.get(from.join());assert.ok(finiteMoves(from,piece,f.board,{minX:0,minY:0,maxX:30,maxY:37}).has(to.join()));
    const applied=boardMove(f.board,from,to);f.board=applied.board;f.history.push(applied.move);
  }
  f.stateQueen=null;const reply=chooseWhiteQueenRelease(f.board,{...f,continuation});
  assert.equal(reply.ok,true);assert.equal(reply.piece,"queensW");assert.equal(reply.release.stateQueenCaptured,true);
  assert.equal(reply.release.cursor,reply.release.sequence.length);assert.deepEqual(reply.to,[6,20]);
});

test("restored gate defense uses its authored main line when there is no local counterplay",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),black=boardMove(f.board,[146,17],[150,13]);f.board=black.board;
  const mainLineMove=localWhiteMainLineMove(f.template,f.stateQueen,f.board);assert.deepEqual(mainLineMove.to,[140,17]);
  const reply=chooseWhiteQueenRelease(f.board,{...f,mainLineMove});
  assert.equal(reply.ok,true);assert.equal(reply.role,"main-line-continuation");assert.deepEqual(reply.to,[140,17]);
});

test("a blocked continuation is never replayed through an intervening piece",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),first=chooseWhiteQueenRelease(f.board,f),applied=boardMove(f.board,first.from,first.to);
  f.board=applied.board;f.stateQueen=first.to;f.board.set("152,14","pawnsW");
  const next=chooseWhiteQueenRelease(f.board,{...f,continuation:first.release,limits:{maxNodes:1,maxWhiteMoves:2}});
  assert.ok(!next.ok||!same(next.to,[152,14]));
});

test("finished release plans stop, and missing state queens never borrow wall-queen identity",()=>{
  const f=fixture("misc/inc_state_middle.txt",[154,17]),first=chooseWhiteQueenRelease(f.board,f);
  const done=chooseWhiteQueenRelease(f.board,{...f,continuation:{...first.release,cursor:first.release.sequence.length}});
  assert.equal(done.ok,false);assert.equal(done.endpointReached,true);
  const absent=chooseWhiteQueenRelease(f.board,{...f,stateQueen:null});assert.equal(absent.ok,false);
});

test("exact-position plan cache is immutable to caller edits and sensitive to black guards",()=>{
  const f=fixture("misc/pipe_r_leak.txt",[19,37]),first=chooseWhiteQueenRelease(f.board,f);
  first.release.sequence[0].to[0]=999;
  const second=chooseWhiteQueenRelease(f.board,f);assert.deepEqual(second.to,[19,21]);assert.deepEqual(second.release.sequence[0].to,[19,21]);
  f.board.set("18,20","queensB");const guarded=chooseWhiteQueenRelease(f.board,f);
  assert.ok(!guarded.ok||!same(guarded.to,[19,21]));
});

test("distant state-queen attacks use sparse segments and reject inexact coordinates",()=>{
  const template={source:"Test/distant queen",width:3,height:3,pieces:[[0,0,"bishopsB"]]},stateQueen=[1e12,1e12];
  const board=new Map([["0,0","bishopsB"],[stateQueen.join(),"queensW"]]);
  assert.ok(whiteReleaseSafety(board,{template,stateQueen}).violations.some(v=>v.kind==="state-queen-capturable"));
  assert.equal(legalWhiteReleaseMove(board,{from:stateQueen,to:[Infinity,Infinity],piece:"queensW"}),false);
});

test("the first INC Top pending frontiers have executable release or authored gate-crossing moves",()=>{
  const f=fixture("state_caps/inc_state_top.txt",[110,40]);f.limits.maxNodes=64;
  const first=chooseWhiteQueenRelease(f.board,f);assert.equal(first.ok,true);assert.deepEqual(first.to,[107,37]);replay(f,first);
  const black=boardMove(f.board,[102,40],[106,36]);f.board=black.board;
  const mainLineMove=localWhiteMainLineMove(f.template,f.stateQueen,f.board),cross=chooseWhiteQueenRelease(f.board,{...f,mainLineMove});
  assert.equal(cross.ok,true);assert.equal(cross.role,"main-line-continuation");assert.deepEqual(cross.to,[92,40]);
  const applied=boardMove(f.board,cross.from,cross.to);f.board=applied.board;f.stateQueen=cross.to;
  // The unrelated earlier guard push from the retained witness leaves the
  // missed left-pawn defense available for a local release.
  f.board=boardMove(f.board,[17,41],[17,40]).board;
  const next=chooseWhiteQueenRelease(f.board,f);assert.equal(next.ok,true);replay(f,next);
});

test("the INC Top exit-gate fallback comes from the complete instruction graph",()=>{
  const f=fixture("state_caps/inc_state_top.txt",[22,25]);
  f.board=boardMove(f.board,[14,25],[18,21]).board;
  for(const [expected,black]of [[[8,25],[[18,21],[14,25]]],[[8,40],[[16,40],[12,36]]],[[22,40],null]]){
    const mainLineMove=localWhiteMainLineMove(f.template,f.stateQueen,f.board);
    assert.deepEqual(mainLineMove?.to,expected);
    const reply=chooseWhiteQueenRelease(f.board,{...f,mainLineMove});assert.equal(reply.ok,true,reply.reason);assert.equal(reply.role,"main-line-continuation");
    f.board=boardMove(f.board,reply.from,reply.to).board;f.stateQueen=reply.to;
    if(black)f.board=boardMove(f.board,...black).board;
  }
});

test("the INC Top U-turn exit needs adjoining geometry rather than a fabricated local response",()=>{
  const f=fixture("state_caps/inc_state_top.txt",[66,14]);
  for(const movedGuard of [false,true]){
    if(movedGuard)f.board=boardMove(f.board,[17,41],[17,40]).board;
    assert.equal(localWhiteMainLineMove(f.template,f.stateQueen,f.board),null);
    const result=chooseWhiteQueenRelease(f.board,f);assert.equal(result.ok,false);assert.equal(result.status,"context-required");
    assert.deepEqual(result.context.exits,[{square:[66,0],direction:[0,-1]}]);
    assert.deepEqual(result.context.nextComponents,["misc/inc_state_middle.txt"]);
  }
  f.board.set("66,3","pawnsB");
  assert.equal(localWhiteExitContext(f.template,f.stateQueen,f.board),null,"a blocked pipe is not reported as a clear adjoining route");
});

test("a remote guardian clearance ends a release before its next state-queen step",()=>{
  const template={source:"test/remote_guardian_clearance.txt",width:50,height:15,
    pieces:[[30,10,"queensW"],[2,2,"queensW"],[3,3,"pawnsW"],[3,6,"knightsB"],[44,10,"knightsB"]]};
  let board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));const history=[];
  for(const [from,to]of [[[3,6],[4,4]],[[3,3],[4,4]],[[44,10],[46,11]]]){
    const piece=board.get(from.join());assert.ok(finiteMoves(from,piece,board,{minX:0,minY:0,maxX:49,maxY:14}).has(to.join()));
    const moved=boardMove(board,from,to);board=moved.board;history.push(moved.move);
  }
  const continuation={version:1,source:template.source,stateQueenOrigin:[30,10],opening:{kind:"blockade-pawn",from:[30,11],to:[30,10]},
    sequence:[{from:[30,10],to:[30,9],piece:"queensW",captured:null},{from:[2,2],to:[2,3],piece:"queensW",captured:null}],
    cursor:0,endpoint:{from:[2,2],to:[2,3],piece:"queensW",captured:null}};
  const reply=chooseWhiteQueenRelease(board,{template,stateQueen:[30,10],history,continuation});
  assert.equal(reply.ok,true);assert.deepEqual(reply.from,[2,2]);assert.deepEqual(reply.to,[3,3]);
  assert.equal(reply.release.sequence.length,1);assert.deepEqual(reply.release.endpoint.to,[3,3]);assert.equal(reply.release.opening.kind,"guardian-clearance");
  assert.equal(chooseNewlyFreedWhiteQueen(board,{template,stateQueen:[30,10],history:[]}).ok,false,"an unexplained empty square is not historical release evidence");
});

test("a replacement queen cannot inherit the released wall queen's identity",()=>{
  const template={source:"test/queen_replacement.txt",width:10,height:10,pieces:[[2,2,"queensW"],[3,3,"pawnsW"]]};
  const board=new Map([["2,2","queensW"],["4,4","pawnsW"]]);
  const history=[{from:[3,3],to:[4,4],piece:"pawnsW",captured:"knightsB"},
    {from:[4,3],to:[2,2],piece:"knightsB",captured:"queensW"},{from:[0,2],to:[2,2],piece:"queensW",captured:"knightsB"}];
  assert.equal(chooseNewlyFreedWhiteQueen(board,{template,history}).ok,false,"the original queen was captured; an injected same-kind replacement has no original wall identity");
});

test("a newly freed queen is refused if vacating its wall square opens a gate-bishop entrance ray",()=>{
  const template={source:"test/blocked_bishop_entrance.txt",width:8,height:8,
    pieces:[[3,3,"queensW"],[4,3,"pawnsW"],[1,1,"bishopsB"],[7,6,"queensW"]]};
  const board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));board.delete("4,3");board.set("4,4","pawnsW");
  const history=[{from:[4,3],to:[4,4],piece:"pawnsW",captured:null}],regions={bounds:{minX:0,minY:0,maxX:7,maxY:7},entryRays:[{x:4,y:4,direction:1}]};
  assert.equal(legalWhiteReleaseMove(board,{from:[3,3],to:[4,3],piece:"queensW"}),true);
  assert.equal(chooseNewlyFreedWhiteQueen(board,{template,stateQueen:[7,6],history,regions}).ok,false);
  const moved=boardMove(board,[3,3],[4,3]);
  assert.ok(whiteReleaseSafety(moved.board,{template,stateQueen:[7,6],regions}).violations.some(v=>v.kind==="black-piece-can-reach-entrance"));
});

test("cached original geometry never replaces live occupancy when a guardian vacancy is blocked again",()=>{
  const template={source:"test/live_guardian_vacancy.txt",width:12,height:12,pieces:[[2,2,"queensW"],[5,5,"pawnsW"]]};
  const board=new Map([["2,2","queensW"],["5,6","pawnsW"]]),history=[{from:[5,5],to:[5,6],piece:"pawnsW",captured:null}];
  const first=chooseNewlyFreedWhiteQueen(board,{template,history});assert.equal(first.ok,true);assert.deepEqual(first.to,[5,5]);
  board.set("3,3","pawnsW");
  assert.equal(chooseNewlyFreedWhiteQueen(board,{template,history}).ok,false,"a new intervening blocker must invalidate the cached geometry's open ray");
  board.delete("3,3");board.set("5,5","pawnsB");
  assert.equal(chooseNewlyFreedWhiteQueen(board,{template,history}).ok,false,"a newly occupied destination is no longer a guardian vacancy");
  board.delete("5,5");
  const again=chooseNewlyFreedWhiteQueen(board,{template,history});assert.equal(again.ok,true);assert.deepEqual(again.from,[2,2]);
});

test("short and sparse slider validation both use current blockers",()=>{
  for(const n of [4096,4097,1e12]){
    const board=new Map([["0,0","queensW"]]),move={from:[0,0],to:[n,n],piece:"queensW"};
    assert.equal(legalWhiteReleaseMove(board,move),true);
    board.set(`${n-1},${n-1}`,"pawnsB");assert.equal(legalWhiteReleaseMove(board,move),false);
    board.delete(`${n-1},${n-1}`);board.set(`${n},${n}`,"pawnsB");assert.equal(legalWhiteReleaseMove(board,move),true);
  }
});

test("a protected bishop attack is answered by removing its guard while preserving the diagonal clearance endpoint",()=>{
  for(const source of ["transitions/diagonal_turn_l.txt","transitions/diagonal_merger_l.txt"]){
    const f=fixture(source,[15,15]),setup=boardMove(f.board,[25,15],[27,13]);f.board=setup.board;f.history.push(setup.move);
    let continuation=null;
    const blackMoves=[[[24,16],[24,15]],[[27,13],[24,16]],[[24,15],[24,14]],[[24,16],[21,13]]];
    for(const [from,to]of blackMoves){
      const reply=programmed(f.board,{...f,continuation});assert.equal(reply.ok,true,reply.reason);
      // Retain the previously saved interior sidestep as a conditional
      // position. New plans now keep the safer entrance-side alternative.
      if(!continuation)reply.release.sequence[1].to=[22,12];
      continuation=reply.release;const white=boardMove(f.board,reply.from,reply.to);f.board=white.board;f.history.push(white.move);
      if(same(reply.from,f.stateQueen))f.stateQueen=reply.to;
      assert.ok(finiteMoves(from,f.board.get(from.join()),f.board,{minX:0,minY:0,maxX:f.template.width-1,maxY:f.template.height-1}).has(to.join()));
      const black=boardMove(f.board,from,to);f.board=black.board;f.history.push(black.move);
    }
    assert.deepEqual(f.stateQueen,[22,12]);
    assert.ok(whiteReleaseSafety(f.board,f).violations.some(v=>v.kind==="state-queen-capturable"));
    const fallback={from:f.stateQueen,to:[22,15],piece:"queensW"};
    const supported=programmed(f.board,{...f,continuation,mainLineMove:fallback});
    assert.equal(supported.role,"main-line-continuation","recovery cannot replace any already-supported response");
    const evasion=programmed(f.board,{...f,continuation});assert.equal(evasion.ok,true,evasion.reason);
    assert.equal(evasion.release.clearanceRestart,true);assert.deepEqual(evasion.to,[24,14]);assert.equal(evasion.captured,"pawnsB");
    assert.deepEqual(evasion.release.endpoint,continuation.endpoint);replay(f,evasion);
    const white=boardMove(f.board,evasion.from,evasion.to);f.board=white.board;f.stateQueen=evasion.to;f.history.push(white.move);
    const black=boardMove(f.board,[21,13],[24,16]);f.board=black.board;f.history.push(black.move);
    const capture=programmed(f.board,{...f,continuation:evasion.release});assert.equal(capture.ok,true,capture.reason);
    assert.equal(capture.piece,"queensW");assert.equal(capture.captured,"bishopsB");assert.deepEqual(capture.to,[24,16]);
    assert.equal(checkReleaseMove(f.board,capture,{baseline:compileReleaseInvariants(f.template,
      {gateBishopGroups:authoredGateBishopGroups(f.template.source)}),history:f.history}).ok,true);
  }
});

test("START's already-present state queen receives its authored first move",()=>{
  const f=fixture("transitions/fifty_move_rule_gate_start.txt",[4,26]);
  const mainLineMove=localWhiteMainLineMove(f.template,f.stateQueen,f.board);
  assert.deepEqual(mainLineMove?.to,[22,26]);
  const reply=chooseWhiteQueenRelease(f.board,{...f,mainLineMove});assert.equal(reply.ok,true,reply.reason);
  assert.equal(reply.role,"main-line-continuation");assert.deepEqual(reply.to,[22,26]);
  f.board.set("10,26","queensB");
  assert.equal(localWhiteMainLineMove(f.template,f.stateQueen,f.board),null,"the authored initial move still respects actual blockers");
});

test("a safety-rejected authored move exposes the exact attacker and entrance ray without playing it",()=>{
  for(const [source,queen,blackMove,insert,expected]of [
    ["state_blocks/black_input_gate.txt",[27,48],null,[[35,48],"queensB"],
      {kind:"state-queen-capturable",from:[35,48],to:[31,44],piece:"queensB"}],
  ]){
    const f=fixture(source,queen);if(blackMove)f.board=boardMove(f.board,...blackMove).board;
    if(insert)f.board.set(insert[0].join(),insert[1]);
    f.board.set("30,43","pawnsB"); // Obstruct the prescribed capture defense.
    const mainLineMove=localWhiteMainLineMove(f.template,f.stateQueen,f.board),before=[...f.board];
    assert.ok(mainLineMove);assert.equal(legalWhiteReleaseMove(f.board,mainLineMove),true);
    const reply=chooseWhiteQueenRelease(f.board,{...f,mainLineMove});
    assert.equal(reply.ok,false);assert.equal(reply.status,"no-local-candidate");assert.equal(reply.release,undefined);
    assert.equal(reply.analysis.stage,"release-safety");assert.deepEqual(reply.analysis.rejectedCandidate,mainLineMove);
    assert.deepEqual(reply.analysis.violations.find(v=>v.kind===expected.kind&&same(v.from,expected.from)&&same(v.to,expected.to)),expected);
    assert.ok(reply.reason.includes(`(${expected.from})`));assert.ok(reply.reason.includes(`(${reply.analysis.violations[0].to})`));
    assert.deepEqual([...f.board],before,"diagnostics must not play the rejected move");
  }
  const template={source:"test/diagnostic_entrance.txt",width:10,height:10,pieces:[[3,3,"bishopsB"],[8,2,"queensW"]]},
    board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p])),regions={bounds:{minX:0,minY:0,maxX:9,maxY:9},entryRays:[{x:4,y:4,direction:1}]},
    move={from:[8,2],to:[8,4],piece:"queensW",captured:null};
  const rejected=chooseWhiteQueenRelease(board,{template,stateQueen:[8,2],regions,mainLineMove:move});
  assert.equal(rejected.ok,false);assert.deepEqual(rejected.analysis.rejectedCandidate,move);
  assert.ok(rejected.analysis.violations.some(v=>v.kind==="black-piece-can-reach-entrance"&&same(v.from,[3,3])&&same(v.to,[4,4])));
});

test("INC refuses its formerly scripted defended-bishop capture and keeps every immediate reply confined",()=>{
  const f=fixture("state_caps/inc_state_top.txt",[92,40]);f.limits={maxNodes:64,maxWhiteMoves:48};
  const setup=boardMove(f.board,[102,40],[106,36]);f.board=setup.board;f.history.push(setup.move);
  const policy=compileWhiteCapturePolicy({...f.template,stateQueenOrigins:[[92,40]]});let continuation=null;
  const witness=[[[92,40],[97,35]],[[106,36],[102,40]],[[97,35],[95,37]],[[102,40],[96,34]]];
  for(const [index,[from,to]]of witness.entries()){
    if(index%2===0){const reply=chooseWhiteQueenRelease(f.board,{...f,continuation,policy});assert.equal(reply.ok,true,reply.reason);
      assert.deepEqual([reply.from,reply.to],[from,to]);continuation=reply.release;}
    const applied=boardMove(f.board,from,to);f.board=applied.board;f.history.push(applied.move);if(same(from,f.stateQueen))f.stateQueen=to;
  }
  const forbidden={from:[97,33],to:[96,34],piece:"pawnsW"};
  assert.equal(legalWhiteReleaseMove(f.board,forbidden),true);
  const baseline=compileReleaseInvariants(f.template,{gateBishopGroups:gateGuardObligations[f.template.source].bishopGroups});
  assert.ok(checkReleaseMove(f.board,forbidden,{baseline,history:f.history}).violations.some(v=>v.kind==="defended-gate-bishop-capture"));
  assert.equal(chooseWhiteCapture(f.board,f.history.at(-1),policy,{history:f.history,excludedOrigins:[[92,40]]}).ok,false);
  const reply=chooseWhiteQueenRelease(f.board,{...f,continuation,policy});assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual([reply.from,reply.to],[[97,34],[97,35]]);
  const after=boardMove(f.board,reply.from,reply.to),history=[...f.history,after.move];
  assert.equal(checkReleaseInvariants(after.board,{baseline,history}).ok,true);
  const bounds={minX:0,minY:0,maxX:f.template.width-1,maxY:f.template.height-1},moves=finiteBlackReplies(after.board,bounds);
  assert.ok(moves.length>20);
  for(const black of moves){const moved=boardMove(after.board,black.from,black.to),branch=[...history,moved.move];
    const guardian=chooseWhiteCapture(moved.board,moved.move,policy,{history:branch,excludedOrigins:[[92,40]]});
    const next=chooseWhiteQueenRelease(moved.board,{...f,history:branch,continuation:reply.release,policy,guardianCapture:guardian});
    if(!next.ok){assert.ok(next.reason);continue;}
    assert.equal(legalWhiteReleaseMove(moved.board,next),true);
    assert.equal(checkReleaseMove(moved.board,next,{baseline,history:branch}).ok,true,JSON.stringify({black,next}));
  }
});

test("all six saved bishop-detour planning stops retain the already-captured blockade hole",()=>{
  for(const type of ["turn","merger"])for(const right of [false,true])for(const startsAtEntry of right?[true]:[true,false]){
    const source=`transitions/diagonal_${type}_${right?"r":"l"}.txt`,x=right?24:20;
    const beta=[right?19:25,15],alpha=[right?17:27,13],guard=[right?20:24,16];
    const approach=[right?15:29,15],crossed=[right?29:15,15];
    const f=fixture(source,startsAtEntry?approach:crossed);f.limits={maxNodes:64,maxWhiteMoves:48};
    f.board=boardMove(f.board,beta,alpha).board;let continuation=null;
    const white=expected=>{const reply=programmed(f.board,{...f,continuation,mainLineMove:localWhiteMainLineMove(f.template,f.stateQueen,f.board)});
      assert.equal(reply.ok,true,reply.reason);assert.deepEqual(reply.to,expected);
      const applied=boardMove(f.board,reply.from,reply.to);f.board=applied.board;f.history.push(applied.move);f.stateQueen=reply.to;continuation=reply.release??continuation;};
    const black=(from,to)=>{assert.ok(finiteMoves(from,f.board.get(from.join()),f.board,{minX:0,minY:0,maxX:f.template.width-1,maxY:f.template.height-1}).has(to.join()));
      const applied=boardMove(f.board,from,to);f.board=applied.board;f.history.push(applied.move);};
    if(startsAtEntry)white(crossed);
    if(startsAtEntry){black(guard,[guard[0],15]);white([x,10]);}
    else{white([x,10]);black(guard,[guard[0],15]);
      // Replay the retained pre-fix position, rather than requiring a new
      // plan to choose the same tactically different queen square.
      const historical={from:[x,10],to:[22,12],piece:"queensW"};assert.equal(legalWhiteReleaseMove(f.board,historical),true);
      const applied=boardMove(f.board,historical.from,historical.to);f.board=applied.board;f.history.push(applied.move);f.stateQueen=historical.to;
      continuation={...continuation,sequence:continuation.sequence.map((move,index)=>index===1?{...move,to:[22,12]}:move),cursor:2};}
    black(alpha,beta);white(beta);black([guard[0],15],[guard[0],14]);
    assert.equal(f.history.some(move=>move.piece.endsWith("W")&&move.piece!=="queensW"),false,
      "the capture hole must be retained before any White guardian has moved");
    const reply=programmed(f.board,{...f,continuation});assert.equal(reply.ok,true,`${source}: ${reply.reason}`);
    assert.equal(reply.piece,"pawnsW");assert.deepEqual(reply.from,[x,9]);assert.deepEqual(reply.to,[x,10]);
    const remaining=reply.release.sequence.slice(reply.release.cursor-1);
    assert.equal(remaining.length,4);replay(f,{...reply,release:{...reply.release,sequence:remaining}});
  }
});

test("an actual original wall-queen endpoint may defer state-queen capture while retaining every confinement check",()=>{
  const template={source:"test/attacked_state_queen_endpoint.txt",width:10,height:10,
    pieces:[[0,0,"queensW"],[1,1,"pawnsW"],[5,4,"queensW"],[6,5,"pawnsB"]]};
  const board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));board.delete("1,1");board.set("1,2","pawnsW");
  const history=[{from:[1,1],to:[1,2],piece:"pawnsW",captured:null}],options={template,stateQueen:[5,4],history};
  assert.ok(whiteReleaseSafety(board,options).violations.some(v=>v.kind==="state-queen-capturable"));
  const reply=chooseWhiteQueenRelease(board,options);assert.equal(reply.ok,true);assert.deepEqual(reply.from,[0,0]);assert.deepEqual(reply.to,[1,1]);
  assert.deepEqual(reply.release.endpoint.to,[1,1]);assert.equal(reply.release.sequence.length,1);
  const after=boardMove(board,reply.from,reply.to).board;
  assert.ok(whiteReleaseSafety(after,options).violations.some(v=>v.kind==="state-queen-capturable"),"the ordinary pre-endpoint safety predicate is unchanged");
  board.delete("0,0");
  const fallback={from:[5,4],to:[7,4],piece:"queensW"};assert.equal(legalWhiteReleaseMove(board,fallback),true);
  const rejected=chooseWhiteQueenRelease(board,{...options,mainLineMove:fallback});assert.equal(rejected.ok,false);
  assert.ok(rejected.analysis.violations.some(v=>v.kind==="state-queen-capturable"),"a state-queen move remains subject to attack checks");
});

test("all four right-diagonal variants reject the old defended-bishop recapture",()=>{
  for(const type of ["turn","merger"])for(const startsAtEntry of [false,true]){
    const f=fixture(`transitions/diagonal_${type}_r.txt`,startsAtEntry?[15,15]:[29,15]);f.limits={maxNodes:64,maxWhiteMoves:48};
    const setup=boardMove(f.board,[19,15],[17,13]);f.board=setup.board;f.history.push(setup.move);
    const origin=[...f.stateQueen],policy=compileWhiteCapturePolicy({...f.template,stateQueenOrigins:[origin]});let continuation=null;
    const witness=[...(startsAtEntry?[[[15,15],[29,15]],[[17,13],[18,14]]]:[]),[[29,15],[24,10]],
      [[startsAtEntry?18:17,startsAtEntry?14:13],[19,15]],[[24,10],[26,12]],[[19,15],[25,9]]];
    for(const [index,[from,to]]of witness.entries()){
      if(index%2===0){const reply=chooseWhiteQueenRelease(f.board,{...f,continuation,policy,mainLineMove:localWhiteMainLineMove(f.template,f.stateQueen,f.board)});
        assert.equal(reply.ok,true,reply.reason);assert.deepEqual([reply.from,reply.to],[from,to]);continuation=reply.release??continuation;}
      const applied=boardMove(f.board,from,to);f.board=applied.board;f.history.push(applied.move);if(same(from,f.stateQueen))f.stateQueen=to;
    }
    const forbidden={from:[24,8],to:[25,9],piece:"pawnsW"},baseline=compileReleaseInvariants(f.template,
      {gateBishopGroups:gateGuardObligations[f.template.source].bishopGroups});
    assert.equal(legalWhiteReleaseMove(f.board,forbidden),true);
    assert.ok(checkReleaseMove(f.board,forbidden,{baseline,history:f.history}).violations.some(v=>v.kind==="defended-gate-bishop-capture"));
    assert.equal(chooseWhiteCapture(f.board,f.history.at(-1),policy,{history:f.history,excludedOrigins:[origin]}).ok,false);
    const reply=chooseWhiteQueenRelease(f.board,{...f,continuation,policy});assert.equal(reply.ok,true,reply.reason);
    assert.notDeepEqual([reply.from,reply.to],[forbidden.from,forbidden.to]);
    assert.equal(checkReleaseMove(f.board,reply,{baseline,history:f.history}).ok,true);
  }
});

test("BLACK's defended authored move records each capture, prescribed recapture and original-queen endpoint",()=>{
  const f=fixture("state_blocks/black_input_gate.txt",[27,48]);f.board.set("35,48","queensB");f.limits={maxNodes:64,maxWhiteMoves:48};
  const mainLineMove=localWhiteMainLineMove(f.template,f.stateQueen,f.board),reply=programmed(f.board,{...f,mainLineMove});
  assert.equal(reply.ok,true,reply.reason);assert.deepEqual(reply.to,[31,44]);assert.equal(reply.release.endpoint,null);
  assert.equal(reply.release.status,"supported-prefix");assert.equal(reply.guardedStateQueenMove.branches.length,1);
  const certificate=reply.guardedStateQueenMove,branch=certificate.branches[0];assert.deepEqual(reply.release.guardedStateQueenMove,certificate);
  assert.deepEqual(branch.capture,{from:[35,48],to:[31,44],piece:"queensB",captured:"queensW"});
  assert.deepEqual(branch.recapture,{from:[30,43],to:[31,44],piece:"pawnsW",captured:"queensB",actorOrigin:[30,43]});
  assert.deepEqual(branch.continuation.map(m=>[m.piece,m.to]),[["pawnsW",[30,43]],["queensW",[30,42]]]);
  assert.deepEqual(branch.endpoint.actorOrigin,[29,41]);
  const bounds={minX:0,minY:0,maxX:f.template.width-1,maxY:f.template.height-1};
  let board=f.board;const history=[];
  for(const move of [certificate.move,branch.capture,branch.recapture]){
    assert.ok(finiteMoves(move.from,move.piece,board,bounds).has(move.to.join()));
    const next=boardMove(board,move.from,move.to);board=next.board;history.push(next.move);
  }
  const resumed=programmed(board,{...f,stateQueen:null,stateQueenOrigin:[27,48],history,continuation:reply.release});
  assert.equal(resumed.ok,true);assert.equal(resumed.release.stateQueenCaptured,true);assert.deepEqual(resumed.release.sequence,branch.continuation);
  for(const move of branch.continuation){assert.equal(legalWhiteReleaseMove(board,move),true);board=boardMove(board,move.from,move.to).board;
    assert.deepEqual(whiteReleaseSafety(board,{...f,stateQueen:null}).violations,[]);}
});

test("a defended authored move is refused if any attacker lacks a legal recapture or the release remains unverified",()=>{
  for(const variant of ["blocked-recapture","additional-attacker","short-plan"]){
    const f=fixture("state_blocks/black_input_gate.txt",[27,48]);f.board.set("35,48","queensB");f.limits={maxNodes:64,maxWhiteMoves:48};
    if(variant==="blocked-recapture")f.board.set("30,43","pawnsB");
    if(variant==="additional-attacker")f.board.set("29,43","knightsB");
    if(variant==="short-plan")f.limits.maxWhiteMoves=1;
    const mainLineMove=localWhiteMainLineMove(f.template,f.stateQueen,f.board),reply=programmed(f.board,{...f,mainLineMove});
    assert.equal(reply.ok,false,variant);assert.equal(reply.guardedStateQueenMove,undefined,variant);
    assert.ok(reply.analysis?.violations.some(v=>v.kind==="state-queen-capturable"),variant);
  }
});

test("a guardian queen recapture can itself be the defended-move endpoint",()=>{
  const f=fixture("state_blocks/black_input_gate.txt",[27,48]);f.board.set("35,48","queensB");
  // Synthetic guardian variant exercises the immediate endpoint branch;
  // the production component's corresponding guardian is a pawn.
  f.template={...f.template,pieces:f.template.pieces.map(([x,y,piece])=>[x,y,x===30&&y===43?"queensW":piece])};
  f.board.set("30,43","queensW");
  const mainLineMove=localWhiteMainLineMove(f.template,f.stateQueen,f.board),reply=chooseWhiteQueenRelease(f.board,{...f,mainLineMove});
  assert.equal(reply.ok,true,reply.reason);const branch=reply.guardedStateQueenMove.branches[0];
  assert.equal(branch.recapture.piece,"queensW");assert.deepEqual(branch.continuation,[]);
  assert.deepEqual(branch.endpoint,branch.recapture);assert.deepEqual(branch.endpoint.actorOrigin,[30,43]);
});

test("WHITE input exposes both safe authored branches without choosing the user's input value",()=>{
  for(const side of ["r","l"]){
    const f=fixture(`transitions/transition_entrance_${side}_with_white_input.txt`,[22,11]);
    const context=horizontalDeviationContexts(f.template,templates)[0];f.board=new Map(context.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
    f.board=boardMove(f.board,[22,15],[20,13]).board;f.board.set("22,11","queensW");
    const choices=localWhiteMainLineChoices(f.template,f.stateQueen,f.board);
    assert.deepEqual(choices.map(move=>[move.branch,move.to]),[["continue",[22,35]],["repeat",[22,25]]]);
    assert.equal(localWhiteMainLineMove(f.template,f.stateQueen,f.board),null);
    const answer=chooseWhiteQueenRelease(f.board,f);assert.equal(answer.ok,false);assert.equal(answer.status,"authored-choice-required");
    assert.equal(answer.analysis.stage,"authored-white-choice");assert.deepEqual(answer.choices,choices);
    for(const choice of choices){
      assert.equal(legalWhiteReleaseMove(f.board,choice),true);
      assert.deepEqual(whiteReleaseSafety(boardMove(f.board,choice.from,choice.to).board,{...f,stateQueen:choice.to}).violations,[]);
      const selected=localWhiteMainLineMove(f.template,f.stateQueen,f.board,{branch:choice.branch});assert.deepEqual(selected.to,choice.to);
      const reply=chooseWhiteQueenRelease(f.board,{...f,mainLineMove:selected});assert.equal(reply.ok,true);assert.deepEqual(reply.to,choice.to);
    }
  }
});

test("distinct clearance sidesteps preserve entrance protection through every finite Black continuation",async()=>{
  const {auditWhiteQueenRelease}=await import("../../../src/analysis/search/white-queen-release-audit.js");
  const f=fixture("transitions/diagonal_turn_l.txt",[15,15]);f.board=boardMove(f.board,[25,15],[27,13]).board;
  f.limits={maxNodes:64,maxWhiteMoves:48};
  const first=chooseWhiteQueenRelease(f.board,f);assert.equal(first.ok,true);
  assert.deepEqual(first.release.sequence[1].to,[18,12],"the entrance-side square is retained even though22,12 opens the same pawn push");
  replay(f,first);
  const arrangement={id:"distinct-clearance-sidestep",stateQueenOrigin:[15,15],
    setup:[["15,15","queensW"],["25,15",null],["27,13","bishopsB"]]};
  const row=auditWhiteQueenRelease(f.template,[arrangement],{maxNodes:2048,maxEdges:4096,maxPlies:48,maxPlanNodes:64});
  const coverage=row.coverage.arrangementCoverage[0];
  assert.equal(coverage.rootRepliesTested,coverage.rootRepliesTotal);assert.equal(coverage.blackMoves,437);
  assert.equal(coverage.pendingPositions,0);assert.equal(coverage.failures,0);
  assert.ok(coverage.endpoints>0);
  assert.deepEqual(Object.keys(coverage.unresolvedByKind),["external-black-turn-required"],
    "remaining leaves require an actual external Black tempo; no chess pass or complete-game proof is inferred");
  const played=row.cases.filter(item=>item.kind==="first-non-state-queen-move");
  assert.ok(played.length>0);
  for(const item of played){
    const [black,white]=item.witness.slice(-2);
    assert.equal(black.piece,"bishopsB");assert.equal(black.captured,"pawnsW");
    assert.equal(white.piece,"queensW");assert.equal(white.captured,"bishopsB");
    assert.deepEqual(white.to,black.to);
  }
  assert.ok(row.cases.every(item=>["non-state-queen-liberated","first-non-state-queen-move","external-black-turn-required"].includes(item.kind)));
});

test("every White guardian refuses an independently defended gate bishop, including a defender uncovered by capture",()=>{
  for(const [piece,from]of [["queensW",[5,3]],["rooksW",[5,3]],["bishopsW",[3,3]],
    ["pawnsW",[4,4]],["knightsW",[3,4]],["kingsW",[4,5]]]){
    const template={source:"test/defended-gate",width:9,height:9,gateBishopGroups:[[[5,5]]],
      pieces:[[...from,piece],[5,5,"bishopsB"],[6,6,"pawnsB"]]};
    const board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p])),policy=compileWhiteCapturePolicy(template);
    assert.deepEqual(policy.gateBishopOrigins,[[5,5]]);
    assert.equal(chooseWhiteCapture(board,{from:[7,7],to:[5,5],piece:"bishopsB"},policy).ok,false,piece);
    board.delete("6,6");
    const allowed=chooseWhiteCapture(board,{from:[7,7],to:[5,5],piece:"bishopsB"},policy);
    assert.equal(allowed.ok,true,piece);assert.deepEqual(allowed.to,[5,5]);
  }
  const template={source:"test/discovered-gate-defense",width:9,height:9,gateBishopGroups:[[[5,5]]],
    pieces:[[0,5,"rooksB"],[3,5,"rooksW"],[5,5,"bishopsB"]]},board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  assert.equal(chooseWhiteCapture(board,{to:[5,5],piece:"bishopsB"},compileWhiteCapturePolicy(template)).ok,false);
});

test("gate identities include entrance, repeat and lock bishops without adding pawn exceptions",()=>{
  for(const source of ["transitions/transition_entrance_l.txt","transitions/transition_entrance_r.txt",
    "transitions/transition_entrance_l_with_white_input.txt","transitions/transition_entrance_r_with_white_input.txt"]){
    const template=templates.find(t=>t.source===source),policy=compileWhiteCapturePolicy(template);
    assert.ok(policy.gateBishopOrigins.some(origin=>same(origin,[22,15])));
    assert.equal(policy.gateBishopOrigins.some(origin=>same(origin,[39,40])),source.includes("_with_white_input"));
    assert.equal(policy.gateBishopOrigins.some(origin=>same(origin,[43,40])||same(origin,[43,45])),false,"joined wall bishops are not gate actors");
    assert.equal(gateGuardObligations[source],undefined,"identity metadata does not invent a guard-pawn exception");
  }
  const lock=templates.find(t=>t.source==="transitions/bishop_lock.txt");
  assert.deepEqual(compileWhiteCapturePolicy(lock).gateBishopOrigins,[[5,9]]);
  assert.deepEqual(authoredGateBishopGroups(lock.source),[[[5,9]]]);
});

test("the mirrored exit capture chains stop at the first defended gate-bishop capture",()=>{
  const moves=[[[22,14],[19,11]],[[16,14],[14,12]],[[19,11],[20,11]],[[14,12],[16,14]],
    [[19,10],[19,11]],[[16,14],[17,13]],[[20,11],[20,10]],[[17,13],[18,12]]];
  for(const side of ["l","r"]){
    const transform=([x,y])=>[side==="l"?x:44-x,y],origin=transform([22,14]),f=fixture(`transitions/transition_exit_${side}.txt`,origin);
    const policy=compileWhiteCapturePolicy({...f.template,stateQueenOrigins:[origin]});
    for(const [from,to]of moves.map(pair=>pair.map(transform))){
      const applied=boardMove(f.board,from,to);f.board=applied.board;f.history.push(applied.move);if(same(from,f.stateQueen))f.stateQueen=to;
    }
    const forbidden={ok:true,from:transform([19,11]),to:transform([18,12]),piece:"pawnsW",captured:"bishopsB"};
    assert.equal(legalWhiteReleaseMove(f.board,forbidden),true,"ordinary geometry permits the erroneous old capture");
    assert.equal(chooseWhiteCapture(f.board,f.history.at(-1),policy,{history:f.history,excludedOrigins:[origin]}).ok,false);
    const checked=checkReleaseMove(f.board,forbidden,{baseline:compileReleaseInvariants(f.template,
      {gateBishopGroups:gateGuardObligations[f.template.source].bishopGroups}),history:f.history});
    assert.equal(checked.ok,false);assert.ok(checked.violations.some(v=>v.kind==="defended-gate-bishop-capture"));
    const reply=chooseWhiteQueenRelease(f.board,{...f,policy,stateQueenOrigin:origin,limits:{maxNodes:64,maxWhiteMoves:48}});
    assert.ok(!reply.ok||!same(reply.from,forbidden.from)||!same(reply.to,forbidden.to),"the old pawn capture is never played");
  }
});

test("a trapped original Black rook gaining one legal move stops release immediately",()=>{
  const template={source:"test/immobile-rook",width:5,height:5,pieces:[[2,2,"rooksB"],[1,2,"pawnsB"],
    [3,2,"pawnsB"],[2,1,"pawnsB"],[2,3,"pawnsB"],[0,0,"queensW"]]},
    board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p])),baseline=compileReleaseInvariants(template);
  assert.equal(checkReleaseInvariants(board,{baseline}).ok,true);
  const moved=boardMove(board,[3,2],[3,1]),history=[moved.move];
  assert.equal(checkReleaseInvariants(moved.board,{baseline,history}).ok,false);
  const reply=chooseWhiteQueenRelease(moved.board,{template,stateQueen:[0,0],history});
  assert.equal(reply.ok,false);assert.equal(reply.invariantFailure,true);assert.equal(reply.status,"release-invariant-violation");
  assert.ok(reply.analysis.violations.some(v=>v.piece==="rooksB"));
});

test("entrance clearance rejects an old unguarded pawn order and reports its bounded Black-reply coverage",async()=>{
  const f=fixture("transitions/transition_entrance_l.txt",[22,11]);f.limits={maxNodes:64,maxWhiteMoves:48};
  const first=programmed(f.board,f);assert.equal(first.ok,true);
  const oldTail=[{from:[25,9],to:[25,10],piece:"pawnsW",captured:null},
    {from:[25,8],to:[25,9],piece:"pawnsW",captured:null},{from:[26,7],to:[25,8],piece:"queensW",captured:null}];
  const continuation={...first.release,sequence:oldTail,cursor:0,endpoint:oldTail.at(-1)};
  const moves=[[[22,11],[23,10]],[[22,15],[20,17]],[[23,10],[25,10]],[[20,17],[22,15]],[[25,10],[27,10]],[[22,15],[20,13]]];
  for(const [index,[from,to]]of moves.entries()){
    // Retain this legal historical placement without requiring the improved
    // shortest-first planner to choose its unnecessary third pawn capture.
    if(index%2===0)assert.equal(legalWhiteReleaseMove(f.board,{from,to,piece:"queensW"}),true);
    const applied=boardMove(f.board,from,to);f.board=applied.board;f.history.push({...applied.move,side:index%2?"B":"W"});if(same(from,f.stateQueen))f.stateQueen=to;
  }
  // The tempting pawn push is immediately legal and safe, but it blocks the
  // queen's recapture after the bishop moves to the previously cleared hole.
  const blocked=boardMove(f.board,[25,9],[25,10]).board;
  assert.deepEqual(whiteReleaseSafety(blocked,f).violations,[]);
  const deviation=boardMove(blocked,[20,13],[23,10]).board;
  assert.ok(whiteReleaseSafety(deviation,f).violations.some(v=>v.kind==="black-piece-can-reach-entrance"));
  assert.equal(legalWhiteReleaseMove(deviation,{from:[27,10],to:[23,10],piece:"queensW"}),false);
  const reply=programmed(f.board,{...f,continuation});assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,[27,10]);assert.equal(reply.piece,"queensW");
  replay(f,{...reply,release:{...reply.release,sequence:reply.release.sequence.slice(reply.release.cursor-1)}});
  const defended=boardMove(f.board,reply.from,reply.to).board,arrived=boardMove(defended,[20,13],[23,10]).board;
  assert.equal(legalWhiteReleaseMove(arrived,{from:reply.to,to:[23,10],piece:"queensW"}),true,"the chosen queen move retains its recapture on the entrance hole");
  const {auditWhiteQueenRelease}=await import("../../../src/analysis/search/white-queen-release-audit.js");
  const row=auditWhiteQueenRelease(f.template,[{id:"guarded-entrance-clearance",stateQueenOrigin:[22,11],setup:[["22,11","queensW"]]}],
    {maxNodes:4096,maxEdges:256,maxPlies:128,maxPlanNodes:64});
  assert.equal(row.coverage.failures,0);assert.equal(row.coverage.blackMoves,256);
  assert.equal(row.coverage.rootRepliesTested,row.coverage.rootRepliesTotal);
  assert.ok(row.coverage.endpoints>0);assert.equal(row.coverage.searchComplete,false);
  assert.ok(row.cases.every(item=>["non-state-queen-liberated","first-non-state-queen-move","external-black-turn-required","unsupported-white-continuation","release-planning-limit","pending-frontier"].includes(item.kind)),
    "unsupported branches and the unexamined frontier remain explicit; this regression is not a complete proof");
});

test("clearance choices are invariant under board insertion order on cold caches",()=>{
  for(const [source,queen]of [["misc/inc_state_middle.txt",[154,17]],
    ["transitions/transition_entrance_l.txt",[22,11]],["transitions/diagonal_turn_l.txt",[15,15]]]){
    const initial=fixture(source,queen);if(source.includes("diagonal"))initial.board=boardMove(initial.board,[25,15],[27,13]).board;
    const answers=[];
    for(const reversed of [false,true]){
      // Distinct immutable template objects ensure no exact-position cache can
      // hide a move-order dependence in the actual candidate generator.
      const template={...initial.template,pieces:initial.template.pieces.map(piece=>[...piece])};
      const entries=[...initial.board],board=new Map(reversed?entries.reverse():entries);
      const reply=chooseWhiteQueenRelease(board,{...initial,template,board,limits:{maxNodes:64,maxWhiteMoves:48}});
      assert.equal(reply.ok,true,reply.reason);answers.push(reply.release.sequence);
    }
    assert.deepEqual(answers[0],answers[1],source);
  }
});

test("an entrance evasion which abandons a cleared hole is rejected as unresolved",()=>{
  const f=fixture("transitions/transition_entrance_l.txt",[22,11]);f.limits={maxNodes:64,maxWhiteMoves:48};
  let continuation=null;
  for(const [index,[from,to]]of [[[22,11],[23,10]],[[22,15],[13,24]],[[23,10],[25,10]],[[13,24],[22,15]],
    [[25,10],[24,9]],[[22,15],[20,13]]].entries()){
    if(index%2===0){const reply=chooseWhiteQueenRelease(f.board,{...f,continuation});assert.equal(reply.ok,true,reply.reason);
      assert.deepEqual([reply.from,reply.to],[from,to]);continuation=reply.release;}
    const applied=boardMove(f.board,from,to);f.board=applied.board;f.history.push(applied.move);if(same(from,f.stateQueen))f.stateQueen=to;
  }
  const oldMove={from:[24,9],to:[26,11],piece:"queensW"},escaped=boardMove(f.board,oldMove.from,oldMove.to),
    arrival=boardMove(escaped.board,[20,13],[23,10]);
  assert.equal(legalWhiteReleaseMove(f.board,oldMove),true,"the old evasion was geometrically legal");
  assert.ok(whiteReleaseSafety(arrival.board,{...f,stateQueen:oldMove.to,history:[...f.history,escaped.move,arrival.move]}).violations
    .some(v=>v.kind==="black-piece-can-reach-entrance"&&same(v.from,[23,10])));
  const reply=chooseWhiteQueenRelease(f.board,{...f,continuation});assert.equal(reply.ok,false);
  assert.equal(reply.status,"inconclusive");assert.ok(reply.reason,"the missing safe continuation remains explicit instead of playing the old evasion");
});
