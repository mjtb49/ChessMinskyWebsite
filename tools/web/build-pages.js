import assert from "node:assert/strict";
import { copyFile, cp, lstat, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { expandPlacementRuns } from "../../src/chess/placement-codec.js";
import { expandViewerManifest } from "../../src/chess/viewer-manifest.js";
import { packViewerManifest } from "./pack-viewer-manifest.js";
import { bundledMachineUrl } from "../construction/node-machine-data.js";
import {reviewAssets} from "./review-assets.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const source = path.join(root, "src");
const output = path.join(root, "build");
const marker = ".minsky-pages-build";

// Compress only adjacent tuples with the same template, consecutive IDs,
// and a constant coordinate stride. Singletons and pairs keep their old shape.
export function packPlacements(placements) {
  const result = [];
  let index = 0;
  while (index < placements.length) {
    const first = placements[index];
    const [id, template, x, y] = first;
    const next = placements[index + 1];
    let end = index + 1;
    if (next && next[0] === id + 1 && next[1] === template) {
      const dx = next[2] - x, dy = next[3] - y;
      end++;
      while (end < placements.length) {
        const candidate = placements[end], offset = end - index;
        if (candidate[0] !== id + offset || candidate[1] !== template ||
            candidate[2] !== x + offset * dx || candidate[3] !== y + offset * dy) break;
        end++;
      }
      if (end - index >= 3) {
        result.push([...first, end - index, dx, dy]);
        index = end;
        continue;
      }
    }
    result.push(first);
    index++;
  }
  return result;
}

async function optimizePositions() {
  const catalog = JSON.parse(await readFile(path.join(output, "data/positions.json"), "utf8"));
  let rawWire = 0, fastWire = 0, added = 0, count = 0, tuples = 0;
  let manifestWire = 0, compactWire = 0, compactCount = 0;
  for (const entry of catalog.positions) {
    const {id} = entry;
    const folder = path.join(output, "data/positions", id);
    const manifestPath = path.join(folder, "manifest.json");
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    for (const chunk of Object.values(manifest.chunks)) {
      const raw = await readFile(path.join(folder, chunk.file));
      const placements = JSON.parse(raw);
      const packed = JSON.stringify(packPlacements(placements));
      const ordinaryBytes = gzipSync(raw).length, packedBytes = gzipSync(packed).length;
      rawWire += ordinaryBytes;
      tuples += placements.length;
      // Small chunks keep their single original representation.
      if (ordinaryBytes - packedBytes < 256) {
        fastWire += ordinaryBytes;
        continue;
      }
      assert.deepEqual(expandPlacementRuns(JSON.parse(packed), chunk.components), placements, chunk.file);
      chunk.packedFile = chunk.file.replace(/\.json$/, ".runs.json");
      await writeFile(path.join(folder, chunk.packedFile), packed);
      count++;
      added += Buffer.byteLength(packed);
      fastWire += packedBytes;
    }
    const ordinary = JSON.stringify(manifest);
    await writeFile(manifestPath, ordinary);
    const originalBytes = gzipSync(ordinary).length;
    if (originalBytes < 4096) continue;
    const compact = packViewerManifest(manifest);
    if (!compact) continue;
    const body = JSON.stringify(compact), bytes = gzipSync(body).length;
    // Cover the lazily loaded decoder, its request and the catalog filename.
    if (originalBytes-bytes < 4096) continue;
    assert.deepEqual(expandViewerManifest(JSON.parse(body),id),manifest,id);
    const hash = createHash("sha256").update(body).digest("hex").slice(0,16);
    entry.viewerManifest = "manifest.viewer-"+hash+".json";
    await writeFile(path.join(folder,entry.viewerManifest),body);
    manifestWire += originalBytes; compactWire += bytes; compactCount++;
  }
  await writeFile(path.join(output,"data/positions.json"),JSON.stringify(catalog));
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
}

async function build() {
  // Check the evidence before replacing the previously built site.
  const {transform} = await import("esbuild");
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
  // Preserve every module URL, including relative worker and data URLs.
  for (const name of await readdir(output, {recursive: true})) {
    const loader = path.extname(name).slice(1);
    if (loader !== "js" && loader !== "css") continue;
    const file = path.join(output, name);
    const {code} = await transform(await readFile(file, "utf8"), {
      sourcefile: name, loader, format: "esm", target: "es2022",
      minify: true, charset: "utf8", legalComments: "inline",
    });
    await writeFile(file, code);
  }
  await copyFile(path.join(root, "THIRD_PARTY_NOTICES.md"), path.join(output, "THIRD_PARTY_NOTICES.md"));
  await optimizePositions();
  await publishReviewIndex();

  console.log("GitHub Pages artifact is ready in build/");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await build();
