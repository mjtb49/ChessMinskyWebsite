import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readdir,readFile,rename,writeFile} from "node:fs/promises";
import path from "node:path";
import {Worker,isMainThread,parentPort,threadId,workerData} from "node:worker_threads";
import {fileURLToPath} from "node:url";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {captureBranchPoints,runCaptureBranch,captureBranchBudget} from "../../../src/review/march/captures/march-capture-branch.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {packMarchCaptureReport,unpackMarchCaptureReport} from "../../../src/review/march/captures/march-capture-report.js";
import {capturePrefixHash,addCapturePly} from "../fixtures/march-capture-prefix.js";
import {readMarchGameSource} from "../fixtures/march-game-source.js";
import {clockArrival} from "../fixtures/march-clock-arrival.js";

const root=new URL("../../../",import.meta.url),sha=data=>createHash("sha256").update(data).digest("hex");
const read=name=>readFile(new URL(name,root));
const json=async name=>JSON.parse(await read(name));
const args=process.argv.slice(2),arg=(key,otherwise)=>args.find(a=>a.startsWith("--"+key+"="))?.split("=").slice(1).join("=")??otherwise;
const four=args.includes("--four"),raids=args.includes("--raids"),gates=args.includes("--gates"),baseGames="src/data/victory-march-games.json";
const guarded=args.includes("--guarded"),sacrifices=args.includes("--sacrifices"),varied=args.includes("--varied");
if([four,raids,gates,sacrifices,varied].filter(Boolean).length>1)throw Error("Choose one capture collection.");
if(guarded&&!four)throw Error("The guarded entrance samples require --four.");
const standard=four?"src/data/march-four-interiors.json":raids?"src/data/march-raid-branches.json":gates?"src/data/march-stock-gate.json":
  sacrifices?"src/data/march-opening-sacrifices.json":varied?"src/data/march-varied-blocks.json":baseGames;
const physicalBytes=name=>name===baseGames||standard===baseGames||sacrifices
  ?readMarchGameSource(new URL(name,root)):read(name);
const source=arg("source",standard),input=isMainThread?await physicalBytes(source):Buffer.from(workerData.input),wire=JSON.parse(input);
const gateSource="src/data/march-gate-witness.json",gateInput=gates?await read(gateSource):null;
const stockRoot=sacrifices?"src/data/positions/small-black-io/":"src/data/positions/small-dec/",gateManifest=gates||sacrifices?await json(stockRoot+"manifest.json"):null;
const pointsFor=gates?(await import("../../../src/review/march/captures/march-gate-captures.js")).gateCapturePoints:captureBranchPoints;
async function raidCollection(){
  const base=await physicalBytes(baseGames);
  if(sha(base)!==wire.sourceSha256)throw Error("The raid prefixes have changed. Recollect the physical raids before testing them.");
  const {expandMarchRaidBranches}=await import("../../../src/review/march/captures/march-raid-replays.js");
  return expandMarchRaidBranches(JSON.parse(base),wire);
}
async function sacrificeCollection(){
  const base=await physicalBytes(baseGames),{expandMarchGames}=await import("../../../src/review/march/march-game-library.js");
  const {expandMarchSacrifices}=await import("../../../src/review/march/captures/march-sacrifice-games.js");
  assert.equal(sha(base),expandMarchGames(wire).sourceSha256,"The register sacrifice source games changed.");
  return expandMarchSacrifices(JSON.parse(base),wire);
}
async function variedCollection(){
  const base=await physicalBytes(baseGames);
  assert.equal(sha(base),wire.sourceSha256,"The original interposition games changed.");
  return (await import("../../../src/review/march/games/march-varied-blocks.js")).expandVariedBlocks(JSON.parse(base),wire);
}
const collection=varied?await variedCollection():sacrifices?await sacrificeCollection():gates?(await import("../../../src/review/march/captures/march-gate-witness.js")).gateRecords(gateManifest,JSON.parse(gateInput),wire):raids?await raidCollection():wire.format==="four-state-interior-march/v1"?expandFourStateMarch(wire):wire;
const pieces=await json("src/data/builder-pieces.json");
const stores=new Map();
async function storeFor(id){
  if(stores.has(id))return stores.get(id);
  if(gates||sacrifices&&collection.positions[id].stockMachine){
    const {templates}=await json("src/data/templates.json");
    const chunks=Object.fromEntries(await Promise.all(Object.entries(gateManifest.chunks).map(async([k,c])=>[k,await json(stockRoot+c.file)])));
    const store=new PositionStore(gateManifest,templates,"",chunks);stores.set(id,store);return store;
  }
  const {manifest,templates,chunks}=await createCustomPosition(collection.positions[id].definition,"victory-march-probe",pieces);
  if(stores.size>=2)stores.delete(stores.keys().next().value);
  const store=new PositionStore(manifest,templates,"",chunks);stores.set(id,store);return store;
}
async function runtimeDigest(){
  const pending=["src/review/march/captures/march-capture-branch.js","src/viewer/custom-position.js","src/chess/position-store.js","src/data/builder-pieces.json"]
    .map(name=>new URL(name,root).href),files=new Map();
  if(gates)for(const name of ["src/review/march/captures/march-gate-captures.js","src/data/templates.json",stockRoot+"manifest.json",
      ...Object.values(gateManifest.chunks).map(c=>stockRoot+c.file)])pending.push(new URL(name,root).href);
  if(sacrifices)for(const name of ["src/review/march/captures/march-sacrifice-games.js","src/data/templates.json",stockRoot+"manifest.json",
      ...Object.values(gateManifest.chunks).map(c=>stockRoot+c.file)])pending.push(new URL(name,root).href);
  while(pending.length){
    const url=new URL(pending.pop()),name=url.href.slice(root.href.length);
    if(files.has(name))continue;
    const body=await readFile(url,"utf8");files.set(name,body);
    if(name.endsWith(".js"))for(const m of body.matchAll(/(?:\b(?:import|export)\s+(?:[^;]*?\s+from\s*)?|\bimport\s*\()\s*["'](\.[^"']+)["']/g))pending.push(new URL(m[1],url).href);
  }
  const hash=createHash("sha256");
  for(const name of [...files.keys()].sort())hash.update(name+"\0"+files.get(name)+"\0");
  return hash.digest("hex");
}
const won=s=>s==="White captured the king"||s==="Bishop-lock pawn captured";
function captureResult(trial){
  return {outcome:trial.outcome,plies:trial.moves.length,registers:trial.simulated,
    ...(!won(trial.outcome)?{reason:trial.detail}:{}),
    ...(trial.invariantFailure?{invariantFailure:trial.invariantFailure}:{})};
}
if(!isMainThread){
  let current,record,base,sharedStrategy;
  parentPort.on("message",async job=>{
    try{
      if(job.game!==current){
        record=collection.games.find(g=>g.id===job.game);
        base=await pointsFor(await storeFor(record.position),collection.positions[record.position],record);
        if(sharedStrategy?.store!==base.game.store){
          sharedStrategy?.dispose();sharedStrategy=new WhiteStrategy(base.game.store);
        }
        current=job.game;
      }
      assert.ok(base.points.includes(job.ply));
      let verifiedPrefix=[];
      if(job.resume){
        const old=JSON.parse(await readFile(job.resume.path));
        const event=clockArrival(base.game.store,[...base.moves.slice(0,job.ply),...old.trial.moves],old.trial.activations?.[0]?.ply);
        assert.ok(event,"The recorded continuation must reach a HALT clock.");
        const contact=Math.min(event.flank??Infinity,event.belowLock??Infinity,event.topPort??Infinity);
        assert.equal(contact,job.resume.contact,"The archived contact must match its physical continuation.");
        verifiedPrefix=old.trial.moves.slice(0,Math.max(0,contact-1-job.ply));
      }
      const trial=await runCaptureBranch(base.game,record,job.ply,{chain:job.chain,sharedStrategy,verifiedPrefix});
      if(job.resume)trial.resumedClock={prefixRuntime:job.resume.runtime,prefixPlies:verifiedPrefix.length,firstContact:job.resume.contact};
      const row=captureResult(trial);
      const file=path.join(workerData.dir,job.key+".json"),pending=file+"."+process.pid+"."+threadId+".tmp";
      await writeFile(pending,JSON.stringify({row,trial}));await rename(pending,file);
      parentPort.postMessage({key:job.key,row});
    }catch(error){parentPort.postMessage({error:error.stack});}
  });
}else{
  const workers=Number(arg("workers","4")),only=arg("only",null),plyFilter=Number(arg("ply","0"));
  if(!Number.isSafeInteger(workers)||workers<1||workers>32)throw Error("Choose 1 to 32 workers.");
  const sampleLimit=Number(arg("sample", "0"));
  if(!Number.isSafeInteger(sampleLimit)||sampleLimit<0)throw Error("A sample size must be a nonnegative integer.");
  const available=args.includes("--publish-available")||args.includes("--available");
  const publish=args.includes("--publish")||args.includes("--publish-available");
  const retest=args.includes("--retest-unresolved"),finish=args.includes("--finish-pending");
  const refresh=args.includes("--refresh-physical-source");
  const clockFile=arg("resume-clock",null);
  if(clockFile&&!refresh)throw Error("Use --resume-clock with --refresh-physical-source.");
  if(refresh&&(retest||finish||available||only||plyFilter||source!==standard||args.includes("--inventory")))
    throw Error("Refresh the complete physical-source inventory.");
  const issuePath=arg("retest-trace-issues",null);
  if(issuePath&&!retest)throw Error("Use --retest-trace-issues with --retest-unresolved.");
  if(publish&&(only||plyFilter||source!==standard))throw Error("Publish the complete current collection.");
  if(retest&&(available||only||plyFilter||source!==standard||args.includes("--inventory")))throw Error("Retest the complete recorded collection.");
  if(finish&&(retest||only||plyFilter||source!==standard||args.includes("--inventory")))throw Error("Finish the complete source inventory.");
  const filename=guarded?"four-state-guarded-capture-tests.json":four?"four-state-capture-tests.json":raids?"raid-capture-tests.json":
    gates?"gate-capture-tests.json":sacrifices?"sacrifice-capture-tests.json":varied?"varied-capture-tests.json":"march-capture-tests.json";
  const previous=retest||finish||refresh?await read("src/data/"+filename):null,baseline=previous?unpackMarchCaptureReport(JSON.parse(previous)):null;
  const issueBytes=issuePath?await read(issuePath):null,issueAudit=issueBytes?JSON.parse(issueBytes):null;
  const pointId=(game,ply,chain)=>JSON.stringify([game,ply,Boolean(chain)]);
  const clockBytes=clockFile?await read(clockFile):null,contacts=new Map();
  if(clockBytes){
    const audit=JSON.parse(clockBytes);
    assert.equal(audit.reportSha256,sha(previous),"The clock inventory must describe the previous measured report.");
    assert.equal(audit.sourceSha256,baseline.sourceSha256,"The clock inventory must describe the previous physical source.");
    for(const p of audit.affectedPoints){
      const contact=Math.min(p.flank??Infinity,p.belowLock??Infinity,p.topPort??Infinity);
      assert.ok(Number.isSafeInteger(contact)&&contact>p.ply);
      contacts.set(pointId(p.game,p.ply,p.chain),contact);
    }
  }
  const flagged=new Set();
  if(issueAudit){
    assert.equal(issueAudit.reportSha256,sha(previous),"The trace audit must match the recorded inventory.");
    assert.equal(issueAudit.sourceSha256,baseline.sourceSha256,"The trace audit must match the physical source.");
    assert.ok(Array.isArray(issueAudit.affectedPoints));
    for(const p of issueAudit.affectedPoints)flagged.add(pointId(p.game,p.ply,p.chain));
  }
  const runtime={node:process.versions.node,sha256:await runtimeDigest()},inputHash=gates?sha(Buffer.concat([input,gateInput])):sha(input);
  const dir=fileURLToPath(new URL("audit-results/march-capture-branches/"+runtime.node+"/"+runtime.sha256+"/",root));
  await mkdir(dir,{recursive:true});
  const inventory=[],jobs=new Map(),results=new Map();
  const guardedPockets=new Set();
  const records=guarded?collection.games:collection.games.filter(g=>!only||only===g.id);
  for(const record of records){
    const position=collection.positions[record.position],store=await storeFor(record.position);
    const base=await pointsFor(store,position,record),row={game:record.id,points:[],eligible:base.points.length};
    const prefix=capturePrefixHash(position,record,gates);
    // Before the first different Black move the corresponding original game
    // supplies the physical position and its ordinary capture forks.
    const selected=new Set(base.points.filter(p=>!varied||p>record.startPly));
    if(varied)row.eligible=selected.size;
    const breach=[...selected].find(p=>base.moves[p-1].stage==="breach-wall")??selected.values().next().value;
    let sample;
    if(guarded){
      // Pick a physical gate distinct from the first breach. Cover each receiving
      // component interior on each board once and keep one chain per source game.
      for(const ply of selected){
        const m=base.moves[ply-1];
        if(ply===breach||!m.marchGate||m.piece!=="queensW"||m.captured!=="pawnsB")continue;
        const [,id,x,y,interior]=m.marchGate,source=store.templates[id].source;
        const pocket=JSON.stringify([record.position,source,x,y,interior]);
        if(guardedPockets.has(pocket))continue;
        guardedPockets.add(pocket);
        row.gate={source,origin:[x,y],interior,square:m.to};
        sample=ply;
        break;
      }
      if(sample===undefined || only&&only!==record.id)continue;
    }
    inventory.push(row);
    for(let i=0;i<base.moves.length;i++){
      const m=base.moves[i],ply=i+1;
      addCapturePly(prefix,m);
      if(!selected.has(ply)||plyFilter&&plyFilter!==ply||guarded&&ply!==sample)continue;
      for(const chain of guarded?[true]:ply===breach?[false,true]:[false]){
        const key=prefix.copy().update(chain?"chain":"single").digest("hex");
        row.points.push({ply,...(chain?{chain:true}:{}),key});if(!jobs.has(key))jobs.set(key,{game:record.id,ply,chain,key});
      }
    }
  }
  if(args.includes("--inventory")){
    if(publish)throw Error("An inventory contains no played tests.");
    console.log(JSON.stringify({games:inventory.length,distinct:jobs.size,tests:inventory.reduce((n,r)=>n+r.points.length,0)}));
    process.exit(0);
  }
  const unmeasured=new Set();
  if(refresh){
    // The content-addressed key includes the exact input machine, physical
    // prefix, waiting repertoire and single/chain setting. A revised source
    // may keep an earlier trial only if its full evidence exists at that
    // newly computed key under its recorded responder.
    assert.equal(baseline.maxPlies,captureBranchBudget);
    const oldPoints=new Map(baseline.inventory.flatMap(g=>g.points.map(p=>[pointId(g.game,p.ply,p.chain),p])));
    const folders=new Map();
    for(const game of inventory)for(const point of game.points){
      const id=pointId(game.game,point.ply,point.chain),contact=contacts.get(id);
      if(results.has(point.key)&&!contact)continue;
      const old=oldPoints.get(id);
      if(!old?.outcome)continue;
      const ran=old.testedRuntime??baseline.runtime;
      const folder=fileURLToPath(new URL("audit-results/march-capture-branches/"+ran.node+"/"+ran.sha256+"/",root));
      if(!folders.has(folder))folders.set(folder,new Set(await readdir(folder).catch(e=>{if(e.code==="ENOENT")return [];throw e;})));
      if(!folders.get(folder).has(point.key+".json"))continue;
      const measured=captureResult(JSON.parse(await readFile(path.join(folder,point.key+".json"))).trial);
      if(measured.outcome!==old.outcome||measured.plies!==old.plies||measured.registers!==old.registers)continue;
      const job=jobs.get(point.key);
      if(contact){
        // An earlier actual-ply violation still matters if White later
        // captures the king. Recheck its entire prefix on the new responder.
        if(measured.invariantFailure){job.recheckWhole=true;delete job.resume;}
        else if(!job.recheckWhole)job.resume={contact,path:path.join(folder,point.key+".json"),runtime:ran};
        results.delete(point.key);
      }else if(!job.resume&&!job.recheckWhole)results.set(point.key,{...measured,...(old.testedRuntime?{testedRuntime:ran}:{})});
    }
  }else if(baseline){
    assert.equal(baseline.sourceSha256,inputHash,"The prior report must use the same physical games.");
    if(!finish&&!issueAudit)assert.equal(baseline.pending,0,"Finish the original inventory before retesting its unresolved branches.");
    assert.equal(baseline.inventory.length,inventory.length);
    assert.equal(baseline.maxPlies,captureBranchBudget);
    const affectedKeys=new Set(),measuredKeys=new Set();
    for(const game of inventory){
      const old=baseline.inventory.find(row=>row.game===game.game);
      assert.ok(old);assert.equal(old.points.length,game.points.length);
      for(const [i,point] of game.points.entries()){
        const {ply,chain,...measured}=old.points[i];
        assert.equal(ply,point.ply);assert.equal(chain,point.chain);
        if(flagged.delete(pointId(game.game,ply,chain)))affectedKeys.add(point.key);
        if(measured.outcome)measuredKeys.add(point.key);
        else if(!finish)unmeasured.add(point.key);
        if(finish&&measured.outcome){
          const origin=measured.testedRuntime??baseline.runtime;
          if(origin.node!==runtime.node || origin.sha256!==runtime.sha256)measured.testedRuntime=origin;
          else delete measured.testedRuntime;
          results.set(point.key,measured);
        }else if(won(measured.outcome)&&!measured.invariantFailure)results.set(point.key,measured);
      }
    }
    assert.equal(flagged.size,0,"A trace audit point is missing from the physical collection.");
    for(const key of measuredKeys)unmeasured.delete(key);
    for(const key of affectedKeys){results.delete(key);unmeasured.delete(key);}
    if(results.size===jobs.size){console.log(finish?"Every eligible branch already has a measured outcome.":"Every recorded branch already reached its objective.");process.exit(0);}
  }
  const carried=new Set(results.keys());
  const queue=[];
  const savedFiles=new Set(await readdir(dir));
  async function cachedResult(job){
    try{return captureResult(JSON.parse(await readFile(path.join(dir,job.key+".json"))).trial);}
    catch(error){if(error.code!=="ENOENT")throw error;return null;}
  }
  for(const job of jobs.values()){
    if(carried.has(job.key)||unmeasured.has(job.key))continue;
    const cached=savedFiles.has(job.key+".json")?await cachedResult(job):null;
    if(cached)results.set(job.key,cached);
    else queue.push(job);
  }
  if(raids){
    // Standard and raid runs share identical early histories and shuttles.
    // Finish the changed suffixes first while a standard collector is running.
    const starts=new Map(collection.games.map(g=>[g.id,g.startPly]));
    const shared=job=>Number(job.ply<=starts.get(job.game));
    queue.sort((a,b)=>shared(a)-shared(b));
  }
  if(sampleLimit && queue.length>sampleLimit){
    // Take equally spaced physical prefixes across the ordered inventory.
    // Include guarded or chained play when the corresponding cases exist.
    const selected=[];
    const chained=queue.filter(job=>job.chain),single=queue.filter(job=>!job.chain);
    const take=(items,n)=>{for(let i=0;i<n;i++)selected.push(items[Math.floor((i+0.5)*items.length/n)]);};
    const chainCount=Math.min(chained.length, Math.max(sampleLimit-single.length, Math.ceil(sampleLimit/2)));
    take(chained,chainCount);
    take(single,sampleLimit-chainCount);
    queue.splice(0,queue.length,...selected);
  }
  console.log(jobs.size+" distinct branches, "+queue.length+" to run.");
  let cursor=0;
  async function work(){
    if(cursor>=queue.length)return;
    const worker=new Worker(new URL(import.meta.url),{workerData:{dir,input},argv:args});
    try{
      while(cursor<queue.length){
        const job=queue[cursor++];
        if(raids){
          const completed=await cachedResult(job);
          if(completed){results.set(job.key,completed);continue;}
        }
        const result=await new Promise((resolve,reject)=>{
          const onError=e=>{worker.off("message",onMessage);reject(e);};
          const onMessage=m=>{worker.off("error",onError);m.error?reject(Error(m.error)):resolve(m);};
          worker.once("error",onError);worker.once("message",onMessage);worker.postMessage(job);
        });
        results.set(result.key,result.row);
        if(!won(result.row.outcome)||results.size%25===0)console.log(results.size+"/"+jobs.size,job.game,job.ply,result.row.outcome,result.row.reason??"");
      }
    }finally{await worker.terminate();}
  }
  if(!available)await Promise.all(Array.from({length:workers},work));
  const outcomes={};
  for(const game of inventory)for(const point of game.points){
    const key=point.key,result=results.get(key);delete point.key;
    if(!result)continue;
    Object.assign(point,result);outcomes[point.outcome]=(outcomes[point.outcome]??0)+1;
    if(clockBytes){
      // Most clocked points now use the current suffix engine. Make that
      // the default once and preserve every older exception individually.
      const measured=carried.has(key)?result.testedRuntime??baseline.runtime:runtime;
      if(measured.node===runtime.node&&measured.sha256===runtime.sha256)delete point.testedRuntime;
      else point.testedRuntime=measured;
    }else if((retest||refresh)&&!carried.has(key))point.testedRuntime=runtime;
  }
  const executed=Object.values(outcomes).reduce((n,v)=>n+v,0);
  const data={version:1,sourceSha256:inputHash,runtime:finish||clockBytes?runtime:baseline?.runtime??runtime,
    ...(issueAudit?{traceAuditSha256:sha(issueBytes)}:{}),
    ...(clockBytes?{resumedClock:{auditSha256:sha(clockBytes),previousPhysicalSha256:baseline.sourceSha256,
      matchingBranchKeys:[...jobs.values()].filter(job=>job.resume).length,
      method:"Replay the verified original physical prefix and any recorded register interceptions. Recompute from before the first HALT lock contact."}}:{}),
    ...(four?{physicalEvidenceSha256:wire.runtime.fullEvidenceSha256}:{}),
    ...(guarded?{study:"guarded-entrance-chains",maxRegisters:3}:{}),
    ...(baseline?{previousReportSha256:sha(previous)}:{}),maxPlies:captureBranchBudget,outcomes,distinct:jobs.size,
    executed,pending:inventory.reduce((n,g)=>n+g.points.length,0)-executed,inventory};
  await mkdir(new URL(".tmp/",root),{recursive:true});
  const out=new URL((publish?"src/data/":".tmp/")+filename,root);
  if(!available&&!only&&!plyFilter)await writeFile(path.join(dir,(baseline?"retest-"+sha(previous)+"-":"")+(guarded?"guarded-":"")+"inventory-"+inputHash+".json"),JSON.stringify(data)+"\n");
  if(publish&&(await runtimeDigest()!==runtime.sha256 || sha(await physicalBytes(source))!==sha(input) ||
      gates&&sha(await read(gateSource))!==sha(gateInput) || raids&&sha(await physicalBytes(baseGames))!==wire.sourceSha256))
    throw Error("The responder or source games changed during collection. Run again to publish a consistent result.");
  if(publish&&baseline&&sha(await readFile(out))!==sha(previous))throw Error("The prior report changed during the retest.");
  if(publish){try{const previous=await readFile(out);await writeFile(new URL("audit-results/march-capture-branches/"+sha(previous)+".json",root),previous);}
    catch(e){if(e.code!=="ENOENT")throw e;}}
  await writeFile(out,JSON.stringify(four&&!guarded||sacrifices||varied?packMarchCaptureReport(data):data)+"\n");
  console.log(JSON.stringify(outcomes));
}
