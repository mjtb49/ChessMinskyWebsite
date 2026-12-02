import assert from "node:assert/strict";
import test from "node:test";
import {PlaybackClock,PlaybackControls,playbackTiming,keyboardPlaybackAction,playbackInputPrompt} from "../../src/playback/playback-controls.js";

function clockFor(t,speed=1) {
  t.mock.timers.enable({apis:["setTimeout"]});
  let now=0;
  const clock=new PlaybackClock(speed,()=>now);
  return {clock,async advance(ms) {
    now+=ms;t.mock.timers.tick(ms);
    // Let awaited move completion schedule the next autoplay wait.
    await Promise.resolve();await Promise.resolve();
  }};
}

for(const speed of [.1,.25,.5,1,2,4,8]) test(`${speed}× scales both animated moves and autoplay pauses`,async t=>{
  const {clock,advance}=clockFor(t,speed);
  const starts=[];
  const c=new PlaybackControls({clock,step:async()=>{
    starts.push(clock.now());
    await new Promise(resolve=>clock.setTimeout(resolve,220));
    return {ok:true};
  },previous:()=>{},canAdvance:()=>starts.length<2,visit:()=>0,delay:()=>110});
  const first=c.play();
  await advance(110/speed);
  assert.equal(c.busy,true);assert.equal(starts.length,1);
  await advance(110/speed);await first;
  assert.equal(c.busy,false);
  await advance(109/speed);assert.equal(starts.length,1);
  await advance(1/speed);assert.deepEqual(starts,[0,330]);
  await advance(220/speed);
  assert.equal(c.running,false);assert.equal(clock.timers.size,0);
});

test("changing speed retimes a pending autoplay pause without restarting or duplicating moves",async t=>{
  const {clock,advance}=clockFor(t,.5);
  let moves=0;
  const c=new PlaybackControls({clock,step:async()=>{moves++;return {ok:true};},
    previous:()=>{},canAdvance:()=>moves<2,visit:()=>0,delay:()=>110});
  await c.play();
  await advance(100);assert.equal(moves,1);
  clock.setSpeed(8);assert.equal(clock.now(),50);
  await advance(7);assert.equal(moves,1);
  await advance(.5);assert.equal(moves,2);
  await advance(1000);assert.equal(moves,2);
  assert.equal(c.running,false);assert.equal(clock.timers.size,0);
});

test("speed changes preserve animation progress and apply to later tour phases",async t=>{
  const {clock,advance}=clockFor(t);
  const timing=playbackTiming(1),start=clock.now();
  await advance(110);
  assert.equal((clock.now()-start)/timing.duration,.5);
  clock.setSpeed(.5);
  assert.equal((clock.now()-start)/timing.duration,.5,"Changing speed must not jump backwards");
  await advance(110);
  assert.equal((clock.now()-start)/timing.duration,.75);
  clock.setSpeed(4);
  await advance(13.75);
  assert.equal((clock.now()-start)/timing.duration,1);
  const arrival=clock.now();
  await advance((timing.duration+timing.tail)/4);
  assert.equal(clock.now()-arrival,timing.duration+timing.tail);
});

test("switching machines cancels old timers and retains the selected speed",async t=>{
  const {clock,advance}=clockFor(t,4);
  let machine=0;const moves=[0,0];
  const c=new PlaybackControls({clock,step:async()=>{moves[machine]++;return {ok:true};},
    previous:()=>{},canAdvance:()=>true,visit:()=>0,delay:()=>110});
  await c.play();await advance(10);
  c.pause();machine=1;
  await advance(1000);assert.deepEqual(moves,[1,0]);
  assert.equal(clock.speed,4);
  await c.play();assert.deepEqual(moves,[1,1]);
  await advance(27);assert.deepEqual(moves,[1,1]);
  await advance(.5);assert.deepEqual(moves,[1,2]);
  c.pause();await advance(1000);assert.deepEqual(moves,[1,2]);
});

test("changing speed and machine during an awaited move cannot start overlapping playback",async t=>{
  const {clock,advance}=clockFor(t,.5);
  let release,machine=0;const moves=[0,0];
  const c=new PlaybackControls({clock,step:async()=>{
    moves[machine]++;
    if(machine===0)await new Promise(resolve=>release=resolve);
    return {ok:true};
  },previous:()=>{},canAdvance:()=>true,visit:()=>0,delay:()=>110});
  const first=c.play();clock.setSpeed(8);
  assert.equal(await c.play(),false);
  c.pause();machine=1;
  assert.equal(await c.play(),false);
  release();await first;
  await advance(1000);assert.deepEqual(moves,[1,0]);
  assert.equal(clock.timers.size,0);
  await c.play();assert.deepEqual(moves,[1,1]);
  await advance(13.75);assert.deepEqual(moves,[1,2]);
  c.pause();
});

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

test("input notices distinguish BLACK confirmation, local choices, and automatic WHITE loops",()=>{
  const p={machine:true,choices:[],whiteIterations:3};
  assert.equal(playbackInputPrompt(null),null);
  assert.equal(playbackInputPrompt(p,{whiteIterationsVisible:true}),null);
  const white={...p,needsWhiteInput:true,whiteInputMovePending:true};
  assert.equal(playbackInputPrompt(white).field,"white-iterations");
  assert.equal(playbackInputPrompt(white).title,"Waiting for White input");
  assert.match(playbackInputPrompt(white).message,/without another input stop/);
  assert.match(playbackInputPrompt(white).message,/confirms it and plays this move/);
  assert.match(playbackInputPrompt({...white,whiteInputMovePending:false}).message,/prompted move has already been played/);
  const black={...p,needsInput:true};
  assert.equal(playbackInputPrompt(black).field,"line-input");
  assert.match(playbackInputPrompt(black).message,/Submit input → plays this move/);
  assert.match(playbackInputPrompt(black).message,/0 is also a valid choice/);
  assert.equal(playbackInputPrompt({...black,paused:"Deviation"}),null);
  assert.equal(playbackInputPrompt({...black,complete:true}),null);
  const branch={...p,choices:[{},{}],automaticWhiteChoice:()=>"white-repeat"};
  assert.equal(playbackInputPrompt(branch),null);
  const manual={...branch,automaticWhiteChoice:()=>null};
  assert.equal(playbackInputPrompt(manual).field,"line-choice");
  assert.equal(playbackInputPrompt(manual,{choice:"white-continue"}),null);
  assert.equal(playbackInputPrompt({...p,whiteIterations:null},{whiteIterationsVisible:true}).field,"white-iterations");
  assert.equal(playbackInputPrompt({...p,whiteIterations:null}),null);
});

test("a paused state jump finishes its in-flight ply and retires the rest of the jump",async()=>{
  let release, moves=0;
  const c=new PlaybackControls({step:async()=>{
    if(!moves)await new Promise(resolve=>{release=resolve;});
    moves++;
    return {ok:true};
  },previous:()=>{},canAdvance:()=>moves<5,visit:()=>0});
  const jump=c.nextState();
  assert.equal(c.stateJump,true);
  c.pause();
  release();
  await jump;
  assert.equal(moves,1);
  assert.equal(c.stateJump,false);
  assert.equal(c.busy,false);
});

test("Keyboard navigation does not consume editing keys or native button Space",()=>{
  for(const [key,action] of [["ArrowLeft","back"],["ArrowRight","next"],["ArrowUp","previousState"],["ArrowDown","nextState"],[" ","toggle"]])assert.equal(keyboardPlaybackAction({key}),action);
  assert.equal(keyboardPlaybackAction({key:"ArrowRight",target:{closest:()=>true}}),null);
  assert.equal(keyboardPlaybackAction({key:"ArrowRight",ctrlKey:true}),null);
  assert.equal(keyboardPlaybackAction({key:" ",target:{closest:s=>s==="button,summary"}}),null);
  assert.equal(playbackTiming(2).duration,110);assert.ok(playbackTiming(1).duration<360);
});
