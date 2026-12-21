import assert from "node:assert/strict";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {placementDigest} from "../../../src/chess/placement-digest.js";
import {marchSliderBoxes,marchSliderCandidates} from "../../../src/march/victory-march-slider-candidates.js";
import {packRayChunkIndex,placementOriginBounds} from "../../../tools/web/pack-ray-chunks.js";

const current = () => true;
async function fixture(t) {
  const templates = ["bishopsB","rooksB","pawnsW","queensB",null,"knightsB"].map(piece => ({
    width:1,height:1,pieces:piece ? [[0,0,piece]] : [],
  }));
  const chunks = new Map(), manifest = {id:"march-slider-test",chunkSize:128,maxComponentWidth:1,
    maxComponentHeight:1,bounds:{minX:-2000,minY:-2000,maxX:2000,maxY:2000},chunks:{},lines:[[2,1,-1,1,-1,0,0,0]]};
  // The coincident empty template masks a generated White pawn on (1,-1).
  // The Black knight on (0,500) wins the join over the rook on the same square.
  const placements = [[0,300,300],[1,-500,0],[2,3,3],[3,0,-500],[4,1,-1],[0,120,-120],[5,0,500],[1,0,500]];
  for (const [id,x,y] of placements) {
    const key = [Math.floor(x/128),Math.floor(y/128)].join();
    if (!chunks.has(key)) chunks.set(key,[]);
    chunks.get(key).push([placements.length+chunks.get(key).length,id,x,y]);
  }
  for (const [key,rows] of chunks) manifest.chunks[key] = {file:key+".json",components:rows.length,placementHash:await placementDigest(rows)};
  const envelopes = new Map([...chunks].map(([key,rows]) => [key,placementOriginBounds(rows)]));
  const index = packRayChunkIndex(manifest,envelopes), bodies = new Map([[index.file,index.body]]);
  manifest.rayChunkIndex = index.file;
  t.mock.method(globalThis,"fetch",async url => {
    const file = url.slice(2);
    if (bodies.has(file)) return {ok:true,text:async()=>bodies.get(file)};
    const rows = chunks.get(file.replace(/\.json$/,""));
    return {ok:Boolean(rows),json:async()=>rows};
  });
  const game = () => new SparseGame(new PositionStore(structuredClone(manifest),structuredClone(templates),"."));
  return {game,manifest,chunks,envelopes,bodies,index};
}

async function unrestricted(board,at) {
  const hits = [];
  for (const ray of await board.slidingRayLimits(at,"queensW")) if (ray.capture) {
    const from = ray.blockerSquare, piece = await board.pieceAt(...from);
    if (piece === "queensB" || piece === (ray.dx && ray.dy ? "bishopsB" : "rooksB")) hits.push([from,piece]);
  }
  return hits;
}

test("indexed march candidates preserve physical blocker and witness order across distant joins and sparse edits",async t => {
  const {game} = await fixture(t);
  const board = game();
  async function compare(at) {
    const boxes = await marchSliderBoxes(board,current);
    assert.ok(boxes);
    const expected = await unrestricted(board,at);
    assert.deepEqual(await marchSliderCandidates(board,at,boxes,current),expected);
    return expected;
  }
  assert.deepEqual(await compare([0,0]),[[[-500,0],"rooksB"],[[0,-500],"queensB"],[[120,-120],"bishopsB"]]);
  // Removing the White screen reveals an original bishop several hundred
  // squares away. A new remote sparse queen can intercept it or enter any ray.
  board.applySparseMove([3,3],[30,31],"pawnsW",null);
  assert.ok((await compare([0,0])).some(([p]) => p.join() === "300,300"));
  board.applySparseMove([0,-500],[200,200],"queensB",null);
  assert.ok((await compare([0,0])).some(([p]) => p.join() === "200,200"));
  board.applySparseMove([200,200],[-1800,-1800],"queensB",null);
  for (const p of [[0,0],[4,0],[300,300],[-400,0],[20,20],[-41,41],[1800,-1800]]) await compare(p);
  assert.ok((await compare([0,0])).some(([p]) => p.join() === "-1800,-1800"));
  for(let i=0;i<500;i++)board.dynamic.set([i+20,4100].join(),"bishopsB");
  board.applySparseMove([-1800,-1800],[-4000,-4000],"queensB",null);
  assert.ok((await compare([0,0])).some(([p])=>p.join()==="-4000,-4000"));
  board.applySparseMove([-4000,-4000],[0,-4500],"queensB",null);
  assert.ok((await compare([0,0])).some(([p])=>p.join()==="0,-4500"));
  const boxes = await marchSliderBoxes(board,current);
  const last = Number.MAX_SAFE_INTEGER;
  assert.equal(await marchSliderCandidates(board,[last,0],boxes,current),null);
  assert.equal(await marchSliderCandidates(board,[last-1,0],[[[last,0,last,0]],[]],current),null);
  let valid = true;
  const read = board.store.firstOccupiedOnRay.bind(board.store);
  t.mock.method(board.store,"firstOccupiedOnRay",async (...args) => {const result=await read(...args);valid=false;return result;});
  assert.equal(await marchSliderCandidates(board,[0,0],boxes,()=>valid),null);
});

test("unusable or changed placement provenance and generated Black sliders leave the full confinement search available",async t => {
  const {game,manifest,chunks,envelopes,bodies,index} = await fixture(t);
  const board = game();
  assert.ok(await marchSliderBoxes(board,current));
  assert.equal(await marchSliderBoxes(board,()=>false),null);
  const first = Object.keys(board.store.manifest.chunks)[0];
  board.store.manifest.chunks[first].placementHash = "0".repeat(64);
  assert.equal(await marchSliderBoxes(board,current),null);
  board.store.manifest.chunks[first].placementHash = manifest.chunks[first].placementHash;
  board.store.manifest.rayChunkIndex = "changed";
  assert.equal(await marchSliderBoxes(board,current),null);
  const generated = game();
  generated.store.manifest.lines.push([0,-40,-40,1,1,8,0,0]);
  assert.equal(await marchSliderBoxes(generated,current),null);
  // Newly authored slider material on an existing generated line also
  // invalidates finite slider bounds, including an edited point lookup.
  const edited = game();
  edited.store.templates[2].pieceMap.set("0,0","bishopsB");
  assert.equal(await marchSliderBoxes(edited,current),null);
  const inMemory = game();
  inMemory.store.chunks = Object.fromEntries(chunks);
  assert.equal(await marchSliderBoxes(inMemory,current),null);
  const missing = game();
  delete missing.store.manifest.rayChunkIndex;
  assert.equal(await marchSliderBoxes(missing,current),null);
  const adapter = game();
  adapter.store.firstOccupiedOnRay = undefined;
  assert.equal(await marchSliderBoxes(adapter,current),null);
  const replacement = game();
  const preparing = marchSliderBoxes(replacement,current);
  replacement.store.manifest.rayChunkIndex = "replaced-while-loading";
  assert.equal(await preparing,null);
  const unknown = game();
  assert.ok(await marchSliderBoxes(unknown,current));
  unknown.store.templates.length=0;
  assert.equal(await marchSliderBoxes(unknown,current),null);
  bodies.set(index.file,index.body+" ");
  assert.equal(await marchSliderBoxes(game(),current),null);
  envelopes.set(first,[]);
  const partial = packRayChunkIndex(manifest,envelopes);
  bodies.set(partial.file,partial.body);
  const incomplete = game();
  incomplete.store.manifest.rayChunkIndex = partial.file;
  assert.equal(await marchSliderBoxes(incomplete,current),null);
});
