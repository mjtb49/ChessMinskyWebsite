import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {BlackDeviationSession,legalSandboxMove,visibleSandboxMoves,guardedSandboxSquare,arrangementBoard} from "../../../src/review/deviations/black-deviation-session.js";
import {localAuditArrangements,compileAuditWhitePolicy} from "../../../src/analysis/search/black-deviation-audit.js";
import {isDeviationComponent,classifyDeviationSquare} from "../../../src/analysis/components/black-deviation-regions.js";

const template=(pieces,source="misc/test_component.txt")=>({source,width:8,height:8,pieces});
const session=(pieces,options={})=>new BlackDeviationSession({template:template(pieces),...options});

test("central JZ keeps its target after a physical capture without a saved plan and preserves a blue-pawn deadline",()=>{
  const home=[48,55],aboutToPush=[63,53],pawn=[63,52],guardian=[60,52];
  const t={source:"state_blocks/jz.txt",width:80,height:65,pieces:[[54,49,"pawnsB"],
    [55,43,"pawnsB"],[55,42,"pawnsW"],[...aboutToPush,"pawnsB"],[...guardian,"queensW"]]};
  const black=(blue=[])=>{
    const game=new BlackDeviationSession({template:t,stateQueen:home,queenStops:[home],queenBudget:0,
      regions:{entranceCorridors:blue,entryRays:[],corridors:new Set(blue.map(p=>p.join()))}});
    const opening=game.pass({releaseReply:{ok:true,from:home,to:[54,49],piece:"queensW",captured:"pawnsB"}});
    assert.equal(opening.ok,true,opening.message);
    assert.deepEqual(opening.turn.white.to,[54,49]);
    return game;
  };
  const ordinary=black();
  const request=ordinary.queenReleaseRequest(aboutToPush,pawn);
  assert.deepEqual(request?.options.guardianCapture?.from,guardian);
  assert.deepEqual(request.options.guardianCapture.to,pawn);
  assert.equal(request.options.continuation,null);
  const stopped=ordinary.play(aboutToPush,pawn,{releaseReply:{ok:false,status:"no-local-candidate",reason:"The prescribed JZ square is blocked."}});
  assert.equal(stopped.turn.white.kind,"stopped");assert.equal(ordinary.releaseStopped,true);
  assert.equal(ordinary.board.get(pawn.join()),"pawnsB");
  const compulsory=black([pawn]);
  assert.equal(compulsory.queenReleaseRequest(aboutToPush,pawn),null);
  const actual=compulsory.play(aboutToPush,pawn);
  assert.deepEqual(actual.turn.white.from,guardian);
  assert.deepEqual(actual.turn.white.to,pawn);assert.equal(actual.turn.releaseComplete,true);
});

test("the interactive session rejects cross-interior targets opened by White",()=>{
  const t={source:"transitions/interior-fixture.txt",width:12,height:9,pieces:[[3,4,"rooksB"],[5,4,"pawnsW"]]};
  const regions={source:t.source,bounds:{minX:0,minY:0,maxX:11,maxY:8},entryRays:[],corridors:new Set(),
    interiorAreas:[{id:"left",gateBishopGroups:[],runs:[[4,2,4]]},{id:"right",gateBishopGroups:[],runs:[[4,6,9]]}]};
  const game=new BlackDeviationSession({template:t,regions,queenBudget:0});
  assert.equal(game.setupFailure,null);
  const board=new Map(game.board);board.delete("5,4");board.set("5,5","pawnsW");
  const history=[{side:"W",from:[5,4],to:[5,5],piece:"pawnsW",captured:null}];
  assert.ok(game.checkPosition(board,history,{allowPendingPawnCapture:false}).violations.some(v=>v.kind==="black-piece-can-reach-other-interior"&&v.to.join() === "6,4"));
});

test("ordinary components have exactly three total register queens, including a resident queen",()=>{
  for(const residents of [[],[[3,3,"queensB"]]]) {
    const game=session(residents);
    assert.equal([...game.board.values()].filter(piece=>piece==="queensB").length,3);
    assert.equal(game.queens.filter(queen=>!queen.resident).length,3-residents.length);
    for(const queen of game.queens.filter(q=>!q.resident))assert.equal(game.outside(queen.initial),true);
    const supplied=game.queens.filter(q=>!q.resident);
    for(let i=1;i<supplied.length;i++)assert.equal(Math.max(...supplied[i].initial.map((n,j)=>Math.abs(n-supplied[i-1].initial[j]))),1);
    if(residents.length)assert.equal(game.board.get("3,3"),"queensB");
  }
});

test("human Black pass keeps supplied queen and stationary-pawn identities and is fully reversible",()=>{
  const primary={source:"transitions/crossing.txt",width:44,height:44,pieces:[[20,22,"pawnsW"],[19,21,"pawnsW"],[20,25,"queensB"]]};
  const game=new BlackDeviationSession({template:primary,queenBudget:1}),before=new Map(game.board),queen=game.queenPosition("Q1");
  const result=game.pass();assert.equal(result.ok,true);assert.equal(result.turn.black.pass,true);assert.equal(result.turn.black.from,undefined);
  assert.deepEqual(game.queenPosition("Q1"),queen);assert.deepEqual([...game.stationaryPawns],["20,22"]);assert.deepEqual(game.board,before);
  assert.equal(game.history[0].pass,true);game.undo();assert.deepEqual(game.board,before);assert.equal(game.history.length,0);
  game.redo();assert.equal(game.history[0].pass,true);assert.deepEqual(game.queenPosition("Q1"),queen);
});

test("human Black pass still triggers mandatory BLACK-input pawn captures",()=>{
  for(const to of [[35,78],[35,79]]){
    const primary={source:"state_blocks/black_input_gate.txt",width:45,height:118,pieces:[[...to,"pawnsB"],[36,to[1]-1,"pawnsW"]]};
    // A small conditional fixture isolates dispatch from the real component's
    // separate blue-arrival identity obligation.
    const regions={entryRays:[],runs:{interior:[],corridors:[],transit:[],uncertain:[]}};
    const game=new BlackDeviationSession({template:primary,queenBudget:0,regions}),before=new Map(game.board);
    const result=game.pass();assert.equal(result.ok,true);assert.deepEqual(result.turn.white.to,to);assert.equal(result.turn.white.captured,"pawnsB");
    game.undo();assert.deepEqual(game.board,before);game.redo();assert.equal(game.board.get(to.join()),"pawnsW");
  }
});

test("transition-area components have no exterior register queens",()=>{
  const game=new BlackDeviationSession({template:template([[1,2,"pawnsB"]],"transitions/test_gate.txt")});
  assert.equal(game.queens.length,0);assert.equal([...game.board.values()].includes("queensB"),false);
  assert.equal(game.play([1,2],[1,1]).ok,true);
});

test("one turn records a real White capture and Undo/Redo restore both moves exactly",()=>{
  const game=session([[1,1,"pawnsW"]]);game.placeQueen("Q1",[2,-1]);
  const before=new Map(game.board),result=game.play([2,-1],[2,2]);
  assert.equal(result.ok,true);assert.equal(result.turn.white.piece,"pawnsW");
  assert.equal(result.turn.white.captured,"queensB");assert.equal(game.board.get("2,2"),"pawnsW");
  const after=new Map(game.board);assert.equal(game.queenPosition("Q1"),null);
  assert.equal(game.undo(),true);assert.deepEqual(game.board,before);assert.deepEqual(game.queenPosition("Q1"),[2,-1]);
  assert.equal(game.redo(),true);assert.deepEqual(game.board,after);assert.equal(game.cursor,1);
});

test("a blocked Black pawn is retained and becomes playable after other Black moves clear its path",()=>{
  const game=session([[1,1,"pawnsW"],[1,2,"pawnsB"],[3,1,"queensB"]]);
  assert.equal(game.play([1,2],[1,1]).ok,false);
  assert.equal(game.board.get("1,2"),"pawnsB");
  assert.equal(game.play([3,1],[1,1]).ok,true);assert.equal(game.play([1,1],[2,1]).ok,true);
  assert.equal(game.play([1,2],[1,1]).ok,true);assert.equal(game.board.get("1,1"),"pawnsB");
  game.seek(0);assert.equal(game.board.get("1,2"),"pawnsB");assert.equal(game.board.get("1,1"),"pawnsW");
});

test("Black can play indefinitely after explicit sandbox White passes and branch after Undo",()=>{
  const game=session([]);let from=[...game.queens[0].initial];
  for(let i=0;i<125;i++) {
    const to=[from[0]+(i%2?1:-1),from[1]],result=game.play(from,to);
    assert.equal(result.ok,true);assert.equal(result.turn.white.kind,"pass");from=to;
  }
  assert.equal(game.turns.length,125);game.seek(120);assert.equal(game.canRedo,true);
  from=game.queenPosition("Q1");assert.equal(game.play(from,[from[0]-1,from[1]]).ok,true);
  assert.equal(game.turns.length,121);assert.equal(game.canRedo,false);
});

test("exterior placements are setup-only, cannot overlap or enter the component, and Reset preserves the chosen setup",()=>{
  const game=session([]);
  assert.equal(game.placeQueen("Q1",[0,0]).ok,false);
  assert.equal(game.placeQueen("Q1",game.queens[1].initial).ok,false);
  assert.equal(game.placeQueen("Q1",[-1000000000,20]).ok,true);
  assert.equal(game.play([-1000000000,20],[-999999999,20]).ok,true);
  assert.equal(game.placeQueen("Q1",[-3,3]).ok,false);
  game.reset();assert.equal(game.history.length,0);assert.equal(game.cursor,0);assert.equal(game.canRedo,false);
  assert.equal(game.board.get("-1000000000,20"),"queensB");
});

test("an arrangement change starts a fresh experiment and policy without inheriting moves or queen placements",()=>{
  const base=template([[1,2,"pawnsB"]]),first=new BlackDeviationSession({template:base});
  first.placeQueen("Q1",[-10,1]);first.play([1,2],[1,1]);
  const next=new BlackDeviationSession({template:base,arrangement:{id:"next",setup:[["1,2",null],["2,2","pawnsB"]]}});
  assert.equal(next.board.has("1,2"),false);assert.equal(next.board.get("2,2"),"pawnsB");
  assert.equal(next.history.length,0);assert.equal(next.board.has("-10,1"),false);
});

test("a displaced original White guardian retains its identity for later captures",()=>{
  const game=session([[1,1,"pawnsW"]]);game.placeQueen("Q1",[2,-1]);game.placeQueen("Q2",[3,-1]);
  assert.equal(game.play([2,-1],[2,2]).turn.white.piece,"pawnsW");
  const next=game.play([3,-1],[3,3]);assert.equal(next.ok,true);assert.deepEqual(next.turn.white.from,[2,2]);
  assert.equal(next.turn.white.captured,"queensB");assert.equal(game.board.has("2,2"),false);assert.equal(game.board.get("3,3"),"pawnsW");
});

test("king captures end the experiment without a fake pass and remain reversible",()=>{
  const black=session([[0,0,"queensB"],[0,2,"kingsW"]]);
  const win=black.play([0,0],[0,2]);assert.equal(win.turn.white,null);assert.equal(black.outcome.winner,"B");
  assert.equal(black.play([0,2],[0,3]).ok,false);black.undo();assert.equal(black.outcome,null);black.redo();assert.equal(black.outcome.winner,"B");
  const white=new BlackDeviationSession({template:{source:"test/king-capture",width:12,height:12,pieces:[[2,2,"queensW"],[4,2,"kingsB"],[4,5,"knightsB"]]},queenBudget:0});
  const reply=white.play([4,5],[5,7]);assert.equal(reply.turn.white.captured,"kingsB");assert.equal(white.outcome.winner,"W");
});

test("sparse legality rejects friendly capture, pawn double steps, blocked rays and invalid coordinates",()=>{
  const board=new Map([["0,0","queensB"],["0,2","pawnsB"],["2,2","pawnsB"]]);
  assert.equal(legalSandboxMove(board,[0,0],[0,3]),false);assert.equal(legalSandboxMove(board,[0,0],[0,2]),false);
  assert.equal(legalSandboxMove(board,[2,2],[2,0]),false);assert.equal(legalSandboxMove(board,[0,0],[.5,.5]),false);
  assert.equal(legalSandboxMove(board,[0,0],[-1000000000,0]),true);
});

test("safe exterior relocation records no White pass and unlocks reversibly around the first real reply",()=>{
  const game=session([[1,1,"pawnsW"]]),start=game.queenPosition("Q1"),other=game.queenPosition("Q2");
  assert.equal(game.play(start,[-9,5]).turn.kind,"relocation");assert.equal(game.turns[0].white,null);
  assert.equal(game.relocationUnlocked,true);assert.equal(game.play([-9,5],[2,-1]).ok,true);
  const beforeCapture=new Map(game.board),reply=game.play([2,-1],[2,2]);
  assert.equal(reply.turn.white.piece,"pawnsW");assert.equal(game.relocationUnlocked,false);
  assert.match(game.play(other,[-10,7]).message,/locked after White/);
  game.undo();assert.equal(game.relocationUnlocked,true);assert.deepEqual(game.board,beforeCapture);
  game.redo();assert.equal(game.relocationUnlocked,false);
  game.undo();assert.equal(game.play(other,[-10,7]).turn.kind,"relocation");assert.equal(game.canRedo,false);
  game.reset();assert.equal(game.relocationUnlocked,true);assert.deepEqual(game.queenPosition("Q1"),start);
});

test("relocation excludes White attacks and interior while legal moves still work",()=>{
  const guarded=session([[0,0,"queensW"]],{template:{...template([[0,0,"queensW"]]),stateQueenOrigins:[[0,0]]}});
  assert.match(guarded.play(guarded.queenPosition("Q1"),[-2,0]).message,/guarded by a White/);
  const board=new Map([["0,0","queensW"],["-2,0","queensB"]]);
  assert.equal(guardedSandboxSquare(board,[-5,0]),false);
  assert.equal(guardedSandboxSquare(board,[-5,0],{vacated:[-2,0]}),true,"Vacating the source cannot conceal a guard ray");
  const regions={bounds:{minX:-20,minY:-20,maxX:20,maxY:20},entryRays:[{x:-10,y:1,direction:1}],
    runs:{interior:[[0,-10,-10],[3,0,0]],corridors:[],uncertain:[]}};
  const game=session([],{regions}),from=game.queenPosition("Q1");
  assert.match(game.play(from,[-10,0]).message,/exterior squares/);
  assert.equal(game.play(from,[-10,9]).turn.kind,"relocation");game.undo();
  assert.equal(game.play(from,[0,3]).ok,true,"A legal move may enter the interior normally");
});

test("viewport destinations remain visible for a distant selected queen and respect offscreen blockers",()=>{
  const from=[-1000000000,2],bounds={minX:0,maxX:8,minY:0,maxY:8},board=new Map([[from.join(","),"queensB"]]);
  assert.deepEqual(visibleSandboxMoves(board,from,bounds),Array.from({length:9},(_,x)=>[x,2]));
  board.set("-100,2","pawnsB");assert.deepEqual(visibleSandboxMoves(board,from,bounds),[]);
  board.delete("-100,2");board.set("4,2","pawnsW");
  assert.deepEqual(visibleSandboxMoves(board,from,bounds),Array.from({length:5},(_,x)=>[x,2]));
  board.set("4,2","pawnsB");assert.deepEqual(visibleSandboxMoves(board,from,bounds),Array.from({length:4},(_,x)=>[x,2]));
});

test("context neighbors seed the sandbox board before the primary arrangement changes",()=>{
  const primary=template([[0,0,"pawnsW"]]);
  const board=arrangementBoard(primary,{context:{pieces:[[-3,0,"bishopsW"],[0,0,"pawnsW"]]},setup:[["0,0",null]]});
  assert.equal(board.get("-3,0"),"bishopsW");assert.equal(board.has("0,0"),false);
  assert.throws(()=>arrangementBoard(primary,{contextId:"missing"}),/Missing assembled context/);
});

test("bundled setups place supplied queens adjacently on unguarded exterior and retain joined corridor guardians",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url))),local=localAuditArrangements(templates);
  for(const primary of templates.filter(isDeviationComponent)) {
    const arrangement=local.arrangements.get(primary.source)[0],board=arrangementBoard(primary,arrangement);
    const policy=compileAuditWhitePolicy(primary,board,arrangement.context);
    const game=new BlackDeviationSession({template:primary,arrangement,policy});
    const supplied=game.queens.filter(queen=>!queen.resident);
    if(primary.source==="misc/jzdec_state_middle.txt")for(const queen of supplied) {
      const [x,y]=queen.initial,b=game.bounds;
      assert.ok(Math.max(b.minX-x,x-b.maxX,b.minY-y,y-b.maxY)<=5,"Long middle tiles keep their queens beside the component");
    }
    for(const queen of supplied) {
      assert.equal(guardedSandboxSquare(game.board,queen.initial,{vacated:queen.initial}),false,`${primary.source} ${queen.id}`);
      assert.equal(classifyDeviationSquare(game.regions,queen.initial),"exterior",`${primary.source} ${queen.id}`);
    }
    for(let i=1;i<supplied.length;i++)assert.equal(Math.max(...supplied[i].initial.map((n,j)=>Math.abs(n-supplied[i-1].initial[j]))),1);
    if(primary.source==="transitions/horizontal_white_input_connector.txt") {
      assert.ok(game.board.size>primary.pieces.length);
      assert.equal(game.queens.length,0);
      assert.equal(game.board.get("44,16"),"pawnsB");
      assert.equal(game.play([43,15],[44,16]).ok,false,"The joined neighbor blocks the isolated fixture's former bishop escape");
      const entrance=arrangement.context.parts.find(part=>part.source.includes("transition_entrance"));
      const origin=[entrance.offset[0]+23,entrance.offset[1]+12];
      const guardian=policy.actors.find(actor=>actor.origin[0]===origin[0]&&actor.origin[1]===origin[1]);
      assert.equal(guardian.role,"stationary-pawn");assert.equal(guardian.enabled,false);
      assert.throws(()=>new BlackDeviationSession({template:primary,arrangement}),/composite White capture policy/);
    }
  }
});

test("setup and reversible relocation accept safe entrance rays but exclude finite entrance thresholds",()=>{
  const regions={bounds:{minX:-3,minY:0,maxX:7,maxY:7},entryRays:[{x:-1,y:0,direction:1}],
    specialEntrances:[[-2,2]],runs:{interior:[[1,-2,-2]],corridors:[[2,-2,-2]],uncertain:[]}};
  const game=session([],{regions}),from=game.queenPosition("Q1");
  const before=new Map(game.board),first=game.play(from,[-1,4]);
  assert.equal(first.turn.kind,"relocation");assert.equal(first.turn.white,null);
  assert.equal(game.play([-1,4],[-7,2]).turn.kind,"relocation","A safe entrance ray can be the source");
  game.undo();assert.deepEqual(game.queenPosition("Q1"),[-1,4]);
  game.undo();assert.deepEqual(game.board,before);game.redo();assert.deepEqual(game.queenPosition("Q1"),[-1,4]);
  assert.match(game.play([-1,4],[-2,1]).message,/Interior squares/);
  assert.match(game.play([-1,4],[-2,2]).message,/entrance thresholds/);
  game.reset();
  assert.equal(game.placeQueen("Q1",[-1,4]).ok,true);assert.deepEqual(game.queenPosition("Q1"),[-1,4]);
  assert.equal(game.placeQueen("Q1",[-2,1]).ok,false,"Interior remains excluded");
  assert.equal(game.placeQueen("Q1",[-2,2]).ok,false,"A finite entrance threshold is not an exterior setup ray");
  assert.equal(game.placeQueen("Q1",game.queenPosition("Q2")).ok,false,"Occupied exterior squares remain excluded");
  const guarded=session([[0,0,"pawnsW"]],{regions});
  assert.match(guarded.placeQueen("Q1",[-1,1]).message,/guarded by a White/);
  assert.match(guarded.play(guarded.queenPosition("Q1"),[-1,1]).message,/guarded by a White/);
});

test("guarded ray sources cannot relocate, while a legal departure remains available",()=>{
  const regions={entryRays:[{x:-1,y:0,direction:1}],runs:{interior:[],corridors:[],uncertain:[]}};
  const game=session([[0,0,"pawnsW"],[-1,1,"queensB"]],{regions});
  assert.match(game.play([-1,1],[-6,3]).message,/entrance-ray square is guarded/);
  assert.equal(game.play([-1,1],[-2,1]).ok,true);
});

test("a real White capture locks ray relocation and Undo restores it",()=>{
  const regions={entryRays:[{x:2,y:-1,direction:-1}],runs:{interior:[],corridors:[],uncertain:[]}};
  const game=session([[1,1,"pawnsW"]],{regions}),other=game.queenPosition("Q2");
  assert.equal(game.play(game.queenPosition("Q1"),[2,-1]).turn.kind,"relocation");
  assert.equal(game.play([2,-1],[2,2]).turn.white.captured,"queensB");
  assert.match(game.play(other,[2,-2]).message,/locked after White/);
  game.undo();assert.equal(game.play(other,[2,-2]).turn.kind,"relocation");
  assert.equal(game.canRedo,false);
});

test("stationary pawn markers follow original identity through capture, replacement and Undo",()=>{
  const primary={source:"transitions/crossing.txt",width:44,height:44,pieces:[[20,22,"pawnsW"],[19,21,"pawnsW"],[20,25,"queensB"]]};
  const game=new BlackDeviationSession({template:primary,queenBudget:1});assert.deepEqual([...game.stationaryPawns],["20,22"]);
  const turn=game.play([20,25],[20,22]);assert.equal(turn.ok,true);assert.equal(game.board.get("20,22"),"pawnsW");
  assert.equal(game.stationaryPawns.size,0,"The replacement White pawn does not inherit the restriction marker");
  game.undo();assert.deepEqual([...game.stationaryPawns],["20,22"]);game.redo();assert.equal(game.stationaryPawns.size,0);
});

test("HALT king-shift setup permits its shuffle and the authored queen's winning continuation",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../../src/data/templates.json",import.meta.url)));
  const primary=templates.find(item=>item.source==="state_caps/halt_state_top.txt");
  const arrangement=localAuditArrangements(templates).arrangements.get(primary.source).find(item=>
    item.stateQueenOrigin?.join(",")==="24,16"&&arrangementBoard(primary,item).get("25,18")==="kingsB");
  const board=arrangementBoard(primary,arrangement),policy=compileAuditWhitePolicy(primary,board,arrangement.context,arrangement);
  const game=new BlackDeviationSession({template:primary,arrangement,policy}),initial=new Map(game.board);
  assert.equal(game.queens.length,3);
  assert.equal(game.releaseStopped,false);assert.equal(game.setupFailure,null);
  assert.equal(game.play([25,18],[25,19]).ok,true);assert.equal(game.cursor,1);
  assert.equal(game.turns[0].white.role,"halt-continuation");
  assert.equal(game.play([25,19],[25,18]).ok,true);assert.equal(game.outcome.winner,"W");
  game.reset();assert.equal(game.releaseStopped,false);assert.deepEqual(game.board,initial);
});
