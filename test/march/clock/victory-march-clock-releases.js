import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {SparseGame} from "../../../src/chess/game.js";
import {findBlackKingCapture} from "../../../src/chess/king-squares.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {waitingMove} from "../../../src/review/march/games/march-four-black.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {prepareReleaseEscape,releaseEscapeCases} from "../../../tools/march/fixtures/march-release-escape.js";
import {activeMarchHalt,marchDestination} from "../../../src/march/routes/victory-march-destination.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";

const releases=(await releaseEscapeCases()).filter(c=>c.source.startsWith("transitions/fifty_move_rule_gate"));

for(const fixture of releases)test("clock gate to lock and king after "+fixture.item.id,async()=>{
  const {game,strategy,king,march}=await prepareReleaseEscape(fixture);
  const [,id,ox,oy]=march.part,t=game.store.templates[id],areas=deviationRegions(t);
  const dest=activeMarchHalt(game.store,march),haltFile=dest[0]+22;
  const {locks}=marchDestination(game.store);
  const lockFiles=new Map(locks.flatMap(([x,y])=>[3,5].map(dx=>[[x+dx,y+4].join(),x+4])));
  let opened=false,exitedAt=null,traveller=null,openedAt=null,lastDistance;
  for(let turn=1;turn<=150;turn++){
    const wait=[king[0],king[1]-1],out=await game.pieceAt(...king)==="kingsB";
    assert.ok((await game.move(out?king:wait,out?wait:king)).ok);
    assert.ok(game.halfmoves<100);
    const plan=await strategy.propose(game);
    assert.ok(plan.ok,plan.reason);
    if(!opened){
      if(plan.marchStage==="open-wall")openedAt??=turn;
      if(traveller){
        assert.equal(plan.piece,"queensW","The released queen travels alone toward HALT.");
        assert.deepEqual(plan.from,traveller);
        const dx=Math.sign(plan.to[0]-plan.from[0]),dy=Math.sign(plan.to[1]-plan.from[1]);
        for(let a=plan.from[0]+dx,b=plan.from[1]+dy;;a+=dx,b+=dy){
          const k=[a-ox,b-oy].join();
          assert.ok(!t.pieceMap.has(k)&&!areas.interior.has(k)&&!areas.corridors.has(k),
            "Every square after the exit stays outside the clock component, including its marked pipe: "+k);
          if(a===plan.to[0]&&b===plan.to[1])break;
        }
        if(plan.captured){
          assert.equal(plan.captured,"pawnsB");
          const file=lockFiles.get(plan.to.join());
          assert.ok(file!==undefined,"Every capture on this exterior route takes a lock flank.");
          const remaining=Math.abs(haltFile-file);
          assert.ok(remaining<=lastDistance,"Every lock opened is on the HALT side of the exit or previous lock.");
          lastDistance=remaining;
        }
      }
      if(["clock-exit","leave-wall"].includes(plan.marchStage)){
        assert.ok(!!openedAt&&openedAt<=40,"White made a useful pawn opening within the vacancy budget");
        assert.ok(!exitedAt,"one traveller leaves the original clock");
        assert.equal(plan.piece,"queensW");
        let origin=plan.from;
        for(const m of [...game.history].reverse())if(m.piece==="queensW"&&m.to.join()===origin.join())origin=m.from;
        assert.notDeepEqual(origin,game.store.manifest.markers.whiteQueenStart);
        assert.equal(t.pieceMap.get([origin[0]-ox,origin[1]-oy].join()),"queensW");
        exitedAt=turn;
        lastDistance=Math.abs(haltFile-plan.to[0]);
      }
      if(exitedAt)traveller=plan.to;
      assert.notEqual(plan.marchStage,"assemble-lock");
    }
    const played=await strategy.play(game,plan);
    assert.ok(played.ok,played.message);
    opened ||= plan.captured==="pawnsB" && lockFiles.get(plan.to.join())===haltFile;
    if(game.outcome){
      assert.equal(game.outcome.reason,"king-capture");
      assert.equal(game.outcome.winner,"W");
      assert.equal(plan.captured,"kingsB");
      assert.ok(opened&&exitedAt,"The native queen must reach the exterior and take a flank pawn of the selected HALT lock.");
      return;
    }
  }
  assert.fail("No Black king capture in 150 White turns");
});

function clockBreach(start,continuation){
  const source="transitions/fifty_move_rule_gate"+(start?"_start":"")+".txt";
  const setup=[["22,26","queensW"]];
  if(!start)setup.push(["24,12",null],["30,18","bishopsB"]);
  return prepareReleaseEscape({source,item:{stateQueenOrigin:[22,26],setup,witness:[
    {side:"W",from:[22,26],to:[22,14],piece:"queensW"},
    {side:"B",from:[30,18],to:[26,22],piece:"bishopsB"},
    {side:"W",from:[22,14],to:[23,13],piece:"queensW",captured:"pawnsB"},
    ...continuation,
  ]}});
}

// A Black bishop takes a side pawn while the state queen is on the
// critical square. The guardian recapture frees a native queen, but the
// guardian itself occupies her exit. Both White pieces must clear the route.
for(const push of [false,true])test("clock queen follows the state queen through a recaptured side opening after Black "+(push?"pushes":"waits"),async()=>{
  const {game,strategy,king,march}=await clockBreach(false,[
    {side:"B",from:[26,22],to:[25,21],piece:"bishopsB",captured:"pawnsW"},
    {side:"W",from:[24,20],to:[25,21],piece:"bishopsW",captured:"bishopsB"},
    {side:"B",from:[13,27],to:[13,26],piece:"pawnsB"},
    {side:"W",from:[24,19],to:[24,20],piece:"queensW"},
  ]);
  const [,,x,y]=march.part,at=(a,b)=>[x+a,y+b],wait=[king[0],king[1]-1];
  const locks=new Set(marchDestination(game.store).locks.flatMap(([a,b])=>[3,5].map(dx=>[a+dx,b+4].join())));
  let traveller=at(24,20),cleared=false,through=false,entered=false,exited=false;
  for(let turn=1;turn<=24;turn++){
    const out=await game.pieceAt(...king)==="kingsB";
    const black=push&&cleared&&!through?await game.move(at(25,22),at(25,21)):await game.move(out?king:wait,out?wait:king);
    assert.ok(black.ok,black.message);
    const plan=await strategy.propose(game);
    assert.ok(plan.ok,plan.reason);
    if(plan.piece==="bishopsW"){
      assert.deepEqual(plan.from,at(25,21));
      cleared=true;
    }
    if(plan.piece==="queensW"&&plan.from.join()===traveller.join()){
      traveller=plan.to;
      if(traveller.join()===at(25,21).join()){
        assert.ok(cleared);
        assert.equal(plan.captured,push?"pawnsB":null);
        through=true;
      }
      if(traveller.join()===at(23,13).join())entered=true;
      if(plan.marchStage==="clock-exit")exited=true;
    }
    const played=await strategy.play(game,plan);
    assert.ok(played.ok,played.message);
    if(plan.captured==="pawnsB"&&locks.has(plan.to.join())){
      assert.ok(through&&entered&&exited);
      assert.deepEqual(plan.to,traveller);
      return;
    }
  }
  assert.fail("The queen did not reach a bishop lock within 24 White turns");
});

// The gate bishop can also turn back and attack the opposite face. The
// native queen then faces pawn attacks on all three steps onto file 22.
// The state queen has already taken the pawns for the other release.
for(const start of [false,true])test("a boxed clock queen allows the interrupted release to finish in "+(start?"START":"a later gate"),async()=>{
  const {game,strategy,king,march}=await clockBreach(start,[
    {side:"B",from:[26,22],to:[25,23],piece:"bishopsB"},
    {side:"W",from:[23,13],to:[28,13],piece:"queensW",captured:"pawnsB"},
    {side:"B",from:[25,23],to:[24,22],piece:"bishopsB",captured:"pawnsW"},
    {side:"W",from:[23,21],to:[24,22],piece:"pawnsW",captured:"bishopsB"},
    {pass:true},
    {side:"W",from:[23,20],to:[23,21],piece:"pawnsW"},
    {pass:true},
    {side:"W",from:[24,19],to:[23,20],piece:"queensW"},
  ]);
  const [,,x,y]=march.part,wait=[king[0],king[1]-1];
  let released=false;
  for(let turn=1;turn<=110;turn++){
    const out=await game.pieceAt(...king)==="kingsB";
    const black=await game.move(out?king:wait,out?wait:king);
    assert.ok(black.ok,black.message);
    const plan=await strategy.propose(game);
    assert.ok(plan.ok,plan.reason);
    if(plan.piece==="queensW"&&plan.from.join()===[x+29,y+10].join()){
      assert.deepEqual(plan.to,[x+28,y+11]);
      released=true;
    }
    const played=await strategy.play(game,plan);
    assert.ok(played.ok,played.message);
    if(game.outcome){
      assert.ok(released);
      assert.equal(game.outcome.winner,"W");
      assert.equal(plan.captured,"kingsB");
      return;
    }
  }
  assert.fail("The second release did not reach a king within 110 White turns");
});

// The stock builder groups HALT caps at the left. Give only the starting
// chamber a kingless template to put a real destination to its right, or
// live kings at equal distances either side of it. All moves are physical.
for(const [names,start,expected] of [
  [["L","R"],"L","R"],[["L","M","R"],"M","L"]
])test("a release above "+start+" reaches "+expected+" with live kings in "+names.filter(n=>n!==start).join(" and "),async()=>{
  const pieces=JSON.parse(await readFile(new URL("../../../src/data/builder-pieces.json",import.meta.url),"utf8"));
  const definition={name:"Clock destinations",start,registers:[["0",0],["1",0],["2",0]],fiftyMoveRule:true,
    states:[...names.map(name=>({name,instruction:["halt"]})),{name:"I",instruction:["increment","0",["L"]]}]};
  const {manifest,templates,chunks}=await createCustomPosition(definition,"clock-destinations",pieces);
  const kings=manifest.kings.black.slice(),target=kings[names.indexOf(expected)];
  const sourceIndex=names.indexOf(start),sourceKing=kings[sourceIndex],cap=templates.find(t=>t.source==="state_caps/halt_state_top.txt");
  const king=cap.pieces.find(p=>p[2]==="kingsB"),ox=sourceKing[0]-king[0],oy=sourceKing[1]-king[1];
  // The HALT king also screens the local White king from the rook behind it.
  // A pawn in its place keeps that file blocked while removing the target.
  const sourceCapId=templates.length;
  templates.push({...cap,id:sourceCapId,pieces:cap.pieces.map(p=>p===king?[p[0],p[1],"pawnsB"]:p)});
  manifest.kings.black.splice(sourceIndex,1);
  const overview=manifest.overview.components.find(([id,x,y])=>id===cap.id&&x===ox&&y===oy);
  const placement=Object.values(chunks).flat().find(([,id,x,y])=>id===cap.id&&x===ox&&y===oy);
  overview[0]=sourceCapId;placement[1]=sourceCapId;
  const store=new PositionStore(manifest,templates,"",chunks),game=new SparseGame(store);
  const playback=await MachinePlayback.attach(game),strategy=new WhiteStrategy(store);
  const {locks}=marchDestination(store),visited=new Set();
  try{
    assert.ok((await playback.next()).ok);
    for(let n=0;n<220&&!game.outcome;n++){
      const black=game.turn==="B";
      if(black)assert.equal(await findBlackKingCapture(game),null,"Black can capture a White king before the scheduled wait.");
      const move=black?await waitingMove(game,[]):await strategy.propose(game,{playback});
      assert.ok(black?move:move.ok,move?.reason);
      const result=black?await game.move(move.from,move.to):await strategy.play(game,move);
      assert.ok(result.ok,result.message);
      assert.ok(game.halfmoves<100);
      if(move.captured==="pawnsB"){
        const lock=locks.find(([x,y])=>y+4===move.to[1]&&Math.abs(x+4-move.to[0])===1);
        if(lock)visited.add(lock[0]+4);
      }
    }
    const targetFile=target[0]-king[0]+22;
    const expectedLocks=target[0]>sourceKing[0]?[manifest.markers.whiteQueenStart[0],targetFile]:[targetFile];
    assert.deepEqual([...visited],expectedLocks);
    assert.equal(game.outcome?.reason,"king-capture");
    assert.equal(game.history.at(-1).to[0],target[0]);
  }finally{strategy.dispose();}
});
