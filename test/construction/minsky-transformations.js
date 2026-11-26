import assert from "node:assert/strict";
import test from "node:test";
import { MinskyMachine } from "../../src/construction/minsky-machine.js";
import { State } from "../../src/construction/state.js";

function execute(machine) {
  const registers = new Map(machine.registers);
  let current = machine.currentState;
  for (let moves = 0; moves < 10_000; moves++) {
    const state = machine.states.get(current);
    assert.ok(state, `Missing state ${current}`);
    if (state[0] === State.HALT) return { registers, haltedAt: current };
    const value = registers.get(state[1]);
    assert.ok(Number.isInteger(value) && value >= 0);
    if (state[0] === State.INC) {
      registers.set(state[1], value + 1);
      current = state[2][0];
    } else if (state[0] === State.JZ_DEC) {
      if (value > 0) registers.set(state[1], value - 1);
      current = state[value === 0 ? 2 : 3][0];
    } else assert.fail(`Unexpected instruction ${state[0]}`);
  }
  assert.fail("Converted machine did not halt");
}

test("orthodox conversion preserves a user state named like a generated JZ restoration state", () => {
  const machine = new MinskyMachine(new Map([
    ["branch", [State.JZ, "0", ["halt"], ["branch_restore"]]],
    ["branch_restore", [State.INC, "0", ["halt"]]],
    ["halt", [State.HALT]],
  ]), "branch", new Map([["0", 1], ["1", 0], ["2", 0]]));
  const converted = machine.makeOrthodox();
  assert.equal(converted.states.size, 4);
  assert.deepEqual(converted.states.get("branch_restore"), machine.states.get("branch_restore"));
  assert.equal(execute(converted).registers.get("0"), 2);
});

for (const instruction of [State.INC, State.JZ_DEC]) for (const initial of [0, 2]) {
  test(`prime encoding preserves ${instruction} semantics and existing generated-looking names (${initial})`, (t) => {
    t.mock.method(console, "log", () => {});
    const operation = instruction === State.INC
      ? [State.INC, "1", ["positive"]]
      : [State.JZ_DEC, "1", ["zero"], ["positive"]];
    const machine = new MinskyMachine(new Map([
      ["operation", operation],
      ...["loop_1", "loop_2", "restore_1", "restore_2", "is_zero_start", "is_zero_1", "is_zero_2"]
        .map((suffix) => [`operation_${suffix}`, [State.HALT]]),
      ["zero", [State.HALT]], ["positive", [State.HALT]],
    ]), "operation", new Map([["0", 7], ["1", initial], ["2", 2]]));
    const converted = machine.makeChessCompatibleMRegisters();
    for (const [name, state] of machine.states) if (name !== "operation") {
      assert.deepEqual(converted.states.get(name), state, `Preserve ${name}`);
    }
    const result = execute(converted);
    const expected = instruction === State.INC ? initial + 1 : Math.max(0, initial - 1);
    assert.equal(result.haltedAt, instruction === State.JZ_DEC && initial === 0 ? "zero" : "positive");
    assert.deepEqual([...result.registers], [["0", 7], ["1", 0], ["2", 2 ** expected * 3 ** 2]]);
  });
}

test("prime encoding rejects incomplete, duplicated, or unknown register groups", (t) => {
  t.mock.method(console, "log", () => {});
  const machine = new MinskyMachine(new Map([["halt", [State.HALT]]]), "halt",
    new Map([["0", 0], ["1", 0], ["2", 0]]));
  for (const grouping of [[["0"], ["1"]], [["0"], ["1", "1"]], [["0"], ["1", "missing"]]]) {
    assert.throws(() => machine.makeChessCompatibleMRegisters(grouping), /every register exactly once/);
  }
});

test("prime encoding rejects integers that cannot be represented exactly", (t) => {
  t.mock.method(console, "log", () => {});
  const machine = new MinskyMachine(new Map([["halt", [State.HALT]]]), "halt",
    new Map([["0", 0], ["1", 60], ["2", 60]]));
  assert.throws(() => machine.makeChessCompatibleMRegisters(), /exact integer range/);
});
