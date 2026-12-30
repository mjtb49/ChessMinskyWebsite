import assert from "node:assert/strict";
import test from "node:test";

import { SparseGame, historicalOccupancyFollows, readHistoricalPosition, copyHistoricalMovePosition, matchesHistoricalMovePosition,
  lockPlaybackMove, privatePlaybackMove, refreshPrivatePlaybackMoves } from "../../src/chess/game.js";
import { PositionStore } from "../../src/chess/position-store.js";
import { clockPawnTarget, gameClockPawnTarget } from "../../src/chess/clock-pawn.js";
import { findBlackKingCapture } from "../../src/chess/king-squares.js";

test("long compact games retain independent Undo boards across checkpoints, edits and forks",()=>{
  const game=new SparseGame({manifest:{}});
  game.compactUndo=true;
  const expected=new Map();
  for(let i=0;i<1300;i++){
    if([255,256,257,767,768,769,1279,1280,1281,1299].includes(i))expected.set(i,game.snapshot());
    assert.ok(game.recordedMove([i,0],[i,i%2?-1:1],i%2?"pawnsB":"pawnsW").ok);
    lockPlaybackMove(game.history[i]);
  }
  const saved=game.history[768].before;
  assert.deepEqual(saved,expected.get(768));
  const old=game.dynamic;
  for(let i=1299;i>=255;i--){
    assert.equal(game.undo(),true);
    if(expected.has(i))assert.deepEqual(game.snapshot(),expected.get(i));
    if(i===768){
      saved.dynamic.clear();
      saved.removed.clear();
      assert.deepEqual(game.snapshot(),expected.get(i));
    }
  }
  const previous=game.history.at(-1),version=game.positionVersion;
  old.clear();
  assert.equal(game.positionVersion,version);
  game.dynamic.set("300,1","knightsB");
  const branch=game.snapshot();
  assert.ok(game.recordedMove([300,1],[301,3],"knightsB").ok);
  assert.equal(historicalOccupancyFollows(previous,game.history.at(-1)),false);
  assert.ok(game.undo());
  assert.deepEqual(game.snapshot(),branch);
});

test("opening an Undo board invalidates its slot on every sharing branch, even after the slot log wraps",()=>{
  const game=new SparseGame({manifest:{}});
  game.compactUndo=true;
  for(let i=0;i<320;i++){
    assert.ok(game.recordedMove([i,0],[i,i%2?-1:1],i%2?"pawnsB":"pawnsW").ok);
    lockPlaybackMove(game.history[i]);
  }
  const fixed=game.history.map(privatePlaybackMove),branch=fixed.slice();
  assert.ok(fixed.every(Boolean));
  assert.equal(privatePlaybackMove(fixed[7],8),null);
  const version=refreshPrivatePlaybackMoves(fixed);
  game.history[7].before.removed.add("4,5");
  let visits=0;
  const next=refreshPrivatePlaybackMoves(new Proxy(fixed,{get(array,key){visits++;return array[key];}}),version);
  assert.ok(visits<10);
  assert.equal(fixed[7],null);
  assert.equal(fixed[8],game.history[8]);
  for(const move of game.history.slice(9))void move.before;
  refreshPrivatePlaybackMoves(fixed,next);
  refreshPrivatePlaybackMoves(branch,version);
  assert.equal(branch[7],null);
  assert.equal(branch[8],game.history[8]);
  assert.equal(branch[9],null);
  assert.deepEqual(fixed,branch);
});

test("enclosed rays avoid remote sparse work and an opened ray still includes exterior pieces",async()=>{
  const store=new PositionStore({bounds:{minX:-10,maxX:10,minY:-10,maxY:10},chunkSize:128,
    maxComponentWidth:1,maxComponentHeight:1,chunks:{},lines:[]},[],"");
  const game=new SparseGame(store);
  const dirs=[[1,0],[0,-1],[-1,0],[0,1],[1,1],[1,-1],[-1,1],[-1,-1]];
  game.dynamic.set("0,0","queensW");
  for(const [x,y] of dirs)game.dynamic.set([x*4,y*4].join(),"pawnsB");
  for(let i=100;i<500;i++)game.dynamic.set(i+",500","bishopsB");
  game.dynamic.set("900,0","queensB");
  game.dynamic.set("-710,-710","rooksB");
  const read=store.coordinatesOf.bind(store);
  let visits=0;
  store.coordinatesOf=key=>{if(key.endsWith(",500"))visits++;return read(key);};
  const rays=()=>game.slidingRayLimits([0,0],"queensW");
  assert.ok((await rays()).every(v=>v.capture&&v.distance===4));
  assert.equal(visits,0);
  const before=game.snapshot();
  game.applySparseMove([4,0],[4,-1],"pawnsB",null);
  const east=(await rays()).find(v=>v.dx===1&&v.dy===0);
  assert.equal(east.distance,900);
  assert.ok(east.capture);
  assert.equal(visits,0,"An opened file must not visit pieces on unrelated files");
  game.applySparseMove([-4,-4],[-4,-5],"pawnsB",null);
  const diagonal=(await rays()).find(v=>v.dx===-1&&v.dy===-1);
  assert.equal(diagonal.distance,710,"An earlier ray's narrow bounds cannot clip a different direction");
  assert.ok(diagonal.capture);
  assert.equal(visits,0);
  game.restore(before);
  assert.ok((await rays()).every(v=>v.capture&&v.distance===4));
});

test("long Undo histories preserve ordered sparse edits, independent snapshots and branches", () => {
  const game=gameWith([],{}), expected=[];
  // Use different pawns so the changed board grows even on a short run.
  for(let i=0;i<320;i++) {
    if(i===186) {
      game.removed.delete("0,0");
      game.removed.add("0,0");
      game.dynamic.delete("0,1");
      game.dynamic.set("0,1","knightsW");
      game.dynamic.set("2000,2","queensB");
    }
    expected.push(game.snapshot());
    const piece=i%2?"pawnsB":"pawnsW",from=[i,0],to=[i,i%2?-1:1];
    assert.ok(game.recordedMove(from,to,piece).ok);
  }
  for(const ply of [319,257,185,187,128,255,318]){
    const before=game.history[ply].before;
    assert.deepEqual([...before.removed],[...expected[ply].removed]);
    assert.deepEqual([...before.dynamic],[...expected[ply].dynamic]);
    assert.deepEqual(structuredClone(before),expected[ply]);
  }
  const [earlier,later]=game.history.slice(220,222);
  assert.ok(historicalOccupancyFollows(earlier,later));
  assert.deepEqual(readHistoricalPosition(earlier),expected[220]);
  assert.ok(historicalOccupancyFollows(earlier,later));
  earlier.to[0]++;
  assert.ok(!historicalOccupancyFollows(earlier,later));
  earlier.to[0]--;
  assert.ok(!historicalOccupancyFollows(game.history[184],game.history[186]));
  earlier.before.dynamic.set("edited","queensB");
  assert.ok(!historicalOccupancyFollows(earlier,later));
  assert.equal(readHistoricalPosition(earlier).dynamic.get("edited"),"queensB");
  assert.deepEqual(structuredClone(Object.freeze(game.history[222].before)),expected[222]);
  const changed=game.history[290].before;
  changed.dynamic.set("copied","queensW");
  assert.ok(!game.history[291].before.dynamic.has("copied"));
  const detached=game.history.slice();
  for(let i=319;i>=300;i--) {
    assert.ok(game.undo());
    assert.deepEqual(game.snapshot(),expected[i]);
  }
  game.restore(expected[139]);
  assert.ok(game.recordedMove([777,0],[777,-1],"pawnsB").ok);
  assert.deepEqual(game.history.at(-1).before,expected[139]);
  game.reset();
  assert.deepEqual(detached[290].before.dynamic.get("copied"),"queensW");
  assert.deepEqual(structuredClone(detached[296].before),expected[296]);
});

test("compact Undo detects same-size writes, reordered keys and replaced maps between moves",()=>{
  const game=gameWith([],{}),expected=[];
  game.compactUndo=true;
  for(let i=0;i<320;i++){
    game.removed.add(i+",8");
    game.dynamic.set(i+",9","pawnsB");
  }
  function push(){
    const i=expected.length;
    expected.push(game.snapshot());
    assert.ok(game.recordedMove([i,0],[i,i%2?-1:1],i%2?"pawnsB":"pawnsW").ok);
  }
  push();
  push();
  assert.ok(historicalOccupancyFollows(...game.history));
  for(const edit of [
    ()=>game.dynamic.set("10,9","bishopsB"),
    ()=>{game.removed.delete("3,8");game.removed.add("3,8");},
    ()=>{game.dynamic.delete("4,9");game.dynamic.set("4,9","pawnsB");},
    ()=>game.applySparseMove([12,9],[12,8],"pawnsB",null),
    ()=>{const keys=[...game.removed].reverse();game.removed.clear();for(const key of keys)game.removed.add(key);},
    ()=>{game.dynamic=new Map(game.dynamic);game.dynamic.set("10,9","knightsB");},
    ()=>game.dynamic.set("10,9","queensB"),
    ()=>{game.removed=new Set(game.removed);game.removed.delete("5,8");},
  ]){
    edit();push();
    assert.equal(historicalOccupancyFollows(...game.history.slice(-2)),false);
  }
  for(let i=expected.length-1;i>=0;i--){
    assert.ok(game.undo());
    const board=game.snapshot();
    assert.deepEqual(board,expected[i]);
    assert.deepEqual([...board.removed],[...expected[i].removed]);
    assert.deepEqual([...board.dynamic],[...expected[i].dynamic]);
  }
});

test("adopted Undo positions observe public reads, replacements, redefinitions and frozen moves",()=>{
  const game=gameWith([],{}),snapshots=[];
  for(let i=0;i<206;i++){
    if(i>=200)snapshots.push(game.snapshot());
    assert.ok(game.recordedMove([i,0],[i,i%2?-1:1],i%2?"pawnsB":"pawnsW").ok);
  }
  const moves=game.history.slice(200),copies=moves.map(copyHistoricalMovePosition);
  moves.forEach((move,i)=>assert.ok(matchesHistoricalMovePosition(copies[i],move)));
  const [unread,exposed,clock,frozen,sealed,replaced]=moves;
  const edited=structuredClone(snapshots[0]);edited.removed.add("outside");
  Object.defineProperty(unread,"before",{value:edited,configurable:true});
  assert.equal(matchesHistoricalMovePosition(copies[0],unread),false);
  const retained=exposed.before;
  Object.defineProperty(retained,"dynamic",{value:new Map([["outside","queensB"]]),configurable:true});
  assert.equal(matchesHistoricalMovePosition(copies[1],exposed),false);
  clock.before.halfmoves++;
  assert.equal(matchesHistoricalMovePosition(copies[2],clock),false);
  Object.freeze(frozen);
  assert.deepEqual(structuredClone(frozen).before,snapshots[3]);
  assert.ok(matchesHistoricalMovePosition(copies[3],frozen));
  assert.throws(()=>{frozen.before=edited;},TypeError);
  Object.seal(sealed);sealed.before=edited;
  assert.equal(sealed.before,edited);
  assert.equal(matchesHistoricalMovePosition(copies[4],sealed),false);
  replaced.before=structuredClone(snapshots[5]);
  assert.ok(matchesHistoricalMovePosition(copies[5],replaced));
  delete replaced.before;
  assert.equal(matchesHistoricalMovePosition(copies[5],replaced),false);
});

test("the clock pawn follows the physical branch across a checkpoint, capture, Undo and Reset", async () => {
  const game = gameWith([["4,1","pawnsW"], ["0,5","rooksW"], ["8,5","rooksB"],
    ["7,5","bishopsB"], ["15,30","pawnsB"]], {fiftyMoveRule:true});
  const manifest = game.store.manifest;
  manifest.markers = {clockPawnStart:[4,1]};
  let blackY = 5;
  const play = async (from,to) => {
    const result = await game.move(from,to);
    assert.ok(result.ok,result.message);
    assert.deepEqual(gameClockPawnTarget(game),clockPawnTarget(manifest,game.history));
  };
  for (let turn=0; turn<63; turn++) {
    await play([0,5+turn%2],[0,6-turn%2]);
    if (turn===31) {
      await play([15,30],[15,29]);
    } else {
      await play([8,blackY],[8,11-blackY]);
      blackY=11-blackY;
    }
  }
  await play([4,1],[4,2]);
  await play([7,5],[4,2]);
  assert.equal(game.history.length,128);
  const captured = gameClockPawnTarget(game);
  assert.deepEqual(captured,{position:[4,2],captured:true});
  assert.deepEqual(gameClockPawnTarget(game,127),{position:[4,2],captured:false});
  assert.deepEqual(gameClockPawnTarget(game,126),{position:[4,1],captured:false});
  captured.position[0]=100;
  assert.ok(game.undo());
  await play([7,5],[6,4]);
  assert.deepEqual(gameClockPawnTarget(game),{position:[4,2],captured:false});
  manifest.markers.clockPawnStart=[15,30];
  assert.equal(gameClockPawnTarget(game),null);
  manifest.markers.clockPawnStart=[4,1];
  assert.deepEqual(gameClockPawnTarget(game),{position:[4,2],captured:false});
  game.reset();
  assert.deepEqual(gameClockPawnTarget(game),{position:[4,1],captured:false});
});

function gameWith(entries, { fiftyMoveRule = false } = {}) {
  const pieces = new Map(entries);
  const kings = { white: [], black: [] };
  for (const [key, piece] of entries) {
    if (piece === "kingsW") kings.white.push(key.split(",").map(Number));
    if (piece === "kingsB") kings.black.push(key.split(",").map(Number));
  }
  return new SparseGame({
    manifest: {
      bounds: { minX: -20, maxX: 20, minY: -20, maxY: 20 },
      kings,
      fiftyMoveRule,
    },
    staticPieceAt: async (x, y) => pieces.get(`${x},${y}`) ?? null,
  });
}

test("king searches skip unrelated edits and retain king order through replacements and forks",async()=>{
  const game=gameWith([["1,2","knightsB"],["11,2","knightsB"]]);
  game.turn="B";
  for(let i=0;i<2000;i++)game.dynamic.set(i+",1000","pawnsB");
  const target=async board=>(await findBlackKingCapture(board))?.to;
  game.dynamic.set("0,0","pawnsB");
  game.dynamic.set("10,0","kingsW");
  assert.deepEqual(await target(game),[10,0]);
  game.dynamic.set("3,1000","bishopsB");
  game.dynamic[Symbol.iterator]=()=>assert.fail("rescanned the entire board for a king");
  assert.deepEqual(await target(game),[10,0]);
  delete game.dynamic[Symbol.iterator];
  game.dynamic.set("0,0","kingsW"); // Replacing an occupant retains its earlier map order.
  assert.deepEqual(await target(game),[0,0]);
  const branch=new SparseGame(game.store);
  branch.restore(game);
  branch.dynamic.delete("0,0");
  assert.deepEqual(await target(branch),[10,0]);
  branch.dynamic.set("10,0","pawnsW");
  assert.equal(await target(branch),undefined);
  assert.deepEqual(await target(game),[0,0]);
  game.dynamic.clear();
  assert.equal(await target(game),undefined);
});

async function playKnightClock(game, count) {
  const positions = { W: [0, 0], B: [10, 10] };
  for (let index = 0; index < count; index += 1) {
    const color = game.turn;
    const from = positions[color];
    const to = from[0] % 2 === 0 ? [from[0] + 1, from[1] + 2] : [from[0] - 1, from[1] - 2];
    const result = await game.move(from, to);
    assert.equal(result.ok, true);
    positions[color] = to;
  }
  return positions;
}

test("recorded playback still enforces single-square pawns, exact coordinates, turn, and game termination",async()=>{
  const game=gameWith([["0,0","pawnsW"],["1,1","queensW"],["10,0","kingsB"]]);
  const before=game.snapshot();
  assert.equal(game.recordedMove([0,0],[0,2],"pawnsW").ok,false);
  assert.equal(game.recordedMove([0,0],[0,1.5],"pawnsW").ok,false);
  assert.equal(game.recordedMove([10,0],[10,1],"kingsB").ok,false);
  assert.deepEqual(game.snapshot(),before);
  assert.equal(game.recordedMove([0,0],[0,1],"pawnsW").ok,true);
  assert.equal(game.halfmoves,0);
  assert.equal(game.recordedMove([10,0],[10,1],"kingsB").ok,true);
  assert.equal(game.recordedMove([1,1],[10,1],"queensW","kingsB").ok,true);
  assert.equal(game.outcome.reason,"king-capture");
  assert.equal(game.recordedMove([0,0],[1,0],"queensB").ok,false);
  while(game.history.length)game.undo();assert.deepEqual(game.snapshot(),before);
});

test("trusted playback preserves the optional 50-move draw counter",()=>{
  for(const fiftyMoveRule of [false,true]){
    const game=gameWith([],{fiftyMoveRule});game.halfmoves=99;
    assert.equal(game.recordedMove([0,0],[0,1],"queensW").ok,true);
    assert.equal(game.outcome?.reason ?? null,fiftyMoveRule?"fifty-move":null);
    game.undo();assert.equal(game.halfmoves,99);assert.equal(game.outcome,null);
  }
});

test("both colors of pawn advance only one square, including on their first move", async () => {
  const game = gameWith([["0,0", "pawnsW"], ["8,8", "pawnsB"]]);
  assert.equal((await game.move([0, 0], [0, 2])).ok, false);
  assert.equal(game.history.length, 0);
  assert.equal((await game.move([0, 0], [0, 1])).ok, true);
  assert.equal((await game.move([8, 8], [8, 6])).ok, false);
  assert.equal((await game.move([8, 8], [8, 7])).ok, true);
  assert.equal((await game.move([0, 1], [0, 3])).ok, false);
  assert.equal((await game.move([0, 1], [0, 2])).ok, true);
});

test("cancelling an automatic reply while legality loads leaves the board and history intact",async()=>{
  const game=gameWith([["0,0","queensW"],["0,3","queensB"]]);
  const before=game.snapshot();let active=true,release;
  game.store.firstOccupiedOnSegment=()=>new Promise(resolve=>{release=resolve;});
  const pending=game.move([0,0],[0,3],{isCurrent:()=>active});
  while(!release)await new Promise(resolve=>setImmediate(resolve));
  active=false;release(null);
  const result=await pending;
  assert.equal(result.ok,false);assert.equal(result.cancelled,true);
  assert.deepEqual(game.snapshot(),before);assert.equal(game.history.length,0);
});

test("pawn highlighting excludes double steps and retains diagonal captures", async () => {
  const game = gameWith([["0,0", "pawnsW"], ["1,1", "pawnsB"], ["8,8", "pawnsB"], ["7,7", "pawnsW"]]);
  const bounds = game.store.manifest.bounds;
  for (const [from, expected] of [[[0, 0], ["0,1", "1,1"]], [[8, 8], ["7,7", "8,7"]]]) {
    const moves = await game.legalMovesInBounds(from, bounds, { analysis: true });
    assert.deepEqual(moves.map(({ x, y }) => `${x},${y}`).sort(), expected);
    assert.equal(moves.find((move) => move.x !== from[0]).capture, true);
  }
  assert.equal((await game.move([0, 0], [1, 1])).ok, true);
  assert.equal((await game.move([8, 8], [7, 7])).ok, true);
});

test("a sliding piece cannot pass through an occupied square", async () => {
  const game = gameWith([["0,0", "rooksW"], ["0,2", "pawnsB"]]);
  assert.equal((await game.move([0, 0], [0, 3])).ok, false);
  const capture = await game.move([0, 0], [0, 2]);
  assert.equal(capture.ok, true);
  assert.equal(capture.message, "Piece captured.");
  assert.equal(await game.pieceAt(0, 2), "rooksW");
});

test("applying a hypothetical blocker move invalidates its previously open ray",async()=>{
  const template={width:5,height:2,pieces:[[0,0,"rooksW"],[4,1,"kingsB"]]};
  const manifest={bounds:{minX:0,minY:0,maxX:4,maxY:1},chunkSize:16,
    maxComponentWidth:5,maxComponentHeight:2,chunks:{"0,0":{}},lines:[]};
  const game=new SparseGame(new PositionStore(manifest,[template],"",{"0,0":[[0,0,0,0]]}));
  const east=async()=>(await game.slidingRayLimits([0,0],"rooksW")).find(ray=>ray.dx===1&&ray.dy===0);
  assert.equal((await east()).infinite,true);
  game.applySparseMove([4,1],[4,0],"kingsB",null);
  assert.equal(await game.validatePattern("rooksW",[0,0],[5,0],null),false);
  assert.equal((await east()).distance,4);
  assert.equal(game.history.length,0);
});

test("distant slider highlights enumerate exact visible squares across both integer limits",async()=>{
  const max=Number.MAX_SAFE_INTEGER;
  for(const sign of [1,-1]) {
    const from=[sign*(max-10),sign*(max-5)];
    const points=Array.from({length:5},(_,i)=>[sign*(-max+i),sign*(-max+5+i)]);
    const bounds={minX:Math.min(...points.map(p=>p[0])),maxX:Math.max(...points.map(p=>p[0])),
      minY:Math.min(...points.map(p=>p[1])),maxY:Math.max(...points.map(p=>p[1]))};
    if(sign>0)bounds.minX-=32;else bounds.maxX+=32;
    let reads=0;
    const game=new SparseGame({manifest:{bounds},staticPieceAt:async(x,y)=>{
      assert.ok(++reads<=8,"A finite viewport must finish scanning the ray");
      return x===from[0]&&y===from[1] ? "bishopsW" : null;
    },firstOccupiedOnSegment:async(_from,to)=>{
      assert.deepEqual(to,points.at(-1),"Check the unseen prefix up to the nearest visible square");return null;
    }});
    const moves=await game.legalMovesInBounds(from,bounds);
    assert.deepEqual(moves,points.reverse().map(([x,y])=>({x,y,capture:false})));
  }
});

test("remote sliders use exact landing and blocker squares before and after caching the ray", async () => {
  const limit = Number.MAX_SAFE_INTEGER;
  const store = new PositionStore({bounds:{minX:-8,minY:-8,maxX:8,maxY:8},
    chunks:{},lines:[],chunkSize:16,maxComponentWidth:1,maxComponentHeight:1}, [], "");
  for (const [dx,dy] of [[1,0],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
    const game = new SparseGame(store), from = [-dx * limit,-dy * limit];
    const beyond = [dx * (limit-2),dy * (limit-2)], blocker = [dx * (limit-3),dy * (limit-3)];
    game.dynamic.set(from.join(), "queensW");
    game.dynamic.set(blocker.join(), "kingsB");
    if (dx && dy) {
      assert.equal((await game.move(from,[beyond[0],beyond[1]-dy])).ok, false, "One square off the diagonal");
    }
    assert.equal((await game.move(from,beyond)).ok, false, "A fresh segment stops at the king");
    const ray = (await game.slidingRayLimits(from,"queensW")).find(r => r.dx===dx && r.dy===dy);
    assert.deepEqual(ray.blockerSquare, blocker);
    assert.ok(ray.capture);
    assert.equal((await game.move(from,beyond)).ok, false, "A cached segment stops at the same square");
    assert.equal((await game.move(from,blocker)).win, true);
    assert.ok(game.undo());
    assert.equal(await game.pieceAt(...blocker), "kingsB");
  }
});

test("offscreen sliding pieces retain visible destinations and respect unseen blockers",async()=>{
  const bounds={minX:5,maxX:8,minY:-2,maxY:2};
  for(const piece of ["queensW","rooksW"]) {
    const game=gameWith([["0,0",piece],["7,0","pawnsB"]]);
    assert.deepEqual(await game.legalMovesInBounds([0,0],bounds),[
      {x:5,y:0,capture:false},{x:6,y:0,capture:false},{x:7,y:0,capture:true}]);
    game.dynamic.set("3,0","pawnsB");
    assert.deepEqual(await game.legalMovesInBounds([0,0],bounds),[],"An unseen occupied square blocks the whole visible ray");
  }
  const bishop=gameWith([["10,10","bishopsW"],["6,6","pawnsW"]]);
  assert.deepEqual(await bishop.legalMovesInBounds([10,10],{minX:4,maxX:8,minY:4,maxY:8}),
    [{x:8,y:8,capture:false},{x:7,y:7,capture:false}]);
});

test("a far offscreen ray uses a sparse prefix query instead of scanning the distance",async()=>{
  const game=gameWith([["-1000000000,0","queensW"]]);let prefixQueries=0,lookups=0;
  game.store.firstOccupiedOnSegment=async(from,to)=>{prefixQueries++;assert.deepEqual(to,[5,0]);return null;};
  const original=game.store.staticPieceAt;
  game.store.staticPieceAt=async(...point)=>{lookups++;return original(...point);};
  assert.equal((await game.legalMovesInBounds([-1000000000,0],{minX:5,maxX:8,minY:-1,maxY:1})).length,4);
  assert.equal(prefixQueries,1);assert.ok(lookups<10);
});

test("truncated visible geometry never invents legal moves through omitted blockers",async()=>{
  const game=gameWith([["0,0","rooksW"],["2,0","pawnsB"]]);
  game.store.visiblePieces=()=>({pieces:[[0,0,"rooksW"]],truncated:true});
  const moves=await game.legalMovesInBounds([0,0],{minX:0,maxX:4,minY:0,maxY:0});
  assert.deepEqual(moves,[{x:1,y:0,capture:false},{x:2,y:0,capture:true}]);
});

test("undo restores the sparse base-position overrides", async () => {
  const game = gameWith([["1,1", "knightsW"]]);
  assert.equal((await game.move([1, 1], [2, 3])).ok, true);
  assert.equal(await game.pieceAt(1, 1), null);
  assert.equal(game.undo(), true);
  assert.equal(await game.pieceAt(1, 1), "knightsW");
  assert.equal(await game.pieceAt(2, 3), null);
});

test("restoring a snapshot keeps its sparse state independent of later moves and resets",async()=>{
  const game=gameWith([["0,0","knightsW"],["10,10","knightsB"]]);
  assert.equal((await game.move([0,0],[1,2])).ok,true);
  const saved=game.snapshot(),expected=structuredClone(saved);
  game.restore(saved);
  assert.equal((await game.move([10,10],[11,12])).ok,true);
  assert.deepEqual(saved,expected,"A later move must not edit the restored snapshot's maps");
  game.restore(saved);game.reset();
  assert.deepEqual(saved,expected,"Reset must not clear the restored snapshot's maps");
  game.restore(saved);
  assert.equal(await game.pieceAt(0,0),null);
  assert.equal(await game.pieceAt(1,2),"knightsW");
  assert.equal(await game.pieceAt(10,10),"knightsB");
});

test("restoring blockers invalidates cached sliding legality",async()=>{
  const game=gameWith([["0,0","rooksW"],["2,0","rooksB"]]);
  game.store.firstOccupiedOnSegment=async(from,to,removed,dynamic)=>{
    const direction=to.map((value,i)=>Math.sign(value-from[i]));
    const distance=Math.max(...to.map((value,i)=>Math.abs(value-from[i])));
    for(let step=1;step<distance;step++) {
      const x=from[0]+direction[0]*step,y=from[1]+direction[1]*step,key=`${x},${y}`;
      const piece=dynamic.has(key)?dynamic.get(key):removed.has(key)?null:await game.store.staticPieceAt(x,y);
      if(piece)return {x,y,piece,distance:step};
    }
    return null;
  };
  const blocked=game.snapshot();
  game.turn="B";
  assert.equal((await game.move([2,0],[2,1])).ok,true);
  await game.slidingRayLimits([0,0],"rooksW");
  assert.equal(await game.validatePattern("rooksW",[0,0],[3,0],null),true);
  game.restore(blocked);
  const before=game.snapshot();
  assert.equal((await game.move([0,0],[3,0])).ok,false,"The restored blocker must prevent a rook from jumping through it");
  assert.deepEqual(game.snapshot(),before);
});

test("concurrent move validation cannot commit twice from the same position",async()=>{
  let release;
  const wait=new Promise(resolve=>release=resolve);
  const game=gameWith([["0,0","rooksW"]]);
  game.store.firstOccupiedOnSegment=async()=>{await wait;return null;};
  const first=game.move([0,0],[1,0]),second=game.move([0,0],[2,0]);
  release();
  const results=await Promise.all([first,second]);
  assert.equal(results.filter(result=>result.ok).length,1,"Only one move may commit from a validated position");
  assert.equal(game.history.length,1);
  assert.equal(game.dynamic.size,1,"A racing move must not duplicate the moving piece");
  assert.equal(game.turn,"B");
});

test("manual moves require exact integer squares and own their recorded coordinates",async()=>{
  const game=gameWith([["0,0","rooksW"]]),before=game.snapshot();
  for(const to of [[1.5,0],[NaN,0],[Infinity,0],[Number.MAX_SAFE_INTEGER+1,0],[1,0,0],null]) {
    assert.equal((await game.move([0,0],to)).ok,false);
    assert.deepEqual(game.snapshot(),before);
  }
  const from=[0,0],to=[1,0];
  assert.equal((await game.move(from,to)).ok,true);
  from[0]=10;to[0]=11;
  assert.deepEqual(game.history[0].from,[0,0]);
  assert.deepEqual(game.history[0].to,[1,0]);
  assert.equal(await game.pieceAt(1,0),"rooksW");
});

test("a board restore cancels an in-flight manual move before it commits",async()=>{
  let release,started;
  const wait=new Promise(resolve=>release=resolve),checking=new Promise(resolve=>started=resolve);
  const game=gameWith([["0,0","rooksW"]]),before=game.snapshot();
  game.store.firstOccupiedOnSegment=async()=>{started();await wait;return null;};
  const pending=game.move([0,0],[2,0]);
  await checking;
  game.restore(before);release();
  assert.equal((await pending).ok,false);
  assert.deepEqual(game.snapshot(),before);
  assert.equal(game.history.length,0);
});

test("legal move highlighting stops sliding rays at the first blocker", async () => {
  const game = gameWith([["0,0", "queensW"], ["0,2", "pawnsB"], ["2,0", "pawnsW"]]);
  const moves = await game.legalMovesInBounds([0, 0], { minX: -3, maxX: 3, minY: -3, maxY: 3 });
  const bySquare = new Map(moves.map((move) => [`${move.x},${move.y}`, move]));
  assert.equal(bySquare.has("0,1"), true);
  assert.equal(bySquare.get("0,2").capture, true);
  assert.equal(bySquare.has("0,3"), false);
  assert.equal(bySquare.has("1,0"), true);
  assert.equal(bySquare.has("2,0"), false);
});

test("analysis highlighting can inspect the side that is not on move", async () => {
  const game = gameWith([["0,0", "rooksB"]]);
  assert.equal((await game.legalMovesInBounds([0, 0], { minX: -1, maxX: 1, minY: -1, maxY: 1 })).length, 0);
  assert.equal((await game.legalMovesInBounds(
    [0, 0], { minX: -1, maxX: 1, minY: -1, maxY: 1 }, { analysis: true },
  )).length, 4);
});

test("capturing the opposing king wins and undo restores play", async () => {
  const game = gameWith([["0,0", "rooksW"], ["0,3", "kingsB"]]);
  const result = await game.move([0, 0], [0, 3]);
  assert.deepEqual(game.outcome, { result: "win", winner: "W", reason: "king-capture" });
  assert.equal(result.ok, true);
  assert.equal(result.win, true);
  assert.equal(result.gameOver, true);
  assert.equal(result.message, "White wins by king capture.");
  assert.equal((await game.move([0, 3], [0, 2])).ok, false);
  assert.equal(game.undo(), true);
  assert.equal(game.outcome, null);
  assert.equal(await game.pieceAt(0, 3), "kingsB");
});

test("capture-the-king play permits moving into check", async () => {
  const game = gameWith([["0,0", "kingsW"], ["0,4", "rooksB"]]);
  const result = await game.move([0, 0], [0, 1]);
  assert.equal(result.ok, true);
  assert.equal(await game.pieceAt(0, 1), "kingsW");
});

test("resolved sliding rays are reused for long move validation", async () => {
  let segmentQueries = 0;
  const game = new SparseGame({
    manifest: { bounds: { minX: -1000, maxX: 1000, minY: -1000, maxY: 1000 }, kings: { white: [], black: [] } },
    staticPieceAt: async (x, y) => x === 0 && y === 0 ? "rooksW" : null,
    firstOccupiedOnSegment: async () => { segmentQueries += 1; return null; },
  });
  await game.slidingRayLimits([0, 0], "rooksW");
  assert.equal(segmentQueries, 4);
  assert.equal(await game.validatePattern("rooksW", [0, 0], [900, 0], null), true);
  assert.equal(segmentQueries, 4);
});

test("ray caches survive unrelated moves but invalidate inserted, removed, and moved blockers",async()=>{
  const game=gameWith([["0,0","queensW"],["10,0","rooksB"],["15,0","rooksB"],["2,3","bishopsB"],["0,5","rooksB"]]);
  let queries=0;
  game.store.firstOccupiedOnSegment=async(from,to,removed,dynamic)=>{
    queries++;
    const pieces=new Map([["0,0","queensW"],["10,0","rooksB"],["15,0","rooksB"],["2,3","bishopsB"],["0,5","rooksB"]]);
    for(const key of removed)pieces.delete(key);
    for(const [key,piece] of dynamic)pieces.set(key,piece);
    const direction=to.map((n,i)=>Math.sign(n-from[i])),extent=Math.max(...to.map((n,i)=>Math.abs(n-from[i])));
    let nearest=null;
    for(const [key,piece] of pieces) {
      const [x,y]=key.split(",").map(Number),dx=x-from[0],dy=y-from[1];
      const distance=direction[0]?dx*direction[0]:dy*direction[1];
      if(distance>0&&distance<extent&&dx===distance*direction[0]&&dy===distance*direction[1]
        &&(!nearest||distance<nearest.distance))nearest={x,y,piece,distance};
    }
    return nearest;
  };
  await game.slidingRayLimits([0,0],"queensW");assert.equal(queries,8);
  const check=async(from,to,piece,expected)=>{
    game.turn=piece.at(-1);
    assert.equal(game.recordedMove(from,to,piece).ok,true);
    const before=queries,cached=await game.slidingRayLimits([0,0],"queensW");
    assert.equal(queries-before,expected);
    const cache=game.rayCache;game.rayCache=new Map();
    const fresh=await game.slidingRayLimits([0,0],"queensW");game.rayCache=cache;
    assert.deepEqual(cached,fresh,"Cached attacks must exactly match fresh occupancy queries");
  };
  await check([2,3],[3,4],"bishopsB",0);
  await check([15,0],[16,0],"rooksB",0); // Behind the first east blocker.
  await check([10,0],[9,0],"rooksB",1);
  await check([3,4],[3,3],"bishopsB",1);
  await check([0,5],[1,5],"rooksB",1);
  assert.equal(game.undo(),true);assert.equal(game.rayCache.size,0);
});

test("direct edits cannot leave a slider using the old blocker or an old empty ray",async()=>{
  const store=new PositionStore({bounds:{minX:-10,maxX:10,minY:-10,maxY:10},chunkSize:128,
    maxComponentWidth:1,maxComponentHeight:1,chunks:{"0,0":{}},lines:[]},
    [{width:1,height:1,pieces:[[0,0,"pawnsB"]]}],"",{"0,0":[[0,0,4,0]]});
  const game=new SparseGame(store);
  const from=[0,0],to=[7,0];
  game.dynamic.set("0,0","rooksW");
  game.dynamic.set("3,1","pawnsB");
  const check=async (blocker,capture=false)=>{
    assert.equal(await game.validatePattern("rooksW",from,to,null),!blocker);
    const east=(await game.slidingRayLimits(from)).find(ray=>ray.dx===1);
    assert.deepEqual(east.blockerSquare,blocker);
    assert.equal(east.capture,capture);
  };
  await check([4,0],true);
  game.removed.add("4,0");
  await check(null);
  game.dynamic.delete("3,1");game.dynamic.set("3,0","pawnsB");
  assert.equal((await game.move(from,to)).ok,false);
  await check([3,0],true);
  game.dynamic.set("3,0","pawnsW");
  await check([3,0]);
  const prior=game.dynamic;
  game.dynamic=new Map([["0,0","rooksW"]]);
  await check(null);
  const version=game.positionVersion;
  prior.clear();
  assert.equal(game.positionVersion,version,"Detached collections no longer affect the board");
  game.removed.clear();
  await check([4,0],true);
  game.removed=new Set(["4,0"]);
  await check(null);
  game.removed.delete("4,0");
  await check([4,0],true);
});

test("a direct board edit invalidates pending moves and ray reads",async()=>{
  const game=gameWith([["0,0","rooksW"]]);
  let release,started;
  const wait=new Promise(resolve=>release=resolve),checking=new Promise(resolve=>started=resolve);
  game.store.firstOccupiedOnSegment=async()=>{started();await wait;return null;};
  const move=game.move([0,0],[6,0]);
  await checking;
  const rays=game.slidingRayLimits([0,0],"rooksW");
  game.dynamic.set("2,0","pawnsB");
  release();
  assert.equal((await move).ok,false);
  await rays;
  assert.equal(game.rayCache.size,0);
  assert.equal(game.history.length,0);
});

test("in-flight ray work is shared and cannot cache stale geometry after a move",async()=>{
  let release,queries=0;
  const wait=new Promise(resolve=>release=resolve),game=gameWith([["0,0","rooksW"],["2,3","bishopsB"]]);
  game.store.firstOccupiedOnSegment=async()=>{queries++;await wait;return null;};
  const first=game.slidingRayLimits([0,0],"rooksW"),second=game.slidingRayLimits([0,0],"rooksW");
  assert.equal(queries,4,"Concurrent refreshes share the same four queries");
  game.turn="B";assert.equal(game.recordedMove([2,3],[2,0],"bishopsB").ok,true);
  release();await Promise.all([first,second]);
  assert.equal(game.rayCache.size,0,"Results from an older board must not enter the new cache");
  await game.slidingRayLimits([0,0],"rooksW");assert.equal(queries,8);
});

test("bounded ray previews stop at blockers and never cache short empty rays as globally empty",async()=>{
  const game=gameWith([["0,0","queensW"],["100,0","rooksB"],["0,3","pawnsB"]]);
  game.store.manifest.bounds={minX:-200,maxX:200,minY:-200,maxY:200};
  const extents=[];
  game.store.firstOccupiedOnSegment=async(from,to)=>{
    const extent=Math.max(Math.abs(to[0]-from[0]),Math.abs(to[1]-from[1]));extents.push(extent);
    if(to[0]>0 && to[1]===0 && extent>100)return {x:100,y:0,piece:"rooksB",distance:100};
    if(to[1]>0 && to[0]===0 && extent>3)return {x:0,y:3,piece:"pawnsB",distance:3};
    return null;
  };
  const local=await game.slidingRayLimits([0,0],"queensW",{background:true,maxDistance:32});
  assert.ok(extents.every(extent=>extent===33));
  assert.equal(local.find(ray=>ray.dx===1 && ray.dy===0).distance,32);
  assert.equal(local.find(ray=>ray.dx===0 && ray.dy===1).distance,3);
  assert.equal(local.find(ray=>ray.dx===0 && ray.dy===1).capture,true);
  assert.ok(local.every(ray=>!ray.infinite));
  assert.equal(game.rayCache.size,1,"Only the actual nearest blocker is safe to cache globally");
  assert.equal(await game.validatePattern("queensW",[0,0],[150,0],null),false,
    "A short preview must not let manual moves jump a distant blocker");
  const full=await game.slidingRayLimits([0,0],"queensW");
  assert.equal(full.find(ray=>ray.dx===1 && ray.dy===0).distance,100);
  const again=await game.slidingRayLimits([0,0],"queensW",{background:true,maxDistance:32});
  const east=again.find(ray=>ray.dx===1 && ray.dy===0);
  assert.equal(east.distance,32);assert.equal(east.capture,false);
});

test("visual ray work is cancelled by moves without blocking them or changing legality queries",async()=>{
  for(const operation of ["recordedMove","move","undo","reset","restore"]) {
    let release,queries=0;
    const wait=new Promise(resolve=>release=resolve),game=gameWith([["0,0","rooksW"],["2,3","bishopsB"]]);
    game.store.firstOccupiedOnSegment=async(from,to,removed,dynamic,{checkpoint=null}={})=>{
      queries++;
      if(checkpoint){await wait;await checkpoint();}
      return null;
    };
    const visual=game.slidingRayLimits([0,0],"rooksW",{background:true});
    const rejected=assert.rejects(visual,{name:"AbortError"});
    assert.equal(queries,4);
    if(operation==="recordedMove")assert.equal(game.recordedMove([0,0],[1,0],"rooksW").ok,true);
    else if(operation==="move")assert.equal((await game.move([0,0],[1,0])).ok,true);
    else if(operation==="restore")game.restore(game.snapshot());
    else game[operation]();
    release();await rejected;
    assert.equal(game.rayCache.size,0,"Cancelled results must not enter the cache");
    const before=queries;
    await game.slidingRayLimits([0,0],"rooksW");
    assert.equal(queries,before+4,"Foreground geometry remains available after cancellation");
  }
});

test("a capture-type search sees every first bishop and reuses the same rays for all target types",async()=>{
  const store=new PositionStore({bounds:{minX:-9,maxX:9,minY:-9,maxY:9},lines:[],chunks:{},chunkSize:32,
    maxComponentWidth:1,maxComponentHeight:1},[],"",{});
  const game=new SparseGame(store),from=[0,0];
  const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  game.dynamic.set("0,0","queensW");
  for(const [x,y] of directions)game.dynamic.set([7*x,7*y].join(),"bishopsB");
  game.dynamic.set("2,0","pawnsB");
  let queries=0;
  const first=store.firstOccupiedOnRay.bind(store);
  store.firstOccupiedOnRay=(...args)=>{queries++;return first(...args);};
  const count=async captureType=>(await game.slidingRayLimits(from,"queensW",{captureType})).filter(r=>r.capture).length;
  assert.equal(await count("bishopsB"),7);assert.equal(queries,8);
  assert.equal(await count("pawnsB"),1);assert.equal(await count(null),8);assert.equal(queries,8);
  const snapshot=game.snapshot();
  game.applySparseMove([2,0],[2,-1],"pawnsB",null);
  assert.equal(await count("bishopsB"),8);assert.equal(queries,9);
  game.restore(snapshot);assert.equal(await count("bishopsB"),7);
});

test("the 50-move rule draws enabled machines after 100 quiet halfmoves", async () => {
  const game = gameWith([["0,0", "knightsW"], ["10,10", "knightsB"]], { fiftyMoveRule: true });
  const positions = await playKnightClock(game, 100);
  assert.deepEqual(game.outcome, { result: "draw", reason: "fifty-move" });
  assert.equal(game.halfmoves, 100);
  assert.equal((await game.move(positions.W, [1, 2])).ok, false);
  assert.equal(game.undo(), true);
  assert.equal(game.outcome, null);
  assert.equal(game.halfmoves, 99);
});

test("the 50-move clock has no effect when the machine omits its components", async () => {
  const game = gameWith([["0,0", "knightsW"], ["10,10", "knightsB"]]);
  await playKnightClock(game, 102);
  assert.equal(game.outcome, null);
  assert.equal(game.halfmoves, 102);
});

test("pawn moves reset an enabled 50-move clock", async () => {
  const game = gameWith([["0,0", "pawnsW"]], { fiftyMoveRule: true });
  game.halfmoves = 99;
  assert.equal((await game.move([0, 0], [0, 1])).ok, true);
  assert.equal(game.halfmoves, 0);
  assert.equal(game.outcome, null);
});
