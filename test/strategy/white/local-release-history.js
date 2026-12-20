import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {localReleaseHistory} from "../../../src/strategy/white/local-release-history.js";
import {createGateDemo} from "../../../src/playback/component-demo.js";
import {WhiteContinuation,WhiteReleasePlanner} from "../../../src/strategy/white/white-continuation.js";
import {SparseGame,lockPlaybackMove} from "../../../src/chess/game.js";

const offset=[80,90],bounds={minX:78,minY:88,maxX:110,maxY:120},origin=[1,1];
const move=(piece,from,to,captured=null)=>({piece,from,to,captured});
const project=m=>({from:m.from?.map((v,i)=>v-offset[i])??null,to:m.to?.map((v,i)=>v-offset[i])??null,
  piece:m.piece,captured:m.captured,side:m.side,pass:m.pass});

test("a worker receives a frozen local prefix once and receives it again on a different branch",async t=>{
  const old=globalThis.Worker,requests=[];
  t.after(()=>{if(old===undefined)delete globalThis.Worker;else globalThis.Worker=old;});
  globalThis.Worker=class{
    postMessage(data){requests.push(structuredClone(data));queueMicrotask(()=>this.onmessage({data:{result:{ok:true}}}));}
    terminate(){}
  };
  const game=new SparseGame({manifest:{}}),planner=new WhiteReleasePlanner(),cache={share:true};
  game.compactUndo=true;
  for(let i=0;i<620;i++)for(const row of [move("pawnsW",[50,i],[50,i+1]),
    move("bishopsB",i%2?[7,7]:[6,6],i%2?[6,6]:[7,7])]){
    assert.ok(game.recordedMove(row.from,row.to,row.piece).ok);lockPlaybackMove(game.history.at(-1));
  }
  async function send(){
    const history=await localReleaseHistory(game.history,offset,bounds,null,origin,{cache});
    assert.ok(Object.isFrozen(cache.prefix.shared[0].to));
    await planner.plan(new Map(),{history},()=>true,cache.prefix.shared);
    return history;
  }
  const initial=await send();
  assert.equal(requests[0].reuseHistory,false);
  assert.ok(requests[0].prefixLength>500);
  game.history.push(move("queensW",origin,[60,60]));
  const continued=await send();
  assert.equal(requests[1].reuseHistory,true);
  assert.deepEqual(initial.slice(0,requests[0].prefixLength).concat(requests[1].options.history),continued);
  game.history[0]={...game.history[0],side:"W"};
  const changed=await send();
  assert.equal(requests[2].reuseHistory,false);
  assert.deepEqual(requests[2].options.history,changed);
  planner.dispose();
});
function distantLoop(){
  const rows=[];
  for(let n=0;n<280;n++)rows.push(move("queensW",[1,1],[1,2]),move("bishopsB",[6,6],[7,7]),
    move("queensW",[1,2],[1,1]),move("bishopsB",[7,7],[6,6]));
  return rows;
}

test("local release keeps all joined-component moves, outside passes, captures, pawn clearances and original identities",async()=>{
  const prefix=distantLoop();
  prefix.splice(200,0,move("pawnsW",[50,50],[50,51]));
  prefix.push(move("queensB",[-200,-200],[-176,-176]),move("queensW",origin,[60,60]));
  const tail=[move("bishopsB",[153,91],[152,92]),move("queensW",[60,60],[89,89]),
    {piece:null,from:null,to:null,side:"B",pass:true},move("queensB",[-176,-176],[89,89],"queensW"),
    move("pawnsW",[88,88],[89,89],"queensB")];
  const joined={parts:[{offset:[60,0],width:25,height:25}]},history=[...prefix,...tail];
  const result=await localReleaseHistory(history,offset,bounds,joined,origin);
  assert.deepEqual(result,[prefix[200],...prefix.slice(-2),...tail].map(project));
});

test("a local excursion or an interaction between two reduced exterior paths retains the original history",async()=>{
  const tail=[move("queensW",origin,[78,88]),{piece:null,from:null,to:null,side:"B",pass:true}];
  const visit=[move("bishopsB",[100,100],[101,101]),move("bishopsB",[101,101],[100,100]),...distantLoop(),...tail];
  assert.deepEqual(await localReleaseHistory(visit,offset,bounds,null,origin),visit.map(project));
  const collision=[...distantLoop(),move("bishopsB",[12,12],[13,13]),move("bishopsB",[11,11],[12,12]),
    move("bishopsB",[12,12],[10,10]),move("bishopsB",[13,13],[12,12]),
    move("pawnsW",[40,40],[40,41]),move("pawnsW",[40,41],[40,42]),...tail];
  assert.deepEqual(await localReleaseHistory(collision,offset,bounds,null,origin),collision.map(project));
});

test("long release preparation observes cancellation before producing worker data",async()=>{
  let live=true;
  assert.equal(await localReleaseHistory(distantLoop(),offset,bounds,null,origin,{
    checkpoint:async()=>{live=false;},isCurrent:()=>live,
  }),null);
});

test("repeated recorded visits keep both local histories, adjacent plies and the actual post-deviation suffix",async()=>{
  const game=new SparseGame({manifest:{}}),cache={};
  const rows=distantLoop();
  for(const i of [124,712]){
    rows[i+1]=move("bishopsB",[100,100],[101,101]);
    rows[i+3]=move("bishopsB",[101,101],[100,100]);
  }
  for(const m of rows){
    assert.ok(game.recordedMove(m.from,m.to,m.piece).ok);
    lockPlaybackMove(game.history.at(-1));
  }
  const history=game.history,compact=()=>localReleaseHistory(history,offset,bounds,null,origin,{cache});
  const reduced=await compact();
  assert.ok(reduced.length<80);
  const local=history=>history.filter(m=>m.from?.[0]>=80||m.to?.[0]>=80);
  assert.deepEqual(reduced.filter(m=>m.from?.[0]>=0||m.to?.[0]>=0),local(rows).map(project));
  const wanted=structuredClone(reduced);
  reduced[0].to[0]++;
  assert.deepEqual(await compact(),wanted,"the caller cannot edit the cached prefix");
  const extra=move("queensW",origin,[100,100],"bishopsB");
  history.push(extra);
  assert.deepEqual(await compact(),[...wanted,project(extra)]);
  history.pop();
  const previous=history[125];
  history[125]={...rows[125],to:[99,99]};
  assert.ok((await compact()).some(m=>m.to?.join()==="19,9"),"a replaced early visit invalidates the indices");
  history[125]=previous;
  assert.deepEqual(await compact(),wanted);
  history[0].pass=true;
  assert.deepEqual(await compact(),history.map(project),"edits before the locked portion cannot be skipped");
});

test("the physical INC worker returns the same complete release with a reduced exterior prefix",async t=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const {game,store,playback}=await createGateDemo(templates);
  await playback.next();game.dynamic.set("1000,1000","knightsB");
  assert.ok((await game.move([1000,1000],[1002,1001])).ok);
  const continuation=new WhiteContinuation(store),planner=new WhiteReleasePlanner();
  t.after(()=>{planner.dispose();continuation.dispose();});
  let compared=false;
  continuation.planner.plan=async(board,options)=>{
    const external=[];
    for(let i=0;i<600;i++){
      external.push(move("pawnsW",[-3400,2000+i],[-3400,2001+i]));
      const a=i%2===0?[-3300,1000]:[-3299,1001],b=i%2===0?[-3299,1001]:[-3300,1000];
      external.push(move("bishopsB",a,b));
    }
    const all=[...external,...options.history],{width,height}=options.template;
    const compact=await localReleaseHistory(all,[0,0],{minX:-2,maxX:width+1,minY:-2,maxY:height+1},
      options.interiorSetup,options.stateQueenOrigin);
    assert.ok(compact.length<all.length-500);
    const expected=await planner.plan(board,{...options,history:all},()=>true);
    const result=await planner.plan(board,{...options,history:compact},()=>true);
    assert.ok(result.ok,result.reason);assert.deepEqual(result,expected);compared=true;
    return result;
  };
  assert.ok((await continuation.propose(game,{playback})).ok);assert.ok(compared);
});
