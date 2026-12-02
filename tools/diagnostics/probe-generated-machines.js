import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {SparseGame} from "../../src/chess/game.js";
import {PositionStore} from "../../src/chess/position-store.js";
import {machineSnapshot} from "../../src/playback/abstract-machine.js";
import {blackInputBlockedOffsets, blackInputReservedOffsets} from "../../src/playback/instruction-lines.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {createCustomPosition} from "../../src/viewer/custom-position.js";
import {physicalProbeFingerprint} from "../march/fixtures/march-physical-fingerprint.js";
import {openingRegisterGame} from "../march/probes/probe-opening-register-relays.js";

const root = new URL("../../", import.meta.url);
const lineLimit = 1500;

function generatedMachine(seed, fiftyMoveRule) {
  let state = (seed + 1) * 5227;
  function random(limit) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state * limit / 2**32);
  }
  const count = 5 + seed % 9;
  const names = Array.from({length: count}, (_, i) => "S" + (17 * i + seed));
  const ops = ["increment", "jump if zero & decrement", "readblack", "readwhite"];
  const states = names.map((name, i) => {
    if (i === count - 1 || (seed % 5 === 2 && i === count - 2)) return {name, instruction: ["halt"]};
    // Alternate acyclic machines with machines admitting arbitrary back edges.
    const destination = () => names[seed % 2 === 0 ? i + 1 + random(count - i - 1) : random(count)];
    const op = ops[(i + seed) % ops.length];
    const first = destination(), second = seed % 4 === 0 ? first : destination();
    const register = String(random(3));
    if (op === "readblack") return {name, instruction: [op, [first]]};
    if (op === "jump if zero & decrement") return {name, instruction: [op, register, [first], [second]]};
    return {name, instruction: [op, register, [first]]};
  });
  const start = names[seed % 3 === 0 ? random(count - 1) : 0];
  for (let i = count - 1; i > 0; i--) {
    const j = random(i + 1);
    [states[i], states[j]] = [states[j], states[i]];
  }
  return {name: "Generated " + seed, start, states, registers: [0,1,2].map(n => [String(n),random(5)]),
    defaultInputRegister: "0", fiftyMoveRule};
}

async function checkMainLine(definition, store, seed, record) {
  const game = new SparseGame(store);
  const playback = await MachinePlayback.attach(game, {requireWhiteInput: true});
  const initial = game.snapshot();
  const registers = definition.registers.map(([,value]) => value);
  const instructions = new Map(definition.states.map(s => [s.name, s.instruction]));
  const forbidden = [...blackInputReservedOffsets(store.manifest), ...blackInputBlockedOffsets(store.manifest)];
  const offsets = Array.from({length: 40}, (_, i) => i).filter(i => !forbidden.includes(i));
  let state = definition.start, black = 0, white = 0, previousChapter, blackValue, whiteRemaining = 0;
  const {moves, visits, inputs} = record;
  while (moves.length < lineLimit && !game.outcome) {
    const ply = moves.length;
    if (playback.needsWhiteInput) {
      assert.equal(instructions.get(state)[0], "readwhite", "Unexpected WHITE prompt");
      assert.equal(whiteRemaining, 0, "Previous WHITE input is still active");
      const count = 1 + (seed + white++) % 4;
      assert.ok(playback.confirmWhiteInput(count).ok);
      whiteRemaining = count;
      inputs.push({ply, side: "W", n: count});
    }
    const chapter = playback.chapters.at(-1);
    if (chapter.context.phase === "instruction" && chapter !== previousChapter) {
      previousChapter = chapter;
      assert.deepEqual(machineSnapshot(store.manifest, game.history).registers, registers, "Entry registers at ply " + ply);
      assert.equal(store.manifest.stateNames[chapter.context.state], state, "Instruction at ply " + ply);
      const [op, operand, first, second] = instructions.get(state);
      visits.push({ply, state, op, regs: [...registers]});
      switch (op) {
        case "increment": registers[operand]++; state = first[0]; break;
        case "readwhite":
          assert.ok(whiteRemaining > 0, "WHITE needs another input");
          registers[operand]++;
          if (--whiteRemaining === 0) state = first[0];
          break;
        case "jump if zero & decrement":
          assert.equal(chapter.playback.instance.line.branch, registers[operand] ? "nonzero" : "zero");
          if (registers[operand]) { registers[operand]--; state = second[0]; }
          else state = first[0];
          break;
        case "readblack":
          blackValue = [0,5,349,117623871][(seed + black++) % 4];
          registers[0] = blackValue;
          state = operand[0];
          break;
      }
    }
    let input;
    if (playback.needsInput) {
      input = {value: blackValue, squareOffset: offsets[(seed * 13 + black * 5) % offsets.length]};
      inputs.push({ply, side: "B", ...input});
    }
    const choices = playback.choices;
    const edge = choices.every(c => c.edge.equivalent) ? choices.at((ply + seed) % 2 ? -1 : 0)?.edge.id : null;
    const result = await playback.next(edge, input);
    assert.ok(result.ok, "Ply " + ply + ": " + result.message);
    const {from, to, piece, captured} = game.history.at(-1);
    moves.push([from, to, piece, captured, game.halfmoves]);
  }
  record.ending = game.outcome ? "king" : "bound";
  if (game.outcome) {
    assert.deepEqual(game.outcome, {result: "win", winner: "W", reason: "king-capture"});
    assert.equal(visits.at(-1).op, "halt");
    assert.deepEqual(machineSnapshot(store.manifest, game.history).registers, registers);
  }
  while (playback.steps) assert.ok(playback.previous());
  assert.deepEqual(game.snapshot(), initial);
}

const [mode, firstText = "0", endText = mode === "line" ? "64" : "48"] = process.argv.slice(2);
const firstSeed = Number(firstText), endSeed = Number(endText);
if (!["line","raid","ambush","distant"].includes(mode) || !Number.isSafeInteger(firstSeed) || firstSeed < 0 ||
    !Number.isSafeInteger(endSeed) || endSeed <= firstSeed) {
  throw Error("Use line, raid, ambush or distant, optionally followed by the first seed and exclusive end seed.");
}
const runtime = await physicalProbeFingerprint(import.meta.url);
const directory = new URL("audit-results/generated-machines/" + runtime + "/", root);
await mkdir(directory, {recursive: true});
const pieces = JSON.parse(await readFile(new URL("src/data/builder-pieces.json", root)));
for (let seed = firstSeed; seed < endSeed; seed++) for (const clock of [false, true]) {
  const definition = generatedMachine(seed, clock);
  const distantRegister = seed % 3;
  if (mode === "distant") definition.registers[distantRegister][1] = [117623871,1000000007,1000000000000][Math.floor(seed / 3) % 3];
  let run = {};
  try {
    const {manifest, templates, chunks} = await createCustomPosition(definition, "probe-" + seed, pieces);
    const store = new PositionStore(manifest, templates, "", chunks);
    if (mode === "line") {
      run = {moves: [], visits: [], inputs: []};
      await checkMainLine(definition, store, seed, run);
    } else {
      const profile = mode === "ambush" ? "ambush" : "raid";
      const phase = mode === "ambush" ? "register-away" : "opening";
      const choices = await openingRegisterGame(store, 0, profile, {inventory: true, phase});
      assert.ok(Array.isArray(choices) && choices.length, "No register captures at " + phase);
      let candidates = choices;
      if (mode === "distant") {
        const remote = choices.filter(move => move.register === distantRegister);
        if (remote.length) candidates = remote;
      }
      const index = choices.indexOf(candidates[(seed + Number(clock)) % candidates.length]);
      run = await openingRegisterGame(store, index, profile, {phase});
      assert.equal(run.outcome, "White captured king", JSON.stringify(run.detail));
    }
  } catch (error) {
    run.error = error.stack;
    process.exitCode = 1;
  }
  const body = JSON.stringify({seed, clock, mode, runtime, node: process.version, definition, run});
  const digest = createHash("sha256").update(body).digest("hex");
  await writeFile(new URL(mode + "-" + seed + "-" + Number(clock) + "-" + digest + ".json", directory), body);
  console.log(mode, seed, clock, run.ending ?? run.outcome, run.moves?.length ?? run.plies, digest, run.error ?? "");
}
assert.equal(await physicalProbeFingerprint(import.meta.url), runtime, "Source changed during collection");
