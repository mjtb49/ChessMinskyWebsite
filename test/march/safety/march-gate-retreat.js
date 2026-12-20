import assert from "node:assert/strict";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {presetStore} from "../../helpers/march-replay.js";

// A bishop takes the upper wall pawn before the state queen completes
// the lower release. Its partner returns to the defended gate while the
// native queens are busy moving the upper-wall vacancy.
const store=await presetStore("universal");
async function setup(t,ply){
  const game=new SparseGame(store),playback=await MachinePlayback.attach(game,{requireWhiteInput:true});
  const white=new WhiteStrategy(store);
  t.after(()=>white.dispose());
  while(game.history.length<ply){
    if(playback.needsWhiteInput)assert.ok(playback.confirmWhiteInput(1).ok);
    const step=await playback.next(null,playback.needsInput?{value:13,squareOffset:3}:null);
    assert.ok(step.ok,step.message);
  }
  const play=async()=>{
    const proposal=await white.propose(game);
    assert.ok(proposal.ok,proposal.reason);
    const result=await white.play(game,proposal);assert.ok(result.ok,result.message);
    return proposal;
  };
  return {game,play,white};
}

for(const [ply,type] of [[7,"start"],[107,"ordinary"]]){
  test("a returning bishop cannot use the abandoned breach of the "+type+" clock",async t=>{
    const {game,play,white}=await setup(t,ply);
    const [x,y]=game.history.at(-1).to;
    const at=(a,b)=>[x+a-4,y+b-14];
    const black=async(a,b,c,d)=>{
      const result=await game.move(at(a,b),at(c,d));assert.ok(result.ok,result.message);
    };
    await black(12,26,10,24);
    assert.deepEqual((await play()).to,at(7,11));
    await black(10,24,7,27);
    const release=await play();
    assert.equal(release.captured,"bishopsB");
    assert.deepEqual(release.from,at(6,28));
    await black(13,27,13,26);await play();
    await black(13,26,13,25);await play();
    await black(14,10,10,14);
    const retreat=await play();
    assert.equal(retreat.marchStage,"guard-breach");
    assert.deepEqual(retreat.from,at(7,11));
    assert.deepEqual(retreat.to,at(5,13));
    // Black can enter the vacancy, change targets or retreat. Verify the
    // recapture, then branch on the same board after Undo.
    await black(10,14,7,11);
    const reply=await play();
    assert.equal(reply.captured,"bishopsB");
    assert.deepEqual(reply.from,retreat.to);
    assert.deepEqual(reply.to,retreat.from);
    game.undo();game.undo();
    await black(10,14,11,15);
    const guardian=await play();
    assert.equal(guardian.captured,"bishopsB");
    assert.deepEqual(guardian.to,at(11,15));
    game.undo();game.undo();game.undo();
    // Ignoring the attack still fails the original confinement check.
    assert.ok((await game.move(at(9,28),at(8,28))).ok);
    await black(10,14,7,11);
    const missed=await white.propose(game);
    assert.equal(missed.ok,false);
    assert.equal(missed.status,"march-confinement-violation");
  });
}

// The upper critical pawn lies on the bishop's side of the partition.
// The state queen crosses back into her approach pocket to guard it.
for(const [ply,file,side] of [[23,68,-1],[1423,34,1]]){
  test("a JZ state queen returns to her original pocket from the critical pawn on file "+(file+3*side),async t=>{
    const {game,play}=await setup(t,ply);
    const [x,y]=game.history.at(-1).to,bishop=game.history.at(-2);
    const at=(a,b)=>[x+a-file,y+b-55];
    const black=async(from,to)=>{
      const step=await game.move(from,to);
      assert.ok(step.ok,step.message);
    };
    await black(at(27,19),at(27,18));
    const breach=(await play()).to;
    assert.deepEqual(breach,at(file+3*side,52));
    await black(at(24,52),at(23,51));
    assert.deepEqual((await play()).from,at(22,50));
    await black(bishop.to,bishop.from);
    const retreat=await play();
    assert.equal(retreat.marchStage,"guard-breach");
    assert.deepEqual(retreat.from,breach);
    assert.deepEqual(retreat.to,at(file+side,54));
    await black(bishop.from,breach);
    const reply=await play();
    assert.deepEqual(reply.from,retreat.to);
    assert.deepEqual(reply.to,breach);
    assert.equal(reply.role,"gate-bishop-capture");
  });
}

// The two JZ exit bishops return from different distances. An unrelated
// register attack and a rook sacrifice activate a wall far from either
// exit. The state queen still belongs to the gate where she took the pawn.
for(const [ply,entrance,sign] of [[33,66,-1],[1433,22,1]]){
  test("the original state queen covers JZ's exit on file "+entrance,async t=>{
    const {game,play}=await setup(t,ply);
    const [x,y]=game.history.at(-1).to;
    const bishop=game.history.at(-2);
    const at=(a,b)=>[x+a-entrance,y+b-18];
    const black=async(from,to)=>{
      const step=await game.move(from,to);
      assert.ok(step.ok,step.message);
    };
    await black([-175,-289342],[-175,-289340]);
    const breach=(await play()).to;
    assert.deepEqual(breach,at(entrance+3*sign,15));
    await black(at(24,52),at(23,51));
    assert.deepEqual((await play()).from,at(22,50));
    await black(bishop.to,bishop.from);
    const guard=await play();
    assert.equal(guard.marchStage,"guard-breach");
    assert.deepEqual(guard.from,breach);
    assert.deepEqual(guard.to,at(entrance+sign,17));
    await black(bishop.from,breach);
    const reply=await play();
    assert.deepEqual(reply.from,guard.to);
    assert.deepEqual(reply.to,breach);
    assert.equal(reply.role,"gate-bishop-capture");
  });
}
