import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {compileWhiteCapturePolicy,chooseWhiteCapture,whiteGeometryFingerprint,WhiteStrategy,WHITE_CAPTURE_POLICY_VERSION,
  whiteCaptureCandidates,whiteGuardianSquares,whiteGuardianPositions} from "../../../src/strategy/white/white-strategy.js";
import {createWhiteGuardianSummary} from "../../../tools/catalog/compile-white-strategy.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {presetStore} from "../../helpers/march-replay.js";
import {finiteMoves} from "../../../src/chess/finite-review-board.js";
import {chooseWhiteQueenReleaseResponse} from "../../../src/strategy/release/white-queen-release-response.js";

const template=pieces=>({source:"Test/White guardians",width:8,height:8,pieces});
const board=pieces=>new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));

function fixture(pieces,extras=[],origin=[0,0],markers={}) {
  const local=template(pieces),templates=[local],components=[[0,0,...origin]];
  for(const [x,y,piece] of extras) {
    templates.push({source:`Test/external-${templates.length}`,width:1,height:1,pieces:[[0,0,piece]]});
    components.push([components.length,templates.length-1,x+origin[0],y+origin[1]]);
  }
  const chunks={};
  for(const part of components)(chunks[`${Math.floor(part[2]/64)},${Math.floor(part[3]/64)}`]??=[]).push(part);
  const world=p=>p.map((v,i)=>v+origin[i]);
  const all=[...pieces,...extras];
  const manifest={bounds:{minX:origin[0]-10,maxX:origin[0]+10,minY:origin[1]-10,maxY:origin[1]+10},chunkSize:64,
    maxComponentWidth:8,maxComponentHeight:8,chunks:Object.fromEntries(Object.keys(chunks).map(k=>[k,{file:"memory"}])),
    lines:[],registerRays:{},states:[],fiftyMoveRule:false,markers,
    kings:{white:all.filter(p=>p[2]==="kingsW").map(world).map(p=>p.slice(0,2)),black:all.filter(p=>p[2]==="kingsB").map(p=>world(p.slice(0,2)))}};
  const store=new PositionStore(manifest,templates,"",chunks),game=new SparseGame(store);
  return {game,store,local,world,strategy:new WhiteStrategy(store,templates.map(compileWhiteCapturePolicy))};
}

test("Undo while the viewer yields discards the outstanding White response",async()=>{
  const {store,game}=fixture([[2,5,"pawnsB"],[3,3,"pawnsW"]]);
  game.turn="B";assert.ok((await game.move([2,5],[2,4])).ok);
  const strategy=new WhiteStrategy(store,null,{yieldControl:async()=>{assert.ok(game.undo());}});
  const result=await strategy.propose(game);
  assert.equal(result.ok,false);assert.match(result.reason,/position changed/i);
  assert.equal(game.history.length,0);
});

test("White capture policy is deterministic, covers the rim, and fingerprints exact geometry",()=>{
  const t=template([[1,1,"queensW"],[3,3,"pawnsB"],[2,1,"pawnsW"]]);
  const policy=compileWhiteCapturePolicy(t);
  assert.equal(policy.schemaVersion,WHITE_CAPTURE_POLICY_VERSION);
  assert.equal(policy.targets,undefined,"No per-square candidate matrix is materialized");
  assert.ok(whiteGuardianSquares(policy,0).some(p=>p.join()==="-1,-1"));
  assert.ok(whiteGuardianSquares(policy,0).some(p=>p.join()==="8,8"));
  assert.deepEqual(compileWhiteCapturePolicy({...t,pieces:[...t.pieces].reverse()}),policy);
  assert.notEqual(whiteGeometryFingerprint({...t,pieces:[...t.pieces,[4,4,"pawnsW"]]}),policy.geometryFingerprint);
  assert.equal(policy.coverage.maxVacatedWhiteBlockers,null);
  assert.equal(policy.coverage.displacedGuardians,true);
  const start=compileWhiteCapturePolicy({...t,source:"transitions/fifty_move_rule_gate_start.txt",pieces:[[4,26,"queensW"]],height:36});
  assert.equal(start.actors[0].role,"state-queen");assert.equal(start.actors[0].enabled,false);
  assert.deepEqual(whiteGuardianSquares(start,0),[],"The START state queen is never a wall guardian");
});

test("a fixed blockade square binds a replacement target in a later phase, except for the Black king",()=>{
  const pristine=template([[3,3,"rooksB"],[2,3,"pawnsB"],[4,3,"pawnsB"],[3,2,"pawnsB"],[3,4,"pawnsB"],[5,0,"rooksW"]]);
  const phase=template([[5,0,"rooksW"],[5,2,"rooksB"]]),current=board(phase.pieces);
  const first=compileWhiteCapturePolicy(pristine),phasePolicy=compileWhiteCapturePolicy({...phase,exposureTemplate:pristine});
  assert.equal(first.staticCaptureSquares,phasePolicy.staticCaptureSquares);
  assert.equal(first.exposureGeometry,phasePolicy.exposureGeometry);
  const policy=JSON.parse(JSON.stringify(phasePolicy));
  const last={from:[6,2],to:[5,2],piece:"rooksB"},offered={ok:true,from:[5,0],to:last.to,piece:"rooksW",captured:last.piece};
  assert.equal(chooseWhiteCapture(current,last,policy).ok,false);
  const answer=chooseWhiteQueenReleaseResponse(current,{template:pristine,policy},{choose:()=>offered}).reply;
  assert.equal(answer.status,"static-capture-restriction");assert.equal(answer.analysis.candidatePlayed,false);
  current.set("5,2","kingsB");
  assert.equal(chooseWhiteCapture(current,{...last,piece:"kingsB"},policy).terminalKingCapture,true);
  current.delete("5,2");
  const quiet={...offered,captured:null};
  assert.equal(chooseWhiteQueenReleaseResponse(current,{template:pristine,policy},{choose:()=>quiet}).reply,quiet);
});

test("the gate identity lookup agrees with full policies for every construction template",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const store=new PositionStore({chunks:{},lines:[]},templates,"");
  const strategy=new WhiteStrategy(store);
  for(const t of templates){
    const gates=await strategy.policyFor(t,{gateOnly:true});
    const policy=await strategy.policyFor(t);
    assert.deepEqual(gates.gateBishopOrigins,policy.gateBishopOrigins,t.source);
    assert.deepEqual(gates.mobileGateBishopOrigins,policy.mobileGateBishopOrigins,t.source);
  }
  strategy.dispose();
});

test("a spare gate square identifies the relocated original bishop only when its original square is empty",()=>{
  const original={...template([[2,2,"bishopsB"],[5,3,"pawnsB"],[4,3,"rooksW"]]),
    gateBishopGroups:[[[2,2],[3,3]]]};
  const last={side:"B",from:[3,3],to:[4,2],piece:"bishopsB",captured:null};
  for(const originalStillHome of [true,false]){
    const pieces=original.pieces.filter(([, ,piece])=>piece!=="bishopsB"||originalStillHome);
    pieces.push([3,3,"bishopsB"]);
    const policy=compileWhiteCapturePolicy({...original,pieces,exposureTemplate:original});
    const current=board(pieces);current.delete("3,3");current.set("4,2","bishopsB");
    const expectedOrigins=[originalStillHome?[2,2]:[3,3]];
    assert.deepEqual(policy.gateBishopOrigins,expectedOrigins);
    assert.deepEqual(policy.mobileGateBishopOrigins,expectedOrigins);
    // In both positions the Black pawn on (5,3) defends the bishop on (4,2).
    const reply=chooseWhiteCapture(current,last,policy,{history:[last]});
    if(originalStillHome){
      assert.ok(reply.ok,reply.reason);
      assert.deepEqual([reply.from,reply.to,reply.captured],[[4,3],[4,2],"bishopsB"]);
    }else assert.equal(reply.ok,false,"The defended original gate bishop retains its protection after moving.");
  }
});

test("White guardians leave Black pawns on the deeper INC and BLACK Input restriction squares", async () => {
  const {templates} = JSON.parse(await readFile(new URL("../../../src/data/templates.json", import.meta.url)));
  for (const [source, target] of [
    ["state_caps/inc_state_top.txt", [18,34]],
    ["state_blocks/black_input_gate.txt", [39,42]],
  ]) {
    const template = templates.find(entry => entry.source === source);
    const policy = compileWhiteCapturePolicy(template);
    const current = board(template.pieces);
    current.set(target.join(","), "pawnsB");
    const guardians = whiteCaptureCandidates(policy, target, {board: current});
    assert.ok(guardians.length > 0, `A physical guardian can take the pawn in ${source}`);
    const last = {piece: "pawnsB", to: target, from: [target[0], target[1]+1]};
    const choice = chooseWhiteCapture(current, last, policy);
    assert.equal(choice.ok, false);
    assert.match(choice.reason, /can recapture there.*can push/);
    current.set(target.join(","), "kingsB");
    assert.equal(chooseWhiteCapture(current, {...last, piece: "kingsB"}, policy).terminalKingCapture, true);
  }
});

test("the state queen cannot take a pawn a gate bishop would defend after capture",()=>{
  const t={...template([[2,2,"bishopsB"],[3,3,"queensW"],[5,5,"pawnsB"],[5,1,"queensW"]]),
    gateBishopGroups:[[[2,2],[1,1]]],stateQueenOrigins:[[3,3]]};
  const current=board(t.pieces),policy=structuredClone(compileWhiteCapturePolicy(t));
  const offered={ok:true,from:[3,3],to:[5,5],piece:"queensW",captured:"pawnsB"};
  const propose=(move,history=[])=>chooseWhiteQueenReleaseResponse(current,{template:t,policy,history},{choose:()=>move}).reply;
  assert.equal(propose(offered).status,"gate-bishop-defends-pawn");
  const shifted={piece:"bishopsB",from:[2,2],to:[1,1]};
  current.delete("2,2");current.set("1,1","bishopsB");
  assert.deepEqual(propose(offered,[shifted]).analysis.violations[0].defender.from,[1,1]);
  const wall={...offered,from:[5,1]};
  assert.equal(propose(wall,[shifted]),wall);
  const removed={from:[0,1],to:[1,1],piece:"rooksW",captured:"bishopsB"},replacement={from:[0,0],to:[1,1],piece:"bishopsB",captured:"rooksW"};
  assert.equal(propose(offered,[shifted,removed,replacement]),offered);
});

test("White roles account for every White actor in each template",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
  const summary=createWhiteGuardianSummary(templates);
  assert.equal(summary.components.length,templates.length);
  assert.equal(summary.actorCount,templates.reduce((n,t)=>n+t.pieces.filter(p=>p[2].endsWith("W")).length,0));
});

test("guardian roles preserve deterministic priority and include rays beyond six vacated blockers",()=>{
  const t={source:"Test/long guardian wall",width:20,height:3,pieces:[[0,1,"queensW"],...Array.from({length:8},(_,i)=>[i+1,1,"pawnsW"])]};
  const policy=compileWhiteCapturePolicy(t),current=board([[0,1,"queensW"],[12,1,"queensB"]]);
  assert.deepEqual(whiteCaptureCandidates(policy,[12,1],{board:current}),[0]);
  const history=t.pieces.slice(1).map(([x,y,piece])=>({piece:"queensB",from:[x,2],to:[x,y],captured:piece}));
  assert.deepEqual(chooseWhiteCapture(current,{piece:"queensB",from:[12,2],to:[12,1]},policy,{history}).from,[0,1]);
  current.set("6,1","pawnsB");assert.deepEqual(whiteCaptureCandidates(policy,[12,1],{board:current}),[]);
});

test("White response derives and caches only the needed component without fetching policies",async t=>{
  const f=fixture([[1,1,"queensW"]],[[1,5,"rooksB"]]);
  t.mock.method(globalThis,"fetch",()=>assert.fail("White policy lookup must not fetch anything"));
  const strategy=new WhiteStrategy(f.store);
  f.game.turn="B";assert.equal((await f.game.move([1,5],[1,3])).ok,true);
  assert.equal((await strategy.propose(f.game)).ok,true);
  assert.equal(await strategy.policyFor(f.local),await strategy.policyFor(f.local));
  const missing=new WhiteStrategy(f.store,[]);assert.equal((await missing.propose(f.game)).ok,false);
});

test("ordinary guardian lookup agrees with independent chess legality across blockers and all White piece types",()=>{
  const pieces=[[1,1,"queensW"],[7,7,"queensW"],[3,1,"pawnsW"],[2,5,"pawnsW"],[7,1,"rooksW"],
    [5,3,"bishopsW"],[4,6,"knightsW"],[1,7,"kingsW"],[5,5,"queensW"]];
  const t=template(pieces),policy=compileWhiteCapturePolicy(t);
  for(let x=-1;x<=8;x++)for(let y=-1;y<=8;y++) {
    // A rook exercises ordinary guardian ranking. Register queens use the
    // exposed target's designated defender order.
    const position=board(pieces),to=[x,y];position.set(to.join(),"rooksB");
    if((x+y)%3===0)position.delete("3,1");
    const expected=policy.actors.find(actor=>position.get(actor.origin.join())===actor.piece
      &&finiteMoves(actor.origin,actor.piece,position,policy.bounds).has(to.join()));
    const result=chooseWhiteCapture(position,{piece:"rooksB",from:[x,10],to},policy);
    assert.equal(result.ok,Boolean(expected),`target ${to}`);
    if(expected)assert.deepEqual(result.from,expected.origin,`priority at ${to}`);
  }
});

test("guardian captures extend beyond the inspector rim, including distant rays and knight jumps",()=>{
  for(const [piece,from,to] of [["queensW",[1,1],[-2,-2]],["rooksW",[1,1],[1,1000000]],
    ["bishopsW",[1,1],[-1000000,-1000000]],["knightsW",[7,1],[9,2]]]) {
    const policy=compileWhiteCapturePolicy(template([[...from,piece]])),current=board([[...from,piece],[...to,"queensB"]]);
    assert.deepEqual(whiteCaptureCandidates(policy,to),[0]);
    const move={piece:"queensB",from:[to[0]+1,to[1]],to};
    assert.deepEqual(chooseWhiteCapture(current,move,policy).from,from,`${piece} captures beyond the display rim`);
    if(piece!=="knightsW") {
      const blocker=from.map((n,i)=>n+Math.sign(to[i]-n));current.set(blocker.join(),"pawnsB");
      assert.equal(chooseWhiteCapture(current,move,policy).ok,false,"Exterior blockers still prevent capture");
    }
  }
});

test("live White strategy locates a distant recapturing guardian by its origin",async()=>{
  const f=fixture([[1,1,"rooksW"]],[[2,12,"rooksB"]]);f.game.turn="B";
  assert.equal((await f.game.move([2,12],[1,12])).ok,true);
  const reply=await f.strategy.propose(f.game);
  assert.equal(reply.ok,true,reply.reason);assert.deepEqual(reply.from,[1,1]);assert.deepEqual(reply.to,[1,12]);
  assert.equal((await f.strategy.play(f.game,reply)).ok,true);
});

test("offline White choices obey current blockers, capture-only pawn direction, and target identity",()=>{
  const t=template([[1,1,"queensW"],[1,2,"pawnsW"],[3,1,"pawnsW"],[2,4,"pawnsB"]]);
  const policy=compileWhiteCapturePolicy(t),current=board(t.pieces);
  current.set("1,4","rooksB");
  assert.equal(chooseWhiteCapture(current,{piece:"rooksB",from:[4,4],to:[1,4]},policy).ok,false);
  current.delete("1,2");
  assert.deepEqual(chooseWhiteCapture(current,{piece:"rooksB",from:[4,4],to:[1,4]},policy).from,[1,1]);
  const pawnTemplate=template([[2,1,"pawnsW"]]),pawnPolicy=compileWhiteCapturePolicy(pawnTemplate);
  for(const [to,expected] of [[[3,2],true],[[3,0],false],[[2,2],false]]) {
    const position=board([...pawnTemplate.pieces,[...to,"pawnsB"]]);
    assert.equal(chooseWhiteCapture(position,{piece:"pawnsB",from:[to[0],to[1]+1],to},pawnPolicy).ok,expected);
  }
  assert.equal(chooseWhiteCapture(current,{piece:"bishopsB",from:[4,4],to:[1,4]},policy).ok,false,"An unrelated piece cannot substitute for Black's moved actor");
});

test("offline king priority follows the original king without enumerating component pieces",()=>{
  const t=template([[0,0,"queensW"],[0,4,"kingsB"],[7,1,"pawnsW"],[6,6,"bishopsB"]]);
  const live=board([[0,0,"queensW"],[0,5,"kingsB"],[7,2,"pawnsW"],[5,5,"bishopsB"]]);
  const history=[{piece:"kingsB",from:[0,4],to:[0,5]},{piece:"pawnsW",from:[7,1],to:[7,2]},
    {piece:"bishopsB",from:[6,6],to:[5,5]}];
  const sparse={get:k=>live.get(k),has:k=>live.has(k),[Symbol.iterator](){assert.fail("Policy lookup must not scan every component piece");}};
  const reply=chooseWhiteCapture(sparse,history.at(-1),compileWhiteCapturePolicy(t),{history});
  assert.equal(reply.ok,true,reply.reason);assert.deepEqual(reply.to,[0,5]);assert.equal(reply.captured,"kingsB");
});

test("three successive external queen sacrifices use three tracked original guardians",async()=>{
  const f=fixture([[1,1,"queensW"],[2,2,"queensW"],[3,3,"queensW"]],
    [[-3,0,"queensB"],[0,-3,"queensB"],[-3,-3,"queensB"]],[10000,-10000]);
  const {game,strategy,world}=f;game.turn="B";
  for(const [i,from] of [[0,[-3,0]],[1,[0,-3]],[2,[-3,-3]]]) {
    assert.equal((await game.move(world(from),world([0,0]))).ok,true);
    const before=game.snapshot(),history=[...game.history],reply=await strategy.propose(game);
    assert.equal(reply.ok,true,reply.reason);assert.deepEqual(reply.from,world([i+1,i+1]));
    assert.deepEqual(reply.to,world([0,0]));assert.equal(reply.captured,"queensB");
    assert.deepEqual(game.snapshot(),before);assert.deepEqual(game.history,history);
    const localBoard=new Map([...game.store.visiblePieces(game.store.manifest.bounds,game.removed,game.dynamic).pieces]
      .map(([x,y,p])=>[`${x-world([0,0])[0]},${y-world([0,0])[1]}`,p]));
    const localHistory=game.history.map(m=>({...m,from:m.from.map((v,a)=>v-world([0,0])[a]),to:m.to.map((v,a)=>v-world([0,0])[a])}));
    const offline=chooseWhiteCapture(localBoard,localHistory.at(-1),compileWhiteCapturePolicy(f.local),{history:localHistory});
    assert.equal(offline.ok,true,offline.reason);assert.deepEqual(offline.from,[i+1,i+1]);
    assert.equal((await strategy.play(game,reply)).ok,true);
    assert.equal((await strategy.play(game,reply)).ok,false,"An issued response cannot be reused");
  }
  assert.equal(game.history.filter(m=>m.piece==="queensW" && m.captured==="queensB").length,3);
});

test("a replacement queen keeps its own identity and priority on a captured guardian's origin",async()=>{
  const {game,strategy,local}=fixture([[1,1,"queensW"],[1,4,"queensW"],[2,5,"rooksB"]]);
  for(const [from,to] of [[[1,1],[2,2]],[[2,5],[2,2]],[[1,4],[1,1]],[[2,2],[2,1]]])
    assert.equal((await game.move(from,to)).ok,true);
  assert.equal(await game.validatePattern("queensW",[1,1],[2,1],"rooksB"),true,"The replacement could capture geometrically");
  const reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.actorOrigin,[1,4]);assert.equal(reply.actorIndex,1);
  const live=board(game.store.visiblePieces(game.store.manifest.bounds,game.removed,game.dynamic).pieces);
  const offline=chooseWhiteCapture(live,game.history.at(-1),compileWhiteCapturePolicy(local),{history:game.history});
  assert.equal(offline.ok,true);assert.deepEqual(offline.actorOrigin,[1,4]);assert.equal(offline.actorIndex,1);
  assert.deepEqual(whiteGuardianPositions(compileWhiteCapturePolicy(local),{history:game.history}),[null,[1,1]]);
});

test("displaced guardians keep original ordering, current capture geometry and permanent exclusions",()=>{
  for(const [piece,origin,from,to] of [["queensW",[1,1],[5,5],[6,6]],["rooksW",[1,5],[5,5],[5,7]],
    ["bishopsW",[1,1],[5,5],[7,7]],["knightsW",[3,4],[5,5],[7,6]],["pawnsW",[5,4],[5,5],[6,6]],["kingsW",[4,4],[5,5],[6,5]]]) {
    const policy=compileWhiteCapturePolicy(template([[...origin,piece]])),history=[{piece,from:origin,to:from}];
    const current=board([[...from,piece],[...to,"queensB"]]);
    const last={piece:"queensB",from:[to[0],to[1]+3],to};
    assert.deepEqual(chooseWhiteCapture(current,last,policy,{history}).from,from,piece);
    assert.deepEqual(whiteCaptureCandidates(policy,to,{history}),[0],piece);
    assert.ok(whiteGuardianSquares(policy,0,{board:current,history}).some(p=>p.join()===to.join()),piece);
  }
  const source="transitions/crossing.txt",policy=compileWhiteCapturePolicy({source,width:45,height:45,pieces:[[20,22,"pawnsW"],[0,0,"queensW"],[2,2,"queensW"]]});
  const history=[{piece:"pawnsW",from:[20,22],to:[20,23]},{piece:"queensW",from:[0,0],to:[4,0]}];
  const current=board([[20,23,"pawnsW"],[4,0,"queensW"],[2,2,"queensW"],[4,4,"queensB"]]);
  const reply=chooseWhiteCapture(current,{piece:"queensB",from:[4,8],to:[4,4]},policy,{history});
  assert.deepEqual(reply.from,[4,0]);assert.deepEqual(reply.actorOrigin,[0,0],"Moved queen retains original priority");
  current.delete("4,0");current.delete("2,2");current.delete("4,4");current.set("21,24","queensB");
  assert.equal(chooseWhiteCapture(current,{piece:"queensB",from:[21,28],to:[21,24]},policy,{history}).ok,false,"Moved stationary pawn remains excluded");
});

test("live guardian follows a displaced queen outside its original component",async()=>{
  const f=fixture([[1,1,"queensW"]],[[1,12,"rooksB"],[5,12,"queensB"]]);f.game.turn="B";
  assert.equal((await f.game.move([1,12],[1,10])).ok,true);
  let reply=await f.strategy.propose(f.game);assert.deepEqual(reply.from,[1,1]);
  assert.equal((await f.strategy.play(f.game,reply)).ok,true);
  assert.equal((await f.game.move([5,12],[3,12])).ok,true);
  reply=await f.strategy.propose(f.game);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,[1,10]);assert.deepEqual(reply.actorOrigin,[1,1]);
  assert.equal((await f.strategy.play(f.game,reply)).ok,true);
  f.game.undo();reply=await f.strategy.propose(f.game);assert.deepEqual(reply.from,[1,10]);
});

test("a generated pipe pawn takes a register just below the four-state crossing",async()=>{
  const store=await presetStore("four-state-machine"),game=new SparseGame(store),strategy=new WhiteStrategy(store);
  assert.ok((await game.move([506,87],[506,23])).ok);
  assert.ok((await game.move([-94,-2285],[206,-1985])).ok);
  const release=await strategy.propose(game);
  assert.deepEqual(release.to,[503,20]);
  assert.ok((await strategy.play(game,release)).ok);
  const target=[226,-1985],pawn=[227,-1986];
  assert.ok((await game.move([206,-1985],target)).ok);
  const reply=await strategy.propose(game);
  assert.deepEqual(reply.from,pawn);
  assert.deepEqual(reply.to,target);
  assert.equal(reply.captured,"queensB");
  assert.ok((await strategy.play(game,reply)).ok);
  game.undo();
  assert.deepEqual((await strategy.propose(game)).actorOrigin,pawn);
});

test("a pipe pawn can guard across a join only when its original anchor was unmasked",async()=>{
  const pipe={source:"misc/pipe_quantum.txt",width:3,height:1,pieces:[[0,0,"pawnsW"],[2,0,"pawnsW"]]};
  for(const masked of [true,false]){
    const tile={...template([[6,7,"pawnsB"],[4,7,"rooksB"]]),width:masked?9:8};
    const manifest={bounds:{minX:0,maxX:9,minY:0,maxY:7},chunkSize:16,maxComponentWidth:9,maxComponentHeight:8,
      chunks:{"0,0":{}},lines:[[1,8,5,0,1,1,1,0]],kings:{white:[],black:[]}};
    const store=new PositionStore(manifest,[tile,pipe],"",{"0,0":[[0,0,0,0]]});
    const game=new SparseGame(store),strategy=new WhiteStrategy(store);
    game.turn="B";
    assert.equal(await game.pieceAt(7,5),masked?null:"pawnsW");
    if(masked)game.dynamic.set("7,5","pawnsW");
    assert.ok((await game.move([6,7],[6,6])).ok);
    const reply=await strategy.propose(game);
    if(masked){assert.equal(reply.ok,false,"An inserted pawn has no original guardian role");continue;}
    assert.deepEqual(reply.from,[7,5]);
    assert.ok((await strategy.play(game,reply)).ok);
    assert.ok((await game.move([4,7],[5,7])).ok);
    const second=await strategy.propose(game);
    assert.deepEqual(second.from,[6,6]);
    assert.deepEqual(second.actorOrigin,[7,5]);
  }
});

test("live capture priority is global across component order and retains original coordinates",async()=>{
  const f=fixture([[2,1,"pawnsW"]],[[3,5,"queensW"],[5,2,"rooksB"]]);f.game.turn="B";
  assert.equal((await f.game.move([5,2],[3,2])).ok,true);
  const reply=await f.strategy.propose(f.game);
  assert.deepEqual(reply.from,[3,5],"A queen in a later template outranks the first template's pawn");
  assert.deepEqual(reply.actorOrigin,[3,5]);
});

test("immediate pawn and bishop captures use White's legal capture direction",async()=>{
  for(const [piece,from] of [["pawnsB",[3,3]],["bishopsB",[4,3]]]) {
    const {game,strategy}=fixture([[2,1,"pawnsW"],[...from,piece]]);game.turn="B";
    assert.equal((await game.move(from,[3,2])).ok,true);
    const reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);
    assert.deepEqual(reply.from,[2,1]);assert.deepEqual(reply.to,[3,2]);
    assert.equal((await strategy.play(game,reply)).ok,true);
  }
});

test("White never sacrifices the tracked state queen as a local guardian",async()=>{
  const {game,strategy}=fixture([[1,1,"queensW"],[4,4,"bishopsB"]],[],[0,0],{whiteQueenStart:[1,1]});
  game.turn="B";assert.equal((await game.move([4,4],[2,2])).ok,true);
  assert.equal((await strategy.propose(game)).ok,false);
});

test("the tracked state queen captures Black's king before an ordinary deviation",async()=>{
  const {game,strategy}=fixture([[1,1,"queensW"],[1,5,"kingsB"],[4,4,"bishopsB"]],[],[0,0],{whiteQueenStart:[1,1]});
  game.turn="B";assert.equal((await game.move([4,4],[3,3])).ok,true);
  const reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);assert.deepEqual(reply.to,[1,5]);
  assert.equal((await strategy.play(game,reply)).ok,true);
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

test("White proposals reject Undo, changed geometry, forged moves, and cancellation",async()=>{
  const {game,strategy,store,local}=fixture([[1,1,"queensW"],[4,4,"bishopsB"]]);
  game.turn="B";assert.equal((await game.move([4,4],[2,2])).ok,true);
  const reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);
  assert.throws(()=>{reply.to[0]=7;},TypeError,"Issued captures cannot be retargeted");
  assert.equal((await strategy.play(game,{...reply})).ok,false,"Only an issued proposal is executable");
  assert.equal((await strategy.play(game,reply,{isCurrent:()=>false})).ok,false);
  game.undo();assert.equal((await strategy.play(game,reply)).ok,false);
  assert.equal((await game.move([4,4],[2,2])).ok,true);
  const mismatched=new WhiteStrategy(store,[compileWhiteCapturePolicy({...local,pieces:[...local.pieces,[7,7,"pawnsW"]]})]);
  assert.match((await mismatched.propose(game)).reason,/no precomputed/);
  const cancelled=await strategy.propose(game,{isCurrent:()=>false});assert.equal(cancelled.ok,false);
});

test("cancelling during async White capture validation prevents the move",async()=>{
  const {game,strategy}=fixture([[1,1,"queensW"],[4,4,"bishopsB"]]);game.turn="B";
  assert.equal((await game.move([4,4],[2,2])).ok,true);
  const reply=await strategy.propose(game),before=game.snapshot(),length=game.history.length;
  let current=true;
  const validate=game.validatePattern.bind(game);
  game.validatePattern=async(...args)=>{const result=await validate(...args);current=false;return result;};
  assert.equal((await strategy.play(game,reply,{isCurrent:()=>current})).ok,false);
  assert.deepEqual(game.snapshot(),before);assert.equal(game.history.length,length);
});
