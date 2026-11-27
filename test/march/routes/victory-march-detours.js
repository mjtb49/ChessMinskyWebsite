import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {SparseGame} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {marchMoveAllowed} from "../../../src/march/victory-march.js";
import {chooseVictoryMarchRoute, horizontalWallDescent} from "../../../src/march/routes/victory-march-route.js";
import {crossesMarchInterior,roofOverInterior} from "../../../src/march/victory-march-interiors.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {replayFourStateRegisterMarch} from "../../helpers/march-replay.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";

const cases = [
  {name:"the two JZDEC files fifty-five squares apart", id:"small-dec", hole:[192,-274], target:[137,-584],
    source:"misc/pipe_l_no_leak.txt", transfer:"long"},
  {name:"the diagonal departure from the JZDEC state top", id:"small-dec", hole:[104,24], target:[93,-584],
    source:"state_caps/jzdec_state_top.txt", transfer:"diagonal"},
  {name:"the JZ pawn directly below the opening", id:"small-dec", hole:[149,41], target:[137,-584],
    source:"state_caps/jzdec_state_top.txt", blocker:[149,-374,"pawnsB"], blockedBy:"state_blocks/jz.txt"},
  {name:"the BLACK-input gate directly below the opening", id:"small-black-io", hole:[118,33], target:[133,-347],
    source:"state_caps/black_input_state_top.txt", blocker:[118,-29,"bishopsW"], blockedBy:"state_blocks/black_input_gate.txt"}
];
const json = async path => JSON.parse(await readFile(new URL("../../../src/data/" + path, import.meta.url), "utf8"));

const exteriorOffers = [
  {name:"a corner escort takes two distant registers",from:[-27,-2286],to:[-25,-2284],
    captures:[[-25,-2284],[-26,396]]},
  {name:"a queen from an earlier band takes a register on her file",from:[-296,-2327],to:[426,-1605],
    captures:[[426,-1605]]}
];
for(const offer of exteriorOffers) test(offer.name+" and White opens the transition roof",async t=>{
  const game=await replayFourStateRegisterMarch(227),strategy=new WhiteStrategy(game.store);
  t.after(()=>strategy.dispose());
  const roof=game.store.manifest.overview.walls.find(wall=>wall[0]==="h")[1];
  const raid=await game.move(offer.from,offer.to);
  assert.ok(raid.ok,raid.message);
  let opened=false;
  for(let turn=0;turn<40&&!opened;turn++){
    const reply=await strategy.propose(game);
    assert.ok(reply.ok,reply.reason);
    assert.ok(!reply.priorInvariantFailure);
    assert.ok((await strategy.play(game,reply)).ok);
    opened=(await victoryMarchState(game)).part[1]===roof;
    if(!opened){
      const wait=await proposeDeviatorWait(game);
      assert.ok(wait?.from,wait?.reason);
      assert.ok((await game.move(wait.from,wait.to)).ok);
    }
  }
  const captures=game.history.slice(228).filter(move=>move.captured==="queensB");
  for(const square of offer.captures)
    assert.ok(captures.some(move=>move.to.join()===square.join()),"White captures the register on "+square);
  assert.ok(opened,"A native queen in the receiving roof must actually move");
});

for (const scenario of cases) test("the guarded pair passes " + scenario.name + " and activates the middle wall", async () => {
  const {id, hole, target, blocker} = scenario;
  const prefix = "positions/" + id + "/", manifest = await json(prefix + "manifest.json");
  const {templates} = await json("templates.json");
  const chunks = Object.fromEntries(await Promise.all(Object.entries(manifest.chunks)
    .map(async ([key, item]) => [key, await json(prefix + item.file)])));
  const store = new PositionStore(manifest, templates, "", chunks), game = new SparseGame(store);
  const invariants = await new WhiteStrategy(store).worldInvariants();
  if (blocker) {
    const first = await store.firstOccupiedOnSegment(hole, [hole[0], target[1]]);
    assert.deepEqual([first.x, first.y, first.piece], blocker);
    const owner = Object.values(chunks).flat().find(([, i, ox, oy]) =>
      templates[i].pieceMap.get([first.x - ox, first.y - oy].join()) === first.piece);
    assert.equal(templates[owner[1]].source, scenario.blockedBy);
  }
  const bishop = id === "small-dec" ? [[16,40],[12,36]] : [[16,32],[12,28]];
  async function playTurn(from, to) {
    const white = await game.move(from, to);
    assert.ok(white.ok, white.message);
    const side = await game.pieceAt(...bishop[0]) === "bishopsB" ? 0 : 1;
    const black = await game.move(bishop[side], bishop[1 - side]);
    assert.ok(black.ok, black.message);
  }

  // Conditional start with one pre-existing vacancy in the native wall. All
  // obstructions and defenders are the pieces from the shipped board. The
  // original queen immediately above the pawn makes the first actual move.
  const [x, y] = hole, vacancy = [x, y + 2];
  assert.equal(await game.pieceAt(...vacancy), "queensW");
  game.removed.add(vacancy.join());
  await playTurn([x, y + 1], vacancy);
  const start = await victoryMarchState(game);
  assert.equal(templates[start.part[1]].source, scenario.source);
  const [approach] = await horizontalWallDescent(game, start)(hole, true);
  assert.deepEqual(approach.to, target);
  const [,idAt,xAt,yAt]=approach.part;
  assert.equal(roofOverInterior(store.templates[idAt],target[0]-xAt,target[1]-yAt),false);

  const travel = [];
  let current = start;
  for (let turn = 0; turn < 35 && current.activations.length === 1; turn++) {
    const choice = await chooseVictoryMarchRoute(game, current, {accept:(move, context) =>
      marchMoveAllowed(game, move, current, {...context, invariants})});
    assert.ok(choice.ok, choice.reason);
    if(choice.move.piece==="queensW")assert.equal(crossesMarchInterior(store,choice.move.from,choice.move.to),false);
    if (choice.stage === "escort-wall") travel.push(choice.move);
    await playTurn(choice.move.from, choice.move.to);
    current = await victoryMarchState(game);
  }
  assert.deepEqual(current.activations.map(a => templates[a.part[1]].source),
    [scenario.source, id === "small-dec" ? "misc/jzdec_state_middle.txt" : "misc/black_input_state_middle.txt"]);
  assert.ok(game.history.some(m => m.captured === "pawnsB" && m.to.join() === target.join()));
  assert.ok(game.halfmoves < 100);
  for (const position of manifest.markers.registerQueens) assert.equal(await game.pieceAt(...position), "queensB");

  if (scenario.transfer === "long") assert.ok(travel.some(({from,to}) =>
    from[1] === to[1] && Math.abs(to[0] - from[0]) > 44));
  if (scenario.transfer === "diagonal") assert.ok(travel.some(({from,to}) =>
    Math.abs(to[0] - from[0]) >= 3 && Math.abs(to[0] - from[0]) === from[1] - to[1]));
});

test("the first JZDEC state-top release can bypass a pipe-edge opening, including after that pawn was pushed", async () => {
  const definition = {
    name:"JZDEC to HALT", states:[{name:"H", instruction:["halt"]},
      {name:"D", instruction:["jump if zero & decrement", "0", ["H"], ["H"]]}],
    start:"D", registers:[["0",0],["1",0],["2",0]], defaultInputRegister:"0", fiftyMoveRule:true
  };
  const {manifest,templates,chunks} = await createCustomPosition(definition, "pipe-edge-exit", await json("builder-pieces.json"));
  const store = new PositionStore(manifest, templates, "", chunks), game = new SparseGame(store);
  const playback = await MachinePlayback.attach(game), white = new WhiteStrategy(store);
  const invariants = await white.worldInvariants();
  async function move(from, to) {
    const result = await game.move(from, to);
    assert.ok(result.ok, result.message);
  }
  async function waitWithKing() {
    const top = await game.pieceAt(25,19) === "kingsB";
    await move([25, top ? 19 : 18], [25, top ? 18 : 19]);
  }
  async function programmedTurn() {
    const decision = await white.propose(game, {playback});
    assert.ok(decision.ok, decision.reason);
    const result = await white.play(game, decision);
    assert.ok(result.ok, result.message);
    await waitWithKing();
  }
  for (let i = 0; i < 15; i++) assert.ok((await playback.next()).ok);
  await move([23,81], [22,80]); // Close the HALT lock while the state queen is in JZDEC.
  while (game.history.length < 34) await programmedTurn();
  const start = await victoryMarchState(game), snapshot = game.snapshot();
  assert.equal(start.ply, 32);
  assert.deepEqual(start.origin, [284,0]);
  const edge = [284,-6];
  while ((await victoryMarchState(game)).activations.length === 1 && game.history.length < 115) await programmedTurn();
  assert.equal((await victoryMarchState(game)).activations.length, 2);
  const first = game.history.slice(start.ply).find(m => m.piece === "pawnsW");
  assert.deepEqual(first.from, [283,-6], "select the adjacent opening with a matching departure diagonal");
  assert.ok((game.history.indexOf(first) - start.ply) / 2 <= 40);

  // Replay the same real position with the edge pawn already pushed. A
  // queen can stand on its former square and free a second vacancy without
  // restarting the forty-move allowance or moving through the pipe.
  game.restore(snapshot);
  for (let rank = -1; rank >= -6; rank--) {
    await move([284,rank], [284,rank + 1]);
    await waitWithKing();
  }
  let current = await victoryMarchState(game);
  for (let i = 0; i < 35 && current.activations.length === 1; i++) {
    const reply = await chooseVictoryMarchRoute(game, current, {accept:(m, context) =>
      marchMoveAllowed(game, m, current, {invariants, ...context})});
    assert.ok(reply.ok, reply.reason);
    if (i === 0) assert.deepEqual(reply.move.to, edge);
    await move(reply.move.from, reply.move.to);
    await waitWithKing();
    current = await victoryMarchState(game);
  }
  assert.deepEqual(current.activations.map(a => templates[a.part[1]].source),
    ["state_caps/jzdec_state_top.txt", "misc/jzdec_state_middle.txt"]);
  const openings = game.history.slice(start.ply).filter(m => m.piece === "pawnsW" && m.from[1] === -6);
  assert.equal(openings.length, 2);
  assert.ok((game.history.indexOf(openings[1]) - start.ply) / 2 <= 40);
  white.dispose();
});
