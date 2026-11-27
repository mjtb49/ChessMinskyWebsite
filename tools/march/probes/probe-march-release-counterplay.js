import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { expandExitSeeds } from "../../../src/review/march/departures/march-exit-seeds.js";
import { restoreReleasePrefix } from "../../../src/review/march/departures/march-first-exit-replay.js";
import { victoryMarchState } from "../../../src/march/victory-march-state.js";
import { WhiteStrategy } from "../../../src/strategy/white/white-strategy.js";
import { createCustomPosition } from "../../../src/viewer/custom-position.js";
import { physicalProbeFingerprint } from "../fixtures/march-physical-fingerprint.js";
import { releasePressure } from "../fixtures/release-pressure.js";
import { checkRoot } from "./probe-march-counterplay.js";

const root = new URL("../../../", import.meta.url);
const directory = new URL("audit-results/victory-march/counterplay/releases/", root);
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const options = {};
for (const arg of process.argv.slice(2)) {
  const match = /^--(cases|source|seed|policy|depth|width|tail)=(.+)$/.exec(arg);
  if (!match) throw Error("Use --cases=representative|middle|pockets|all, --source=template/path.txt, --seed=ID, --policy=capture|pawns|wait, --depth=N, --width=N|all or --tail=N.");
  options[match[1]] = match[2];
}
const mode = options.cases ?? "representative";
if (!["representative", "middle", "pockets", "all"].includes(mode)) throw Error("Unknown release case selection: " + mode);
function count(key, fallback, minimum) {
  const n = Number(options[key] ?? fallback);
  if (!Number.isSafeInteger(n) || n < minimum) throw Error("Invalid --" + key);
  return n;
}
const settings = { depth: count("depth", 1, 1), width: options.width === "all" ? Infinity : count("width", 1, 1),
  tail: count("tail", 2, 0), radius: options.policy?0:2, scope: "contact",
  ...(options.policy?{localOnly:true}:{}) };
if(options.policy && settings.width!==1)throw Error("A deterministic release policy selects one Black move per turn.");
const recordedSettings = { ...settings, width: options.width === "all" ? "all" : settings.width };
const bytes = await readFile(new URL("src/data/march-first-exit-seeds.json", root));
const seeds = expandExitSeeds(JSON.parse(bytes));
const inventory = seeds.cases.filter(row => (!options.source || row.source === options.source) && (!options.seed || row.id===options.seed));
if (!inventory.length) throw Error("No release seeds matched " + (options.seed??options.source));
const sources = new Set(inventory.map(row => row.source));
const groups = new Map();
for (const row of inventory) {
  const key = mode === "pockets" ? [row.source, row.scope].join("/") : row.source;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(row);
}
const rows = mode === "all" ? inventory : [...groups.values()].map(group =>
  group[mode === "representative" ? 0 : Math.floor(group.length / 2)]);
const pieces = JSON.parse(await readFile(new URL("src/data/builder-pieces.json", root)));
const runtime = await physicalProbeFingerprint(import.meta.url);
const header = { node: process.version, runtime, seedSha256: sha(bytes), mode, source: options.source ?? null,
  ...(options.policy?{policy:options.policy}:{}), ...(options.seed?{seed:options.seed}:{}),
  availableCases: inventory.length, availableComponents: sources.size, settings: recordedSettings };
await mkdir(directory, { recursive: true });
async function archive(record) {
  const body = JSON.stringify(record), digest = sha(body);
  await writeFile(new URL(digest + ".json", directory), body, {flag: "wx"}).catch(error => {
    if (error.code !== "EEXIST") throw error;
  });
  return digest;
}

const summary = [], counts = {}, built = new Map();
for (const row of rows) {
  const [board, marker, removed, dynamic] = seeds.starts[row.start];
  if (!built.has(board)) built.set(board, await createCustomPosition(seeds.positions[board], "release-escape", pieces));
  const game = await restoreReleasePrefix(built.get(board), {marker, removed, dynamic, prefix: row.prefix.map(i => seeds.plies[i])});
  const activation = await victoryMarchState(game);
  if (!activation?.part || activation.activations.length!==1 || activation.ply!==game.history.length-1 ||
      game.store.templates[activation.part[1]].source!==row.source ||
      activation.part[2]!==row.origin[0] || activation.part[3]!==row.origin[1]) {
    throw Error("Physical activation differs from the recorded component or ply for "+row.id);
  }
  const strategy = new WhiteStrategy(game.store);
  try {
    const choose=options.policy?releasePressure(row.id,options.policy):undefined;
    const result = await checkRoot(game, game.history, game.history.length, settings, strategy,choose);
    const witness = await archive({...header, id: row.id, component: row.source, pocket: row.scope, ...result});
    for (const [outcome, n] of Object.entries(result.outcomes)) counts[outcome] = (counts[outcome] ?? 0) + n;
    summary.push({id: row.id, component: row.source, pocket: row.scope, witness, outcomes: result.outcomes});
    if (mode === "representative" || summary.length % 25 === 0) console.log(summary.length, row.source, JSON.stringify(result.outcomes));
  } finally { strategy.dispose(); }
}
const finalRuntime = await physicalProbeFingerprint(import.meta.url);
const report = await archive({...header, finalRuntime, counts, cases: summary});
console.log(`${summary.length}/${inventory.length} release seeds. ${JSON.stringify(counts)}. Inventory SHA-256 ${report}.`);
if (runtime !== finalRuntime) throw Error("Source changed during the release campaign. Repeat this run.");
if (Object.keys(counts).some(k => !["Continuation bound","Bishop-lock pawn capture","White king capture"].includes(k))) process.exitCode = 1;
