import { readFile } from "node:fs/promises";
import { SparseGame } from "../../src/chess/game.js";
import { PositionStore } from "../../src/chess/position-store.js";

const data = new URL("../../src/data/", import.meta.url);
const position = new URL("positions/small-dec/", data);
const json = async url => JSON.parse(await readFile(url, "utf8"));

export async function replayJzdecMarch(plies) {
  const [manifest, { templates }, history] = await Promise.all([
    json(new URL("manifest.json", position)),
    json(new URL("templates.json", data)),
    readFile(new URL("../fixtures/jzdec-bottom-cap-march.txt", import.meta.url), "utf8"),
  ]);
  const chunks = await Promise.all(Object.entries(manifest.chunks).map(async ([id, chunk]) =>
    [id, await json(new URL(chunk.file, position))]));
  const game = new SparseGame(new PositionStore(manifest, templates, "", Object.fromEntries(chunks)));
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
