import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir, readFile, rename, writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {currentMarchGames} from "../../../src/review/march/games/march-current-games.js";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";

const root = new URL("../../../", import.meta.url);
const text = data => JSON.stringify(data) + "\n";
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

// Reuse complete reference moves whenever possible, including Black waits
// found at different plies. A new move can usually borrow a reference move's
// role, reason and clock and store just the changed coordinates.
function moveEdits(reference, current) {
  const known = new Map(reference.map((m, i) => [JSON.stringify(m), i]));
  const shapes = reference.map(m => JSON.stringify(Object.keys(m)));
  return current.map(move => {
    const existing = known.get(JSON.stringify(move));
    if (existing !== undefined) return existing;
    const shape = JSON.stringify(Object.keys(move));
    let best = [null, move], size = JSON.stringify(best).length;
    for (let i = 0; i < reference.length; i++) {
      if (shapes[i] !== shape) continue;
      const fields = Object.fromEntries(Object.entries(move).filter(([k, v]) => !equal(v, reference[i][k])));
      const edit = [i, fields], length = JSON.stringify(edit).length;
      if (length < size) { best = edit; size = length; }
    }
    return best;
  });
}

export function makeMarchUpdate(reference, current) {
  assert.deepEqual(current.positions, reference.positions, "The reference must contain the exact machine definitions and main lines");
  assert.deepEqual(current.games.map(g => g.id), reference.games.map(g => g.id));
  const games = Object.create(null);
  for (const [i, game] of current.games.entries()) {
    const base = reference.games[i];
    let start = 0, end = 0;
    const common = Math.min(game.moves.length, base.moves.length);
    while (start < common && equal(game.moves[start], base.moves[start])) start++;
    while (end < common - start && equal(game.moves.at(-1-end), base.moves.at(-1-end))) end++;
    const summary = Object.fromEntries(Object.entries(game).filter(([k, v]) => k !== "moves" && !equal(v, base[k])));
    if (start === game.moves.length && start === base.moves.length && !Object.keys(summary).length) continue;
    const edits = moveEdits(base.moves, game.moves.slice(start, game.moves.length-end));
    const change = {start, end, edits};
    if (summary.activations && equal(summary.activations, base.activations.map((a, j) => ({...a, ply:summary.activations[j]?.ply})))) {
      change.activationPlies = summary.activations.map(a => a.ply);
      delete summary.activations;
    }
    if (Object.keys(summary).length) change.summary = summary;
    games[game.id] = change;
  }
  const update = {version:1, referenceSha256:sha256(text(reference)), fullSha256:sha256(text(current)), runtime:current.runtime, games};
  assert.equal(sha256(text(currentMarchGames(reference, update))), update.fullSha256, "Publication must reconstruct the exact full run");
  return update;
}

async function publish() {
  const path = new URL("src/data/march-current-games.json", root);
  const archive = new URL("audit-results/victory-march/", root);
  const reference = expandMarchGames(JSON.parse(await readFile(new URL("src/data/victory-march-games.json", root))));
  const current = JSON.parse(await readFile(new URL(".tmp/victory-march-games.json", root)));
  const update = makeMarchUpdate(reference, current);
  await mkdir(archive, {recursive:true});
  await writeFile(new URL(update.fullSha256 + ".json", archive), text(current));
  const previous = await readFile(path).catch(error => { if (error.code !== "ENOENT") throw error; });
  if (previous) {
    const old = JSON.parse(previous), previousRun = text(currentMarchGames(reference, old));
    assert.equal(sha256(previousRun), old.fullSha256);
    await writeFile(new URL(old.fullSha256 + ".json", archive), previousRun);
  }
  const temp = new URL(path.href + "." + process.pid + ".tmp");
  const bytes = text(update);
  await writeFile(temp, bytes);
  await rename(temp, path);
  console.log("Published", current.games.length, "games with", Object.keys(update.games).length, "updates in", Buffer.byteLength(bytes), "bytes.");
  console.log("Full physical record:", update.fullSha256);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await publish();
