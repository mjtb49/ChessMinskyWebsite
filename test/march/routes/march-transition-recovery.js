import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {expandExitSeeds} from "../../../src/review/march/departures/march-exit-seeds.js";
import {restoreReleasePrefix} from "../../../src/review/march/departures/march-first-exit-replay.js";
import {checkedTransitionPath,resumeOpenedLock} from "../../../src/march/routes/victory-march-transition-path.js";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {MARCH_CLOCK_RESET_HALFMOVES} from "../../../src/march/victory-march.js";
import {quietQueenVisits} from "../../../src/march/victory-march-state.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {releasePressure} from "../../../tools/march/fixtures/release-pressure.js";
import {checkRoot,loadGames,replayGame} from "../../../tools/march/probes/probe-march-counterplay.js";
import {replayRecovery} from "../../../tools/march/probes/probe-march-recovery.js";

test("quiet transition paths follow each queen through shared squares and stop at irreversible moves",()=>{
  const a=[0,0],b=[1,1],c=[2,2],d=[0,2],e=[1,2],f=[2,1];
  const queen=(from,to)=>({piece:"queensW",from,to,captured:null});
  const path=[queen(a,b),queen(d,a),queen(b,c),queen(a,e),queen(f,b)];
  const visited=quietQueenVisits(path,0);
  assert.ok(visited(c,a)&&visited(c,b)&&visited(e,d)&&visited(e,a)&&visited(b,f));
  assert.ok(!visited(b,a)&&!visited(b,d)&&!visited(c,d)&&!visited(e,b));
  assert.ok(!quietQueenVisits(path,1)(c,a));
  for(const reset of [{piece:"pawnsB"},{piece:"pawnsW"},{piece:"bishopsW",captured:"bishopsB"}]){
    const after=quietQueenVisits([...path.slice(0,2),reset,...path.slice(2)],0);
    assert.ok(after(c,b)&&after(e,a)&&!after(c,a)&&!after(e,d));
  }
});

const data=new URL("../../../src/data/",import.meta.url);
const load=async name=>JSON.parse(await readFile(new URL(name+".json",data)));
const seedData=load("march-first-exit-seeds").then(expandExitSeeds),materials=load("builder-pieces");

test("successive route projections retain the travelling queen's identity and leave the physical board intact",async()=>{
  const start=[1,1],target=[9,8],part=[0,0,0,0];
  const template={source:"test/passage",width:20,height:20,pieces:[[...start,"queensW"],[12,12,"rooksW"],[16,19,"rooksB"]]};
  const manifest={bounds:{minX:0,maxX:19,minY:0,maxY:19},chunkSize:32,chunks:{"0,0":{}},
    maxComponentWidth:20,maxComponentHeight:20,lines:[],fiftyMoveRule:false};
  const game=new SparseGame(new PositionStore(manifest,[template],"",{"0,0":[part]}));
  const shuttle=[[[12,12],[12,13]],[[16,19],[16,18]],[[12,13],[12,12]],[[16,18],[16,19]]];
  for(let ply=0;ply<512;ply++)assert.ok((await game.move(...shuttle[ply%4])).ok);
  const before=game.snapshot(),tail=game.history.at(-1),projected=new Set();
  const inside=(_,[x,y])=>y===1&&x>=1&&x<=4||x===4&&y>=1&&y<=5||
    y===5&&x>=4&&x<=9||x===9&&y>=5&&y<=8;
  const proposal=await checkedTransitionPath(game,{part},{actors:[start],owns:at=>String(at)===String(start)},
    [{to:target,stage:"passage"}],(from,goal,via)=>({move:{from,to:via??goal.to,piece:"queensW",captured:null}}),
    ()=>true,inside,{staticCaptureRestriction:()=>false},null,async(board,step,{lookup})=>{
      assert.ok(lookup.matches(board.history));
      assert.deepEqual(lookup.originAt(step.from,"queensW"),start);
      assert.equal(await board.pieceAt(...step.from),"queensW");
      assert.equal(lookup.originAt(start,"queensW"),null);
      projected.add(board.history.length);
      return board.validatePattern(step.piece,step.from,step.to,step.captured);
    });
  assert.ok(proposal);
  assert.ok(projected.has(513)&&projected.has(514));
  assert.equal(game.history.length,512);
  assert.equal(game.history.at(-1),tail);
  assert.deepEqual(game.snapshot(),before);
});

test("a remote register sacrifice leaves the previous visitor a checked route from the final unclocked lock into HALT",async()=>{
  const game=await replayRecovery("open-halt-port",true);
  assert.equal(game.outcome,"White captured the king",game.detail);
  const moves=game.moves.split("|"),interrupt=moves.indexOf("-256,-1170>327,-587");
  assert.ok(interrupt>0);
  assert.ok(moves.slice(interrupt+1).includes("21,68>22,67"),"The survivor must clear the original lock flank");
  assert.ok(moves.slice(interrupt+1).some(m=>m.startsWith("22,67>22,")),"Follow the open file toward HALT");
});

async function releasePosition(seeds,row) {
  const [board,marker,removed,dynamic]=seeds.starts[row.start];
  const built=await createCustomPosition(seeds.positions[board],"release-escape",await materials);
  return restoreReleasePrefix(built,{marker,removed,dynamic,prefix:row.prefix.map(i=>seeds.plies[i])});
}

async function playRelease(seeds,row,{depth=8,tail=152,pressure="capture"}={}) {
  const game=await releasePosition(seeds,row);
  const policy=new WhiteStrategy(game.store);
  try{
    const options={depth,tail,width:1,radius:0,scope:"contact",localOnly:true};
    const report=await checkRoot(game,game.history,game.history.length,options,policy,releasePressure(row.id,pressure));
    const [line]=report.leaves;
    assert.equal(line.outcome,"White king capture",row.id+": "+JSON.stringify(line.detail));
    return line.moves;
  }finally{policy.dispose();}
}

test("a later release can resume a visitor interrupted between the two flank captures",async()=>{
  for(const side of [-1,1]){
    const seat=[14+3*side,4],first=[14+side,4],other=[14-side,4];
    const templates=[
      {source:"test/wall",width:32,height:20,pieces:[[...seat,"queensW"],[24,11,"queensW"],[29,16,"rooksB"]]},
      {source:"transitions/bishop_lock.txt",width:9,height:18,pieces:[[3,4,"pawnsB"],[5,4,"pawnsB"]]},
      {source:"state_caps/halt_state_top.txt",width:30,height:18,pieces:[[25,17,"kingsB"]]}
    ];
    const parts=[[0,0,0,0],[1,1,10,0],[2,2,0,0]];
    const manifest={bounds:{minX:0,maxX:31,minY:0,maxY:19},chunkSize:32,chunks:{"0,0":{}},
      maxComponentWidth:32,maxComponentHeight:20,overview:{components:parts.map(p=>p.slice(1))},lines:[],markers:{}};
    const game=new SparseGame(new PositionStore(manifest,templates,"",{"0,0":parts}));
    for(const step of [[seat,first],[[29,16],[29,15]],[[24,11],[24,12]],[[29,15],[29,16]]])
      assert.ok((await game.move(...step)).ok);
    const activations=[{part:parts[0],sector:seat.join(),origin:seat,ply:0},
      {part:parts[0],sector:"24,11",origin:[24,11],ply:2}];
    const march={...activations[1],activations};
    const resume=allowed=>resumeOpenedLock(game,march,{accept:()=>allowed,isCurrent:()=>true},true);
    assert.equal(await resume(false),null);
    const reply=await resume(true);
    assert.deepEqual(reply?.move,{from:first,to:other,piece:"queensW",captured:"pawnsB"});
    assert.ok((await game.move(first,other)).ok);
  }
});

test("distant transition queens search their own narrow strips back to a lock",async()=>{
  const bounds=[];
  const store={templates:[{source:"transitions/diagonal_turn_l.txt",width:44,height:26}],
    visiblePieces(box){bounds.push(box);return {pieces:[],truncated:false};}};
  const march={part:[null,0,4000,4000]},active={actors:[[1200,0],[0,1200]]},goals=[{to:[0,0],stage:"bishop-lock"}];
  await checkedTransitionPath({store},march,active,goals,null,()=>true,()=>false,{staticCaptureRestriction:()=>false});
  assert.equal(bounds.length,2);
  for(const box of bounds){
    assert.ok((box.maxX-box.minX+1)*(box.maxY-box.minY+1)<=400**2);
  }
  assert.ok(bounds.some(box=>box.maxX>=1200 && box.maxY<1200));
  assert.ok(bounds.some(box=>box.maxY>=1200 && box.maxX<1200));
});

test("a wall queen's compulsory pawn capture leaves the transition vacancy available to the other queens",async()=>{
  const seeds=await seedData;
  for(const [source,endpoint] of [
    ["transition_exit_l","first-non-state-queen-move"],
    ["diagonal_turn_r","non-state-queen-liberated"],
    ["diagonal_merger_l","non-state-queen-liberated"]
  ]){
    const row=seeds.cases.find(r=>r.source==="transitions/"+source+".txt" &&
      r.id.includes(":release-0:") && r.id.endsWith("/interior-1:"+endpoint));
    assert.ok(row,source);
    const moves=await playRelease(seeds,row);
    const relay=moves.findIndex((m,i,trace)=>i>=2 && m.piece==="pawnsB" &&
      trace[i-2].piece==="pawnsB" && String(m.from)===String(trace[i-2].to) &&
      trace[i+1]?.captured==="pawnsB" && String(m.to)===String(trace[i+1].to));
    assert.ok(relay>=2,source+" must include the second pawn advance and its immediate capture");
    assert.ok(moves.slice(relay+2).some(m=>["leave-wall","leave-upper-wall"].includes(m.stage)));
  }
});

test("a queen from an earlier band clears the shared pipe by joining the upper lock formation",async()=>{
  const seeds=await seedData;
  const row=seeds.cases.find(r=>r.id==="20:release-5:transitions/transition_exit_with_white_input.txt@0,0/interior-2:non-state-queen-liberated");
  const moves=await playRelease(seeds,row);
  const file=row.origin[0]+22,arrival=row.origin[1]+7;
  const join=moves.findIndex(m=>m.stage==="assemble-lock" && m.from[0]===file && m.from[1]===arrival && m.to[0]===file);
  assert.ok(join>0);
  assert.ok(moves.slice(0,join).some(m=>m.piece==="queensW" && String(m.to)===String(moves[join].from)));
  assert.ok(moves.slice(join+1).some(m=>m.stage==="bishop-lock-assault" && String(m.from)===String(moves[join].to)));
});

test("a traveller descends from a distant roof to the bishop lock after Black attacks in the Number game",async()=>{
  const result=await replayRecovery("number-lock-approach");
  assert.equal(result.outcome,"White captured the king",JSON.stringify(result));
});

test("a visitor can finish the kingless march after a distant bishop reactivates a wall",async()=>{
  const {game,moves}=await replayGame("kingless-crossing",(await loadGames()).library);
  const paths=[
    [[132,-1004],[135,-1007],[136,-1006],[134,-1004],[133,-1005],[132,-1004],[131,-1005],[128,-1008],[129,-1007],[130,-1006],[133,-1003]],
    [[131,-1003],[131,-1004],[131,-1005]],
    [[44,-1004],[43,-1005],[44,-1004],[41,-1007],[42,-1006],[40,-1008]],
    [[138,-1008],[139,-1009]], [[43,-1003],[43,-1004],[43,-1005]],
    [[40,-1008],[42,-1006],[41,-1007],[40,-1008],[41,-1007],[42,-1006],[40,-1008],[42,-1006],[40,-1008]],
  ];
  const attacks=paths.flatMap(path=>path.slice(1).map((to,i)=>({from:path[i],to})));
  const policy=new WhiteStrategy(game.store);
  try{
    const report=await checkRoot(game,moves,175,{depth:attacks.length,tail:0,localOnly:true},policy,
      async(board,_reference,_settings,_leg,_wait,trace)=>{
        const m=attacks[trace.length/2];
        const selected=[{...m,piece:await board.pieceAt(...m.from),families:["local bishop and pawn line"]}];
        return {eligible:selected,selected};
      });
    const [line]=report.leaves;
    assert.equal(line.outcome,"Bishop-lock pawn capture",JSON.stringify(line.detail));
    const visitor=line.moves.findIndex(m=>m.piece==="queensW"&&String(m.to)==="4,82");
    assert.ok(visitor>=0);
    assert.ok(line.moves.slice(visitor+1,-1).some(m=>m.captured==="queensB"));
    assert.deepEqual(line.moves.at(-1).from,[4,82]);
    assert.deepEqual(line.moves.at(-1).to,[21,65]);
  }finally{policy.dispose();}
});

test("a traveller clears the opened lock for a later transition entrance band after sustained pawn attacks",async()=>{
  const seeds=await seedData;
  for(const source of ["transition_exit","transition_exit_with_white_input"]){
    const row=seeds.cases.find(r=>r.source==="transitions/"+source+".txt"&&r.id.includes(":release-2:")
      &&r.id.endsWith("/interior-1:non-state-queen-liberated"));
    assert.ok(row,source);
    const moves=await playRelease(seeds,row,{depth:100,tail:220,pressure:"pawns"});
    const clear=moves.findIndex(m=>m.stage==="bishop-lock"&&String(m.from)==="331,48"&&!m.captured);
    assert.ok(clear>=0);
    const crossing=moves.findIndex((m,i)=>i>clear&&m.stage==="bishop-lock"&&m.from[0]>331&&m.to[0]<329&&m.to[1]===48);
    assert.ok(crossing>clear,"A queen from the later band must be able to cross the now-open sixth rank");
    assert.equal(moves.at(-1).captured,"kingsB");
    const due=moves.filter((m,i)=>m.piece.endsWith("W") && moves[i-1]?.clock>=MARCH_CLOCK_RESET_HALFMOVES);
    if(source==="transition_exit_with_white_input"){
      // A shorter path can finish this pressure game well before a reset.
      // Replay the quiet breach from its real prefix with the clock due.
      const bend=moves.findIndex(m=>m.stage==="breach-gate"&&m.piece==="queensW"&&!m.captured);
      assert.ok(bend>0);
      const game=await releasePosition(seeds,row);
      for(const m of moves.slice(0,bend)){
        const result=await game.move(m.from,m.to);
        assert.ok(result.ok,result.message);
      }
      assert.equal(game.turn,"W");
      const policy=new WhiteStrategy(game.store);
      try{
        game.halfmoves=MARCH_CLOCK_RESET_HALFMOVES;
        const reply=await policy.propose(game);
        assert.ok(reply.ok,reply.reason);
        assert.ok(reply.piece==="pawnsW"||reply.captured);
        const played=await policy.play(game,reply);
        assert.ok(played.ok,played.message);
        assert.equal(game.halfmoves,0);
      }finally{policy.dispose();}
    }
    for(const move of due){
      assert.ok(move.piece==="pawnsW" || move.captured);
      assert.equal(move.clock,0);
    }
  }
});

test("mirrored WHITE-input entrances use physical visitors and the staggered passages between locks",async()=>{
  const seeds=await seedData;
  for(const [source,setup,endpoint] of [
    ["transition_entrance_r_with_white_input",5,"first-non-state-queen-move"],
    ["transition_entrance_l_with_white_input",7,"non-state-queen-liberated"]
  ]){
    const row=seeds.cases.find(r=>r.source==="transitions/"+source+".txt"&&r.id.includes(":release-"+setup+":")&&
      r.id.endsWith("/interior-2:"+endpoint));
    assert.ok(row,source);
    const moves=await playRelease(seeds,row,{depth:100,tail:220,pressure:"pawns"});
    const clear=moves.findIndex(m=>m.stage==="bishop-lock"&&String(m.from)==="331,48"&&!m.captured);
    assert.ok(clear>=0,source+" must clear the shared flank");
    const bend=moves.findIndex((m,i)=>i>clear&&String(m.from)===String(moves[clear].to)&&m.to[1]>m.from[1]);
    assert.ok(bend>clear,"The visitor must physically reach the raised passage");
    if(setup===5){
      const finish=moves.findIndex((m,i)=>i>bend&&String(m.from)===String(moves[bend].to)&&m.captured==="pawnsB");
      assert.ok(finish>bend,"A visitor released by capture must continue after leaving the lock rank");
    }else{
      assert.ok(moves.slice(bend).some(m=>m.captured==="pawnsB"&&m.to[1]===48&&m.to[0]<240),
        "White must reach the lower rank again beyond the staggered lock");
    }
  }
});
