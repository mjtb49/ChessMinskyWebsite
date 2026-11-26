import assert from "node:assert/strict";
import test from "node:test";
import {visitMarchPlacements} from "../../../src/review/march/departures/march-setup-placements.js";

function fixture(templates,placements,size=64){
  const chunks={},reads=new Map();
  for(const p of placements){
    const key=[Math.floor(p[2]/size),Math.floor(p[3]/size)].join();
    (chunks[key]??=[]).push(p);
  }
  const store={templates,manifest:{chunks,chunkSize:size},async loadChunk(key){
    assert.ok(!reads.has(key),"a physical chunk was loaded more than once");
    reads.set(key,true);return chunks[key];
  }};
  return {store,reads};
}

test("march setup streams complete physical neighbours in board precedence order",async()=>{
  const templates=[{width:26,height:10},{width:1,height:1},{width:4100,height:35}];
  const records=[],size=64;
  for(let n=0;n<1600;n++)
    records.push([n,n%91===0?2:n%5===0?0:1,((n*179+31)%2049)-1024,((n*47+3)%173)-86]);
  records.push([1600,1,-65,-1],[1601,0,-64,0],[1602,0,-64,0],[1603,1,-65,-2]);
  const {store,reads}=fixture(templates,records,size);
  const order=records.toSorted((a,b)=>Math.floor(a[2]/size)-Math.floor(b[2]/size)||
    Math.floor(a[3]/size)-Math.floor(b[3]/size));
  const visited=[];
  const done=await visitMarchPlacements(store,{isRecipient:t=>t!==1,inspect(record,nearby,local){
    const [,t,x,y]=record;
    const expected=order.filter(([,u,ox,oy])=>ox<=x+templates[t].width&&oy<=y+templates[t].height&&
      ox+templates[u].width>x-1&&oy+templates[u].height>y-1);
    assert.equal(local,store);assert.deepEqual(nearby,expected);
    visited.push(record);
  }});
  assert.equal(done,true);
  assert.deepEqual(visited,order.filter(([,t])=>t!==1));
  assert.equal(reads.size,Object.keys(store.manifest.chunks).length);
});

test("cancelling the setup scan releases control before remaining chunks are loaded",async()=>{
  const records=Array.from({length:900},(_,n)=>[n,0,n*64,0]),{store,reads}=fixture([{width:2,height:2}],records);
  let started=0,visited=0;
  const done=await visitMarchPlacements(store,{checkpoint:()=>{started++;},isCurrent:()=>visited<7,inspect:()=>{visited++;}});
  assert.equal(done,false);assert.equal(visited,7);assert.ok(started>0);assert.ok(reads.size<20);
});
