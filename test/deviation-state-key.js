import test from "node:test";
import assert from "node:assert/strict";
import {deviationStateKey} from "../dist/deviation-state-key.js";
import {finiteMoves,squareKey} from "../dist/finite-review-board.js";
import {outsideQueenProbes,auditBlackDeviation} from "../dist/black-deviation-audit.js";
import {compileWhiteCapturePolicy,chooseWhiteCapture} from "../dist/white-strategy.js";

const actor=(piece,id)=>({piece,id});
const signature=(queensUsed,entries,options)=>deviationStateKey({queensUsed,delta:new Map(entries)},options);

test("only reserve queen serial numbers are quotiented, preserving resources and original actor identities",()=>{
  const entries=[["1,1",actor("queensB","reserve:0")],["3,2",actor("queensB","reserve:2")],["0,0",null]];
  const renamed=[["0,0",null],["3,2",actor("queensB","reserve:0")],["1,1",actor("queensB","reserve:2")]];
  assert.equal(signature(3,entries),signature(3,renamed));
  assert.notEqual(signature(3,entries,{canonicalReserveQueens:false}),signature(3,renamed,{canonicalReserveQueens:false}));
  assert.notEqual(signature(2,entries),signature(3,entries),"A captured reserve is still consumed");
  assert.notEqual(signature(0,[]),signature(3,[]),"Empty deltas do not restore spent reserves");
  assert.notEqual(signature(3,[]),signature(3,[["0,0",null]]),"Captured original blockers remain absent");
  for(const piece of ["queensW","pawnsW","pawnsB","bishopsB","kingsB"])
    assert.notEqual(signature(3,[["1,1",actor(piece,"reserve:0")]]),signature(3,[["1,1",actor(piece,"reserve:1")]]));
  for(const piece of ["queensW","pawnsW","pawnsB","queensB"])
    assert.notEqual(signature(3,[["1,1",actor(piece,"at:1,1")]]),signature(3,[["1,1",actor(piece,"at:2,2")]]),
      "Resident queens and replacement guardians retain their own identities");
  assert.notEqual(signature(3,[["1,1",actor("queensB","at:1,1")]]),signature(3,[["1,1",actor("queensB","reserve:1")]]));
});

// Exhaust the actual finite chess graph, with no node/depth/edge sampling.
// Both traversals use the same legal Black moves, fresh deployments and the
// production deterministic White policy. Only the visited-state key changes.
function exhaust({pieces,bounds},canonicalReserveQueens) {
  const initial=new Map(pieces.map(([x,y,piece])=>[`${x},${y}`,actor(piece,`at:${x},${y}`)]));
  const template={source:"Synthetic reserve permutation",width:bounds.maxX+1,height:bounds.maxY+1,pieces};
  const policy=compileWhiteCapturePolicy(template),boardOf=actors=>new Map([...actors].map(([at,value])=>[at,value.piece]));
  const deltaOf=actors=>new Map([...new Set([...initial.keys(),...actors.keys()])].flatMap(at=>{
    const current=actors.get(at),original=initial.get(at);
    return current?.piece===original?.piece&&current?.id===original?.id?[]:[[at,current??null]];
  }));
  const key=(node,canonical=canonicalReserveQueens)=>deviationStateKey({queensUsed:node.used,delta:deltaOf(node.actors)},{canonicalReserveQueens:canonical});
  const start={actors:initial,used:pieces.filter(([, ,piece])=>piece==="queensB").length,history:[]};
  const seen=new Set([key(start)]),states=new Set(),failures=new Set(),transitions=new Set(),queue=[start];
  let edges=0,maximumQueensUsed=0,captures=0;
  for(let cursor=0;cursor<queue.length;cursor++) {
    assert.ok(queue.length<10000,"The deliberately tiny finite fixture must exhaust");
    const node=queue[cursor],board=boardOf(node.actors),beforeKey=key(node,true);states.add(beforeKey);
    const local=[...board].filter(([,piece])=>piece.endsWith("B")).flatMap(([at,piece])=>{
      const from=at.split(",").map(Number);
      return [...finiteMoves(from,piece,board,bounds)].map(to=>({from,to:to.split(",").map(Number),piece,captured:board.get(to)??null,side:"B"}));
    });
    const deployed=node.used<3?outsideQueenProbes(board,bounds).moves.map(move=>({...move,side:"B"})):[];
    for(const move of [...local,...deployed]) {
      edges++;const actors=new Map(node.actors),from=squareKey(move.from),to=squareKey(move.to);
      const moving=move.deploy?actor("queensB",`reserve:${node.used}`):actors.get(from);
      actors.delete(from);actors.set(to,moving);
      const next={actors,used:node.used+Number(Boolean(move.deploy)),history:[...node.history,move]};
      maximumQueensUsed=Math.max(maximumQueensUsed,next.used);
      let outcome=move.captured==="kingsW"?"white-king-captured":"continue",whiteMove=null;
      if(outcome==="continue") {
        const blackBoard=boardOf(actors),reply=chooseWhiteCapture(blackBoard,move,policy,{history:next.history,
          kingSquares:[...blackBoard].filter(([,piece])=>piece==="kingsB").map(([at])=>at.split(",").map(Number))});
        if(reply.ok) {
          whiteMove={from:reply.from,to:reply.to,piece:reply.piece,captured:blackBoard.get(squareKey(reply.to)),side:"W"};
          const captureFrom=squareKey(reply.from),captureTo=squareKey(reply.to),guardian=actors.get(captureFrom);
          assert.ok(finiteMoves(reply.from,reply.piece,blackBoard,bounds,true).has(captureTo));
          actors.delete(captureFrom);actors.set(captureTo,guardian);next.history.push(whiteMove);captures++;
          if(whiteMove.captured==="kingsB")outcome="black-king-captured";
        } else next.history.push({side:"W",kind:"wait"});
        if(move.piece==="pawnsB"&&actors.get(to)===moving&&move.to[1]===bounds.minY)outcome="pawn-bottom-escape";
      }
      const afterKey=key(next,true);
      transitions.add(JSON.stringify([beforeKey,move.from,move.to,move.piece,Boolean(move.deploy),whiteMove,outcome,afterKey]));
      if(["white-king-captured","pawn-bottom-escape"].includes(outcome))failures.add(JSON.stringify([outcome,afterKey]));
      if(outcome!=="continue")continue;
      const nextKey=key(next);if(!seen.has(nextKey)){seen.add(nextKey);queue.push(next);}
    }
  }
  return {states,failures,transitions,expanded:seen.size,edges,maximumQueensUsed,captures};
}

test("exhaustive three-queen graphs preserve all semantic states, legal transitions and failures after serial-number renaming",t=>{
  const variants=[
    {pieces:[],bounds:{minX:0,maxX:2,minY:0,maxY:0}},
    {pieces:[[0,0,"pawnsW"]],bounds:{minX:0,maxX:1,minY:0,maxY:1}},
    {pieces:[[0,0,"pawnsW"],[1,1,"queensB"]],bounds:{minX:0,maxX:1,minY:0,maxY:1}},
    {pieces:[[0,0,"kingsW"]],bounds:{minX:0,maxX:1,minY:0,maxY:1}},
    {pieces:[[0,1,"pawnsB"],[1,0,"pawnsW"]],bounds:{minX:0,maxX:1,minY:0,maxY:1}},
  ];
  let reductions=0,failures=0,captures=0,originalEdges=0,canonicalEdges=0,originalStates=0,canonicalStates=0;
  for(const fixture of variants) {
    const original=exhaust(fixture,false),canonical=exhaust(fixture,true);
    assert.deepEqual(canonical.states,original.states);
    assert.deepEqual(canonical.failures,original.failures);
    assert.deepEqual(canonical.transitions,original.transitions,"Every actual Black move and fixed White response remains represented");
    assert.equal(canonical.maximumQueensUsed,3);
    assert.ok(canonical.expanded<=original.expanded);assert.ok(canonical.edges<=original.edges);
    if(canonical.expanded<original.expanded)reductions++;
    failures+=canonical.failures.size;captures+=canonical.captures;
    originalEdges+=original.edges;canonicalEdges+=canonical.edges;originalStates+=original.expanded;canonicalStates+=canonical.expanded;
  }
  assert.ok(reductions>=3,"Different deployment orders and later queen swaps really merge");
  assert.ok(failures>0);assert.ok(captures>0);
  t.diagnostic(`Complete toy graphs: ${originalStates} → ${canonicalStates} expanded states; ${originalEdges} → ${canonicalEdges} evaluated edges, with identical semantic transitions and failures.`);
});

test("standard audit checkpoints reject pre-quotient or differently keyed transposition tables",()=>{
  const template={id:0,source:"Synthetic checkpoint",width:7,height:8,pieces:[[2,5,"pawnsB"],[4,5,"pawnsB"]]};
  const arrangements=[{id:"initial",setup:[]}],options={maxQueens:0,maxPlies:30,maxNodes:100,maxEdges:1,maxFrontier:100};let checkpoint;
  auditBlackDeviation(template,arrangements,options,[],{checkpoint:value=>checkpoint=value});
  assert.equal(JSON.parse(checkpoint.input)[0],"strict-original-mobility/6");
  assert.throws(()=>auditBlackDeviation(template,arrangements,{...options,maxEdges:100},[],{resume:checkpoint,canonicalReserveQueens:false}),/Checkpoint inputs/);
  const old=structuredClone(checkpoint),input=JSON.parse(old.input);input[0]="strict-original-mobility/5";old.input=JSON.stringify(input);
  assert.throws(()=>auditBlackDeviation(template,arrangements,{...options,maxEdges:100},[],{resume:old}),/Checkpoint inputs/);
});
