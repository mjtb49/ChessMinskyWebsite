import assert from "node:assert/strict";
import test from "node:test";
import {clockPawnPosition} from "../../../src/chess/clock-pawn.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {replayJzdecMarch} from "../../helpers/march-replay.js";

for(const legacy of [false,true])test("Small JZDEC resets its "+(legacy?"legacy":"marked")+" outside pawn after physical quiet shuttles",async()=>{
  const game=await replayJzdecMarch(56),manifest=game.store.manifest;
  if(legacy){
    const oldMarker=manifest.markers.clockPawnStart;
    delete manifest.markers.clockPawnStart;
    const legacyPawn=clockPawnPosition(manifest);
    // The older bundled layout put the isolated pawn three ranks higher.
    // No move in this game prefix touches either square.
    const state=game.snapshot();
    state.removed.add(oldMarker.join());
    state.dynamic.set(legacyPawn.join(),"pawnsW");
    game.restore(state);
  }
  const last=game.history.slice(-2);
  let back=true;
  while(game.halfmoves<92){
    for(const move of last){
      const result=await game.move(back?move.to:move.from,back?move.from:move.to);
      assert.ok(result.ok,result.message);
    }
    back=!back;
  }
  const policy=new WhiteStrategy(game.store);
  try{
    assert.ok(game.halfmoves===92 || game.halfmoves===93,"the first White decision after the threshold");
    const proposal=await policy.propose(game);
    assert.ok(proposal.ok,proposal.reason);
    assert.equal(proposal.marchStage,"clock-pawn");
    assert.deepEqual(proposal.from,clockPawnPosition(manifest,game.history));
    assert.ok((await policy.play(game,proposal)).ok);
    assert.equal(game.halfmoves,0);
  }finally{policy.dispose();}
});
