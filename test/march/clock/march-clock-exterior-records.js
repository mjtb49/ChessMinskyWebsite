import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {marchDestination,nearestMarchHalt} from "../../../src/march/routes/victory-march-destination.js";

const json=name=>readFile(new URL("../../../src/data/"+name,import.meta.url),"utf8").then(JSON.parse);
const builder=await json("builder-pieces.json");

// This check interprets the public move records independently of the route
// planner and its stage names. The stepped skirt has exterior squares *within*
// the bounding rectangle. The central vertical pipe belongs to the component.
function exteriorPredicate(template,[ox,oy]){
  const {interior,corridors}=deviationRegions(template);
  const outside=new Set(["-1,-1"]),queue=[[-1,-1]];
  for(let i=0;i<queue.length;i++){
    const [x,y]=queue[i];
    for(const [u,v] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]){
      const k=[u,v].join();
      if(u< -1||v< -1||u>template.width||v>template.height||outside.has(k)||
          template.pieceMap.has(k)||interior.has(k)||corridors.has(k))continue;
      outside.add(k);queue.push([u,v]);
    }
  }
  return ([x,y])=>x<ox||y<oy||x>=ox+template.width||y>=oy+template.height||outside.has([x-ox,y-oy].join());
}

function checkClockRoute(store,moves,record){
  const first=record.activations[0],t=store.templates.find(t=>t.source===first.source),[ox,oy]=first.componentOrigin;
  const exterior=exteriorPredicate(t,[ox,oy]);
  const sourceFile=ox+4,halt=nearestMarchHalt(store,sourceFile),haltFile=halt[0]+22;
  const locks=marchDestination(store).locks,lockPawns=new Map(),opened=new Set();
  assert.ok(locks.some(([x])=>x+4===haltFile),"Missing lock on the destination HALT file");
  for(const [x,y] of locks)for(const dx of [3,5])lockPawns.set([x+dx,y+4].join(),x+4);
  const native=new Map(),holes=new Set();
  let lastLock=sourceFile;
  for(const [x,y,p] of t.pieces){
    const k=[x+ox,y+oy].join();
    if(p==="queensW"&&k!==store.manifest.markers.whiteQueenStart.join())native.set(k,k);
  }
  let traveller,escaped=false;
  for(const [i,move] of moves.entries()){
    const ply=i+1,from=move.from.join(),to=move.to.join(),queen=native.get(from);
    native.delete(to);
    if(queen){native.delete(from);native.set(to,queen);}
    const lockFile=move.captured==="pawnsB"?lockPawns.get(to):undefined;
    lockPawns.delete(to);
    if(move.piece==="pawnsB"&&lockPawns.has(from)){
      lockPawns.set(to,lockPawns.get(from));lockPawns.delete(from);
    }
    if(move.piece==="pawnsW"||move.piece==="pawnsB")holes.add(from);
    if(move.captured==="pawnsW"||move.captured==="pawnsB")holes.add(to);
    if(ply<=first.ply)continue;
    // A compulsory capture can activate a different wall. Subsequent moves
    // then belong to that wall under the latest-activation rule.
    if(record.activations.some(a=>a.ply===ply&&a.componentOrigin.join()!==first.componentOrigin.join())&&
        move.captured&&move.role!=="victory-march")return "interrupted";
    if(move.captured==="kingsB"&&move.role!=="victory-march")return escaped?"king after exit":"king";
    if(!queen){
      if(escaped&&move.piece.endsWith("W")&&!move.captured)assert.fail(`Ply ${ply}: another White piece moved after the queen exited`);
      continue;
    }
    const [dx,dy]=move.to.map((n,k)=>n-move.from[k]),distance=Math.max(Math.abs(dx),Math.abs(dy));
    const path=Array.from({length:distance},(_,n)=>[move.from[0]+(n+1)*Math.sign(dx),move.from[1]+(n+1)*Math.sign(dy)]);
    if(!escaped){
      if(!exterior(move.to))continue;
      assert.ok([move.from,...path].some(p=>holes.has(p.join())),`Ply ${ply}: the traveller bypassed the opening`);
      escaped=true;traveller=queen;
    }else{
      if(queen!==traveller&&move.captured&&move.role!=="victory-march")continue;
      assert.equal(queen,traveller,`Ply ${ply}: a different native queen took over outside`);
      assert.ok(path.every(exterior),`Ply ${ply}: the traveller re-entered the clock component`);
    }
    if(lockFile!==undefined){
      if(!opened.has(lockFile)){
        assert.ok(lockFile>=Math.min(lastLock,haltFile)&&lockFile<=Math.max(lastLock,haltFile),
          `Ply ${ply}: lock ${lockFile} takes the traveller away from HALT on file ${haltFile}`);
        opened.add(lockFile);lastLock=lockFile;
      }
      if(lockFile===haltFile)return "lock";
    }
  }
  assert.fail("No exterior journey to the HALT bishop lock or physical king capture");
}

for(const [file,expand] of [["victory-march-games.json",expandMarchGames],["march-four-interiors.json",expandFourStateMarch]]){
  const data=expand(await json(file));
  if(process.env.MARCH_FULL_CLOCK_EXAMPLES==="1"&&file==="march-four-interiors.json"){
    const sha=data.runtime.fullEvidenceSha256;
    const bytes=await readFile(new URL("../../../audit-results/victory-march/four-interiors-"+sha+".json",import.meta.url));
    assert.equal(createHash("sha256").update(bytes).digest("hex"),sha);
    data.games=Object.values(JSON.parse(bytes).gameSets).flat();
  }
  const games=data.games.filter(g=>g.activations[0]?.source?.startsWith("transitions/fifty_move_rule_gate"));
  test(`the ${games.length} clock-origin games in ${file} follow the exterior after release`,async t=>{
    assert.ok(games.length);
    const stores=new Map();let lockFinishes=0;
    for(const record of games)await t.test(record.id,async()=>{
      const position=data.positions[record.position];
      if(!stores.has(record.position)){
        const {manifest,templates,chunks}=await createCustomPosition(position.definition,record.position,builder);
        stores.set(record.position,new PositionStore(manifest,templates,"",chunks));
      }
      const moves=[...position.mainline.slice(0,record.prefix),...record.moves];
      if(checkClockRoute(stores.get(record.position),moves,record)==="lock")lockFinishes++;
    });
    assert.ok(lockFinishes,"The collection must physically demonstrate the exterior queen taking a lock pawn");
  });
}
