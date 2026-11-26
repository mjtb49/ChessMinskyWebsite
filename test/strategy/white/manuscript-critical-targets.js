import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {arrangementBoard,BlackDeviationSession,legalSandboxMove} from "../../../src/review/deviations/black-deviation-session.js";
import {compileAuditWhitePolicy,horizontalDeviationContexts} from "../../../src/analysis/search/black-deviation-audit.js";
import {boardMove,finiteMoves} from "../../../src/chess/finite-review-board.js";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {chooseWhiteCapture,compileWhiteCapturePolicy,WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {chooseWhiteQueenRelease,whiteReleaseSafety} from "../../../src/strategy/release/white-queen-release.js";
import {checkBlackInteriorPartition} from "../../../src/analysis/components/black-interior-partition.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
const bySource=new Map(templates.map(t=>[t.source,t]));
const world=([x,y])=>[x+100,y+200];

// Each opening is conditional on Black spending the last tempo elsewhere.
// Preserve the actual prior bishop defense and the queen's approach in the
// translated viewer. The sandbox opens at the resulting authored phase.
async function missedDefense(source,queen,target,{approach,defense,blackReply,laterReplies={},expectedReplies={},followRelease=false,completeSequence=false,defended=false}={}){
  const template=bySource.get(source),context=horizontalDeviationContexts(template,templates)[0];
  const parts=context?.parts??[{source,offset:[0,0]}];
  const members=parts.map(p=>bySource.get(p.source));
  const store=new PositionStore({
    bounds:{minX:100,maxX:370,minY:200,maxY:400},chunkSize:512,
    maxComponentWidth:Math.max(...members.map(t=>t.width)),maxComponentHeight:Math.max(...members.map(t=>t.height)),
    chunks:{"0,0":{file:"memory"}},lines:[],states:[],kings:{white:[],black:[]},
    markers:{whiteQueenStart:world(approach??queen),registerQueens:[]},
  },members,"",{"0,0":parts.map((part,i)=>[i,i,...world(part.offset)])});
  const game=new SparseGame(store),strategy=new WhiteStrategy(store);
  game.dynamic.set(world(approach??queen).join(),"queensW");game.dynamic.set("1000,1100","knightsB");game.turn="B";
  const setup=[];
  if(approach){
    const [from,to]=defense;
    const bishop=await game.move(world(from),world(to));assert.ok(bishop.ok,bishop.message);
    const step=await game.move(world(approach),world(queen));assert.ok(step.ok,step.message);
    setup.push([from.join(),null],[to.join(),"bishopsB"]);
  }
  const arrangement={setup,context,stateQueenOrigin:queen};
  const policy=context?compileAuditWhitePolicy(template,arrangementBoard(template,arrangement),context,arrangement):null;
  const session=new BlackDeviationSession({template,arrangement,policy,stateQueen:queen,queenStops:[queen],queenBudget:0});
  const bounds={minX:0,minY:0,maxX:template.width-1,maxY:template.height-1};
  const blocked=followRelease?template.pieces.filter(([x,y,p])=>p==="queensW"
    &&!finiteMoves([x,y],p,session.board,bounds).size):[];
  let knight=[1000,1100];
  for(let i=0;i<(followRelease?20:1);i++){
    const response=i===0?blackReply:laterReplies[i];
    const next=knight[0]===1000?[1001,1102]:[1000,1100];
    const black=response?await game.move(...response.map(world)):await game.move(knight,next);
    assert.ok(black.ok,black.message);if(!response)knight=next;
    const local=response?session.play(...response):session.pass();assert.ok(local.ok,local.message);
    const actual=await strategy.propose(game);
    const move=local.turn.white;
    if(defended){
      assert.notDeepEqual(move.to,target);assert.notDeepEqual(actual.to,world(target));return;
    }
    assert.ok(actual.ok,`White turn ${i+1} in ${source}: ${actual.reason}. Sandbox: ${move.reason}`);
    if(i===0){assert.equal(move.piece,"queensW");assert.deepEqual(move.from,queen);
      assert.deepEqual(move.to,target);assert.equal(move.captured,"pawnsB");}
    if(expectedReplies[i])assert.deepEqual([move.from,move.to],expectedReplies[i]);
    assert.deepEqual(actual.from,world(move.from));assert.deepEqual(actual.to,world(move.to));
    assert.equal(actual.piece,move.piece);assert.equal(actual.captured,move.captured);
    const played=await strategy.play(game,actual);assert.ok(played.ok,played.message);
    if(completeSequence){
      if(i === expectedReplies.length - 1) return session;
      continue;
    }
    if(!followRelease||blocked.some(([x,y,p])=>session.board.get([x,y].join())===p
      &&finiteMoves([x,y],p,session.board,bounds).size))return;
  }
  assert.fail("The original wall queen remained blocked after 20 White replies.");
}

for(const side of ["l","r"]){
  const source=`transitions/transition_entrance_${side}_with_white_input.txt`;
  test(`Figure 22's ordinary ${side} entrance opens file 27 with the bishop on (20,13)`,async()=>{
    const route=[
      [[22,11],[23,10]], [[23,10],[25,10]], [[25,10],[27,10]], [[27,10],[26,10]],
      [[27,9],[27,10]], [[26,8],[27,9]], [[26,7],[26,8]],
    ];
    await missedDefense(`transitions/transition_entrance_${side}.txt`,[22,11],[23,10],{
      laterReplies:{2:[[22,15],[20,13]]},expectedReplies:route,followRelease:true,completeSequence:true,
    });
  });
  test(`Figure 22's ${side} WHITE corridor takes s12 and either entrance route threatens h27`,async()=>{
    await missedDefense(source,[22,11],[23,10]);
    for(const queen of [[22,25],[22,35]])
      await missedDefense(source,queen,[12,25],{approach:[22,11],defense:[[22,15],[20,13]]});
    await missedDefense(source,[39,25],[39,24]);
  });
  test(`Figure 22's ${side} repeat gate takes ah43 only when its actual bishop misses the return`,async()=>{
    const phase={approach:[39,25],defense:[[39,40],[31,32]]};
    await missedDefense(source,[39,42],[38,41],{...phase,followRelease:true});
    await missedDefense(source,[39,42],[38,41],{...phase,blackReply:[[31,32],[39,40]],defended:true});
  });
  for(const [label,laterReplies] of [
    ["outside tempi",{}],
    ["the bishop staying on (38,39)",{1:[[31,32],[38,39]]}],
    ["the immediate late return to (39,40)",{1:[[31,32],[39,40]]}],
  ]) test(`Figure 22's ${side} repeat gate follows the six prescribed moves after ${label}`,async()=>{
    const route = [
      [[39,42],[38,41]], [[38,41],[36,41]], [[36,41],[27,32]], [[27,32],[36,41]],
      [[27,31],[27,32]], [[27,30],[27,31]], [[27,29],[27,30]],
    ];
    await missedDefense(source,[39,42],[38,41],{approach:[39,25],defense:[[39,40],[31,32]],
      laterReplies,expectedReplies:route,followRelease:true,completeSequence:true});
  });

  test(`Figure 22's ${side} repeat gate takes the bishop on ah43 from the bridge before pushing the wall pawn`,async()=>{
    const route = [
      [[39,42],[38,41]], [[38,41],[36,41]], [[36,41],[27,32]], [[27,32],[36,41]],
      [[36,41],[38,41]], [[27,31],[27,32]], [[27,30],[27,31]], [[27,29],[27,30]],
    ];
    await missedDefense(source,[39,42],[38,41],{approach:[39,25],defense:[[39,40],[31,32]],
      laterReplies:{1:[[31,32],[38,39]],2:[[38,39],[39,40]],3:[[39,40],[38,41]]},
      expectedReplies:route,followRelease:true,completeSequence:true});
  });

  test(`the ${side} WHITE repeat queen takes the wall pawn directly after the bishop detour from the bridge`,async()=>{
    const route=[[[39,42],[38,41]],[[38,41],[36,41]],[[36,41],[37,42]],[[37,42],[27,32]],
      [[27,32],[36,41]],[[27,31],[27,32]],[[27,30],[27,31]],[[27,29],[27,30]]];
    await missedDefense(source,[39,42],[38,41],{approach:[39,25],defense:[[39,40],[31,32]],
      laterReplies:{1:[[31,32],[39,40]],2:[[39,40],[37,42]]},
      expectedReplies:route,followRelease:true,completeSequence:true});
  });

  test(`the ${side} WHITE repeat queen still visits the bridge before a detour and uses it when a direct capture is unsafe`,async()=>{
    const route=[[[39,42],[38,41]],[[38,41],[36,41]],[[36,41],[37,42]]];
    const session=await missedDefense(source,[39,42],[38,41],{approach:[39,25],defense:[[39,40],[31,32]],
      laterReplies:{1:[[31,32],[39,40]],2:[[39,40],[37,42]]},expectedReplies:route,followRelease:true,completeSequence:true});
    const {board:entries,options}=session.queenReleaseRequest(null,null,{pass:true});
    const board=new Map(entries);
    const capture=chooseWhiteQueenRelease(board,{...options,fixedRoutes:true});
    assert.deepEqual(capture.to,[27,32]);
    const history=options.history.filter(move=>move.piece!=="queensW"||move.to.join()!=="36,41")
      .map(move=>move.piece==="queensW"&&move.to.join()==="37,42"?{...move,from:[38,41]}:move);
    const beforeBridge=chooseWhiteQueenRelease(board,{...options,history,fixedRoutes:true});
    assert.deepEqual(beforeBridge.to,[36,41]);
    const guarded=new Map(board);
    guarded.set("25,33","knightsB");
    assert(legalSandboxMove(guarded,[37,42],[27,32]));
    assert(legalSandboxMove(boardMove(guarded,[37,42],[27,32]).board,[25,33],[27,32]));
    const defended=chooseWhiteQueenRelease(guarded,{...options,fixedRoutes:true});
    assert.deepEqual(defended.to,[36,41]);
    // The queen can travel to the pawn, but taking it now exposes a cross-interior target.
    const blocked=chooseWhiteQueenRelease(board,{...options,fixedRoutes:true,checkInteriorTargets:position=>
      position.get("27,32")==="queensW"?[{kind:"black-piece-can-reach-other-interior"}]:[]});
    assert.deepEqual(blocked.to,[36,41]);
  });

  test(`Figure 22's ${side} repeat gate releases the wall queen when Black continues from ah43 to internal square 4`,async()=>{
    await missedDefense(source,[39,42],[38,41],{approach:[39,25],defense:[[39,40],[31,32]],
      laterReplies:{1:[[31,32],[38,39]],2:[[38,39],[39,40]],3:[[39,40],[38,41]],4:[[38,41],[39,42]]},
      expectedReplies:[[[39,42],[38,41]],[[38,41],[36,41]],[[36,41],[27,32]],[[27,32],[36,41]],
        [[27,31],[27,32]],[[27,30],[27,31]],[[27,29],[27,30]]],
      followRelease:true,completeSequence:true});
  });

}

test("WHITE entrance guardians still clear a wall when a pawn reoccupies s12 or the bishop attacks the h27 clearance",async()=>{
  const source="transitions/transition_entrance_r_with_white_input.txt";
  await missedDefense(source,[22,11],[23,10],{
    laterReplies:{1:[[22,15],[20,13]],2:[[23,11],[23,10]]},
    expectedReplies:{1:[[23,10],[25,10]],2:[[25,10],[27,10]]},followRelease:true,
  });
  await missedDefense(source,[22,35],[12,25],{
    approach:[22,11],defense:[[22,15],[20,13]],
    laterReplies:{1:[[20,13],[22,15]],2:[[22,15],[11,26]]},
    expectedReplies:{1:[[12,25],[10,25]],2:[[10,25],[11,24]]},followRelease:true,
  });
});

test("WHITE resumes the file-29 guardians after a mandatory bishop capture midway through their clearance",async()=>{
  await missedDefense("transitions/transition_entrance_r_with_white_input.txt",[22,11],[23,10],{
    laterReplies:{2:[[22,15],[20,13]],3:[[20,13],[22,15]],4:[[22,15],[21,14]],
      5:[[23,11],[23,10]],6:[[21,14],[23,12]],7:[[24,12],[24,11]]},
    expectedReplies:[[[22,11],[23,10]],[[23,10],[25,10]],[[25,10],[27,10]],[[27,10],[29,10]],
      [[29,10],[25,10]],[[29,9],[29,10]],[[24,11],[23,12]],[[25,10],[26,9]],
      [[28,8],[29,9]],[[27,7],[28,8]]],
    followRelease:true,completeSequence:true,
  });
});

test("the repeat gate declines the same bridge when an independent Black knight guards it",()=>{
  const template=bySource.get("transitions/transition_entrance_r_with_white_input.txt");
  const context=horizontalDeviationContexts(template,templates)[0],stateQueen=[39,42];
  const arrangement={context,stateQueenOrigin:stateQueen,setup:[["39,40",null],["31,32","bishopsB"],["39,42","queensW"]]};
  const policy=compileAuditWhitePolicy(template,arrangementBoard(template,arrangement),context,arrangement);
  const session=new BlackDeviationSession({template,arrangement,stateQueen,policy,queenBudget:0,queenStops:[stateQueen]});
  const request=session.queenReleaseRequest(null,null,{pass:true});
  const first=boardMove(new Map(request.board),stateQueen,[38,41]),black=boardMove(first.board,[31,32],[38,39]);
  // A conditional independent defender on an originally empty square can now take the bridge.
  assert.equal(black.board.has("34,42"),false);black.board.set("34,42","knightsB");
  const history=[{...first.move,side:"W"},{...black.move,side:"B"}],options={...request.options,stateQueen:[38,41],history};
  const trial=boardMove(black.board,[38,41],[36,41]);
  const safety=whiteReleaseSafety(trial.board,{...options,stateQueen:[36,41],history:[...history,trial.move]});
  assert.ok(safety.violations.some(v=>v.kind==="state-queen-capturable"&&v.from.join()==="34,42"&&v.to.join()==="36,41"));
  const reply=chooseWhiteQueenRelease(black.board,options);
  assert.notDeepEqual([reply.from,reply.to],[[38,41],[36,41]]);
});

test("a compulsory bishop capture during the WHITE repeat excursion immediately liberates another original queen",async()=>{
  await missedDefense("transitions/transition_entrance_r_with_white_input.txt",[39,42],[38,41],{
    approach:[39,25],defense:[[39,40],[31,32]],laterReplies:{3:[[22,15],[13,24]]},followRelease:true,
  });
});

test("the WHITE repeat return still guards both holes after a distant exit guardian recaptures",async()=>{
  await missedDefense("transitions/transition_entrance_r_with_white_input.txt",[39,42],[38,41],{
    approach:[39,25],defense:[[39,40],[31,32]],laterReplies:{3:[[148,42],[147,43]]},followRelease:true,
  });
});

test("Figure 23's j14/ab14 and p12/v12 threats follow the bishop actually played",async()=>{
  const source="transitions/transition_exit.txt";
  for(const [queen,target,defense,second]of [
    [[13,14],[13,13],[[16,14],[14,12]],[19,11]],
    [[31,14],[31,13],[[28,14],[30,12]],[25,11]],
  ]){
    await missedDefense(source,queen,target);
    await missedDefense(source,[22,14],second,{approach:queen,defense});
  }
});

test("Figure 23's horizontal i15, j15 and k15 entrances all threaten j14",async()=>{
  for(const x of [12,13,14])await missedDefense("transitions/transition_exit_with_white_input.txt",[x,14],[13,13]);
});

test("both arms of the Figure 27 fork physically release an original queen after the other arm is defended",async()=>{
  const common={approach:[4,26],defense:[[12,26],[8,22]],followRelease:true};
  await missedDefense("transitions/fifty_move_rule_gate.txt",[22,26],[23,25],
    {...common,blackReply:[[8,22],[12,26]]});
  await missedDefense("transitions/fifty_move_rule_gate.txt",[22,26],[17,21],
    {...common,blackReply:[[24,12],[30,18]]});
});

test("Figure 27's right bishop on (22,26) permits the immediate file-27 queen liberation",async()=>{
  const source="transitions/fifty_move_rule_gate.txt";
  const session=await missedDefense(source,[22,26],[23,25],{
    approach:[4,26],defense:[[12,26],[8,22]],blackReply:[[8,22],[12,26]],
    laterReplies:{1:[[24,12],[28,16]],2:[[28,16],[24,12]],3:[[24,12],[30,18]],4:[[30,18],[22,26]]},
    expectedReplies:[[[22,26],[23,25]],[[23,25],[27,29]],[[27,29],[24,26]],[[27,28],[27,29]],[[27,27],[27,28]]],
    followRelease:true,completeSequence:true,
  });
  const {board,regions}=session;
  assert.equal(board.get("28,26"),"queensW");
  assert.ok(finiteMoves([28,26],"queensW",board,regions.bounds).has("27,27"));
  assert.deepEqual(session.checkPosition(board,session.history,{allowPendingPawnCapture:false}).violations,[]);
  // Continue manually after the endpoint. If White ignores B×(15,27), an
  // actual crossing on (14,26) must still be detected before White replies.
  let manual=board;
  const history=[...session.history];
  for(const [from,to] of [[[22,26],[19,23]],[[28,26],[27,27]],[[19,23],[15,27]],
    [[27,27],[28,26]],[[15,27],[14,26]]]){
    const piece=manual.get(from.join());
    assert.ok(finiteMoves(from,piece,manual,regions.bounds).has(to.join()));
    const next=boardMove(manual,from,to);manual=next.board;
    history.push({...next.move,side:piece.at(-1)});
  }
  const {violations}=checkBlackInteriorPartition(manual,{baseline:session.interiorBaseline,
    boundary:session.boundaryBaseline,history,blackToMove:false});
  assert.ok(violations.some(v=>v.kind==="black-piece-crossed-interior"&&v.to.join()==="14,26"
    &&v.fromArea.endsWith("/interior-3")&&v.toArea.endsWith("/interior-2")));
});

test("Figure 27's upper bishop can reach (18,20) while White opens the file-17 wall",async()=>{
  const source="transitions/fifty_move_rule_gate.txt";
  const session=await missedDefense(source,[22,26],[17,21],{
    approach:[4,26],defense:[[12,26],[8,22]],blackReply:[[24,12],[30,18]],
    laterReplies:{1:[[8,22],[12,26]],2:[[12,26],[18,20]]},
    expectedReplies:[[[22,26],[17,21]],[[17,21],[19,23]],[[17,20],[17,21]],[[17,19],[17,20]],[[17,18],[17,19]]],
    followRelease:true,completeSequence:true,
  });
  assert.equal(session.board.get("18,20"),"bishopsB");
  assert.equal(session.board.get("16,17"),"queensW");
  assert.ok(finiteMoves([16,17],"queensW",session.board,session.bounds).has("17,18"));
  assert.deepEqual(session.checkPosition(session.board,session.history,{allowPendingPawnCapture:false}).violations,[]);
  const moved=session.pass().turn.white;
  assert.deepEqual([moved.from,moved.to],[[16,17],[17,18]]);
});

test("all seven Figure 24 rook incursions have the manuscript's physical recapture",()=>{
  const template=bySource.get("transitions/crossing.txt"),original=arrangementBoard(template),policy=compileWhiteCapturePolicy(template);
  // The black rook in the printed diagram is m15, locally (22,23).
  // If another file/rank is required, start the check after a legal rook step.
  const start=[22,23];
  for(const [via,target,guardian]of [
    [start,[22,24],[22,25]],[[21,23],[21,24],[22,25]],[[23,23],[23,24],[22,25]],
    [[22,22],[20,22],[19,21]],[[22,22],[24,22],[25,21]],
    [[21,23],[21,21],[22,20]],[[23,23],[23,21],[22,20]],
  ]){
    let board=original;
    if(via!==start){assert.ok(legalSandboxMove(board,start,via));board=boardMove(board,start,via).board;}
    assert.ok(legalSandboxMove(board,via,target));
    const after=boardMove(board,via,target),reply=chooseWhiteCapture(after.board,after.move,policy);
    assert.ok(reply.ok,reply.reason);assert.deepEqual(reply.from,guardian);assert.deepEqual(reply.to,target);
    assert.equal(reply.captured,"rooksB");assert.ok(legalSandboxMove(after.board,guardian,target));
  }
});
