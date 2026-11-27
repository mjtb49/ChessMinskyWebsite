import {readFile} from "node:fs/promises";
import {expandMarchGames,marchGameSourceText,packMarchGames} from "../../../src/review/march/march-game-library.js";

// Capture and raid inventories identify the entire physical game source.
// Recreate its exact original publication before hashing or sending to workers.
export async function readMarchGameSource(url){
  const bytes=await readFile(url);
  const full=marchGameSourceText(JSON.parse(bytes));
  return full===null?bytes:Buffer.from(full);
}

// The opening-sacrifice trials fingerprint the move-table wire format before
// repeated explanations were shared. Recover those exact bytes for the audit.
export async function readSacrificeTrialSource(url){
  const bytes=await readFile(url),wire=JSON.parse(bytes);
  return wire.reasonPatterns?Buffer.from(JSON.stringify(packMarchGames(expandMarchGames(wire)))+"\n"):bytes;
}
