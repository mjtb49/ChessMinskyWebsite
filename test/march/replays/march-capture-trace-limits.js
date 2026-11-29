import assert from "node:assert/strict";
import test from "node:test";
import {auditTrace,traceCounters} from "../../../tools/march/evidence/check-march-capture-traces.js";

const pieces=[[0,0,"queensW"],[10,2,"pawnsW"]],source="state_caps/example_state_middle.txt";
const template={source,pieces,pieceMap:new Map(pieces.map(([x,y,p])=>[[x,y].join(),p]))};
const store={templates:[template],manifest:{fiftyMoveRule:false,markers:{whiteQueenStart:[90,90]},
  lines:[[0,5,-5,0,1,10,0,0,"pipe"]]},componentsFor:async()=>[]};
const trial={activations:[{source,componentOrigin:[0,0],queenOrigin:[0,0],ply:1}]};

function trace(){
  const moves=[],issues=[],stats=traceCounters();
  function add(piece,from,to,extra={}){
    const halfmoveClock=piece.startsWith("pawns")||extra.captured?0:(moves.at(-1)?.halfmoveClock??0)+1;
    moves.push({piece,from,to,halfmoveClock,...extra});
  }
  add("queensW",[0,0],[4,0]);
  const audit=()=>auditTrace(store,moves,trial,stats,(type,detail)=>issues.push({type,...detail}));
  return {add,audit,issues,moves,stats};
}

test("a later king capture on an unclocked board cannot hide a previous 100-ply gap or a pipe crossing",async()=>{
  const {add,audit,issues,stats}=trace();
  for(let n=0;n<50;n++){
    add("bishopsB",n%2?[41,41]:[40,40],n%2?[40,40]:[41,41]);
    if(n===0)add("queensW",[4,0],[6,0]);
    else add("kingsW",n%2?[80,80]:[80,81],n%2?[80,81]:[80,80]);
  }
  add("bishopsB",[40,40],[41,41]);add("queensW",[6,0],[20,0],{captured:"kingsB"});
  await audit();
  assert.deepEqual(issues.map(w=>[w.type,w.ply]),[["forbiddenPipe",3],["quietClock",100],["unobservedOver40",103]]);
  assert.equal(stats.boards.unclocked.maxClock,102);
  assert.equal(stats.boards.unclocked.dueWhiteTurns,6);
  assert.equal(stats.boards.unclocked.deferredWhiteTurns,5);
});

test("an opening on White turn 41 certifies 40 vacancy moves, a later opening needs review",async()=>{
  for(const waiting of [40,41]){
    const {add,audit,issues,stats}=trace();
    for(let n=0;n<waiting;n++){
      add("pawnsB",[100,100-n],[100,99-n]);
      add("kingsW",n%2?[80,81]:[80,80],n%2?[80,80]:[80,81]);
    }
    add("pawnsB",[100,100-waiting],[100,99-waiting]);
    add("pawnsW",[10,2],[10,3],{stage:"open-wall"});
    await audit();
    assert.equal(stats.maxObservedUpperBound,waiting);
    assert.deepEqual(issues.map(w=>w.type),waiting===40?[]:["vacancyUpperBound"]);
  }
});
