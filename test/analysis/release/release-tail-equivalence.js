import test from "node:test";
import assert from "node:assert/strict";
import {verifyReleaseTail} from "../../../src/analysis/search/release-tail-search.js";

// Independent finite-path oracle: expand every Black path as a flat frontier.
// It uses no verifier callbacks, recursion, cycle detection, or solved cache.
// A cyclic path necessarily reaches the depth boundary and stays unproved.
function brutePaths(graph,root,maxTurns) {
  let frontier=[{node:root,turns:0}],longest=0;
  while(frontier.length) {
    const next=[];
    for(const {node,turns} of frontier) {
      if(turns===maxTurns||!graph[node].length)return {closed:false};
      for(const outcome of graph[node]) {
        if(typeof outcome==="number")next.push({node:outcome,turns:turns+1});
        else if(outcome==="endpoint"||outcome==="terminal")longest=Math.max(longest,turns+1);
        else return {closed:false};
      }
    }
    frontier=next;
  }
  return {closed:true,requiredBlackTurns:longest};
}

function* finiteGraphs(states) {
  const outcomes=["endpoint","terminal","failure","unresolved",...Array.from({length:states},(_,i)=>i)];
  const rows=[[],...outcomes.map(outcome=>[outcome]),...outcomes.flatMap(first=>outcomes.map(second=>[first,second]))];
  const choices=Array(states).fill(0);
  for(;;) {
    yield choices.map(index=>rows[index]);
    let digit=0;
    while(digit<states&&++choices[digit]===rows.length){choices[digit]=0;digit++;}
    if(digit===states)return;
  }
}

function verifyGraph(graph,{root=0,maxTurns=3,maxEdges=64,solved=new Map(),offset=0}={}) {
  const visits=[],pending=[];
  const result=verifyReleaseTail({state:root,offset},{
    maxBlackTurns:maxTurns,maxEdges,solved,
    keyOf:node=>node.offset>0?null:String(node.state),
    moves:node=>graph[node.state].map((_,index)=>index).slice(node.offset),
    advance:(node,index)=>{
      visits.push([node.state,index]);
      const outcome=graph[node.state][index];
      return typeof outcome==="number"?{kind:"continue",node:{state:outcome,offset:0}}:{kind:outcome};
    },
    onPending:(node,cursor)=>pending.push({node,cursor}),
  });
  return {result,solved,visits,pending};
}

function assertEquivalent(actual,expected,graph,depth) {
  if(actual.closed!==expected.closed||(actual.closed&&actual.requiredBlackTurns!==expected.requiredBlackTurns))
    assert.fail(`Tail closure differs from independent paths: ${JSON.stringify({graph,depth,actual,expected})}`);
}

function verifyCertificates(graph,solved) {
  for(const [state,turns] of solved) {
    const proof=brutePaths(graph,Number(state),turns);
    if(!proof.closed||proof.requiredBlackTurns!==turns)
      assert.fail(`An unfinished or cyclic position entered the positive cache: ${JSON.stringify({graph,state,turns,proof})}`);
  }
}

test("tail closure matches independent paths on every graph of up to three states and two ordered Black choices",()=>{
  let graphs=0,comparisons=0;
  for(let states=1;states<=3;states++)for(const graph of finiteGraphs(states)) {
    graphs++;
    // First solve with enough edge budget for the entire depth-three binary
    // tree. Then reuse its positive certificates at smaller depth allowances.
    const solved=new Map();
    for(const depth of [3,2,1]) {
      const actual=verifyGraph(graph,{maxTurns:depth,solved}).result;
      assertEquivalent(actual,brutePaths(graph,0,depth),graph,depth);comparisons++;
      verifyCertificates(graph,solved);
    }
  }
  assert.equal(graphs,187073);assert.equal(comparisons,561219);
});

test("all small edge budgets preserve unresolved and cyclic obligations instead of publishing false certificates",()=>{
  let comparisons=0;
  for(let states=1;states<=2;states++)for(const graph of finiteGraphs(states))for(const depth of [1,2,3])for(let budget=0;budget<=8;budget++) {
    const {result,solved,visits}=verifyGraph(graph,{maxTurns:depth,maxEdges:budget}),expected=brutePaths(graph,0,depth);
    assert.equal(result.edges,visits.length);assert.ok(result.edges<=budget);
    if(result.closed)assertEquivalent(result,expected,graph,depth);
    if(result.pending||result.unresolved||result.failures||result.cycles)assert.equal(result.closed,false);
    verifyCertificates(graph,solved);comparisons++;
  }
  assert.equal(comparisons,50760);
});

test("a completed partial reply suffix never certifies an earlier failure, unresolved response, or cycle",()=>{
  for(const first of ["failure","unresolved",0])for(const last of ["endpoint","terminal",1]) {
    const graph=[[first,last],["endpoint","terminal"]],solved=new Map();
    const suffix=verifyGraph(graph,{offset:1,solved}).result;
    assert.equal(suffix.closed,true);assert.equal(solved.has("0"),false,"A suffix key must be null");
    const whole=verifyGraph(graph,{solved,maxTurns:4}).result;
    assert.equal(whole.closed,false);assert.equal(solved.has("0"),false);
    verifyCertificates(graph,solved);
  }
});

test("a partial suffix does not consume an existing complete-position certificate",()=>{
  const graph=[["endpoint","terminal"]],solved=new Map();
  assert.equal(verifyGraph(graph,{solved}).result.closed,true);
  const suffix=verifyGraph(graph,{offset:1,solved});
  assert.deepEqual(suffix.visits,[[0,1]]);assert.equal(suffix.result.transpositionHits,0);
  assert.equal(suffix.result.closed,true);assert.equal(solved.get("0"),1);
  const limited=verifyGraph(graph,{offset:1,solved,maxEdges:0});
  assert.equal(limited.result.closed,false);assert.equal(limited.result.pending,1);
});

test("warm positive certificates retain their required depth even at a zero-edge budget",()=>{
  const graph=[[1,2],["endpoint"],[1]],solved=new Map();
  const full=verifyGraph(graph,{solved,maxTurns:3}).result;
  assert.equal(full.closed,true);assert.equal(solved.get("0"),3);
  const shallow=verifyGraph(graph,{solved,maxTurns:2,maxEdges:0}).result;
  assert.equal(shallow.closed,false);assert.equal(shallow.transpositionHits,0);
  const reused=verifyGraph(graph,{solved,maxTurns:3,maxEdges:0}).result;
  assert.equal(reused.closed,true);assert.equal(reused.edges,0);assert.equal(reused.requiredBlackTurns,3);
});
