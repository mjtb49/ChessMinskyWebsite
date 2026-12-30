import assert from "node:assert/strict";
import { copyFile, cp, lstat, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { expandPlacementRuns } from "../../src/chess/placement-codec.js";
import { PositionStore } from "../../src/chess/position-store.js";
import { expandPlacementColumns } from "../../src/chess/placement-columns.js";
import { packPlacements } from "../../src/chess/placement-runs.js";
import { expandViewerManifest } from "../../src/chess/viewer-manifest.js";
import { defaultViewerPosition } from "../../src/viewer/position-options.js";
import { packManifestTable, packViewerManifest, periodicRuns } from "./pack-viewer-manifest.js";
import {createPlacementIndex} from "./pack-ray-chunks.js";
import { bundledMachineUrl } from "../construction/node-machine-data.js";
import {packCaptureOverlay,reviewAssets} from "./review-assets.js";
import {publishExposures} from "./publish-exposures.js";
import {publishReleaseRegions} from "./publish-release-regions.js";
import {bundleViewer, viewerImports} from "./bundle-viewer.js";
import {paperFiles} from "./paper-files.js";
import {projectReleaseLines} from "../../src/strategy/release/white-release-lines.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const source = path.join(root, "src");
const output = path.join(root, "build");
const marker = ".minsky-pages-build";

export {packPlacements};

function placementColumns(runs, encode) {
  const table = packManifestTable(runs.map(row => row.slice(0, 4)), 4, encode);
  const strides = runs.flatMap((row, i) => row.length === 4 ? [] : [[i, ...row.slice(4)]]);
  const encoded = ["placement-columns/1", table];
  if (strides.length) encoded.push(packManifestTable(strides, 4, encode));
  return JSON.stringify(encoded);
}

// The first preview needs the state queen and the physical king checks.
// Use the same overlap and pipe margins as the viewer, with a fixed budget
// so a large custom position cannot pull its whole board into the manifest.
function openingKeys(manifest, templates) {
  const store=new PositionStore(manifest,templates,"",null,{reuseTemplateIndexes:true});
  const points=[manifest.markers.whiteQueenStart,...manifest.kings.black,...manifest.kings.white];
  return new Set(points.filter(Boolean).flatMap(([x,y])=>store.originChunkKeys({minX:x,maxX:x,minY:y,maxY:y})));
}

async function optimizePositions() {
  const catalog = JSON.parse(await readFile(path.join(output, "data/positions.json"), "utf8"));
  const first=defaultViewerPosition(catalog.positions);
  const templates=JSON.parse(await readFile(path.join(output,"data/viewer-templates.json"),"utf8"));
  let rawWire = 0, fastWire = 0, added = 0, count = 0, tuples = 0;
  let manifestWire = 0, compactWire = 0, compactCount = 0;
  for (const entry of catalog.positions) {
    const {id} = entry;
    const folder = path.join(output, "data/positions", id);
    const manifestPath = path.join(folder, "manifest.json");
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    const index = createPlacementIndex(manifest);
    const opening = index ? openingKeys(manifest,templates) : null;
    let budget = 8192;
    for (const [key,chunk] of Object.entries(manifest.chunks)) {
      const raw = await readFile(path.join(folder, chunk.file));
      const placements = JSON.parse(raw);
      const runs = packPlacements(placements);
      index?.add(key,placements,runs);
      const ordinaryBytes = gzipSync(raw).length;
      let packed = JSON.stringify(runs), packedBytes = gzipSync(packed).length;
      let columns = false;
      // Separate columns expose regular ID gaps and strides even when
      // adjacent tuples cannot share a run. Reuse the large-manifest codec.
      if (packedBytes >= 1536) {
        const body = placementColumns(runs);
        const bytes = gzipSync(body).length;
        if (packedBytes - bytes >= 256) {
          packed = body;
          packedBytes = bytes;
          columns = true;
        }
      }
      if (opening?.has(key) || (!index && Object.keys(manifest.chunks).length<=4)) {
        let inline = packed;
        // Reuse the manifest decoder for the opening board. Repetition
        // across the larger boards can also span several placement rows.
        if (runs.length>=32) {
          const candidate=placementColumns(runs,index?periodicRuns:undefined);
          if(gzipSync(candidate).length+candidate.length/100 < packedBytes+packed.length/100)inline=candidate;
        }
        const cost=gzipSync(inline).length;
        if(cost<=budget && inline.length<=100000) {
          const records=JSON.parse(inline);
          assert.deepEqual(records[0]==="placement-columns/1" ? expandPlacementColumns(records,chunk.components)
            : expandPlacementRuns(records,chunk.components), placements, chunk.file);
          (manifest.openingPlacements??={})[key]=records;
          budget-=cost;
        }
      }
      rawWire += ordinaryBytes;
      tuples += placements.length;
      // Small chunks keep their single original representation.
      if (ordinaryBytes - packedBytes < 256) {
        fastWire += ordinaryBytes;
        continue;
      }
      const records = JSON.parse(packed);
      assert.deepEqual(columns ? expandPlacementColumns(records, chunk.components) : expandPlacementRuns(records, chunk.components), placements, chunk.file);
      chunk.packedFile = chunk.file.replace(/\.json$/, columns ? ".columns.json" : ".runs.json");
      await writeFile(path.join(folder, chunk.packedFile), packed);
      count++;
      added += Buffer.byteLength(packed);
      fastWire += packedBytes;
    }
    if (index) {
      const {file,body} = index.finish();
      await writeFile(path.join(folder,file),body);
    }
    const ordinary = JSON.stringify(manifest);
    await writeFile(manifestPath, ordinary);
    const originalBytes = gzipSync(ordinary).length;
    if (originalBytes < 2048) continue;
    const compact = packViewerManifest(manifest);
    if (!compact) continue;
    const body = JSON.stringify(compact), bytes = gzipSync(body).length;
    // The decoder ships with the board. Cover the catalog filename.
    if (originalBytes-bytes < 256) continue;
    assert.deepEqual(expandViewerManifest(JSON.parse(body),id),manifest,id);
    const hash = createHash("sha256").update(body).digest("hex").slice(0,16);
    entry.viewerManifest = "manifest.viewer-"+hash+".json";
    if (index) entry.placementEncoding = manifest.placementEncoding;
    await writeFile(path.join(folder,entry.viewerManifest),body);
    manifestWire += originalBytes; compactWire += bytes; compactCount++;
  }
  await writeFile(path.join(output,"data/positions.json"),JSON.stringify(catalog));
  // Preload the opening board alongside the catalog and template data.
  const html=path.join(output,"index.html");
  const href="./data/positions/"+first.id+"/"+(first.viewerManifest??"manifest.json");
  const preload='<link rel="preload" as="fetch" crossorigin href="./data/positions.json" />';
  let page=await readFile(html,"utf8");
  assert.ok(page.includes(preload),"Missing viewer catalog preload");
  page=page.replace(preload,preload+" "+preload.replace("./data/positions.json",href));
  // The viewer uses external scripts and styles. Keep a separator for
  // inline elements and leave indentation alone in preformatted content.
  if(!/<(?:pre|textarea|style)\b|<script\b(?![^>]*\bsrc=)/i.test(page))
    page=page.replace(/\r?\n[ \t]*/g," ");
  await writeFile(html,page);
  console.log(`${compactCount} compact viewer manifests with gzip: ${manifestWire} → ${compactWire} bytes.`);
  console.log(`${tuples.toLocaleString("en-US")} placements, ${count} optimized chunks. ` +
    `All chunk bodies with gzip: ${rawWire} → ${fastWire} bytes. Packed alternatives add ${added} raw bytes.`);
}

async function checkFourStatePublication() {
  const [program, gallery] = await Promise.all([
    bundledMachineUrl("four_state_machine"),
    path.join(source, "data/march-four-interiors.json"),
  ].map(async file => JSON.parse(await readFile(file, "utf8"))));
  for (const [id, fiftyMoveRule] of [["four-state-machine", false], ["four-state-machine-fifty", true]]) {
    assert.deepEqual(gallery.positions[id]?.definition, {...program, fiftyMoveRule},
      "Rebuild the four-state review games for the current program before publishing " + id);
  }
  const digest = gallery.runtime.fullEvidenceSha256;
  assert.match(digest, /^[a-f0-9]{64}$/);
  for (const [name, field] of [
    ["march-four-seeds", "evidenceSha256"],
    ["march-bishop-defense", "fourStateEvidenceSha256"],
    ["march-crossing-rooks", "fourStateEvidenceSha256"],
    ["march-halt-clock", "fourStateEvidenceSha256"],
    ["four-state-capture-tests", "physicalEvidenceSha256"],
    ["four-state-guarded-capture-tests", "physicalEvidenceSha256"],
  ]) {
    const report = JSON.parse(await readFile(path.join(source, "data", name + ".json"), "utf8"));
    assert.equal(report[field], digest, name + " must use the current four-state games");
  }
}

// The overlay and programmed responder usually inspect only a few geometries.
// Keep the canonical bundle for imports and older clients, and publish each
// complete approval at a URL that changes when its author revises the review.
async function publishReviewIndex() {
  const folder = path.join(output, "data/reviews/by-geometry");
  const bundle = await readFile(path.join(output, "data/reviews/component-redesign-reviews.json"));
  await mkdir(folder, {recursive: true});
  for (const [filename, body] of reviewAssets(bundle)) await writeFile(path.join(folder, filename), body);
  const overlay=path.join(output,"data/reviews/capture-redesign-overlay.json");
  const raw=await readFile(overlay,"utf8");
  await writeFile(overlay,packCaptureOverlay(JSON.parse(raw)));
}

async function bundleReleaseWorker(bundle, file, options) {
  const workerDir = path.join(source, "strategy/white");
  const relativeImports = {
    name: "release-worker-imports",
    setup(builder) {
      // The separate worker has no playback engine. Publish just its local
      // successors and handoffs, generated by the same code as the viewer.
      builder.onLoad({filter: /[\\/]white-release-lines\.js$/}, () => {
        const entries=[...projectReleaseLines()], body=JSON.stringify(entries);
        assert.deepEqual(JSON.parse(body),entries);
        return {contents: `export function projectReleaseLines(){return new Map(${body})}`};
      });
      builder.onResolve({filter: /^\./}, args => {
        const resolved = path.resolve(args.resolveDir, args.path);
        if(args.kind!=="dynamic-import")return {path:resolved};
        // The worker has its own module graph. Include its static helpers in
        // the first request and keep optional imports at their published URLs.
        const specifier = path.relative(workerDir, resolved).split(path.sep).join("/");
        return {path: specifier.startsWith(".") ? specifier : "./" + specifier, external: true};
      });
    },
  };
  const {outputFiles} = await bundle({
    ...options, bundle: true, write: false, plugins: [relativeImports],
    stdin: {contents: await readFile(file, "utf8"), resolveDir: workerDir, sourcefile: path.basename(file)},
  });
  return outputFiles[0].contents;
}

async function build() {
  // Check the evidence before replacing the previously built site.
  const {build: bundle, transform} = await import("esbuild");
  await lstat(path.join(source, "index.html"));
  await checkFourStatePublication();
  const previous = await lstat(output).catch(error => {
    if (error.code !== "ENOENT") throw error;
  });
  if (previous) {
    if (!previous.isDirectory()) throw new Error("build/ must be a generated output directory");
    if (!(await readdir(output)).includes(marker)) {
      const entries = await readdir(output, { recursive: true, withFileTypes: true });
      if (entries.some(entry => !entry.isDirectory())) {
        throw new Error("build/ contains files from outside build:pages. Move them aside before building.");
      }
    }
    await rm(output, { recursive: true });
  }
  await mkdir(output);
  await writeFile(path.join(output, marker), "");
  await cp(source, output, { recursive: true });
  for (const [name, file] of paperFiles) {
    if (!(await lstat(file)).isFile()) throw new Error("Expected a paper file: " + name);
    const destination = path.join(output, name);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(file, destination);
  }
  const exposureAssets = await publishExposures(output);
  const releaseRegions = await publishReleaseRegions(output);
  const minify = {format: "esm", target: "es2022", minify: true, charset: "utf8", legalComments: "inline"};
  const redirect = viewerImports(source);
  // Preserve every module URL, including relative worker and data URLs.
  for (const name of await readdir(output, {recursive: true})) {
    const loader = path.extname(name).slice(1);
    if (loader !== "js" && loader !== "css") continue;
    const file = path.join(output, name);
    if (name === path.join("strategy", "white", "white-continuation-worker.js")) {
      await writeFile(file, await bundleReleaseWorker(bundle, file, minify));
      continue;
    }
    const contents = await readFile(file, "utf8");
    const options = {
      ...minify,
      ...(path.basename(name) === "white-exposure-worker.js" ? {define: {PUBLISHED_EXPOSURES: JSON.stringify(exposureAssets)}} : {}),
    };
    const linked = loader === "js" && await redirect(bundle,options,name,contents);
    const code = linked || (await transform(contents,{...options,sourcefile:name,loader})).code;
    await writeFile(file, code);
  }
  // The continuation bundle now includes the published region lookup.
  await bundleViewer(bundle, {...minify, define: {PUBLISHED_RELEASE_REGIONS: JSON.stringify(releaseRegions)}}, source, output);
  await copyFile(path.join(root, "THIRD_PARTY_NOTICES.md"), path.join(output, "THIRD_PARTY_NOTICES.md"));
  await optimizePositions();
  await publishReviewIndex();

  console.log("GitHub Pages artifact is ready in build/");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await build();
