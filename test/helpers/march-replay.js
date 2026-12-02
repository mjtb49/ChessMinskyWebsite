import { readFile } from "node:fs/promises";
import { SparseGame } from "../../src/chess/game.js";
import { PositionStore } from "../../src/chess/position-store.js";

const data = new URL("../../src/data/", import.meta.url);
const json = async url => JSON.parse(await readFile(url, "utf8"));

export const reportedMarchFixtures = {
  "reported-jzdec": {preset: "small-dec", fixture: "jzdec-bottom-cap-march.txt"},
  "reported-four-state-clock": {preset: "four-state-machine-fifty", fixture: "four-state-clock-register-march.txt"},
};

export async function presetStore(preset) {
  const position = new URL("positions/" + preset + "/", data);
  const [manifest, { templates }] = await Promise.all([
    json(new URL("manifest.json", position)),
    json(new URL("templates.json", data)),
  ]);
  const chunks = await Promise.all(Object.entries(manifest.chunks).map(async ([id, chunk]) =>
    [id, await json(new URL(chunk.file, position))]));
  return new PositionStore(manifest, templates, "", Object.fromEntries(chunks));
}

export async function replayReportedMarch({preset, fixture}, plies, store) {
  const game = new SparseGame(store ?? await presetStore(preset));
  const history = await readFile(new URL("../fixtures/" + fixture, import.meta.url), "utf8");
  const moves = history.trim().split("|");
  if (plies !== undefined && (!Number.isInteger(plies) || plies < 0 || plies > moves.length)) {
    throw new RangeError(`Expected a prefix of 0 through ${moves.length} plies, received ${plies}`);
  }
  for (const coordinates of moves.slice(0, plies)) {
    const [from, to] = coordinates.split(">").map(square => square.split(",").map(Number));
    const result = await game.move(from, to);
    if (!result.ok) throw new Error(`Invalid replay at ply ${game.history.length + 1}: ${coordinates}, ${result.message}`);
  }
  return game;
}

export const replayJzdecMarch = plies => replayReportedMarch(reportedMarchFixtures["reported-jzdec"], plies);
export const replayFourStateRegisterMarch = (plies, store) => replayReportedMarch(reportedMarchFixtures["reported-four-state-clock"], plies, store);
