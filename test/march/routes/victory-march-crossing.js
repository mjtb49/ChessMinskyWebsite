import assert from "node:assert/strict";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {preparePieceHistory} from "../../../src/chess/piece-origins.js";
import {coverCrossingRook} from "../../../src/march/routes/victory-march-crossing.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {chooseVictoryMarchRoute,usesForbiddenMarchPipe} from "../../../src/march/routes/victory-march-route.js";
import {marchMoveAllowed} from "../../../src/march/victory-march.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";

test("the diagonal crossing tracks the original rook before activation and ignores a replacement",async()=>{
  const store=new PositionStore({chunkSize:64,chunks:{},lines:[],markers:{}},[],"",{});
  const march={part:[0,0,100,200],ply:6100};
  const queen=[117,221],origin=[122,223],foot=[122,221];
  for(const file of [121,123]){
    const game=new SparseGame(store),target=[file,221];
    game.dynamic.set(queen.join(),"queensW");game.dynamic.set(target.join(),"rooksB");
    game.history=Array.from({length:6200},(_,i)=>({from:[i%2,0],to:[1-i%2,0],piece:"queensB",captured:null}));
    game.history[4095]={from:origin,to:foot,piece:"rooksB",captured:null};
    game.history[4096]={from:foot,to:target,piece:"rooksB",captured:null};
    const check=async()=>{
      const options={accept:async()=>true,isCurrent:()=>true},active={actors:[queen]};
      const expected=await coverCrossingRook(game,march,active,options);
      assert.deepEqual(await coverCrossingRook(game,march,active,{...options,lookup:preparePieceHistory(game.history)}),expected);
      return expected;
    };
    assert.deepEqual((await check()).move.to,target);
    game.history[4095]={from:[122,230],to:origin,piece:"queensW",captured:"rooksB"};
    assert.equal(await check(),null);
  }
});

test("an activated leaking crossing descends past the next closed crossing to the horizontal wall",async()=>{
  const data=name=>readFile(new URL("../../../src/data/"+name,import.meta.url),"utf8").then(JSON.parse);
  const [games,builder]=await Promise.all([data("victory-march-games.json").then(expandMarchGames),data("builder-pieces.json")]);
  const witness=games.games.find(g=>g.id==="critical-crossing"),setup=games.positions[witness.position];
  const {manifest,templates,chunks}=await createCustomPosition(setup.definition,"crossing-descent",builder);
  const store=new PositionStore(manifest,templates,"",chunks),game=new SparseGame(store);
  // Replay the physical Black deviation, critical pawn capture, release and
  // next Black waiting move. Subsequent expectations use geometry alone.
  const prefix=[...setup.mainline.slice(0,witness.prefix),...witness.moves.slice(0,witness.activationPly+1-witness.prefix)];
  for(const m of prefix)assert.ok((await game.move(m.from,m.to)).ok);
  const start=await victoryMarchState(game);
  assert.equal(templates[start.part[1]].source,"misc/pipe_l_leak.txt");
  // The neighbouring nonleaking crossing obstructs this apparent descent.
  const obstruction=await store.firstOccupiedOnSegment([159,-277],[159,-496],game.removed,game.dynamic);
  assert.deepEqual([obstruction.x,obstruction.y,obstruction.piece],[159,-279,"pawnsB"]);
  const waiting=[[100,19],[104,23]];
  const options={isCurrent:()=>true,accept:async move=>move.piece!=="queensW"||!await usesForbiddenMarchPipe(game,move.from,move.to)};
  const holes=[];
  for(let i=0;i<50;i++){
    const march=await victoryMarchState(game);
    if(march.activations.length>1)break;
    const choice=await chooseVictoryMarchRoute(game,march,options);
    assert.ok(choice.ok,choice.reason);
    if(choice.stage==="open-wall")holes.push(choice.move.from);
    assert.ok((await game.move(choice.move.from,choice.move.to)).ok);
    const from=await game.pieceAt(...waiting[0])==="bishopsB"?0:1;
    assert.ok((await game.move(waiting[from],waiting[1-from])).ok);
  }
  assert.deepEqual(holes,[[168,-263]]);
  const {activations}=await victoryMarchState(game);
  assert.deepEqual(activations.map(({part})=>templates[part[1]].source),["misc/pipe_l_leak.txt","misc/inc_state_middle.txt"]);
});

test("the mirrored crossing beside the outer register file descends to the bottom corner and departs outside",async()=>{
  const base=new URL("../../../src/data/positions/small-inc/",import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",base),"utf8"));
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
  const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async ([key,meta])=>
    [key,JSON.parse(await readFile(new URL(meta.file,base),"utf8"))])));
  const originalState=manifest.markers.whiteQueenStart;
  const world=([x,y])=>[x-11,y-894],entry=world([7,28]);
  // Conditional state-queen arrival at the critical threat. All crossing
  // and adjoining machine pieces, register queens and the corner are the
  // shipped position. Every ply below uses the normal legality checks.
  manifest.markers.whiteQueenStart=entry;
  const game=new SparseGame(new PositionStore(manifest,templates,"",chunks));
  game.removed.add(originalState.join());game.dynamic.set(entry.join(),"queensW");
  const bishop=[[16,40],[12,36]];
  async function waitOutside() {
    const i=await game.pieceAt(...bishop[0])==="bishopsB"?0:1;
    const moved=await game.move(bishop[i],bishop[1-i]);
    assert.ok(moved.ok,moved.message);
  }
  for(const [from,to] of [[[7,28],[8,28]],[[8,28],[7,27]],[[8,27],[8,28]],[[9,26],[8,27]]]) {
    const result=await game.move(world(from),world(to));assert.ok(result.ok,result.message);
    await waitOutside();
  }
  const rules=await new WhiteStrategy(game.store).worldInvariants();
  let exterior=false;
  for(let n=0;n<80&&!exterior;n++){
    const march=await victoryMarchState(game);
    const choice=await chooseVictoryMarchRoute(game,march,{accept:(move,options)=>
      marchMoveAllowed(game,move,march,{...options,invariants:rules})});
    assert.ok(choice.ok,choice.reason);
    const moved=await game.move(choice.move.from,choice.move.to);assert.ok(moved.ok,moved.message);
    await waitOutside();
    exterior=choice.stage==="exterior";
  }
  const result=await victoryMarchState(game);
  assert.deepEqual(result.activations.map(a=>templates[a.part[1]].source),["misc/pipe_r_leak.txt","misc/wall_bottom_left_corner.txt"]);
  assert.deepEqual(result.part.slice(2,4),[-44,-1020]);
  assert.ok(exterior,"a queen from the activated corner can lead the pair around the exterior");
});
