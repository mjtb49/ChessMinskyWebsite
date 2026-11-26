import { withBrowser } from "./check-browser-guis.js";

// Run inside Chromium so the tally includes preloads, dynamic imports and
// just those placement chunks the initial viewport or next action requires.
async function measure() {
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
  await waitFor(() => el("machine-select")?.value === "small-inc" && playable());
  record("Open Small INC");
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

await withBrowser(async ({ call, evaluate, open }) => {
  await call("Network.setCacheDisabled", { cacheDisabled: true });
  await open("");
  console.log((await call("Browser.getVersion")).product);
  console.table(await evaluate(`(${measure})()`));
}, { built: process.argv.includes("--built") });
