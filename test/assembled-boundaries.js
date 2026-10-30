import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {loadPieceLibrary} from "../src/build-chess-machines.js";
import {horizontalIntrusionContexts} from "../dist/black-intrusion-audit.js";
import {initialBoundaryMoves,finiteBoundaryGame,traceAssembledBoundary,verifyAssembledBoundaries} from "../tools/verify-assembled-boundaries.js";

const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));

test("horizontal audit neighbors exactly match the construction's path attachment geometry",async()=>{
  const library=await loadPieceLibrary();
  for(const right of [true,false]){
    const input=library.TRANSITION_ENTRANCES_WHITE_IO.get(right).make(0,0);
    const first=input.attachToPath(library.TRANSITION_HORIZONTAL_WHITE_IO,"pathExit",[1,0]);
    const second=first.attachToPath(library.TRANSITION_HORIZONTAL_WHITE_IO,"pathExit",[1,0]);
    const exit=second.attachToPath(library.TRANSITION_EXITS_WHITE_IO.get(2),"pathExit",[1,0]);
    const parts=[input,first,second,exit],template=templates.find(t=>t.source===input.type.source);
    const context=horizontalIntrusionContexts(template,templates)[0];
    assert.deepEqual(context.parts.map(p=>[p.source,...p.offset]),parts.map(p=>[p.type.source,p.minX,p.minY]));
    const assembled=new Map();for(const part of parts)for(const[square,piece]of part.type.pieces){const[x,y]=square.split(",").map(Number);assembled.set(`${x+part.minX},${y+part.minY}`,piece);}
    assert.deepEqual(new Map(context.pieces.map(([x,y,p])=>[`${x},${y}`,p])),assembled);
    const game=finiteBoundaryGame(context.pieces,context.bounds);
    for(const move of initialBoundaryMoves(template))assert.equal((await game.move(move.from,move.to)).ok,false,"Neighboring pawns forbid every isolated edge-bishop move");
  }
});

test("boundary continuation distinguishes an actual recapture from a real open-board escape",async()=>{
  const bounds={minX:0,minY:0,maxX:4,maxY:4};
  const guarded=finiteBoundaryGame([[0,0,"bishopsB"],[2,2,"queensW"]],bounds);
  const reply=await traceAssembledBoundary(guarded,[0,0]);
  assert.equal(reply.status,"recapturable-in-assembly");assert.deepEqual(reply.capturers[0].from,[2,2]);
  const open=finiteBoundaryGame([[0,0,"bishopsB"]],bounds);
  const escape=await traceAssembledBoundary(open,[0,0]);
  assert.equal(escape.status,"confirmed-escape-in-assembly");assert.ok(escape.followup.some(m=>m.side==="B"));
  assert.ok(escape.survivor.some(n=>n<0||n>4));
});

test("one-actor containment and exhausted continuation budgets never claim global containment",async()=>{
  const bounds={minX:0,minY:0,maxX:4,maxY:4};
  const blocked=finiteBoundaryGame([[2,2,"bishopsB"],[1,1,"pawnsB"],[1,3,"pawnsB"],[3,1,"pawnsB"],[3,3,"pawnsB"]],bounds);
  const closed=await traceAssembledBoundary(blocked,[2,2]);assert.equal(closed.status,"contained-single-actor");assert.match(closed.limitation,/another Black actor/);
  const limited=await traceAssembledBoundary(finiteBoundaryGame([[2,2,"bishopsB"]],bounds),[2,2],[],{maxNodes:0});
  assert.equal(limited.status,"unresolved-continuation");assert.equal(limited.coverage.complete,false);
});

test("all initial isolated boundary moves are rejected by concrete assembled neighbors",async()=>{
  const report=await verifyAssembledBoundaries({auditReport:{templates:[]}});
  assert.equal(report.summary.sources,3);assert.deepEqual(report.summary.missingSources,[]);
  assert.ok(report.summary.cases>=24);assert.ok(report.cases.every(c=>c.status==="illegal-in-assembly"));
  assert.ok(report.cases.some(c=>c.position==="small-white-io"&&c.source.includes("Connector")));
  assert.ok(report.cases.some(c=>c.source.includes("Entrance-L with White")));
});
