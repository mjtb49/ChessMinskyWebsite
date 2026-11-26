import test from "node:test";
import assert from "node:assert/strict";
import {finiteMoves} from "../../../src/chess/finite-review-board.js";
import {
  createRegisterQueenAuditModel,registerQueenBoard,applyRegisterQueenAuditMove,
  chooseRegisterQueenWhiteReply,checkRegisterQueenAuditState,
  registerQueenTurnRelevance,registerQueenAuditStateKey,
} from "../../../src/analysis/search/register-queen-audit.js";

const key=point=>point.join(",");
function modelFor({pieces=[],initialQueens=[],interior=[]}={}){
  const template={source:"test/trusted-register-locality.txt",width:40,height:40,pieces:[[0,1,"rooksW"],...pieces]};
  const bounds={minX:0,minY:0,maxX:39,maxY:39};
  return createRegisterQueenAuditModel(template,{maxQueens:3,initialQueens},{regions:{bounds,interior:new Set(interior.map(key)),corridors:new Set(),boundary:new Set(),interiorAreas:[]}});
}
function blackMove(model,state,from,to,{deploy=false}={}){
  const board=registerQueenBoard(model,state);
  return applyRegisterQueenAuditMove(model,state,{side:"B",from,to,piece:deploy?"queensB":board.get(key(from)),captured:board.get(key(to))??null,...(deploy?{deploy:true,registerQueen:true}: {registerQueen:board.actorAt(key(from))?.register===true})});
}
function response(model,state){
  assert.equal(checkRegisterQueenAuditState(model,state).ok,true);
  const reply=chooseRegisterQueenWhiteReply(model,state);assert.equal(reply.ok,true);
  const after=applyRegisterQueenAuditMove(model,state,reply);assert.equal(checkRegisterQueenAuditState(model,after).ok,true);return after;
}
function firstFocus(model){
  const afterBlack=blackMove(model,model.root,[-2,0],[0,0],{deploy:true}),afterWhite=response(model,afterBlack);
  assert.equal(afterWhite.history.at(-1).captured,"queensB");
  const relevance=registerQueenTurnRelevance(model,model.root,afterBlack,afterWhite);
  assert.equal(relevance.prune,false);assert.ok(relevance.anchor.length);
  return {...afterWhite,focusAnchor:relevance.anchor};
}

test("trusted locality accepts a distant new queen's continuation despite a possible later return",()=>{
  const model=modelFor(),before=firstFocus(model),afterBlack=blackMove(model,before,[20,-2],[20,20],{deploy:true}),afterWhite=response(model,afterBlack);
  assert.equal(afterWhite.history.at(-1).pass,true);
  const relevance=registerQueenTurnRelevance(model,before,afterBlack,afterWhite);
  assert.equal(relevance.prune,true);assert.ok(relevance.minimumDistance>15);
  // This future move has not happened. Its possibility alone is deliberately
  // outside the author's accepted immediate radius rule.
  assert.ok(finiteMoves([20,20],"queensB",registerQueenBoard(model,afterWhite),model.bounds,true).has("0,0"));
});

test("the trusted radius includes distance 15 and excludes an otherwise unrelated distance 16",()=>{
  const model=modelFor(),before=firstFocus(model);
  for(const distance of [15,16]){
    const afterBlack=blackMove(model,before,[distance,-2],[distance,distance],{deploy:true}),afterWhite=response(model,afterBlack);
    assert.equal(afterWhite.history.at(-1).pass,true);
    const relevance=registerQueenTurnRelevance(model,before,afterBlack,afterWhite);
    assert.equal(relevance.prune,distance===16);
    if(distance===16)assert.equal(relevance.minimumDistance,16);
  }
});

test("trusted locality also applies to a previously admitted queen's distant quiet move",()=>{
  const model=modelFor({initialQueens:[[41,20]]}),before=firstFocus(model),afterBlack=blackMove(model,before,[41,20],[20,20]),afterWhite=response(model,afterBlack);
  assert.equal(afterBlack.history.at(-1).deploy,undefined);
  const relevance=registerQueenTurnRelevance(model,before,afterBlack,afterWhite);
  assert.equal(relevance.prune,true);
  assert.ok(!relevance.footprint.affectedQueenMoves.some(item=>key(item.from)==="41,20"),"The moved queen is not a stationary dependency");
});

test("a distant sacrifice stays relevant when its actual White capturer starts near the focus",()=>{
  const model=modelFor(),before=firstFocus(model),afterBlack=blackMove(model,before,[30,-2],[30,0],{deploy:true}),afterWhite=response(model,afterBlack);
  assert.deepEqual(afterWhite.history.at(-1).from,[0,0]);assert.deepEqual(afterWhite.history.at(-1).actorOrigin,[0,1]);
  const relevance=registerQueenTurnRelevance(model,before,afterBlack,afterWhite);
  assert.equal(relevance.prune,false);assert.ok(relevance.footprint.squares.some(at=>key(at)==="0,0"));
});

test("a relocated White capturer retains its original near-focus dependency",()=>{
  const model=modelFor(),focused=firstFocus(model),second=blackMove(model,focused,[30,-2],[30,0],{deploy:true}),before=response(model,second);
  assert.deepEqual(before.history.at(-1).to,[30,0]);
  const afterBlack=blackMove(model,before,[-2,30],[30,30],{deploy:true}),afterWhite=response(model,afterBlack),reply=afterWhite.history.at(-1);
  assert.deepEqual(reply.from,[30,0]);assert.deepEqual(reply.to,[30,30]);assert.deepEqual(reply.actorOrigin,[0,1]);
  const relevance=registerQueenTurnRelevance(model,before,afterBlack,afterWhite);
  assert.equal(relevance.prune,false);assert.ok(relevance.footprint.identityOrigins.some(at=>key(at)==="0,1"));
});

test("a far queen blocking a stationary near-focus queen ray stays relevant",()=>{
  const model=modelFor({initialQueens:[[-2,10]]}),before=firstFocus(model),afterBlack=blackMove(model,before,[30,-2],[30,10],{deploy:true}),afterWhite=response(model,afterBlack);
  const relevance=registerQueenTurnRelevance(model,before,afterBlack,afterWhite);
  assert.equal(relevance.prune,false);
  assert.ok(relevance.footprint.affectedQueenMoves.some(item=>key(item.from)==="-2,10"));
});

test("originally blocked pawn moves and abstract passes remain unrestricted away from the focus",()=>{
  const model=modelFor({pieces:[[30,20,"pawnsB"],[30,19,"pawnsW"]]}),focused=firstFocus(model);
  assert.ok(model.eligiblePawnIds.has("original:30,20"));
  const sacrifice=blackMove(model,focused,[31,-2],[31,20],{deploy:true}),opened=response(model,sacrifice);
  assert.deepEqual(opened.history.at(-1).from,[30,19]);
  const afterPawn=blackMove(model,opened,[30,20],[30,19]),afterWhite=response(model,afterPawn);
  assert.equal(registerQueenTurnRelevance(model,opened,afterPawn,afterWhite).prune,false);
  const afterPass=applyRegisterQueenAuditMove(model,afterWhite,{side:"B",kind:"pass",pass:true}),whitePass=response(model,afterPass);
  assert.equal(registerQueenTurnRelevance(model,afterWhite,afterPass,whitePass).prune,false);
});

test("a distant actual interior arrival fails before a possible White response or locality decision",()=>{
  const model=modelFor({interior:[[30,10]]}),before=firstFocus(model),afterBlack=blackMove(model,before,[30,-2],[30,10],{deploy:true});
  const checked=checkRegisterQueenAuditState(model,afterBlack);
  assert.equal(checked.ok,false);assert.equal(checked.violations[0].kind,"register-queen-entered-interior");
  assert.equal(checked.violations[0].movePlayed,true);
  assert.equal(afterBlack.history.at(-1).side,"B");
  assert.notEqual(registerQueenAuditStateKey(before),registerQueenAuditStateKey({...before,focusAnchor:[[30,10]]}),"Focus is part of transposition identity");
});
