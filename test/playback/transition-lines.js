import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { componentLineBindings, bindComponentLine, ComponentPlayback } from "../../src/playback/component-lines.js";
import { createGateDemo, demoQueenPosition } from "../../src/playback/component-demo.js";
import { PositionStore } from "../../src/chess/position-store.js";
import { SparseGame } from "../../src/chess/game.js";

const { templates }=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
const bindings=componentLineBindings.filter(binding=>binding.source.startsWith("transitions/") && !binding.id.startsWith("fifty-"));

test("WHITE corridor returns accept square 1 and both horizontal neighbors with the same pawn threat",async()=>{
  for(const binding of bindings.filter(binding=>binding.id.startsWith("transition-arrive-white-repeat-"))) {
    for(const x of [12,13,14]) {
      const {game,playback}=await createGateDemo(templates,binding,[117623871,-117623871]);
      const before=game.snapshot(),world=p=>p.map((value,axis)=>value+playback.instance.origin[axis]);
      const destination=world([x,14]),pawn=world([13,13]);
      assert.equal((await game.move(playback.choices[0].from,destination)).ok,true,`${binding.id}: ${x}`);
      playback.sync();
      assert.equal(playback.paused,null);
      assert.deepEqual(playback.actors.stateQueen,destination);
      assert.equal(await game.pieceAt(...pawn),"pawnsB");
      assert.equal(await game.validatePattern("queensW",destination,pawn,"pawnsB"),true);
      assert.equal(playback.choices[0].edge.to,"alpha");
      while(!playback.complete)assert.equal((await playback.next()).ok,true);
      assert.equal(playback.steps,4);
      assert.deepEqual(playback.actors.stateQueen,playback.instance.square("2"));
      assert.deepEqual(playback.actors.bishop,playback.instance.square("beta"));
      while(playback.steps)assert.equal(playback.previous(),true);
      assert.deepEqual(game.snapshot(),before);
    }
  }
});

test("each transition bishop reply newly guards a black pawn attacked by the state queen",async()=>{
  for(const binding of bindings) for(const repeat of binding.id.startsWith("transition-depart-white-")?[false,true]:[false]) {
    const {game,playback}=await createGateDemo(templates,binding,[117623871,-117623871]);
    const pawns=templates[playback.instance.component[1]].pieces.filter(piece=>piece[2]==="pawnsB")
      .map(([x,y])=>[x+playback.instance.component[2],y+playback.instance.component[3]]);
    while(!playback.complete) {
      const move=playback.choices.length>1?playback.choices.find(c=>c.edge.branch===(repeat?"repeat":"continue")):playback.choices[0];
      if(move.piece==="bishopsB") {
        let guarded=false;
        for(const pawn of pawns) {
          if(await game.validatePattern("queensW",playback.actors.stateQueen,pawn,"pawnsB")
            && !await game.validatePattern("bishopsB",move.from,pawn,"pawnsB")
            && await game.validatePattern("bishopsB",move.to,pawn,"pawnsB")) {guarded=true;break;}
        }
        assert.equal(guarded,true,`${binding.id}: ${move.edge.id} must answer a new pawn threat`);
      }
      const result=await playback.next(move.edge.id);
      assert.equal(result.ok,true,`${binding.id}: ${result.message}`);
    }
    assert.equal(playback.steps,repeat?8:4);
    assert.equal(game.turn,"W");
    if(playback.instance.line.passThrough) {
      const route=playback.instance.line.passThrough;
      assert.equal(await game.store.firstOccupiedOnSegment(route.from.map((n,i)=>n+playback.instance.origin[i]),
        route.to.map((n,i)=>n+playback.instance.origin[i])),null,"The merger's other diagonal is an unobstructed through route");
    }
  }
});

test("the four-state example and Universal Minsky Machine attach transition lines to lazily loaded components",async(t)=>{
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  for(const id of ["four-state-machine","universal"]) {
    const root=new URL(`../../src/data/positions/${id}/`,import.meta.url);
    const manifest=JSON.parse(await readFile(new URL("manifest.json",root)));
    const store=new PositionStore(manifest,templates,root.href.replace(/\/$/,""));
    let checked=0;
    for(const binding of bindings) {
      const part=manifest.overview.components.find(([index])=>templates[index].source===binding.source);
      if(!part) continue;
      const game=new SparseGame(store), instance=bindComponentLine([0,...part.slice(0,3)],templates,binding);
      const queen=demoQueenPosition(instance);
      assert.equal(await game.pieceAt(...queen),null);
      game.removed.add(manifest.markers.whiteQueenStart.join(","));
      game.dynamic.set(queen.join(","),"queensW");
      const before=game.snapshot();
      const playback=await ComponentPlayback.attach(game,instance,{stateQueen:queen});
      for(let i=0;i<4;i++) assert.equal((await playback.next(playback.choices[0].edge.id)).ok,true,`${id}: ${binding.id}`);
      for(const register of manifest.markers.registerQueens) assert.equal(await game.pieceAt(...register),"queensB");
      for(let i=0;i<4;i++) assert.equal(playback.previous(),true);
      assert.deepEqual(game.snapshot(),before);
      checked++;
    }
    assert.ok(checked>=4,`${id} must exercise several real transition components`);
    if(id==="universal") assert.ok(store.chunkCache.size<Object.keys(manifest.chunks).length/2);
  }
});
