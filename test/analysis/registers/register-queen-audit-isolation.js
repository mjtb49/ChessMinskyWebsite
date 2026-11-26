import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {finiteMoves} from "../../../src/chess/finite-review-board.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {
  createRegisterQueenAuditModel,registerQueenBoard,registerQueenBlackReplies,
  applyRegisterQueenAuditMove,checkRegisterQueenAuditState,chooseRegisterQueenWhiteReply,
  registerQueenAuditStateKey,auditRegisterQueenAttacks,
} from "../../../src/analysis/search/register-queen-audit.js";

const key=point=>point.join(",");
const fixture=(pieces,{source="test/register-isolation.txt",width=5,height=5}={})=>({source,width,height,pieces});
const regions=(template,interior=[])=>({bounds:{minX:0,minY:0,maxX:template.width-1,maxY:template.height-1},
  interior:new Set(interior.map(key)),corridors:new Set(),boundary:new Set(),interiorAreas:[]});
const modelFor=(template,options={},interior=[])=>createRegisterQueenAuditModel(template,options,{regions:regions(template,interior)});
const played=(model,state,from,to,side="B")=>{
  const board=registerQueenBoard(model,state),move={side,from,to,piece:board.get(key(from)),captured:board.get(key(to))??null};
  assert.ok(finiteMoves(from,move.piece,board,model.bounds,true).has(key(to)),`legal fixture move ${from} -> ${to}`);
  return applyRegisterQueenAuditMove(model,state,move);
};

test("queen interior arrival fails before an available immediate White recapture",()=>{
  const template=fixture([[1,1,"pawnsW"]]),model=modelFor(template,{maxQueens:1,initialQueens:[[2,5]]},[[2,2]]);
  const arrived=played(model,model.root,[2,5],[2,2]);
  assert.equal(checkRegisterQueenAuditState(model,arrived).ok,false);
  assert.ok(checkRegisterQueenAuditState(model,arrived).violations.some(item=>item.kind==="register-queen-entered-interior"));
  const reply=chooseRegisterQueenWhiteReply(model,arrived);
  assert.equal(reply.ok,true);assert.deepEqual(reply.from,[1,1]);assert.deepEqual(reply.to,[2,2]);
  assert.equal(reply.captured,"queensB");
});

test("the last queen's capture does not terminate an activated pawn's bottom-escape obligation",()=>{
  const template=fixture([[2,2,"pawnsB"],[2,1,"pawnsW"],[0,2,"pawnsB"]],{height:4});
  const model=modelFor(template,{maxQueens:1,initialQueens:[[3,4]]});
  assert.deepEqual(model.eligiblePawns.map(actor=>actor.origin),[[2,2]]);
  assert.ok(model.frozenActors.some(actor=>key(actor.origin)==="0,2"));
  let state=played(model,model.root,[3,4],[3,2]);
  const capture=chooseRegisterQueenWhiteReply(model,state);
  assert.equal(capture.ok,true);assert.deepEqual(capture.from,[2,1]);assert.deepEqual(capture.to,[3,2]);
  state=applyRegisterQueenAuditMove(model,state,capture);
  assert.equal([...registerQueenBoard(model,state)].filter(([,piece])=>piece==="queensB").length,0);
  assert.equal(state.usedQueens,1,"a captured physical queen does not return to reserve");
  let replies=registerQueenBlackReplies(model,state);
  assert.ok(replies.some(move=>key(move.from??[])==="2,2"&&key(move.to??[])==="2,1"));
  assert.equal(replies.some(move=>move.deploy),false);
  assert.equal(replies.some(move=>key(move.from??[])==="0,2"),false);
  state=played(model,state,[2,2],[2,1]);
  const wait=chooseRegisterQueenWhiteReply(model,state);assert.equal(wait.pass,true);
  state=applyRegisterQueenAuditMove(model,state,wait);
  state=played(model,state,[2,1],[2,0]);
  assert.ok(checkRegisterQueenAuditState(model,state).violations.some(item=>item.kind==="activated-pawn-reached-bottom"));
});

test("transitively enabled original pawns retain eligibility while original mobile actors stay frozen",()=>{
  const template=fixture([[2,3,"pawnsB"],[2,2,"pawnsB"],[2,1,"pawnsW"],[0,3,"pawnsB"],[4,4,"bishopsB"]]);
  const model=modelFor(template,{maxQueens:1,initialQueens:[[3,5]]});
  assert.deepEqual(new Set(model.eligiblePawns.map(actor=>key(actor.origin))),new Set(["2,3","2,2"]));
  let state=played(model,model.root,[3,5],[3,2]);
  state=applyRegisterQueenAuditMove(model,state,chooseRegisterQueenWhiteReply(model,state));
  assert.equal(registerQueenBlackReplies(model,state).some(move=>key(move.from??[])==="2,3"&&key(move.to??[])==="2,2"),false);
  state=played(model,state,[2,2],[2,1]);
  assert.ok(registerQueenBlackReplies(model,state).some(move=>key(move.from??[])==="2,3"&&key(move.to??[])==="2,2"));
  state=played(model,state,[2,3],[2,2]);
  assert.equal(registerQueenBoard(model,state).actorAt("2,2").id,"original:2,3");
  assert.equal(registerQueenBoard(model,state).actorAt("2,1").id,"original:2,2");
  assert.equal(registerQueenBlackReplies(model,state).some(move=>move.piece==="bishopsB"||key(move.from??[])==="0,3"),false);
  assert.throws(()=>played(model,state,[4,4],[3,3]),/frozen/);
});

test("two or three queens retain simultaneous blockers and can attack different targets",()=>{
  const template=fixture([[0,1,"rooksW"],[3,3,"pawnsW"]],{width:4,height:4});
  for(const initialQueens of [[[4,1],[5,1]],[[4,1],[5,1],[5,3]]]){
    const model=modelFor(template,{maxQueens:initialQueens.length,initialQueens,halo:2}),board=registerQueenBoard(model,model.root);
    const rookMoves=finiteMoves([0,1],"rooksW",board,model.bounds);
    assert.ok(rookMoves.has("4,1"));assert.equal(rookMoves.has("5,1"),false,"the nearer queen blocks the farther queen");
    const replies=registerQueenBlackReplies(model,model.root);
    assert.ok(replies.some(move=>key(move.from??[])==="4,1"&&key(move.to??[])==="0,1"&&move.captured==="rooksW"));
    assert.ok(replies.some(move=>key(move.from??[])==="5,1"&&key(move.to??[])==="3,3"&&move.captured==="pawnsW"));
    const next=played(model,model.root,[5,1],[3,3]);
    assert.equal(registerQueenBoard(model,next).get("4,1"),"queensB");
    assert.equal([...registerQueenBoard(model,next)].filter(([,piece])=>piece==="queensB").length,initialQueens.length);
    const permuted=modelFor(template,{maxQueens:initialQueens.length,initialQueens:[...initialQueens].reverse(),halo:2});
    assert.equal(registerQueenAuditStateKey(model.root),registerQueenAuditStateKey(permuted.root),"only indistinguishable queen labels are quotiented");
  }
});

test("a Black pass cannot hide a surviving queen uncovered by the previous White capture",()=>{
  const template=fixture([[0,1,"rooksW"]],{width:4,height:4});
  const model=modelFor(template,{maxQueens:2,initialQueens:[[4,1],[5,1]],halo:2});
  const pass={side:"B",kind:"pass",pass:true};
  let state=applyRegisterQueenAuditMove(model,model.root,pass);
  const first=chooseRegisterQueenWhiteReply(model,state);
  assert.equal(first.ok,true);assert.deepEqual(first.from,[0,1]);assert.deepEqual(first.to,[4,1]);
  state=applyRegisterQueenAuditMove(model,state,first);
  state=applyRegisterQueenAuditMove(model,state,pass);
  const second=chooseRegisterQueenWhiteReply(model,state);
  assert.equal(second.ok,true);assert.deepEqual(second.from,[4,1]);assert.deepEqual(second.to,[5,1]);
  assert.equal(second.captured,"queensB");
});

test("nonpawn liberation fails on the pawn move before a later White recapture",()=>{
  const template=fixture([[3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],
    [2,2,"pawnsW"],[3,1,"pawnsW"],[4,2,"pawnsW"],[2,0,"pawnsW"]],{width:6,height:6});
  const model=modelFor(template,{maxQueens:1,initialQueens:[[6,2]]});
  let state=played(model,model.root,[6,2],[4,2]);
  // Deliberately exercise a geometrically legal but unsafe White candidate;
  // the state checker must catch its later effect before a repairing capture.
  state=played(model,state,[3,1],[4,2],"W");
  assert.equal(checkRegisterQueenAuditState(model,state).ok,true);
  state=played(model,state,[3,2],[3,1]);
  const checked=checkRegisterQueenAuditState(model,state);
  assert.ok(checked.violations.some(item=>item.kind==="original-nonpawn-liberated"&&key(item.origin)==="3,3"));
  assert.ok(finiteMoves([2,0],"pawnsW",registerQueenBoard(model,state),model.bounds).has("3,1"),"White could capture next, but cannot undo the failure");
});

test("a finite no-attacker pass graph closes without inventing ordinary interior moves",()=>{
  const template=fixture([[1,1,"pawnsW"],[3,3,"bishopsB"]]);
  const result=auditRegisterQueenAttacks(template,{maxQueens:0,maxNodes:4,maxEdges:4,maxPlies:26,criterionClosure:false},{regions:regions(template)});
  assert.equal(result.searchComplete,true);assert.equal(result.status,"bounded");
  assert.equal(result.coverage.testedBlackTurns,1);assert.equal(result.coverage.testedBlackPasses,1);
  assert.equal(result.coverage.testedActivatedPawnMoves,0);assert.equal(result.coverage.failures,0);
});

test("top caps cannot use a second exterior move to bypass the south-entry restriction",()=>{
  // Frozen original Black pawns form a solid bottom barrier. A rectangular
  // side halo would let the queen go around its artificial edge in two moves.
  const template=fixture(Array.from({length:5},(_,x)=>[x,0,"pawnsB"]),{source:"state_caps/test_state_top.txt"});
  const options={maxQueens:1,halo:2,initialQueens:[[2,-1]],maxNodes:1024,maxEdges:20000,maxPlies:26};
  const interior=[[2,2]],model=modelFor(template,options,interior);
  assert.equal(model.bounds.minX,0);assert.equal(model.bounds.maxX,4);
  assert.equal(model.bounds.maxY,4,"the northern exterior is also unavailable");
  const result=auditRegisterQueenAttacks(template,options,{regions:regions(template,interior)});
  assert.ok(result.coverage.testedQueenMoves>1);
  assert.equal(result.coverage.failures,0);
  assert.equal(result.kindCounts["register-queen-entered-interior"]??0,0);
  assert.equal(result.coverage.pendingPositions,0);
  assert.ok(result.coverage.spatialContextStops>0,"leaving the finite strip remains explicit untested context");
});

test("all four complete pipe templates have no queen-interior criterion while causal pawn escape remains checked",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
  const pipes=templates.filter(template=>/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(template.source));
  assert.equal(pipes.length,4);
  for(const template of pipes){
    const legacy=deviationRegions(template),legacyInterior=[...legacy.interior],model=createRegisterQueenAuditModel(template,{maxQueens:3});
    assert.ok(legacyInterior.length>0,"the old review mask remains unchanged; it is not a forbidden queen interior");
    assert.equal(model.regions.interior.size,0);assert.equal(model.regions.interiorAreas.length,0);
    assert.equal(model.protectedActors.length,0,"pipe templates have no Black non-pawns");
    assert.ok(model.eligiblePawns.length>0,"the author correction does not erase pawn obligations");
    // Exercise the classification of every legacy display-mask cell. These
    // synthetic arrival states are not claimed to be externally reachable.
    for(const at of legacyInterior){
      const to=at.split(",").map(Number),actor={id:"register:0",piece:"queensB",origin:[-1,-1],register:true};
      const state={delta:new Map([[at,actor]]),usedQueens:1,history:[{side:"B",from:[-1,-1],to,piece:"queensB",registerQueen:true}]};
      assert.equal(checkRegisterQueenAuditState(model,state).violations.some(item=>item.kind==="register-queen-entered-interior"),false);
    }
    // A conditional later pawn position uses its actual original identity;
    // the final downward step is legal and must retain the bottom criterion.
    const pawn=model.eligiblePawns[0],from=[model.bounds.minX,1],to=[model.bounds.minX,0];
    const state={delta:new Map([[key(pawn.origin),null],[key(from),pawn]]),usedQueens:0,history:[]};
    const arrived=played(model,state,from,to);
    assert.ok(checkRegisterQueenAuditState(model,arrived).violations.some(item=>item.kind==="activated-pawn-reached-bottom"),template.source);
    assert.equal(legacy.interior.size,legacyInterior.length,"the new model must not mutate shared region data");
  }
});
