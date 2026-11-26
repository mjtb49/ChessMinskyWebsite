import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {PositionStore} from "../../../src/chess/position-store.js";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {currentMarchGames} from "../../../src/review/march/games/march-current-games.js";
import {readMarchReplay} from "../../../src/review/march/march-physical-replay.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {makeMarchUpdate} from "../../../tools/march/evidence/publish-standard-games.js";

const json = async name => JSON.parse(await readFile(new URL("../../../src/data/" + name + ".json", import.meta.url)));
const digest = value => createHash("sha256").update(JSON.stringify(value) + "\n").digest("hex");

test("the standard reviewer reconstructs the published run and physically replays its changed games", async () => {
  const [packed, update, pieces] = await Promise.all(["victory-march-games", "march-current-games", "builder-pieces"].map(json));
  const reference = expandMarchGames(packed), current = currentMarchGames(reference, update);
  assert.equal(digest(reference), update.referenceSha256);
  assert.equal(digest(current), update.fullSha256);
  assert.deepEqual(JSON.parse(JSON.stringify(makeMarchUpdate(reference, current))), update);
  assert.equal(current.games.length, 30);
  assert.equal(current.games.filter(g => g.outcome === "White captured the king").length, 28);
  assert.equal(current.games.filter(g => g.outcome === "Bishop-lock pawn captured").length, 2);
  const stores = new Map();
  for (const id of Object.keys(update.games)) {
    const game = current.games.find(g => g.id === id), position = current.positions[game.position];
    if (!stores.has(game.position)) {
      const built = await createCustomPosition(position.definition, "victory-march-probe", pieces);
      stores.set(game.position, new PositionStore(built.manifest, built.templates, "", built.chunks));
    }
    const replay = await readMarchReplay(stores.get(game.position), current, game);
    assert.equal(replay.moves.length, game.prefix + game.moves.length);
    assert.equal(replay.moves.at(-1).captured, game.milestone ? "pawnsB" : "kingsB");
  }
});
