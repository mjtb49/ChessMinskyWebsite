import assert from "node:assert/strict";
import test from "node:test";
import {PlaybackControls,playbackTiming,keyboardPlaybackAction} from "../dist/playback-controls.js";

test("Pause allows the in-flight move to finish, but schedules no successor",async()=>{
  let release,count=0;
  const wait=new Promise(resolve=>release=resolve);
  const control=new PlaybackControls({step:async()=>{count++;await wait;return {ok:true};},previous:()=>{},canAdvance:()=>true,visit:()=>0});
  const first=control.play();assert.equal(control.running,true);
  assert.equal(await control.next(),false,"No overlapping forward check");
  release();await first;
  assert.equal(count,1);assert.equal(control.running,false);assert.equal(control.timer,null);
});
test("Autoplay refuses to start on missing input or an unrecorded deviation",async()=>{
  let count=0;
  const c=new PlaybackControls({step:async()=>{count++;return {ok:true};},previous:()=>{},canAdvance:()=>false,visit:()=>0});
  assert.equal(await c.play(),false);assert.equal(count,0);
});
test("Next state checks sequential moves and stops at exactly the next entry",async()=>{
  let count=0;
  const c=new PlaybackControls({step:async()=>{count++;return {ok:true};},previous:()=>{},canAdvance:()=>true,visit:()=>Math.floor(count/4)});
  await c.nextState();assert.equal(count,4);assert.equal(c.busy,false);assert.equal(c.stateJump,false);
});
test("Next state stops rather than crossing an input choice or rejected move",async()=>{
  let count=0;
  const c=new PlaybackControls({step:async()=>{count++;return {ok:true};},previous:()=>{},canAdvance:()=>count<2,visit:()=>0});
  await c.nextState();assert.equal(count,2);
});
test("Keyboard navigation does not consume editing keys or native button Space",()=>{
  for(const [key,action] of [["ArrowLeft","back"],["ArrowRight","next"],["ArrowUp","previousState"],["ArrowDown","nextState"],[" ","toggle"]])assert.equal(keyboardPlaybackAction({key}),action);
  assert.equal(keyboardPlaybackAction({key:"ArrowRight",target:{closest:()=>true}}),null);
  assert.equal(keyboardPlaybackAction({key:"ArrowRight",ctrlKey:true}),null);
  assert.equal(keyboardPlaybackAction({key:" ",target:{closest:s=>s==="button,summary"}}),null);
  assert.equal(playbackTiming(2).duration,110);assert.ok(playbackTiming(1).duration<360);
});
