import test from "node:test";
import assert from "node:assert/strict";
import {setupMachineStrategyUI} from "../dist/machine-strategy-ui.js";

test("Undo suppresses autoreply even for a playback Black move and cancels an already queued reply",async t=>{
  const elements=new Map();
  const element=id=>{
    if(!elements.has(id))elements.set(id,{checked:false,hidden:true,disabled:false,textContent:"",classList:{toggle(){}},
      addEventListener(){},getContext(){return{};},replaceChildren(){}});
    return elements.get(id);
  };
  const previous=globalThis.document;globalThis.document={getElementById:element};
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
  let requests=0;
  t.mock.method(globalThis,"fetch",async()=>{requests++;return{ok:false};});
  const game={history:[{piece:"queensW"}],turn:"B",positionVersion:1};
  const ui=setupMachineStrategyUI({getGame:()=>game,getPlayback:()=>null,isBusy:()=>false,
    render(){},pause(){},pieceImages:()=>new Map(),playResponse(){throw new Error("No response should execute in this test");}});
  element("strategy-opponent").checked=true;
  const frame=()=>ui.frame({minX:0,minY:0,maxX:1,maxY:1},20,{},()=>[]);
  const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
  // The exposed White move has never been seen by auto-reply (e.g. Next State
  // supplied Black's move). Undo must still leave it alone, across all frames.
  ui.afterUndo();frame();frame();await flush();assert.equal(requests,0);
  game.history.push({piece:"queensW"});game.positionVersion++;frame();
  ui.afterUndo();await flush();assert.equal(requests,0,"Queued microtask cannot reply after Undo");
  game.history.push({piece:"queensW"});game.positionVersion++;frame();await flush();
  assert.equal(requests,1,"A newly played White move still triggers auto-reply");
  ui.afterUndo();frame();await flush();assert.equal(requests,1);
  await element("strategy-reply").onclick();assert.equal(requests,2,"Explicit Reply remains available on an undone turn");
});
