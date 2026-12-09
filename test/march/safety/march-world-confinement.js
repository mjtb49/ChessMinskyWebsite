import assert from "node:assert/strict";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {fourStateBoard} from "../../../tools/march/probes/probe-four-state-interiors.js";
import {marchConfinementViolation} from "../../../src/march/victory-march-confinement.js";

const fixture=fourStateBoard(false);
async function inc(){
  const {store}=await fixture,board=new SparseGame(store);
  const [,x,y]=store.manifest.overview.components.find(([i])=>store.templates[i].source==="state_caps/inc_state_top.txt");
  return {board,at:([u,v])=>[u+x,v+y]};
}

test("the four-state initial position honors original blue-square exceptions and adjacent walls",async()=>{
  const {board}=await inc();
  assert.equal(await marchConfinementViolation(board,[],[]),null);
});

test("a previously blocked pawn must not acquire a capture onto a blue entrance",async()=>{
  const {board,at}=await inc(),from=at([21,35]),to=at([22,34]);
  assert.equal(await board.pieceAt(...from),"pawnsB");
  assert.equal(await board.pieceAt(...to),null);
  assert.equal(await marchConfinementViolation(board,[to],[]),null);
  const edited=board.snapshot();edited.dynamic.set(to.join(),"queensW");board.restore(edited);
  const hazard=await marchConfinementViolation(board,[to],[]);
  assert.equal(hazard.kind,"march-black-entrance");
  assert.deepEqual(hazard.origin,from);assert.deepEqual(hazard.to,to);
  assert.deepEqual(await marchConfinementViolation(board,[],[]),hazard);
});

test("opening the last blocker on a long bishop diagonal exposes another placed pocket before Black moves",async()=>{
  const {board,at}=await inc(),changed=at([137,31]);
  for(const p of [[141,35],[139,33]])board.removed.add(at(p).join());
  assert.equal(await marchConfinementViolation(board,[changed],[]),null);
  const edited=board.snapshot();edited.removed.add(changed.join());board.restore(edited);
  const hazard=await marchConfinementViolation(board,[changed],[]);
  assert.equal(hazard.kind,"march-black-other-interior");
  assert.deepEqual(hazard.origin,at([146,40]));assert.deepEqual(hazard.to,at([136,30]));
  assert.match(hazard.fromArea,/@88,-17\/interior-5$/);assert.match(hazard.toArea,/\/interior-2$/);
});

test("a register visiting a protected square keeps its original identity",async()=>{
  const {board,at}=await inc(),from=board.store.manifest.markers.registerQueens[0],to=at([22,34]);
  board.applySparseMove(from,to,"queensB",null);
  assert.equal(await marchConfinementViolation(board,[from,to],[{from,to,piece:"queensB",captured:null}]),null);
});

test("settled original bishops and same-kind replacements have different assembly confinement",async()=>{
  const {board,at}=await inc(),a=at([146,40]),shuttle=at([150,36]);
  const [,x,y]=board.store.manifest.overview.components.find(([i])=>board.store.templates[i].source==="state_blocks/black_input_gate.txt");
  const b=[x+15,y+105],white=board.store.manifest.markers.whiteQueenStart;
  assert.equal(await board.pieceAt(...a),"bishopsB");
  assert.equal(await board.pieceAt(...b),"bishopsB");
  const legal=await board.legalMovesInBounds(white,{minX:white[0]-4,minY:white[1]-4,maxX:white[0]+4,maxY:white[1]+4});
  const step=legal.find(move=>!move.capture),away=[step.x,step.y];
  for(let turn=0;turn<66;turn++){
    const back=turn%2===1;
    assert.ok((await board.move(back?away:white,back?white:away)).ok);
    assert.ok((await board.move(back?shuttle:a,back?a:shuttle)).ok);
  }
  assert.equal(board.history.length,132);
  assert.equal(await marchConfinementViolation(board,[],board.history),null);

  // Construct the adverse permutation of two real pocket owners. Both
  // squares still contain bishops and the temporary square is empty again.
  // The actual shuttles above remain the shared prefix of both histories.
  const temporary=[board.store.manifest.bounds.maxX+2,board.store.manifest.bounds.maxY+2];
  for(const [from,to] of [[a,temporary],[b,a],[temporary,b]]){
    board.applySparseMove(from,to,"bishopsB",null);
    board.history.push({from,to,piece:"bishopsB",captured:null});
  }
  const swapped=await marchConfinementViolation(board,[],board.history);
  assert.ok(swapped,"The assembly must recheck each replacement bishop's original pocket");
  assert.equal(swapped.occupied,true);
  assert.ok([a.join(),b.join()].includes(swapped.origin.join()));
  assert.deepEqual(swapped.to,swapped.origin.join()===a.join()?b:a);
  assert.deepEqual(await marchConfinementViolation(board,[swapped.to],board.history),swapped);
});
test("a newly available pawn capture into an adjoining component uses the neighbouring original pocket",async()=>{
  const {board}=await inc(),from=[220,100],to=[219,99];
  assert.equal(await board.pieceAt(...from),"pawnsB");assert.equal(await board.pieceAt(...to),"bishopsB");
  const edited=board.snapshot();edited.dynamic.set(to.join(),"queensW");board.restore(edited);
  const hazard=await marchConfinementViolation(board,[to],[]);
  assert.equal(hazard.kind,"march-black-other-interior");
  assert.deepEqual(hazard.origin,from);assert.deepEqual(hazard.to,to);
  assert.match(hazard.toArea,/horizontal_white_input_connector\.txt@176,84\/interior-1$/);
});

for(const wall of [false,true])test((wall?"a chunked wall tile":"a schematic placement")+" can supply a capture on a pristine INC entrance",async()=>{
  const {board,at}=await inc(),target=at([22,34]),from=at([21,35]),original=board.store;
  const manifest=structuredClone(original.manifest),chunks=structuredClone(original.chunks);
  const templates=[...original.templates],origin=wall?[target[0]-2,target[1]]:target;
  const i=wall?templates.findIndex(t=>t.source==="misc/wall_vertical.txt"):
    templates.push({source:"fixture/queen.txt",width:1,height:1,pieces:[[0,0,"queensW"]]})-1;
  const ck=origin.map(n=>Math.floor(n/manifest.chunkSize)).join();
  if(wall)manifest.overview.walls.push(["v",i,origin[0],origin[1],origin[1]+templates[i].height]);
  else manifest.overview.components.push([i,...origin]);
  chunks[ck].push([90000,i,...origin]);
  const joined=new SparseGame(new PositionStore(manifest,templates,"",chunks));
  assert.equal(await joined.pieceAt(...target),"queensW");
  const direct=await marchConfinementViolation(joined,[target],[]);
  assert.equal(direct.kind,"march-black-entrance");assert.deepEqual(direct.origin,from);
  assert.deepEqual(await marchConfinementViolation(joined,[],[]),direct);
});

test("an exterior pipe anchor can place a White pawn within a pristine custom entrance",async()=>{
  const part={source:"fixture/blue-file.txt",width:5,height:6,flags:{path:{north:[[0,0]]}},pieces:[[1,3,"pawnsB"]]};
  const quantum={source:"fixture/offset.txt",width:2,height:1,pieces:[[1,0,"pawnsW"]]};
  const manifest={chunkSize:64,chunks:{"0,0":{}},maxComponentWidth:5,maxComponentHeight:6,overview:{components:[[0,0,0]]},
    markers:{},lines:[[1,-1,2,0,1,0,0,0]]};
  const game=new SparseGame(new PositionStore(manifest,[part,quantum],"",{"0,0":[[0,0,0,0]]}));
  assert.equal(await game.pieceAt(0,2),"pawnsW");
  const direct=await marchConfinementViolation(game,[[0,2]],[]);
  assert.equal(direct.kind,"march-black-entrance");assert.deepEqual(direct.to,[0,2]);
  assert.deepEqual(await marchConfinementViolation(game,[],[]),direct);
});

test("a chunk-only transition crossing and a repeated wall can jointly produce an entrance capture",async()=>{
  const {board}=await inc(),store=board.store,manifest=structuredClone(store.manifest),chunks=structuredClone(store.chunks);
  const crossing=store.templates.findIndex(t=>t.source==="transitions/crossing.txt");
  assert.equal(manifest.overview.components.some(([i,x,y])=>i===crossing&&x===440&&y===199),false);
  assert.ok(Object.values(chunks).some(rows=>rows.some(([,i,x,y])=>i===crossing&&x===440&&y===199)));
  const w=store.templates.findIndex(t=>t.source==="misc/wall_vertical.txt"),[x,y]=[439,200];
  chunks[[x,y].map(n=>Math.floor(n/manifest.chunkSize)).join()].push([99000,w,x,y]);
  manifest.overview.walls.push(["v",w,x,y,y+store.templates[w].height]);
  const joined=new SparseGame(new PositionStore(manifest,store.templates,"",chunks));
  const direct=await marchConfinementViolation(joined,[[441,200]],[]);
  assert.deepEqual([direct.kind,direct.origin,direct.to],["march-black-entrance",[440,201],[441,200]]);
  assert.deepEqual(await marchConfinementViolation(joined,[],[]),direct);
});
