import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {SparseGame} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {publishedFourStateBoard} from "../../../tools/march/probes/probe-four-state-interiors.js";
import {marchLockSideClosed} from "../../../src/march/routes/victory-march-lock.js";
import {marchDestination} from "../../../src/march/routes/victory-march-destination.js";

test("a queen in a closed transition triangle can breach a neighbouring gate, assemble from above and open the lock",async()=>{
  const library=expandFourStateMarch(JSON.parse(await readFile(new URL("../../../src/data/march-four-interiors.json",import.meta.url),"utf8")));
  const example=library.games.find(g=>g.position==="four-state-machine-fifty"&&g.style==="king"&&
    g.moves.some(m=>m.stage==="gate-wall")&&g.moves.some(m=>m.stage==="assemble-lock")&&g.moves.some(m=>m.stage==="bishop-lock-assault"));
  assert.ok(example,"The four-state collection includes the physical transition triangle and upper lock assault.");
  const {store}=await publishedFourStateBoard(true),board=new SparseGame(store);
  const playback=await MachinePlayback.attach(board),strategy=new WhiteStrategy(store);
  const stages=new Set(["gate-wall","assemble-lock","bishop-lock-assault"]);
  try{
    const moves=[...library.positions[example.position].mainline.slice(0,example.prefix),...example.moves];
    for(const move of moves){
      if(stages.has(move.stage)){
        const response=await strategy.propose(board,{playback});
        assert.ok(response.ok,move.stage+" at ("+move.from+") to ("+move.to+"): "+response.reason);
        assert.equal(response.marchStage,move.stage);
        assert.deepEqual(response.from,move.from);
        assert.deepEqual(response.to,move.to);
        stages.delete(move.stage);
      }
      const result=await board.move(move.from,move.to);
      assert.ok(result.ok,result.message);
      if(!stages.size)break;
    }
    assert.equal(stages.size,0);
  }finally{strategy.dispose();}
});

test("a closed transition triangle can open both native bands of the same diagonal crossing and reach HALT",async()=>{
  const library=expandFourStateMarch(JSON.parse(await readFile(new URL("../../../src/data/march-four-interiors.json",import.meta.url),"utf8")));
  for(const id of ["four-state-machine","four-state-machine-fifty"]){
    const game=library.games.find(g=>g.position===id&&g.style==="king"&&g.outcome==="White captured the king"&&
      g.activations.filter(a=>a.source==="transitions/crossing.txt").length===2);
    assert.ok(game,id+" has a physical passive-defense example through a transition crossing");
    const [upper,lower]=game.activations.filter(a=>a.source==="transitions/crossing.txt");
    assert.deepEqual(upper.componentOrigin,lower.componentOrigin);
    assert.ok(upper.queenOrigin[1]>lower.queenOrigin[1]);
    const [x,y]=upper.componentOrigin;
    const m=game.moves.slice(upper.ply-game.prefix,lower.ply-game.prefix);
    const captures=m.filter(move=>move.piece==="queensW"&&move.captured);
    assert.ok(m.some(move=>move.stage==="clear-floor-rook"&&move.piece==="rooksW"));
    assert.ok(m.some(move=>move.stage==="open-wall"&&move.piece==="pawnsW"));
    for(const [dx,dy,piece] of [[22,23,"rooksB"],[22,21,"pawnsB"],[21,20,"pawnsB"],[23,20,"pawnsB"]]){
      assert.ok(captures.some(move=>move.to[0]===x+dx&&move.to[1]===y+dy&&move.captured===piece));
    }
    assert.ok(game.moves.slice(lower.ply-game.prefix).some(move=>move.stage==="bishop-lock"&&move.captured==="pawnsB"));
    assert.equal(game.moves.at(-1).captured,"kingsB");
  }
});

test("taking both flank pawns closes the objective for a fresh three-queen assault on that side",async()=>{
  const lib=expandFourStateMarch(JSON.parse(await readFile(new URL("../../../src/data/march-four-interiors.json",import.meta.url),"utf8")));
  const game=lib.games.find(g=>g.id==="four-state-machine-fifty-ply-97");
  assert.equal(game?.outcome,"White captured the king");
  const {store}=await publishedFourStateBoard(true),board=new SparseGame(store);
  const flanks=new Map(),cleared=new Set();
  for(const lock of marchDestination(store).locks){
    const [x,y]=lock;
    assert.ok(await marchLockSideClosed(board,lock,false));
    for(const dx of [3,5])flanks.set([x+dx,y+4].join(),lock);
  }
  for(const move of [...lib.positions[game.position].mainline.slice(0,game.prefix),...game.moves]){
    if(move.stage==="assemble-lock")for(const [x,y] of cleared){
      assert.ok(move.to[0]!==x+4||move.to[1]>y+4||move.to[1]<y-4,"White assembled below an already open lock");
    }
    const applied=await board.move(move.from,move.to);assert.ok(applied.ok,applied.message);
    const lock=move.captured==="pawnsB"&&flanks.get(move.to.join());
    if(lock&&!await marchLockSideClosed(board,lock,false))cleared.add(lock);
  }
  assert.ok(cleared.size,"The physical route must open at least one lock");
  assert.equal(board.outcome.winner,"W");
});

test("a traveller under the WHITE entrance wall can activate its diagonal queen and reach HALT",async()=>{
  const fixture=JSON.parse(await readFile(new URL("../../fixtures/four-white-entrance-flank.json",import.meta.url),"utf8"));
  const lib=expandFourStateMarch(JSON.parse(await readFile(new URL("../../../src/data/march-four-interiors.json",import.meta.url),"utf8")));
  const {store,id}=await publishedFourStateBoard(false),board=new SparseGame(store);
  const playback=await MachinePlayback.attach(board),strategy=new WhiteStrategy(store);
  const line=lib.positions[id].mainline.slice(0,fixture.mainlinePlies);
  const entry=fixture.moves.map(([x,y,u,v])=>({from:[x,y],to:[u,v]}));
  for(const m of [...line,...entry])assert.ok((await board.move(m.from,m.to)).ok);
  const [x,y]=store.manifest.kings.black[0];
  let captured=false,activated=false;
  try{
    for(let n=0;n<90&&!board.outcome;n++){
      if(board.turn==="B"){
        const home=await board.pieceAt(x,y)==="kingsB";
        assert.ok((await board.move([x,home?y:y-1],[x,home?y-1:y])).ok);
        continue;
      }
      const w=await strategy.propose(board,{playback});
      assert.ok(w.ok,w.reason);
      if(w.to.join()==="127,78"&&await board.pieceAt(...w.to)==="pawnsB")captured=true;
      if(w.from.join()==="128,75"&&w.to.join()==="127,76"&&w.marchStage==="activate-wall")activated=true;
      assert.ok((await strategy.play(board,w)).ok);
    }
    assert.ok(captured&&activated,"the white rook freed the queen on the adjacent file");
    assert.equal(board.outcome?.winner,"W");
  }finally{strategy.dispose();}
});

