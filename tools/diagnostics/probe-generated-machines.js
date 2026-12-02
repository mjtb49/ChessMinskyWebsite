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

// Traverse the named instruction graph backwards from every HALT. A state
// outside this set cannot reach HALT even if either JZDEC successor is taken.
function statesWithHaltPath(definition) {
  const predecessors = new Map(), pending = [];
  for (const {name,instruction} of definition.states) {
    if (instruction[0] === "halt") pending.push(name);
    for (const target of instruction.filter(Array.isArray)) {
      if (!predecessors.has(target[0])) predecessors.set(target[0], []);
      predecessors.get(target[0]).push(name);
    }
  }
  const reachable = new Set(pending);
  while (pending.length) {
    for (const name of predecessors.get(pending.pop()) ?? []) {
      if (reachable.has(name)) continue;
      reachable.add(name);
      pending.push(name);
    }
  }
  return reachable;
}

async function checkMainLine(definition, store, seed, record, lineLimit, atBound) {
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
  } else {
    const reachable = statesWithHaltPath(definition);
    const visit = visits.find(entry => !reachable.has(entry.state));
    if (visit) record.noHaltPath = {state: visit.state, ply: visit.ply};
    if (atBound) await atBound(playback);
  }
  while (playback.steps) assert.ok(playback.previous());
  assert.deepEqual(game.snapshot(), initial);
}

async function attackAfterMainLine(playback, seed, clock, record) {
  const {game} = playback;
  const rootPly = game.history.length, initial = game.snapshot();
  assert.equal(game.turn, "B");
  const options = {startPlayback: playback, maxPlies: rootPly + 800};
  const candidates = await openingRegisterGame(game.store, 0, "raid", {...options, inventory: true});
  assert.ok(Array.isArray(candidates), "The fork must reach a legal Black turn");
  const prescribed = playback.choices;
  const alternatives = candidates.filter(move => !prescribed.some(choice =>
    String(choice.from) === String(move.from) && String(choice.to) === String(move.to)));
  record.fork = {rootPly, candidates, branches: []};
  for (const first of alternatives) {
    const profile = (first.register + seed + Number(clock)) % 2 ? "ambush" : "raid";
    const branch = await openingRegisterGame(game.store, candidates.indexOf(first), profile, options);
    record.fork.branches.push(branch);
    while (game.history.length > rootPly) assert.ok(playback.previous());
    await playback.prepare();
    assert.deepEqual(game.snapshot(), initial);
    assert.equal(playback.paused, null);
  }
}

const [mode, firstText = "0", endText = ["line","late-raid"].includes(mode) ? "64" : "48", limitText] = process.argv.slice(2);
const firstSeed = Number(firstText), endSeed = Number(endText);
const lineLimit = Number(limitText ?? 1500);
if (!["line","raid","ambush","distant","late-raid"].includes(mode) || !Number.isSafeInteger(firstSeed) || firstSeed < 0 ||
    !Number.isSafeInteger(endSeed) || endSeed <= firstSeed || !Number.isSafeInteger(lineLimit) || lineLimit < 1 ||
    (limitText !== undefined && mode !== "line")) {
  throw Error("Use line, raid, ambush, distant or late-raid, optionally followed by the first seed and exclusive end seed. The line mode also accepts a maximum ply count.");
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
    if (mode === "line" || mode === "late-raid") {
      const limit = mode === "line" ? lineLimit : [1999,5999,11999][seed % 3];
      run = {moves: [], visits: [], inputs: [], limit};
      const fork = mode === "late-raid" ? playback => attackAfterMainLine(playback,seed,clock,run) : null;
      await checkMainLine(definition, store, seed, run, limit, fork);
      if (run.fork) {
        assert.ok(run.fork.branches.length, "No physical register raid at fork");
        for (const branch of run.fork.branches) assert.equal(branch.outcome, "White captured king", JSON.stringify(branch.detail));
      }
    } else {
      const profile = mode === "ambush" ? "ambush" : "raid";
      const phase = mode === "ambush" ? "register-away" : "opening";
      const choices = await openingRegisterGame(store, 0, profile, {inventory: true, phase});
      if (Array.isArray(choices)) {
        assert.ok(choices.length, "No register captures at " + phase);
        let candidates = choices;
        if (mode === "distant") {
          const remote = choices.filter(move => move.register === distantRegister);
          if (remote.length) candidates = remote;
        }
        const index = choices.indexOf(candidates[(seed + Number(clock)) % candidates.length]);
        run = await openingRegisterGame(store, index, profile, {phase});
        assert.equal(run.outcome, "White captured king", JSON.stringify(run.detail));
      } else {
        // A machine can enter HALT before a register has made its first move.
        // Keep the complete physical prefix and count this as an unreached fork.
        run = choices;
        assert.equal(run.outcome, "White captured king", JSON.stringify(run.detail));
        assert.equal(run.rootPly, undefined);
        assert.equal(run.attacks.length, 0);
        run.ending = "main-line king capture before attack";
      }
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
