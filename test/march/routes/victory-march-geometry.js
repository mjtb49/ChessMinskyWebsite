import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {onBoardSegment} from "../../../src/chess/board-geometry.js";
import {findEscortedMove} from "../../../src/march/victory-march-escort.js";
import {transitionInterior} from "../../../src/march/victory-march.js";
import {queenBends} from "../../../src/strategy/black/queen-bends.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {usesForbiddenMarchPipe} from "../../../src/march/routes/victory-march-route.js";
import {checkedMarchCrossing,crossesMarchInterior} from "../../../src/march/victory-march-interiors.js";
import {overviewPlacements} from "../../../src/chess/overview-placements.js";
import {crossingGeometryInventory} from "../../../tools/march/probes/probe-march-crossing-geometry.js";
import {presetStore} from "../../helpers/march-replay.js";

test("transition state intervals preserve their original side-wall, gap and overlap boundaries",()=>{
  const state=(from,to,top)=>[0,null,from,to,0,top];
  const left=state(0,8,50),middle=state(8,14,80),right=state(18,22,60);
  const walls=[["v",0,30],["h",0,100],["v",0,-10],["h",0,90]];
  const board=(states,sides=walls)=>({templates:[{width:2}],manifest:{states,overview:{components:[],walls:sides}}});
  const ordered=board([left,middle,right]);
  // Revisit files and intervals after gaps. The left side includes its inner
  // edge, the right side excludes it, and the first horizontal wall sets the roof.
  for(const [file,rank,want] of [[-9,100,false],[-8,46,true],[-8,45,false],[7,46,true],
    [8,75,false],[8,76,true],[13,100,true],[13,101,false],[14,55,false],[14,56,true],
    [21,56,true],[22,56,true],[29,56,true],[30,100,false],[7,46,true],[14,56,true]]){
    assert.equal(transitionInterior(ordered,[file,rank]),want,String([file,rank]));
  }
  const custom=board([middle,state(0,10,50),right]);
  for(const [file,rank,want] of [[7,46,true],[8,46,false],[9,75,false],[9,76,true],
    [7,46,true],[8,46,false],[-8,75,false],[14,56,true]]){
    assert.equal(transitionInterior(custom,[file,rank]),want,String([file,rank]));
  }
  assert.equal(transitionInterior(board([left],[]),[1,50]),false);
  assert.equal(transitionInterior(board([left],[["h",0,100]]),[-1,100]),false);
  assert.equal(transitionInterior(board([],walls),[2,100]),false);
  const halt=board([state(0,100,80)]);
  halt.templates.push({source:"state_caps/halt_state_top.txt",pieces:[[25,19,"kingsB"]]});
  halt.manifest.overview.components.push([1,20,0]);
  for(const [file,rank,want] of [[41,20,false],[42,9,false],[42,10,true],[42,35,true],
    [42,36,false],[43,24,false],[48,23,true],[49,23,false]]){
    assert.equal(transitionInterior(halt,[file,rank]),want,String([file,rank]));
  }
});

test("the two large presets preserve every indexed pipe and pocket decision on 8192 routes each",async()=>{
  // Fingerprints from the full-list reference scans, in original gate order.
  const expected={
    universal:"0c59eddc938a86086e6d435c4d29f17bea131b26ad9d857c05c62b3369eb5f5a",
    "game-simulator":"437dffeafc1a85f73a7920761e7142e27c70ad16c7534a09cc15276df9e336f7",
  };
  for(const [id,digest] of Object.entries(expected)){
    const store=await presetStore(id),game={store};
    const gates=store.manifest.overview.components.filter(([i])=>store.templates[i].source.startsWith("state_blocks/"));
    const directions=[[1,1],[0,-1],[1,0],[-1,1]],results=Buffer.alloc(8192);
    for(let n=0;n<results.length;n++){
      const [i,x,y]=gates[(n*179)%gates.length],t=store.templates[i];
      const from=[x+(n*31)%(t.width+80)-40,y+(n*137)%(t.height+80)-40];
      const steps=n%97+1,dir=directions[n%4],to=from.map((v,k)=>v+steps*dir[k]);
      const pocket=await checkedMarchCrossing(store,from,to,null,async()=>{},()=>true);
      assert.equal(pocket,crossesMarchInterior(store,from,to));
      const pipe=await usesForbiddenMarchPipe(game,from,to);
      results[n]=Number(pocket)+2*Number(pipe);
    }
    assert.equal(createHash("sha256").update(results).digest("hex"),digest,id);
  }
});

test("march placement searches include overlapping gates at both edges without revisiting distant walls",()=>{
  const max=Number.MAX_SAFE_INTEGER;
  const templates=[{width:7,height:5,source:"gate"},{width:1,height:1,source:"wall"}];
  const components=[[0,-max,-max],[0,max-6,max-4],[0,-4,-1],[0,2,3],[1,2,3]];
  let visits=0;
  const distant={source:"gate", get width(){visits++;return 13;},get height(){visits++;return 9;}};
  templates.push(distant);
  for(let i=1;i<=2000;i++)components.push([2,i*30,-i*70]);
  const store={manifest:{overview:{components}},templates},isGate=source=>source==="gate";
  const search=(...bounds)=>overviewPlacements(store,isGate,...bounds).sort((a,b)=>a.order-b.order).map(r=>[r.x,r.y]);
  assert.deepEqual(search(2,2,3,3),[[-4,-1],[2,3]]);
  visits=0;
  assert.deepEqual(search(-max,-max,-max,-max),[[-max,-max]]);
  assert.deepEqual(search(max,max,max,max),[[max-6,max-4]]);
  assert.deepEqual(search(3,3,3,3),[[2,3]]);
  assert.deepEqual(search(-1,1,-max,max),[[-4,-1]]);
  assert.deepEqual(search(-max,max,8,8),[]);
  assert.equal(visits,0);
});

test("distant escort routes distinguish a guarding queen from a blocker and a near-diagonal",async()=>{
  const max=Number.MAX_SAFE_INTEGER;
  for(const [traveller,guard,target,permitted] of [
    [[-max,0],[2,0],[1,0],true],       // The guard is beyond the target.
    [[-max,0],[1,0],[2,0],false],      // The guard occupies the rank between departure and arrival.
    [[2,2],[-max,-max],[1,2],false],   // The guard is one file off the necessary diagonal.
    [[2,1],[-max,-max],[1,1],true],
  ]){
    const manifest={chunks:{},chunkSize:64,maxComponentWidth:1,maxComponentHeight:1,lines:[],markers:{registerQueens:[[7,52]]}};
    const game=new SparseGame(new PositionStore(manifest,[],"",{}));
    for(const at of [traveller,guard])game.dynamic.set(at.join(),"queensW");
    game.dynamic.set("7,52","queensB");
    // Keep the escort at its post. Only the traveller can take this leg.
    const move=await findEscortedMove(game,[traveller,guard],[],target,{
      isCurrent:()=>true,accept:async move=>move.from[0]===traveller[0] && move.from[1]===traveller[1],
    });
    assert.deepEqual(move?.to??null,permitted?target:null);
  }
  assert.equal(onBoardSegment([max-2,max-3],[-max,-max],[max,max]),false);
  assert.equal(onBoardSegment([max-3,max-3],[-max,-max],[max,max]),true);
});

test("two-leg queen routes keep each legal bend and its priority after a first-leg filter",()=>{
  const directions=[[1,0],[0,1],[1,1],[1,-1]];
  const line=(from,to)=>directions.findIndex(([x,y])=>(to[0]-from[0])*y===(to[1]-from[1])*x);
  const length=(from,to)=>Math.max(Math.abs(to[0]-from[0]),Math.abs(to[1]-from[1]));
  const from=[0,0],withinFirstLeg=at=>length(from,at)<=3;
  for(let dx=-4;dx<=4;dx++)for(let dy=-4;dy<=4;dy++){
    const to=[dx,dy],expected=[];
    for(let x=-12;x<=12;x++)for(let y=-12;y<=12;y++){
      const at=[x,y],a=line(from,at),b=line(to,at);
      if((!x&&!y)||(x===dx&&y===dy)||a<0||b<0||a===b)continue;
      expected.push({at,length:length(from,at)+length(at,to),a,b});
    }
    const ordered=expected.sort((p,q)=>p.length-q.length||p.a-q.a||p.b-q.b).map(p=>p.at);
    assert.deepEqual(queenBends(from,to),ordered);
    assert.deepEqual(queenBends(from,to,withinFirstLeg),ordered.filter(withinFirstLeg));
  }
});

test("two-leg queen routes keep their shortest-first order at distant board coordinates",()=>{
  const max=Number.MAX_SAFE_INTEGER, points=[[0,max],[-max,0],[max,max-1],[0,0],[-2,-6],[5,-7],[-max+3,max-3]];
  const distance=(a,b)=>{
    const axes=a.map((v,i)=>BigInt(Math.max(v,b[i]))-BigInt(Math.min(v,b[i])));
    return axes[0]>axes[1]?axes[0]:axes[1];
  };
  for(const from of points)for(const to of points){
    if(from===to)continue;
    const bends=queenBends(from,to);
    assert.ok(bends.length);
    const lengths=bends.map(b=>distance(from,b)+distance(b,to));
    for(let i=1;i<lengths.length;i++)assert.ok(lengths[i-1]<=lengths[i],`${from} via ${bends[i-1]} or ${bends[i]} to ${to}`);
  }
});

test("distant register captures cannot cross a forbidden pipe in either direction",async()=>{
  const store={manifest:{lines:[[0,0,83,0,1,1,0,0,"pipe"]]},componentsFor:async()=>[]};
  const max=Number.MAX_SAFE_INTEGER;
  for(const [a,b] of [
    [[100000001,100000084],[-76,7]],
    [[100000001,-99999918],[-76,159]],
    [[-max,83-max],[max-83,max]],
    [[-max,83],[max,83]],
  ]){
    assert.equal(await usesForbiddenMarchPipe({store},a,b),true);
    assert.equal(await usesForbiddenMarchPipe({store},b,a),true);
  }
  assert.equal(await usesForbiddenMarchPipe({store},[-max,82],[max,82]),false);
});

test("a queen ray spanning the board checks the physical squares inside a logic gate",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const gate=templates.find(t=>t.source==="state_blocks/black_input_gate.txt");
  const store=new PositionStore({chunks:{},overview:{components:[[0,128,128]]}},[gate],"",{});
  const max=Number.MAX_SAFE_INTEGER;
  assert.equal(crossesMarchInterior(store,[-max,-max],[max,max]),true);
  assert.equal(crossesMarchInterior(store,[max,max],[-max,-max]),true);
  assert.equal(crossesMarchInterior(store,[-max,127],[max,127]),false);
});

test("distant register rays agree with exact pipe ranks and original gate interiors",async()=>{
  const max=BigInt(Number.MAX_SAFE_INTEGER);
  for(const distance of [10n**8n+1n,10n**9n+11n,10n**12n+13n,2n**52n+19n,max-3000n]){
    for(const slope of [-1n,1n])for(const x of [-1500n,-57n,0n,1037n])for(const y of [-713n,-3n,1855n]){
      const point=offset=>[Number(x+offset),Number(y+offset*slope)];
      for(const [a,b] of [[-distance,97n],[-108n,distance],[-distance,distance]]){
        for(const delta of [-1,0,1]){
          const store={manifest:{lines:[[0,Number(x),Number(y)+delta,0,1,0,0,0,"pipe"]]},componentsFor:async()=>[]};
          assert.equal(await usesForbiddenMarchPipe({store},point(a),point(b)),delta===0);
          assert.equal(await usesForbiddenMarchPipe({store},point(b),point(a)),delta===0);
        }
      }
    }
  }
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  for(const source of ["state_blocks/black_input_gate.txt","state_blocks/jz.txt","state_caps/jzdec_state_bottom.txt"]){
    const template=templates.find(t=>t.source===source),ox=128,oy=263;
    const store=new PositionStore({chunks:{},overview:{components:[[0,ox,oy]]}},[template],"",{});
    const cells=[...deviationRegions(template).interior].map(key=>key.split(",").map(Number));
    for(const slope of [-1,1])for(let offset=-4;offset<template.height+template.width+4;offset++){
      const expected=cells.some(([x,y])=>y===offset+slope*x);
      const point=x=>[Number(x),Number(BigInt(oy+offset)+(x-BigInt(ox))*BigInt(slope))];
      const a=point(-max+1000n),b=point(max-1000n);
      assert.equal(crossesMarchInterior(store,a,b),expected);
      assert.equal(crossesMarchInterior(store,b,a),expected);
    }
  }
});

test("multi-state approach witnesses use the physical board on distant files and both horizontal dividers", async () => {
  const id="four-state-machine-fifty", inventory=await crossingGeometryInventory(id);
  assert.equal(inventory.states,4);
  assert.deepEqual([inventory.placements,inventory.sectorsWithApproach,inventory.criticalReleaseSectorsWithApproach,
    inventory.openingsWithApproach,inventory.candidateOpenings],[104,416,33,2070,2585]);
  const load=async path=>JSON.parse(await readFile(new URL("../../../src/data/"+path,import.meta.url),"utf8"));
  const prefix="positions/"+id+"/", manifest=await load(prefix+"manifest.json"), {templates}=await load("templates.json");
  const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks)
    .map(async ([key,meta])=>[key,await load(prefix+meta.file)])));
  const store=new PositionStore(manifest,templates,"",chunks);
  const crossings=[...inventory.crossings].sort((a,b)=>a.origin[0]-b.origin[0]);
  const join=manifest.overview.components.filter(([i])=>templates[i].source==="misc/wall_left_t.txt")
    .sort((a,b)=>a[2]-b[2])[0][2];
  for (const group of [crossings.filter(p=>p.origin[1]>join),crossings.filter(p=>p.origin[1]<join)]) {
    const near=group[0],far=group.at(-1);
    assert.ok(far.origin[0]-near.origin[0]>400);
    for (const crossing of [near,far]) {
      for (const {example:{hole,launch,bend,target}} of crossing.sectors) {
        const direction=Math.sign(launch[0]-hole[0]);
        const removed=new Set([hole.join()]);
        let from;
        for (let n=1;n<=4;n++) {
          const at=[hole[0]-n*direction,hole[1]+n],piece=await store.staticPieceAt(...at);
          if (!piece) continue;
          assert.equal(piece,"queensW");
          from=at;
          break;
        }
        assert.ok(from);
        assert.equal(await store.staticPieceAt(...hole),"pawnsW");
        assert.equal(await store.staticPieceAt(...launch),null);
        assert.equal(await store.staticPieceAt(...bend),null);
        assert.equal(await store.staticPieceAt(...target),"pawnsB");
        for (const [a,b] of [[from,launch],[launch,bend],[bend,target]]) {
          assert.equal(await store.firstOccupiedOnSegment(a,b,removed),null);
          assert.equal(await usesForbiddenMarchPipe({store},a,b),false);
        }
        assert.equal(target[0],bend[0]);
      }
    }
  }
});
