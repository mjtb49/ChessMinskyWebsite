import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { componentFrame, latestMoveCamera, visibleMovePath, motionPoint, queenMoveTour, runQueenMoveTour } from "../../src/ui/move-visuals.js";
import { componentLineBindings, ComponentPlayback } from "../../src/playback/component-lines.js";
import { createGateDemo, createIncrementDemo, createInstructionDemo } from "../../src/playback/component-demo.js";
import { PositionStore } from "../../src/chess/position-store.js";
const { templates } = JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));

test("every standalone component runs on its actual template, restores bishops, and fully rewinds", async (t) => {
  t.mock.method(globalThis,"fetch",()=>{throw new Error("Local demos never fetch machine geometry");});
  for (const binding of componentLineBindings) for (const origin of [[0,0],[117623871,-117623871],[-16385,16380]]) {
    const { game,playback } = await createGateDemo(templates,binding,origin);
    const before = game.snapshot();
    const frame = componentFrame(playback.instance,playback.choices[0].edge,{width:1280,height:720});
    while (!playback.complete) {
      const choice = playback.choices[0];
      assert.equal((await playback.next(choice.edge.id)).ok,true,`${binding.id}: ${JSON.stringify(choice)}`);
      assert.deepEqual(componentFrame(playback.instance,playback.lastEdge,{width:1280,height:720}),frame);
    }
    assert.equal(playback.steps,binding.line.sequenceLength??4);
    assert.equal(game.turn,["bottom-u-turn","top-u-turn","inc-entrance"].includes(binding.line.id)?"B":"W");
    for (const [name,actor] of Object.entries(binding.line.actors)) if (!actor.external) {
      assert.equal(await game.pieceAt(...playback.instance.square(binding.line.restoredActors?.[name]??actor.start)),actor.piece,name);
    }
    while (playback.steps) assert.equal(playback.previous(),true);
    assert.deepEqual(game.snapshot(),before);
    const queen = playback.initialActors.stateQueen;
    await ComponentPlayback.attach(game,playback.instance,playback.initialActors);
    const wrongSide = [queen[0],playback.instance.square(binding.line.firstSquare??"1")[1]+(binding.line.approach==="below"?1:-1)];
    await assert.rejects(ComponentPlayback.attach(game,playback.instance,{stateQueen:wrongSide}));
  }
});

test("INC camera stays on a block for all its moves, including external register replies", async (t) => {
  const root=new URL("../../src/data/positions/small-inc/",import.meta.url);
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  const manifest=JSON.parse(await readFile(new URL("manifest.json",root)));
  const demo=await createIncrementDemo(new PositionStore(manifest,templates,root.href.replace(/\/$/,"")));
  const frames=[];
  while (!demo.playback.complete) {
    const choice=demo.playback.choices[0]; await demo.playback.next();
    frames.push(componentFrame(demo.playback.instance,choice.edge,{width:1280,height:720}));
  }
  for(let i=1;i<10;i++) assert.deepEqual(frames[i],frames[0],"Entire entrance and B reply use one view");
  assert.notEqual(frames[10].key,frames[9].key,"Change only when the queen enters the middle gate");
  for(let i=11;i<14;i++) assert.deepEqual(frames[i],frames[10]);
  const changes=frames.filter((frame,index)=>!index||frames[index-1].key!==frame.key);
  assert.equal(changes.length,12,"76 moves use only 12 block views, rather than centering each destination");
  while (demo.playback.steps) {
    demo.playback.previous();
    const edge=demo.playback.lastEdge??demo.playback.choices[0]?.edge;
    assert.deepEqual(componentFrame(demo.playback.instance,edge,{width:1280,height:720}),
      frames[Math.max(0,demo.playback.steps-1)],"Rewinding follows the destination component immediately");
  }
});

test("JZDEC and BLACK follow views keep local moves visible at a readable piece scale",async t=>{
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  for(const [id,value] of [["small-dec",0],["small-dec",1],["small-black-io",7]]) {
    const root=new URL(`../../src/data/positions/${id}/`,import.meta.url);
    const manifest=JSON.parse(await readFile(new URL("manifest.json",root)));
    const demo=await createInstructionDemo(new PositionStore(manifest,templates,root.href.replace(/\/$/,"")),0,[value,2,3]);
    const frames=new Map();
    while(!demo.playback.complete) {
      const move=demo.playback.choices[0];
      for(const viewport of [{width:1280,height:720},{width:900,height:600}]) {
        const frame=componentFrame(demo.playback.instance,move.edge,viewport);
        assert.ok(frame.camera.scale>=12,"Follow camera must render recognizable piece symbols");
        const key=`${viewport.width}:${frame.key}`;
        if(frames.has(key))assert.deepEqual(frame,frames.get(key),"Each gate keeps one stable view for its moves and replies");
        else frames.set(key,frame);
        const localPoints=move.piece==="queensB" ? [demo.playback.actors.stateQueen] : [move.to];
        if(move.piece==="bishopsB")localPoints.push(move.from,demo.playback.actors.stateQueen);
        for(const point of localPoints) {
          assert.ok(Math.abs(point[0]+.5-frame.camera.x)*frame.camera.scale<viewport.width/2,`${id}: ${move.edge.id} stays horizontally visible`);
          assert.ok(Math.abs(point[1]+.5-frame.camera.y)*frame.camera.scale<viewport.height/2,`${id}: ${move.edge.id} stays vertically visible`);
        }
      }
      assert.equal((await demo.playback.next(move.edge.id,demo.playback.needsInput?3:null)).ok,true);
    }
  }
});

function spriteBox(point, camera, viewport) {
  const left = viewport.width / 2 + (point[0] - camera.x) * camera.scale;
  const top = viewport.height / 2 - (point[1] + 1 - camera.y) * camera.scale;
  return { left, top, right: left + camera.scale, bottom: top + camera.scale };
}

test("Show last move keeps both visible sprites in place even when a panel covers the ray", () => {
  const viewport = { width: 180, height: 90 };
  const current = { x: 117623871, y: -117623871, scale: 9 };
  const from = [current.x - 6, current.y + 1], to = [current.x + 4, current.y - 3];
  // The endpoint boxes exactly touch the board and the panel. Collapsed panels cover neither box.
  const board = { left: 36, right: 135, top: 27, bottom: 72 };
  const panels = [
    { left: 45, right: 126, top: 0, bottom: 90 },
    { left: 40, right: 40, top: 0, bottom: 90 },
    { left: 0, right: 180, top: 68, bottom: 68 },
  ];
  for (const move of [{from, to}, {from: to, to: from}]) {
    assert.strictEqual(latestMoveCamera(move, viewport, board, panels, 32, 9, current), current);
  }
});

test("Show last move keeps fractional framing beside a panel at distant register coordinates", () => {
  const x=7_000_000_000_000_001, y=-x;
  const viewport={width:400,height:300}, board={left:0,right:400,top:0,bottom:300};
  const move={from:[x-8,y+1],to:[x,y-2]};
  const panels=[{left:0,right:211,top:0,bottom:300}];
  const camera=latestMoveCamera(move,viewport,board,panels,20,9);
  assert.equal(camera.scale,20);
  const left=at=>200+(at[0]-camera.x-(camera.fx??0))*camera.scale;
  const top=at=>150-(at[1]-camera.y+1-(camera.fy??0))*camera.scale;
  assert.equal(left(move.from),215.5);
  assert.equal(left(move.to)+camera.scale,395.5);
  assert.equal(top(move.from),110);
  assert.equal(top(move.to)+camera.scale,190);
  assert.strictEqual(latestMoveCamera(move,viewport,board,panels,20,9,camera),camera);
  const shifted={...camera,fx:(camera.fx??0)+0.25};
  assert.notStrictEqual(latestMoveCamera(move,viewport,board,panels,20,9,shifted),shifted);
});

test("Show last move reframes when either sprite is clipped, covered, or below sprite scale", () => {
  const viewport = { width: 180, height: 90 };
  const current = { x: 0, y: 0, scale: 9 };
  const move = { from: [-6,1], to: [4,-3] };
  const board = { left: 0, right: 180, top: 0, bottom: 90 };
  const cases = [
    [{ ...board, left: 36.25 }, [], current],
    [{ ...board, right: 134.75 }, [], current],
    [{ ...board, top: 27.25 }, [], current],
    [{ ...board, bottom: 71.75 }, [], current],
    [board, [{ left: 44.75, right: 120, top: 0, bottom: 90 }], current],
    [board, [{ left: 60, right: 126.25, top: 0, bottom: 90 }], current],
    [board, [], { ...current, scale: 8.99 }],
  ];
  for (const [bounds, panels, view] of cases) {
    const frame = latestMoveCamera(move, viewport, bounds, panels, 20, 9, view);
    assert.notDeepEqual(frame, view);
    assert.ok(frame.scale >= 9);
    assert.deepEqual(frame, latestMoveCamera(move, viewport, bounds, panels, 20, 9));
  }
});

test("follow frames both full squares down to the sprite threshold, then frames the landing", () => {
  const viewport = { width: 180, height: 90 };
  const board = { left: 0, top: 0, right: 180, bottom: 90 };
  for (const delta of [[19,0], [-19,0], [0,9], [9,-9], [-9,9]]) {
    const from = [117623871,-117623871], to = from.map((n,i) => n + delta[i]);
    const camera = latestMoveCamera({ from, to }, viewport, board, [], 20, 9);
    assert.equal(camera.scale, 9);
    for (const p of [from, to]) {
      const box = spriteBox(p, camera, viewport);
      assert.ok(box.left >= 0 && box.right <= 180 && box.top >= 0 && box.bottom <= 90);
    }
  }
  for (const from of [[20,0], [-20,0], [0,10], [-10,-10], [117623871,0]]) {
    const camera = latestMoveCamera({ from, to:[0,0] }, viewport, board, [], 32, 9);
    assert.deepEqual(camera, {x:.5, y:.5, scale:32});
  }
});

test("both endpoints may fit on opposite sides of a panel that hides the middle of a move", () => {
  const viewport = { width:180, height:90 };
  const board = { left:0, right:180, top:0, bottom:90 };
  const panel = { left:60, right:120, top:0, bottom:90 };
  for (const [from, to] of [[[0,4],[10,4]], [[10,4],[0,4]]]) {
    const camera = latestMoveCamera({from,to}, viewport, board, [panel], 20, 9);
    assert.ok(camera.scale >= 9);
    const [left, right] = [from,to].sort((a,b) => a[0]-b[0]).map(p => spriteBox(p, camera, viewport));
    assert.ok(left.left >= -1e-8 && left.right <= 60 && right.left >= 120 && right.right <= 180+1e-8);
  }
  const camera = latestMoveCamera({from:[0,0],to:[100000,0]}, viewport, board, [panel], 20, 9);
  const box = spriteBox([100000,0], camera, viewport);
  assert.ok(box.right <= 60 || box.left >= 120);
  assert.equal(camera.scale, 20);
});

test("animations clip very long moves to the visible segment without enumerating intervening squares",()=>{
  const bounds={minX:-10,maxX:10,minY:-10,maxY:10};
  const path=visibleMovePath([-117623871,0],[4,0],bounds);
  assert.ok(path);
  assert.ok(Math.abs(path.from[0]+11)<1e-7);
  assert.deepEqual(path.to,[4,0]);
  assert.deepEqual(motionPoint(path,1),path.to);
  assert.deepEqual(motionPoint(path,0),path.from);
  assert.equal(visibleMovePath([-100,100],[100,100],bounds),null);
  const diagonal=visibleMovePath([-100,-100],[100,100],bounds);
  assert.ok(motionPoint(diagonal,.5).every(value=>Math.abs(value)<1e-12));
  assert.equal(visibleMovePath([20,-100],[20,100],bounds),null);
});

test("animation easing has exact endpoints, reverses cleanly, and is independent of the chess game",()=>{
  const path={from:[7,21],to:[22,21]};
  assert.deepEqual(motionPoint(path,-1),path.from);
  assert.deepEqual(motionPoint(path,2),path.to);
  const reverse=motionPoint({from:path.to,to:path.from},.3), forward=motionPoint(path,.7);
  assert.ok(reverse.every((value,axis)=>Math.abs(value-forward[axis])<1e-12));
  assert.deepEqual(path,{from:[7,21],to:[22,21]});
});

test("offscreen Black queen tours show exact departure and arrival endpoints and preserve the White view",()=>{
  const bounds={minX:-10,maxX:10,minY:-10,maxY:10}, home={x:2,y:3,scale:17}, viewport={width:1280,height:720};
  const move={piece:"queensB",from:[-117623871,-40],to:[117623871,-40]};
  const before=structuredClone(move), tour=queenMoveTour(move,bounds,home,viewport);
  assert.deepEqual(tour.departure.path.from,move.from);
  assert.deepEqual(tour.arrival.path.to,move.to);
  assert.ok(tour.departure.path.to[0]-move.from[0]<40);
  assert.ok(move.to[0]-tour.arrival.path.from[0]<40);
  assert.deepEqual(tour.home,home);
  assert.deepEqual(move,before);
  assert.equal(queenMoveTour({...move,piece:"queensW"},bounds,home,viewport),null);
  assert.equal(queenMoveTour({...move,from:[0,0],to:[3,0]},bounds,home,viewport),null);
  assert.ok(queenMoveTour({...move,from:[0,0]},bounds,home,viewport),"One offscreen endpoint still warrants a tour");
});

test("queen tour camera order is departure, arrival, White, without scanning intervening positions",async()=>{
  const tour=queenMoveTour({piece:"queensB",from:[0,-50],to:[117623871,-50]},
    {minX:-10,maxX:10,minY:-10,maxY:10},{x:154.5,y:40,scale:14},{width:1280,height:720});
  const calls=[];
  await runQueenMoveTour(tour,{setCamera:async camera=>calls.push(camera),animate:async(path,phase)=>calls.push(phase),
    isActive:()=>true,isCurrent:()=>true});
  assert.deepEqual(calls,[tour.departure.camera,"departure",tour.arrival.camera,"arrival",tour.home]);
});

test("the prevention pawn has one local animation view, then returns to White",async()=>{
  const move={piece:"pawnsW",from:[100,101],to:[100,102],edge:{actor:"clockPawn"}};
  const tour=queenMoveTour(move,{minX:0,maxX:10,minY:0,maxY:10},{x:1,y:2,scale:20},{width:1280,height:720});
  assert.ok(tour.local);assert.deepEqual(tour.local.path,{from:move.from,to:move.to});
  const calls=[];
  await runQueenMoveTour(tour,{setCamera:async camera=>calls.push(camera),animate:async(path,phase)=>calls.push(phase),isActive:()=>true,isCurrent:()=>true});
  assert.deepEqual(calls,[tour.local.camera,"pawn",tour.home]);
  assert.equal(queenMoveTour({...move,edge:null},{minX:0,maxX:10,minY:0,maxY:10},{},{width:1280,height:720}),null);
});

test("cancelled or failed queen tours return to White, but never alter a replacement game's camera",async()=>{
  const tour=queenMoveTour({piece:"queensB",from:[0,-50],to:[100,-50]},
    {minX:-10,maxX:10,minY:-10,maxY:10},{x:154,y:40,scale:14},{width:1280,height:720});
  for(const replaced of [false,true]) {
    const calls=[]; let active=true;
    await runQueenMoveTour(tour,{setCamera:async camera=>calls.push(camera),animate:async()=>{active=false;},
      isActive:()=>active,isCurrent:()=>!replaced});
    assert.deepEqual(calls,replaced?[tour.departure.camera]:[tour.departure.camera,tour.home]);
  }
  const calls=[];
  await assert.rejects(runQueenMoveTour(tour,{setCamera:async camera=>{calls.push(camera); if(camera===tour.arrival.camera) throw new Error("Unavailable arrival");},
    animate:async()=>{},isActive:()=>true,isCurrent:()=>true}),/Unavailable arrival/);
  assert.deepEqual(calls.at(-1),tour.home);
});
