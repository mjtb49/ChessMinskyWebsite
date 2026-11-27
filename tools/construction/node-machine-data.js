import { readFile } from "node:fs/promises";
import { machineFromData } from "../../src/construction/machine-data.js";

export function bundledMachineUrl(name) {
  return new URL(`../../data/machines/${name}/${name}.json`, import.meta.url);
}

export async function loadMachine(path) {
  return machineFromData(JSON.parse(await readFile(path, "utf8")));
}
