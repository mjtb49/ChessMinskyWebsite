import test from "node:test";
import assert from "node:assert/strict";
import {indexReleasePrefix,releaseActorAt,releasePrefix,trackReleaseInvariantActors} from "../../../src/analysis/components/release-actor-tracking.js";

// Independent former implementation: follow each original actor through every
// historical ply, without a spatial index or shared mutable tracking state.
function independentlyTracked(actors,starts,history){
  const same=(a,b)=>a&&b&&a.join(",")===b.join(","),get=id=>starts instanceof Map?starts.get(id):starts[id];
  return actors.map(actor=>{
    let at=get(actor.id),captured=false,moved=Boolean(actor.initiallyImmobile&&at&&!same(at,actor.origin));
    at=at?[...at]:null;
    for(const move of history){if(!at)break;
      if(same(at,move.from)&&move.piece===actor.piece){moved=true;at=[...move.to];}
      else if(same(at,move.to)&&move.captured===actor.piece){at=null;captured=true;}
    }
    return {actor,at,captured,moved};
  });
}

test("indexed actor histories match independent tracking through captures, replacements and mixed coordinate types",()=>{
  const actors=[{id:"rook",piece:"rooksB",origin:[1,2],initiallyImmobile:true},
    {id:"bishop",piece:"bishopsB",origin:[3,4],initiallyImmobile:false},
    {id:"duplicate",piece:"bishopsB",origin:[9,9],initiallyImmobile:true},
    {id:"absent",piece:"kingsB",origin:[0,0],initiallyImmobile:true}];
  const starts=new Map([["rook",[1n,2n]],["bishop",[3,4]],["duplicate",[3n,4n]],["absent",null]]);
  const history=[{from:[3,4],to:[5n,6n],piece:"bishopsB",captured:null},
    {from:[1,2],to:[5,6],piece:"rooksB",captured:"bishopsB"},
    {from:[7,8],to:[5,6],piece:"bishopsW",captured:"rooksB"},
    {from:[8,9],to:[5,6],piece:"rooksB",captured:"bishopsW"},
    {from:[5,6],to:[5,7],piece:"rooksB",captured:null}];
  for(let end=0;end<=history.length;end++)for(const locations of [starts,Object.fromEntries(starts)]){
    const prefix=history.slice(0,end),actual=trackReleaseInvariantActors(actors,locations,prefix);
    assert.deepEqual(actual,independentlyTracked(actors,locations,prefix));
  }
  assert.equal(trackReleaseInvariantActors(actors,starts,history)[0].at,null,"the replacement rook has its own identity");
});

test("indexed tracking agrees for every prefix of randomized original-identity histories",()=>{
  let seed=97731;const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  const pieces=["rooksB","bishopsB","queensB","knightsB","kingsB","pawnsB","queensW","pawnsW"];
  for(let scenario=0;scenario<180;scenario++){
    const actors=Array.from({length:10},(_,i)=>({id:String(i),piece:pieces[random(5)],origin:[i,random(5)],initiallyImmobile:random(2)===0}));
    const starts=new Map(actors.map(actor=>[actor.id,random(5)?[random(7),random(5)]:null]));
    const history=[];
    for(let step=0;step<55;step++){
      const from=[random(7),random(5)],to=[random(7),random(5)];
      if(random(4)===0){from[0]=BigInt(from[0]);from[1]=BigInt(from[1]);}
      history.push({from,to,piece:pieces[random(pieces.length)],captured:random(3)?pieces[random(pieces.length)]:null});
      assert.deepEqual(trackReleaseInvariantActors(actors,starts,history),independentlyTracked(actors,starts,history),`scenario ${scenario}, prefix ${step+1}`);
    }
  }
});

test("quiet release histories preserve returning actors, later captures, observers and changed branches",()=>{
  const actors=[{id:"gate",piece:"bishopsB",origin:[1,1],initiallyImmobile:true},
    {id:"other",piece:"bishopsB",origin:[5,5]},
    {id:"mismatch",piece:"queensB",origin:[1,1]}];
  const starts=new Map(actors.map(actor=>[actor.id,actor.origin]));
  const rows=Array.from({length:2048},(_,i)=>({piece:"bishopsB",from:i%2?[2,2]:[1,1],to:i%2?[1,1]:[2,2]}));
  rows.push({piece:"queensW",from:[3,3],to:[2,2]},{piece:"bishopsB",from:[5,5],to:[6,6]});
  indexReleasePrefix(rows);
  assert.equal(releasePrefix(rows),null);
  indexReleasePrefix(rows,true);
  const history=rows.concat({piece:"queensW",from:[2,2],to:[6,6],captured:"bishopsB"},
    {piece:"bishopsB",from:[1,1],to:[6,6],captured:"queensW"});
  assert.ok(releasePrefix(history));
  assert.equal(releaseActorAt([1,1],"queensB",rows),null);
  assert.deepEqual(releaseActorAt([1,1],"bishopsB",rows),[1,1]);
  assert.deepEqual(releaseActorAt([5,5],"bishopsB",rows),[6,6]);
  assert.equal(releaseActorAt([5,5],"bishopsB",history),null);
  const check=line=>assert.deepEqual(trackReleaseInvariantActors(actors,starts,line),independentlyTracked(actors,starts,line));
  check(rows);check(history);
  const visits=[];
  trackReleaseInvariantActors(actors,starts,history,{onMove:(_state,_move,index)=>visits.push(index)});
  assert.equal(visits.length,2050);
  assert.equal(visits.at(-1),history.length-1);
  history[1024]={...history[1024],to:[7,7]};
  assert.equal(releasePrefix(history),null);
  assert.deepEqual(releaseActorAt([1,1],"bishopsB",history),[7,7]);
  check(history);check(rows);check(rows.slice(0,-1));
  assert.equal(releasePrefix(rows.slice(0,-1)),null);
  const captures=structuredClone(rows);captures[1500].captured="pawnsW";
  indexReleasePrefix(captures,true);
  assert.equal(releasePrefix(captures),null);
});

test("world-offset tracking follows actors beyond their original bounds and reports local shuttles and captures",()=>{
  const offset=[143251,-174],world=at=>at.map((n,i)=>n+offset[i]);
  const actors=[{id:"rook",piece:"rooksB",origin:[1,2],initiallyImmobile:true,rookShuffle:{squares:[[1,2],[1,3]]}},
    {id:"bishop",piece:"bishopsB",origin:[4,5]}];
  const starts=new Map(actors.map(actor=>[actor.id,actor.origin]));
  const local=[
    {piece:"queensB",from:[-9000,10000],to:[-8000,9000]},
    {piece:"rooksB",from:[1,2],to:[1,3]},
    {piece:"bishopsB",from:[4,5],to:[104,105]},
    {piece:"rooksB",from:[1,3],to:[101,3]},
    {piece:"queensW",from:[104,-42],to:[104,105],captured:"bishopsB"},
    {piece:"bishopsB",from:[5,6],to:[104,105],captured:"queensW"},
    {piece:"rooksB",from:[101,3],to:[1,3]},
    {piece:"bishopsB",from:[104,105],to:[1,2]},
  ];
  const global=local.map(m=>({...m,from:world(m.from),to:world(m.to)}));
  for(let end=0;end<=local.length;end++){
    const observed=[],expected=[];
    const record=entries=>(state,move,index)=>entries.push([state.actor.id,move,index]);
    const states=trackReleaseInvariantActors(actors,starts,global.slice(0,end),{historyOffset:offset,onMove:record(observed)});
    assert.deepEqual(states,trackReleaseInvariantActors(actors,starts,local.slice(0,end),{onMove:record(expected)}));
    assert.deepEqual(observed,expected);
  }
});
