import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {crossingRookFixture,playRookLine,probeRookTree} from "../../../tools/march/probes/probe-march-crossing-rook.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {crossingRookGames} from "../../../src/review/march/games/march-crossing-rook-replays.js";
import {readMarchReplay} from "../../../src/review/march/march-physical-replay.js";

const data=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name+".json",import.meta.url)));

test("the crossing probe records a Black king capture or a clock draw on Black's actual ply",async()=>{
  const f=await crossingRookFixture(true),start=243,step=[21,23];
  try{
    for(const [captured,outcome] of [["kingsW","Black captured the king"],[null,"Fifty-move draw"]]){
      const position=()=>{
        const game=f.position(start);
        if(captured)game.dynamic.set(f.at(step).join(),captured);
        else game.halfmoves=99;
        return game;
      };
      const result=await playRookLine({...f,position},start,[step]);
      assert.equal(result.outcome,outcome);
      assert.equal(result.moves.length,1);
      assert.equal(result.moves[0].captured??null,captured);
      const tree=await probeRookTree({...f,position},{start,depth:1});
      assert.ok(tree.failures.some(leaf=>leaf.line[0]?.join()===step.join()&&leaf.reason===outcome&&leaf.ply===start+1));
    }
  }finally{f.policy.dispose();}
});
for(const clocked of [false,true])test("both crossing wings respond to every first rook move through the approach and activation, clock gates "+clocked,async()=>{
  const f=await crossingRookFixture(clocked);
  try{
    let legal=0,waits=0;
    for(let offset=-10;offset<=12;offset+=2){
      const result=await probeRookTree(f,{start:f.first.ply+offset,depth:1});
      assert.equal(result.rookMoves,4);assert.deepEqual(result.failures,[]);
      legal+=result.rookMoves;waits+=result.waits;
    }
    assert.equal(legal,48);assert.equal(waits,12);
    const four=expandFourStateMarch(await data("march-four-interiors"));
    const {record,crossingOrigin}=crossingRookGames(four,await data("march-crossing-rooks")).find(({record:g})=>g.base===f.record.id||g.id===f.record.id+"-crossing-rook");
    assert.deepEqual(crossingOrigin,f.first.componentOrigin);
    const replay=await readMarchReplay(f.store,four.positions[record.position],record);
    const moves=replay.moves.slice(record.challengePly-1),rookTurns=moves.filter(m=>m.role==="Crossing rook");
    assert.equal(rookTurns.length,clocked?2:3);
    assert.equal(rookTurns.some(m=>m.captured==="queensW"),clocked);
    assert.ok(moves.some(m=>m.captured==="rooksB"));
    assert.equal(moves.at(-1).captured,"kingsB");
    if(clocked)await assert.rejects(readMarchReplay(f.store,four.positions[record.position],
      {...record,outcome:"Black captured the king"}),/saved result differs from the physical end position/);
  }finally{f.policy.dispose();}
});

test("a lone native in the clocked crossing keeps the rook's central file covered while taking the outer pawn",async()=>{
  const f=await crossingRookFixture(true);
  try{
    const game=await playRookLine(f,243,[[21,23],[21,22],[23,22],[21,22],[22,22]]);
    const native=game.moves[9];
    assert.deepEqual(native.from,f.at([23,20]));assert.deepEqual(native.to,f.at([24,19]));
    assert.equal(native.captured,"pawnsB");assert.equal(game.moves.at(-1).captured,"kingsB",game.detail);
  }finally{f.policy.dispose();}
});

test("the surviving patrol can guard the left flank while White enters the lower crossing band diagonally",async()=>{
  const f=await crossingRookFixture(false);
  try{
    const four=expandFourStateMarch(await data("march-four-interiors"));
    const {record}=crossingRookGames(four,await data("march-crossing-rooks")).find(g=>g.record.id==="four-state-machine-ply-153-rook-patrol");
    assert.equal(record.challengePly,218);
    const branches=record.moves.slice(209-record.prefix);
    assert.equal(branches.filter(m=>m.role==="Crossing rook").length,5);
    assert.ok(!branches.some(m=>m.captured==="rooksB"));
    const guarded=f.position(209);
    for(let i=0;i<20;i++){
      const m=branches[i];assert.ok((await guarded.move(m.from,m.to)).ok);
      if(i<9||guarded.turn!=="B")continue;
      const result=await probeRookTree({...f,position:()=>guarded},{start:guarded.history.length,depth:1,initialRook:f.at([21,22])});
      assert.equal(result.rookMoves,8);assert.equal(result.waits,1);
      assert.deepEqual(result.failures,[]);
    }
    for(const patrol of [[22,22],[23,22]]){
      const end=await playRookLine(f,209,[[23,23],[23,22],[21,22],patrol,[21,22],null,null]);
      assert.equal(end.outcome,"White captured the king",end.detail);
      const side=end.moves.findIndex(m=>m.captured==="pawnsB"&&m.to.join()===f.at([24,19]).join());
      assert.ok(side>=0);
      assert.deepEqual(end.moves[side+2].from,f.at([24,19]));
      assert.deepEqual(end.moves[side+2].to,f.at([21,16]));
      assert.equal(end.moves.at(-1).captured,"kingsB");
    }
    // The central band also has a physical right-wing opening. Move its
    // vacancy through the reflected rook and pawn, then use the live policy
    // for every response to the reflected Black patrol.
    const mirrored=f.position(201),reflect=([x,y])=>[2*f.original[0]-x,y];
    for(const m of f.moves.slice(201,209)){
      const white=m.piece.endsWith("W");
      assert.ok((await mirrored.move(white?reflect(m.from):m.from,white?reflect(m.to):m.to)).ok);
    }
    const other=await playRookLine({...f,position:()=>mirrored},209,[[21,23],[21,22],[23,22],[22,22],[23,22],null,null]);
    assert.equal(other.outcome,"White captured the king",other.detail);
    assert.ok(other.moves.some(m=>m.captured==="pawnsB"&&m.to.join()===f.at([20,19]).join()));
  }finally{f.policy.dispose();}
});

test("White captures the crossing rook before it escapes along either flank",async()=>{
  const f=await crossingRookFixture(false);
  try{
    const four=expandFourStateMarch(await data("march-four-interiors"));
    const {record}=crossingRookGames(four,await data("march-crossing-rooks")).find(g=>g.record.id==="four-state-machine-ply-153-rook-escape");
    assert.equal(record.challengePly,224);
    const patrol=[[23,23],[23,22],[21,22],[22,22],null,null,[21,22],[21,20],[19,20]];
    const live=await playRookLine(f,209,patrol);
    const physical=m=>[m.from,m.to,m.piece,m.captured];
    assert.deepEqual(live.moves.map(physical),record.moves.slice(209-record.prefix).map(physical));
    assert.deepEqual(physical(live.moves[223-210]),[f.at([21,20]),f.at([20,19]),"queensW","pawnsB"]);
    assert.deepEqual(physical(live.moves[224-210]),[f.at([21,22]),f.at([21,20]),"rooksB",undefined]);
    assert.equal(live.moves[225-210].captured,"rooksB",live.detail);
    assert.deepEqual(live.moves[225-210].to,f.at([21,20]));
    assert.equal(live.moves[226-210].piece,"kingsB");
    assert.ok(live.moves.slice(226-210).every(m=>m.piece!=="rooksB"));
    assert.equal(live.moves.at(-1).captured,"kingsB",live.detail);
    const early=await playRookLine(f,209,[[23,23],[23,22],[21,22],[22,22],[23,22],[23,20]]);
    assert.equal(early.outcome,"White captured the king",early.detail);
    assert.ok(early.moves.some(m=>m.captured==="rooksB"&&m.to.join()===f.at([23,20]).join()));
  }finally{f.policy.dispose();}
});

test("a rook approaching an empty flank or leaving a pawn undefended cannot reach the outer files",async()=>{
  const f=await crossingRookFixture(false);
  try{
    for(const [patrol,takePly,cover,take] of [
      [[[23,23],[23,22],[23,23],[23,22],[21,22],[21,20]],221,[20,19],[21,20]],
      [[[23,23],[23,22],[21,22],[23,22],[23,23],[22,23]],221,[22,21],[22,23]],
      [[[23,23],[23,22],null,[22,22],[21,22],[21,24],[21,23],[22,23],[21,23],[21,20],[19,20]],221,[20,19],[21,24]],
      [[[23,23],[23,22],[21,22],[22,22],[23,22],[22,22],[23,22],[21,22],[22,22],[22,21]],229,[22,25],[22,21]]
    ]){
      const game=await playRookLine(f,209,patrol);
      assert.equal(game.outcome,"White captured the king",game.detail);
      const i=takePly-210;
      assert.deepEqual(game.moves[i-2].to,f.at(cover));
      assert.deepEqual(game.moves[i].to,f.at(take));
      assert.equal(game.moves[i].captured,"rooksB");
      assert.ok(game.moves.slice(i+1).every(m=>m.piece!=="rooksB"));
      assert.equal(game.moves.at(-1).captured,"kingsB");
    }
  }finally{f.policy.dispose();}
});

test("the crossing rook is captured when it reaches the flank or central foot with the queen pair rearranged",async()=>{
  const f=await crossingRookFixture(false);
  try{
    // Physical setup for flank and two-wing patrols. Keep only
    // the local White destinations needed to reproduce the tactical boards.
    for(const [patrol,queens,target] of [
      [[[23,23],[23,22],null,[22,22],[21,22],[21,24],[21,23],[22,23],[21,23],[21,20]],
        [[[21,24],[21,21]],[[21,21],[22,21]],[[22,21],[21,20]],[[23,26],[21,24]],[[21,20],[20,19]],
         [[20,19],[22,21]],[[22,21],[23,20]],[[23,20],[24,19]],[[24,19],[21,16]],[[21,16],[22,17]]],[19,20]],
      [[[23,23],[23,22],[21,22],[22,22],[23,22],[22,22],[23,22],[21,22],[22,22]],
        [[[21,24],[21,21]],[[21,21],[22,21]],[[22,21],[23,20]],[[23,26],[21,24]],[[23,20],[24,19]],
         [[22,26],[22,25]],[[24,19],[22,21]],[[22,21],[23,20]],[[21,24],[21,20]]],[22,21]],
    ]){
      const game=f.position(209);
      let rook=f.original;
      for(const [i,step] of patrol.entries()){
        const black=step?[rook,f.at(step)]:await f.kingWait(game);
        assert.ok((await game.move(...black)).ok);
        if(step)rook=black[1];
        assert.ok((await game.move(...queens[i].map(f.at))).ok);
      }
      const to=f.at(target);
      assert.ok((await game.move(rook,to)).ok);
      const reply=await f.policy.propose(game);
      assert.ok(reply.ok,reply.reason);
      assert.equal(reply.priorInvariantFailure,undefined);
      assert.deepEqual(reply.to,to);
      assert.equal(reply.captured,"rooksB");
      assert.ok((await f.policy.play(game,reply)).ok);
    }
  }finally{f.policy.dispose();}
});

test("a second crossing queen guards the central foot while the first opens the lower band under a changing rook patrol",async()=>{
  const f=await crossingRookFixture(false);
  try{
    const line=[[23,23],[23,22],[21,22],[22,22],[23,22],[22,22],[23,22],[21,22],[22,22],[23,22],[21,22],[23,22],null,null];
    const patrol=await playRookLine(f,209,line);
    assert.equal(patrol.outcome,"White captured the king",patrol.detail);
    // Recreate the physical board with three queens already deployed and
    // the rear queen watching the central foot. A player can arrive here
    // by choosing the earlier legal queen moves below.
    const board=f.position(209),queens=[
      [[21,24],[21,21]],[[21,21],[22,21]],[[22,21],[23,20]],[[23,26],[21,24]],
      [[23,20],[24,19]],[[22,26],[22,25]],[[24,19],[22,21]],[[22,21],[23,20]],
      [[23,20],[24,20]],[[21,24],[21,21]],[[24,20],[23,21]],[[21,21],[21,23]],[[21,23],[22,23]]
    ];
    let rook=f.original;
    for(const [i,pair] of queens.entries()){
      const black=line[i]?[rook,f.at(line[i])]:await f.kingWait(board);
      assert.ok((await board.move(...black)).ok);
      if(line[i])rook=black[1];
      assert.ok((await board.move(...pair.map(f.at))).ok);
    }
    const game=await playRookLine({...f,original:rook,position:()=>board},board.history.length,[]);
    assert.equal(game.outcome,"White captured the king",game.detail);
    const floor=game.moves.findIndex(m=>m.captured==="pawnsB"&&m.from.join()===f.at([24,19]).join()&&m.to.join()===f.at([21,16]).join());
    assert.ok(floor>0);
    assert.ok(game.moves.slice(0,floor).some(m=>m.from.join()===f.at([24,20]).join()&&m.to.join()===f.at([24,19]).join()));
    assert.ok(game.moves.slice(floor).some(m=>m.piece==="queensW"&&m.from.join()===f.at([21,13]).join()&&m.to.join()===f.at([21,14]).join()));
    assert.equal(game.moves.at(-1).captured,"kingsB");
  }finally{f.policy.dispose();}
});
