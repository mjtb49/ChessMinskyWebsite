import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createGateDemo} from "../../../src/playback/component-demo.js";
import {componentLineBindings} from "../../../src/playback/component-lines.js";
import {fiftyDefenses,ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
for(const id of ["fifty-gate","fifty-start"]) {
  test(`redesigned ${id} reactive guards match all six live pawns and named bishop endpoints`,async()=>{
    const binding=componentLineBindings.find(b=>b.id===id),origin=[117623871,-117623871];
    const world=p=>p.map((v,i)=>v+origin[i]);
    const endpoints=["alpha","beta","gamma","delta","epsilon","zeta"].map(name=>binding.line.squares[name].join());
    for(const rule of fiftyDefenses) {
      assert.ok(endpoints.includes(rule.to.join()));assert.ok(endpoints.includes(rule.other.join()));
      const {game}=await createGateDemo(templates,binding,origin);
      const strategy={store:game.store,placements:async()=>[{source:binding.source,origin}],at:async()=>null,
        context:()=>assert.fail("A named clock defense must not need whole-component capture approval")};
      const opponent=new ReviewedBlackOpponent(strategy),pawn=world(rule.pawn),guard=world(rule.to);
      assert.equal(await game.pieceAt(...pawn),"pawnsB","The reactive rule must name a real pawn in the redesigned geometry");
      let live=await opponent.fiftyRule(game,pawn);
      assert.ok(live);assert.deepEqual(live.to,guard);
      if(live.at.join()!==guard.join()) {
        assert.equal(await opponent.pawnGuarded(game,pawn),false,"The original bishop has not reached its prescribed endpoint");
        game.turn="B";
        const result=await game.move(live.at,guard);assert.equal(result.ok,true,result.message);
        live=await opponent.fiftyRule(game,pawn);
      }
      assert.deepEqual(live.at,guard);
      assert.equal(await game.validatePattern("bishopsB",guard,pawn,"queensW"),true);
      assert.equal(await opponent.pawnGuarded(game,pawn),true,"The actual bishop can recapture on the threatened pawn square");
      // Keeping a bishop-shaped occupant cannot substitute for the named actor
      // once the history records its capture.
      game.history.push({piece:"queensW",from:game.store.manifest.markers.whiteQueenStart,to:guard,captured:"bishopsB"});
      assert.equal(await opponent.pawnGuarded(game,pawn),false,"Only the original paired bishop supplies this defense");
    }
  });
}
