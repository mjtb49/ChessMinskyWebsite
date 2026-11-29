import {withBrowser} from "../web/check-browser-guis.js";

// Exercise the stock placement decoder, cryptographic checks and the live
// assembled-board confinement entry point inside Chromium.
async function measureSetup(id) {
  const json = async path => (await fetch(path)).json();
  const base = "./data/positions/"+id;
  const [{PositionStore},{SparseGame},{expandViewerTemplate},{marchConfinementViolation},catalog,manifest] = await Promise.all([
    import("./chess/position-store.js"), import("./chess/game.js"), import("./chess/template-rows.js"),
    import("./march/victory-march-confinement.js"), json("./data/viewer-templates.json"), json(base+"/manifest.json"),
  ]);
  const game = new SparseGame(new PositionStore(manifest,catalog.map(expandViewerTemplate),base));
  performance.setResourceTimingBufferSize(4096);
  performance.clearResourceTimings();
  const start = performance.now();
  let last=start, nextYield=start+12, longest=0, ticks=0;
  function tick() {
    const now=performance.now();
    longest=Math.max(longest,now-last);
    last=now;
  }
  const timer=setInterval(()=>{ ticks++; tick(); },8);
  try {
    const violation=await marchConfinementViolation(game,[],[],()=>true,{checkpoint:async()=>{
      if (performance.now() < nextYield) return;
      if (globalThis.scheduler?.yield) await scheduler.yield(); else await new Promise(resolve=>setTimeout(resolve,0));
      nextYield=performance.now()+12;
    }});
    tick();
    if (violation) throw new Error(JSON.stringify(violation));
    const chunks=performance.getEntriesByType("resource").filter(entry=>entry.name.includes("/data/positions/"+id+"/chunks/"));
    return {decisionSetupMs:Math.round(last-start), maxTimerGapMs:Math.round(longest), timerTicks:ticks,
      chunkRequests:chunks.length, chunkGzipBytes:chunks.reduce((sum,r)=>sum+r.encodedBodySize,0)};
  } finally { clearInterval(timer); }
}

await withBrowser(async ({call,open,evaluate})=>{
  await call("Network.setCacheDisabled",{cacheDisabled:true});
  await open("index.html");
  console.log((await call("Browser.getVersion")).product);
  for (const id of ["four-state-machine","universal","game-simulator"]) {
    console.log(id,await evaluate(`(${measureSetup})(${JSON.stringify(id)})`));
  }
},{built:process.argv.includes("--built")});
