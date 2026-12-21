// Play alternative state-queen landings from recorded machine positions. Ray
// endpoints include the nearest enemy on every line, even on a very long ray.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {SparseGame} from "../../src/chess/game.js";
import {findWhiteKingCapture} from "../../src/chess/king-squares.js";
import {PositionStore} from "../../src/chess/position-store.js";
import {machineSnapshot} from "../../src/playback/abstract-machine.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {MachineStrategy, ReviewedBlackOpponent} from "../../src/strategy/black/machine-strategy.js";
import {physicalProbeFingerprint} from "../march/fixtures/march-physical-fingerprint.js";

const data = new URL("../../src/data/", import.meta.url);
const read = async url => JSON.parse(await readFile(url));
const digest = value => createHash("sha256").update(value).digest("hex");
const args = process.argv.slice(2);
const ids = args.filter(arg=>!arg.startsWith("--"));
assert.ok(ids.length, "Pass one or more preset directory names");
const option=name=>args.find(arg=>arg.startsWith("--"+name+"="))?.split("=")[1];
const prefixes = option("plies")?.split(",").map(Number) ?? [4,14,32,54,80,108,146,180];
assert.ok(prefixes.length && prefixes.every((n,i)=>Number.isSafeInteger(n) && n>=0 && n%2===0 && (!i || n>prefixes[i-1])),
  "Use increasing, even White-to-move plies.");
const [value,squareOffset]=option("input")?.split(",")??["7","17"];
assert.ok(/^\d+$/.test(value) && /^\d+$/.test(squareOffset),"Use --input=value,offset");
const input = {value,squareOffset:Number(squareOffset)};
const radius = Number(option("ray-radius") ?? 0);
const lockHistory=args.includes("--lock-history");
assert.ok(Number.isSafeInteger(radius) && radius>=0,"Use a nonnegative integer for --ray-radius.");
const templates = await read(new URL("templates.json", data));
const approvals = await readFile(new URL("reviews/component-redesign-reviews.json", data), "utf8");
const runtime = await physicalProbeFingerprint(import.meta.url);
const directory = new URL("../../audit-results/white-queen-departures/", import.meta.url);
await mkdir(directory, {recursive:true});
const describe = ({from, to, piece, captured}) => ({from, to, piece, captured:captured ?? null});

async function departures(game, from) {
  const landings = [];
  for (const ray of await game.slidingRayLimits(from, "queensW")) {
    const distances = new Set([1, 3, 8, 21, ray.distance - 1, ray.distance]);
    for(let n=1;n<=Math.min(radius,ray.distance);n++) distances.add(n);
    for (const n of distances) {
      if (!Number.isSafeInteger(n) || n < 1 || n > ray.distance) continue;
      const to = [from[0] + n * ray.dx, from[1] + n * ray.dy];
      landings.push({from, to});
    }
  }
  return landings;
}

async function blackReply(game, line, opponent) {
  const branch = {white:describe(game.history.at(-1))};
  if (!game.outcome) {
    let reply = await opponent.propose(game, line);
    if (reply.blackInput) {
      branch.input = input;
      reply = await opponent.resolveInput(game, reply, input);
    }
    branch.reason = reply.reason;
    if (reply.ok) {
      const played = await opponent.play(game, reply);
      assert.ok(played.ok, played.message);
      branch.black = describe(game.history.at(-1));
      const win = await findWhiteKingCapture(game);
      if (win) branch.whiteWin = describe(win);
    } else branch.stop = reply.input ? "input" : "manual";
  }
  if (game.outcome) branch.outcome = game.outcome;
  return branch;
}

for (const id of ids) {
  const preset = new URL("positions/" + id + "/", data);
  const manifest = await read(new URL("manifest.json", preset));
  const chunks = Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async ([key, chunk]) =>
    [key, await read(new URL(chunk.file, preset))])));
  const store = new PositionStore(manifest, templates.templates, "", chunks);
  const game = new SparseGame(store);
  const line = await MachinePlayback.attach(game, {requireWhiteInput:true,lockHistory});
  const strategy = new MachineStrategy(store, approvals);
  const branches = [], roots = [], prefix = [];
  for (let ply = 0; ply <= prefixes.at(-1) && !game.outcome && !line.complete; ply++) {
    if (line.needsWhiteInput) assert.ok(line.confirmWhiteInput(2).ok);
    if (prefixes.includes(ply)) {
      const queen = machineSnapshot(manifest, game.history).positions[0];
      const options = await departures(game, queen);
      const root = {ply, queen, candidates:options.length, recorded:0};
      roots.push(root);
      for (const {from, to} of options) {
        const before = game.snapshot();
        const departure = await game.move(from, to);
        assert.ok(departure.ok, departure.message);
        await line.prepare();
        if (!line.paused) root.recorded++;
        else {
          const opponent = new ReviewedBlackOpponent(strategy);
          const branch = {ply, ...await blackReply(game, line, opponent), continuations:[]};
          if (branch.black && !game.outcome && branch.black.captured !== "queensW") {
            const length = game.history.length, afterReply = game.snapshot();
            for (const move of await departures(game, to)) {
              const next = await game.move(move.from, move.to);
              assert.ok(next.ok, next.message);
              branch.continuations.push(await blackReply(game, line, opponent));
              while (game.history.length > length) assert.ok(game.undo());
              assert.deepEqual(game.snapshot(), afterReply);
            }
          }
          branches.push(branch);
        }
        while (game.history.length > ply) assert.ok(game.undo());
        await line.prepare();
        if (line.needsWhiteInput) assert.ok(line.confirmWhiteInput(2).ok);
        assert.deepEqual(game.snapshot(), before);
      }
    }
    if (ply === prefixes.at(-1)) break;
    const next = await line.next(null, line.needsInput ? input : null);
    assert.ok(next.ok, next.message);
    prefix.push(describe(game.history.at(-1)));
  }
  assert.equal(await physicalProbeFingerprint(import.meta.url), runtime, "Source changed during probe");
  const evidence = JSON.stringify({id, node:process.version, runtime, approvals:digest(approvals),input,
    prefixes, ...(radius && {radius}), ...(lockHistory&&{lockHistory}), prefix, roots, branches});
  const hash = digest(evidence);
  await writeFile(new URL(hash + ".json", directory), evidence);
  const counts = {};
  for (const branch of branches.flatMap(row => [row, ...row.continuations])) {
    const kind = branch.whiteWin ? "winning White reply" : branch.stop ?? branch.outcome?.reason ?? "replied";
    counts[kind] = (counts[kind] ?? 0) + 1;
  }
  console.log(id, roots.length, branches.length, JSON.stringify(counts), hash);
}
