import assert from "node:assert/strict";
import test from "node:test";
import {SparseGame,lockPlaybackMove} from "../../src/chess/game.js";
import {appendPieceHistory,pieceHistoryTrail,checkpointPieceHistory,preparePieceHistory,preparePieceHistoryForDecision} from "../../src/chess/piece-origins.js";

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
  const history=Array.from({length:5237},(_,i)=>({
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
  for(const end of [0,1,511,512,1111,1112,1114,2047,2048,2049,4096,5119,5120,5236,5237]){
    for(const at of [...squares,[42,47],[44,45]])for(const piece of pieces)
      assert.deepEqual(original.originBefore(at,piece,end),backward(history,at,piece,end));
  }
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
  history[2048].to[0]--;
  history[4095].captured="queensW";
  check(history);
  assert.deepEqual(original.positionOf([40,45],"queensB"),[42,47]);
  const answer=original.originAt([42,47],"queensB");answer[0]=0;
  assert.deepEqual(original.originAt([42,47],"queensB"),[40,45]);
  const deployed=history.slice();deployed[33]={...deployed[33],deploy:true};
  assert.equal(preparePieceHistory(deployed),null);
  history[74].from=null;
  assert.equal(preparePieceHistory(history),null);
});

test("short invariant lookaheads borrow only the verified locked prefix, including its last king move",()=>{
  const game=new SparseGame({manifest:{}});
  game.compactUndo=true;
  for(let i=0;i<4609;i++){
    const piece=i%2?"kingsB":"queensW";
    assert.ok(game.recordedMove([i,0],[i,1],piece).ok);
    lockPlaybackMove(game.history[i]);
  }
  const {history}=game,prior=history.slice(),lookup=preparePieceHistory(history);
  const cut=lookup.prefix(4608,true);
  assert.ok(cut.lookup.matches(cut.history));
  assert.equal(Array.isArray(cut.history),false);
  assert.equal(cut.lookup.lastKing,4607);
  assert.equal(cut.lookup.touched([4608,1]),false);
  assert.equal(lookup.touched([0,0]),true);
  assert.equal(lookup.touched([4608,1]),true);
  assert.equal(lookup.touched([4609,1]),false);
  const take={from:[1,1],to:[2,1],piece:"kingsB",captured:"queensW"};
  const reply={from:[4,1],to:[5,2],piece:"queensW"};
  const a=appendPieceHistory(history,take,lookup,true);
  const b=appendPieceHistory(a.history,reply,a.lookup,true);
  assert.equal(Array.isArray(a.history),false);
  assert.ok(a.lookup.matches(a.history));
  assert.ok(b.lookup.matches(b.history));
  assert.equal(b.lookup.matches(a.history),false);
  assert.equal(b.lookup.touched([5,2]),true);
  history[2048]=history[0];
  history.pop();
  assert.deepEqual([...cut.history],prior.slice(0,4608));
  assert.equal(cut.history.at(-1),prior[4607]);
  assert.deepEqual([...b.history],[...prior,take,reply]);
  assert.equal(b.history.at(2048),prior[2048]);
  assert.equal(b.history.at(-1),reply);
  assert.equal(b.history.at(b.lookup.lastKing),take);
  assert.equal(b.history.at(b.history.length),undefined);
  assert.deepEqual(b.lookup.originAt(reply.to,reply.piece),[4,0]);
  const landing=b.lookup.prefix(b.history.length-1,true);
  assert.equal(landing.history,a.history);
  assert.ok(landing.lookup.matches(landing.history));
  assert.equal(landing.history.at(2048),prior[2048]);
  assert.deepEqual(landing.lookup.originAt(reply.from,reply.piece),[4,0]);
  assert.equal(landing.lookup.touched(reply.to),false);
  assert.equal(b.lookup.prefix(b.history.length-1),null,"A writable prefix cannot borrow a read-only view");
  assert.equal(b.lookup.prefix(b.history.length-2,true),null);
  assert.equal(a.lookup.prefix,undefined,"Never retain the mutable public history as a shared view");
  const edited=prior.slice();
  edited[2048]={from:[10,1],to:[11,1],piece:"queensW"};
  const fallback=appendPieceHistory(edited,take,preparePieceHistory(edited),true);
  assert.ok(Array.isArray(fallback.history));
  assert.deepEqual(fallback.history,[...edited,take]);
});

test("multi-step projections retain one private line per trail and freeze the prefix for nested checks",()=>{
  const game=new SparseGame({manifest:{}});
  game.compactUndo=true;
  for(let i=0;i<4096;i++){
    assert.ok(game.recordedMove([i,0],[i,1],i%2?"kingsB":"queensW").ok);
    lockPlaybackMove(game.history.at(-1));
  }
  const {history}=game,lookup=preparePieceHistory(history);
  const a=pieceHistoryTrail(history,lookup),b=pieceHistoryTrail(history,lookup);
  const first={from:[0,1],to:[1,1],piece:"queensW",captured:"kingsB"};
  const next={from:[1,1],to:[5,5],piece:"queensW"};
  const sibling={from:[3,1],to:[3,2],piece:"kingsB"};
  const start=a(first),other=b(sibling),end=a(next);
  assert.equal(end.history,start.history);
  assert.ok(!start.lookup.matches(end.history));
  assert.ok(end.lookup.matches(end.history));
  assert.deepEqual(end.lookup.originAt([5,5],"queensW"),[0,0]);
  assert.equal(end.lookup.positionOf([1,0],"kingsB"),null);
  assert.deepEqual(other.lookup.positionOf([1,0],"kingsB"),[1,1]);
  assert.equal(other.lookup.lastKing,4096);assert.equal(end.lookup.lastKing,4095);
  assert.equal(history.length,4096);assert.deepEqual(other.history,[...history,sibling]);
  const check=appendPieceHistory(end.history,sibling,end.lookup,true);
  assert.equal(Array.isArray(check.history),false);
  end.history[128]=first;end.history.pop();
  assert.equal(check.history.at(128),history[128]);
  assert.deepEqual([...check.history].slice(-3),[first,next,sibling]);
  const mutable=history.slice();mutable[0]={...history[0]};
  const unsealed=pieceHistoryTrail(mutable,preparePieceHistory(mutable))(first);
  assert.ok(Array.isArray(appendPieceHistory(unsealed.history,next,unsealed.lookup,true).history));
});

test("bulk origin checks at activation preserve simultaneous exchanges, captures and edited branches",async()=>{
  const move=(x,y,piece="queensW",captured=null)=>({from:[x,0],to:[y,0],piece,captured});
  const history=Array.from({length:8196},(_,i)=>move(20+i%2,21-i%2));
  history.splice(0,3,move(1,2),move(4,5),move(8,9,"rooksB"));
  history.splice(2047,4,move(2,3),move(3,10),move(5,3),move(10,5));
  history.splice(4095,3,move(9,3,"rooksB","queensW"),move(5,10),move(10,8));
  history.splice(8192,2,move(8,10),move(3,2,"rooksB"));
  const edited=history.slice();
  edited[2047]=move(-1,3);
  for(const rows of [history,edited,history]){
    const index=preparePieceHistory(rows);
    const appended=appendPieceHistory(rows,move(10,11),index);
    const check=()=>{
      for(const {history:h,lookup} of [{history:rows,lookup:index},appended])
        for(let x=-1;x<=22;x++)for(const p of ["queensW","rooksB"])
          assert.deepEqual(lookup.originAt([x,0],p),backward(h,[x,0],p,h.length));
    };
    check();
    let yields=0;
    await index.prepareOrigins(1024,()=>yields<2,async()=>{yields++;});
    assert.equal(yields,2);
    check();
    await appended.lookup.prepareOrigins(1024,()=>true,async()=>{yields++;});
    assert.ok(yields>2);
    check();
    await index.prepareOrigins(1024,()=>true,()=>assert.fail("same verified prefix"));
  }
});

test("a decision can check the previous ply without carrying over the last capture or king move",()=>{
  const history=Array.from({length:4608},(_,i)=>({from:[i,0],to:[i+1,0],piece:"queensB"}));
  history.push({from:[9,7],to:[9,6],piece:"kingsB"},{from:[4608,0],to:[4609,1],piece:"queensB",captured:"pawnsW"});
  const full=preparePieceHistory(history);
  const first=full.prefix(4608),prior=full.prefix(4609);
  assert.equal(first.lookup.lastKing,-1);
  assert.equal(prior.lookup.lastKing,4608);
  assert.ok(prior.lookup.matches(prior.history));
  assert.equal(prior.lookup.matches(history.slice(0,-1)),false);
  assert.deepEqual(prior.lookup.positionOf([4609,1],"pawnsW"),[4609,1]);
  assert.equal(full.positionOf([4609,1],"pawnsW"),null);
  assert.deepEqual(prior.lookup.originAt([4608,0],"queensB"),[0,0]);
  assert.deepEqual(full.originAt([4609,1],"queensB"),[0,0]);
  assert.equal(full.prefix(4607),null);
  history.pop();
  assert.equal(full.prefix(4608),null);
});

test("cached recorded blocks distinguish a continuous state queen, other queens and edited replies",()=>{
  const game=new SparseGame({manifest:{}}),origin=[0,0],history=game.history;
  game.compactUndo=true;
  for(let i=0;i<4200;i++){
    const piece=i%2?"bishopsB":"queensW",x=Math.floor(i/2);
    assert.ok(game.recordedMove([x,i%2],[x+1,i%2],piece).ok);
    lockPlaybackMove(history.at(-1));
    if(history.length%2048===0)checkpointPieceHistory(history);
  }
  const check=(h=history)=>{
    const index=preparePieceHistory(h);
    for(const [at,piece] of [[origin,"queensW"],[[0,1],"bishopsB"],[[2100,0],"queensW"]]){
      assert.deepEqual(index.positionOf(at,piece),forward(h,at,piece,h.length));
      assert.deepEqual(index.matchingPositionOf(at,piece),followMatching(h,at,piece,h.length));
      assert.deepEqual(index.originAt(at,piece),backward(h,at,piece,h.length));
    }
    return index.quietPrefix(origin);
  };
  assert.deepEqual(check(),{length:4200,queen:[2100,0]});
  const withResponse=history.slice();
  withResponse[3000]={...withResponse[3000],whiteResponse:{release:{}}};
  assert.deepEqual(check(withResponse),{length:3000,queen:[1500,0]});
  const branch=history.slice();
  branch[2048]=history[14];  // Different queen starts in a previously indexed interval.
  assert.deepEqual(check(branch),{length:2048,queen:[1024,0]});
  assert.deepEqual(check(),{length:4200,queen:[2100,0]});
  assert.equal(preparePieceHistory(history).quietPrefix([1,0]),null);
});

test("a cold piece history yields and discards a cancelled or concurrently edited prefix",async()=>{
  const make=()=>Array.from({length:5000},()=>({from:[1,2],to:[2,3],piece:"queensB",captured:null}));
  const first=make();let current=true;
  assert.equal(await preparePieceHistoryForDecision(first,()=>current,async()=>{current=false;}),null);
  const second=make();
  assert.equal(await preparePieceHistoryForDecision(second,()=>true,async()=>{second[0].to=[9,9];}),null);
  assert.ok(preparePieceHistory(second));
});

test("alternating between a march activation and the current position reuses both checked prefixes",async()=>{
  const history=Array.from({length:8704},(_,i)=>({from:[i,0],to:[i+1,0],piece:"queensB",captured:null}));
  const checkpoints=async end=>{
    let yields=0;
    const lookup=await preparePieceHistoryForDecision(history.slice(0,end),()=>true,async()=>{yields++;});
    return {origin:lookup.originAt([end,0],"queensB"),yields};
  };
  for(const end of [8192,8704])assert.ok((await checkpoints(end)).yields>0);
  for(const end of [8192,8704,8192])assert.deepEqual(await checkpoints(end),{origin:[0,0],yields:0});
  history[250].from[1]=7;
  for(const end of [8192,8704]){
    const {origin,yields}=await checkpoints(end);
    assert.ok(yields>0);
    assert.deepEqual(origin,[250,7]);
  }
});
