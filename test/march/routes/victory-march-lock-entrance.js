import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {publishedFourStateBoard} from "../../../tools/march/probes/probe-four-state-interiors.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {SparseGame,lockPlaybackMove} from "../../../src/chess/game.js";
import {preparePieceHistory} from "../../../src/chess/piece-origins.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {marchMoveAllowed} from "../../../src/march/victory-march.js";
import {marchConfinementCheck,marchHistoryFailure} from "../../../src/march/victory-march-history.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";

const lead=[242,86],entrance=[242,84],pawn=[243,85];
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
async function blackWait(game){
  const y=await game.pieceAt(25,18)==="kingsB"?18:19;
  assert.ok((await game.move([25,y],[25,37-y])).ok);
}

async function playedFormation(){
  const {store,id}=await publishedFourStateBoard(true);
  const library=expandFourStateMarch(JSON.parse(await readFile(new URL("../../../src/data/march-four-interiors.json",import.meta.url))));
  const challenges=m=>same(m.from,lead)&&same(m.to,entrance)&&m.piece==="queensW";
  const record=library.games.find(g=>g.position===id&&g.moves.some(challenges));
  assert.ok(record,"The four-state examples include an upper lock assault from the WHITE-input exit.");
  const game=new SparseGame(store);
  for(const m of [...library.positions[id].mainline.slice(0,record.prefix),...record.moves.slice(0,record.moves.findIndex(challenges))]){
    assert.ok((await game.move(m.from,m.to)).ok);
  }
  return game;
}
const starting=playedFormation();
async function lockFormation(){
  const original=await starting,game=new SparseGame(original.store);
  game.restore(original.snapshot());game.history=[...original.history];
  return {game,policy:new WhiteStrategy(original.store)};
}

for(const wait of [false,true])test(`a lock pawn taking on (242,84) must be immediately recaptured, Black wait ${wait}`,async()=>{
  const {game,policy}=await lockFormation();
  try{
    const offer=await policy.propose(game);
    assert.ok(offer.ok,offer.reason);
    assert.deepEqual([offer.from,offer.to],[lead,entrance]);
    assert.ok((await policy.play(game,offer)).ok);
    if(wait){
      await blackWait(game);
      const reserve=await policy.propose(game);
      assert.ok(reserve.ok,reserve.reason);
      assert.ok((await policy.play(game,reserve)).ok);
      assert.equal(await game.pieceAt(...entrance),"queensW");
    }
    assert.ok((await game.move(pawn,entrance)).ok);
    const reply=await policy.propose(game);
    assert.ok(reply.ok,reply.reason);
    assert.deepEqual([reply.to,reply.captured],[entrance,"pawnsB"]);
    if(!wait){
      assert.ok((await game.move([242,88],[242,87])).ok);
      const violation=await marchHistoryFailure(game,await victoryMarchState(game),()=>true,await policy.worldInvariants());
      assert.equal(violation?.status,"march-lock-recapture-missed");
      game.undo();
      const restored=await policy.propose(game);
      assert.ok(restored.ok,restored.reason);
      assert.deepEqual(restored.to,entrance);
      assert.ok((await policy.play(game,restored)).ok);
    }else assert.ok((await policy.play(game,reply)).ok);
    assert.equal(await game.pieceAt(...entrance),reply.piece);
  }finally{policy.dispose();}
});

test("the predicted and played lock captures check both physical identities after a long approach",async()=>{
  const game=await playedFormation();
  while(game.history.length<512){
    for(const [from,to] of [[lead,[242,87]],[[242,87],lead]]){
      assert.ok((await game.move(from,to)).ok);
      await blackWait(game);
    }
  }
  assert.ok((await game.move(lead,entrance)).ok);
  for(const ply of game.history)lockPlaybackMove(ply);
  for(const played of [false,true]){
    if(played){
      assert.ok((await game.move(pawn,entrance)).ok);
      lockPlaybackMove(game.history.at(-1));
    }
    const lookup=preparePieceHistory(game.history),seen=[];
    const witness=marchConfinementCheck({
      async changedPositionViolation(board,changed,history,isCurrent,strict,setup,index){
        const {piece,from,to}=history.at(-1);
        assert.ok(index?.matches(history));
        assert.deepEqual(changed,[from,to]);
        assert.equal(await board.pieceAt(...to),piece);
        assert.deepEqual(index.originAt(to,piece),piece==="pawnsB"?pawn:lookup.originAt(from,piece));
        seen.push(piece);
      },
      captureViolation(){},actorMoveViolation(){},newlyEnabledPawnViolation(){}
    });
    const length=game.history.length;
    assert.equal(await witness(game,[played?pawn:lead,entrance],game.history,()=>true,{lookup}),null);
    assert.deepEqual(seen,["pawnsB","queensW"]);
    assert.equal(game.history.length,length);
    assert.equal(await game.pieceAt(...entrance),played?"pawnsB":"queensW");
  }
});

test("a distant escort must keep the original lock exchange defended while Black waits",async()=>{
  const {game,policy}=await lockFormation();
  try{
    assert.ok((await game.move(lead,entrance)).ok);
    for(const [from,to] of [[[242,90],[242,104]],[[242,88],[242,100]],[[242,100],[241,101]]]){
      await blackWait(game);
      assert.ok((await game.move(from,to)).ok);
    }
    await blackWait(game);
    const from=[242,104],to=[243,104],move={from,to,piece:"queensW",captured:null};
    assert.ok(await game.validatePattern(move.piece,from,to,null));
    const invariants=await policy.worldInvariants(),march=await victoryMarchState(game);
    assert.equal(await marchHistoryFailure(game,march,()=>true,invariants),null);
    assert.equal(await marchMoveAllowed(game,move,march,{invariants,travelling:true}),false);
  }finally{policy.dispose();}
});

test("the same upper lock challenge is unsafe if both reserve queens are missing",async()=>{
  const {game,policy}=await lockFormation();
  try{
    const snap=game.snapshot();
    for(const rank of [88,90]){
      const p=[242,rank];assert.equal(await game.pieceAt(...p),"queensW");
      snap.dynamic.delete(p.join());snap.removed.add(p.join());
    }
    const history=game.history.slice();game.restore(snap);game.history=history;
    assert.equal(await marchMoveAllowed(game,{from:lead,to:entrance,piece:"queensW",captured:null},await victoryMarchState(game),
      {invariants:await policy.worldInvariants(),travelling:true}),false);
  }finally{policy.dispose();}
});
