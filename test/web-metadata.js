import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const root = new URL("../dist/data/", import.meta.url);
const templates = JSON.parse(await readFile(new URL("templates.json", root))).templates;

function rayContains(ray, [x, y]) {
  const dx = x - ray[0];
  const dy = y - ray[1];
  const distance = Math.max(Math.abs(dx), Math.abs(dy));
  return distance >= 0 && (ray[4] < 0 || distance <= ray[4])
    && dx === distance * ray[2] && dy === distance * ray[3];
}

for (const id of ["small-black-io", "small-dec", "universal", "game-simulator"]) {
  test(`${id} web metadata preserves centered semantic geometry`, async () => {
    const manifest = JSON.parse(await readFile(new URL(`positions/${id}/manifest.json`, root)));
    assert.equal(manifest.registerCount, 3);
    assert.equal(manifest.markers.registerQueens.length, 3);
    assert.ok(manifest.markers.registerQueens.every((queen, index) => rayContains(manifest.registerRays.R[index], queen)));
    assert.ok(manifest.markers.registerSquaresByRegister.every((squares, index) =>
      squares.every((square) => rayContains(manifest.registerRays.R[index], square))));
    assert.equal(manifest.registerRays.C.length, manifest.registerRays.R.length);
    assert.ok(manifest.registerRays.C.every((ray, index) =>
      ray[2] === manifest.registerRays.R[index][2] && ray[3] === manifest.registerRays.R[index][3]));
    assert.ok(manifest.states.length > 0);
    assert.ok(manifest.lines.filter((line) => line[8] === "pipe").every((line) => Number.isInteger(line[9])));
    assert.ok([...(manifest.registerRays.JA ?? []), ...(manifest.registerRays.JB ?? [])]
      .every((ray) => Number.isInteger(ray[5])));
    assert.ok((manifest.markers.inputSquares ?? []).every((square) =>
      (manifest.registerRays.S ?? []).some((ray) => rayContains(ray, square))));
    assert.ok(manifest.overview.components.some(([template]) => templates[template].leakKind === "leak"));
  });
}
