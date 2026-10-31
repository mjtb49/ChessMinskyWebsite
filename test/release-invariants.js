import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove,mobilityDestinations,pieceMobilityOffsets,blackDefendersAfterWhiteCapture} from "../dist/release-invariants.js";
import {finiteMoves,boardMove} from "../dist/finite-review-board.js";
const boardOf=pieces=>new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));
const template=pieces=>({source:"synthetic/invariant.txt",pieces});

test("adjacent mobility witnesses exactly decide slider, jumper and king move existence",()=>{
  for(const piece of ["rooksB","bishopsB","queensB","knightsB","kingsB"]){
    const offsets=pieceMobilityOffsets(piece),pieces=[[0,0,piece],...offsets.map(([x,y])=>[x,y,"pawnsB"])],board=boardOf(pieces);
    const bounds={minX:-4,minY:-4,maxX:4,maxY:4};
    assert.equal(mobilityDestinations(board,[0,0],piece).length,0);assert.equal(finiteMoves([0,0],piece,board,bounds,true).size,0);
    for(const offset of offsets){const next=new Map(board);next.delete(offset.join(","));assert.ok(mobilityDestinations(next,[0,0],piece).length);assert.ok(finiteMoves([0,0],piece,next,bounds,true).size);
      next.set(offset.join(","),"pawnsW");assert.ok(mobilityDestinations(next,[0,0],piece).length,"an enemy replacement is a capture, not a blocker");}
  }
  assert.deepEqual(mobilityDestinations(new Map(),[10n,20n],"rooksB"),[[11n,20n],[9n,20n],[10n,21n],[10n,19n]]);
});

test("original immobility cannot be rebaselined by setup removal, relocation or a White capture",()=>{
  const pieces=[[0,0,"rooksB"],[1,0,"pawnsB"],[-1,0,"pawnsB"],[0,1,"pawnsB"],[0,-1,"pawnsB"],[2,0,"rooksW"]],base=boardOf(pieces),baseline=compileReleaseInvariants(template(pieces));
  assert.equal(baseline.immobileActors.length,1);assert.equal(checkReleaseInvariants(base,{baseline}).ok,true);
  const cleared=new Map(base);cleared.delete("1,0");assert.equal(checkReleaseInvariants(cleared,{baseline}).violations[0].kind,"initially-immobile-black-piece-mobile");
  assert.equal(checkReleaseMove(cleared,{from:[2,0],to:[0,0],piece:"rooksW"},{baseline}).ok,false,"capturing an already released actor cannot erase the earlier violation");
  const moved=new Map(base);moved.delete("0,0");moved.set("3,3","rooksB");assert.equal(checkReleaseInvariants(moved,{baseline}).violations[0].kind,"release-actor-identity-unknown");
  assert.equal(checkReleaseInvariants(moved,{baseline,actorLocations:new Map([["0,0",[3,3]]])}).violations[0].kind,"initially-immobile-black-piece-moved","explicit setup identity cannot authorize moving a frozen actor");
  assert.equal(checkReleaseMove(base,{from:[2,0],to:[1,0],piece:"rooksW"},{baseline}).violations[0].kind,"initially-immobile-black-piece-mobile");
});

test("captured immobile actors disappear without transferring their identity to replacements",()=>{
  const pieces=[[0,0,"rooksB"],[1,0,"pawnsB"],[-1,0,"pawnsB"],[0,1,"pawnsB"],[0,-1,"pawnsB"],[2,2,"knightsW"],[3,3,"rooksB"]],base=boardOf(pieces),baseline=compileReleaseInvariants(template(pieces));
  const actorLocations=releaseInvariantActorLocations(base,{baseline});
  const history=[{from:[2,2],to:[0,0],piece:"knightsW",captured:"rooksB"},{from:[3,3],to:[0,0],piece:"rooksB",captured:"knightsW"}];
  let board=base;for(const m of history)board=boardMove(board,m.from,m.to).board;
  assert.equal(checkReleaseInvariants(board,{baseline,history,actorLocations}).ok,true);
});

test("authored gate setup plus actual history tracks defended captures beyond alpha and beta",()=>{
  const pieces=[[0,0,"bishopsB"],[4,2,"rooksB"],[3,1,"pawnsW"]],baseline=compileReleaseInvariants(template(pieces),{gateBishopGroups:[[[0,0],[1,1]]]}),setup=boardOf(pieces);
  setup.delete("0,0");setup.set("1,1","bishopsB");const actorLocations=releaseInvariantActorLocations(setup,{baseline});assert.deepEqual(actorLocations.get("0,0"),[1,1]);
  const history=[{from:[1,1],to:[2,2],piece:"bishopsB",captured:null}],board=boardMove(setup,[1,1],[2,2]).board;
  for(const piece of ["pawnsW","bishopsW","rooksW","queensW","knightsW","kingsW"]){const current=new Map(board);current.set("3,1",piece);
    const result=checkReleaseMove(current,{from:[3,1],to:[2,2],piece},{baseline,actorLocations,history});assert.equal(result.ok,false);assert.equal(result.violations[0].kind,"defended-gate-bishop-capture");assert.deepEqual(result.violations[0].origin,[0,0]);}
});

test("gate defense uses complete post-capture geometry including a newly discovered rook",()=>{
  const board=boardOf([[0,0,"rooksB"],[2,0,"queensW"],[4,0,"bishopsB"],[4,1,"pawnsB"],[5,2,"knightsB"]]);
  const defenders=blackDefendersAfterWhiteCapture(board,{from:[2,0],to:[4,0],piece:"queensW"});
  assert.deepEqual(defenders.map(m=>m.piece),["rooksB","knightsB"]);assert.equal(board.get("2,0"),"queensW");
  const blocked=new Map(board);blocked.set("1,0","pawnsB");assert.deepEqual(blackDefendersAfterWhiteCapture(blocked,{from:[2,0],to:[4,0],piece:"queensW"}).map(m=>m.piece),["knightsB"]);
});

test("mirrored EXIT pawn captures release the original boxed bishop immediately, before a rook escapes",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));
  for(const [side,from,to,origin]of [["l",[17,10],[18,9],[16,9]],["r",[27,10],[26,9],[28,9]]]){
    const t=templates.find(t=>t.source===`transitions/transition_exit_${side}.txt`),baseline=compileReleaseInvariants(t),board=boardOf(t.pieces);
    assert.equal(baseline.immobileActors.length,9);board.set(to.join(","),"pawnsW");
    const actorLocations=releaseInvariantActorLocations(board,{baseline});assert.equal(checkReleaseInvariants(board,{baseline,actorLocations}).ok,true);
    assert.ok(finiteMoves(from,"pawnsB",board,{minX:0,minY:0,maxX:t.width-1,maxY:t.height-1},true).has(to.join(",")));
    const checked=checkReleaseMove(board,{from,to,piece:"pawnsB"},{baseline,actorLocations});
    const released=checked.violations.find(v=>v.origin.join(",")===origin.join(","));assert.equal(released.kind,"initially-immobile-black-piece-mobile");assert.equal(released.piece,"bishopsB");assert.ok(released.destinations.some(p=>p.join(",")===from.join(",")));
  }
});

test("HALT king departure has no exception to the original rook immobility invariant",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url))),t=templates.find(t=>t.source==="state_caps/halt_state_top.txt");
  const board=boardOf(t.pieces),baseline=compileReleaseInvariants(t);
  const rook=baseline.immobileActors.find(a=>a.origin.join(",")==="25,20");assert.equal(rook.piece,"rooksB");
  assert.equal(checkReleaseInvariants(board,{baseline}).ok,true);
  const move={from:[25,19],to:[25,18],piece:"kingsB"};assert.ok(finiteMoves(move.from,move.piece,board,{minX:0,minY:0,maxX:t.width-1,maxY:t.height-1},true).has("25,18"));
  const violation=checkReleaseMove(board,move,{baseline}).violations.find(v=>v.origin.join(",")==="25,20");
  assert.equal(violation.kind,"initially-immobile-black-piece-mobile");assert.ok(violation.destinations.some(p=>p.join(",")==="25,19"));
});
