import {packPlacements} from "../../../src/chess/placement-runs.js";
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
import {PositionStore} from "../../../src/chess/position-store.js";
import {assemblyLayoutKey,assemblyPlacementKey,readIndexedAssembly,fixedLaneBlocker} from "../../../src/march/victory-march-assembly-index.js";
import {marchAssemblyIndex} from "../../../src/review/march/departures/march-assembly-index.js";
import {placementDigest} from "../../../src/chess/placement-digest.js";
import {marchSetupSignature,possiblePipeOccupant} from "../../../src/march/victory-march-confinement.js";
import {completePublishedRayGroups} from "../../../src/chess/published-ray-chunks.js";

test("the two large source presets can start a checked march without fetching all placements",async t=>{
  const data=new URL("../../../src/data/",import.meta.url);
  const {templates}=JSON.parse(await readFile(new URL("templates.json",data)));
  const fetched=[];
  t.mock.method(globalThis,"fetch",async url=>{
    fetched.push(url);
    return {ok:true,text:()=>readFile(new URL(url),"utf8")};
  });
  for(const id of ["universal","game-simulator"]){
    const root=new URL("positions/"+id+"/",data);
    const manifest=JSON.parse(await readFile(new URL("manifest.json",root)));
    const store=new PositionStore(manifest,templates,root.href.slice(0,-1));
    store.loadChunk=()=>assert.fail("Unexpected full placement scan");
    const setup=await readIndexedAssembly(store,marchSetupSignature,()=>true);
    assert.ok(setup?.origins && setup.changes && setup.approachLimits,id);
    const groups=await completePublishedRayGroups(store);
    assert.equal(groups?.size,Object.keys(manifest.chunks).length,id);
    const [,,,,short]=JSON.parse(await readFile(new URL(manifest.rayChunkIndex,root)));
    assert.ok(short.length>0);
    const keys=Object.keys(manifest.chunks).sort();
    for(const [i] of short){
      const key=keys[i];
      const placements=await store.chunkRecords(key);
      assert.equal(placements.length,manifest.chunks[key].components);
    }
    assert.deepEqual(fetched.splice(0),[new URL(manifest.rayChunkIndex,root).href]);
  }
});

test("reuse of original assembly candidates requires the exact ordered live chunks, geometry and lines", async t => {
  const pieces = [[0,0,"rooksW"]];
  const templates = [{source:"test/wall",width:1,height:1,pieces},
    {source:"transitions/bishop_lock.txt",width:9,height:18,pieces}];
  const records = Array.from({length:512},(_,i)=>[i,0,i,0]);
  records[500] = [500,1,500,0];
  const manifest = {chunkSize:512, maxComponentWidth:9,maxComponentHeight:18,
    chunks:{"0,0":{components:records.length}},lines:[]};
  const store = new PositionStore(manifest,templates,"",{"0,0":records});
  const layout = await assemblyLayoutKey(store,marchSetupSignature);
  const initial = await assemblyPlacementKey(store,()=>true);
  const origins = [[8,0]], changes = [[10,0]];
  marchAssemblyIndex[layout] = [initial.hash,origins,changes];
  t.after(()=>{delete marchAssemblyIndex[layout];});
  const read = () => readIndexedAssembly(store,marchSetupSignature,()=>true);
  assert.deepEqual(await read(),{origins,changes,lockTargets:[
    {target:"504,4",pawn:[505,5]},{target:"504,12",pawn:[505,13]}]});
  manifest.overview={components:[[1,500,0]]};
  assert.equal(await read(),null,"A changed lock list must not inherit another assembly's blocker limits");
  const lockLayout = await assemblyLayoutKey(store,marchSetupSignature);
  marchAssemblyIndex[lockLayout] = [initial.hash,origins,changes,[64]];
  t.after(()=>{delete marchAssemblyIndex[lockLayout];});
  assert.deepEqual((await read()).approachLimits,new Map([["503,4",64],["504,4",64],["505,4",64]]));
  manifest.overview.components[0][1]++;
  assert.equal(await read(),null);
  delete manifest.overview;
  [records[1],records[2]]=[records[2],records[1]];
  assert.equal(await read(),null,"Overlapping placements retain order in the identity check");
  [records[1],records[2]]=[records[2],records[1]];
  records[99][2]++;
  assert.equal(await read(),null,"Moving one remote tile discards the original assembly");
  records[99][2]--;
  templates[0].pieces=[[0,0,"bishopsB"]];
  assert.equal(await read(),null,"A replacement actor cannot inherit another template's setup");
  templates[0].pieces=pieces;
  manifest.lines.push([0,0,0,1,0,2,0,0]);
  assert.equal(await read(),null,"A generated pipe can change contact at a join");
  manifest.lines=[];
  assert.equal(await readIndexedAssembly(store,marchSetupSignature,()=>false),null);

  manifest.placementEncoding="placement-runs/1";
  manifest.chunks["0,0"].placementHash = await placementDigest(packPlacements(records));
  const published = new PositionStore(manifest,templates,"./stock");
  published.loadChunk = () => assert.fail("A published setup should not read a remote chunk");
  marchAssemblyIndex[layout][4]=[[0,0,1,0,-15,1,null,"rooksW","rooksW"]];
  assert.deepEqual(await readIndexedAssembly(published,marchSetupSignature,()=>true),{origins,changes});
  assert.equal(published.indexedBlocker([-10,0],[1,0],16,new Set()).distance,10);
  assert.equal(store.indexedBlocker,undefined);
  // The same manifest can be passed to an editor with changed placements.
  records[499][2]++;
  assert.equal(await read(),null);
});

test("indexed register lanes respect both ends, sparse replacements, Undo and travel in either direction",async()=>{
  for(const [u,v] of [[0,1],[1,0],[1,1],[1,-1]]){
    const position=n=>[700+u*n,700+v*n], row=[700,700,u,v,-200,300,"pawnsB","queensB","pawnsW"];
    const manifest={bounds:{minX:0,maxX:2047,minY:0,maxY:2047},chunkSize:2048,
      maxComponentWidth:1,maxComponentHeight:1,chunks:{"0,0":{}},lines:[]};
    const templates=row.slice(6).map(piece=>({width:1,height:1,pieces:[[0,0,piece]]}));
    const store=new PositionStore(manifest,templates,"");
    const placements=[[-200,0],[0,1],[300,2],[450,0]].map(([n,t],i)=>[i,t,...position(n)]);
    store.chunkCache.set("0,0",{components:placements,used:0});
    const removed=new Set(),dynamic=new Map();
    const ray=(a,b)=>store.firstOccupiedOnSegment(position(a),position(b),removed,dynamic);
    for(const n of [null,0,300,120,"undo"]){
      if(n==="undo"){removed.clear();dynamic.clear();}
      else if(n===120)dynamic.set(position(n).join(),"rooksW");
      else if(n!==null)removed.add(position(n).join());
      for(const [a,b] of [[-140,520],[0,300],[300,-200],[210,-420],[-143,-35],[380,-300]]){
        store.indexedBlocker=undefined;store.longSegments.clear();
        const actual=await ray(a,b);
        store.indexedBlocker=(...args)=>fixedLaneBlocker([row],...args);
        store.longSegments.clear();
        assert.deepEqual(await ray(a,b),actual);
      }
    }
  }
});

test("an exterior register can see back through an open lane without reading the whole diagonal",async()=>{
  for(const [u,v] of [[0,1],[1,0],[1,1],[1,-1]])for(const sign of [-1,1]){
    const position=n=>[700+u*n,700+v*n], row=[700,700,u,v,-4096,4096,null,"queensB",null];
    const start=position(-sign*4_000_000_000_000_000), center=position(0), pawn=position(sign*300);
    row[sign>0?5:4]=300*sign;
    row[sign>0?8:6]="pawnsW";
    const store=new PositionStore({bounds:{minX:0,maxX:2047,minY:0,maxY:2047},chunkSize:2048,
      maxComponentWidth:1,maxComponentHeight:1,chunks:{"0,0":{}},lines:[]},[],"");
    store.indexedBlocker=(...args)=>fixedLaneBlocker([row],...args);
    store.loadChunk=()=>assert.fail("The original lane certifies the first fixed occupant");
    const removed=new Set([center.join()]),dynamic=new Map();
    const ray=()=>store.firstOccupiedOnRay(start,position(sign*500),removed,dynamic);
    assert.deepEqual(await ray(),{x:pawn[0],y:pawn[1],piece:"pawnsW",distance:4_000_000_000_000_300});
    const near=position(-sign*12000);
    dynamic.set(near.join(),"bishopsW");
    assert.deepEqual(await ray(),{x:near[0],y:near[1],piece:"bishopsW",distance:3_999_999_999_988_000});
    dynamic.clear();
    removed.clear();
    assert.equal((await ray()).piece,"queensB");
    removed.add(center.join());
    removed.add(pawn.join());
    assert.equal(store.indexedBlocker(start,[sign*u,sign*v],4_000_000_000_000_500,removed),undefined);
  }
});

test("finite White pipe segments agree with enumerated pieces at their ends, gaps and intersections", async () => {
  const pieces = [[0,0,"pawnsW"],[1,2,"pawnsB"],[3,1,"queensW"]];
  const templates = [{source:"test/pipe",width:4,height:3,pieces}];
  const lines = [];
  for (const dx of [-1,0,1]) for (const dy of [-1,0,1]) {
    lines.push([0,dx*8,dy*4,dx,dy,5,1,1]);
  }
  lines.push([0,-17,6,1,0,5,1,1],[0,-14,6,1,0,7,1,1],[0,8,6,1,0,2,1,1]);
  const store = new PositionStore({chunkSize:8,chunks:{},lines},templates,"",{});
  const occupied = new Set();
  for (const [id,sx,sy,dx,dy,end,ax,ay] of lines) {
    for (let n=0;n<=end;n++) for (const [px,py,piece] of templates[id].pieces) {
      if (piece.endsWith("W")) occupied.add([sx+n*dx+px-ax,sy+n*dy+py-ay].join());
    }
  }
  for (let x=-24;x<=24;x++) for (let y=-20;y<=20;y++) {
    assert.equal(possiblePipeOccupant(store,x,y),occupied.has([x,y].join()),[x,y].join());
  }
  const edge = Number.MAX_SAFE_INTEGER-2;
  const extreme = new PositionStore({chunkSize:16,chunks:{},lines:[[0,edge,7,0,1,3,0,0]]},templates,"",{});
  assert.equal(possiblePipeOccupant(extreme,edge,10),true);
  assert.equal(possiblePipeOccupant(extreme,edge,11),false);
  const negative=Number.MIN_SAFE_INTEGER;
  const aligned=new PositionStore({chunkSize:16,chunks:{},lines:[[0,negative,17,0,1,2,3,1]]},templates,"",{});
  assert.equal(await aligned.staticPieceAt(negative,17),"queensW");
  assert.equal(possiblePipeOccupant(aligned,negative,17),true);
});
