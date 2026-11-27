import assert from "node:assert/strict";
import test from "node:test";
import { bundledMachineUrl, loadMachine } from "../../tools/construction/node-machine-data.js";

const machine = await loadMachine(bundledMachineUrl("collatz_false"));

// Record the actual value before each budget check, including the final
// check when Black has no units left to spend.
function runChoices(white, black) {
  const registers = Object.fromEntries(machine.registers);
  const checks = [], players = [];
  let state = machine.currentState;
  for (let step = 0; step < 1_000_000; step++) {
    if (state === "14") checks.push([registers["0"], registers["1"], registers["2"]]);
    const [operation, register, target, otherwise] = machine.states.get(state);
    switch (operation) {
      case "readwhite":
        assert.equal(register, machine.defaultInputRegister);
        registers[register] += white;
        players.push("White");
        state = target[0];
        break;
      case "readblack":
        assert.deepEqual(registers, {"0": 0, "1": 0, "2": white});
        registers[machine.defaultInputRegister] = black;
        players.push("Black");
        state = register[0];
        break;
      case "increment":
        registers[register]++;
        state = target[0];
        break;
      case "jump if zero & decrement": {
        const next = registers[register] === 0 ? target[0] : otherwise[0];
        if (registers[register] > 0) registers[register]--;
        if (target[0] === state && otherwise[0] === state)
          return {checks, players, outcome: "loop"};
        state = next;
        break;
      }
      case "halt":
        return {checks, players, outcome: "halt"};
      default:
        assert.fail("Unexpected Collatz instruction " + operation);
    }
  }
  assert.fail(`No outcome within the step bound for White ${white}, Black ${black}`);
}

function collatzOracle(white, black) {
  const checks = [];
  let n = white + 1;
  for (let remaining = black; remaining >= 0; remaining--) {
    checks.push([remaining, 0, n]);
    if (!remaining) return {checks, outcome: "halt"};
    if (n === 1) return {checks, outcome: "loop"};
    n = n % 2 === 0 ? n / 2 : (3 * n + 1) / 2;
  }
}

test("Collatz False keeps White's positive R1 choice through Black input and counts every inspection", () => {
  assert.equal(machine.defaultInputRegister, "0");
  for (let white = 1; white <= 32; white++) {
    for (let black = 0; black <= 32; black++) {
      const {players, ...observed} = runChoices(white, black);
      assert.deepEqual(players, ["White", "Black"]);
      assert.deepEqual(observed, collatzOracle(white, black), `White ${white}, Black ${black}`);
    }
  }
});
