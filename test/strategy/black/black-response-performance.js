import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame,lockPlaybackMove} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {presetStore} from "../../helpers/march-replay.js";
import {MachineStrategy,ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";
import {mainLineDefenseRules,prepareMainLineDefenseRules,registerThreatRules,trackedActor,registerRulesForQueen,defenseHistory,
  bishopRulesForTargets,bishopRulesFrom,registerRulesForPawn,liveDefenseRules,prepareLiveDefenseRules} from "../../../src/strategy/black/main-line-defense.js";

test("indexed register cues, long sight lines, leaks and bishop diagonals retain authored order",()=>{
  const rules=Array.from({length:160},(_,i)=>({actor:{piece:"bishopsB"},start:[0,i],to:[100,i],cue:[0,i]}));
  const far=Number.MAX_SAFE_INTEGER;
  const register={actor:{piece:"queensB"},edge:{to:{ray:"JA"}},cue:[far,far-5],
    instance:{state:[3],defenseTargets:{registerPawn:[far-1,far-1]},square:()=>[9,22]}};
  rules.splice(42,0,register);
  const other={...register,instance:{...register.instance,state:[4]}};
  rules.splice(120,0,other);
  const check=(at,leaks=[])=>registerRulesForQueen(rules,at,leaks);
  assert.deepEqual(check([far,far-5]),[register,other],"Exact cue");
  assert.deepEqual(check([-4,-4]),[register,other],"A remote pawn on the same diagonal");
  assert.deepEqual(check([9,17]),[register,other],"Reachable gate approach on the same file");
  assert.deepEqual(check([2,4],[{point:[2,8],part:[0,0,0,[4]]}]),[other],"Only the leak's owning state");
  assert.deepEqual(check([3,5]),[]);
  assert.deepEqual(registerRulesForPawn(rules,[far-1,far-1]),[register,other]);
  assert.deepEqual(bishopRulesFrom(rules,new Set(["0,80","0,3"])).map(rule=>rule.start),[[0,3],[0,80]]);
  assert.deepEqual(bishopRulesForTargets(rules,[[90,24],[110,24]]).map(rule=>rule.to),[[100,14],[100,34]]);
});

test("a reachable leak selects only its named diagonal and follows register movement and Undo",async()=>{
  const queen=[6,0],register=[2,2];
  const manifest={markers:{whiteQueenStart:queen,registerQueens:[register]},states:[],
    registerRays:{A:[[0,0,1,1]],B:[[0,1,1,1]]}};
  const game=new SparseGame({manifest,staticPieceAt:()=>null,firstOccupiedOnSegment:()=>null});
  const make=(ray,cue)=>({actor:{piece:"queensB"},edge:{to:{ray}},cue,
    instance:{manifest,state:[3],line:{registerIndex:0}}});
  const primary=make("A",[7,3]),parallel=make("B",[6,1]),due=make("B",queen);
  const rules=[primary,...Array.from({length:140},()=>parallel),due];
  const leaks=[{point:[6,6],part:[0,0,0,[3]]}];
  const check=async expected=>{
    const selected=registerRulesForQueen(rules,queen,leaks,game);
    assert.deepEqual(selected,expected);
    assert.deepEqual(await registerThreatRules(game,selected,queen,leaks),await registerThreatRules(game,rules,queen,leaks));
  };
  await check([due]);
  game.turn="B";
  assert.ok(game.recordedMove(register,[2,3],"queensB").ok);
  await check([primary,due]);
  assert.ok(game.undo());
  await check([due]);
});

test("interactive defense indexing can cancel without publishing a prefix and preserves synchronous order",async()=>{
  const instance={line:{actors:{guard:{piece:"bishopsB",start:"0"}},nodes:{
    a:{edges:[{actor:"stateQueen",to:"1",next:"b"}]},b:{edges:[{actor:"guard",to:"2"}]},
    c:{edges:[{actor:"stateQueen",to:"3",next:"d"}]},d:{edges:[{actor:"guard",to:"4"}]},
  }},square:name=>[Number(name),0]};
  const live={active:{instance}},reference={active:{instance}};
  let current=true,yields=0;
  assert.equal(await prepareMainLineDefenseRules(live,()=>{current=false;},()=>current),null);
  const rules=await prepareMainLineDefenseRules(live,()=>{yields++;},()=>true);
  assert.ok(yields>0);
  assert.deepEqual(rules.map(rule=>rule.cue),[[1,0],[3,0]]);
  assert.deepEqual(rules,mainLineDefenseRules(reference));
  assert.equal(mainLineDefenseRules(live),rules);
  assert.equal(await prepareMainLineDefenseRules(live,()=>assert.fail("A completed index is reused"),()=>true),rules);
  const shared={active:{instance}};
  let completed;
  const interactive=await prepareMainLineDefenseRules(shared,()=>{completed=mainLineDefenseRules(shared);},()=>true);
  assert.equal(interactive,completed);
});

test("translated defense lookups preserve order, duplicate cues, cancellation and distant diagonals",async()=>{
  const line={squares:{at:[0,0],from:[1,1],to:[2,2],cue:[4,0]},actors:{
    gate:{piece:"bishopsB",start:"from"},register:{piece:"queensB",external:true},
  },nodes:{
    a:{edges:[{actor:"stateQueen",to:"at",next:"b"}]},
    b:{edges:[{actor:"gate",to:"to"},{actor:"gate",to:"to"},{actor:"register",to:"cue"}]},
    c:{edges:[{actor:"stateQueen",to:"cue",next:"d"}]},d:{edges:[{actor:"gate",to:"from"}]},
  }};
  let bound=0;
  const instances=Array.from({length:160},(_,i)=>{
    const origin=[i*15,-i*14];
    return {origin,line,square(name){
      if(name==="from"||name==="to")bound++;
      return line.squares[name].map((n,j)=>origin[j]+n);
    }};
  });
  const playback={machine:true,states:new Map(instances.map((s,i)=>[i,s])),active:{instance:instances[91]},
    parts:new Map([[0,[...instances,{...instances[42]}]]])};
  let current=true;
  assert.equal(await prepareLiveDefenseRules(playback,()=>{current=false;},()=>current),null);
  const index=await prepareLiveDefenseRules(playback,()=>{},()=>true);
  assert.equal(liveDefenseRules(playback),index);
  assert.equal(bound,0,"Preparing the live index should not bind distant bishops");
  const starts=new Set(["1,1","631,-587","1366,-1273"]);
  const selected=bishopRulesFrom(index,starts);
  assert.equal(selected.length,6);
  assert.equal(selected[0].instance,instances[91],"The active instance precedes its ordinary placement");
  assert.ok(bound<=8,"Only the selected starts and an overlapping copy are expanded");
  const full=mainLineDefenseRules(playback);
  assert.deepEqual(selected,bishopRulesFrom(full,starts));
  let visits=0;
  index.placements=new Proxy(index.placements,{get(rows,k){
    if(typeof k==="string" && /^\d+$/.test(k))visits++;
    return rows[k];
  }});
  const targets=[[0,0],[650,-604],[0,0]];
  assert.deepEqual(bishopRulesForTargets(index,targets),bishopRulesForTargets(full,targets));
  assert.ok(visits<20,"A local threat should not revisit every component placement");
  const far=Number.MAX_SAFE_INTEGER;
  for(const p of [[0,0],[650,-604],[1367,-1272],[far,-far+4],[far,far-29]]){
    assert.deepEqual(bishopRulesForTargets(index,[p]),bishopRulesForTargets(full,[p]));
    assert.deepEqual(registerRulesForQueen(index,p,[]),registerRulesForQueen(full,p,[]));
  }
});

test("register-pawn indexing retains only original targets and rechecks actual threats",async()=>{
  const opponent=new ReviewedBlackOpponent({}),queen=[0,0];
  let targets=[[2,0],[0,3]],reads=0;
  const game={store:{},slidingRayLimits:async()=>targets.map(blockerSquare=>({capture:true,distance:1,blockerSquare})),
    pieceAt:async()=>"pawnsB"};
  const rule=point=>({actor:{piece:"queensB"},instance:{get defenseTargets(){reads++;return {registerPawn:point};}}});
  opponent.fiftyRule=async()=>null;
  opponent.defenseRules=[rule([2,0])];
  assert.deepEqual(await opponent.criticalThreats(game,queen),[[2,0]]);
  targets=[[0,3]];
  assert.deepEqual(await opponent.criticalThreats(game,queen),[]);
  assert.equal(reads,1);
  opponent.defenseRules=[rule([0,3])];
  assert.deepEqual(await opponent.criticalThreats(game,queen),[[0,3]]);
  assert.equal(reads,2);
});

test("the loose-pawn check sees a Black capture target across a construction join",async()=>{
  const manifest={bounds:{minX:0,maxX:4,minY:0,maxY:4},chunkSize:16,maxComponentWidth:3,maxComponentHeight:4,
    markers:{whiteQueenStart:[0,0],registerQueens:[]},chunks:{"0,0":{file:"memory"}},states:[],lines:[],registerRays:{}};
  const templates=[{source:"local",width:3,height:3,pieces:[[2,2,"pawnsW"]]},
    {source:"above",width:2,height:1,pieces:[[0,0,"pawnsW"]]}];
  const store=new PositionStore(manifest,templates,"",{"0,0":[[0,0,0,0],[1,1,2,3]]});
  const game=new SparseGame(store),placement={source:"local",part:[0,0,0,0],origin:[0,0]};
  let lookups=0;
  const strategy={store,entriesFor(){lookups++;return [];}};
  const check=()=>MachineStrategy.prototype.context.call(strategy,game,placement,()=>true,{mobilePawnsOnly:true});
  await check();
  assert.equal(lookups,0,"The pawn is blocked by its upper neighbor");
  game.dynamic.set("3,3","bishopsB");
  await check();
  assert.equal(lookups,1,"The adjacent Black bishop requires consulting the signed pawn policy");
});

test("the signed loose-pawn review keeps both diagonal captures outside an INC cap",async()=>{
  const game=new SparseGame(await presetStore("four-state-machine-fifty"));
  const raw=await readFile(new URL("../../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
  const opponent=new ReviewedBlackOpponent(new MachineStrategy(game.store,raw));
  const near=[110,35],from=[109,35];
  assert.equal(await game.pieceAt(...from),"pawnsW");
  assert.equal(await opponent.hasLoosePawn(game,near),false);
  for(const to of [[108,36],[110,36]]){
    assert.equal(await game.pieceAt(...to),null);
    game.dynamic.set(to.join(),"queensB");
    assert.ok(await game.validatePattern("pawnsW",from,to,"queensB"));
    assert.equal(await opponent.hasLoosePawn(game,near),true);
    game.dynamic.set(to.join(),"queensW");
    assert.equal(await opponent.hasLoosePawn(game,near),false);
    game.dynamic.delete(to.join());
  }
});

test("unaligned register cues do not load distant board squares",async()=>{
  const manifest={markers:{whiteQueenStart:[0,0],registerQueens:[[100,100]],registerSquaresByRegister:[]},registerRays:{R:[]},states:[]};
  const game=new SparseGame({manifest});
  game.pieceAt=async()=>{throw new Error("An unaligned trigger must not load its component");};
  let rayLookups=0;
  Object.defineProperty(manifest.registerRays,"JA",{get(){rayLookups++;return [];}});
  const rules=Array.from({length:1000},(_,i)=>({
    actor:{piece:"queensB"},cue:[20+i,5000],edge:{to:{ray:"JA"}},
    instance:{manifest,state:[i],line:{registerIndex:0},defenseTargets:{registerPawn:[20+i,5001]},square:()=>[20+i,5002]},
  }));
  assert.deepEqual(await registerThreatRules(game,rules,[0,0],[{point:[5,5],part:[0,0,0,[1001]]}]),[]);
  assert.equal(rayLookups,0,"The reachable leak belongs to a different state");
  // Bishop identity tracing must not construct a register/state snapshot.
  const bishopGame={history:[{from:[1,1],to:[2,2],piece:"bishopsB"}],store:{get manifest(){throw new Error("Unneeded snapshot");}}};
  assert.deepEqual(trackedActor({start:[1,1],actor:{piece:"bishopsB"}},bishopGame),[2,2]);
});

test("one bishop departure does not replay the history for every stationary gate",async()=>{
  const game=new SparseGame({manifest:{markers:{whiteQueenStart:[0,0],registerQueens:[]},registerRays:{},states:[],fiftyMoveRule:false}});
  const shifted=Array.from({length:64},(_,i)=>({
    line:{actors:{bishop:{piece:"bishopsB",start:"2"}},nodes:{
      a:{edges:[{actor:"stateQueen",to:"1",next:"b"}]},b:{edges:[{actor:"bishop",to:"2"}]},
    }},square:name=>[i+10,Number(name)],
  }));
  const playback={parts:new Map([[0,shifted]])};
  let visits=0;
  game.history.push({get from(){visits++;return [1,1];},to:[2,2],piece:"bishopsB"});
  const opponent=new ReviewedBlackOpponent({});
  game.slidingRayLimits=async()=>[];
  opponent.guarded=async()=>true;
  assert.equal(await opponent.prescribedDefense(game,playback,[0,0],()=>true),null);
  assert.ok(visits<10,"Unrelated native origins should share one departure check");
});

test("a certificate keeps sibling positions independent and forks only at branch points",async t=>{
  const game=new SparseGame({manifest:{},staticPieceAt:()=>null});
  game.turn="B";
  game.dynamic.set("1,1","kingsB");
  game.dynamic.set("8,8","kingsW");
  const opponent=new ReviewedBlackOpponent({});
  const node=(piece,from,to,...children)=>({move:{piece,from,to,captured:null},children});
  const preview={nodes:[null,
    node("kingsB",[1,1],[1,2],2,3),
    node("kingsW",[8,8],[8,7],4),
    node("kingsW",[8,8],[7,8],5),
    node("kingsB",[1,2],[2,2]),
    node("kingsB",[1,2],[1,1]),
  ]};
  const context={world:p=>p,approvedPolicy:true};
  const verify=()=>opponent.verifyCertificate(game,preview,context,null,()=>true);
  const before=game.snapshot(),copies=t.mock.method(SparseGame.prototype,"restore");
  assert.ok(await verify(),opponent.verificationIssue);
  assert.equal(copies.mock.callCount(),2,"one private board for each leaf");
  preview.nodes[5].move.to=[6,1];
  assert.equal(await verify(),false,"the last continuation must still be checked");
  assert.deepEqual(game.snapshot(),before);
  assert.equal(game.history.length,0);
});

test("a long defense history tracks original pawns and bishops across captures, replacements and edits",()=>{
  const game=new SparseGame({manifest:{}});
  game.compactUndo=true;
  const play=(piece,from,to,captured)=>{
    assert.ok(game.recordedMove(from,to,piece,captured).ok);
    lockPlaybackMove(game.history.at(-1));
  };
  const wait=()=>{
    play("kingsW",[20,20],[20,21]);play("kingsB",[30,30],[30,31]);
    play("kingsW",[20,21],[20,20]);play("kingsB",[30,31],[30,30]);
  };
  for(let i=0;i<255;i++)wait();
  play("pawnsW",[0,0],[0,1]);play("bishopsB",[2,3],[1,2]);
  play("pawnsW",[3,0],[3,1]);play("bishopsB",[9,3],[8,2]);
  const first=defenseHistory(game.history);
  assert.deepEqual(first.position([0,0],"pawnsW"),[0,1]);
  assert.deepEqual(first.position([2,3],"bishopsB"),[1,2]);
  play("pawnsW",[0,1],[1,2],"bishopsB");play("bishopsB",[8,2],[9,3]);
  play("pawnsW",[3,1],[3,2]);play("bishopsB",[4,3],[3,2],"pawnsW");
  for(let i=0;i<255;i++)wait();
  const after=defenseHistory(game.history);
  assert.deepEqual(after.position([0,0],"pawnsW"),[1,2]);
  assert.equal(after.position([3,0],"pawnsW"),null);
  const query=[10,11];
  assert.deepEqual(after.position(query,"pawnsW"),[10,11]);
  query[0]=0;
  assert.deepEqual(after.position([10,11],"pawnsW"),[10,11]);
  assert.deepEqual(after.position([0,0],"bishopsB"),[0,0]);
  assert.deepEqual(after.position([0,0],"pawnsW"),[1,2]);
  const bishop=start=>trackedActor({start,actor:{piece:"bishopsB"}},game);
  assert.equal(bishop([2,3]),null);
  assert.deepEqual(bishop([4,3]),[3,2]);
  play("kingsW",[20,20],[20,21]);play("bishopsB",[3,2],[2,3]);
  assert.equal(bishop([2,3]),null,"An arrival at the original seat is a different bishop");
  assert.deepEqual(bishop([4,3]),[2,3]);
  const retained=game.history[1021];
  game.history[1021]=game.history[1];
  assert.deepEqual(bishop([2,3]),[2,3],"Revalidate earlier immutable slots even with the same tail");
  game.history[1021]={...retained,to:[1,4]};
  assert.deepEqual(bishop([2,3]),[1,4]);
  game.history[1021].to=[1,2];
  assert.equal(bishop([2,3]),null);
});

test("a retreat replays the editable tail and detects a replaced lock crossing in an earlier block",async()=>{
  const manifest={markers:{whiteQueenStart:[0,0]},overview:{components:[[0,-4,-6]]}};
  const game=new SparseGame({manifest,templates:[{source:"transitions/bishop_lock.txt",width:9,height:17}],
    staticPieceAt:(x,y)=>x===1&&y===3?"bishopsB":null,firstOccupiedOnSegment:()=>null});
  game.compactUndo=true;
  const play=(piece,from,to)=>{
    assert.ok(game.recordedMove(from,to,piece).ok);
    lockPlaybackMove(game.history.at(-1));
  };
  play("queensW",[0,0],[0,4]);
  play("kingsB",[30,30],[30,31]);
  for(let i=2;i<1024;i+=2){
    const y=i%4?20:21;
    play("kingsW",[20,y],[20,41-y]);
    play("kingsB",[30,51-y],[30,y+10]);
  }
  play("queensW",[0,4],[0,0]);
  const opponent=new ReviewedBlackOpponent({});
  const check=()=>opponent.closeRetreatedLock(game,{deviation:{index:1024}});
  defenseHistory(game.history);
  for(let i=0;i<2;i++)assert.deepEqual((await check()).to,[0,2]);
  const original=game.history[2];
  game.history[2]=game.history[1024];
  assert.equal(await check(),null,"The original queen already returned before the deviation");
  game.history[2]=original;
  assert.deepEqual((await check()).to,[0,2]);
  game.history[1024]={...game.history[1024],to:[0,3]};
  assert.equal(await check(),null);
});

test("locked shuttles, Undo and a replacement branch preserve the bishop that actually opened",async()=>{
  const squares={left:[0,0],near:[1,0],closed:[2,0],open:[3,1],passed:[4,0],far:[0,3],out:[1,4]};
  const manifest={markers:{whiteQueenStart:squares.left,registerQueens:[]},registerRays:{},states:[],fiftyMoveRule:false};
  const initial=new Map([["0,0","queensW"],["2,0","bishopsB"],["0,3","bishopsB"]]);
  const game=new SparseGame({manifest,staticPieceAt:(x,y)=>initial.get([x,y].join())??null,firstOccupiedOnSegment:()=>null});
  game.compactUndo=true;
  const instance={square:name=>squares[name],line:{actors:{gate:{piece:"bishopsB",start:"closed"}},nodes:{
    a:{edges:[{actor:"stateQueen",to:"near",next:"b"}]},b:{edges:[{actor:"gate",to:"open"}]},
    c:{edges:[{actor:"stateQueen",to:"passed",next:"d"}]},d:{edges:[{actor:"gate",to:"closed"}]},
  }}};
  const playback={active:{instance}},opponent=new ReviewedBlackOpponent({});
  const check=()=>opponent.prescribedDefense(game,playback,game.history.at(-1).to,()=>true);
  const play=(from,to)=>{
    assert.ok(game.recordedMove(squares[from],squares[to],game.turn==="W"?"queensW":"bishopsB").ok);
    lockPlaybackMove(game.history.at(-1));
  };
  for(let i=0;i<1024;i++){
    play("left","near");play("far","out");play("near","left");play("out","far");
  }
  play("left","near");
  assert.equal(await check(),null);
  const cross=async()=>{
    play("closed","open");play("near","passed");
    const reply=await check();
    assert.equal(reply?.ok,true,reply?.reason);
    assert.deepEqual([reply.from,reply.to],[squares.open,squares.closed]);
    assert.equal(game.undo()&&game.undo(),true);
  };
  await cross();
  play("far","out");play("near","left");
  assert.equal(await check(),null,"The replacement branch leaves the gate in place");
  assert.equal(game.undo()&&game.undo(),true);
  play("closed","open");play("near","left");
  assert.equal(await check(),null,"An opening without a forward passage must stay open");
  assert.equal(game.undo()&&game.undo(),true);
  await cross();

  // Put the opening and crossing in a completed block. Two legal ways
  // to reach the same square leave the same bishop away from its seat.
  squares.above=[4,1];squares.detour=[3,2];
  play("closed","open");
  const index=game.history.length;
  play("near","passed");play("far","out");play("passed","above");
  for(let i=0;i<256;i++){
    play("out","far");play("above","passed");play("far","out");play("passed","above");
  }
  assert.deepEqual((await check())?.to,squares.closed);
  assert.deepEqual((await check())?.to,squares.closed);
  const a=game.history[index],b=game.history[index+2];
  game.history[index]={...a,to:squares.detour};
  game.history[index+2]={...b,from:squares.detour};
  assert.equal(await check(),null,"The bypass does not justify a restoration");
  game.history[index]=a;game.history[index+2]=b;
  assert.deepEqual((await check())?.to,squares.closed);
});

test("defense probes reuse unchanged rays and invalidate only rays affected by the tested move",async()=>{
  const pieces=new Map([["0,0","queensW"],["2,0","bishopsB"],["10,0","pawnsB"],["0,10","pawnsB"]]);
  const store={manifest:{bounds:{minX:-20,maxX:20,minY:-20,maxY:20},kings:{white:[],black:[]},fiftyMoveRule:false},
    staticPieceAt:async(x,y)=>pieces.get(`${x},${y}`)??null};
  let queries=0;
  store.firstOccupiedOnRay=store.firstOccupiedOnSegment=async(from,to,removed=new Set(),dynamic=new Map())=>{
    queries++;const distance=Math.max(...to.map((v,i)=>Math.abs(v-from[i]))),direction=to.map((v,i)=>Math.sign(v-from[i]));
    for(let n=1;n<distance;n++){
      const [x,y]=from.map((v,i)=>v+n*direction[i]),k=`${x},${y}`;
      const piece=dynamic.get(k)??(removed.has(k)?null:pieces.get(k));if(piece)return{x,y,piece,distance:n};
    }return null;
  };
  const game=new SparseGame(store);game.turn="B";
  const before=await game.slidingRayLimits([0,0],"queensW");assert.equal(queries,8);
  const opponent=new ReviewedBlackOpponent({});opponent.wait=async()=>({ok:true,from:[2,0],to:[3,1]});
  opponent.guarded=async probe=>{
    const rays=await probe.slidingRayLimits([0,0],"queensW");
    assert.equal(rays.find(r=>r.dx===1&&r.dy===0).distance,10,"The moved bishop no longer blocks the pawn");
    assert.equal(rays.find(r=>r.dx===0&&r.dy===1).distance,10);
    assert.notEqual(probe.rayCache,game.rayCache);return true;
  };
  assert.equal((await opponent.safeWait(game,null)).ok,true);
  assert.equal(queries,10,"One move-path check and only one invalidated queen ray");
  assert.deepEqual(await game.slidingRayLimits([0,0],"queensW"),before,"The real position's cached rays are unchanged");
});

test("a wait only copies its opening for a live threat, then checks the exact defender history",async()=>{
  const manifest={bounds:{minX:0,maxX:12,minY:0,maxY:12},chunkSize:128,chunks:{"0,0":{}},lines:[],
    maxComponentWidth:13,maxComponentHeight:13,kings:{white:[],black:[[2,2]]},
    markers:{whiteQueenStart:[9,7],registerQueens:[]},registerRays:{},states:[]};
  const pieces=[[2,2,"kingsB"],[9,7,"queensW"],[8,5,"bishopsB"],[4,7,"pawnsB"]];
  const game=new SparseGame(new PositionStore(manifest,[{source:"wait",width:13,height:13,pieces}],"",{"0,0":[[0,0,0,0]]}));
  for(let n=0;n<516;n++){
    const [x,y,piece]=n%2?[8,5,"bishopsB"]:[9,7,"queensW"],step=n%4<2?0:1;
    assert.ok(game.recordedMove([x+step,y+step],[x+1-step,y+1-step],piece).ok);
    lockPlaybackMove(game.history[n]);
  }
  assert.ok((await game.move([9,7],[8,7])).ok);
  const opponent=new ReviewedBlackOpponent({}),wait={ok:true,from:[2,2],to:[2,3]};
  let threatened=false,checks=0;
  opponent.criticalThreats=async(probe,queen)=>{
    assert.deepEqual(queen,[8,7]);
    assert.equal(probe.history.length,1);
    assert.deepEqual(probe.history[0].to,wait.to);
    assert.equal(await probe.pieceAt(2,3),"kingsB");
    return threatened?[[4,7]]:[];
  };
  opponent.pawnGuarded=async probe=>{
    checks++;
    assert.deepEqual(probe.history.slice(0,-1),game.history);
    assert.deepEqual(probe.history.at(-1).to,wait.to);
    return false;
  };
  assert.ok((await opponent.checkWait(game,wait)).ok);
  threatened=true;
  assert.equal((await opponent.checkWait(game,wait)).ok,false);
  assert.equal(checks,1);
  assert.equal(game.history.length,517);
  assert.equal(await game.pieceAt(2,2),"kingsB");
});

test("a king wait checks each candidate once and retries both on a changed board",async()=>{
  const manifest={bounds:{minX:0,maxX:9,minY:0,maxY:9},chunkSize:128,chunks:{"0,0":{}},lines:[],
    maxComponentWidth:10,maxComponentHeight:10,kings:{white:[],black:[[2,2]]}};
  const templates=[{source:"closed",width:10,height:10,pieces:[[2,2,"kingsB"],[6,6,"bishopsB"]]}];
  const game=new SparseGame(new PositionStore(manifest,templates,"",{"0,0":[[0,0,0,0]]}));
  game.turn="B";
  const opponent=new ReviewedBlackOpponent({}),checked=[];
  opponent.nextLock=async()=>({from:[7,7],to:[6,6]});
  opponent.guarded=async probe=>{
    checked.push(probe.history.at(-1).to);
    assert.deepEqual(game.history,[]);
    return true;
  };
  game.dynamic.set("7,3","rooksW");
  assert.deepEqual((await opponent.safeWait(game,null)).to,[2,1]);
  assert.deepEqual(checked,[[2,3],[2,1]]);
  checked.length=0;
  game.dynamic.delete("7,3");
  assert.deepEqual((await opponent.safeWait(game,null)).to,[2,3]);
  assert.deepEqual(checked,[[2,3]]);
});

test("Halting Game Simulator replies stay local and close the next lock after an entrance-pipe wait",async t=>{
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  const root=new URL("../../../src/data/positions/game-simulator/",import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",root)));
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const raw=await readFile(new URL("../../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
  const game=new SparseGame(new PositionStore(manifest,templates,root.href.replace(/\/$/,"")));
  const playback=await MachinePlayback.attach(game,{validateMoves:false});
  for(let i=0;i<20;i++)assert.equal((await playback.next()).ok,true);
  const instance=playback.active.instance,queen=instance.square("down-right-1");
  assert.equal(playback.choices[0].edge.to,"down-right-2");
  assert.deepEqual(game.history.at(-1).from,instance.square("down-right-beta"),"The bishop has just opened this gate");
  assert.notEqual(queen[0],instance.square("down-right-beta")[0],"The entrance file is still before the horizontal crossing");
  const deviation=await game.move(queen,[queen[0],queen[1]+1]);
  assert.equal(deviation.ok,true,deviation.message);
  const exit=instance.square("exit-upper-2"),lock=manifest.overview.components.find(part=>
    templates[part[0]].source==="transitions/bishop_lock.txt" && part[1]+4===exit[0] && part[2]>exit[1]
    && part[3].includes(instance.state[0]));
  assert.ok(lock,"The current state's upcoming transition entrance supplies the lock");
  let pieceQueries=0,rayQueries=0;
  const pieceAt=game.store.staticPieceAt.bind(game.store),ray=game.store.firstOccupiedOnRay.bind(game.store);
  game.store.staticPieceAt=(...args)=>{pieceQueries++;return pieceAt(...args);};
  game.store.firstOccupiedOnRay=(...args)=>{rayQueries++;return ray(...args);};
  const strategy=new MachineStrategy(game.store,raw);
  const lookup=t.mock.method(strategy,"at");
  const opponent=new ReviewedBlackOpponent(strategy),start=performance.now();
  const reply=await opponent.propose(game,playback);
  assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,[lock[1]+5,lock[2]+9]);
  assert.deepEqual(reply.to,[lock[1]+4,lock[2]+8]);
  assert.match(reply.reason,/Close the next bishop lock/);
  assert.ok(pieceQueries<300,`${pieceQueries} point queries must not grow with irrelevant state defenses`);
  assert.equal(rayQueries,24,"Eight rays at the White king and state queen, then eight at the Black king after the lock closes");
  assert.ok(lookup.mock.calls.every(({arguments:[,target]})=>String(target)!==String(game.history.at(-1).to)),
    "An unattacked state queen needs no sacrifice certificate lookup");
  assert.ok(game.store.linePieceLoci.size < manifest.lines.length,
    "A local reply should expand only the generated pipe lines it queries");
  assert.equal((await opponent.play(game,reply)).ok,true);
  assert.equal(await game.pieceAt(...instance.square("down-right-alpha")),"bishopsB","The unpassed local gate stays open");
  assert.equal((await opponent.play(game,reply)).ok,false,"A fast response still rejects stale proposals");
  t.diagnostic(`521-state reply ${(performance.now()-start).toFixed(0)} ms, ${pieceQueries} point queries`);
});

test("a certified sacrifice on the simulator bypasses the global defense catalogue",async t=>{
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(url)))}));
  const root=new URL("../../../src/data/positions/game-simulator/",import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",root)));
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const raw=await readFile(new URL("../../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
  const game=new SparseGame(new PositionStore(manifest,templates,root.href.replace(/\/$/,"")));
  const playback=await MachinePlayback.attach(game,{validateMoves:false});
  for(let i=0;i<40;i++)assert.ok((await playback.next()).ok);
  const departure=await game.move([65934,-220346],[65926,-220346]);
  assert.ok(departure.ok,departure.message);
  t.mock.method(playback.instructions,"values",()=>assert.fail("The sacrifice has no surviving state-queen threats to index"));
  const opponent=new ReviewedBlackOpponent(new MachineStrategy(game.store,raw));
  const reply=await opponent.propose(game,playback);
  assert.ok(reply.startCertificate,reply.reason);
  assert.deepEqual(reply.from,[65930,-220350]);
  assert.deepEqual(reply.to,[65926,-220346]);
  assert.ok((await opponent.play(game,reply)).ok);
  assert.equal(game.history.at(-1).captured,"queensW");
});
