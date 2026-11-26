import test from "node:test";
import assert from "node:assert/strict";
import {ProgrammedPlay} from "../../src/playback/programmed-play.js";
import {PlaybackControls} from "../../src/playback/playback-controls.js";

test("Undo disarms both automatic sides and cancels a queued response; explicit Move remains available",async()=>{
  const game={history:[{piece:"queensW"}],turn:"B",positionVersion:1,store:{}};
  let release,requests=0,plays=0;
  const opponent={async propose(){requests++;if(requests===1)await new Promise(done=>release=done);return {ok:true,from:[0,0],to:[1,0]};},async play(){plays++;return {ok:false,message:"Fixture stops"};}};
  const c=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>null,blackFor:()=>opponent});
  const controls=new PlaybackControls({step:()=>c.move(),previous:()=>{},canAdvance:()=>c.sideEnabled&&c.current()&&c.action.ok,visit:()=>0});
  c.setBoth(true);const pending=c.refresh();await new Promise(done=>setImmediate(done));
  // This is the same disarm/invalidate operation used by the actual Undo button.
  c.setBoth(false);c.invalidate();controls.pause();game.positionVersion++;
  release();await pending;await c.refresh();assert.equal(await controls.play(),false);assert.equal(plays,0);
  await controls.next();assert.equal(plays,1);assert.equal(requests,2);
});
