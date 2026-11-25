import assert from "node:assert/strict";
import test from "node:test";
import {prepareReleaseEscape,releaseEscapeCases} from "../tools/march-release-escape.js";
import {marchDestination} from "../dist/victory-march-destination.js";
import {deviationRegions} from "../dist/black-deviation-regions.js";

const releases=(await releaseEscapeCases()).filter(c=>c.source.startsWith("transitions/fifty_move_rule_gate"));

for(const fixture of releases)test("clock gate to lock and king after "+fixture.item.id,async()=>{
  const {game,strategy,king,march}=await prepareReleaseEscape(fixture);
  const [,id,ox,oy]=march.part,t=game.store.templates[id],areas=deviationRegions(t);
  const lock=marchDestination(game.store).locks.find(([x,y])=>x===ox&&y===oy+t.height);
  assert.ok(lock);
  const lockPawns=new Set([3,5].map(dx=>[lock[0]+dx,lock[1]+4].join()));
  let opened=false,exitedAt=null,traveller=null,openedAt=null;
  for(let turn=1;turn<=150;turn++){
    const wait=[king[0],king[1]-1],out=await game.pieceAt(...king)==="kingsB";
    assert.ok((await game.move(out?king:wait,out?wait:king)).ok);
    assert.ok(game.halfmoves<100);
    const plan=await strategy.propose(game);
    assert.ok(plan.ok,plan.reason);
    if(!opened){
      if(plan.marchStage==="open-wall")openedAt??=turn;
      if(traveller){
        assert.equal(plan.piece,"queensW","The released queen travels alone to the clock's lock.");
        assert.deepEqual(plan.from,traveller);
        const dx=Math.sign(plan.to[0]-plan.from[0]),dy=Math.sign(plan.to[1]-plan.from[1]);
        for(let a=plan.from[0]+dx,b=plan.from[1]+dy;;a+=dx,b+=dy){
          const k=[a-ox,b-oy].join();
          assert.ok(!t.pieceMap.has(k)&&!areas.interior.has(k)&&!areas.corridors.has(k),
            "Every square after the exit stays outside the clock component, including its marked pipe: "+k);
          if(a===plan.to[0]&&b===plan.to[1])break;
        }
        assert.ok(!plan.captured||plan.captured==="pawnsB"&&lockPawns.has(plan.to.join()));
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
      }
      if(exitedAt)traveller=plan.to;
      assert.notEqual(plan.marchStage,"assemble-lock");
    }
    const played=await strategy.play(game,plan);
    assert.ok(played.ok,played.message);
    opened ||= plan.captured==="pawnsB" && lockPawns.has(plan.to.join());
    if(game.outcome){
      assert.equal(game.outcome.reason,"king-capture");
      assert.equal(game.outcome.winner,"W");
      assert.equal(plan.captured,"kingsB");
      assert.ok(opened&&exitedAt,"The native queen must reach the exterior, then take a flank pawn at this clock's own bishop lock.");
      return;
    }
  }
  assert.fail("No Black king capture in 150 White turns");
});
