import { machineSnapshot, stateLabel } from "../playback/abstract-machine.js";

export const MAX_STATES = 1024;
export const MAX_REGISTER_VALUE = 1_000_000_000_000;
export const CUSTOM_STORAGE_KEY = "minsky.custom-machines.v1";
export const INSTRUCTIONS = [
  ["increment", "INC", "Add 1 to the register, then go to the next state."],
  ["jump if zero & decrement", "JZDEC", "If zero, take the zero branch. Otherwise subtract 1 and take the other branch."],
  ["readwhite", "WHITE", "White chooses a positive number of increments, then continues."],
  ["readblack", "BLACK", "Black chooses a new value for R1, then continues."],
  ["halt", "HALT", "Halt the machine and finish the chess construction."],
];

function require(condition, message) { if (!condition) throw new Error(message); }

export function validateMachine(input) {
  require(input && typeof input === "object", "Enter a machine definition.");
  const name = typeof input.name === "string" ? input.name.trim() : "";
  require(name.length > 0 && name.length <= 80, "Name the position using 1–80 characters.");
  require(Array.isArray(input.states) && input.states.length > 0 && input.states.length <= MAX_STATES,
    `Use between 1 and ${MAX_STATES} states.`);
  const names = input.states.map((state) => typeof state?.name === "string" ? state.name.trim() : "");
  require(names.every((value) => value.length > 0 && value.length <= 40), "Give every state a name of 1–40 characters.");
  require(new Set(names).size === names.length, "State names must be unique.");
  require(names.includes(input.start), "Choose an existing initial state.");
  require(typeof input.fiftyMoveRule === "boolean", "Choose whether the 50-move rule is active.");
  require(Array.isArray(input.registers) && input.registers.length === 3 && input.registers.every((entry, index) =>
    Array.isArray(entry) && entry.length === 2 && entry[0] === String(index)
    && Number.isSafeInteger(entry[1]) && entry[1] >= 0 && entry[1] <= MAX_REGISTER_VALUE),
  `All three register values must be whole numbers from 0 to ${MAX_REGISTER_VALUE.toLocaleString("en-US")}.`);
  const states = input.states.map((state, index) => {
    const instruction = state.instruction;
    const type = instruction?.[0];
    require(Array.isArray(instruction) && INSTRUCTIONS.some(([value]) => value === type), `Choose an instruction for ${names[index]}.`);
    const length = type === "halt" ? 1 : type === "readblack" ? 2 : type === "jump if zero & decrement" ? 4 : 3;
    require(instruction.length === length, `Invalid instruction in ${names[index]}.`);
    if (length >= 3) require(["0", "1", "2"].includes(instruction[1]), `Choose a register for ${names[index]}.`);
    const links = instruction.slice(type === "readblack" ? 1 : 2);
    require(links.every((link) => Array.isArray(link) && link.length === 1 && names.includes(link[0])),
      `Choose existing destination states for ${names[index]}.`);
    return { name: names[index], instruction: structuredClone(instruction) };
  });
  return { name, states, start: input.start, registers: input.registers.map((entry) => [...entry]), defaultInputRegister: "0", fiftyMoveRule: input.fiftyMoveRule };
}

// Only compact definitions are saved on this browser. No server or file writes.
export function readCustomMachines(storage) {
  const raw = storage.getItem(CUSTOM_STORAGE_KEY);
  if (!raw) return [];
  const records = JSON.parse(raw);
  require(Array.isArray(records), "Saved positions could not be read.");
  const ids = new Set();
  return records.map(({ id, definition }) => {
    require(typeof id === "string" && /^custom-[\w-]+$/.test(id) && !ids.has(id), "Saved position IDs are invalid.");
    ids.add(id);
    return { id, definition: validateMachine(definition) };
  });
}

export function saveCustomMachine(storage, record) {
  const records = readCustomMachines(storage);
  require(!records.some(({ id }) => id === record.id), "This position already exists.");
  const checked = { id: record.id, definition: validateMachine(record.definition) };
  storage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify([...records, checked]));
  return checked;
}

export function updateCustomMachine(storage, record) {
  const records = readCustomMachines(storage);
  const index = records.findIndex(({ id }) => id === record.id);
  require(index >= 0, "This custom position no longer exists. Copy it to save a new position.");
  const checked = { id: record.id, definition: validateMachine(record.definition) };
  records[index] = checked;
  storage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(records));
  return checked;
}

export function deleteCustomMachine(storage, id) {
  const records = readCustomMachines(storage);
  require(records.some((record) => record.id === id), "Only saved custom positions can be deleted.");
  storage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(records.filter((record) => record.id !== id)));
}

export function machineDefinitionFromManifest(manifest) {
  return validateMachine({
    name: manifest.label,
    states: manifest.states.map(([index, , , , , , instruction]) => ({
      name: stateLabel(manifest, index),
      instruction: instruction.map((value, argument) => Array.isArray(value)
        ? [stateLabel(manifest, value[0])] : argument === 1 ? String(value) : value),
    })),
    start: stateLabel(manifest, manifest.startState),
    registers: machineSnapshot(manifest).registers.map((value, index) => [String(index), value]),
    fiftyMoveRule: manifest.fiftyMoveRule,
  });
}

export function positionOptionLabel(label, fiftyMoveRule) {
  return `${fiftyMoveRule ? "✓ 50 on" : "— 50 off"} · ${label}`;
}

export function buildCustomMachine(definition, id, signal) {
  definition = validateMachine(definition);
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./custom-position-worker.js", import.meta.url), { type: "module" });
    const finish = (error, position) => {
      worker.terminate();
      signal?.removeEventListener("abort", abort);
      if (error) reject(error); else resolve(position);
    };
    const abort = () => finish(new DOMException("Build cancelled", "AbortError"));
    worker.onmessage = ({ data }) => finish(data.error ? new Error(data.error) : null, data.position);
    worker.onerror = (event) => finish(new Error(event.message || "Could not start the chess builder."));
    worker.onmessageerror = () => finish(new Error("Could not receive the chess position."));
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) { abort(); return; }
    try { worker.postMessage({ definition, id }); } catch (error) { finish(error); }
  });
}
