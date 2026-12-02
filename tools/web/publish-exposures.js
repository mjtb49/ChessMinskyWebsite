import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import path from "node:path";
import {excludesExposure, originalExposureForPlay} from "../../src/strategy/white/exposed-squares.js";
import {classifications, exposureGeometry, readExposureRows} from "../../src/strategy/white/exposure-asset.js";

const hash = body => createHash("sha256").update(body).digest("hex");

export async function publishExposures(output) {
  const {templates} = JSON.parse(await readFile(path.join(output, "data/templates.json"), "utf8"));
  const folder = path.join(output, "data/exposure");
  await mkdir(folder, {recursive: true});
  const index = {};
  for (const template of templates) {
    if (excludesExposure(template)) continue;
    const original = originalExposureForPlay(template);
    const squareIndex = ([x, y]) => (y + 1) * (template.width + 2) + x + 1;
    const rows = Array.from(original.defenses, ([key, chain]) => {
      const square = squareIndex(key.split(",").map(Number));
      return [square, classifications.indexOf(chain.classification), chain.requiredDefenders,
        ...chain.defenders.map(({from}) => squareIndex(from) - square)];
    });
    const body = JSON.stringify(rows), digest = hash(body);
    assert.deepEqual(readExposureRows(template, JSON.parse(body)), original, template.source);
    await writeFile(path.join(folder, digest + ".json"), body);
    index[hash(exposureGeometry(template))] = digest;
  }
  return index;
}
