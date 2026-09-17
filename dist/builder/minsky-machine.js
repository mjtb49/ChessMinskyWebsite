import { State } from "./state.js";

function assert(condition, message = "Assertion failed") {
  if (!condition) throw new Error(message);
}

function first(link) {
  return link[0];
}

function nextPrime(n) {
  let candidate = 2;
  let seen = 0;
  while (true) {
    let prime = true;
    for (let divisor = 2; divisor * divisor <= candidate; divisor += 1) {
      if (candidate % divisor === 0) {
        prime = false;
        break;
      }
    }
    if (prime && ++seen === n) return candidate;
    candidate += 1;
  }
}

export class MinskyMachine {
  constructor(states, start, registers = null, defaultInputRegister = 0) {
    this.states = states instanceof Map ? new Map(states) : new Map(Object.entries(states));
    this.defaultInputRegister = String(defaultInputRegister);
    this.registers = registers instanceof Map
      ? new Map(registers)
      : new Map(Object.entries(registers ?? {}));
    assert(this.registers.has(this.defaultInputRegister), "Default input register is absent");
    if (start !== null && start !== undefined) this.currentState = String(start);

    this.isChessCompatible = this.registers.size <= 5;
    this.hasOrthodoxStates = true;
    for (const state of this.states.values()) {
      switch (state[0]) {
        case State.HALT:
        case State.INC:
        case State.JZ_DEC:
        case State.WHITE_IO:
          break;
        case State.BLACK_IO:
          if (state.length === 3) this.isChessCompatible = false;
          break;
        case State.DEC:
        case State.JZ:
          this.isChessCompatible = false;
          this.hasOrthodoxStates = false;
          break;
        default:
          throw new Error(`Unknown state type: ${state[0]}`);
      }
    }
  }

  checkForRedundancies(log = console.log) {
    const unique = new Map();
    for (const [name, state] of this.states) {
      const data = JSON.stringify(state.map((value, index) =>
        index > 0 && Array.isArray(value) ? String(first(value)) : String(value)));
      if (unique.has(data)) log(`Redundancy: ${name} and ${unique.get(data)} are both ${data}`);
      else unique.set(data, name);
    }
  }

  makeOrthodox() {
    if (this.hasOrthodoxStates) return this;
    const states = new Map();
    for (const [rawName, state] of this.states) {
      const name = String(rawName);
      switch (state[0]) {
        case State.HALT:
        case State.INC:
        case State.JZ_DEC:
        case State.WHITE_IO:
        case State.BLACK_IO:
          states.set(name, state);
          break;
        case State.DEC: {
          const [, register, next] = state;
          states.set(name, [State.JZ_DEC, register, next, next]);
          break;
        }
        case State.JZ: {
          const [, register, ifZero, otherwise] = state;
          states.set(name, [State.JZ_DEC, register, ifZero, [`${name}_restore`]]);
          states.set(`${name}_restore`, [State.INC, register, otherwise]);
          break;
        }
        default:
          throw new Error(`Unknown state type: ${state[0]}`);
      }
    }
    return new MinskyMachine(states, this.currentState, this.registers, this.defaultInputRegister);
  }

  // Groups virtual registers into prime-power encodings, matching the Python generator.
  makeChessCompatibleMRegisters(registerGrouping = null) {
    this.checkForRedundancies();
    const machine = this.makeOrthodox();
    machine.checkForRedundancies();

    const grouping = registerGrouping ?? [
      [machine.defaultInputRegister],
      [...machine.registers.keys()].filter((r) => r !== machine.defaultInputRegister),
    ];
    assert(grouping[0].length === 1 && grouping[0][0] === machine.defaultInputRegister);

    const newRegisters = new Map([["0", machine.registers.get(machine.defaultInputRegister)], ["1", 0]]);
    const group = new Map();
    const costs = grouping.map(() => new Map());
    const registerToPrime = grouping.map(() => new Map());
    grouping.forEach((registers, groupIndex) => {
      for (const register of registers) {
        costs[groupIndex].set(register, 0);
        group.set(register, groupIndex);
      }
    });

    for (const state of machine.states.values()) {
      let register;
      let cost = 0;
      switch (state[0]) {
        case State.INC:
        case State.WHITE_IO:
          register = state[1]; cost = 1; break;
        case State.JZ_DEC:
          register = state[1]; cost = 2; break;
        case State.BLACK_IO:
          register = state.length === 3 ? state[1] : machine.defaultInputRegister;
          cost = 1;
          break;
        case State.HALT:
          continue;
        default:
          throw new Error(`Unexpected state: ${state[0]}`);
      }
      const groupIndex = group.get(register);
      costs[groupIndex].set(register, costs[groupIndex].get(register) + cost);
    }

    grouping.forEach((registers, groupIndex) => {
      if (groupIndex === 0) {
        registerToPrime[groupIndex].set(machine.defaultInputRegister, 1);
      } else if (registers.length === 1) {
        registerToPrime[groupIndex].set(registers[0], 1);
        newRegisters.set(String(groupIndex + 1), machine.registers.get(registers[0]));
      } else {
        const ordered = [...costs[groupIndex].entries()]
          .sort((a, b) => a[1] - b[1])
          .reverse();
        ordered.forEach(([register], index) => registerToPrime[groupIndex].set(register, nextPrime(index + 1)));
        let encoded = 1;
        for (const register of registers) {
          encoded *= registerToPrime[groupIndex].get(register) ** machine.registers.get(register);
        }
        newRegisters.set(String(groupIndex + 1), encoded);
      }
    });

    const newStates = new Map();
    for (const [rawName, state] of machine.states) {
      const name = String(rawName);
      switch (state[0]) {
        case State.HALT:
          newStates.set(name, [State.HALT]);
          break;
        case State.INC: {
          const [, register, next] = state;
          const groupIndex = group.get(register);
          const prime = registerToPrime[groupIndex].get(register);
          const targetRegister = String(register === machine.defaultInputRegister ? 0 : groupIndex + 1);
          if (prime === 1) {
            newStates.set(name, [State.INC, targetRegister, next]);
          } else {
            newStates.set(name, [State.JZ_DEC, String(groupIndex + 1), [`${name}_restore_1`], [`${name}_loop_1`]]);
            for (let i = 1; i < prime; i += 1) {
              newStates.set(`${name}_loop_${i}`, [State.INC, "1", [`${name}_loop_${i + 1}`]]);
            }
            newStates.set(`${name}_loop_${prime}`, [State.INC, "1", [name]]);
            newStates.set(`${name}_restore_1`, [State.JZ_DEC, "1", [first(next)], [`${name}_restore_2`]]);
            newStates.set(`${name}_restore_2`, [State.INC, String(groupIndex + 1), [`${name}_restore_1`]]);
          }
          break;
        }
        case State.JZ_DEC: {
          const [, register, ifZero, otherwise] = state;
          const groupIndex = group.get(register);
          const prime = registerToPrime[groupIndex].get(register);
          const targetRegister = String(register === machine.defaultInputRegister ? 0 : groupIndex + 1);
          if (prime === 1) {
            newStates.set(name, [State.JZ_DEC, targetRegister, ifZero, otherwise]);
          } else {
            newStates.set(name, [State.JZ_DEC, String(groupIndex + 1), [`${name}_restore_1`], [`${name}_loop_1`]]);
            for (let i = 1; i < prime; i += 1) {
              newStates.set(`${name}_loop_${i}`, [State.JZ_DEC, String(groupIndex + 1),
                [`${name}_is_zero_${prime - i + 1}`], [`${name}_loop_${i + 1}`]]);
            }
            newStates.set(`${name}_loop_${prime}`, [State.INC, "1", [name]]);
            newStates.set(`${name}_is_zero_start`, [State.JZ_DEC, "1", ifZero, [`${name}_is_zero_1`]]);
            for (let i = 1; i < prime; i += 1) {
              newStates.set(`${name}_is_zero_${i}`, [State.INC, String(groupIndex + 1), [`${name}_is_zero_${i + 1}`]]);
            }
            newStates.set(`${name}_is_zero_${prime}`, [State.INC, String(groupIndex + 1), [`${name}_is_zero_start`]]);
            newStates.set(`${name}_restore_1`, [State.JZ_DEC, "1", otherwise, [`${name}_restore_2`]]);
            newStates.set(`${name}_restore_2`, [State.INC, String(groupIndex + 1), [`${name}_restore_1`]]);
          }
          break;
        }
        case State.WHITE_IO: {
          const [, register, next] = state;
          const groupIndex = group.get(register);
          const prime = registerToPrime[groupIndex].get(register);
          assert(prime === 1, "White should only be able to write to real registers");
          const targetRegister = String(register === machine.defaultInputRegister ? 0 : groupIndex + 1);
          newStates.set(name, [State.WHITE_IO, targetRegister, next]);
          break;
        }
        case State.BLACK_IO:
          assert(state.length === 2, "Unexpected simulated BLACK_IO state");
          newStates.set(name, state);
          break;
        default:
          throw new Error(`Unexpected state: ${state[0]}`);
      }
    }

    const result = new MinskyMachine(newStates, String(machine.currentState), newRegisters, "0");
    result.checkForRedundancies();
    return result;
  }
}
