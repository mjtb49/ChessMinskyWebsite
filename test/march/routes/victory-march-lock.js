import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {marchMoveAllowed,proposeVictoryMarch} from "../../../src/march/victory-march.js";
import {firstMarchLockCapture} from "../../../src/march/routes/victory-march-destination.js";
import {checkedTransitionPath} from "../../../src/march/routes/victory-march-transition-path.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
const lock=templates.find(t=>t.source==="transitions/bishop_lock.txt");
const halt=templates.find(t=>t.source==="state_caps/halt_state_top.txt");
const same=(a,b)=>a && b && a[0]===b[0] && a[1]===b[1];

async function queue(above,count=3,kingless=false) {
  const y=above?18:-20, nearest=above?18:-1, step=above?1:-1;
  const pieces=Array.from({length:20},(_,i)=>[[3,i,"pawnsW"],[5,i,"pawnsW"]]).flat();
  for(let i=0;i<count;i++)pieces.push([4,nearest-y+(3+i)*step,"queensW"]);
  const source={source:"test/activated-wall",width:6,height:20,pieces};
  const roof={source:"misc/wall_horizontal.txt",width:44,height:10,pieces:[]};
  const chunk={"0,0":[[0,0,0,0]],"0,-1":[],"-2,0":[[2,2,-128,0]]};
  const part=[1,1,0,y];
  chunk[above?"0,0":"0,-1"].push(part);
  const manifest={bounds:{minX:-135,minY:-10,maxX:40,maxY:90},maxComponentWidth:88,maxComponentHeight:36,
    chunkSize:64,chunks:Object.fromEntries(Object.keys(chunk).map(k=>[k,{file:k}])),lines:[],states:[[0,1,-128,40,-64,-5]],
    kings:{black:[[-103,19]]},markers:{whiteQueenStart:[-97,-33],registerQueens:[]},
    overview:{components:[[0,0,0],[2,-128,0]],walls:[["h",3,70,-128,40]]}};
  if(kingless) {
    manifest.kings.black=[];
    manifest.overview.components.pop();
    delete chunk["-2,0"];
    delete manifest.chunks["-2,0"];
  }
  const game=new SparseGame(new PositionStore(manifest,[lock,source,halt,roof],"",chunk));
  // Move three genuine, distinct original wall queens into formation. The
  // bishop shuttles locally. Commitments work without strategy annotations.
  for(let i=0;i<count;i++) {
    assert.ok((await game.move([4,nearest+(3+i)*step],[4,nearest+i*step])).ok);
    assert.ok((await game.move(i%2===0?[5,9]:[4,8],i%2===0?[4,8]:[5,9])).ok);
  }
  const strategy=new WhiteStrategy(game.store);
  return {game,march:{part,ply:0,origin:[4,nearest+3*step]},strategy,invariants:await strategy.worldInvariants()};
}

for(const above of [false,true])for(const mode of ["take","wait","delay"]) {
  test(`a closed lock entered from ${above?"above":"below"} handles Black's ${mode} replies`,async()=>{
    const {game,march,invariants,strategy}=await queue(above),exit=above?[8,12]:[-1,4],seen=new Set();
    let escaped=false,assault=false;
    for(let turn=0;turn<12;turn++) {
      const move=await strategy.propose(game);
      assert.ok(move.ok,JSON.stringify(game.history.slice(6).map(m=>[m.from,m.to]))+" "+move.reason);
      assert.ok(await marchMoveAllowed(game,move,march,{invariants}));
      assert.ok((await game.move(move.from,move.to)).ok);
      assault ||= move.marchStage==="bishop-lock-assault";
      assert.ok((await invariants.inspect(game)).ok);
      if(same(move.to,exit)){escaped=true;break;}
      // Black may close either way, take immediately, or defer the first
      // pawn capture until the next reserve has joined the column.
      const moves=[];
      for(const [x,y] of [[5,5],[5,13],[6,14]]) {
        if(await game.pieceAt(x,y)!=="pawnsB")continue;
        for(const dx of [-1,1]) {
          const to=[x+dx,y-1];
          if(await game.pieceAt(...to)==="queensW")moves.push([[x,y],to]);
        }
      }
      let black;
      for(const attack of moves) {
        const key=attack[0].join();
        if(mode==="take" || mode==="delay" && seen.has(key)){black=attack;break;}
        seen.add(key);
      }
      black??=await game.pieceAt(5,9)==="bishopsB"?[[5,9],[4,10]]:
        await game.pieceAt(4,10)==="bishopsB"?[[4,10],[5,9]]:[[4,8],[5,9]];
      assert.ok((await game.move(...black)).ok);
      assert.ok((await invariants.inspect(game)).ok);
    }
    assert.ok(assault,"This is a physical assault from the pipe.");
    assert.ok(escaped,"A surviving wall queen reached the side.");
  });
}

test("a queen turning down a passage cannot invite the pawn behind her into an entrance",async()=>{
  const part=[0,0,0,0],start=[7,4],to=[4,3];
  const store=new PositionStore({chunkSize:64,maxComponentWidth:lock.width,maxComponentHeight:lock.height,
    chunks:{"0,0":{}},lines:[],bounds:{minX:0,maxX:8,minY:0,maxY:17}},[lock],"",{"0,0":[part]});
  const game=new SparseGame(store);
  game.dynamic.set(start.join(),"queensW");
  game.removed.add("3,4").add("5,4");
  let rehearsals=0;
  const path=()=>checkedTransitionPath(game,{part},{actors:[start],owns:at=>same(at,start)},
    [{to,stage:"bishop-lock"}],(from,goal,via)=>({move:{from,to:via??goal.to,piece:"queensW",captured:null}}),
    ()=>true,(_,[x,y])=>y===4&&x>=5&&x<=7||x===4&&y===3,{staticCaptureRestriction:()=>false},
    null,async()=>{rehearsals++;return true;});
  // After Q(5,4) followed by Q(4,3), the pawn on (5,5) could advance
  // into (5,4) and immediately threaten the occupied entrance (4,3).
  assert.equal(await path(),null);
  assert.equal(rehearsals,0);
  game.removed.add("5,5");
  assert.deepEqual((await path()).move.to,[5,4]);
  assert.equal(rehearsals,1);
});

test("one queen in a closed pipe has no multi-queen assault",async()=>{
  const {game,march,invariants}=await queue(true,1);
  const proposal=await proposeVictoryMarch(game,march,{invariants});
  assert.notEqual(proposal.marchStage,"bishop-lock-assault");
});

test("an additional defender prevents the upper pipe sacrifice",async()=>{
  const {game,march,invariants}=await queue(true);
  // This extra Black attacker can take on (4,12), outside the authored
  // exchange with the flank pawn on (5,13).
  game.dynamic.set("2,11","knightsB");
  const proposal=await proposeVictoryMarch(game,march,{invariants});
  assert.notEqual(proposal.marchStage,"bishop-lock-assault");
});

test("a kingless lock milestone follows a displaced pawn, survives Black's reply, and clears on Undo",async()=>{
  const {game,march,strategy}=await queue(false,3,true);
  try {
    const challenge=await strategy.propose(game);
    assert.ok(challenge.ok,challenge.reason);
    assert.ok((await strategy.play(game,challenge)).ok);
    assert.equal(firstMarchLockCapture(game,march),null);
    assert.ok((await game.move([5,5],[4,4])).ok);
    const reply=await strategy.propose(game);
    assert.ok(reply.ok,reply.reason);
    const result=await strategy.play(game,reply);
    assert.ok(result.ok,result.message);
    const expected={ply:game.history.length,lock:[0,0],pawnOrigin:[5,5],square:[4,4]};
    assert.deepEqual(result.marchMilestone,expected);
    assert.deepEqual(firstMarchLockCapture(game,march),expected);
    assert.equal(game.outcome,null);
    assert.ok((await game.move([4,8],[5,9])).ok);
    const done=await strategy.propose(game);
    assert.equal(done.ok,false);assert.deepEqual(done.marchMilestone,expected);
    game.undo();game.undo();
    assert.equal(firstMarchLockCapture(game,march),null);
    const again=await strategy.propose(game);
    assert.ok(again.ok,again.reason);
    assert.deepEqual(again.marchMilestone,expected);
  } finally {strategy.dispose();}
});
