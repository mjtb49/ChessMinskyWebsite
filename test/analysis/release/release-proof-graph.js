import test from "node:test";
import assert from "node:assert/strict";
import {ReleaseProofGraph} from "../../../src/analysis/search/release-proof-graph.js";

test("a shared completed diamond propagates its exact maximum Black-turn distance",()=>{
  const graph=new ReleaseProofGraph();
  graph.open("root",["left","right"]);graph.record("root","left",{child:"a"});graph.record("root","right",{child:"b"});
  graph.open("a",["continue"]);graph.record("a","continue",{child:"shared"});
  graph.open("b",["continue","finish"]);graph.record("b","continue",{child:"shared"});graph.record("b","finish",{terminal:true,success:true});
  assert.equal(graph.get("root"),undefined);graph.open("shared",["queen","king"]);
  graph.record("shared","queen",{terminal:true,success:true});assert.equal(graph.get("a"),undefined);
  graph.record("shared","king",{terminal:true,success:true});
  assert.deepEqual(graph.get("shared"),{success:true,blackTurns:1});
  assert.deepEqual(graph.get("a"),{success:true,blackTurns:2});assert.deepEqual(graph.get("root"),{success:true,blackTurns:3});
});

test("a partial reply cursor cannot discard its earlier sibling obligation",()=>{
  const graph=new ReleaseProofGraph();graph.open("root",["earlier","remaining"]);
  graph.record("root","remaining",{terminal:true,success:true});assert.equal(graph.get("root"),undefined);
  assert.throws(()=>graph.open("root",["remaining"]),/full legal reply set changed/);
  graph.open("root",["remaining","earlier"]);assert.equal(graph.get("root"),undefined);
  graph.record("root","earlier",{pending:true});assert.equal(graph.get("root"),undefined);
  graph.record("root","earlier",{child:"unfinished"});assert.equal(graph.get("root"),undefined);
  graph.open("unfinished",["release"]);graph.record("unfinished","release",{terminal:true,success:true});
  assert.deepEqual(graph.get("root"),{success:true,blackTurns:2});
});

test("failures, unsupported policies and context leaves resolve negatively only after all replies are accounted",()=>{
  for(const terminal of ["failure","unsupported-policy","context-required"]){
    const graph=new ReleaseProofGraph();graph.open("root",["negative","unseen"]);
    graph.record("root","negative",{terminal:true,success:false});assert.equal(graph.get("root"),undefined,terminal);
    graph.record("root","unseen",{terminal:true,success:true});assert.deepEqual(graph.get("root"),{success:false,blackTurns:1});
  }
  const graph=new ReleaseProofGraph();graph.open("root",["local"]);graph.record("root","local",{child:"remote-turn"});
  graph.open("remote-turn",[]);assert.equal(graph.get("remote-turn"),undefined);
  assert.deepEqual(graph.noMoves("remote-turn"),{success:false,blackTurns:0});
  assert.deepEqual(graph.get("root"),{success:false,blackTurns:1});
});

test("cycles cannot establish success or absorb unresolved siblings",()=>{
  const graph=new ReleaseProofGraph();graph.open("root",["loop","finish"]);
  graph.record("root","loop",{child:"child"});graph.record("root","finish",{terminal:true,success:true});
  graph.open("child",["back","failed"]);graph.record("child","back",{child:"root"});graph.record("child","failed",{terminal:true,success:false});
  assert.equal(graph.get("root"),undefined);assert.equal(graph.get("child"),undefined);
  graph.open("self",["again"]);graph.record("self","again",{child:"self"});assert.equal(graph.get("self"),undefined);
});

test("unknown and ply-limited leaves remain pending until real evidence arrives",()=>{
  const graph=new ReleaseProofGraph();graph.open("root",["unknown","ply-limit"]);
  graph.record("root","unknown",{child:"later"});graph.record("root","ply-limit",{pending:true});
  graph.open("later",["finish"]);assert.equal(graph.get("root"),undefined);
  graph.record("later","finish",{terminal:true,success:true});assert.equal(graph.get("root"),undefined);
  graph.record("root","ply-limit",{terminal:true,success:true});assert.deepEqual(graph.get("root"),{success:true,blackTurns:2});
});

test("repeated edges are idempotent while contradictory evidence and incomplete legal sets are rejected",()=>{
  const graph=new ReleaseProofGraph();
  assert.throws(()=>graph.record("root","move",{pending:true}),/Open the full/);
  assert.throws(()=>graph.open("root",["move","move"]),/Duplicate/);graph.open("root",["move"]);
  assert.throws(()=>graph.record("root","absent",{terminal:true,success:true}),/absent from/);
  graph.record("root","move",{pending:true});graph.record("root","move",{pending:true});
  graph.record("root","move",{child:"same"});graph.record("root","move",{child:"same"});
  graph.record("root","move",{pending:true});
  for(const different of [{child:"other"},{terminal:true,success:true}])assert.throws(()=>graph.record("root","move",different),/Conflicting/);
  assert.throws(()=>graph.noMoves("root"),/with legal replies/);
  graph.noMoves("same");assert.deepEqual(graph.get("root"),{success:false,blackTurns:1});
  assert.throws(()=>graph.open("same",["invented"]),/full legal reply set changed/);
  assert.throws(()=>{graph.get("root").success=true;},TypeError);
});

test("all two-level reply graphs match exhaustive completion and distance calculations",()=>{
  const outcomes=["success","negative","unknown","pending","child"];
  for(const first of outcomes)for(const second of outcomes)for(const child of ["success","negative","unknown","no-moves"]){
    const graph=new ReleaseProofGraph();graph.open("root",["one","two"]);
    for(const[move,outcome]of [["one",first],["two",second]]){
      if(outcome==="success"||outcome==="negative")graph.record("root",move,{terminal:true,success:outcome==="success"});
      else if(outcome==="pending")graph.record("root",move,{pending:true});
      else if(outcome==="child")graph.record("root",move,{child:"child"});
    }
    if(child==="no-moves")graph.noMoves("child");
    else if(child!=="unknown"){graph.open("child",["finish"]);graph.record("child","finish",{terminal:true,success:child==="success"});}
    const unresolved=[first,second].some(outcome=>outcome==="unknown"||outcome==="pending"||outcome==="child"&&child==="unknown");
    const expected=unresolved?undefined:{success:[first,second].every(outcome=>outcome==="success"||outcome==="child"&&child==="success"),
      blackTurns:[first,second].includes("child")&&child!=="no-moves"?2:1};
    assert.deepEqual(graph.get("root"),expected,`${first}/${second}/${child}`);
  }
});
