import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { loadPieceLibrary } from "../../tools/construction/build-chess-machines.js";
import { templateCatalog } from "../../src/construction/web-position.js";
import { expandViewerTemplate } from "../../src/chess/template-rows.js";
import { packViewerTemplate } from "../../tools/catalog/pack-viewer-templates.js";
import { PositionStore } from "../../src/chess/position-store.js";

const root = new URL("../../src/data/", import.meta.url);
const templates = JSON.parse(await readFile(new URL("templates.json", root))).templates;
const catalog = JSON.parse(await readFile(new URL("positions.json", root))).positions;

test("compact ranks preserve signed files, rank gaps and authored order, including older catalogs", () => {
  const template = {source: "example", pieces: [[-2, 3, "queensW"], [2, 3, "pawnsB"], [-2, 2, "queensW"],
    [2, 2, "pawnsB"], [3, -1, "kingsB"], [0, -1, "rooksW"]]};
  const packed = packViewerTemplate(template);
  assert.deepEqual(packed.bands, [[3, "Q3.p/"], [-1, "5.k"], [-1, "2.R"]]);
  assert.deepEqual(expandViewerTemplate(packed), template);
  const legacy = {source: "example", rows: [[-2, 3, "Q3.p"], [-2, 2, "Q3.p"], [3, -1, "k"], [0, -1, "R"]]};
  assert.deepEqual(expandViewerTemplate(legacy), template);
});

test("constructing a viewer store leaves unqueried templates packed", () => {
  const make = source => expandViewerTemplate({source, bands: [[4, "Q2.p"]]});
  const used = make("active"), unused = make("outside");
  new PositionStore({chunks: {}}, [used, unused], ".");
  assert.equal(typeof Object.getOwnPropertyDescriptor(used, "pieces").get, "function");
  assert.equal(used.pieceMap.get("3,4"), "pawnsB");
  assert.equal(used.pieceMap, used.pieceMap);
  assert.equal(typeof Object.getOwnPropertyDescriptor(unused, "pieces").get, "function");
});

test("switching presets reuses shared template indexes and mutable callers rebuild them", () => {
  const manifest = {chunks: {}};
  const shared = expandViewerTemplate({source: "shared", bands: [[4, "Q2.p"]]});
  const options = {reuseTemplateIndexes: true};
  new PositionStore(manifest, [shared], ".", null, options);
  const sharedIndex = shared.pieceMap;
  new PositionStore(manifest, [shared], ".", null, options);
  assert.equal(shared.pieceMap, sharedIndex);

  const mutable = {source: "editable", pieces: [[0, 0, "queensW"]]};
  new PositionStore(manifest, [mutable], ".");
  assert.equal(mutable.pieceMap.get("0,0"), "queensW");
  mutable.pieces[0][2] = "pawnsW";
  new PositionStore(manifest, [mutable], ".");
  assert.equal(mutable.pieceMap.get("0,0"), "pawnsW");
});

test("bundled templates and browser construction pieces match the source components", async () => {
  assert.deepEqual(templates, templateCatalog(await loadPieceLibrary()).data,
    "Run npm run web:data after changing component geometry or flags");
  const packed = JSON.parse(await readFile(new URL("viewer-templates.json", root)));
  assert.deepEqual(packed, templates.map(packViewerTemplate));
  assert.deepEqual(packed.map(expandViewerTemplate), templates, "Every coordinate, identity and authored ordering survives transfer");
  const pieces = JSON.parse(await readFile(new URL("builder-pieces.json", root)));
  const sources = [...new Set(templates.map((template) => template.source))];
  assert.deepEqual(Object.keys(pieces).sort(), [...sources].sort());
  for (const source of sources) {
    const canonical = JSON.parse(await readFile(new URL(`../../data/components/${source}`, import.meta.url)));
    assert.deepEqual(pieces[source], canonical, `${source}: browser builder uses stale components`);
  }
});

function rayContains(ray, [x, y]) {
  const dx = x - ray[0];
  const dy = y - ray[1];
  const distance = Math.max(Math.abs(dx), Math.abs(dy));
  return distance >= 0 && (ray[4] < 0 || distance <= ray[4])
    && dx === distance * ray[2] && dy === distance * ray[3];
}

for (const { id } of catalog) {
  test(`${id} web metadata preserves centered semantic geometry`, async () => {
    const manifest = JSON.parse(await readFile(new URL(`positions/${id}/manifest.json`, root)));
    const entry = catalog.find((position) => position.id === id);
    assert.equal(entry.pieceCount, manifest.pieceCount);
    assert.deepEqual(entry.bounds, manifest.bounds);
    assert.equal(manifest.version, 3);
    assert.equal(manifest.registerCount, 3);
    assert.ok(Number.isInteger(manifest.startState));
    assert.equal(manifest.stateEntries.length, manifest.states.length);
    assert.deepEqual(new Set(manifest.stateEntries.map((entry) => entry[0])).size, manifest.states.length);
    assert.ok(manifest.stateEntries.every((entry) => entry.length === 5
      && entry.slice(1).every(Number.isInteger) && entry[1] < entry[2] && entry[3] < entry[4]));
    assert.equal(manifest.markers.registerQueens.length, 3);
    assert.ok(manifest.markers.registerQueens.every((queen, index) =>
      rayContains(manifest.registerRays.R[manifest.registerCount - 1 - index], queen)));
    assert.ok(manifest.markers.registerSquaresByRegister.every((squares, index) =>
      squares.every((square) => rayContains(manifest.registerRays.R[manifest.registerCount - 1 - index], square))));
    assert.equal(manifest.registerRays.C.length, manifest.registerRays.R.length);
    assert.ok(manifest.registerRays.C.every((ray, index) =>
      ray[2] === manifest.registerRays.R[index][2] && ray[3] === manifest.registerRays.R[index][3]));
    assert.ok(manifest.states.length > 0);
    const leftToRight = [...manifest.states].sort((a, b) => a[2] - b[2]);
    assert.deepEqual(leftToRight.map((state) => state[1]), leftToRight.map((_, index) => index + 1));
    assert.ok(manifest.lines.filter((line) => line[8] === "pipe").every((line) => Number.isInteger(line[9])));
    assert.ok(manifest.lines.filter((line) => line[8] === "transition")
      .every((line) => line[10]?.length && line[10].every(([from, to]) => Number.isInteger(from) && Number.isInteger(to))));
    assert.ok([...(manifest.registerRays.JA ?? []), ...(manifest.registerRays.JB ?? [])]
      .every((ray) => Number.isInteger(ray[5])));
    assert.ok((manifest.markers.inputSquares ?? []).every((square) =>
      (manifest.registerRays.S ?? []).some((ray) => rayContains(ray, square))));
    assert.ok(manifest.overview.components.some(([template]) => templates[template].leakKind === "leak"));
    assert.ok(manifest.states.every((state) => Array.isArray(state[6])));
    assert.ok(manifest.overview.components.every((component) =>
      component[3]?.length || /Wall/i.test(templates[component[0]].source)));
    const stateComponents = manifest.overview.components.filter(([template]) =>
      /state_(top|middle|bottom)|state_blocks\/|transitions\/(fifty_move_rule|transition_entrance|transition_exit)/
        .test(templates[template].source));
    assert.ok(stateComponents.length > 0);
    assert.ok(stateComponents.every((component) => component[3]?.length));
    const routedComponents = manifest.overview.components.filter(([template]) =>
      /diagonal_(turn|merger)/.test(templates[template].source));
    assert.ok(routedComponents.length > 0);
    assert.ok(routedComponents.every((component) => component[3]?.length && component[4]?.length));
    for (const component of routedComponents) {
      assert.equal(component[4].length, 1, "junction labels contain only their direct connection");
      assert.deepEqual(new Set(component[3]), new Set(component[4][0]));
      const [from, to] = component[4][0];
      const instruction = manifest.states.find((state) => state[0] === from)[6];
      assert.ok(instruction.some((argument) => Array.isArray(argument) && argument[0] === to));
    }
    const leakyCrossings = manifest.overview.components.filter(([template]) => templates[template].leakKind === "leak");
    assert.ok(leakyCrossings.every((component) => component[3]?.length && component[5]?.length));
  });

  test(`${id} chunks match their manifest and current template counts`, async () => {
    const base = new URL(`positions/${id}/`, root);
    const manifest = JSON.parse(await readFile(new URL("manifest.json", base)));
    const markerPieces = [
      [manifest.markers.whiteQueenStart, "queensW"],
      ...manifest.markers.registerQueens.map((point) => [point, "queensB"]),
      ...(manifest.markers.clockPawnStart ? [[manifest.markers.clockPawnStart, "pawnsW"]] : []),
    ].map(([point, piece]) => ({ point, piece, matches: 0 }));
    let parts = 0;
    for (const [key, metadata] of Object.entries(manifest.chunks)) {
      const components = JSON.parse(await readFile(new URL(metadata.file, base)));
      assert.equal(components.length, metadata.components, `${id}/${key}: component count`);
      let pieceCount = 0;
      for (const [part, template, x, y] of components) {
        assert.ok(Number.isInteger(part) && part >= 0 && part < manifest.partCount);
        assert.ok(templates[template], `${id}/${key}: unknown template ${template}`);
        assert.equal(`${Math.floor(x / manifest.chunkSize)},${Math.floor(y / manifest.chunkSize)}`, key);
        pieceCount += templates[template].pieceCount;
        for (const marker of markerPieces) {
          const localX = marker.point[0] - x;
          const localY = marker.point[1] - y;
          const type = templates[template];
          if (localX < 0 || localY < 0 || localX >= type.width || localY >= type.height) continue;
          marker.matches += Number(type.pieces.some(([px, py, piece]) =>
            px === localX && py === localY && piece === marker.piece));
        }
      }
      assert.equal(pieceCount, metadata.approximatePieces, `${id}/${key}: stale template counts`);
      parts += components.length;
    }
    assert.equal(parts, manifest.partCount, `${id}: missing components`);
    for (const marker of markerPieces) {
      assert.equal(marker.matches, 1,
        `${id}: ${marker.piece} marker at ${marker.point} must match its current component square`);
    }
  });
}
