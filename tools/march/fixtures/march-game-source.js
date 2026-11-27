import {readFile} from "node:fs/promises";
import {marchGameSourceText} from "../../../src/review/march/march-game-library.js";

// Capture and raid inventories identify the entire physical game source.
// Hash the expanded physical moves independently of their packed representation.
export async function readMarchGameSource(url){
  const bytes=await readFile(url);
  const full=marchGameSourceText(JSON.parse(bytes));
  return full===null?bytes:Buffer.from(full);
}
