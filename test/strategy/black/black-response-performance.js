import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {MachineStrategy,ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";
import {mainLineDefenseRules,prepareMainLineDefenseRules,registerThreatRules,trackedActor,registerRulesForQueen,
  bishopRulesForTargets,bishopRulesFrom,registerRulesForPawn} from "../../../src/strategy/black/main-line-defense.js";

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
  opponent.criticalThreats=async()=>[];
  opponent.guarded=async()=>true;
  assert.equal(await opponent.prescribedDefense(game,playback,[0,0],()=>true),null);
  assert.ok(visits<10,"Unrelated native origins should share one departure check");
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
