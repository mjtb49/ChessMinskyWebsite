import assert from "node:assert/strict";
import test from "node:test";
import {gameClockPawnTarget} from "../../src/chess/clock-pawn.js";

import {
  instructionText, machineSnapshot, gameMachineSnapshot, gameMachineSnapshotAt, forkMachineHistory, stateLabel, programStates, programWindow, stateAtPosition, stateEntryAtPosition, stateTopCamera,
} from "../../src/playback/abstract-machine.js";

const manifest = {
  startState: 0,
  stateEntries: [[0, 100, 110, 0, 21], [1, 200, 210, 0, 21]],
  markers: {
    whiteQueenStart: [105, 10],
    registerQueens: [[0, 0], [0, -1], [0, -2]],
    registerSquaresByRegister: [
      [[0, 0], [-40, -40]], [[0, -1], [-40, -41]], [[0, -2], [-40, -42]],
    ],
  },
  registerRays: { R: [[0, -2, -1, -1, -1, null], [0, -1, -1, -1, -1, null], [0, 0, -1, -1, -1, null]] },
  states: [
    [0, 1, 100, 109, 0, 20, ["increment", 0, [1]]],
    [1, 2, 200, 209, 0, 20, ["jump if zero & decrement", 1, [0], [1]]],
  ],
};

test("state positions use the board state's horizontal extent", () => {
  assert.equal(stateAtPosition(manifest.states, [104, 999]), 0);
  assert.equal(stateAtPosition(manifest.states, [150, 10]), null);
});

test("state entry detection excludes the transition block", () => {
  assert.equal(stateEntryAtPosition(manifest.stateEntries, [205, 100]), null);
  assert.equal(stateEntryAtPosition(manifest.stateEntries, [205, 10]), 1);
});

test("distinguished queen moves update only marked machine values", () => {
  const snapshot = machineSnapshot(manifest, [
    { from: [0, 0], to: [-79, -79] },
    { from: [0, -1], to: [-40, -41] },
    { from: [-40, -41], to: [-41, -42] },
    { from: [105, 10], to: [205, 100] },
    { from: [205, 100], to: [205, 10] },
  ]);
  assert.deepEqual(snapshot.registers, [1, 1, 0]);
  assert.equal(snapshot.stateIndex, 1);
});

test("the active state remains unchanged while the white queen is in transit", () => {
  const snapshot = machineSnapshot(manifest, [
    { from: [105, 10], to: [205, 100] },
  ]);
  assert.equal(snapshot.stateIndex, 0);
});

test("long state projections preserve half-open entrances and authored priority on overlapping files",()=>{
  const points=[[109,20],[110,20],[205,-1],[205,21],[100,0],[200,0],[200,21],[105,7]];
  const filler=Array.from({length:64},()=>({from:[8,8],to:[9,9]}));
  for(const entries of [manifest.stateEntries, [...manifest.stateEntries].reverse(),
    [[3,100,108,5,10],[4,100,110,0,20],...manifest.stateEntries]]){
    const model={...manifest,stateEntries:entries};
    const game={store:{manifest:model},history:[...filler]};
    let from=model.markers.whiteQueenStart, expected=model.startState;
    for(const to of points){
      game.history.push({from,to});
      expected=stateEntryAtPosition(entries,to)??expected;
      assert.equal(gameMachineSnapshot(game).stateIndex,expected);
      assert.equal(machineSnapshot(model,game.history).stateIndex,expected);
      from=to;
    }
  }
});

test("live decoding reuses a played prefix and follows its replacement after Undo", () => {
  let reads = 0;
  const first = {get from() { reads++; return [105,10]; }, to: [0,0]};
  const game = {store:{manifest}, history:[first]};
  const capture = gameMachineSnapshot(game);
  assert.deepEqual(capture.capturedPositions[1], [0,0]);
  capture.positions[0][0] = 999;
  capture.capturedPositions[1][0] = 999;
  const initialReads = reads;
  game.history.push({from:[0,0], to:[205,10]});
  const advance = gameMachineSnapshot(game);
  assert.deepEqual(advance.positions[0], [205,10]);
  assert.deepEqual(advance.capturedPositions[1], [0,0]);
  assert.equal(advance.stateIndex, 1);
  assert.equal(reads, initialReads);
  game.history.pop();
  game.history.push({from:[0,0], to:[107,10]});
  assert.deepEqual(gameMachineSnapshot(game), machineSnapshot(manifest, game.history));
  assert.equal(gameMachineSnapshot(game).stateIndex, 0);
  game.history = [{from:[0,-1], to:[-40,-41]}];
  assert.deepEqual(gameMachineSnapshot(game), machineSnapshot(manifest, game.history));
  game.history = [];
  assert.deepEqual(gameMachineSnapshot(game), machineSnapshot(manifest));
});

test("a speculative route reuses the decoded prefix without moving the live cursor", () => {
  let reads=0;
  const first={get from(){reads++;return [105,10];},to:[0,0]};
  const history=[first,...Array.from({length:600},()=>({from:[5,5],to:[6,5]}))];
  const game={store:{manifest},history};
  const earlier=gameMachineSnapshot(game);
  history.push({from:[0,0],to:[205,10]});
  const live=gameMachineSnapshot(game),before=reads;
  const probe={store:game.store};
  forkMachineHistory(game,probe,history.length-1);
  assert.deepEqual(gameMachineSnapshot(probe),earlier);
  probe.history.push({from:[0,0],to:[106,9]});
  assert.deepEqual(gameMachineSnapshot(probe).positions[0],[106,9]);
  assert.deepEqual(gameMachineSnapshot(game),live);
  assert.equal(reads,before,"a fork should start at a retained checkpoint");
  game.history=history.slice(1);
  forkMachineHistory(game,probe);
  assert.deepEqual(gameMachineSnapshot(probe),machineSnapshot(manifest,game.history));
});

test("earlier route crossings read the register on entry, including after Undo and a replacement branch",()=>{
  const history=Array.from({length:394},()=>({from:[5,5],to:[6,5]}));
  const game={store:{manifest},history};
  history[126]={from:[0,0],to:[-40,-40]};
  history[269]={from:[-40,-40],to:[0,0]};
  for(const end of [0,126,127,128,269,270,394]){
    const past=gameMachineSnapshotAt(game,end);
    assert.deepEqual(past,machineSnapshot(manifest,history.slice(0,end)));
    past.registers[0]=42;
    assert.deepEqual(gameMachineSnapshot(game),machineSnapshot(manifest,history));
  }
  history.length=268;
  history.push({from:[-40,-40],to:[-80,-80]},{from:[105,10],to:[205,10]});
  assert.deepEqual(gameMachineSnapshotAt(game,269),machineSnapshot(manifest,history.slice(0,269)));
  assert.deepEqual(gameMachineSnapshot(game),machineSnapshot(manifest,history));
  for(const end of [-1,1.5,271])assert.throws(()=>gameMachineSnapshotAt(game,end),RangeError);
});

test("speculative route forks inherit the retained outside clock pawn and own their later checkpoints",()=>{
  let reads=0;
  const store={manifest:{markers:{clockPawnStart:[2,0]}}};
  const move={get from(){reads++;return [2,0];},to:[2,1],piece:"pawnsW"};
  const history=[move,...Array.from({length:509},()=>({from:[10,5],to:[11,5]}))];
  const game={store,history},probe={store};
  assert.deepEqual(gameClockPawnTarget(game),{position:[2,1],captured:false});
  const first=reads;
  for(const end of [-128,120.5,history.length+1])assert.throws(()=>gameClockPawnTarget(game,end),RangeError);
  history.push({from:[2,1],to:[2,2],piece:"pawnsW"},{from:[3,3],to:[2,2],captured:"pawnsW"});
  forkMachineHistory(game,probe,510);
  assert.deepEqual(gameClockPawnTarget(game),{position:[2,2],captured:true});
  probe.history.push({from:[10,5],to:[11,5]},{from:[2,1],to:[2,2],piece:"pawnsW"});
  assert.deepEqual(gameClockPawnTarget(probe),{position:[2,2],captured:false});
  assert.equal(reads,first,"an independent branch should not replay the opening");
  probe.history.length=510;
  assert.deepEqual(gameClockPawnTarget(probe),{position:[2,1],captured:false});
  assert.deepEqual(gameClockPawnTarget(game),{position:[2,2],captured:true});
});

test("rewinding several chapters keeps the earlier decoded registers and capture squares", () => {
  let firstReads = 0;
  const first = {get from() { firstReads++; return [105,10]; }, to:[0,0]};
  const history = [first, {from:[0,-1], to:[-40,-41]}, ...Array.from({length: 600}, () => ({from:[5,5], to:[6,5]}))];
  const game = {store:{manifest}, history};
  gameMachineSnapshot(game);
  const reads = firstReads;
  history.length = 290;
  history.push({from:[0,0], to:[205,10]});
  const after = gameMachineSnapshot(game);
  assert.equal(firstReads, reads, "Undo keeps the earlier decoded part of this branch");
  assert.deepEqual(after, machineSnapshot(manifest, history));
  assert.deepEqual(after.registers, [0,1,0]);
  assert.deepEqual(after.capturedPositions[1], [0,0]);
});

test("captured key queens retain separate capture locations when another key queen takes them", () => {
  const history = [
    {from:[105,10],to:[0,0]},
    {from:[0,0],to:[10,10]},
    {from:[20,10],to:[10,10]},
    {from:[10,10],to:[30,10]},
  ];
  const snapshot = machineSnapshot(manifest,history);
  assert.deepEqual(snapshot.positions,[null,null,[0,-1],[0,-2]]);
  assert.deepEqual(snapshot.capturedPositions,[[10,10],[0,0],null,null]);
  const undone = machineSnapshot(manifest,history.slice(0,2));
  assert.deepEqual(undone.positions,[[10,10],null,[0,-1],[0,-2]]);
  assert.deepEqual(undone.capturedPositions,[null,[0,0],null,null]);
  assert.deepEqual(machineSnapshot(manifest).capturedPositions,[null,null,null,null]);
});

test("program instructions use manuscript notation and put the zero branch first", () => {
  assert.equal(instructionText(manifest, manifest.states[0][6]), "INC(R1, Z2)");
  assert.equal(instructionText(manifest, manifest.states[1][6]), "JZDEC(R2, Z1, Z2)");
  assert.equal(instructionText(manifest, ["halt"]), "HALT");
  assert.equal(instructionText(manifest, ["readblack", [0]]), "BLACK(Z1)");
  assert.equal(instructionText(manifest, ["readwhite", 0, [1]]), "WHITE(Z2)");
  assert.equal(instructionText(manifest, ["readwhite", 1, [1]]), "WHITE(R2, Z2)");
  assert.equal(instructionText(manifest, ["readwhite", 2, [0]]), "WHITE(R3, Z1)");
  assert.deepEqual(programWindow(manifest, 1, 1).map((state) => state[1]), [1, 2]);
  assert.deepEqual(programStates(manifest).map((state) => state[1]), [1, 2]);
});

test("instruction operands use displayed state numbers or the exact custom name", () => {
  const program = {states: [[2, 13], [0, 5], [1, 9]], stateNames: {1: "Check 2"}};
  assert.equal(stateLabel(program, 2), "Z13");
  assert.equal(stateLabel(program, 1), "Check 2");
  assert.equal(instructionText(program, ["jump if zero & decrement", 2, [1], [2]]),
    "JZDEC(R3, Check 2, Z13)");
});

test("state navigation focuses the top in overview regardless of pipe length", () => {
  const state = [0, 1, 100, 400, -300_000, 59];
  const camera = stateTopCamera(state, 1440);
  assert.equal(camera.x, 250);
  assert.equal(camera.y, 59);
  assert.ok(camera.scale > 1 && camera.scale < 1.6);
  assert.deepEqual(camera, stateTopCamera([0, 1, 100, 400, -100, 59], 1440));
  assert.ok(stateTopCamera(state, 375).scale > 0);
});
