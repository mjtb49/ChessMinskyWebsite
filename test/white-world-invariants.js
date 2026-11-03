import test from "node:test";
import assert from "node:assert/strict";
import {SparseGame} from "../dist/game.js";
import {PositionStore} from "../dist/position-store.js";
import {compileWhiteCapturePolicy} from "../dist/white-strategy.js";
import {WhiteWorldInvariants} from "../dist/white-world-invariants.js";
import {pieceMobilityOffsets} from "../dist/release-invariants.js";
import {readFile} from "node:fs/promises";
import {WhiteStrategy} from "../dist/white-strategy.js";

function fixture(pieces,extra={}){
  const template={source:"test/world-invariants",width:20,height:20,pieces,...extra};
  const manifest={bounds:{minX:0,minY:0,maxX:19,maxY:19},chunkSize:512,chunks:{"0,0":{file:"memory"}},
    maxComponentWidth:20,maxComponentHeight:20,lines:[],states:[],kings:{white:[],black:[]},markers:{},fiftyMoveRule:false};
  const store=new PositionStore(manifest,[template],"",{"0,0":[[0,0,0,0]]}),game=new SparseGame(store);
  const rules=new WhiteWorldInvariants(store,{policyFor:async t=>compileWhiteCapturePolicy(t)});
  return {template,store,game,rules};
}

test("every initially immobile Black nonpawn is rejected on its first available move, after either side's ply",async()=>{
  for(const piece of ["rooksB","bishopsB","knightsB","queensB","kingsB"]){
    const blockers=pieceMobilityOffsets(piece).map(([dx,dy])=>[5+dx,5+dy,"pawnsB"]);
    const {game,rules}=fixture([[5,5,piece],...blockers,[0,0,"queensW"]]);
    assert.equal((await rules.inspect(game)).ok,true);
    const from=["queensB","kingsB"].includes(piece)?[6,4]:blockers[0].slice(0,2),to=[from[0],from[1]-1];
    game.turn="B";assert.equal((await game.move(from,to)).ok,true);
    const answer=await rules.inspect(game);assert.equal(answer.ok,false,piece);assert.equal(answer.invariantFailure,true);
    assert.equal(answer.analysis.recordedPly,1);const violation=answer.analysis.violations[0];
    assert.equal(violation.piece,piece);assert.deepEqual(violation.origin,[5,5]);
    assert.ok(violation.moves.some(move=>move.to.join()===from.join()),"The newly empty first square is already a violation.");
  }
});

test("a White capture that gives a boxed rook even one recapture is rejected before execution",async()=>{
  const {game,store,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],[8,4,"knightsW"]]);
  let queries=0;const read=store.staticPieceAt.bind(store);store.staticPieceAt=async(...args)=>{queries++;return read(...args);};
  const move={from:[8,4],to:[6,5],piece:"knightsW",captured:"pawnsB"},before=game.snapshot();
  assert.equal(await game.validatePattern(move.piece,move.from,move.to,move.captured),true);
  const rejected=await rules.inspect(game,{move});assert.equal(rejected.ok,false);assert.deepEqual(rejected.analysis.rejectedCandidate,move);
  assert.deepEqual(game.snapshot(),before);assert.equal(game.history.length,0);
  assert.ok(queries<250,"The live check examines changed neighborhoods, not the entire generated board.");
  assert.equal((await game.move(move.from,move.to)).ok,true);assert.equal((await rules.inspect(game)).ok,false);
  assert.equal(game.undo(),true);assert.equal((await rules.inspect(game)).ok,true,"Undo before the violation restores validity.");
});

test("a replacement rook retains its own initially mobile identity after the boxed original was captured",async()=>{
  const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
    [8,5,"rooksB"],[7,4,"knightsW"]]);
  for(const [from,to]of [[[7,4],[5,5]],[[6,5],[6,4]],[[5,5],[7,6]],[[8,5],[5,5]]]){
    assert.equal((await game.move(from,to)).ok,true);assert.equal((await rules.inspect(game)).ok,true);
  }
  assert.equal(await game.pieceAt(5,5),"rooksB");
});

test("world gate-bishop capture checks include distant register defenders outside drawing bounds",async()=>{
  const {game,rules}=fixture([[4,4,"bishopsB"],[4,3,"rooksW"]],{gateBishopGroups:[[[4,4]]]});
  game.dynamic.set("1000,4","rooksB");
  const move={from:[4,3],to:[4,4],piece:"rooksW",captured:"bishopsB"};
  const answer=await rules.inspect(game,{move});assert.equal(answer.ok,false);
  assert.equal(answer.analysis.violations[0].kind,"defended-gate-bishop-capture");
  assert.deepEqual(answer.analysis.violations[0].defenders[0].from,[1000,4]);
  game.dynamic.set("500,4","pawnsW");assert.equal((await rules.inspect(game,{move})).ok,true,"Actual intervening blockers are respected.");
});

test("cancellation does not authorize a move or mutate the game",async()=>{
  const {game,rules}=fixture([[0,0,"queensW"]]),before=game.snapshot();
  const answer=await rules.inspect(game,{move:{from:[0,0],to:[0,1],piece:"queensW",captured:null},isCurrent:()=>false});
  assert.equal(answer.ok,false);assert.equal(answer.cancelled,true);assert.deepEqual(game.snapshot(),before);
});

test("an invalid initial sparse setup cannot be hidden by an unrelated recorded move",async()=>{
  const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],[0,0,"queensW"]]);
  game.removed.add("6,5");assert.equal((await game.move([0,0],[0,1])).ok,true);
  const answer=await rules.inspect(game);assert.equal(answer.ok,false);assert.equal(answer.analysis.setup,true);
  assert.equal(answer.analysis.recordedPly,0);assert.equal(answer.analysis.violations[0].piece,"rooksB");
});

test("removing or relocating the boxed original during setup cannot redefine it as an already-mobile piece",async()=>{
  for(const relocated of [false,true])for(const recorded of [false,true]){
    const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],[0,0,"queensW"]]);
    game.removed.add("5,5");if(relocated)game.dynamic.set("9,9","rooksB");
    if(recorded)assert.equal((await game.move([0,0],[0,1])).ok,true);
    const answer=await rules.inspect(game);assert.equal(answer.ok,false);assert.equal(answer.analysis.setup,true);
    assert.equal(answer.analysis.violations[0].kind,"release-actor-identity-unknown");
    assert.deepEqual(answer.analysis.violations[0].origin,[5,5]);
  }
});

test("an unrecorded gate-bishop relocation cannot bypass the defended-capture rule",async()=>{
  for(const recorded of [false,true]){
    const {game,rules}=fixture([[4,4,"bishopsB"],[8,7,"rooksW"],[9,9,"pawnsB"],[0,0,"queensW"]],
      {gateBishopGroups:[[[4,4]]]});
    game.removed.add("4,4");game.dynamic.set("8,8","bishopsB");
    if(recorded)assert.equal((await game.move([0,0],[0,1])).ok,true);
    const answer=await rules.inspect(game,{move:{from:[8,7],to:[8,8],piece:"rooksW",captured:"bishopsB"}});
    assert.equal(answer.ok,false);assert.equal(answer.analysis.setup,true);
    assert.equal(answer.analysis.violations[0].kind,"release-actor-identity-unknown");
    assert.deepEqual(answer.analysis.violations[0].origin,[4,4]);
  }
});

function componentFixture(template,origin=[0,0]){
  const manifest={bounds:{minX:origin[0],minY:origin[1],maxX:origin[0]+template.width-1,maxY:origin[1]+template.height-1},chunkSize:512,
    chunks:{"0,0":{file:"memory"}},maxComponentWidth:template.width,maxComponentHeight:template.height,lines:[],states:[],
    kings:{white:[],black:[]},markers:{},fiftyMoveRule:false};
  const store=new PositionStore(manifest,[template],"",{"0,0":[[0,0,...origin]]}),game=new SparseGame(store);
  return {game,store,rules:new WhiteWorldInvariants(store,{policyFor:async t=>compileWhiteCapturePolicy(t)})};
}

test("live translated entrances capture the defended bishop on authored square (13,24)",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
  for(const template of templates.filter(t=>/^transitions\/transition_entrance_[rl](?:_with_white_input)?\.txt$/.test(t.source))){
    const origin=[300,100],shift=p=>p.map((n,i)=>n+origin[i]),{game,store,rules}=componentFixture(template,origin),strategy=new WhiteStrategy(store);
    game.turn="B";assert.equal((await game.move(shift([22,15]),shift([13,24]))).ok,true);
    assert.equal((await rules.inspect(game)).ok,true);
    const capture=await strategy.proposeCapture(game);assert.equal(capture.ok,true,capture.reason);
    assert.deepEqual(capture.from,shift([12,23]));assert.deepEqual(capture.to,shift([13,24]));
    assert.equal(capture.authoredCaptureException,"transition-entrance-recapture");
    assert.equal((await rules.inspect(game,{move:capture})).ok,true);
    assert.equal((await strategy.play(game,capture)).ok,true);assert.equal((await rules.inspect(game)).ok,true);
  }
});

test("live translated HALT king and rook shuttles retain the immediate king-capture obligation",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url))),template=templates.find(t=>t.source==="state_caps/halt_state_top.txt");
  for(const origin of [[0,0],[300,100]]){
    const shift=at=>at.map((n,i)=>n+origin[i]),{game,rules}=componentFixture(template,origin);
    for(const [from,to]of [[[25,19],[25,18]],[[25,20],[25,19]],[[25,19],[25,20]],[[25,20],[25,19]]]){
      game.turn="B";assert.equal((await game.move(shift(from),shift(to))).ok,true);assert.equal((await rules.inspect(game)).ok,true);
    }
    assert.equal(game.undo(),true);assert.equal((await rules.inspect(game)).ok,true);
    game.turn="B";assert.equal((await game.move(shift([25,20]),shift([25,19]))).ok,true);
    game.turn="B";assert.equal((await game.move(shift([25,18]),shift([25,17]))).ok,true);assert.equal((await rules.inspect(game)).ok,true);
    assert.equal((await rules.inspect(game,{allowPendingKingCapture:false})).analysis.violations[0].kind,"halt-king-left-shuffle");
    const pawn=template.pieces.find(([x,y,p])=>p==="pawnsW"&&y===template.height-1),
      quiet={from:shift(pawn.slice(0,2)),to:shift([pawn[0],pawn[1]+1]),piece:"pawnsW",captured:null};
    assert.equal(await game.validatePattern(quiet.piece,quiet.from,quiet.to,null),true);
    assert.equal((await rules.inspect(game,{move:quiet})).analysis.violations[0].kind,"halt-king-left-shuffle","A distant White move cannot evade the immediate capture obligation.");
    const capture={from:shift([26,16]),to:shift([25,17]),piece:"pawnsW",captured:"kingsB"};
    assert.equal((await rules.inspect(game,{move:capture})).ok,true);
    assert.equal((await game.move(capture.from,capture.to)).ok,true);assert.equal((await rules.inspect(game)).ok,true);
  }
});

test("live HALT rejects an original rook's earlier outside move even after its return or capture",async()=>{
  const template={source:"state_caps/halt_state_top.txt",width:88,height:36,
    pieces:[[25,20,"rooksB"],[25,19,"kingsB"],[24,20,"pawnsB"],[26,20,"pawnsB"],[25,21,"pawnsB"],[23,18,"queensW"]]};
  for(const captured of [false,true]){
    const {game,rules}=componentFixture(template);
    for(const [from,to]of [[[25,19],[25,18]],[[25,20],[25,19]]]){game.turn="B";assert.equal((await game.move(from,to)).ok,true);}
    assert.equal((await rules.inspect(game)).ok,true,"Availability outside the pair alone is permitted.");
    const outside={from:[25,19],to:[24,19],piece:"rooksB",captured:null};
    assert.equal((await rules.inspect(game,{move:outside})).analysis.violations[0].kind,"halt-rook-left-shuffle");
    game.turn="B";assert.equal((await game.move(outside.from,outside.to)).ok,true);
    game.turn=captured?"W":"B";
    assert.equal((await game.move(captured?[23,18]:[24,19],captured?[24,19]:[25,19])).ok,true);
    const result=await rules.inspect(game);assert.equal(result.ok,false);assert.equal(result.analysis.recordedPly,3);
    assert.equal(result.analysis.violations[0].kind,"halt-rook-left-shuffle");
    assert.deepEqual(result.analysis.violations[0].origin,[25,20]);
    game.undo();game.undo();assert.equal((await rules.inspect(game)).ok,true,"Undo removes the offending history prefix.");
  }
});

test("live entrance exception captures a newly exposed bishop before Black's different moved pawn",async()=>{
  const template={source:"transitions/transition_entrance_r.txt",width:44,height:59,gateBishopGroups:[[[13,24]]],
    pieces:[[13,20,"queensW"],[12,21,"knightsW"],[13,22,"pawnsB"],[13,24,"bishopsB"],[14,25,"pawnsB"]]};
  const {game,store}=componentFixture(template),strategy=new WhiteStrategy(store);game.turn="B";
  assert.equal((await game.move([13,22],[12,21])).ok,true);
  const reply=await strategy.proposeCapture(game);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,[13,20]);assert.deepEqual(reply.to,[13,24]);assert.equal(reply.captured,"bishopsB");
  assert.equal((await strategy.play(game,reply)).ok,true);
});

test("a surviving entrance target is captured after an unrelated Black move in another component",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url))),template=templates.find(t=>t.source==="transitions/transition_entrance_r.txt");
  const {store:fixtureStore}=componentFixture(template);
  const remote={source:"synthetic/remote-pawn",width:5,height:5,pieces:[[0,3,"pawnsB"]]};
  const manifest={...fixtureStore.manifest,chunks:{"0,0":{file:"memory"},"1,0":{file:"memory"}}};
  const store=new PositionStore(manifest,[template,remote],"",{"0,0":[[0,0,0,0]],"1,0":[[1,1,600,0]]}),game=new SparseGame(store);
  game.dynamic.set("22,13","queensW");store.manifest.markers.whiteQueenStart=[22,13];game.turn="B";
  assert.equal((await game.move([22,15],[13,24])).ok,true);
  assert.equal((await game.move([22,13],[22,14])).ok,true,"Manual White play can leave the required capture outstanding.");
  assert.equal((await game.move([600,3],[600,2])).ok,true);
  const strategy=new WhiteStrategy(store),queries=[],original=store.componentsFor.bind(store);
  store.componentsFor=async bounds=>{queries.push(bounds);return original(bounds);};
  const reply=await strategy.proposeCapture(game);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,[12,23]);assert.deepEqual(reply.to,[13,24]);assert.equal(reply.authoredCaptureException,"transition-entrance-recapture");
  assert.ok(queries.every(bounds=>bounds.minX===bounds.maxX&&bounds.minY===bounds.maxY),"Only changed-square/component queries are needed, never a full-board scan.");
});
