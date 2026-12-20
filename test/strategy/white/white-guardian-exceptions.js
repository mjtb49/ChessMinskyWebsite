import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {whiteGuardianExceptions,validateWhiteGuardianExceptions} from "../../../src/strategy/white/white-guardian-exceptions.js";
import {WhiteStrategy,compileWhiteCapturePolicy,chooseWhiteCapture,whiteGuardianSquares,whiteCaptureViolation} from "../../../src/strategy/white/white-strategy.js";
import {chooseWhiteQueenRelease} from "../../../src/strategy/release/white-queen-release.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {WhiteWorldInvariants} from "../../../src/strategy/white/white-world-invariants.js";
import {WhiteGuardianModel,guardianRoleName} from "../../../src/strategy/white/white-guardian-model.js";
import {authoredGateBishopGroups} from "../../../src/strategy/white/white-strategy.js";
import {compileReleaseInvariants,checkReleaseMove,blackDefendersAfterWhiteCapture} from "../../../src/analysis/components/release-invariants.js";
import {compileAuditWhitePolicy,horizontalDeviationContexts} from "../../../src/analysis/search/black-deviation-audit.js";
import {boardMove,finiteMoves} from "../../../src/chess/finite-review-board.js";

test("a long line of moved bishops retains its placement checks and still detects a new obligation",async()=>{
  let queries=0;
  const store={templates:[{source:"transitions/transition_entrance_l.txt",width:44,height:29}],
    componentsFor:async({minX})=>{queries++;return minX<44?[[0,0,0,0]]:[];},
    staticPieceAt:async()=>null};
  const game=new SparseGame(store),white=new WhiteStrategy(store);
  for(let i=100;i<2100;i++)game.dynamic.set(i+",18","bishopsB");
  assert.deepEqual(await white.authoredCaptureTargets(game),[]);
  const initial=queries;
  assert.deepEqual(await white.authoredCaptureTargets(game),[]);
  assert.equal(queries,initial);
  game.dynamic.set("13,24","bishopsB");
  assert.deepEqual(await white.authoredCaptureTargets(game),[[13,24]]);
  assert.equal(queries,initial+1);
  const before=game.snapshot();
  game.dynamic.set("13,24","queensW");
  assert.deepEqual(await white.authoredCaptureTargets(game),[]);
  game.restore(before);
  assert.deepEqual(await white.authoredCaptureTargets(game),[[13,24]]);
  white.dispose();
});

test("JZ (52,43) permits a state-queen capture under multiple defenses without creating a standing obligation",async()=>{
  const source="state_blocks/jz.txt",from=[52,41],to=[52,43],piece="queensW";
  const pieces=[[...to,"bishopsB"],[54,45,"bishopsB"],[51,44,"pawnsB"],[...from,piece],[50,43,"rooksW"],
    [55,46,"pawnsB"],[55,44,"pawnsB"],[53,46,"pawnsB"]];
  const template={source,width:64,height:60,pieces,gateBishopGroups:[[to],[[54,45]]],stateQueenOrigins:[from]};
  const board=new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p])),move={from,to,piece,captured:"bishopsB"};
  const baseline=compileReleaseInvariants(template,{gateBishopGroups:template.gateBishopGroups}),policy=compileWhiteCapturePolicy(template);
  assert.equal(blackDefendersAfterWhiteCapture(board,move).length,2);
  assert.equal(whiteCaptureViolation(board,move,policy,{stateQueen:from}),null);
  assert.equal(checkReleaseMove(board,move,{stateQueen:from,baseline}).ok,true);
  assert.equal(chooseWhiteCapture(board,{pass:true},policy).ok,false,"An unrelated pass does not compel the rook to capture");
  assert.deepEqual(chooseWhiteCapture(board,{piece:"bishopsB",from:[53,42],to},policy).from,[50,43]);
  const regions={bounds:{minX:0,minY:0,maxX:63,maxY:59}};
  const chosen=chooseWhiteQueenRelease(board,{template,regions,stateQueen:from,stateQueenOrigin:from,history:[],policy,baseline,fixedRoutes:true});
  assert.deepEqual([chosen.from,chosen.to,chosen.captured],[from,to,"bishopsB"]);
  const other={...template,source:"test/unexceptional"};
  assert.equal(whiteCaptureViolation(board,move,compileWhiteCapturePolicy(other),{stateQueen:from}).kind,"defended-gate-bishop-capture");
  const joinedPieces=pieces.map(([x,y,p])=>[100+x,200+y,p]),joinedBoard=new Map(joinedPieces.map(([x,y,p])=>[`${x},${y}`,p]));
  const joinedTemplate={source:"test/joined",width:164,height:260,pieces:joinedPieces};
  const context={pieces:joinedPieces,parts:[{...template,offset:[100,200]}],bounds:{minX:100,minY:200,maxX:163,maxY:259}};
  const joined=compileAuditWhitePolicy(joinedTemplate,joinedBoard,context,{stateQueenOrigin:[152,241]});
  assert.deepEqual(joined.unrestrictedCaptureSquares,[[152,243]]);
  assert.equal(whiteCaptureViolation(joinedBoard,{...move,from:[152,241],to:[152,243]},joined,{stateQueen:[152,241]}),null);
  const pawnBoard=new Map(board).set(to.join(),"pawnsB");
  assert.equal(whiteCaptureViolation(pawnBoard,{from,to,piece},policy,{stateQueen:from}),null);
  assert.equal(whiteCaptureViolation(pawnBoard,{from,to,piece},compileWhiteCapturePolicy(other),{stateQueen:from}).kind,"gate-bishop-defends-pawn");
  // The same square permission must follow the JZ placement in the sparse world.
  const manifest={bounds:{minX:100,maxX:163,minY:200,maxY:259},chunkSize:512,chunks:{"0,0":{file:"memory"}},
    maxComponentWidth:64,maxComponentHeight:60,lines:[],states:[],kings:{white:[],black:[]},markers:{whiteQueenStart:[152,241]}};
  for(const t of [template,other]){
    const store=new PositionStore(manifest,[t],"",{"0,0":[[0,0,100,200]]}),game=new SparseGame(store);
    const rules=new WhiteWorldInvariants(store,{policyFor:async component=>compileWhiteCapturePolicy(component)});
    const capture={...move,from:[152,241],to:[152,243]};
    assert.equal((await rules.inspect(game,{move:capture})).ok,t===template);
  }
});

test("the original JZ gate bishop can enter (52,43) with a pawn behind it and both White responses are physical",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const queen=[52,42],target=[52,43],template={...templates.find(t=>t.source==="state_blocks/jz.txt"),stateQueenOrigins:[queen]};
  let board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  assert.equal(board.has(queen.join()),false);board.set(queen.join(),"queensW");
  const bounds={minX:0,maxX:template.width-1,minY:0,maxY:template.height-1},history=[];
  for(const [from,to] of [[[62,55],[57,50]],[[57,50],[58,49]],[[58,49],target]]){
    assert.ok(finiteMoves(from,"bishopsB",board,bounds).has(to.join()));
    const next=boardMove(board,from,to);board=next.board;history.push({...next.move,side:"B"});
  }
  const policy=compileWhiteCapturePolicy(template);
  const move=chooseWhiteQueenRelease(board,{template,stateQueen:queen,stateQueenOrigin:queen,policy,history,fixedRoutes:true});
  assert.deepEqual([move.from,move.to,move.captured],[queen,target,"bishopsB"]);
  assert.ok(blackDefendersAfterWhiteCapture(board,move).some(d=>d.piece==="pawnsB"&&d.from.join()==="51,44"));
  const guardian=chooseWhiteCapture(board,history.at(-1),policy,{history});
  assert.deepEqual([guardian.from,guardian.to],[[51,42],target]);
});

test("every authored exception matches the expected piece in current component geometry",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
  validateWhiteGuardianExceptions(templates);
  const changed=structuredClone(templates),rule=whiteGuardianExceptions[0];
  changed.find(t=>t.source===rule.source).pieces=changed.find(t=>t.source===rule.source).pieces.filter(p=>p[0]!==23||p[1]!==12);
  assert.throws(()=>validateWhiteGuardianExceptions(changed),/no longer matches/);
});

test("transition entrance pawn (23,12) blocks ordinary captures but still takes a terminal king capture",()=>{
  for(const rule of whiteGuardianExceptions.filter(rule=>rule.id==="transition-entrance-stationary-pawn")) {
    const template={source:rule.source,width:44,height:60,pieces:[[23,12,"pawnsW"],[23,11,"rooksW"]]};
    const policy=compileWhiteCapturePolicy(template),actor=policy.actors.findIndex(a=>a.origin.join()==="23,12");
    assert.equal(policy.actors[actor].enabled,false);assert.equal(policy.actors[actor].exceptionId,rule.id);
    assert.match(guardianRoleName(policy.actors[actor]),/ordinary captures excluded/);assert.deepEqual(whiteGuardianSquares(policy,actor),[]);
    for(const captured of ["bishopsB","queensB","kingsB"]) {
      const board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));board.set("22,13",captured);
      const reply=chooseWhiteCapture(board,{piece:captured,from:[21,14],to:[22,13]},policy);
      assert.equal(reply.ok,captured==="kingsB");
      if(captured==="kingsB")assert.deepEqual(reply.from,[23,12]);
      board.delete("22,13");board.set("23,14","queensB");
      assert.equal(chooseWhiteCapture(board,{piece:"queensB",from:[24,14],to:[23,14]},policy).ok,false,"The stationary pawn still blocks its rook");
    }
    const model=new WhiteGuardianModel({template,policy,arrangement:{id:"initial"}});
    model.setFilter("excluded");assert.equal(model.actor.role,"stationary-pawn");assert.match(model.actor.reason,/must remain/);
  }
});

test("both Crossing side pawns are stationary and supply no rook recapture",()=>{
  const pieces=[[20,22,"pawnsW"],[24,22,"pawnsW"]];
  const policy=compileWhiteCapturePolicy({source:"transitions/crossing.txt",width:44,height:47,pieces});
  for(const to of [[21,23],[23,23]]) {
    const board=new Map([...pieces,[...to,"rooksB"]].map(([x,y,p])=>[`${x},${y}`,p]));
    assert.equal(chooseWhiteCapture(board,{piece:"rooksB",from:[22,23],to},policy).ok,false);
  }
  assert.ok(policy.actors.every(a=>!a.enabled&&a.exceptionId==="crossing-stationary-pawn"));
});

test("exceptions do not disable neighboring pawns or unrelated templates",()=>{
  const source=whiteGuardianExceptions[0].source,pieces=[[23,12,"pawnsW"],[21,12,"pawnsW"],[22,13,"bishopsB"]];
  const current=new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p])),move={piece:"bishopsB",from:[21,14],to:[22,13]};
  const policy=compileWhiteCapturePolicy({source,width:44,height:60,pieces});
  assert.deepEqual(chooseWhiteCapture(current,move,policy).from,[21,12]);
  const other=compileWhiteCapturePolicy({source:"Test/ordinary pawn",width:44,height:60,pieces:[pieces[0]]});
  assert.deepEqual(chooseWhiteCapture(current,move,other).from,[23,12]);
});

test("all four entrances capture the defended bishop on (13,24) with their pawn from (12,23)",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  for(const t of templates.filter(t=>/^transitions\/transition_entrance_[rl](?:_with_white_input)?\.txt$/.test(t.source))){
    const initial=new Map(t.pieces.map(([x,y,p])=>[`${x},${y}`,p])),move={from:[22,15],to:[13,24],piece:"bishopsB",captured:null};
    const board=boardMove(initial,move.from,move.to).board,policy=compileWhiteCapturePolicy(t),history=[move];
    const reply=chooseWhiteCapture(board,move,policy,{history});
    assert.equal(reply.ok,true,t.source);assert.deepEqual(reply.from,[12,23]);assert.deepEqual(reply.to,[13,24]);
    assert.equal(reply.authoredCaptureException,"transition-entrance-recapture");
    assert.ok(blackDefendersAfterWhiteCapture(board,reply).some(defender=>defender.piece==="pawnsB"));
    assert.equal(chooseWhiteCapture(board,move,{...policy,captureExceptions:[]},{history}).ok,false,"This is the exact previously rejected capture.");
    const baseline=compileReleaseInvariants(t,{gateBishopGroups:authoredGateBishopGroups(t.source)});
    assert.equal(checkReleaseMove(board,reply,{baseline,history}).ok,true);
    const pawnBoard=new Map(initial);pawnBoard.set("13,24","pawnsB");
    assert.deepEqual(chooseWhiteCapture(pawnBoard,{piece:"pawnsB",to:[13,24]},policy).from,[12,23]);
    const displaced=new Map(board);displaced.delete("13,24");displaced.set("11,24","bishopsB");displaced.set("10,25","pawnsB");
    const otherHistory=[{...move,to:[11,24]}];
    assert.equal(chooseWhiteCapture(displaced,otherHistory[0],policy,{history:otherHistory}).authoredCaptureException,undefined,"The exception is target-specific.");
  }
});

test("joined corridor contexts translate the entrance capture exception with the component",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="transitions/horizontal_white_input_connector.txt");
  for(const context of horizontalDeviationContexts(template,templates)){
    const entrance=context.parts.find(part=>part.source.includes("transition_entrance")),shift=p=>p.map((n,i)=>n+entrance.offset[i]);
    const initial=new Map(context.pieces.map(([x,y,p])=>[`${x},${y}`,p])),move={from:shift([22,15]),to:shift([13,24]),piece:"bishopsB",captured:null};
    const board=boardMove(initial,move.from,move.to).board,policy=compileAuditWhitePolicy(template,initial,context),history=[move];
    const reply=chooseWhiteCapture(board,move,policy,{history});assert.equal(reply.ok,true);assert.deepEqual(reply.from,shift([12,23]));
    const groups=context.parts.flatMap(part=>authoredGateBishopGroups(part.source).map(group=>group.map(p=>p.map((n,i)=>n+part.offset[i]))));
    const baseline=compileReleaseInvariants(template,{initialBoard:initial,parts:context.parts,gateBishopGroups:groups});
    assert.equal(checkReleaseMove(board,reply,{baseline,history}).ok,true);
  }
});
