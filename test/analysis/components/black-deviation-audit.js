import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {auditBlackDeviation,localAuditArrangements,horizontalDeviationContexts,compileAuditWhitePolicy} from "../../../src/analysis/search/black-deviation-audit.js";
import {finiteMoves} from "../../../src/chess/finite-review-board.js";
import {localBlackMoveGenerator} from "../../../src/analysis/components/black-local-moves.js";
import {packDeviationCheckpoint,unpackDeviationCheckpoint,mergeArrangementAudits} from "../../../tools/audits/compile-black-deviation-audit.js";

const initial=[{id:"initial",label:"Initial",setup:[]}];
const fixture=(pieces,width=5,height=5,source="Synthetic chamber")=>({id:0,source,width,height,pieces});
const small={maxQueens:0,maxPlies:16,maxNodes:100,maxEdges:1000,maxFrontier:1000,maxCases:20};
const blackMoves=entry=>entry.witness.filter(m=>m.side==="B");

test("sparse Black move enumeration preserves full move order after blockers move or an identity is replaced",()=>{
  const initial=new Map([["0,2","rooksB"],["2,2","pawnsB"],["4,2","pawnsW"],["2,1","pawnsW"],["4,4","bishopsB"]]);
  const initialBlack=new Set([...initial].filter(([,piece])=>piece.endsWith("B")).map(([at])=>at));
  const areaByActor=new Map([["at:0,2","selected"],["at:2,2","selected"],["at:4,4","other"]]);
  const searchBounds={minX:0,maxX:5,minY:0,maxY:5};
  const generate=localBlackMoveGenerator({initial,initialBlack,searchBounds,areaByActor,interiorScope:{areaId:"selected"},allowBlackPass:false});
  const point=at=>at.split(",").map(Number);
  for(const edits of [[],[["2,1",null]],[["2,2",null],["3,1",{piece:"pawnsB",id:"at:2,2"}]],
    [["2,2",null],["4,4",{piece:"pawnsB",id:"at:2,2"}]],
    [["2,2",{piece:"bishopsB",id:"at:4,4"}],["4,4",null]],
    [["2,2",null],["4,2",{piece:"pawnsB",id:"at:2,2"}]]]){
    const delta=new Map(edits),actorAt=at=>delta.has(at)?delta.get(at):initial.has(at)?{piece:initial.get(at),id:`at:${at}`}:null;
    const board={actorAt,get:at=>actorAt(at)?.piece,has:at=>Boolean(actorAt(at))};
    const expected=[];
    for(const at of [...initialBlack,...[...delta.keys()].filter(at=>!initialBlack.has(at))]){
      const actor=actorAt(at);
      if(!actor?.piece.endsWith("B")||areaByActor.get(actor.id)==="other")continue;
      for(const target of finiteMoves(point(at),actor.piece,board,searchBounds))
        expected.push({from:point(at),to:point(target),piece:actor.piece,captured:board.get(target)??null,role:"local-piece"});
    }
    assert.deepEqual(generate({delta},board),expected);
  }
});

test("returning to a previously safe original edge square fails before White replies",()=>{
  const template=fixture([[0,0,"bishopsB"]],4,4,"transitions/synthetic.txt");
  const options={...small,probeLimit:100,stopAfterCounterexample:false};
  const fast=auditBlackDeviation(template,initial,options);
  assert.deepEqual(fast,auditBlackDeviation(template,initial,options,[],{trustedConfinementHistory:false}));
  const returned=fast.probes.find(probe=>probe.witness.length>1&&probe.witness.at(-1)?.to?.join()==="0,0");
  assert.equal(returned?.kind,"black-piece-reached-component-boundary");
  assert.equal(returned.status,"failure");
});

test("standard audit tests legal Black blocker moves and reports mobility before any White recapture",()=>{
  const t=fixture([[2,2,"rooksB"],[1,2,"pawnsB"],[3,2,"pawnsB"],[2,1,"pawnsB"],[2,3,"pawnsB"],[2,0,"pawnsW"],[6,6,"queensW"]],8,8);
  const report=auditBlackDeviation(t,initial,{...small,maxNodes:0,maxEdges:0,probeLimit:100});
  const released=report.probes.find(p=>p.witness[0].from.join()==="3,2"&&p.witness[0].to.join()==="3,1");
  assert.ok(released);assert.equal(released.status,"failure");assert.equal(released.kind,"initially-immobile-black-piece-mobile");assert.equal(released.witness.length,1);
  assert.equal(report.coverage.initialLocalMovesTested,report.coverage.initialLocalMoves,"forbidden releases are tested Black moves, not removed from the move list");
  const invalid=auditBlackDeviation(t,[{id:"invalid",setup:[["3,2",null]]}],small);
  assert.equal(invalid.coverage.setupFailures,1);assert.equal(invalid.coverage.blackMoves,0);assert.equal(invalid.cases[0].witness.length,0);
  assert.deepEqual(invalid.coverage.outcomesByKind,{});assert.equal(invalid.coverage.setupFailuresByKind[invalid.cases[0].kind],1,"unplayed setup failures are not counted as Black probes");
  const merged=mergeArrangementAudits([invalid,invalid],small);assert.equal(merged.coverage.setupFailures,2);assert.equal(merged.coverage.setupFailuresByKind[invalid.cases[0].kind],2);assert.deepEqual(merged.coverage.outcomesByKind,{});
  assert.equal(Object.values(report.coverage.outcomesByStatus).reduce((a,b)=>a+b,0),report.coverage.blackMoves);
  assert.deepEqual(merged.coverage.outcomesByStatus,{failure:2},"invalid setups contribute result counts without inventing Black probes");
});

test("an empty local Black inventory never creates exterior queen attacks",()=>{
  const result=auditBlackDeviation(fixture([[2,2,"pawnsW"]]),initial,small);
  assert.equal(result.coverage.blackMoves,0);assert.equal(result.coverage.initialCandidates,0);
  assert.equal(result.coverage.queenDeployments,0);assert.equal(result.coverage.searchComplete,true);
});

test("an unrecaptured pawn fails only when its actual move reaches the component edge",()=>{
  const report=auditBlackDeviation(fixture([[2,2,"pawnsB"]]),initial,small);
  const escape=report.cases.find(c=>c.kind==="black-piece-reached-component-boundary");
  assert.ok(escape);assert.deepEqual(blackMoves(escape).map(m=>m.to),[[2,1],[2,0]]);
  assert.equal(escape.threatenedMove,undefined);assert.equal(escape.analysis.violations[0].actualMovePlayed,true);
  assert.equal(report.coverage.outcomesByKind["unrecapturable-black-pawn"],undefined);
});

test("a blocked forward push can capture once and become blocked without a false escape",()=>{
  const report=auditBlackDeviation(fixture([[2,3,"pawnsB"],[2,2,"pawnsW"],[1,2,"pawnsW"],[1,1,"pawnsW"]]),initial,small);
  assert.equal(report.coverage.initialLocalMoves,1);
  assert.equal(report.coverage.failures,0);
  assert.equal(report.coverage.pawnCaptures,1);
  assert.ok(report.coverage.pawnBlockedOutcomes>0);
  assert.ok(report.coverage.closedStates>0);
  assert.equal(report.coverage.searchComplete,true,"The blocked pawn has no remaining queen or local move to unlock it");
});

test("a pawn may capture sideways beyond its original component before a later bottom arrival needs context",()=>{
  const arrangements=[{id:"side",label:"Neighbor guardian",setup:[["-1,1","pawnsW"]]}];
  const report=auditBlackDeviation(fixture([[0,2,"pawnsB"],[0,1,"pawnsW"]]),arrangements,{...small,probeLimit:100});
  assert.equal(report.coverage.setupFailures,0);assert.equal(report.coverage.blackMoves,2);assert.equal(report.coverage.failures,0);
  const continued=report.cases.find(item=>item.kind==="pawn-continues");assert.ok(continued);
  assert.deepEqual(blackMoves(continued).map(move=>move.to),[[-1,1]]);assert.equal(blackMoves(continued)[0].captured,"pawnsW");
  const pending=report.cases.find(item=>item.kind==="black-component-confinement-context-required"),violation=pending.analysis.violations[0];
  assert.equal(violation.kind,"black-piece-reached-component-boundary");assert.deepEqual(violation.to,[-1,0]);assert.equal(pending.witness.length,3);
  assert.equal(violation.requiresAdjoiningGeometry,true,"The later empty bottom-row landing lies outside supplied component geometry");
});

test("both pawn-move orderings are evaluated before equal actor states merge",()=>{
  const report=auditBlackDeviation(fixture([[1,4,"pawnsB"],[3,4,"pawnsB"]],5,6),initial,{...small,probeLimit:100});
  const orders=new Set(report.probes.filter(p=>blackMoves(p).length===2).map(p=>blackMoves(p).map(m=>m.from[0]).join()));
  assert.ok(orders.has("1,3"));assert.ok(orders.has("3,1"));
  assert.ok(report.coverage.statesDeduplicated>0);
  assert.equal(report.coverage.searchComplete,true);
});

test("a blocked pawn stays live while a local bishop can unlock its route",()=>{
  const report=auditBlackDeviation(fixture([[2,3,"pawnsB"],[2,2,"pawnsW"],[0,4,"bishopsB"]]),initial,
    {...small,maxPlies:14,maxNodes:300,maxEdges:5000,probeLimit:100});
  assert.ok(report.coverage.initialLocalMoves>0);assert.ok(report.coverage.pawnMoves>0);
  assert.ok(report.coverage.statesExpanded>1);
  assert.ok(report.probes.some(entry=>blackMoves(entry).some(move=>move.piece==="bishopsB"&&move.captured==="pawnsW")&&
    blackMoves(entry).some(move=>move.piece==="pawnsB")),"The pawn's successor is reached after its blocker is captured.");
});

test("transition components have no external or resident register attackers",()=>{
  const report=auditBlackDeviation(fixture([[2,2,"pawnsB"],[1,1,"queensB"]],5,5,"transitions/synthetic.txt"),initial,{...small,probeLimit:100});
  assert.equal(report.coverage.registerQueenBudget,0);
  assert.equal(report.coverage.initialCandidates,0);
  assert.equal(report.coverage.arrangementCoverage[0].removedRegisterQueens,1);
  assert.ok(report.probes.every(p=>blackMoves(p).every(m=>m.piece!=="queensB")));
});

test("White may recapture a bishop before it plays an available component-edge move",()=>{
  const template=fixture([[2,2,"bishopsB"],[3,3,"pawnsW"],[1,1,"pawnsW"],[1,3,"pawnsW"],[3,1,"queensW"]],5,5,"transitions/synthetic.txt");
  const report=auditBlackDeviation(template,initial,{...small,maxNodes:0,maxEdges:0,probeLimit:100});
  const entry=report.probes.find(p=>blackMoves(p).at(-1).to.join()==="3,3");assert.ok(entry);
  assert.equal(entry.status,"defended");assert.equal(entry.witness.length,2);
  assert.equal(entry.witness[1].captured,"bishopsB");assert.deepEqual(entry.witness[1].to,[3,3]);
});

test("a bare bishop's actual edge arrival is definite while an unsupported exterior arrival needs context",()=>{
  const report=auditBlackDeviation(fixture([[0,0,"bishopsB"]],3,3,"transitions/synthetic.txt"),initial,{...small,maxNodes:0,maxEdges:0,probeLimit:100});
  assert.equal(report.coverage.setupFailures,0);assert.ok(report.coverage.blackMoves>0);
  const edge=report.probes.find(p=>p.witness[0]?.to.join()==="2,2"),outside=report.probes.find(p=>p.witness[0]?.to.join()==="-1,-1");
  assert.equal(edge.status,"failure");assert.equal(edge.analysis.violations[0].requiresAdjoiningGeometry,false);assert.equal(edge.witness.length,1);
  assert.equal(outside.status,"context-required");assert.equal(outside.analysis.violations[0].requiresAdjoiningGeometry,true);
});

test("joined WHITE corridors block every spurious seam-bishop opening and preserve shifted exceptions",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const inventory=localAuditArrangements(templates);
  for(const source of ["transitions/transition_entrance_r_with_white_input.txt","transitions/transition_entrance_l_with_white_input.txt","transitions/horizontal_white_input_connector.txt"]){
    const template=templates.find(t=>t.source===source),arrangements=inventory.arrangements.get(source);
    assert.ok(horizontalDeviationContexts(template,templates).length);
    for(const arrangement of arrangements.filter(a=>!a.setup.length)){
      const report=auditBlackDeviation(template,[arrangement],{...small,maxNodes:0,maxEdges:0,probeLimit:100});
      const y=source.includes("entrance_")?45:15;
      assert.ok(report.probes.every(p=>blackMoves(p).at(-1).from.join()!==`43,${y}`));
      const context=report.contexts.find(c=>c.id===arrangement.contextId);
      assert.ok(context);assert.equal(report.arrangements[0].context,undefined);
      assert.equal(new Map(context.pieces.map(([x,y,p])=>[`${x},${y}`,p])).get(`44,${y+1}`),"pawnsB");
      const policy=compileAuditWhitePolicy(template,new Map(context.pieces.map(([x,y,p])=>[`${x},${y}`,p])),context);
      const entrance=context.parts.find(p=>p.source.includes("entrance_")),guard=[entrance.offset[0]+23,entrance.offset[1]+12];
      assert.equal(policy.actors.find(a=>a.origin.join()===guard.join()).enabled,false);
      const exit=context.parts.find(p=>p.source.includes("transition_exit_"));
      assert.ok(policy.gateBishopOrigins.some(p=>p.join()===`${exit.offset[0]+28},${exit.offset[1]+14}`),"the adjoining exit gate keeps its translated Black bishop identity");
      assert.ok(report.coverage.initialLocalMoves>0,"Neighboring mobile bishops remain active rather than frozen");
    }
  }
});

test("single pieces are excluded from component deviation analysis",()=>{
  const report=auditBlackDeviation(fixture([[0,0,"pawnsB"]],1,1,"single_pieces/black_pawn.txt"),initial,small);
  assert.equal(report.status,"excluded");assert.equal(report.coverage.blackMoves,0);assert.deepEqual(report.cases,[]);
});

test("every JZ local phase includes exactly both critical pawns present or both absent",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const arrangements=localAuditArrangements(templates).arrangements.get("state_blocks/jz.txt");
  const phases=arrangements.filter(a=>!a.criticalPawnsAbsent);
  assert.equal(phases.length,8);assert.equal(arrangements.length,16);
  for(const phase of phases){const removed=[[26,51],[76,51]];
    const expected=new Map(phase.setup);for(const square of removed)expected.set(square.join(","),null);
    const matched=arrangements.find(a=>a.setup.length===expected.size&&a.setup.every(([key,value])=>expected.get(key)===value));
    assert.ok(matched,`${phase.id}: ${removed}`);
    assert.deepEqual(matched.criticalPawnsAbsent,removed);
    assert.ok(matched.assumptions.some(note=>note.includes("without asserting")));
  }
  assert.ok(arrangements.every(a=>!a.criticalPawnsAbsent||a.criticalPawnsAbsent.length===2));
});

test("HALT retains its state queen and accepts only the two-square king shuffle or immediate king capture",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="state_caps/halt_state_top.txt"),inventory=localAuditArrangements(templates);
  const arrangements=inventory.arrangements.get(template.source);
  assert.equal(arrangements.length,6);
  for(const arrangement of arrangements) {
    const board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
    for(const [key,piece]of arrangement.setup)if(piece===null)board.delete(key);else board.set(key,piece);
    if(board.get("24,16")!=="pawnsB") {
      assert.ok(arrangement.stateQueenOrigin);assert.equal(board.get(arrangement.stateQueenOrigin.join()),"queensW");
      const policy=compileAuditWhitePolicy(template,board,null,arrangement);
      assert.deepEqual(policy.stateQueenOrigins,[arrangement.stateQueenOrigin]);
      assert.equal(policy.actors.find(a=>a.origin.join()===arrangement.stateQueenOrigin.join()).enabled,false);
    }
  }
  const report=auditBlackDeviation(template,arrangements,{...small,maxQueens:0,probeLimit:100},inventory.queenStops.get(template.source));
  assert.equal(report.coverage.setupFailures,0);
  assert.equal(report.coverage.registerQueenBudget,0);
  const departure=report.probes.find(p=>p.witness[0]?.piece==="kingsB"&&p.witness[0].to.join()==="25,18");assert.ok(departure);
  assert.notEqual(departure.status,"failure");
  assert.ok(!report.cases.some(p=>p.analysis?.stage==="setup-invariants"));
  assert.ok(report.probes.some(p=>p.kind==="black-king-captured"));
  const rookShuffle=report.probes.find(p=>p.witness[0]?.piece==="rooksB"&&p.witness[0].from.join()==="25,20"&&p.witness[0].to.join()==="25,19");
  assert.ok(rookShuffle);assert.notEqual(rookShuffle.status,"failure","The original rook's actual move inside its shuttle pair is permitted.");
  assert.throws(()=>auditBlackDeviation(template,arrangements,{...small,maxQueens:3}),/do not exist/);
});

test("initial probes remain exhaustive when continuation budgets are zero",()=>{
  const report=auditBlackDeviation(fixture([[2,2,"pawnsB"]]),initial,{...small,maxNodes:0,maxEdges:0});
  assert.equal(report.coverage.initialCandidatesTested,report.coverage.initialCandidates);
  assert.equal(report.coverage.initialExhaustive,true);assert.equal(report.coverage.searchComplete,false);
  assert.ok(report.coverage.frontierRemaining>0);assert.notEqual(report.status,"bounded-no-counterexample");
});

test("a later closed arrangement preserves an earlier unfinished search in either order",()=>{
  const template=fixture([[2,3,"pawnsB"]]);
  const blocked={id:"blocked",label:"Blocked pawn",setup:[["2,2","pawnsW"]]};
  for(const arrangements of [[...initial,blocked],[blocked,...initial]]) {
    const report=auditBlackDeviation(template,arrangements,{...small,maxEdges:0,allowBlackPass:true});
    const rows=report.coverage.arrangementCoverage;
    assert.ok(rows.find(row=>row.id==="initial").frontierRemaining);
    assert.equal(rows.find(row=>row.id==="blocked").frontierRemaining,0);
    assert.deepEqual(report.coverage.truncations,["continuation-edge-budget"]);
    assert.equal(report.coverage.searchComplete,false);
    assert.equal(report.status,"inconclusive");
  }
});

test("large local reply lists do not starve deeper local continuations",()=>{
  const report=auditBlackDeviation(fixture([[2,2,"rooksB"],[4,5,"pawnsB"]],7,8),initial,{maxNodes:30,maxEdges:200,maxPlies:12});
  assert.equal(report.coverage.maximumQueensUsed,0);
  assert.equal(report.coverage.maximumQueensSacrificed,0);
  assert.ok(report.coverage.byDepth[3]>0);
  assert.equal(report.coverage.searchComplete,false,"The unfinished frontier remains explicit");
});

test("deterministic probe pages include benign outcomes and do not depend on representative limits",()=>{
  const template=fixture([[1,4,"pawnsB"],[3,4,"pawnsB"]],5,6);
  const all=auditBlackDeviation(template,initial,{...small,probeLimit:100});
  const page=auditBlackDeviation(template,initial,{...small,maxCases:0,probeOffset:3,probeLimit:4,probeOnly:true});
  assert.deepEqual(page.probes,all.probes.slice(3,7));
  assert.equal(page.probePage.stoppedEarly,true);assert.equal(page.coverage.searchComplete,false);
  assert.ok(page.probes.some(p=>p.status==="continued"));
});

test("capturing the White king ends a witness without an invented White response",()=>{
  const report=auditBlackDeviation(fixture([[2,2,"kingsW"],[3,2,"queensW"],[2,4,"rooksB"]]),initial,{...small,maxEdges:0});
  const terminal=report.cases.find(c=>c.kind==="white-king-captured");
  assert.ok(terminal);assert.equal(terminal.terminal,true);assert.equal(terminal.witness.length,1);
  assert.equal(terminal.witness.at(-1).captured,"kingsW");
});

test("a terminal White king capture is included in the saved witness",()=>{
  const report=auditBlackDeviation(fixture([[3,3,"kingsB"],[3,5,"queensW"]],7,7),initial,{...small,probeLimit:100});
  const terminal=report.probes.find(c=>c.kind==="black-king-captured");
  assert.ok(terminal);assert.equal(terminal.terminal,true);assert.equal(terminal.winner,"W");
  assert.equal(terminal.witness.length,2);
  assert.equal(terminal.witness.at(-1).side,"W");assert.equal(terminal.witness.at(-1).captured,"kingsB");
});

test("saved successor histories retain capture identities across entry and recapture",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="misc/pipe_quantum.txt");
  const report=auditBlackDeviation(template,initial,{maxNodes:30,maxEdges:400,maxPlies:12,maxCases:20,probeLimit:100});
  for(const entry of [...report.cases,...report.probes]) {
    const board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
    for(const [key,piece]of entry.setup)if(piece===null)board.delete(key);else board.set(key,piece);
    let side="B";
    for(const move of entry.witness){assert.equal(move.side,side);side=side==="B"?"W":"B";if(move.kind==="wait")continue;
      const from=move.from.join(),to=move.to.join();if(move.deploy){assert.equal(board.has(from),false);board.set(from,move.piece);}
      assert.equal(board.get(from),move.piece,`${entry.id}: source`);assert.equal(board.get(to)??null,move.captured??null,`${entry.id}: capture`);
      board.delete(from);board.set(to,move.piece);}
  }
});

test("actual edge arrivals use the pawn's original component row and stop before White's reply",()=>{
  const template=fixture([[2,4,"pawnsB"]],5,6,"transitions/synthetic.txt");
  const context={id:"shifted-owner",bounds:{minX:0,minY:-4,maxX:4,maxY:5},pieces:template.pieces,
    parts:[{source:template.source,offset:[0,0],width:5,height:6}],
    blackActorOwners:{"2,4":{source:"Translated neighbor",minX:0,minY:2,maxX:4,maxY:5}}};
  const report=auditBlackDeviation(template,[{...initial[0],context,contextId:context.id}],small);
  const escape=report.cases.find(c=>c.kind==="black-piece-reached-component-boundary");
  assert.deepEqual(escape.witness.at(-1).from,[2,3]);assert.deepEqual(escape.witness.at(-1).to,[2,2]);
  assert.equal(escape.analysis.violations[0].owner.minY,2);assert.deepEqual(blackMoves(escape).map(m=>m.to),[[2,3],[2,2]]);
  const guarded=auditBlackDeviation(fixture([[2,1,"pawnsB"],[0,0,"rooksW"]]),initial,small);
  assert.equal(guarded.coverage.setupFailures,0);const failed=guarded.cases.find(c=>c.kind==="black-piece-reached-component-boundary");
  assert.ok(failed);assert.equal(failed.witness.length,1,"The actual edge arrival fails before White could capture there");
});

test("forced pawn scheduling preserves all intermediate boards, replies and complete outcomes",()=>{
  for(const pieces of [
    [[2,8,"pawnsB"]],
    [[2,8,"pawnsB"],[1,3,"pawnsW"],[2,3,"pawnsW"],[1,2,"pawnsW"]],
    [[2,8,"pawnsB"],[0,3,"rooksW"]],
    [[1,4,"pawnsB"],[3,4,"pawnsB"]]
  ]) {
    const template=fixture(pieces,5,10),options={...small,maxPlies:40,maxNodes:2000,maxEdges:10000,probeLimit:100};
    const ordinary=auditBlackDeviation(template,initial,{...options,compressForcedPawns:false});
    const compressed=auditBlackDeviation(template,initial,{...options,compressForcedPawns:true});
    assert.equal(compressed.coverage.searchComplete,true);assert.equal(ordinary.coverage.searchComplete,true);
    for(const key of ["outcomesByKind","pawnMoves","pawnCaptures","whiteReplies","pawnBottomEscapes","failures","closedStates"])
      assert.deepEqual(compressed.coverage[key],ordinary.coverage[key],`${JSON.stringify(pieces)}: ${key}`);
    if(pieces.length===1){assert.ok(compressed.coverage.forcedPawnSteps>=5);assert.ok(compressed.coverage.statesExpanded<ordinary.coverage.statesExpanded);}
    for(const entry of compressed.cases)for(const move of blackMoves(entry))if(move.piece==="pawnsB")assert.equal(move.from[1]-move.to[1],1);
  }
});

test("a general multi-square pawn replacement loses a legal bishop interleaving",()=>{
  const board=new Map([["0,4","bishopsB"],["1,3","pawnsB"],["1,0","pawnsW"]]),bounds={minX:-2,minY:-2,maxX:6,maxY:6};
  assert.equal(finiteMoves([0,4],"bishopsB",board,bounds).has("2,2"),false);
  board.delete("1,3");board.set("1,2","pawnsB");
  assert.equal(finiteMoves([0,4],"bishopsB",board,bounds).has("2,2"),true);
  board.delete("0,4");board.set("2,2","bishopsB");
  assert.equal(finiteMoves([2,2],"bishopsB",board,bounds).has("0,0"),true);
  board.delete("1,2");board.set("1,1","pawnsB");
  assert.equal(finiteMoves([2,2],"bishopsB",board,bounds).has("0,0"),false);
  const report=auditBlackDeviation(fixture([[0,4,"bishopsB"],[1,3,"pawnsB"],[1,0,"pawnsW"]]),initial,
    {...small,maxNodes:100,maxEdges:1000});
  assert.equal(report.coverage.forcedPawnSteps,0,"The mobile bishop prevents forced compression");
  const pass=auditBlackDeviation(fixture([[2,4,"pawnsB"]]),initial,{...small,allowBlackPass:true,maxNodes:20,maxEdges:80});
  assert.equal(pass.coverage.forcedPawnSteps,0,"An abstract Black pass remains an alternative");
});

test("resuming a partial quantum reproduces uninterrupted probes, identities, closure and witnesses",()=>{
  const template=fixture([[1,5,"pawnsB"],[3,5,"pawnsB"]],5,7),options={...small,maxPlies:30,probeLimit:100,workQuantum:3};
  let checkpoint;
  auditBlackDeviation(template,initial,{...options,maxEdges:5},[],{checkpoint:value=>checkpoint=JSON.parse(JSON.stringify(value))});
  assert.ok(checkpoint.frontier>0);
  const packed=packDeviationCheckpoint(checkpoint);assert.ok(packed.historyPool.length);
  checkpoint=unpackDeviationCheckpoint(JSON.parse(JSON.stringify(packed)));
  const resumed=auditBlackDeviation(template,initial,{...options,maxEdges:1000},[],{resume:checkpoint});
  const uninterrupted=auditBlackDeviation(template,initial,{...options,maxEdges:1000});
  assert.deepEqual(resumed,uninterrupted);
  assert.throws(()=>auditBlackDeviation(template,initial,{...options,maxEdges:1000,maxNodes:101},[],{resume:checkpoint}),/Only maxEdges/);
});

test("a saved legal prefix preserves local actor and original guardian history for later moves",()=>{
  const template=fixture([[2,3,"pawnsB"],[2,2,"pawnsW"],[0,4,"bishopsB"]]);
  const prefix=[{side:"B",piece:"bishopsB",from:[0,4],to:[2,2],captured:"pawnsW",role:"local-piece"},
    {side:"W",kind:"wait",reason:"No guardian"}];
  const report=auditBlackDeviation(template,[{id:"prefix",label:"After captured blocker",setup:[],prefix}],{...small,probeLimit:100});
  assert.equal(report.coverage.arrangementCoverage[0].seedBlackTurns,1);
  assert.equal(report.coverage.initialCandidates,0,"No register resource exists");
  assert.ok(report.probes.every(p=>JSON.stringify(p.witness.slice(0,2))===JSON.stringify(prefix)));
  assert.ok(report.cases.some(p=>p.kind==="black-piece-reached-component-boundary"));
});

test("continuation prefixes cannot invent an inside queen, skip a guardian response or pass an actual edge arrival",()=>{
  const template=fixture([[2,2,"pawnsW"],[0,2,"rooksW"],[3,3,"bishopsB"]]);
  const attack={side:"B",piece:"queensB",from:[2,5],to:[2,2],captured:"pawnsW",deploy:true};
  const wait={side:"W",kind:"wait"};
  const run=prefix=>auditBlackDeviation(template,[{id:"invalid",setup:[],prefix}],small);
  assert.throws(()=>run([{...attack,from:[1,2]},wait]),/Register queen deployment is absent/);
  assert.throws(()=>run([{side:"B",piece:"bishopsB",from:[3,3],to:[2,2],captured:"pawnsW"},wait]),/deterministic White response/);
  const pawn=fixture([[2,2,"pawnsB"]]);
  const prefix=[{side:"B",piece:"pawnsB",from:[2,2],to:[2,1],captured:null},wait];
  assert.doesNotThrow(()=>auditBlackDeviation(pawn,[{id:"inside",setup:[],prefix}],small));
  assert.throws(()=>auditBlackDeviation(pawn,[{id:"ended",setup:[],prefix:[...prefix,{side:"B",piece:"pawnsB",from:[2,1],to:[2,0],captured:null},wait]}],small),/component confinement/);
});
