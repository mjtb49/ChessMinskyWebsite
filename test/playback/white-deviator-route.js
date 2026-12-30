import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {machineSnapshot} from "../../src/playback/abstract-machine.js";
import {SparseGame} from "../../src/chess/game.js";
import {clockPawnPosition,MachinePlayback} from "../../src/playback/machine-line.js";
import {MachineStrategy,ReviewedBlackOpponent} from "../../src/strategy/black/machine-strategy.js";
import {PositionStore} from "../../src/chess/position-store.js";
import {ProgrammedPlay} from "../../src/playback/programmed-play.js";
import {whitePieceAttackersAfter} from "../../src/strategy/white/white-mainline-continuation.js";
import {WhiteStrategy} from "../../src/strategy/white/white-strategy.js";

const read=path=>readFile(new URL("../../src/data/"+path,import.meta.url),"utf8");
const reviews=await read("reviews/component-redesign-reviews.json");
const {templates}=JSON.parse(await read("templates.json"));
const boards=new Map();

async function start(id,prefix=0,whiteCount=null){
  if(!boards.has(id)){
    const directory="positions/"+id+"/",manifest=JSON.parse(await read(directory+"manifest.json"));
    const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async([key,chunk])=>
      [key,JSON.parse(await read(directory+chunk.file))])));
    const store=new PositionStore(manifest,templates,"",chunks);
    boards.set(id,{store,strategy:new MachineStrategy(store,reviews)});
  }
  const {store,strategy}=boards.get(id),game=new SparseGame(store);
  const playback=await MachinePlayback.attach(game,{requireWhiteInput:whiteCount!==null});
  const black=new ReviewedBlackOpponent(strategy),white=new WhiteStrategy(store);
  const controls=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,blackFor:()=>black,whiteFor:()=>white});
  for(let n=0;n<prefix;n++){
    if(playback.needsWhiteInput)assert.ok(playback.confirmWhiteInput(whiteCount).ok);
    const result=await playback.next();assert.ok(result.ok,result.message);
  }
  return {game,playback,controls,black};
}

async function playAs(f,kind,from,to){
  const action=await f.controls.refresh();
  assert.equal(action.kind,kind,action.reason);assert.ok(action.ok,action.reason);
  if(from)assert.deepEqual(action.from,from,action.reason);
  if(to)assert.deepEqual(action.to,to,action.reason);
  const played=await f.controls.move();
  assert.ok(played.ok,played.message);
  const move=f.game.history.at(-1);
  assert.equal(f.controls.isDummyMove(move),kind==="dummy");
  return move;
}

async function manual(f,from,to){
  await f.controls.refresh();
  const played=await f.controls.move(from,to);
  assert.ok(played.ok,played.message);
}

function queen(f){return machineSnapshot(f.game.store.manifest,f.game.history).positions[0];}

// An independent, unperturbed machine supplies the ordered marks. The Black
// pieces on the deviated board always choose their actual prescribed replies.
for(const [id,prefix,firstMove,marks,fallbackPiece] of [
  ["four-state-machine",2,"short",33,"kingsW"],
  ["small-inc",10,"short",37,"pawnsW"],
  ["small-dec",18,"short",33,"pawnsW"],
  ["four-state-machine-fifty",0,"clock pawn",42,"kingsW"],
])test(id+" follows the state-queen marks up to its physically closed bishop lock",async()=>{
  const f=await start(id,prefix),reference=await start(id,prefix);
  const intended=await f.controls.refresh();
  const deviation=firstMove==="short"?intended.from:clockPawnPosition(f.game.store.manifest,[]);
  const to=firstMove==="short"?deviation.map((x,i)=>x+Math.sign(intended.to[i]-x)):[deviation[0],deviation[1]+1];
  await manual(f,deviation,to);
  const lock=await playAs(f,"response");
  assert.equal(lock.piece,"bishopsB");
  for(let n=0;n<marks;n++){
    while(reference.playback.choices[0]?.piece!=="queensW"){
      const result=await reference.playback.next();assert.ok(result.ok,result.message);
    }
    const mark=reference.playback.choices[0].to;
    if(id==="four-state-machine-fifty"&&queen(f).join()==="506,50"&&mark.join()==="506,23"){
      // Enter JZDEC horizontally. Its first visit decides the branch even
      // when a later visit to the same mark follows a changed register value.
      for(const side of [[506,24],[505,23]]){
        await manual(f,queen(f),side);await playAs(f,"response");
      }
    }
    const from=queen(f),frameLength=f.game.history.length;
    const action=await f.controls.refresh();
    assert.equal(action.kind,"dummy");
    assert.equal(action.piece,"queensW","Stopped before mark "+mark+" after "+n+" queen moves: "+action.reason);
    assert.deepEqual(action.from,from);assert.deepEqual(action.to,mark);
    assert.deepEqual(await whitePieceAttackersAfter(f.game,action),[]);
    assert.equal(await f.controls.refresh(),action);
    assert.equal(f.game.history.length,frameLength);
    const played=await f.controls.move();assert.ok(played.ok,played.message);
    assert.equal(f.controls.evaluate().firstDeviator,"W");
    const recorded=await reference.playback.next();assert.ok(recorded.ok,recorded.message);
    await playAs(f,"response");
  }
  while(reference.game.turn==="B")assert.ok((await reference.playback.next()).ok);
  const last=queen(f),next=reference.playback.choices[0].to;
  assert.equal(last[0],lock.to[0]);assert.equal(last[0],next[0]);
  assert.ok(lock.to[1]>Math.min(last[1],next[1])&&lock.to[1]<Math.max(last[1],next[1]));
  assert.equal(await f.game.pieceAt(...lock.to),"bishopsB");
  for(let n=0;n<2;n++){
    const wait=await playAs(f,"dummy");
    assert.equal(wait.piece,fallbackPiece);
    assert.deepEqual(queen(f),last,"A blocked route must not send the state queen back and forth");
    await playAs(f,"response");
  }
  if(id==="four-state-machine-fifty"){
    assert.equal(f.game.history.filter(move=>move.piece==="queensW").length,44);
    // With the lock still closed, the king remains the first waiting choice
    // even at the clock threshold. Run the real responses to the actual draw.
    for(let turns=0;turns<50&&!f.game.outcome;turns++){
      const wait=await playAs(f,"dummy");assert.equal(wait.piece,"kingsW");
      if(!f.game.outcome)await playAs(f,"response");
    }
    assert.equal(f.game.outcome?.reason,"fifty-move");
    assert.equal(f.controls.evaluate().kind,"outcome");
  }
});

test("crossing the JZDEC entrance commits its nonzero exit even after R3 becomes zero",async()=>{
  const f=await start("four-state-machine");
  const {game,playback,black}=f,register=()=>machineSnapshot(game.store.manifest,game.history).registers[2];
  assert.equal(register(),1);
  await manual(f,queen(f),[506,66]);
  const lock=await playAs(f,"response");
  assert.deepEqual(lock.to,[330,44]);
  for(let n=0;n<40&&register()!==0;n++){
    await playAs(f,"dummy");
    await playAs(f,"response");
  }
  assert.equal(register(),0);
  await playAs(f,"dummy");
  for(const opponent of [black,new ReviewedBlackOpponent(black.strategy)]){
    assert.deepEqual(await opponent.nextLock(game,playback),{from:lock.from,to:lock.to});
  }
});

test("a sideways departure can rejoin the previous mark before going forward, including after Undo",async()=>{
  const f=await start("four-state-machine",2),from=[506,23],next=[492,23];
  for(const side of [[506,24],[505,22]]){
    await manual(f,from,side);await playAs(f,"response");
    assert.equal(await f.game.validatePattern("queensW",side,next,null),false);
    const back=await playAs(f,"dummy",side,from);assert.equal(back.piece,"queensW");
    await playAs(f,"response");await playAs(f,"dummy",from,next);
    while(f.game.history.length>2)assert.ok(f.game.undo());
    f.controls.invalidate();
    assert.equal((await f.controls.refresh()).kind,"mainline");
  }
});

test("a second manual deviation can rejoin in two safe queen moves on the live board",async()=>{
  const f=await start("four-state-machine",2),home=[506,23],mark=[492,23],first=[506,24],second=[504,22];
  await manual(f,home,first);await playAs(f,"response");
  assert.deepEqual((await f.controls.refresh()).to,home);
  await manual(f,first,second);await playAs(f,"response");
  for(const point of [home,mark])assert.equal(await f.game.validatePattern("queensW",second,point,null),false);
  const bend=await playAs(f,"dummy",second);assert.equal(bend.piece,"queensW");
  await playAs(f,"response");await playAs(f,"dummy",bend.to,mark);

  // Undo inside the same deviation. Choosing the other branch must discard
  // the two-move detour even though the first deviating move still exists.
  while(f.game.history.length>4)assert.ok(f.game.undo());
  f.controls.invalidate();
  await playAs(f,"dummy",first,home);
  await playAs(f,"response");await playAs(f,"dummy",home,mark);
});

for(const [prefix,excursion] of [
  [74,[[543,301],[538,296],[540,296]]],
  [20,[[469,-735],[468,-734],[468,-720],[474,-714],[479,-714]]],
])test("the state queen returns after a "+excursion.length+"-step excursion",async()=>{
  const f=await start("four-state-machine",prefix);
  const {from:previousMark,to:nextMark}=await f.controls.refresh();
  for(const to of excursion){
    await manual(f,queen(f),to);await playAs(f,"response");
  }
  const away=queen(f);
  for(const to of [previousMark,nextMark])assert.equal(await f.game.validatePattern("queensW",away,to,null),false);
  const visited=new Set([away.join()]);
  for(let turn=0;turn<=excursion.length;turn++){
    const step=await f.controls.refresh();
    assert.equal(step.piece,"queensW",step.reason);assert.deepEqual(step.from,queen(f));
    assert.deepEqual(await whitePieceAttackersAfter(f.game,step),[]);
    assert.equal(visited.has(step.to.join()),false,"Repeated square during the return");
    visited.add(step.to.join());
    await playAs(f,"dummy",step.from,step.to);await playAs(f,"response");
    if(queen(f).join()===nextMark.join())break;
  }
  assert.deepEqual(queen(f),nextMark);
});

test("an immediately closed lock leaves the White king to shuttle on consecutive turns",async()=>{
  const f=await start("four-state-machine"),king=f.game.store.manifest.kings.white[0];
  const nearby=[king[0],king[1]+1],mark=(await f.controls.refresh()).to,from=queen(f);
  await manual(f,king,nearby);
  const block=await playAs(f,"response");assert.equal(block.piece,"bishopsB");
  assert.equal(block.to[0],from[0]);assert.equal(block.to[0],mark[0]);
  assert.equal(await f.game.validatePattern("queensW",from,mark,null),false);
  await playAs(f,"dummy",nearby,king);await playAs(f,"response");await playAs(f,"dummy",king,nearby);
});

test("an approved sacrifice leaves the White king to wait while Black retains the actual certificate",async()=>{
  const f=await start("four-state-machine",2),landing=f.game.history.at(-1).from;
  await manual(f,queen(f),landing);
  const capture=await playAs(f,"response",null,landing);
  assert.equal(capture.captured,"queensW");assert.equal(queen(f),null);
  assert.equal((await playAs(f,"dummy")).piece,"kingsW");
  await playAs(f,"response");
  assert.equal(f.controls.evaluate().firstDeviator,"W");
});

test("the BLACK input mark defended by R1 cannot be used as a White dummy",async()=>{
  const f=await start("small-black-io",34);
  await manual(f,[100,-70],[101,-70]);await playAs(f,"response");
  await playAs(f,"dummy",[101,-70],[114,-70]);await playAs(f,"response");
  const from=queen(f),to=[118,-74],move={from,to,piece:"queensW",captured:null};
  assert.ok(await f.game.validatePattern(move.piece,from,to,null));
  const attacks=await whitePieceAttackersAfter(f.game,move);
  assert.ok(attacks.some(a=>a.piece==="queensB"&&a.from.join()==="122,-70"));
  const fallback=await playAs(f,"dummy");
  assert.equal(fallback.piece,"pawnsW");assert.deepEqual(queen(f),from);
});

for(const [count,branch,marks] of [
  [1,"white-continue",[[22,114],[80,172],[94,172]]],
  [2,"white-repeat",[[22,104],[39,104],[39,121]]],
])test("WHITE input keeps its confirmed "+branch+" choice through a deviation",async()=>{
  const f=await start("small-white-io",86,count);
  assert.equal((await f.controls.refresh()).edge.id,branch);
  const side=[22,105];
  await manual(f,[22,90],side);await playAs(f,"response",[20,92],[22,94]);
  for(const to of [[22,104],[22,114]]){
    assert.ok(await f.game.validatePattern("queensW",side,to,null));
    assert.deepEqual(await whitePieceAttackersAfter(f.game,{piece:"queensW",from:side,to,captured:null}),[]);
  }
  for(const to of marks){
    await playAs(f,"dummy",queen(f),to);await playAs(f,"response");
  }
  if(branch==="white-repeat"){
    const length=f.game.history.length,from=queen(f);
    for(const alternative of [[144,121],[146,121]]){
      await manual(f,from,alternative);await playAs(f,"response");
      await playAs(f,"dummy",alternative,[154,121]);await playAs(f,"response");
      while(f.game.history.length>length)assert.ok(f.game.undo());
      f.controls.invalidate();
    }
  }
});

test("the independent clock pawn buys time for a safe queen advance at 98 quiet halfmoves",async()=>{
  const f=await start("four-state-machine-fifty");
  const king=f.game.store.manifest.kings.white[0],near=[king[0],king[1]+1],forward=(await f.controls.refresh()).to;
  for(let n=0;n<49;n++){
    await manual(f,n%2?near:king,n%2?king:near);await playAs(f,"response");
  }
  assert.equal(f.game.halfmoves,98);
  const pawn=clockPawnPosition(f.game.store.manifest,f.game.history),from=queen(f);
  await playAs(f,"dummy",pawn,[pawn[0],pawn[1]+1]);
  assert.equal(f.game.halfmoves,0);await playAs(f,"response");await playAs(f,"dummy",from,forward);
});
