import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {arrangementBoard,BlackDeviationSession,legalSandboxMove} from "../dist/black-deviation-session.js";
import {compileAuditWhitePolicy,horizontalDeviationContexts} from "../dist/black-deviation-audit.js";
import {boardMove,finiteMoves} from "../dist/finite-review-board.js";
import {SparseGame} from "../dist/game.js";
import {PositionStore} from "../dist/position-store.js";
import {chooseWhiteCapture,compileWhiteCapturePolicy,WhiteStrategy} from "../dist/white-strategy.js";
import {chooseWhiteQueenRelease,whiteReleaseSafety} from "../dist/white-queen-release.js";

const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url),"utf8"));
const bySource=new Map(templates.map(t=>[t.source,t]));
const world=([x,y])=>[x+100,y+200];

// Each opening is conditional on Black spending the last tempo elsewhere.
// Preserve the actual prior bishop defense and the queen's approach in the
// translated viewer. The sandbox opens at the resulting authored phase.
async function missedDefense(source,queen,target,{approach,defense,blackReply,laterReplies={},expectedReplies={},followRelease=false,defended=false}={}){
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
    assert.ok(actual.ok,actual.reason);
    if(i===0){assert.equal(move.piece,"queensW");assert.deepEqual(move.from,queen);
      assert.deepEqual(move.to,target);assert.equal(move.captured,"pawnsB");}
    if(expectedReplies[i])assert.deepEqual([move.from,move.to],expectedReplies[i]);
    assert.deepEqual(actual.from,world(move.from));assert.deepEqual(actual.to,world(move.to));
    assert.equal(actual.piece,move.piece);assert.equal(actual.captured,move.captured);
    const played=await strategy.play(game,actual);assert.ok(played.ok,played.message);
    if(!followRelease||blocked.some(([x,y,p])=>session.board.get([x,y].join())===p
      &&finiteMoves([x,y],p,session.board,bounds).size))return;
  }
  assert.fail("The original wall queen remained blocked after 20 White replies.");
}

for(const side of ["l","r"]){
  const source=`transitions/transition_entrance_${side}_with_white_input.txt`;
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
  test(`Figure 22's ${side} repeat gate clears the wall after the bishop leaves gamma for (38,39)`,async()=>{
    await missedDefense(source,[39,42],[38,41],{approach:[39,25],defense:[[39,40],[31,32]],
      laterReplies:{1:[[31,32],[38,39]]},expectedReplies:{1:[[38,41],[36,41]],2:[[36,41],[27,32]]},followRelease:true});
  });
}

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
