import assert from "node:assert/strict";
import test from "node:test";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {marchExteriorFloors,marchWallSector} from "../../../src/march/routes/victory-march-route.js";
import {checkReleaseEscape,prepareReleaseEscape,releaseEscapeCases} from "../../../tools/march/fixtures/march-release-escape.js";

test("the JZ (60,46) vacancy needs 42 original-band queen shuffles to an exterior floor",async()=>{
  const id="42:release-1:state_blocks/jz.txt@0,0/interior-5:non-state-queen-liberated";
  const fixture=(await releaseEscapeCases()).find(c=>c.item.id===id);
  const {game,march}=await prepareReleaseEscape(fixture);
  const [,index,ox,oy]=march.part,t=game.store.templates[index];
  assert.deepEqual(march.origin,[ox+60,oy+46]);
  const holes=[];
  for(const [x,y,p] of t.pieces){
    if(p==="queensW" && marchWallSector(t,[x,y])===march.sector && !await game.pieceAt(ox+x,oy+y))holes.push([x,y]);
  }
  assert.deepEqual(holes,[[60,46]]);

  // Reverse every allowed single-vacancy shuffle on the original queen
  // cells, including rays across unoccupied exterior squares. Moving a queen
  // into the hole leaves her previous square as the next and only vacancy.
  const region=deviationRegions(t),queue=[holes[0]],depth=new Map([[holes[0].join(),0]]);
  const directions=[[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[-1,1],[1,-1],[1,1]];
  for(let i=0;i<queue.length;i++){
    const [x,y]=queue[i];
    for(const [dx,dy] of directions)for(let u=x+dx,v=y+dy;u>=0&&v>=0&&u<t.width&&v<t.height;u+=dx,v+=dy){
      const key=[u,v].join(),piece=t.pieceMap.get(key);
      if(region.interior.has(key)||region.corridors.has(key))break;
      if(!piece)continue;
      if(piece==="queensW" && !depth.has(key)){
        depth.set(key,depth.get([x,y].join())+1);queue.push([u,v]);
      }
      break;
    }
  }
  const outward=marchExteriorFloors(t).map(([x,y])=>[x,y+1]).filter(p=>depth.has(p.join()));
  assert.deepEqual([...new Set(outward.map(p=>p[1]))],[4]);
  assert.equal(depth.size,964);
  assert.equal(Math.min(...outward.map(p=>depth.get(p.join()))),42);
  assert.equal(depth.get("52,4"),42);
  const escape=await checkReleaseEscape(fixture);
  assert.ok(escape.opening<=41,"The local passage has a usable vacancy within 40 White moves");
  assert.ok(escape.white>escape.opening,"An original wall queen physically crosses the new hole");
});
