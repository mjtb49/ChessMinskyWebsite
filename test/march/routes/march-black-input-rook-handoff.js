import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {activateMarchWall} from "../../../src/march/routes/victory-march-route.js";
import {expandExitSeeds} from "../../../src/review/march/departures/march-exit-seeds.js";
import {restoreReleasePrefix} from "../../../src/review/march/departures/march-first-exit-replay.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {releasePressure} from "../../../tools/march/fixtures/release-pressure.js";
import {checkRoot} from "../../../tools/march/probes/probe-march-counterplay.js";

const data=async file=>JSON.parse(await readFile(new URL("../../../src/data/"+file,import.meta.url)));
const seeds=expandExitSeeds(await data("march-first-exit-seeds.json"));
const pieces=await data("builder-pieces.json");

test("a guardian recapturing through a release opening leaves the wall vacancy available",async t=>{
  const id="41:release-4:state_blocks/black_input_gate.txt@0,0/interior-5:first-non-state-queen-move";
  const row=seeds.cases.find(r=>r.id===id),[board,marker,removed,dynamic]=seeds.starts[row.start];
  const built=await createCustomPosition(seeds.positions[board],"release-escape",pieces);
  const game=await restoreReleasePrefix(built,{marker,removed,dynamic,prefix:row.prefix.map(i=>seeds.plies[i])});
  const strategy=new WhiteStrategy(game.store);
  t.after(()=>strategy.dispose());
  const settings={depth:9,tail:0,width:1,radius:0,scope:"contact",localOnly:true};
  const {leaves:[line]}=await checkRoot(game,game.history,game.history.length,settings,strategy,releasePressure(id,"pawns"));
  assert.equal(line.outcome,"Continuation bound",JSON.stringify(line.detail));
  const at=(x,y)=>[row.origin[0]+x,row.origin[1]+y];
  assert.deepEqual(line.moves[15].from,at(12,91));
  assert.deepEqual(line.moves[15].to,at(14,89));
  assert.equal(line.moves[15].captured,"pawnsB");
  assert.equal(line.moves[17].stage,"shift-vacancy");
  assert.deepEqual(line.moves[17].to,line.moves[13].from);
});

test("a queen holding the receiving rook's square waits if no fresh native can follow safely",async()=>{
  const template={source:"test/roof",width:10,height:10,pieces:[
    [3,6,"pawnsB"],[3,5,"pawnsW"],[3,4,"rooksW"],[4,5,"rooksW"],[2,5,"pawnsB"],
    [2,3,"queensW"],[3,3,"queensW"],[4,3,"queensW"],[8,8,"kingsB"],
  ]};
  const part=[0,0,0,0];
  const manifest={bounds:{minX:0,maxX:9,minY:0,maxY:9},chunkSize:64,
    maxComponentWidth:10,maxComponentHeight:10,chunks:{"0,0":{}},lines:[],markers:{}};
  const game=new SparseGame(new PositionStore(manifest,[template],"",{"0,0":[part]}));
  game.turn="B";
  async function play(from,to){const m=await game.move(from,to);assert.ok(m.ok,m.message);}
  await play([3,6],[4,5]);await play([4,3],[4,5]); // the roof pawn takes the first rook
  await play([2,5],[3,4]);await play([3,3],[3,4]); // White recaptures on the receiving square
  await play([8,8],[8,7]);await play([3,5],[3,6]);await play([8,7],[8,8]);
  const check=acceptOn=>activateMarchWall(game,part,[3,6],[],{accept:()=>true,acceptOn});
  let projected=0;
  assert.equal(await check(async(board,move)=>{
    projected++;
    assert.equal(await board.pieceAt(3,5),"queensW");
    assert.equal(await board.pieceAt(3,4),null);
    assert.deepEqual([move.from,move.to],[[2,3],[3,4]]);
    return false;
  }),null);
  assert.equal(projected,1);
  assert.equal((await check(()=>true)).stage,"clear-guardian");
  // Returning to her original square does not make this last native fresh.
  await play([2,3],[1,3]);await play([8,8],[8,7]);
  await play([1,3],[2,3]);await play([8,7],[8,8]);
  assert.equal(await check(()=>true),null);
});

for(const [id,park,depth=8,policy="capture"] of [
  ["41:release-1:state_blocks/black_input_gate.txt@0,0/interior-6:first-non-state-queen-move",false],
  ["41:release-22:state_blocks/black_input_gate.txt@0,0/interior-1:non-state-queen-liberated",false],
  ["41:release-1:state_blocks/black_input_gate.txt@0,0/interior-6:non-state-queen-liberated",true],
  ["41:release-16:before-capture:first-non-state-queen-move",true,100,"pawns"],
]) test("BLACK input can reopen the receiving wall after losing both rooks in "+id,async t=>{
  const row=seeds.cases.find(r=>r.id===id),[board,marker,removed,dynamic]=seeds.starts[row.start];
  const built=await createCustomPosition(seeds.positions[board],"release-escape",pieces);
  const game=await restoreReleasePrefix(built,{marker,removed,dynamic,prefix:row.prefix.map(i=>seeds.plies[i])});
  const strategy=new WhiteStrategy(game.store);
  t.after(()=>strategy.dispose());
  const options={depth,tail:300-depth,width:1,radius:0,scope:"contact",localOnly:true};
  const {leaves:[line]}=await checkRoot(game,game.history,game.history.length,options,strategy,releasePressure(id,policy));
  assert.equal(line.outcome,"White king capture",JSON.stringify(line.detail));
  const to=(m,x,y)=>m.to[0]===row.origin[0]+x&&m.to[1]===row.origin[1]+y;
  for(const [x,y] of [[37,78],[38,79]])assert.ok(line.moves.slice(0,16).some(m=>m.piece==="pawnsB"&&m.captured==="rooksW"&&to(m,x,y)));
  const push=line.moves.findIndex(m=>m.piece==="pawnsW"&&to(m,37,80));
  assert.ok(push>=0);
  if(park){
    const clearance=line.moves[push+2];
    assert.deepEqual(clearance.from,[row.origin[0]+37,row.origin[1]+78]);
    assert.ok(to(clearance,37,79));
    assert.equal(clearance.piece,"queensW");
    assert.equal(clearance.stage,"clear-guardian");
  }
  const native=line.moves[push+(park?4:2)];
  assert.equal(native.piece,"queensW");
  assert.equal(native.stage,"activate-wall");
  assert.ok(to(native,37,78));
  const earlier=line.moves.slice(0,line.moves.indexOf(native));
  assert.ok(earlier.every(m=>m.from.join()!==native.from.join()&&m.to.join()!==native.from.join()),
    "The handoff requires the first physical move of the queen on its original square.");
});
