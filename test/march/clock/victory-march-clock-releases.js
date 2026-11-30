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
