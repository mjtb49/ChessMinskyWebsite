import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createGateDemo} from "../../../src/playback/component-demo.js";
import {WhiteStrategy,committedJzPlacement} from "../../../src/strategy/white/white-strategy.js";
import {playbackStatus} from "../../../src/playback/playback-status.js";
import {WhiteContinuation,WhiteReleasePlanner} from "../../../src/strategy/white/white-continuation.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {whiteReleaseInteriorTargets} from "../../../src/strategy/release/release-interior-targets.js";
import {classifyDeviationSquare,originalDeviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {portableReleaseRegions,releaseGeometryKey,releaseRegionsForTemplate} from "../../../src/strategy/white/release-region-geometry.js";
import {exposureDigest} from "../../../src/strategy/white/exposure-asset.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));

test("an outside register can guard the return after a bishop capture without preventing gate clearance",async()=>{
  for(const [source,start,guard,direction,via,target] of [
    ["state_blocks/gate_bottom_to_top.txt",[22,17],[13,18],[0,-1],null,[11,14]],
    ["state_caps/inc_state_top.txt",[110,40],[101,41],[0,-1],[104,40],[107,37]],
    ["transitions/diagonal_turn_r.txt",[15,15],[20,16],[-1,-1],[17,15],[16,14]],
    ["transitions/fifty_move_rule_gate.txt",[4,26],[13,27],[0,1],[10,26],[7,23]],
  ]){
    const tile=templates.find(t=>t.source===source),abs=([x,y])=>[100+x,200+y],queen=abs(start);
    const station=n=>queen.map((v,i)=>v+n*direction[i]),register=[station(70)[0]+5,station(70)[1]];
    const manifest={chunkSize:512,bounds:{minX:0,maxX:500,minY:0,maxY:500},maxComponentWidth:tile.width,maxComponentHeight:tile.height,
      chunks:{"0,0":{file:"memory"}},lines:[],states:[],markers:{whiteQueenStart:queen,registerQueens:[register]},kings:{white:[],black:[]}};
    const store=new PositionStore(manifest,[tile],"",{"0,0":[[0,0,100,200]]}),game=new SparseGame(store);
    game.turn="B";game.dynamic.set(queen.join(),"queensW");game.dynamic.set(register.join(),"queensB");
    const strategy=new WhiteStrategy(store);
    assert.ok((await game.move(abs(guard),abs([guard[0],guard[1]-1]))).ok);
    const bishop=await strategy.propose(game);
    assert.equal(bishop.captured,"bishopsB",source);
    assert.ok((await strategy.play(game,bishop)).ok);
    assert.ok((await game.move(register,station(70))).ok);
    let alternative=await strategy.propose(game);
    assert.ok(alternative.ok,alternative.reason);assert.deepEqual(alternative.from,bishop.to);
    if(via){
      assert.deepEqual(alternative.to,abs(via),source);
      assert.ok((await strategy.play(game,alternative)).ok);
      assert.ok((await game.move(station(70),station(71))).ok);
      alternative=await strategy.propose(game);
      game.undo();game.undo();
    }
    assert.deepEqual(alternative.to,abs(target),source);assert.equal(alternative.captured,"pawnsB");
    game.undo();
    assert.ok((await game.move(register,[register[0]+1,register[1]])).ok);
    const unguarded=await strategy.propose(game);
    assert.ok(unguarded.ok,unguarded.reason);assert.deepEqual(unguarded.to,queen,source);
    strategy.dispose();
  }
});

test("published release partitions preserve every square of the original JZ and clock regions",()=>{
  for(const source of ["state_blocks/jz.txt","transitions/fifty_move_rule_gate.txt"]){
    const tile=templates.find(t=>t.source===source),actual=originalDeviationRegions(tile);
    const portable=JSON.parse(JSON.stringify(portableReleaseRegions(actual)));
    assert.deepEqual(portable.interiorAreas,actual.interiorAreas);
    for(let x=-1;x<=tile.width;x++)for(let y=-1;y<=tile.height;y++)
      assert.equal(classifyDeviationSquare(portable,[x,y]),classifyDeviationSquare(actual,[x,y]),source+" "+[x,y]);
  }
});

test("release preparation verifies published bytes and falls back on the actual supplied template",async t=>{
  const tile=templates.find(t=>t.source==="state_blocks/jz.txt");
  for(const change of [{pieces:tile.pieces.slice(1)},{flags:{}},{gateBishopGroups:[]},{width:tile.width+1}])
    assert.notEqual(releaseGeometryKey({...tile,...change}),releaseGeometryKey(tile));
  const expected=portableReleaseRegions(originalDeviationRegions(tile));
  const bytes=new TextEncoder().encode(JSON.stringify(expected)),digest=await exposureDigest(bytes);
  const fingerprint=await exposureDigest(new TextEncoder().encode(releaseGeometryKey(tile)));
  const originalIndex=Object.getOwnPropertyDescriptor(globalThis,"PUBLISHED_RELEASE_REGIONS");
  t.after(()=>{
    if(originalIndex)Object.defineProperty(globalThis,"PUBLISHED_RELEASE_REGIONS",originalIndex);
    else delete globalThis.PUBLISHED_RELEASE_REGIONS;
  });
  globalThis.PUBLISHED_RELEASE_REGIONS={[fingerprint]:digest};
  let corrupt=false,calls=0;
  t.mock.method(globalThis,"fetch",async url=>{
    calls++;
    assert.ok(url.pathname.endsWith(digest+".json"));
    return new Response(corrupt?"{}":bytes);
  });
  const stock={...tile};
  assert.deepEqual(await releaseRegionsForTemplate(stock),expected);
  await releaseRegionsForTemplate(stock);
  corrupt=true;
  assert.deepEqual(await releaseRegionsForTemplate({...tile}),expected);
  const edited={...tile,pieces:tile.pieces.slice(1)};
  assert.deepEqual(await releaseRegionsForTemplate(edited),portableReleaseRegions(originalDeviationRegions(edited)));
  assert.equal(calls,2);
});

test("the WHITE repeat-gate worker gets its actual complete corridor only at the relevant phase",async()=>{
  const names=["transition_entrance_l_with_white_input","horizontal_white_input_connector","transition_exit_r_with_white_input"];
  const members=names.map(name=>templates.find(t=>t.source==="transitions/"+name+".txt"));
  const anchor=[0,0,100,200],placements=[anchor,[1,1,144,230],[2,1,188,230],[3,2,232,228]];
  const queen=[138,241],outside=[96,207],manifest={
    chunkSize:512,bounds:{minX:80,maxX:300,minY:180,maxY:300},maxComponentWidth:44,maxComponentHeight:60,
    chunks:{"0,0":{file:"memory"}},lines:[],states:[],markers:{whiteQueenStart:queen,registerQueens:[outside]},kings:{white:[],black:[]},
  };
  const store=new PositionStore(manifest,members,"",{"0,0":placements}),game=new SparseGame(store);
  game.dynamic.set(queen.join(),"queensW");
  const continuation=new WhiteContinuation(store);
  const [ex,ey,piece]=members[2].pieces.find(([, ,p])=>p==="pawnsB");
  game.removed.add([232+ex,228+ey].join());
  let request;
  continuation.planner.plan=async (board,options)=>{request={board,...options};return {ok:false,invariantFailure:true};};
  await continuation.propose(game);
  assert.deepEqual(request.interiorSetup.parts.map(p=>p.offset),[[0,0],[44,30],[88,30],[132,28]]);
  assert.deepEqual((await continuation.repeatGateGeometry(game,anchor,queen)).bounds,{minX:100,minY:200,maxX:275,maxY:259});
  const far=[132+ex,28+ey];
  assert.ok(request.interiorSetup.pieces.some(([x,y,p])=>x===far[0]&&y===far[1]&&p===piece));
  assert.equal(request.board.has(far.join()),false);
  assert.ok([...request.board.keys()].some(k=>Number(k.split(",")[0])>=132));
  assert.equal(await continuation.repeatGateGeometry(game,anchor,[122,211]),null);
  const atBishop=[137,242];
  assert.equal(await continuation.repeatGateGeometry(game,anchor,atBishop),null);
  const stateHistory=[
    {piece:"queensW",from:[139,242],to:[138,241],captured:"pawnsB"},
    {piece:"queensW",from:[138,241],to:[136,241]},
    {piece:"queensW",from:[136,241],to:atBishop,captured:"bishopsB"},
  ];
  assert.deepEqual((await continuation.repeatGateGeometry({history:stateHistory},anchor,atBishop)).bounds,{minX:100,minY:200,maxX:275,maxY:259});
  const partial=new WhiteContinuation(new PositionStore(manifest,members,"",{"0,0":placements.slice(0,3)}));
  assert.equal(await partial.repeatGateGeometry(game,anchor,queen),null);
  game.dynamic.set(outside.join(),"queensB");
  game.dynamic.set("167,240","queensB");
  await continuation.propose(game);
  assert.equal(request.board.get("67,40"),"queensB","inspect the physical register queen and the complete corridor");
});

test("a live release at a component join keeps original owners and the actual distant blockers in worker coordinates",async()=>{
  const tile=templates.find(t=>t.source==="state_blocks/jz.txt"),anchor=[0,0,100,200],second=[1,0,100+tile.width,200];
  const bounds={minX:98,minY:198,maxX:anchor[2]+tile.width+1,maxY:anchor[3]+tile.height+1};
  const manifest={chunkSize:512,maxComponentWidth:tile.width,maxComponentHeight:tile.height,chunks:{"0,0":{file:"memory"}},lines:[]};
  const external={source:"single_pieces/test-knight.txt",width:1,height:1,pieces:[[0,0,"knightsW"]]};
  const translated=([x,y])=>[second[2]+x,second[3]+y],local=([x,y])=>[x-anchor[2],y-anchor[3]];
  const store=new PositionStore(manifest,[tile,external],"",{"0,0":[anchor,second,[2,1,...translated([34,52])]]}),game=new SparseGame(store);
  game.turn="B";
  const continuation=new WhiteContinuation(store);
  async function current(){
    const interiorSetup=structuredClone(await continuation.interiorSetup(game,anchor,bounds));
    const sparse=structuredClone(await continuation.interiorSetup(game,anchor,bounds,null,{sparseOutside:true}));
    const history=game.history.map(m=>({...m,from:local(m.from),to:local(m.to)}));
    const board=new Map(store.visiblePieces(bounds,game.removed,game.dynamic).pieces.map(([x,y,p])=>[local([x,y]).join(),p]));
    assert.deepEqual([...await continuation.localBoard(game,anchor,bounds)],[...board]);
    const check=whiteReleaseInteriorTargets({template:tile,interiorSetup,history},board);
    const expected=check(board,history);
    const compact=whiteReleaseInteriorTargets({template:tile,interiorSetup:sparse,history},board);
    assert.deepEqual(compact(board,history),expected);
    assert.ok(sparse.outsideChanges.length<=game.removed.size+game.dynamic.size);
    assert.equal(sparse.additionalOccupancy,undefined);
    return {setup:interiorSetup,threat:expected.find(v=>v.piece==="bishopsB"&&v.origin.join()===[tile.width+40,55].join())};
  }
  assert.equal((await game.move(translated([40,55]),translated([38,53]))).ok,true);
  assert.equal((await game.move(translated([34,52]),translated([36,53]))).ok,true);
  assert.equal((await current()).threat,undefined,"the pawn still blocks the relocated bishop");
  assert.equal((await game.move(translated([37,54]),translated([36,53]))).ok,true);
  const {setup,threat}=await current();
  assert.deepEqual(setup.parts.map(part=>part.offset),[[0,0],[tile.width,0]]);
  assert.ok(setup.parts.every(part=>part.regions.interiorAreas.length>1));
  const square=(list,x,y)=>list.find(([a,b])=>x===a&&y===b)?.[2];
  assert.equal(square(setup.pieces,tile.width+37,54),"pawnsB");
  assert.equal(square(setup.additionalOccupancy,tile.width+37,54),undefined);
  assert.equal(square(setup.additionalOccupancy,tile.width+36,53),"pawnsB");
  assert.ok(setup.additionalOccupancy.every(([a,b])=>a+anchor[2]>bounds.maxX||a+anchor[2]<bounds.minX||b+anchor[3]>bounds.maxY||b+anchor[3]<bounds.minY));
  assert.deepEqual(threat.from,[tile.width+38,53]);
  assert.deepEqual(threat.to,[tile.width+36,55]);
  assert.ok(threat.fromArea.endsWith("/interior-5")&&threat.toArea.endsWith("/interior-7"));
  assert.equal(threat.actualMovePlayed,false);
  game.undo();
  assert.equal((await current()).threat,undefined,"Undo restores the original outside blocker");
});

test("cached release crops retain shared-square order, sparse replacements and physical limits",async t=>{
  const bounds={minX:0,maxX:2,minY:0,maxY:1},anchor=[0,0,0,0];
  const tiles=[{source:"a",width:3,height:2,pieces:[[0,1,"queensB"],[1,0,"pawnsB"]]},
    {source:"b",width:3,height:2,pieces:[[1,0,"pawnsB"],[0,1,"rooksB"],[2,0,"rooksW"]]}];
  const manifest={chunkSize:16,maxComponentWidth:3,maxComponentHeight:2,chunks:{"0,0":{}},lines:[]};
  const store=new PositionStore(manifest,tiles,"",{"0,0":[anchor,[1,1,0,0]]});
  const game=new SparseGame(store),continuation=new WhiteContinuation(store);
  const visible=store.visiblePieces.bind(store);
  let queries=0;
  t.mock.method(store,"visiblePieces",(...args)=>{queries++;return visible(...args);});
  for(const occupant of [null,"queensW","pawnsW",null]){
    if(occupant)game.dynamic.set("0,1",occupant);
    else game.dynamic.clear();
    if(occupant==="queensW")game.removed.add("1,0");else game.removed.clear();
    const actual=await continuation.localBoard(game,anchor,bounds);
    const expected=visible(bounds,game.removed,game.dynamic).pieces.map(([x,y,p])=>[x+","+y,p]);
    assert.deepEqual([...actual],[...new Map(expected)]);
    actual.clear();
  }
  assert.equal(queries,1);
  // A full original view can shrink after a capture.
  const dense=new PositionStore(manifest,[{source:"dense",width:3,height:2,
    pieces:Array(30000).fill([0,1,"knightsW"])}],"",{"0,0":[anchor]});
  const planner=new WhiteContinuation(dense),position=new SparseGame(dense);
  assert.equal(await planner.localBoard(position,anchor,bounds),null);
  position.removed.add("0,1");
  assert.equal((await planner.localBoard(position,anchor,bounds)).size,0);
});

test("live White responder follows the manuscript gate motif through its first non-state queen move and Undo",async()=>{
  const {game,store,playback}=await createGateDemo(templates);
  await playback.next();
  // A legal remote knight move supplies the noninterfering Black tempo assumed
  // by this witness. The separate audit challenges the local Black replies.
  game.dynamic.set("1000,1000","knightsB");
  const strategy=new WhiteStrategy(store),replies=[];let blackAt=[1000,1000];
  for(let i=0;i<20;i++) {
    const to=blackAt[0]===1000?[1002,1001]:[1000,1000];
    assert.equal((await game.move(blackAt,to)).ok,true);blackAt=to;
    const proposal=await strategy.propose(game,{playback});
    assert.equal(proposal.ok,true,proposal.reason);replies.push(proposal);
    assert.equal((await strategy.play(game,proposal)).ok,true);
    if(proposal.endpoint)break;
  }
  assert.equal(replies.length,9);
  assert.deepEqual(replies.slice(0,7).map(m=>[m.piece,m.to]),[
    ["queensW",[151,14]],["queensW",[152,14]],["pawnsW",[151,14]],
    ["queensW",[152,13]],["queensW",[153,12]],["queensW",[152,13]],["pawnsW",[153,12]],
  ]);
  assert.equal(replies.at(-1).endpoint,true);
  assert.equal(game.history.at(-1).whiteResponse.endpoint,true);
  playback.sync();assert.match(playbackStatus(playback).text,/first non-state queen.*victory march starts/);
  assert.match((await strategy.propose(game,{playback})).reason,/White must be to move/);
  game.undo();const again=await strategy.propose(game,{playback});
  assert.match(playbackStatus(playback).text,/local release candidate/);
  assert.equal(again.ok,true,again.reason);assert.equal(again.endpoint,true);
  assert.deepEqual(again.from,replies.at(-1).from);assert.deepEqual(again.to,replies.at(-1).to);
  assert.equal((await strategy.play(game,replies.at(-1))).ok,false,"Undo invalidates the old stamped proposal");
});

test("an editor-added queen cannot activate a construction component",async()=>{
  const {game,store,playback}=await createGateDemo(templates);await playback.next();
  game.dynamic.set("1000,1000","knightsB");game.dynamic.set("1100,1100","queensW");
  await game.move([1000,1000],[1002,1001]);await game.move([1100,1100],[1100,1101]);
  await game.move([1002,1001],[1000,1000]);
  const reply=await new WhiteStrategy(store).propose(game,{playback});
  assert.equal(reply.ok,false);assert.match(reply.reason,/no original component/);
  const detached=await new WhiteStrategy(store).propose(game);
  assert.equal(detached.ok,false);assert.match(detached.reason,/no original component/);
});

test("live responder captures a gate bishop after its guard pawn moves, then returns to the release route",async()=>{
  const {game,store,playback}=await createGateDemo(templates);await playback.next();
  assert.equal((await game.move([145,18],[145,17])).ok,true);
  const strategy=new WhiteStrategy(store),first=await strategy.propose(game,{playback});
  assert.equal(first.ok,true,first.reason);assert.deepEqual(first.from,[154,17]);assert.deepEqual(first.to,[146,17]);
  assert.equal(first.captured,"bishopsB");assert.match(first.reason,/undefended gate bishop/);
  await strategy.play(game,first);
  game.dynamic.set("1000,1000","knightsB");let at=[1000,1000],complete=false;
  for(let i=0;i<15;i++) {
    const to=at[0]===1000?[1002,1001]:[1000,1000];await game.move(at,to);at=to;
    const reply=await strategy.propose(game,{playback});assert.equal(reply.ok,true,reply.reason);
    if(i===0)assert.deepEqual(reply.to,[154,17]);
    await strategy.play(game,reply);if(reply.endpoint){complete=true;break;}
  }
  assert.equal(complete,true,"The moved-guard case reaches an actual non-state queen move");
});

test("an unguarded gate bishop interrupts an active live release before the next quiet step",async()=>{
  const {game,store,playback}=await createGateDemo(templates);await playback.next();
  game.dynamic.set("1000,1000","knightsB");await game.move([1000,1000],[1002,1001]);
  const strategy=new WhiteStrategy(store);await strategy.play(game,await strategy.propose(game,{playback}));
  assert.equal((await game.move([146,17],[150,13])).ok,true);
  const reply=await strategy.propose(game,{playback});assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,[151,14]);assert.deepEqual(reply.to,[150,13]);assert.equal(reply.captured,"bishopsB");
  assert.equal(reply.release.bishopDetour,true);
});

test("broad spatial chunks never trigger planning in unrelated leaky crossings",async t=>{
  const {game,store,playback}=await createGateDemo(templates);await playback.next();
  game.dynamic.set("1000,1000","knightsB");await game.move([1000,1000],[1002,1001]);
  const index=store.templates.findIndex(t=>t.source==="misc/pipe_r_leak.txt");
  const actual=store.componentsFor.bind(store),irrelevant=[999,index,10000,10000];
  t.mock.method(store,"componentsFor",async bounds=>[...await actual(bounds),irrelevant]);
  const continuation=new WhiteContinuation(store),sources=[];
  continuation.planner.plan=async(board,options)=>{sources.push(options.template.source);return {ok:false,reason:"Fixture has no plan"};};
  await continuation.propose(game,{playback});
  assert.deepEqual(sources,["misc/inc_state_middle.txt"],"Only the actual current/target component is a planning context");
});

test("a manual capture of the JZ critical pawn pins its translated gate even when the route cannot be played",async t=>{
  const gate={source:"state_blocks/jz.txt",width:80,height:80,pieces:[[54,49,"pawnsB"],[55,49,"rooksW"]]};
  const other=[0,0,10,150],active=[1,0,110,150],start=[164,200],central=[164,199];
  const manifest={chunkSize:512,maxComponentWidth:80,maxComponentHeight:80,bounds:{minX:0,maxX:400,minY:0,maxY:300},
    chunks:{"0,0":{file:"memory"}},lines:[],states:[],markers:{whiteQueenStart:start},kings:{white:[],black:[]}};
  const store=new PositionStore(manifest,[gate],"",{"0,0":[other,active]}),game=new SparseGame(store);
  game.dynamic.set(start.join(),"queensW");game.dynamic.set("205,220","knightsB");
  assert.equal((await game.move(start,central)).ok,true);
  assert.equal((await game.move([205,220],[207,221])).ok,true);
  assert.deepEqual(await committedJzPlacement(game),active);
  const strategy=new WhiteStrategy(store),continuation=new WhiteContinuation(store);
  strategy.continuation=continuation;
  const guardian={ok:true,from:[175,200],to:[175,201],captured:"pawnsB",piece:"rooksW"};
  t.mock.method(strategy,"proposeCapture",async()=>guardian);
  t.mock.method(await strategy.worldInvariants(),"inspect",async()=>({ok:true}));
  t.mock.method(continuation,"interiorSetup",async(_game,part)=>{assert.deepEqual(part,active);return null;});
  t.mock.method(game,"slidingRayLimits",()=>assert.fail("No other gate or leak may replace the committed JZ route."));
  const playback={sync:()=>assert.fail("A blocked central release must not resume a different move on the machine line.")};
  let proposals=0;
  continuation.planner.plan=async(board,options)=>{
    proposals++;assert.deepEqual(options.stateQueen,[54,49]);assert.equal(options.guardianCapture,undefined);
    assert.equal(board.get("54,49"),"queensW");
    return {ok:false,status:"unsupported",reason:"Central route blocked."};
  };
  const blocked=await strategy.propose(game,{playback});
  assert.equal(blocked.ok,false);assert.equal(blocked.jzDualGateCommitted,true);assert.deepEqual(blocked.component,active);
  assert.equal(proposals,1);assert.match(blocked.reason,/central route blocked/i);

  continuation.planner.plan=async()=>({ok:true,piece:"queensW",from:[54,49],to:[55,49]});
  const obstructed=await strategy.propose(game,{playback});
  assert.equal(obstructed.ok,false);assert.equal(obstructed.jzDualGateCommitted,true);
  assert.match(obstructed.reason,/obstructed/);
  t.mock.method(strategy,"proposeCapture",async()=>({...guardian,authoredCaptureException:"mandatory-guardian-target"}));
  assert.equal((await strategy.propose(game,{playback})).authoredCaptureException,"mandatory-guardian-target");

  game.undo();
  const blue=[138,199];game.dynamic.set("138,200","pawnsB");
  assert.equal((await game.move([138,200],blue)).ok,true);
  const mandatoryPawn={...guardian,from:[137,198],to:blue,piece:"pawnsW"};
  t.mock.method(strategy,"proposeCapture",async()=>mandatoryPawn);
  continuation.planner.plan=async(_board,{guardianCapture})=>{
    assert.deepEqual(guardianCapture.to,[28,49],"The blue-pawn deadline uses the actual gate offset.");
    return guardianCapture;
  };
  const recapture=await strategy.propose(game,{playback});
  assert.equal(recapture.ok,true);assert.deepEqual(recapture.to,blue);

  game.undo();game.undo();
  assert.equal(await committedJzPlacement(game),null,"Undo before the pawn capture unlocks other routes.");
  game.dynamic.set("164,198","queensW");
  assert.equal((await game.move([164,198],central)).ok,true);
  assert.equal(await committedJzPlacement(game),null,"A different White queen does not commit the state queen.");
});

test("live adapters preserve a guardian veto through context, choice and planning diagnostics",async t=>{
  const {game,store,playback}=await createGateDemo(templates);await playback.next();
  game.dynamic.set("1000,1000","knightsB");await game.move([1000,1000],[1002,1001]);
  const strategy=new WhiteStrategy(store);await strategy.play(game,await strategy.propose(game,{playback}));
  await game.move([1002,1001],[1000,1000]);
  const guardian={ok:true,from:[151,13],to:[150,14],piece:"pawnsW",captured:"bishopsB"};
  t.mock.method(strategy,"proposeCapture",async()=>guardian);
  t.mock.method(await strategy.worldInvariants(),"inspect",async(_game,{move}={})=>{
    assert.equal(move,undefined,"The rejected capture must never be restored as a proposed move.");return {ok:true};
  });
  for(const status of ["context-required","authored-choice-required","inconclusive","unsafe-guardian-capture"]){
    const analysis={stage:"synthetic-adapter-diagnostic",guardianRejection:{rejectedCandidate:guardian,
      blackReply:{from:[150,15],to:[150,14],piece:"pawnsB"},violations:[{kind:"initially-immobile-black-piece-mobile"}]}};
    strategy.continuation.planner.plan=async(_board,options)=>{
      assert.deepEqual(options.guardianCapture.from,guardian.from);
      return {ok:false,status,reason:"The context is unresolved and this guardian capture is unsafe.",guardianCaptureRejected:true,analysis};
    };
    const reply=await strategy.propose(game,{playback});
    assert.equal(reply.ok,false);assert.equal(reply.status,status);assert.equal(reply.guardianCaptureRejected,true);
    assert.deepEqual(reply.analysis,analysis);assert.ok(reply.component,"The local diagnostic retains its component coordinates.");
  }
});

test("a restricted optional guardian leaves a supported alternative available",async()=>{
  const {game,store,playback}=await createGateDemo(templates);await playback.next();
  game.dynamic.set("1000,1000","knightsB");await game.move([1000,1000],[1002,1001]);
  const guardian={ok:true,from:[151,13],to:[150,14],piece:"pawnsW",captured:"bishopsB"};
  const rules={captureViolation:async(_game,move)=>move===guardian?{kind:"static-capture-restriction",reason:"Fixture blockade."}:null};
  const continuation=new WhiteContinuation(store,rules),alternate=await continuation.propose(game,{playback,guardianCapture:guardian});
  assert.equal(alternate.ok,true);assert.notDeepEqual(alternate.to,guardian.to);
  continuation.planner.plan=async()=>({ok:false,reason:"No further plan in this fixture."});
  const stopped=await continuation.propose(game,{guardianCapture:guardian});
  assert.equal(stopped.guardianCaptureRejected,true);assert.deepEqual(stopped.analysis.guardianRejection.rejectedCandidate,guardian);
});

test("live release worker is reused between turns, cancelled promptly, and disposed on replacement",async t=>{
  const previous=globalThis.Worker,workers=[];
  t.after(()=>{if(previous===undefined)delete globalThis.Worker;else globalThis.Worker=previous;});
  globalThis.Worker=class {
    constructor(){workers.push(this);this.sent=0;this.terminated=false;}
    postMessage(){this.sent++;}
    terminate(){this.terminated=true;}
    reply(result){this.onmessage?.({data:{result}});}
  };
  const planner=new WhiteReleasePlanner(50),board=new Map();let current=true;
  const first=planner.plan(board,{},()=>current);workers[0].reply({ok:false,reason:"First result"});await first;
  planner.cancel();assert.equal(workers[0].terminated,false,"An idle worker retains geometry caches");
  const second=planner.plan(board,{},()=>current);assert.equal(workers.length,1);assert.equal(workers[0].sent,2);
  // An older request can finish fetching its release geometry after Undo.
  assert.equal((await planner.plan(board,{},()=>false)).ok,false);
  assert.equal(workers[0].terminated,false,"A late stale plan cannot cancel the current request");
  assert.equal(workers[0].sent,2);
  current=false;workers[0].reply({ok:true});assert.equal((await second).ok,false);assert.equal(workers[0].terminated,true);
  current=true;const third=planner.plan(board,{},()=>current);assert.equal(workers.length,2);
  planner.dispose();assert.equal((await third).ok,false);assert.equal(workers[1].terminated,true);
  const silent=planner.plan(board,{},()=>true);
  await assert.rejects(silent,/timed out/);assert.equal(workers[2].terminated,true);
  const restarted=planner.plan(board,{},()=>true);workers[3].reply({ok:false,reason:"No response"});
  assert.equal((await restarted).reason,"No response");planner.dispose();
});

test("release worker reuses only original geometry and receives live outside blockers every turn",async t=>{
  const old=globalThis.Worker,requests=[];let worker;
  t.after(()=>{if(old===undefined)delete globalThis.Worker;else globalThis.Worker=old;});
  globalThis.Worker=class{constructor(){worker=this;}postMessage(data){requests.push(data);}terminate(){}};
  const planner=new WhiteReleasePlanner(),template={source:"fixture",pieces:[]},parts=[{}],pieces=[[1,2,"pawnsB"]];
  const send=async(template,setup,regions)=>{
    const result=planner.plan(new Map(),{template,regions,interiorSetup:setup,immutableInteriorSetup:true},()=>true);
    worker.onmessage({data:{result:{ok:false}}});await result;
  };
  await send(template,{parts,pieces});
  const additionalOccupancy=[[4,3,"queensB"]];
  await send(template,{parts,pieces,additionalOccupancy});
  assert.equal(requests[0].reuseTemplate,false);assert.equal(requests[0].reuseSetup,false);
  assert.equal(requests[1].reuseTemplate,true);assert.equal(requests[1].reuseSetup,true);
  assert.deepEqual(requests[1].options.interiorSetup,{additionalOccupancy});
  await send(template,{parts,pieces:[...pieces]});assert.equal(requests[2].reuseSetup,false);
  await send({...template},{parts,pieces});assert.equal(requests[3].reuseTemplate,false);assert.equal(requests[3].reuseSetup,false);
  const regions={bounds:{minX:0,maxX:1,minY:0,maxY:1}};
  const cropBounds=regions.bounds;
  await send(template,{parts,pieces,cropBounds,outsideChanges:[]},regions);
  const outsideChanges=[[3,4,null]];
  await send(template,{parts,pieces,cropBounds,outsideChanges},regions);
  assert.equal(requests[5].reuseTemplate,true);
  assert.equal(requests[5].options.regions,undefined);
  assert.deepEqual(requests[5].options.interiorSetup,{cropBounds,outsideChanges});
  await send(template,{parts,pieces},{...regions});
  assert.equal(requests[6].reuseTemplate,false);
  planner.dispose();
});
