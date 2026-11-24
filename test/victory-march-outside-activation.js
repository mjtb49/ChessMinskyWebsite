import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {createCustomPosition} from "../dist/custom-position.js";
import {SparseGame} from "../dist/game.js";
import {PositionStore} from "../dist/position-store.js";
import {activateMarchWall,marchWallSector,usesForbiddenMarchPipe} from "../dist/victory-march-route.js";
import {marchMoveAllowed} from "../dist/victory-march.js";
import {victoryMarchState} from "../dist/victory-march-state.js";
import {WhiteStrategy} from "../dist/white-strategy.js";
import {canContinue,crossedOpening,hasQueenGuard} from "../tools/march-first-exit.js";

const load = async file => JSON.parse(await readFile(new URL("../dist/data/"+file+".json",import.meta.url)));
const [collection,pieces] = await Promise.all([load("victory-march-games"),load("builder-pieces")]);

// Independent inventory of original exposed roof pawns. Take both ends and
// the midpoint of each uninterrupted run on each distinct terrace. Include
// only files where the arriving pair has an unobstructed approach from above.
async function entryFiles(store,part) {
  const [,id,ox,oy] = part, template = store.templates[id], rows = new Map();
  for (const [x,y,piece] of template.pieces) {
    const at = (dx,dy) => template.pieceMap.get([x+dx,y+dy].join());
    if (piece !== "pawnsB" || at(0,-1) !== "pawnsW" || at(0,-2) !== "rooksW" || at(0,-3) !== "queensW") continue;
    const target = [ox+x,oy+y], above = [ox+x,oy+template.height+3];
    if (await store.staticPieceAt(...above) || await store.firstOccupiedOnSegment(above,target)) continue;
    if (await usesForbiddenMarchPipe({store},above,target)) continue;
    let isolated=true;
    for (let dx=-1; dx<=1; dx++) for (let dy=-1; dy<=1; dy++) {
      if ((dx||dy) && await store.staticPieceAt(target[0]+dx,target[1]+dy)==="pawnsB") isolated=false;
    }
    if (!isolated) continue;
    if (!rows.has(y)) rows.set(y,[]);
    rows.get(y).push(x);
  }
  const entries=[];
  for (const [y,xs] of rows) {
    let run=[];
    function finish() {
      for (const x of new Set([run[0],run[Math.floor(run.length/2)],run.at(-1)])) entries.push([ox+x,oy+y]);
    }
    for (const x of xs.sort((a,b)=>a-b)) {
      if (run.length && x-run.at(-1)>2) {finish();run=[];}
      run.push(x);
    }
    finish();
  }
  return entries;
}

// Only the two incoming queens are supplied. All target-wall pieces,
// neighbouring components, kings, register queens and ray blockers are
// those of the assembled board. No vacancy or activation is pre-seeded.
async function checkEntry(store,strategy,part,target) {
  const game = new SparseGame(store), template = store.templates[part[1]];
  const [x,y] = target, pair = [[x,y+2],[x,y+3]];
  for (const p of pair) {
    assert.equal(await game.pieceAt(...p),null);
    game.dynamic.set(p.join(),"queensW");
  }
  const king = store.manifest.kings.black[0], wait = [king,[king[0],king[1]-1]];
  async function blackWait() {
    const n = await game.pieceAt(...wait[0])==="kingsB" ? 0 : 1;
    const moved = await game.move(wait[n],wait[1-n]);
    assert.ok(moved.ok,moved.message);
    assert.equal(game.outcome,null);
    assert.ok(game.halfmoves<100);
  }
  const rules=await strategy.worldInvariants(), options={accept:async (move,context)=>
    marchMoveAllowed(game,move,await victoryMarchState(game),{...context,invariants:rules})};
  for (const stage of ["breach-wall","clear-pawn-file","push-wall-pawn","clear-guardian","activate-wall"]) {
    const choice = await activateMarchWall(game,part,target,pair,options);
    assert.equal(choice?.stage,stage);
    const {from,to} = choice.move;
    if (stage==="breach-wall") {
      assert.equal(choice.move.captured,"pawnsB");
      assert.ok(await hasQueenGuard(game,from));
    }
    const played=await game.move(from,to);
    assert.ok(played.ok,played.message);
    const visitor=pair.findIndex(p=>p.join()===from.join());
    if (visitor>=0) pair[visitor]=to;
    if (stage!=="activate-wall") assert.equal((await victoryMarchState(game))?.part??null,null);
    await blackWait();
  }
  const activation=await victoryMarchState(game);
  assert.deepEqual(activation.origin,[x,y-3]);
  assert.deepEqual(activation.part.slice(1,4),part.slice(1,4));
  const openings=[{square:[x,y-2],direction:1}]; // incoming pair already opened this face
  const originalQueens=new Set(template.pieces.filter(([u,v,p])=>p==="queensW" && marchWallSector(template,[u,v])===activation.sector)
    .map(([u,v])=>[part[2]+u,part[3]+v].join()));
  originalQueens.delete(activation.origin.join());
  originalQueens.add(game.history[activation.ply].to.join());
  for (let turns=1; turns<=50; turns++) {
    const move=await strategy.propose(game);
    assert.ok(move.ok,move.reason);
    const native=move.piece==="queensW" && originalQueens.delete(move.from.join());
    if (native) originalQueens.add(move.to.join());
    const exit=native && openings.some(h=>crossedOpening(move,h));
    const played=await strategy.play(game,move);
    assert.ok(played.ok,played.message);
    assert.ok(game.halfmoves<100);
    if (exit) {
      assert.equal(await game.pieceAt(...move.to),"queensW");
      assert.ok(await hasQueenGuard(game,move.to),"The departing queen is guarded");
      assert.ok(await canContinue(game,move),"A legal outward or sideways square is available");
      assert.equal(await usesForbiddenMarchPipe(game,move.from,move.to),false);
      return;
    }
    if (move.piece==="pawnsW" || move.piece==="rooksW") {
      const dir=move.piece==="pawnsW"?-1:1;
      if (move.from[0]===move.to[0] && move.to[1]===move.from[1]-dir) {
        assert.ok(turns-1<=40,"The vacancy reaches the opening within forty White moves");
        openings.push({square:move.from,direction:dir});
      }
    }
    assert.equal((await victoryMarchState(game)).ply,activation.ply,"The same band must supply the first departing queen");
    await blackWait();
  }
  assert.fail("No native queen physically crossed the opened face");
}

for (const id of ["clocked","jzdec","black"]) test(id+" receiving walls release a native queen to the exterior",async t=>{
  const {manifest,templates,chunks}=await createCustomPosition(collection.positions[id].definition,"pair-activation",pieces);
  const store=new PositionStore(manifest,templates,"",chunks), strategy=new WhiteStrategy(store);
  try {
    const parts=manifest.overview.components.filter(([i,ox,oy])=>{
      const s=templates[i].source;
      if (id!=="clocked") return s.includes(id==="jzdec"?"jzdec_":"black_input_") && /_state_(middle|bottom)\.txt$/.test(s);
      return /_state_(middle|bottom)\.txt$|wall_bottom_(left|right)_corner\.txt$/.test(s) ||
        /wall_(left|right)_t\.txt$/.test(s) && oy<0;
    });
    let entries=0;
    for (const [i,x,y] of parts) {
      const part=[null,i,x,y], targets=await entryFiles(store,part);
      assert.ok(targets.length,templates[i].source);
      entries+=targets.length;
      for (const target of targets) await t.test(templates[i].source+" at local "+[target[0]-x,target[1]-y],()=>
        checkEntry(store,strategy,part,target));
    }
    assert.equal(entries,{clocked:59,jzdec:65,black:31}[id]);
  } finally {strategy.dispose();}
});
