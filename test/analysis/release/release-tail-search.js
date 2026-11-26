import test from "node:test";
import assert from "node:assert/strict";
import {verifyReleaseTail} from "../../../src/analysis/search/release-tail-search.js";

function run(graph,options={}){
  const leaves=[],pending=[],traversed=[];
  const result=verifyReleaseTail("root",{keyOf:n=>n,moves:n=>Object.keys(graph[n]??{}),advance:(node,move)=>{
    traversed.push([node,move]);const target=graph[node][move];
    return typeof target==="string"?{kind:"continue",node:target}:target;
  },onLeaf:x=>leaves.push(x),onPending:(node,cursor)=>pending.push({node,...cursor}),...options});
  return {result,leaves,pending,traversed};
}
const endpoint={kind:"endpoint"};

test("a tail checks every Black reply including a sacrifice that postpones the queen move",()=>{
  const graph={root:{quiet:endpoint,sacrifice:"afterCapture",other:endpoint},afterCapture:{one:endpoint,two:endpoint}};
  const {result,traversed}=run(graph);
  assert.equal(result.closed,true);assert.equal(result.edges,5);assert.equal(result.endpoints,4);
  assert.equal(result.rootRepliesTested,3);assert.equal(result.requiredBlackTurns,2);
  assert.deepEqual(traversed,[['root','quiet'],['root','sacrifice'],['afterCapture','one'],['afterCapture','two'],['root','other']]);
});

test("endpoint availability does not hide an unsafe Black reply or an unsupported White response",()=>{
  for(const kind of ["failure","unresolved"]){
    const {result,leaves}=run({root:{one:endpoint,two:{kind},three:endpoint}});
    assert.equal(result.closed,false);assert.equal(result.edges,3);assert.equal(result.endpoints,2);
    assert.equal(result[kind==='failure'?'failures':'unresolved'],1);assert.equal(leaves[1].kind,kind);
  }
});

test("edge exhaustion retains the exact untested cursor without repeating consumed edges",()=>{
  const {result,pending,traversed}=run({root:{one:endpoint,two:endpoint,three:endpoint}},{maxEdges:2});
  assert.equal(result.closed,false);assert.equal(result.edges,2);assert.equal(result.pending,1);
  assert.deepEqual(pending,[{node:"root",reason:"edge-limit",moves:["one","two","three"],offset:2}]);
  assert.deepEqual(traversed,[['root','one'],['root','two']]);
});

test("a depth boundary preserves a real successor instead of assuming its next queen move",()=>{
  const {result,pending}=run({root:{one:"later"},later:{finish:endpoint}},{maxBlackTurns:1});
  assert.equal(result.closed,false);assert.equal(result.edges,1);assert.equal(result.endpoints,0);
  assert.deepEqual(pending,[{node:"later",reason:"depth-limit"}]);
});

test("exact convergent terminal subgraphs are reused but cycles cannot certify progress",()=>{
  const closed=run({root:{one:"same",two:"same"},same:{finish:endpoint}});
  assert.equal(closed.result.closed,true);assert.equal(closed.result.edges,3);assert.equal(closed.result.transpositionHits,1);
  const cycle=run({root:{loop:"root",finish:endpoint}});
  assert.equal(cycle.result.closed,false);assert.equal(cycle.result.cycles,1);assert.equal(cycle.result.endpoints,1);
  assert.equal(cycle.pending[0].reason,"cycle");
});

test("a cached certificate cannot bypass the requested tail depth",()=>{
  const {result,pending}=run({root:{direct:"shared",indirect:"middle"},shared:{finish:endpoint},middle:{next:"shared"}});
  assert.equal(result.closed,false);assert.equal(result.transpositionHits,0);
  assert.equal(pending[0].node,"shared");assert.equal(pending[0].reason,"depth-limit");
});

test("no Black move requires context and never becomes a synthetic passing turn",()=>{
  const {result,leaves}=run({root:{}});
  assert.equal(result.closed,false);assert.equal(result.edges,0);assert.equal(result.unresolved,1);
  assert.equal(leaves[0].reason,"no-black-moves");
});

test("phase-scoped cache reuses only complete certificates and preserves their depth",()=>{
  const solved=new Map(),graph={root:{next:"one"},one:{finish:endpoint}};
  const initial=run(graph,{solved});assert.equal(initial.result.closed,true);assert.equal(solved.get("root"),2);
  const reused=run(graph,{solved});assert.equal(reused.result.closed,true);assert.equal(reused.result.edges,0);
  assert.equal(reused.result.transpositionHits,1);
  const shallow=run(graph,{solved,maxBlackTurns:1});assert.equal(shallow.result.closed,false);
  const unfinished=new Map();run(graph,{solved:unfinished,maxEdges:1});assert.equal(unfinished.size,0);
});

test("a suffix of a partially expanded move list cannot publish a full-position certificate",()=>{
  const solved=new Map();
  const {result}=run({root:{untested:endpoint}},{solved,keyOf:()=>null});
  assert.equal(result.closed,true);assert.equal(result.edges,1);assert.equal(solved.size,0);
});
