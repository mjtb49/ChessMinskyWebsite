import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {checkpointReleaseHistory,localReleaseHistory} from "../../../src/strategy/white/local-release-history.js";
import {createGateDemo} from "../../../src/playback/component-demo.js";
import {WhiteContinuation,WhiteReleasePlanner} from "../../../src/strategy/white/white-continuation.js";
import {SparseGame,lockPlaybackMove} from "../../../src/chess/game.js";
import {preparePieceHistory} from "../../../src/chess/piece-origins.js";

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
test("the release worker retains a large physical setup and prefix and preserves distant coordinates",async t=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const {game,store,playback}=await createGateDemo(templates);
  await playback.next();game.dynamic.set("1000,1000","knightsB");
  assert.ok((await game.move([1000,1000],[1002,1001])).ok);
  const continuation=new WhiteContinuation(store),planner=new WhiteReleasePlanner();
  const originalWorker=globalThis.Worker,originalSelf=globalThis.self;
  t.after(()=>{
    planner.dispose();continuation.dispose();
    if(originalWorker===undefined)delete globalThis.Worker;else globalThis.Worker=originalWorker;
    if(originalSelf===undefined)delete globalThis.self;else globalThis.self=originalSelf;
  });
  let input;
  continuation.planner.plan=async(board,options)=>{
    input={board,options};
    return {ok:false,invariantFailure:true};
  };
  await continuation.propose(game,{playback});
  const {board,options}=input,requests=[];
  const prefix=Array.from({length:1100},(_,i)=>move("pawnsW",[-3400,2000+i],[-3400,2001+i]));
  const request=moves=>({...options,history:moves.concat(options.history)});
  const expected=await planner.plan(board,request(prefix),()=>true);
  assert.ok(expected.ok,expected.reason);
  let reply;
  globalThis.self={postMessage:r=>{reply=r;}};
  await import("../../../src/strategy/white/white-continuation-worker.js");
  globalThis.Worker=class{
    postMessage(data){
      requests.push(data);
      self.onmessage({data:structuredClone(data)});
      queueMicrotask(()=>this.onmessage({data:reply}));
    }
    terminate(){}
  };
  for(let i=0;i<2;i++)assert.deepEqual(await planner.plan(board,request(prefix),()=>true,prefix),expected);
  assert.ok(requests[0].packedPrefix.values instanceof Int32Array);
  assert.ok(requests[0].options.template.pieces.values instanceof Int32Array);
  assert.equal(requests[1].reuseTemplate,true);
  assert.equal(requests[1].reuseHistory,true);
  const distant=prefix.map(({piece,from,to})=>move(piece,[2**40,from[1]],[2**40,to[1]]));
  assert.deepEqual(await planner.plan(board,request(distant),()=>true,distant),expected);
  assert.equal(requests[2].packedPrefix,null);
  assert.equal(requests[2].options.history[0].from[0],2**40);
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

test("the verified release prefix respects replaced moves and large coordinates at both packing boundaries",async()=>{
  const game=new SparseGame({manifest:{}});
  game.compactUndo=true;
  const edge=2**25,high=Number.MAX_SAFE_INTEGER;
  const rows=[...distantLoop(),...distantLoop()];
  // These two origins would collide if a coordinate outside the packing
  // range were allowed to carry into the adjacent file.
  rows[91]=move("bishopsB",[0,edge],[1,edge+1]);
  rows[93]=move("bishopsB",[1,-edge],[2,-edge+1]);
  rows[321]=move("bishopsB",[high-1,high-1],[high,high]);
  rows[323]=move("bishopsB",[high,high],[high-1,high-1]);
  for(const row of rows){
    assert.ok(game.recordedMove(row.from,row.to,row.piece).ok);
    lockPlaybackMove(game.history.at(-1));
  }
  const history=game.history,lookup=preparePieceHistory(history);
  checkpointReleaseHistory(history);
  const projected=()=>localReleaseHistory(history,offset,bounds,null,origin,{lookup});
  const compact=await projected();
  assert.deepEqual(compact,await localReleaseHistory(history,offset,bounds,null,origin));
  assert.deepEqual(compact.slice(0,2),[rows[91],rows[93]].map(project));
  const prior=history[37];
  history[37]={...prior,captured:"rooksW"};
  assert.deepEqual(await projected(),history.map(project),"A matching tail alone cannot certify an edited prefix");
  history[37]=prior;
  assert.deepEqual(await projected(),compact);
});

test("background release paths survive a cancelled read, Undo, and a different same-length playback",async()=>{
  const game=new SparseGame({manifest:{}});
  game.compactUndo=true;
  const history=game.history,cache={};
  function record({from,to,piece}){
    assert.ok(game.recordedMove(from,to,piece).ok);
    lockPlaybackMove(history.at(-1));
  }
  const rows=[...distantLoop(),...distantLoop()];
  for(const [i,row] of rows.entries()){
    record(row);
    if(i%512===511)checkpointReleaseHistory(history);
  }
  const read=(options={})=>localReleaseHistory(history,offset,bounds,null,origin,{cache,...options});
  const independent=()=>localReleaseHistory(history.slice(),offset,bounds,null,origin);
  let slices=0;
  assert.equal(await read({checkpoint:async()=>{slices++;},isCurrent:()=>slices<3}),null);
  assert.equal(cache.prefix,undefined);
  assert.deepEqual(await read(),await independent());
  for(let i=0;i<32;i++)assert.ok(game.undo());
  const afterUndo={},short=await read({cache:afterUndo});
  assert.deepEqual(short,await independent());
  const fork=rows.slice(-32);
  fork[1]=move("bishopsB",[6,6],[100,100]);
  fork[3]=move("bishopsB",[100,100],[6,6]);
  for(const row of fork)record(row);
  checkpointReleaseHistory(history);
  assert.deepEqual(await read({cache:afterUndo}),[...short,...fork.map(project)]);
  const branched=await read();
  assert.ok(branched.length<40);
  assert.deepEqual(branched,await independent());
  assert.ok(branched.some(m=>m.to.join()==="20,10"));
  const prior=history[4];
  history[4]=move("queensW",origin,[1,2]);
  assert.deepEqual(await read(),await independent());
  history[4].to[0]++;
  assert.deepEqual(await read(),history.map(project));
  history[4]=prior;
  assert.deepEqual(await read(),branched);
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
