import assert from "node:assert/strict";
import {readFile, writeFile} from "node:fs/promises";
import path from "node:path";
import {pathToFileURL} from "node:url";

// Bundle the fixed viewer dependencies and the common march code separately.
// Keep strategy, workers, reviews and editor lazy.
// Keep a single copy of each engine class, cache and registry even when a
// lazy module imports it later by its original URL.
const engineGroups = [
  ["chess/game", "chess/position-store", "chess/clock-pawn", "chess/king-squares", "chess/placement-codec", "chess/template-rows",
    "chess/board-geometry", "chess/sparse-lines", "chess/viewer-manifest"],
  ["chess/placement-runs", "chess/placement-digest"],
  ["playback/machine-line", "playback/machine-components", "playback/inc-line",
    "playback/instruction-lines", "playback/playback-outcome", "playback/abstract-machine",
    "playback/playback-controls", "playback/programmed-play", "strategy/black/terminal", "ui/guide-math"],
  ["strategy/white/exposed-squares", "analysis/components/release-invariants", "analysis/components/release-actor-tracking",
    "analysis/components/black-component-criteria", "strategy/white/white-guardian-exceptions"],
  ["analysis/components/black-deviation-regions", "analysis/components/black-interior-partition",
    "analysis/components/black-component-boundary"],
  // Keep the worker's capture catalogue independent of the full Black
  // opponent. Each group is loaded together by its respective consumers.
  ["review/components/capture-review", "review/components/external-review-guards",
    "review/components/refutation-author", "strategy/black/pawn-chain-review"],
  ["review/components/review-configurations", "playback/component-demo", "review/components/additional-review",
    "review/components/connector-review-context", "review/components/strategy-review",
    "review/components/through-route-review", "strategy/black/pawn-chain-ports"],
  ["review/components/review-navigation", "review/components/capture-preview", "review/components/review-campaign"],
  ["strategy/black/machine-strategy", "strategy/black/main-line-defense", "viewer/capture-overlay-cache"],
  ["strategy/white/white-strategy", "analysis/components/black-deviation-obligations",
    "strategy/white/static-capture-restrictions", "chess/nearest-ray-piece"],
  ["strategy/white/white-world-invariants", "strategy/white/white-exposure-cache",
    "strategy/white/white-mainline-continuation", "strategy/white/local-release-history"],
  ["strategy/white/white-continuation", "strategy/white/release-region-geometry"],
  ["strategy/release/jz-guardian-priority", "strategy/release/repeat-gate-clearance"],
  ["strategy/release/white-queen-release", "strategy/release/jz-dual-gate", "strategy/release/release-interior-targets",
    "strategy/release/release-position-map", "strategy/release/release-ray-index", "strategy/release/white-release-lookup",
    "strategy/release/white-release-lines"],
  ["strategy/release/white-queen-release-response", "strategy/release/release-planning-budget"],
  ["march/victory-march-assembly-index", "review/march/departures/march-assembly-index"],
  ["march/clock/victory-march-halt-clock", "march/clock/victory-march-clock-defense", "march/clock/victory-march-halt-finish"],
  ["march/victory-march", "march/victory-march-interiors", "march/victory-march-escort",
    "march/victory-march-history", "march/victory-march-confinement",
    "march/routes/victory-march-route", "march/routes/victory-march-exterior",
    "march/routes/victory-march-lock", "march/routes/transition-goals",
    "march/routes/victory-march-edge", "march/routes/victory-march-descent"],
];
const viewer = ["viewer/app", "viewer/move-history", "viewer/position-clipboard",
  "viewer/position-options", "ui/cburnett-pieces", "ui/board-camera-shortcuts", "ui/move-visuals"];

function relative(dir, file) {
  const name = path.relative(dir, file).split(path.sep).join("/");
  return name.startsWith(".") ? name : "./" + name;
}

// Use the shared bundle for named imports, including the named helpers
// read from lazy imports. This avoids a separate forwarding request just
// when a march starts. Keep each public module URL for external callers.
export function viewerImports(source) {
  const owner = new Map(engineGroups.flatMap(([entry,...names]) => names.map(name =>
    [path.join(source,name+".js"),path.join(source,entry+".js")])));
  const helpers = Array.from(owner.keys(), file=>path.basename(file));
  const plugin = {
    name:"viewer-named-imports",
    setup(builder) {
      builder.onResolve({filter:/.*/}, args=>{
        const mapped=owner.get(path.resolve(args.resolveDir,args.path));
        return {external:true,path:mapped?relative(args.resolveDir,mapped):args.path};
      });
    },
  };
  return async (build,options,name,contents)=>{
    if(/\b(?:import|export)\s*\*/.test(contents)||!helpers.some(file=>contents.includes(file)))return;
    const resolveDir=path.dirname(path.join(source,name));
    const result=await build({...options,bundle:true,write:false,plugins:[plugin],
      stdin:{contents,resolveDir,sourcefile:path.basename(name)}});
    return result.outputFiles[0].contents;
  };
}

export async function bundleViewer(build, options, source, output) {
  const file = name => path.join(source, name + ".js");
  const groups = [...engineGroups, viewer];
  const owner = new Map(engineGroups.flatMap(group => group.map(name => [file(name), file(group[0])])));
  for (const group of groups) {
    const entry = file(group[0]), dir = path.dirname(entry);
    const files = new Set(group.map(file));
    const links = {
      name: "viewer-imports",
      setup(builder) {
        builder.onResolve({filter: /^\./}, args => {
          const target = path.resolve(args.resolveDir, args.path);
          if (args.kind !== "dynamic-import" && files.has(target)) return {path:target};
          const url = owner.get(target) ?? target;
          return {path:relative(dir, url), external:true};
        });
      },
    };
    const forwarding = new Map(), bindings = new Map();
    const imports = [];
    for (const name of group) {
      const current = file(name), url = JSON.stringify(relative(dir, current));
      // A file-relative data or worker URL must not silently change its base.
      if (path.dirname(current) !== dir) assert.doesNotMatch(await readFile(current, "utf8"), /import\.meta/, name);
      if (group === viewer) continue;
      const module = await import(pathToFileURL(current));
      const exports = Object.keys(module);
      const unique = exports.filter(key => {
        if (bindings.has(key)) {
          assert.equal(module[key],bindings.get(key),"Conflicting bundle export " + key + " in " + name);
          return false;
        }
        bindings.set(key,module[key]);
        return true;
      });
      imports.push("export {" + unique.join(",") + "} from " + url);
      if (current !== entry) forwarding.set(name, "export{" + exports.join(",") + "}from" +
        JSON.stringify(relative(path.dirname(current), entry)) + ";\n");
    }
    const contents = group === viewer ? 'import "./app.js"' : imports.join(";\n");
    const result = await build({...options, bundle:true, write:false, plugins:[links],
      stdin:{contents, resolveDir:dir, sourcefile:"viewer-entry.js"}});
    await writeFile(path.join(output, group[0] + ".js"), result.outputFiles[0].contents);
    for (const [name, code] of forwarding) await writeFile(path.join(output, name + ".js"), code);
  }
}
