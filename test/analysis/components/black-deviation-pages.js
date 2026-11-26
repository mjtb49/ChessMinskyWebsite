import test from "node:test";
import assert from "node:assert/strict";
import {createDeviationPageClient} from "../../../src/review/deviations/black-deviation-pages.js";
import {pageArrangements} from "../../../src/review/deviations/black-deviation-worker.js";

test("saved probe arrangements retain prefix history and restore their exact joined context",()=>{
  const prefix=[{side:"B",piece:"queensB",from:[-2,-1],to:[1,2],captured:null}],
    context={id:"joined",pieces:[[-2,0,"pawnsB"]],parts:[]},fallback=[{id:"initial",setup:[]}],
    saved=[{id:"seeded",setup:[["1,2",null]],prefix,contextId:"joined",stateQueenOrigin:[2,3]}];
  const result=pageArrangements(saved,[context],fallback);
  assert.deepEqual(result,[{...saved[0],context}]);assert.equal(result[0].prefix,prefix);
  assert.equal(pageArrangements(undefined,[],fallback),fallback);
  assert.throws(()=>pageArrangements(saved,[],fallback),/Missing adjoining context joined/);
  assert.equal(Object.hasOwn(saved[0],"context"),false,"Resolving page contexts does not mutate downloaded records");
});

test("probe workers are cancelled and stale pages cannot replace the latest request",async()=>{
  const workers=[],progress=[];
  const client=createDeviationPageClient({createWorker:()=>{
    const worker={terminated:false,postMessage(message){this.message=message;},terminate(){this.terminated=true;}};
    workers.push(worker);return worker;
  }});
  const old=client.request({source:"A"},message=>progress.push(message));
  const current=client.request({source:"B"},message=>progress.push(message));
  assert.equal(workers[0].terminated,true);assert.deepEqual(await old,{cancelled:true});
  workers[0].onmessage({data:{id:workers[0].message.id,type:"result",result:{wrong:true}}});
  workers[1].onmessage({data:{id:workers[1].message.id,type:"progress",message:"Computing B"}});
  workers[1].onmessage({data:{id:workers[1].message.id,type:"result",result:{probes:[{probeIndex:50}]}}});
  assert.deepEqual(await current,{probes:[{probeIndex:50}]});assert.deepEqual(progress,["Computing B"]);
  assert.equal(workers[1].terminated,true);
});

test("probe worker errors settle the request and allow a retry",async()=>{
  let worker;
  const client=createDeviationPageClient({createWorker:()=>worker={postMessage(message){this.message=message;},terminate(){}}});
  const bad=client.request({source:"A"});worker.onerror({message:"Broken template"});
  await assert.rejects(bad,/Broken template/);
  const retry=client.request({source:"A"});client.cancel();assert.deepEqual(await retry,{cancelled:true});
});

test("unreadable replies and unsendable probe requests release their workers",async()=>{
  let terminated=0,worker;
  const client=createDeviationPageClient({createWorker:()=>worker={
    postMessage(value){if(!value.source)throw new Error("Missing source");},terminate(){terminated++;}
  }});
  const first=client.request({source:"A"});worker.onmessageerror();
  await assert.rejects(first,/Could not read/);
  await assert.rejects(client.request({}),/Missing source/);
  assert.equal(terminated,2);
});
