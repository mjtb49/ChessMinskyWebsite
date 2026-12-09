import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {checkClockMarks} from "../../../tools/march/evidence/check-halt-clock-path.js";
import {openingRegisterGame} from "../../../tools/march/probes/probe-opening-register-relays.js";

const pieces = JSON.parse(await readFile(new URL("../../../src/data/builder-pieces.json", import.meta.url)));
const layout = await createCustomPosition({
  name:"Start in the second HALT", start:"B", fiftyMoveRule:true, defaultInputRegister:"0",
  states:[{name:"L",instruction:["increment","0",["L"]]}, {name:"A",instruction:["halt"]}, {name:"B",instruction:["halt"]}],
  registers:[["0",1000000007],["1",2],["2",2]],
}, "clock-start", pieces);
const store = new PositionStore(layout.manifest, layout.templates, "", layout.chunks);

for (const [ply, register] of [[1,0],[3,1],[5,2],[7,0]]) {
  test("a register raid with the original queen on START mark "+((ply+3)/2)+" leaves a complete physical HALT route", async () => {
    const game = new SparseGame(store);
    const playback = await MachinePlayback.attach(game, {requireWhiteInput:true});
    for (let n=0; n<ply; n++) assert.ok((await playback.next()).ok);
    const blocked = game.history.at(-1).to;
    const options = {startPlayback:playback, maxPlies:250};
    const choices = await openingRegisterGame(store, 0, "raid", {...options, inventory:true});
    const index = choices.findIndex(m=>m.register===register);
    assert.ok(index>=0);
    const run = await openingRegisterGame(store, index, "raid", options);
    assert.equal(run.outcome, "White captured king", run.detail);
    const clearance = run.trace.find(m=>m.stage==="halt-clock-clearance");
    assert.deepEqual(clearance?.from, blocked);
    const path = checkClockMarks(store, game.history, run.firstActivation);
    assert.ok(path?.ok && path.exit);
    assert.equal(path.visited.length, 5);
    assert.equal(game.history.at(-1).captured, "kingsB");
  });
}
