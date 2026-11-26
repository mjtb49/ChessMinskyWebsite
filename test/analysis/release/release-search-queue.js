import test from "node:test";
import assert from "node:assert/strict";
import {ReleaseSearchQueue} from "../../../src/analysis/search/release-search-queue.js";

function scanTake(queue,{shallowest=false,shortestFirst=true,allowUnopened=true,allowTail=true}={}){
  let index=-1;
  for(let i=0;i<queue.length;i++){
    const tail=queue[i].tailCandidate&&allowTail;
    if(!allowUnopened&&!queue[i].pendingMoves&&!tail)continue;
    if(index<0){index=i;continue;}
    if(shallowest){if(queue[i].history.length<queue[index].history.length)index=i;}
    else if(!shortestFirst||(queue[i].releaseDistance??Infinity)<=(queue[index].releaseDistance??Infinity))index=i;
  }
  return index<0?null:queue.splice(index,1)[0];
}

const node=(id,depth,distance,extra={})=>({id,history:Array(depth).fill(null),releaseDistance:distance,...extra});

test("release queue preserves oldest shallow and newest short-tail ties",()=>{
  const queue=new ReleaseSearchQueue();
  for(const item of [node("old",3,2),node("new",3,2),node("short",8,1),node("shallow",1,8)])queue.push(item);
  assert.equal(queue.take({shallowest:true}).id,"shallow");
  assert.equal(queue.take().id,"short");
  assert.equal(queue.take().id,"new");
  assert.equal(queue.take().id,"old");
  assert.equal(queue.take(),null);assert.equal(queue.length,0);
  for(const item of [node("old",3,Infinity),node("new",3,Infinity)])queue.push(item);
  assert.equal(queue.take({shallowest:true}).id,"old");
  assert.equal(queue.take({shortestFirst:false}).id,"new");
});

test("node limits preserve opened cursors and defer tails until root replies finish",()=>{
  const queue=new ReleaseSearchQueue();
  queue.push(node("opened",6,9,{pendingMoves:[]}));
  queue.push(node("tail",5,1,{tailCandidate:true}));
  queue.push(node("unopened",1,0));
  assert.equal(queue.take({allowUnopened:false,allowTail:false}).id,"opened");
  assert.equal(queue.take({allowUnopened:false,allowTail:false}),null);
  assert.equal(queue.length,2);
  assert.equal(queue.take({allowUnopened:false,allowTail:true}).id,"tail");
  assert.equal(queue.take({allowUnopened:false}),null);
  assert.equal(queue.take({allowUnopened:true}).id,"unopened");
});

test("a resumed cursor gets its new array position and cached closures leave order intact",()=>{
  const queue=new ReleaseSearchQueue();
  const first=node("first",1,3),second=node("second",1,3),third=node("third",1,3);
  [first,second,third].forEach(item=>queue.push(item));
  assert.equal(queue.take({shallowest:true}),first);
  queue.push({...first,pendingMoves:[],nextCandidate:2});
  assert.equal(queue.removeIf(item=>item.id==="third"),1);
  assert.deepEqual(queue.snapshot().map(item=>item.id),["second","first"]);
  assert.equal(queue.take().id,"first");assert.equal(queue.take().id,"second");
});

test("indexed release scheduling matches the former scan under randomized caps, removals and resumptions",()=>{
  let seed=83781;
  const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  const queue=new ReleaseSearchQueue(),reference=[];let id=0;
  const add=()=>{const item=node(id++,random(70),random(4)?random(12):Infinity,
    random(3)===0?{pendingMoves:[],nextCandidate:random(50)}:random(2)?{tailCandidate:true}:{});
    queue.push(item);reference.push(item);};
  for(let i=0;i<300;i++)add();
  for(let step=0;step<16000;step++){
    if(random(3)===0||!reference.length){add();if(random(2))add();}
    else if(random(12)===0){
      const divisor=2+random(19),residue=random(divisor),predicate=item=>item.id%divisor===residue;
      const removed=reference.filter(predicate).length;
      assert.equal(queue.removeIf(predicate),removed);
      for(let i=reference.length-1;i>=0;i--)if(predicate(reference[i]))reference.splice(i,1);
    }else{
      const options={shallowest:step%4===0,shortestFirst:random(5)!==0,allowUnopened:random(2)!==0,allowTail:random(2)!==0};
      const expected=scanTake(reference,options),actual=queue.take(options);
      assert.equal(actual,expected,`different cursor at step ${step}`);
      if(actual&&random(3)===0){const resumed={...actual,pendingMoves:[],nextCandidate:(actual.nextCandidate??0)+1};
        queue.push(resumed);reference.push(resumed);}
    }
    assert.equal(queue.length,reference.length);
    if(step%97===0)assert.deepEqual(queue.snapshot(),reference);
  }
  while(reference.length)assert.equal(queue.take(),scanTake(reference));
  assert.equal(queue.take(),null);
});
