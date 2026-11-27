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

function changedMoves(base, current) {
  let start = 0, end = 0;
  const common = Math.min(current.length, base.length);
  while (start < common && equal(current[start], base[start])) start++;
  while (end < common - start && equal(current.at(-1-end), base.at(-1-end))) end++;
  return {start, end, edits:moveEdits(base, current.slice(start, current.length-end))};
}

export function makeMarchUpdate(reference, current, {shareSiblingMoves = false} = {}) {
  assert.deepEqual(current.positions, reference.positions, "The reference must contain the exact machine definitions and main lines");
  assert.deepEqual(current.games.map(g => g.id), reference.games.map(g => g.id));
  const games = Object.create(null);
  for (const [i, game] of current.games.entries()) {
    const base = reference.games[i];
    const summary = Object.fromEntries(Object.entries(game).filter(([k, v]) => k !== "moves" && !equal(v, base[k])));
    let change = changedMoves(base.moves, game.moves);
    if (change.start === game.moves.length && change.start === base.moves.length && !Object.keys(summary).length) continue;
    // Offer/capture pairs on one construction often rejoin the same physical suffix.
    if (shareSiblingMoves) {
      for (let j = 0; j < i; j++) {
        const sibling = current.games[j];
        if (sibling.position !== game.position) continue;
        const candidate = {moveSource:j, ...changedMoves(sibling.moves, game.moves)};
        if (JSON.stringify(candidate).length < JSON.stringify(change).length) change = candidate;
      }
    }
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

export async function publishMarchUpdate(path, archive, reference, current, options) {
  const update = makeMarchUpdate(reference, current, options);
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

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const reference = expandMarchGames(JSON.parse(await readFile(new URL("src/data/victory-march-games.json", root))));
  const current = JSON.parse(await readFile(new URL(".tmp/victory-march-games.json", root)));
  await publishMarchUpdate(new URL("src/data/march-current-games.json", root), new URL("audit-results/victory-march/", root), reference, current);
}
