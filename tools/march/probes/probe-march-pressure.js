import {createHash} from "node:crypto";
import {mkdir, writeFile} from "node:fs/promises";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {marchTravellingSquares} from "../../../src/march/routes/victory-march-route.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {localCandidates, registerCandidates, selectCandidates} from "../fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {checkRoot, loadGames, replayGame} from "./probe-march-counterplay.js";

const roots = {
  "reported-four-state-clock": [65, 153, 227], "reported-jzdec": [57, 109, 165],
  "unclocked-entrance": [67], "kingless-entrance": [99], "number-9-register": [213],
  "collatz-13-exterior": [31], "collatz-20-jz-entry": [135], "nice-5-roof": [51],
  "two-halts-left": [111], "two-halts-right": [111], "clock-gate": [115], "critical-crossing": [51],
};
const shortTails = new Set(["reported-four-state-clock", "reported-jzdec", "unclocked-entrance", "kingless-entrance"]);
const profiles = ["raid", "chamber", "mixed"];
const distance = (a,b) => Math.max(Math.abs(a[0]-b[0]), Math.abs(a[1]-b[1]));

function tieBreak(parts) {
  let hash = 2166136261;
  for (const ch of parts.join("/")) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  return hash >>> 0;
}

function pressurePolicy(store, id, start, profile) {
  const components = new Map(), corridors = new Map();
  for (const [i,x,y] of store.manifest.overview.components) {
    const template = store.templates[i], name = template.source;
    if (!/^(state_caps|state_blocks|transitions)\//.test(name) ||
        /diagonal_pipe|transition_horizontal|wall|diagonal_turn|diagonal_merger/.test(name)) continue;
    if (!components.has(name)) {
      components.set(name, []);
      corridors.set(name, deviationRegions(template).corridors);
    }
    components.get(name).push([null,i,x,y]);
  }
  return async (game, reference, settings, leg, wait, trace, remaining) => {
    const last = game.history.at(-1), turn = settings.depth - remaining;
    const recent = trace.filter(m => m.placement).slice(-2), previous = recent.at(-1);
    const candidates = [];
    // The nearest, farthest and a reproducibly chosen third copy give Black
    // access to distant pockets even when White is marching elsewhere.
    for (const [name, placements] of components) {
      const dist = p => distance(p.slice(2), last.to);
      const ranked = [...placements].sort((a,b) => dist(b)-dist(a));
      const slot = tieBreak([id,start,profile,turn,name]) % ranked.length;
      const samples = new Set([ranked[0], ranked.at(-1), ranked[slot]]);
      if (previous) for (const p of placements)
        if (p[2] === previous.placement[0] && p[3] === previous.placement[1]) samples.add(p);
      candidates.push(...await localCandidates(game,samples));
    }
    if (profile === "mixed") {
      const travellers = marchTravellingSquares(game,await victoryMarchState(game));
      candidates.push(...await registerCandidates(game,[last.from,last.to],settings.radius,leg,travellers));
    }
    if (wait?.from) candidates.push({...wait, family:"wait", piece:await game.pieceAt(...wait.from)});
    const {eligible} = selectCandidates(candidates,Infinity,last);
    function priority(m) {
      let score = 0;
      if (profile === "mixed" && turn % 2 === 0 && m.families.includes("register")) score += 400;
      if (m.component) {
        if (distance(m.to,last.to)>100) score += 85;
        if (profile === "chamber" && /halt_state_top|fifty_move_rule|bishop_lock/.test(m.component)) score += 185;
        if (profile === "raid" && turn % 3 === 1 && previous?.to.join() === m.from.join()) score += 140;
        if (turn % 3 !== 1 && recent.every(p => p.placement.join() !== m.placement.join())) score += 50;
        if (corridors.get(m.component).has([m.to[0]-m.placement[0], m.to[1]-m.placement[1]].join())) score += 200;
      }
      if (m.captured === "kingsW") score += 900;
      else if (m.captured === "queensW") score += 230;
      else if (m.captured) score += 100;
      if (m.interposition) score += 40;
      if (m.offeredTo?.length) score += 32;
      if (m.families.length === 1 && m.families[0] === "wait") score -= 200;
      return score + tieBreak([profile,start,turn,m.from,m.to])/2**32;
    }
    const ranked = eligible.map(move => ({move, score:priority(move)})).sort((a,b) => b.score-a.score);
    return {eligible, selected:ranked.slice(0,1).map(item => item.move)};
  };
}

const ids = process.argv.length>2 ? process.argv.slice(2) : Object.keys(roots);
if (ids.some(id => !Object.hasOwn(roots,id))) throw Error("Unknown pressure-probe game");
const {library,inputs} = await loadGames();
const runtime = await physicalProbeFingerprint(import.meta.url);
const dir = new URL("../../../audit-results/victory-march/pressure/"+runtime+"/",import.meta.url);
await mkdir(dir,{recursive:true});
for (const id of ids) {
  const {game,moves,seedSha256} = await replayGame(id,library), strategy = new WhiteStrategy(game.store);
  try {
    for (const start of roots[id]) for (const profile of profiles) {
      const settings = {depth:12, tail:shortTails.has(id)?200:230, radius:4, width:1};
      const report = await checkRoot(game,moves,start,settings,strategy,pressurePolicy(game.store,id,start,profile));
      const bytes = JSON.stringify({id,start,profile,settings,inputs,seedSha256,runtime,node:process.version,report});
      const digest = createHash("sha256").update(bytes).digest("hex");
      await writeFile(new URL([id,start,profile,digest].join("-")+".json",dir),bytes,{flag:"wx"})
        .catch(error => { if (error.code !== "EEXIST") throw error; });
      console.log(id,start,profile,JSON.stringify(report.outcomes),digest);
      if (report.leaves.some(l => !["White king capture","Bishop-lock pawn capture"].includes(l.outcome))) process.exitCode = 1;
    }
  } finally { strategy.dispose(); }
}
if (await physicalProbeFingerprint(import.meta.url) !== runtime) throw Error("Strategy or probe changed during this run.");
