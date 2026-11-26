import { MinskyMachine } from "./minsky-machine.js";

export function machineFromData(data) {
  return new MinskyMachine(
    new Map(data.states.map(({ name, instruction }) => [String(name), instruction])),
    String(data.start),
    new Map(data.registers.map(([name, value]) => [String(name), value])),
    String(data.defaultInputRegister),
  );
}

export async function fetchMachine(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}: ${response.status}`);
  return machineFromData(await response.json());
}
