import { withBrowser } from "./check-browser-guis.js";
import { readFile } from "node:fs/promises";

// Run inside Chromium so the tally includes preloads, dynamic imports and
// just those placement chunks the initial viewport or next action requires.
async function measure() {
  performance.setResourceTimingBufferSize(4000);
  const el = id => document.getElementById(id);
  async function waitFor(ready) {
    const deadline = performance.now() + 30000;
    while (!ready()) {
      if (performance.now() > deadline) throw new Error("Viewer measurement timed out");
      await new Promise(resolve => setTimeout(resolve, 30));
    }
    await new Promise(requestAnimationFrame);
  }
  function totals() {
    const entries = [...performance.getEntriesByType("navigation"), ...performance.getEntriesByType("resource")]
      .filter(entry => new URL(entry.name).origin === location.origin);
    return {
      requests: entries.length,
      raw: entries.reduce((sum, entry) => sum + entry.decodedBodySize, 0),
      gzip: entries.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
    };
  }
  const samples = {};
  let previous = { requests: 0, raw: 0, gzip: 0 };
  function record(stage) {
    const next = totals();
    samples[stage] = Object.fromEntries(Object.keys(next).map(key => [key, next[key] - previous[key]]));
    previous = next;
  }
  const playable = () => el("line-next") && !el("line-next").disabled && !el("next-move-message").disabled;
  await waitFor(() => el("machine-select")?.value === "four-state-machine-fifty" && playable());
  record("Open four-state with 50-move rule");
  el("line-next").click();
  await waitFor(() => el("move-count").textContent === "1" && playable());
  record("First move");
  el("strategy-overlay").click();
  await waitFor(() => el("strategy-status").textContent.includes("approved capture squares")
    && !el("strategy-status").textContent.includes("checking component"));
  record("Open reviewed captures");
  el("strategy-overlay").click();
  el("machine-select").value = "four-state-machine";
  el("machine-select").dispatchEvent(new Event("change"));
  await waitFor(() => el("piece-count").textContent.replace(/\D/g, "") === "214180" && playable());
  el("line-next").click();
  await waitFor(() => el("move-count").textContent === "1" && playable());
  record("Switch to four-state and play");
  return samples;
}

async function switchAndPlay({id,pieceCount,viewerManifest}) {
  const el = key => document.getElementById(key);
  const next = el("line-next");
  function actionButton() {
    if (!el("white-input-controls").hidden && !el("white-submit-input").disabled) return el("white-submit-input");
    if (!el("line-input-controls").hidden && !el("line-submit-input").disabled) return el("line-submit-input");
    return !next.disabled && !el("next-move-message").disabled ? next : null;
  }
  async function ready(ply) {
    const deadline = performance.now()+45000;
    while (el("piece-count").textContent.replace(/\D/g,"") !== String(pieceCount)
      || el("move-count").textContent !== String(ply) || !actionButton()) {
      if (performance.now()>deadline) throw new Error(id+" never became playable at ply "+ply);
      await new Promise(requestAnimationFrame);
    }
  }
  const picker = el("machine-select");
  if (el("animate-moves").checked) el("animate-moves").click();
  function transferred() {
    return performance.getEntriesByType("resource")
      .filter(entry => new URL(entry.name).origin === location.origin)
      .reduce((sum,entry) => sum + entry.encodedBodySize,0);
  }
  const initialGzip = transferred();
  const start=performance.now();
  picker.value=id;
  picker.dispatchEvent(new Event("change"));
  await ready(0);
  const firstPreview=performance.now();
  const previewGzip=transferred();
  actionButton().click();
  await ready(1);
  const moveAndReplyMs=Math.round(performance.now()-firstPreview);
  const folder=new URL("./data/positions/"+id+"/",location.href);
  const expected=new URL(viewerManifest??"manifest.json",folder).href;
  const canonical=new URL("manifest.json",folder).href;
  const manifests=performance.getEntriesByType("resource").filter(entry=>entry.startTime>=start
    && (entry.name===expected||entry.name===canonical));
  if(manifests.length!==1||manifests[0].name!==expected)throw Error("Unexpected manifest transfer for "+id);
  return {openMs:Math.round(firstPreview-start),moveAndReplyMs,openGzip:previewGzip-initialGzip,
    moveAndReplyGzip:transferred()-previewGzip,manifestGzip:manifests[0].encodedBodySize};
}

// Measure just the cold portion of a register response which retrieves the
// original classification. Current occupants and capture safety are separate.
async function coldExposures() {
  const [{WhiteExposureCache}, {expandViewerTemplate}, packed] = await Promise.all([
    import("./strategy/white/white-exposure-cache.js"), import("./chess/template-rows.js"),
    fetch("./data/viewer-templates.json").then(response => response.json()),
  ]);
  const results = {};
  for (const source of ["state_caps/jzdec_state_bottom.txt", "state_blocks/black_input_gate.txt",
    "state_blocks/jz.txt", "misc/pipe_r_leak.txt"]) {
    const template = expandViewerTemplate(packed.find(entry => entry.source === source));
    const cache = new WhiteExposureCache();
    try {
      const start = performance.now();
      const original = await cache.get(template, () => true);
      results[source] = {elapsedMs: Math.round(performance.now() - start), squares: original.defenses.size};
    } finally {
      cache.dispose();
    }
  }
  return results;
}

await withBrowser(async ({ call, evaluate, open }) => {
  await call("Network.setCacheDisabled", { cacheDisabled: true });
  await open("");
  console.log((await call("Browser.getVersion")).product);
  console.table(await evaluate(`(${measure})()`));
  if (process.argv.includes("--all-presets")) {
    const folder=process.argv.includes("--built")?"build":"src";
    const {positions} = JSON.parse(await readFile(new URL("../../"+folder+"/data/positions.json", import.meta.url)));
    const times = {};
    for (const position of positions) times[position.id] = await evaluate(`(${switchAndPlay})(${JSON.stringify(position)})`);
    console.table(times);
  }
  if (process.argv.includes("--exposures")) console.table(await evaluate(`(${coldExposures})()`));
}, { built: process.argv.includes("--built") });
