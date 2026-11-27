import { bundledMachineUrl } from "../../../tools/construction/node-machine-data.js";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";

const pieces=JSON.parse(await readFile(new URL("../../../src/data/builder-pieces.json",import.meta.url)));
const clone=game=>{
  const result=new SparseGame(game.store);
  result.restore(structuredClone(game.snapshot()));result.history=[...game.history];return result;
};

for(const [name,value,tag] of [["jzdec_state",0,"JB"],["jzdec_state",7,"JA"],["black_state",7,"X"]]) {
  test(`redesigned ${tag} pairing recognizes only its prescribed register guard without capture approvals`,async()=>{
    const definition=JSON.parse(await readFile(bundledMachineUrl(name)));
    definition.registers[0][1]=value;
    const position=await createCustomPosition({...definition,fiftyMoveRule:false},"pairing-regression",pieces);
    const game=new SparseGame(new PositionStore(position.manifest,position.templates,"",position.chunks));
    const playback=await MachinePlayback.attach(game);
    // There are deliberately NO capture-policy approvals in this test.
    const strategy={store:game.store,at:async()=>null,placements:async()=>[]};
    const opponent=new ReviewedBlackOpponent(strategy);
    for(let n=0;n<150;n++) {
      const choice=playback.choices[0];
      if(choice?.edge.actor==="registerQueen" && (choice.edge.to?.ray??choice.edge.to)===tag)break;
      const result=await playback.next(null,playback.needsInput?"7":null);assert.equal(result.ok,true,result.message);
    }
    const choice=playback.choices[0],instance=playback.active.instance;
    assert.equal(choice.edge.to?.ray??choice.edge.to,tag);
    const target=instance.defenseTargets.registerPawn,queen=machineSnapshot(game.store.manifest,game.history).positions[0];
    const response=await opponent.prescribedDefense(game,playback,queen,()=>true);
    assert.equal(response.ok,true,response.reason);
    assert.deepEqual(response.from,choice.from);assert.deepEqual(response.to,choice.to);
    assert.equal((await playback.next()).ok,true);
    assert.equal(await opponent.pawnGuarded(game,target),true,"A named live pairing is independent of component reapproval");
    assert.equal(opponent.certificates.length,0,"Recognizing a defender must not approve a sacrifice sequence");
    assert.equal(await strategy.at(game,target),null);

    const from=playback.active.actors.registerQueen;
    const blocker=target.map((v,i)=>v+Math.sign(from[i]-v));
    const blocked=clone(game);blocked.dynamic.set(blocker.join(),"pawnsB");
    assert.equal(await opponent.pawnGuarded(blocked,target),false,"A blocker invalidates the actual recapture line");

    const missing=clone(game);missing.dynamic.delete(from.join());missing.removed.add(from.join());
    const unrelated=[target[0],target[1]-1];missing.dynamic.set(unrelated.join(),"queensB");
    assert.equal(await missing.validatePattern("queensB",unrelated,target,"queensW"),true);
    assert.equal(await opponent.pawnGuarded(missing,target),false,"An unrelated queen is not the named register actor");

    // An off-route register queen with an unobstructed one-square recapture is
    // not enough: the authored guarding resource must be JA/JB, or exactly X.
    const offRoute=clone(missing);offRoute.history.push({piece:"queensB",from,to:unrelated,captured:null});
    assert.equal(await opponent.pawnGuarded(offRoute,target),false,"Require the named ray or X, not arbitrary queen alignment");

    if(instance.line.branch) {
      opponent.defensePlayback={...playback,chapters:[{playback:{instance:{...instance,line:{...instance.line,
        branch:instance.line.branch==="zero"?"nonzero":"zero"}}}}]};
      assert.equal(await opponent.pawnGuarded(game,target),false,"The other JZ branch must not authorize this pairing");
    }
  });
}
