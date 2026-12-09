import assert from "node:assert/strict";
import test from "node:test";
import {appendPieceHistory,preparePieceHistory,preparePieceHistoryForDecision} from "../../src/chess/piece-origins.js";

const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
function forward(moves,at,piece,end){
  for(let i=0;i<end&&at;i++){
    const move=moves[i];
    if(same(move.from,at))at=move.piece===piece?move.to:null;
    else if(same(move.to,at)&&move.captured)at=null;
  }
  return at;
}
function backward(moves,at,piece,end){
  for(let i=end-1;i>=0&&at;i--){
    const move=moves[i];
    if(same(move.to,at))at=move.piece===piece&&!move.deploy?move.from:null;
    else if(same(move.from,at))at=null;
  }
  return at;
}
function followMatching(moves,at,piece,end){
  for(let i=0;i<end&&at;i++){
    const m=moves[i];
    if(same(m.from,at)&&m.piece===piece)at=m.to;
    else if(same(m.to,at)&&m.captured===piece)at=null;
  }
  return at;
}

test("piece origins and positions match physical replay across captures, Undo, replacements and in-place edits",()=>{
  const squares=Array.from({length:21},(_,i)=>[i-8,-2*i]);
  const pieces=["queensB","bishopsB","queensW","pawnsW"];
  const history=Array.from({length:1141},(_,i)=>({
    from:[...squares[(i*5+Math.floor(i/14))%20]],
    to:[...squares[(i*2+Math.floor(i/9))%20]],
    piece:pieces[i%4],captured:i%3===0?pieces[(i+2)%4]:null,
  }));
  // Capture an original and later fill its square with an identical piece.
  history[1111]={from:[40,45],to:[44,45],piece:"queensB",captured:"queensW"};
  history[1112]={from:[44,45],to:[42,47],piece:"queensB",captured:null};
  history[1113]={from:[40,49],to:[44,45],piece:"queensW",captured:null};
  const check=(h,end=h.length)=>{
    const lookup=preparePieceHistory(h,end);
    assert.ok(lookup);
    for(const square of [...squares,[40,45],[44,45],[42,47],[40,49]])for(const piece of pieces){
      assert.deepEqual(lookup.positionOf(square,piece),forward(h,square,piece,end));
      assert.deepEqual(lookup.matchingPositionOf(square,piece),followMatching(h,square,piece,end));
      assert.deepEqual(lookup.originAt(square,piece),backward(h,square,piece,end));
    }
    return lookup;
  };
  const original=check(history);
  const capture={from:[42,47],to:[44,45],piece:"queensB",captured:"queensW"};
  const after=appendPieceHistory(history,capture,original);
  assert.ok(after.lookup.matches(after.history));
  assert.deepEqual(after.lookup.originAt([44,45],"queensB"),[40,45]);
  assert.deepEqual(after.lookup.matchingPositionOf([40,45],"queensB"),[44,45]);
  assert.equal(after.lookup.positionOf([40,49],"queensW"),null);
  assert.equal(appendPieceHistory(history.slice(),capture,original).lookup,null);
  assert.equal(appendPieceHistory(history,{...capture,deploy:true},original).lookup,null);
  const king=appendPieceHistory(after.history,{from:[51,0],to:[51,1],piece:"kingsB"},after.lookup);
  assert.equal(king.lookup.lastKing,after.history.length);
  check(history,513);
  check(history.slice(0,1043));
  history[4].to[0]+=7;
  history[900]={...history[900],piece:"pawnsB",captured:"queensB"};
  check(history);
  assert.deepEqual(original.positionOf([40,45],"queensB"),[42,47]);
  const answer=original.originAt([42,47],"queensB");answer[0]=0;
  assert.deepEqual(original.originAt([42,47],"queensB"),[40,45]);
  const deployed=history.slice();deployed[33]={...deployed[33],deploy:true};
  assert.equal(preparePieceHistory(deployed),null);
  history[74].from=null;
  assert.equal(preparePieceHistory(history),null);
});

test("a cold piece history yields and discards a cancelled or concurrently edited prefix",async()=>{
  const make=()=>Array.from({length:5000},()=>({from:[1,2],to:[2,3],piece:"queensB",captured:null}));
  const first=make();let current=true;
  assert.equal(await preparePieceHistoryForDecision(first,()=>current,async()=>{current=false;}),null);
  const second=make();
  assert.equal(await preparePieceHistoryForDecision(second,()=>true,async()=>{second[0].to=[9,9];}),null);
  assert.ok(preparePieceHistory(second));
});
