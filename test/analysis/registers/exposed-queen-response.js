import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {compileWhiteCapturePolicy,chooseWhiteCapture,WhiteStrategy,registerQueenTargetDefense,whiteRegisterQueenCaptureViolation} from "../../../src/strategy/white/white-strategy.js";
import {chooseWhiteQueenReleaseResponse} from "../../../src/strategy/release/white-queen-release-response.js";
import {chooseWhiteQueenRelease} from "../../../src/strategy/release/white-queen-release.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame,lockPlaybackMove} from "../../../src/chess/game.js";
import {BlackDeviationSession} from "../../../src/review/deviations/black-deviation-session.js";
import {createDefenderSafetyContext,originalExposureAt} from "../../../src/strategy/white/exposed-squares.js";
import {appendPieceHistory,preparePieceHistory} from "../../../src/chess/piece-origins.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
const blackInput=templates.find(t=>t.source==="state_blocks/black_input_gate.txt");
const boardOf=t=>new Map(t.pieces.map(([x,y,p])=>[`${x},${y}`,p]));

test("successive register queens use the five authored BLACK input defenders",()=>{
  assert.ok(blackInput);
  const board=boardOf(blackInput),policy=compileWhiteCapturePolicy(blackInput),history=[];
  const defenders=[[44,54,"pawnsW"],[43,53,"queensW"],[42,52,"queensW"],[41,51,"queensW"],[40,50,"queensW"]];
  for(const [x,y,piece] of defenders){
    const black={side:"B",piece:"queensB",from:[46,55],to:[45,55],captured:board.get("45,55")??null};
    board.set("45,55","queensB");history.push(black);
    const reply=chooseWhiteCapture(board,black,policy,{history});
    assert.equal(reply.ok,true);assert.equal(reply.exposedQueenPriority,true);
    assert.deepEqual(reply.from,[x,y]);assert.equal(reply.piece,piece);
    board.delete(`${x},${y}`);board.set("45,55",piece);history.push({...reply,side:"W"});
  }
});

test("king capture outranks exposed capture, which still precedes a release endpoint",()=>{
  const template={source:"test/exposed-priority",width:10,height:10,stateQueenOrigins:[[1,1]],
    pieces:[[1,1,"queensW"],[1,8,"kingsB"],[4,4,"pawnsW"]]};
  const board=boardOf(template),policy=compileWhiteCapturePolicy(template);
  const last={side:"B",piece:"queensB",from:[9,5],to:[5,5]};board.set("5,5","queensB");
  const terminal=chooseWhiteCapture(board,last,policy,{history:[last]});
  assert.equal(terminal.captured,"kingsB");assert.deepEqual(terminal.to,[1,8]);
  assert.equal(chooseWhiteQueenReleaseResponse(board,{template,guardianCapture:{ok:true,exposedQueenPriority:true},stateQueen:[1,1],history:[last]}).reply.captured,"kingsB");
  board.delete("1,8");const reply=chooseWhiteCapture(board,last,policy,{history:[last]});
  assert.equal(reply.exposedQueenPriority,true);assert.deepEqual(reply.from,[4,4]);
  const release=chooseWhiteQueenReleaseResponse(board,{template,guardianCapture:reply,stateQueen:[1,1],history:[last]}).reply;
  assert.equal(release,reply);
});

test("live sparse response immediately captures a vulnerable exposed register queen",async()=>{
  const local={source:"test/exposed-live",width:10,height:10,pieces:[[4,4,"pawnsW"],[9,5,"queensB"]]};
  const manifest={bounds:{minX:0,minY:0,maxX:10,maxY:10},chunkSize:64,maxComponentWidth:10,maxComponentHeight:10,
    chunks:{"0,0":{file:"memory"}},lines:[],registerRays:{},states:[],fiftyMoveRule:false,
    markers:{registerQueens:[[9,5]]},kings:{white:[],black:[]}};
  const store=new PositionStore(manifest,[local],"",{"0,0":[[0,0,0,0]]}),game=new SparseGame(store),strategy=new WhiteStrategy(store);
  const invariants=await strategy.worldInvariants();
  assert.equal(await invariants.remainingRegisterQueens(game),1);
  game.turn="B";assert.equal((await game.move([9,5],[5,5])).ok,true);
  const proposal=await strategy.propose(game);
  assert.equal(proposal.ok,true,proposal.reason);assert.equal(proposal.exposedQueenPriority,true);
  assert.deepEqual(proposal.from,[4,4]);assert.equal((await strategy.play(game,proposal)).ok,true);
  assert.equal(await game.pieceAt(5,5),"pawnsW");
  assert.equal(await invariants.remainingRegisterQueens(game),0);
});

test("sandbox still permits a register queen and immediately uses its exposed defender",()=>{
  const template={source:"test/exposed-sandbox",width:10,height:10,pieces:[[4,4,"pawnsW"]]};
  const session=new BlackDeviationSession({template,queenBudget:1,arrangement:{id:"queen",setup:[["9,5","queensB"]]}});
  assert.equal(session.remainingRegisterQueens,1);
  const result=session.play([9,5],[5,5]);
  assert.equal(result.ok,true,result.message);assert.deepEqual(result.turn.white.from,[4,4]);
  assert.equal(session.board.get("5,5"),"pawnsW");assert.equal(result.turn.white.captured,"queensB");
  assert.equal(session.remainingRegisterQueens,0);
  session.undo();assert.equal(session.remainingRegisterQueens,1);
  session.redo();assert.equal(session.remainingRegisterQueens,0);
});

test("original defended classification survives a used defender and the remaining queen budget drops",()=>{
  const policy=compileWhiteCapturePolicy(blackInput),board=boardOf(blackInput),history=[];
  for(let attack=0;attack<3;attack++){
    const last={side:"B",piece:"queensB",from:[46,55],to:[45,55],captured:board.get("45,55")??null};
    board.set("45,55","queensB");history.push(last);
    const defense=registerQueenTargetDefense(board,last.to,policy,{history,remainingQueenBudget:3-attack});
    assert.equal(defense.originalClassification,"defended");assert.equal(defense.originalDefenders.length,5);
    assert.equal(defense.currentCaptureUnsafe,false);assert.equal(defense.practicalDefendersSufficient,true);
    assert.equal(defense.practicalChain.defenders.length,3-attack);
    const reply=chooseWhiteCapture(board,last,policy,{history,remainingQueenBudget:3-attack});
    assert.equal(reply.ok,true,reply.reason);assert.equal(reply.exposedQueenPriority,true);
    assert.equal(whiteRegisterQueenCaptureViolation(board,reply,policy,{history,remainingQueenBudget:3-attack}),null);
    board.delete(reply.from.join(","));board.set("45,55",reply.piece);history.push({...reply,side:"W"});
  }
});

test("a replacement White piece on the next designated square precedes an unrelated closer defender",()=>{
  const template={source:"test/replacement-defender",width:10,height:10,pieces:[
    [5,5,"pawnsW"],[4,4,"queensW"],[3,3,"queensW"],[2,2,"queensW"],[1,1,"queensW"],
    [7,1,"bishopsW"],[8,5,"rooksW"],
  ]},policy=compileWhiteCapturePolicy(template),board=boardOf(template),history=[];
  const move=(from,to,piece,captured=null)=>{
    board.delete(from.join(","));board.set(to.join(","),piece);
    history.push({side:piece.endsWith("W")?"W":"B",from,to,piece,captured});
  };
  move([9,6],[6,6],"queensB");move([5,5],[6,6],"pawnsW","queensB");
  move([4,9],[4,4],"queensB","queensW");move([7,1],[4,4],"bishopsW","queensB");
  move([8,5],[6,5],"rooksW");move([9,6],[6,6],"queensB","pawnsW");
  let reply=chooseWhiteCapture(board,history.at(-1),policy,{history,remainingQueenBudget:1});
  assert.equal(reply.ok,true,reply.reason);assert.equal(reply.exposedQueenPriority,true);
  assert.deepEqual(reply.from,[4,4]);assert.equal(reply.piece,"bishopsW");
  board.delete("4,4");
  reply=chooseWhiteCapture(board,history.at(-1),policy,{history,remainingQueenBudget:1});
  assert.deepEqual(reply.from,[3,3],"An absent replacement advances to designated defender 3");
  board.set("4,4","pawnsW");
  reply=chooseWhiteCapture(board,history.at(-1),policy,{history,remainingQueenBudget:1});
  assert.deepEqual(reply.from,[6,5],"An illegal replacement does not invent a move through its occupied square");
});

test("sandbox queen capture of an occupied White square returns its legal White response without throwing",()=>{
  const template={source:"test/sandbox-occupied-exposure",width:5,height:5,pieces:[[1,1,"pawnsW"],[2,2,"pawnsW"]]};
  const session=new BlackDeviationSession({template,queenBudget:1,arrangement:{id:"occupied",setup:[["2,-1","queensB"]]}});
  const result=session.play([2,-1],[2,2]);
  assert.equal(result.ok,true,result.message);assert.equal(result.turn.black.captured,"pawnsW");
  assert.deepEqual(result.turn.white.from,[1,1]);assert.equal(result.turn.white.captured,"queensB");
});

for(const count of [6,7])test(`a copied policy keeps designated square ${count} ahead of a nearer fallback`,()=>{
  const queens=Array.from({length:count},(_,i)=>[i,i,"queensW"]);
  const pawns=[[count+1,count+1,"pawnsB"]];
  if(count===7)pawns.push([count-1,count+1,"pawnsB"]);
  const original={source:"test/exposed-copy",width:11,height:11,pieces:[...queens,...pawns,[count+2,count-1,"rooksW"]]};
  // All but the last designated square are vacant in this phase. A rook
  // has moved next to the target and both original diagonals are clear.
  const phase={...original,pieces:[[0,0,"queensW"],...pawns.map(([x,y,piece])=>[x,y-1,piece]),[count,count-1,"rooksW"]],exposureTemplate:original};
  const policy=compileWhiteCapturePolicy(phase),board=boardOf(phase);
  const last={side:"B",piece:"queensB",from:[count,10],to:[count,count]};board.set(last.to.join(","),"queensB");
  for(const copy of [{...policy},structuredClone(policy)]){
    const reply=chooseWhiteCapture(board,last,copy,{history:[last],remainingQueenBudget:1});
    assert.equal(reply.exposedQueenPriority,true);assert.deepEqual(reply.from,[0,0]);
  }
});

test("live White leaves a whole-chain unsafe queen even when one isolated bishop capture is safe",async()=>{
  const local={source:"test/exposed-rook-blockade",width:10,height:10,pieces:[
    [3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],
    [2,2,"pawnsW"],[3,1,"pawnsW"],[4,2,"pawnsW"],[5,1,"bishopsW"],[9,2,"queensB"]]};
  const manifest={bounds:{minX:0,minY:0,maxX:10,maxY:10},chunkSize:64,maxComponentWidth:10,maxComponentHeight:10,
    chunks:{"0,0":{file:"memory"}},lines:[],registerRays:{},states:[],fiftyMoveRule:false,
    markers:{registerQueens:[[9,2]]},kings:{white:[],black:[]}};
  const store=new PositionStore(manifest,[local],"",{"0,0":[[0,0,0,0]]}),game=new SparseGame(store),strategy=new WhiteStrategy(store);
  game.turn="B";assert.equal((await game.move([9,2],[4,2])).ok,true);
  const reply=await strategy.propose(game);
  assert.equal(reply.ok,false);assert.notEqual(reply.exposedQueenPriority,true);assert.notEqual(reply.invariantFailure,true);
  assert.equal(await game.pieceAt(4,2),"queensB");
  const forbidden=await (await strategy.worldInvariants()).inspect(game,{move:{from:[5,1],to:[4,2],piece:"bishopsW",captured:"queensB"}});
  assert.equal(forbidden.ok,false);assert.equal(forbidden.analysis.violations[0].kind,"unsafe-exposed-queen-capture");
  assert.equal(await game.pieceAt(3,1),"pawnsW","The pawn blocking Black's rook remains in place");
});

test("a register on the BLACK input prompt needs live safety even without original White control",()=>{
  const template={...blackInput},board=boardOf(template),policy=compileWhiteCapturePolicy(template);
  const target=[35,48],from=[31,44];
  board.set(target.join(),"queensB");
  board.set(from.join(),"queensW");
  const current=registerQueenTargetDefense(board,target,policy);
  assert.equal(current.originallyExposed,false);
  assert.ok(current.captureChecks.some(check=>check.ok&&check.capture.from.join()===from.join()));
  assert.equal(originalExposureAt(template,target),null,"no need to analyze all other squares");
  board.set("39,42","queensB");
  assert.ok(registerQueenTargetDefense(board,[39,42],policy).unsafeInOriginalPosition);
  assert.deepEqual(registerQueenTargetDefense(board,target,policy),current);
});

test("indexed register defense retains an early rook excursion or capture across a translated history",()=>{
  const template={source:"test/trapped-rook.txt",width:10,height:10,pieces:[[4,4,"rooksB"],
    [3,4,"pawnsB"],[5,4,"pawnsB"],[4,3,"pawnsB"],[4,5,"pawnsB"]]};
  const board=boardOf(template),origin=[104,204],offset=[100,200];
  const compare=(history,lookup=preparePieceHistory(history))=>{
    const options={board,history,historyOffset:offset};
    const full=createDefenderSafetyContext(template,options);
    const indexed=createDefenderSafetyContext(template,{...options,lookup});
    assert.equal(indexed.protectedActorCount,full.protectedActorCount);
    assert.deepEqual(indexed.check(board,new Set()),full.check(board,new Set()));
    return indexed;
  };
  const history=Array.from({length:6200},(_,i)=>({from:[i%2,0],to:[1-i%2,0],piece:"queensB",captured:null}));
  const initial=preparePieceHistory(history);
  assert.ok(initial.firstTouchBlock([origin])>6000);
  assert.equal(compare(history,initial).protectedActorCount,1);
  const capture={from:[104,210],to:origin,piece:"queensW",captured:"rooksB"};
  const branch=appendPieceHistory(history,capture,initial);
  assert.equal(compare(branch.history,branch.lookup).protectedActorCount,0);
  // A speculative interception and recapture share a read-only history.
  // No array slice is available, even when the touched actor is in the tail.
  const game=new SparseGame({manifest:{}});
  game.compactUndo=true;
  for(let i=0;i<2048;i++){
    const [a,b]=i%4<2?[0,1]:[1,0];
    assert.ok(game.recordedMove([a,i%2],[b,i%2],i%2?"queensB":"queensW").ok);
    lockPlaybackMove(game.history.at(-1));
  }
  const first=appendPieceHistory(game.history,capture,preparePieceHistory(game.history),true);
  const second=appendPieceHistory(first.history,{from:[104,203],to:origin,piece:"rooksB",captured:"queensW"},first.lookup,true);
  assert.equal(Array.isArray(second.history),false);
  assert.equal(compare(second.history,second.lookup).protectedActorCount,0);
  history[4095]={from:origin,to:[105,204],piece:"rooksB",captured:null};
  history[4096]={from:[105,204],to:origin,piece:"rooksB",captured:null};
  const back=compare(history);
  assert.ok(back.check(board,new Set()).violations.some(v=>v.kind==="initially-immobile-black-piece-moved"));
  history[4095]=capture;
  history[4096]={from:[104,203],to:origin,piece:"rooksB",captured:"queensW"};
  assert.equal(compare(history).protectedActorCount,0,"a replacement cannot inherit the original rook's identity");
});

test("the four BLACK anchors govern current finite White responses",()=>{
  const policy=compileWhiteCapturePolicy(blackInput);
  for(const [target,classification]of [[[39,42],"unsafe"],[[38,41],"defended"],[[35,49],"vulnerable"]]){
    const board=boardOf(blackInput),last={side:"B",piece:"queensB",from:[target[0],-1],to:target,captured:board.get(target.join(","))??null};
    board.set(target.join(","),"queensB");
    const defense=registerQueenTargetDefense(board,target,policy,{history:[last]});assert.equal(defense.classification,classification);
    const reply=chooseWhiteCapture(board,last,policy,{history:[last]});
    if(classification==="unsafe"){assert.equal(reply.ok,false);assert.notEqual(reply.exposedQueenPriority,true);}
    else{assert.equal(reply.ok,true,reply.reason);assert.equal(reply.exposedQueenPriority,true);assert.deepEqual(reply.to,target);}
  }
  const board=boardOf(blackInput);board.set("31,43","queensB");
  assert.equal(registerQueenTargetDefense(board,[31,43],policy).originallyExposed,false);
});

test("live actual arrivals follow BLACK's unsafe, defended and vulnerable categories",async()=>{
  for(const [from,to,shouldCapture]of [[[39,-499],[39,42],false],[[543,-464],[38,41],true],[[35,48],[35,49],true]]){
    const manifest={bounds:{minX:-600,minY:-600,maxX:600,maxY:600},chunkSize:256,maxComponentWidth:blackInput.width,maxComponentHeight:blackInput.height,
      chunks:{"0,0":{file:"memory"}},lines:[],registerRays:{},states:[],fiftyMoveRule:false,
      markers:{registerQueens:[from]},kings:{white:[],black:[]}};
    const store=new PositionStore(manifest,[blackInput],"",{"0,0":[[0,0,0,0]]}),game=new SparseGame(store),strategy=new WhiteStrategy(store);
    game.applySparseMove(from,from,"queensB",null);game.turn="B";
    assert.equal((await game.move(from,to)).ok,true,`actual arrival ${from}->${to}`);
    const reply=await strategy.propose(game);
    if(shouldCapture){assert.equal(reply.ok,true,reply.reason);assert.equal(reply.exposedQueenPriority,true);assert.deepEqual(reply.to,to);}
    else{assert.equal(reply.ok,false);assert.notEqual(reply.exposedQueenPriority,true);assert.equal(await game.pieceAt(...to),"queensB");}
  }
});

test("an unsafe latest queen neither hides another exposed queen nor blocks an unrelated king capture",()=>{
  const template={source:"test/multiple-exposed",width:12,height:12,pieces:[
    [3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],
    [2,2,"pawnsW"],[3,1,"pawnsW"],[4,2,"pawnsW"],[5,1,"bishopsW"],
    [8,8,"pawnsW"],[0,0,"rooksW"],[0,10,"kingsB"],
  ]},policy=compileWhiteCapturePolicy(template),board=boardOf(template);
  const earlier={side:"B",from:[11,9],to:[9,9],piece:"queensB",captured:null},last={side:"B",from:[11,2],to:[4,2],piece:"queensB",captured:"pawnsW"};
  board.set("9,9","queensB");board.set("4,2","queensB");
  const terminal=chooseWhiteCapture(board,last,policy,{history:[earlier,last]});
  assert.equal(terminal.captured,"kingsB");assert.deepEqual(terminal.to,[0,10]);board.delete("0,10");
  const reply=chooseWhiteCapture(board,last,policy,{history:[earlier,last]});
  assert.equal(reply.exposedQueenPriority,true);assert.deepEqual(reply.to,[9,9]);
  board.delete("9,9");board.set("0,10","kingsB");const king=chooseWhiteCapture(board,last,policy,{history:[last]});
  assert.equal(king.ok,true,king.reason);assert.equal(king.captured,"kingsB");assert.deepEqual(king.to,[0,10]);
});

test("release candidates and an injected response cannot bypass the unsafe queen ban",()=>{
  const template={source:"test/release-unsafe",width:10,height:10,stateQueenOrigins:[[0,0]],pieces:[
    [0,0,"queensW"],[3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],
    [2,2,"pawnsW"],[3,1,"pawnsW"],[4,2,"pawnsW"],[5,1,"bishopsW"],
  ]},policy=compileWhiteCapturePolicy(template),board=boardOf(template);
  const last={side:"B",from:[9,2],to:[4,2],piece:"queensB",captured:"pawnsW"},history=[last];board.set("4,2","queensB");
  const offered={ok:true,from:[5,1],to:[4,2],piece:"bishopsW",captured:"queensB",exposedQueenPriority:true};
  assert.equal(whiteRegisterQueenCaptureViolation(board,offered,policy,{history}).kind,"unsafe-exposed-queen-capture");
  const options={template,policy,stateQueen:[0,0],stateQueenOrigin:[0,0],history,guardianCapture:offered,limits:{maxNodes:1,maxWhiteMoves:2}};
  const reply=chooseWhiteQueenRelease(board,options);
  assert.equal(reply.ok&&reply.to.join(",")==="4,2",false,"The planner must discard the unsafe offered guardian");
  const injected=chooseWhiteQueenReleaseResponse(board,options,{choose:()=>offered}).reply;
  assert.equal(injected.ok,false);assert.equal(injected.status,"unsafe-exposed-queen-capture");assert.equal(board.get("4,2"),"queensB");
});

test("transition and single-piece components do not acquire an exposed-target capture ban",()=>{
  for(const source of ["transitions/exposure-excluded.txt","single_pieces/exposure-excluded.txt"]){
    const template={source,width:10,height:10,pieces:[
      [3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],
      [2,2,"pawnsW"],[3,1,"pawnsW"],[4,2,"pawnsW"],[5,1,"bishopsW"],
    ]},board=boardOf(template),policy=compileWhiteCapturePolicy(template);board.set("4,2","queensB");
    assert.equal(registerQueenTargetDefense(board,[4,2],policy),null);
    assert.equal(whiteRegisterQueenCaptureViolation(board,{from:[5,1],to:[4,2],piece:"bishopsW",captured:"queensB"},policy),null);
  }
});

test("a distant exterior queen capture cannot enable a pawn to free the capturer's boxed rook",async()=>{
  const local={source:"test/distant-register-capture",width:10,height:10,pieces:[
    [3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],[3,1,"queensW"],
  ]},from=[15,2],to=[15,1];
  const manifest={bounds:{minX:0,minY:0,maxX:20,maxY:10},chunkSize:64,maxComponentWidth:10,maxComponentHeight:10,
    chunks:{"0,0":{file:"memory"}},lines:[],registerRays:{},states:[],fiftyMoveRule:false,
    markers:{registerQueens:[from]},kings:{white:[],black:[]}};
  const store=new PositionStore(manifest,[local],"",{"0,0":[[0,0,0,0]]}),game=new SparseGame(store),strategy=new WhiteStrategy(store);
  game.applySparseMove(from,from,"queensB",null);game.turn="B";assert.equal((await game.move(from,to)).ok,true);
  const capture={from:[3,1],to,piece:"queensW",captured:"queensB"},rules=await strategy.worldInvariants();
  const checked=await rules.inspect(game,{move:capture});
  assert.equal(checked.ok,false);assert.equal(checked.analysis.violations[0].kind,"unsafe-register-queen-capture-reply");
  assert.deepEqual(checked.analysis.violations[0].blackReply.from,[3,2]);assert.deepEqual(checked.analysis.violations[0].blackReply.to,[3,1]);
  const reply=await strategy.propose(game);assert.equal(reply.ok,false);assert.notEqual(reply.invariantFailure,true);assert.notEqual(reply.exposedQueenPriority,true);
  assert.equal(await game.pieceAt(...to),"queensB");assert.equal(await game.pieceAt(3,1),"queensW");
});

test("a distant marching queen can take a register when the only local defender must maintain a blockade",async()=>{
  const gate={source:"test/blocked-guardian",width:10,height:10,pieces:[
    [3,7,"rooksB"],[2,7,"pawnsB"],[4,7,"pawnsB"],[3,6,"pawnsB"],[3,8,"pawnsB"],
    [2,6,"pawnsW"],[3,5,"pawnsW"],[4,6,"pawnsW"],[5,5,"bishopsW"],[7,6,"knightsW"],
    [6,4,"queensW"],[7,3,"queensW"],[8,2,"queensW"],[9,1,"queensW"],
  ]};
  const wall={source:"test/distant-wall",width:3,height:3,pieces:[[1,1,"queensW"]]};
  const register={source:"single_pieces/register",width:1,height:1,pieces:[[0,0,"queensB"]]};
  const manifest={bounds:{minX:0,minY:-16,maxX:18,maxY:10},chunkSize:64,maxComponentWidth:10,maxComponentHeight:10,
    chunks:{"0,0":{file:"upper"},"0,-1":{file:"lower"}},lines:[],states:[],overview:{components:[],walls:[]},
    markers:{registerQueens:[[18,6]],whiteQueenStart:[2,10]},kings:{white:[],black:[]}};
  const chunks={"0,0":[[0,0,0,0],[1,2,18,6]],"0,-1":[[2,1,3,-16]]};
  const game=new SparseGame(new PositionStore(manifest,[gate,wall,register],"",chunks)),strategy=new WhiteStrategy(game.store);
  // A knight replaces the safe bishop and blocks all four queens behind it.
  const target=[4,6],from=[4,-16];
  for(const [a,b] of [[[4,-15],from],[[18,6],[18,5]],[[5,5],[8,8]],[[18,5],[18,6]],[[7,6],[5,5]],[[18,6],target]]){
    const played=await game.move(a,b);assert.ok(played.ok,played.message);
  }
  const rules=await strategy.worldInvariants(),[context]=await rules.queenTargetDefenses(game,target);
  assert.equal(context.defense.originalClassification,"defended");
  assert.equal(context.defense.currentCaptureUnsafe,true,"The finite component has just one remaining attacker, its unsafe pawn");
  const local={from:[3,5],to:target,piece:"pawnsW",captured:"queensB"};
  assert.equal((await rules.inspect(game,{move:local})).ok,false);
  const reply=await strategy.propose(game);
  assert.ok(reply.ok,reply.reason);assert.deepEqual([reply.from,reply.to,reply.captured],[from,target,"queensB"]);
  assert.ok((await strategy.play(game,reply)).ok);
  assert.equal(await game.pieceAt(3,5),"pawnsW");
});
