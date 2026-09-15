import { readFile } from "node:fs/promises";
import { machineFromData } from "./machine-data.js";

export async function loadMachine(path) {
  return machineFromData(JSON.parse(await readFile(path, "utf8")));
}
