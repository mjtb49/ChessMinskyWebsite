import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {compileReleaseInvariants,releaseInvariantActorLocations,releaseHistoryLocations,releaseSetupBoard,checkReleaseInvariants,checkReleaseMove,mobilityDestinations,pieceMobilityOffsets,blackDefendersAfterWhiteCapture} from "../../../src/analysis/components/release-invariants.js";
import {finiteMoves,boardMove} from "../../../src/chess/finite-review-board.js";
const boardOf=pieces=>new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));
const template=pieces=>({source:"synthetic/invariant.txt",pieces});

test("the first physical touch recovers the same actor starts as undoing a long joined history",()=>{
  const baseline={actors:[
    {id:"2,2",piece:"bishopsB",origin:[2,2],gateBishop:true,setupSquares:[[2,2],[4,4]]},
    {id:"6,8",piece:"rooksB",origin:[6,8],rookShuffle:true,setupSquares:[[6,8],[6,9]]},
    {id:"1,2",piece:"rooksB",origin:[1,2],initiallyImmobile:true},
  ]};
  const board=boardOf([[4,4,"bishopsB"],[1,2,"rooksB"],[6,9,"rooksB"]]);
  const history=Array.from({length:3000},(_,i)=>({from:[i,-1000],to:[i+1,-1000],piece:"queensW"}));
  const check=()=>assert.deepEqual(releaseHistoryLocations(board,history,baseline),
    releaseInvariantActorLocations(releaseSetupBoard(board,history),{baseline}));
  check();
  for(const entry of [{from:[4n,4n],to:[5,5],piece:"bishopsB"},
      {from:[6,9],to:[6,8],piece:"rooksB"},{pass:true},
      {from:[1,10],to:[1,2],piece:"queensW",captured:"rooksB"},
      {from:null,to:[2,2],piece:"queensB",deploy:true},{from:[5,5],to:[4,4],piece:"bishopsB"}]){
    history.push(entry);
    if(entry.from)board.delete(entry.from.join());
    if(entry.to)board.set(entry.to.join(),entry.piece);
    check();
  }
});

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

test("implicit actor-start reconstruction ignores abstract passes and waits while preserving capture identities",()=>{
  const pieces=[[0,0,"rooksB"],[1,0,"pawnsB"],[-1,0,"pawnsB"],[0,1,"pawnsB"],[0,-1,"pawnsB"],[2,2,"knightsW"],[3,3,"rooksB"]];
  const base=boardOf(pieces),baseline=compileReleaseInvariants(template(pieces));
  const history=[{side:"B",kind:"pass",pass:true,role:"abstract-black-pass"},
    {side:"W",from:[2,2],to:[0,0],piece:"knightsW",captured:"rooksB"},
    {side:"B",from:[3,3],to:[0,0],piece:"rooksB",captured:"knightsW"},{side:"W",kind:"wait"}];
  let board=base;for(const move of history)if(move.from)board=boardMove(board,move.from,move.to).board;
  const before=new Map(board),explicit=checkReleaseInvariants(board,{baseline,history,actorLocations:releaseInvariantActorLocations(base,{baseline})});
  assert.deepEqual(checkReleaseInvariants(board,{baseline,history}),explicit);assert.equal(explicit.ok,true);
  assert.deepEqual(board,before,"Reconstructing setup starts cannot mutate the current position");
  assert.equal(checkReleaseInvariants(base,{baseline,history:[history[0],history[3]]}).ok,true);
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

test("bounded ray checks find the same physical defenders as scanning every occupied square",()=>{
  const move={from:[-2,0],to:[0,0],piece:"queensW"};
  const fixtures=[
    [[-40,0,"rooksB"],[-2,0,"queensW"],[0,0,"bishopsB"],[1,1,"pawnsB"],[-1,-1,"pawnsB"],[1,0,"kingsB"],[-1,2,"knightsB"],[16,-16,"bishopsB"]],
    [[-40,0,"queensB"],[-10,0,"pawnsW"],[-2,0,"queensW"],[0,0,"pawnsB"],[1,0,"rooksW"],[8,0,"rooksB"],[1,1,"rooksB"],[2,2,"queensB"]],
  ];
  for(const pieces of fixtures){
    const board=boardOf(pieces),expected=blackDefendersAfterWhiteCapture(board,move);
    board.occupiedBounds={minX:-40,maxX:16,minY:-16,maxY:2};
    assert.deepEqual(blackDefendersAfterWhiteCapture(board,move),expected);
  }
});

test("two mobile gate bishops defending a third still prevent a guardian capture",()=>{
  const gates=[[4,4],[8,8],[1,7]],pieces=[...gates.map(at=>[...at,"bishopsB"]),[4,1,"rooksW"]];
  const baseline=compileReleaseInvariants(template(pieces),{gateBishopGroups:gates.map(at=>[at])});
  const board=boardOf(pieces),move={from:[4,1],to:[4,4],piece:"rooksW"};
  const result=checkReleaseMove(board,move,{baseline,history:[],stateQueen:null});
  const denied=result.violations.find(v=>v.kind==="defended-gate-bishop-capture");
  assert.ok(denied);assert.equal(denied.defenders.length,1);
});

test("mirrored EXIT pawn captures release the original boxed bishop immediately, before a rook escapes",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  for(const [side,from,to,origin]of [["l",[17,10],[18,9],[16,9]],["r",[27,10],[26,9],[28,9]]]){
    const t=templates.find(t=>t.source===`transitions/transition_exit_${side}.txt`),baseline=compileReleaseInvariants(t),board=boardOf(t.pieces);
    assert.equal(baseline.immobileActors.length,9);board.set(to.join(","),"pawnsW");
    const actorLocations=releaseInvariantActorLocations(board,{baseline});assert.equal(checkReleaseInvariants(board,{baseline,actorLocations}).ok,true);
    assert.ok(finiteMoves(from,"pawnsB",board,{minX:0,minY:0,maxX:t.width-1,maxY:t.height-1},true).has(to.join(",")));
    const checked=checkReleaseMove(board,{from,to,piece:"pawnsB"},{baseline,actorLocations});
    const released=checked.violations.find(v=>v.origin.join(",")===origin.join(","));assert.equal(released.kind,"initially-immobile-black-piece-mobile");assert.equal(released.piece,"bishopsB");assert.ok(released.destinations.some(p=>p.join(",")===from.join(",")));
  }
});

test("HALT permits the king and original rook shuttles while retaining their original identities",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url))),t=templates.find(t=>t.source==="state_caps/halt_state_top.txt");
  const board=boardOf(t.pieces),baseline=compileReleaseInvariants(t);
  const rook=baseline.immobileActors.find(a=>a.origin.join(",")==="25,20");assert.equal(rook.piece,"rooksB");
  assert.equal(checkReleaseInvariants(board,{baseline}).ok,true);
  const move={from:[25,19],to:[25,18],piece:"kingsB"};assert.ok(finiteMoves(move.from,move.piece,board,{minX:0,minY:0,maxX:t.width-1,maxY:t.height-1},true).has("25,18"));
  assert.equal(checkReleaseMove(board,move,{baseline}).ok,true);
  const shifted=boardMove(board,move.from,move.to).board,history=[move];
  assert.equal(checkReleaseMove(shifted,{from:[25,18],to:[25,19],piece:"kingsB"},{baseline,history}).ok,true);
  let current=shifted;
  for(const [from,to]of [[[25,20],[25,19]],[[25,19],[25,20]],[[25,20],[25,19]]]){
    const played={from,to,piece:"rooksB",captured:null};
    assert.equal(checkReleaseMove(current,played,{baseline,history}).ok,true);
    current=boardMove(current,from,to).board;history.push(played);
    assert.equal(checkReleaseInvariants(current,{baseline,history}).ok,true);
  }
  assert.deepEqual(rook.rookShuffle.squares,[[25,20],[25,19]]);
  assert.equal(checkReleaseInvariants(current,{baseline}).ok,true,"A conditional rook19/king18 setup still maps to original rook20.");
  const departure={from:[25,18],to:[25,17],piece:"kingsB",captured:null};
  assert.equal(checkReleaseMove(current,departure,{baseline,history}).ok,true,"Rook availability on18 does not reject the pending king capture.");
  current=boardMove(current,departure.from,departure.to).board;history.push(departure);
  assert.equal(checkReleaseMove(current,{from:[26,16],to:[25,17],piece:"pawnsW"},{baseline,history}).ok,true);
});

test("HALT rook departures remain violations after a return or capture, and replacement rooks keep separate identity",()=>{
  const pieces=[[25,20,"rooksB"],[25,19,"kingsB"],[24,20,"pawnsB"],[26,20,"pawnsB"],[25,21,"pawnsB"],
    [23,18,"queensW"],[28,19,"rooksB"]],t={source:"state_caps/halt_state_top.txt",width:88,height:36,pieces},baseline=compileReleaseInvariants(t);
  const start=[{from:[25,19],to:[25,18],piece:"kingsB",captured:null},{from:[25,20],to:[25,19],piece:"rooksB",captured:null}];
  let board=boardOf(pieces);for(const move of start)board=boardMove(board,move.from,move.to).board;
  assert.equal(checkReleaseInvariants(board,{baseline,history:start}).ok,true,"Extra rook mobility is allowed until actually used.");
  const out={from:[25,19],to:[24,19],piece:"rooksB",captured:null};
  assert.equal(checkReleaseMove(board,out,{baseline,history:start}).violations[0].kind,"halt-rook-left-shuffle");
  for(const end of [{from:[24,19],to:[25,19],piece:"rooksB",captured:null},
    {from:[23,18],to:[24,19],piece:"queensW",captured:"rooksB"}]){
    const history=[...start,out,end];let final=board;
    for(const move of [out,end])final=boardMove(final,move.from,move.to).board;
    const violation=checkReleaseInvariants(final,{baseline,history}).violations.find(v=>v.kind==="halt-rook-left-shuffle");
    assert.ok(violation);assert.deepEqual(violation.move,out);assert.deepEqual(violation.origin,[25,20]);
  }
  // Separate finite identity fixture: an originally mobile rook may replace a
  // captured HALT rook, but never inherits its shuttle restriction.
  const replacement=[...start,{from:[23,18],to:[23,19],piece:"queensW",captured:null},
    {from:[23,19],to:[25,19],piece:"queensW",captured:"rooksB"},
    {from:[28,19],to:[25,19],piece:"rooksB",captured:"queensW"},
    {from:[25,19],to:[27,19],piece:"rooksB",captured:null}];
  let replaced=boardOf(pieces);for(const move of replacement){
    assert.ok(finiteMoves(move.from,move.piece,replaced,{minX:0,maxX:87,minY:0,maxY:35}).has(move.to.join(",")));
    replaced=boardMove(replaced,move.from,move.to).board;
  }
  assert.equal(checkReleaseInvariants(replaced,{baseline,history:replacement}).violations.some(v=>v.kind==="halt-rook-left-shuffle"),false);
});

test("HALT king outside its shuffle squares must be captured on White's immediate response",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url))),t=templates.find(t=>t.source==="state_caps/halt_state_top.txt");
  const baseline=compileReleaseInvariants(t),moves=[{from:[25,19],to:[25,18],piece:"kingsB"},{from:[25,18],to:[25,17],piece:"kingsB"}];
  let board=boardOf(t.pieces);for(const move of moves)board=boardMove(board,move.from,move.to).board;
  assert.equal(checkReleaseInvariants(board,{baseline,history:moves}).ok,true,"The Black ply allows its immediate White capture.");
  assert.equal(checkReleaseInvariants(board,{baseline,history:moves,allowPendingKingCapture:false}).violations[0].kind,"halt-king-left-shuffle");
  assert.equal(checkReleaseMove(board,{from:[26,16],to:[25,17],piece:"pawnsW"},{baseline,history:moves}).ok,true);
  const quiet={from:[26,16],to:[26,17],piece:"pawnsW"};
  assert.ok(checkReleaseMove(board,quiet,{baseline,history:moves}).violations.some(v=>v.kind==="halt-king-left-shuffle"));
});
