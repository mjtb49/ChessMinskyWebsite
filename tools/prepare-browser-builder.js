import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createPieceLibrary } from "../src/machine-pieces.js";

// Static browser assets only; user machine definitions never pass through this tool.
export async function prepareBrowserBuilder() {
  const root = new URL("../", import.meta.url);
  await mkdir(new URL("dist/builder/", root), { recursive: true });
  await mkdir(new URL("dist/data/", root), { recursive: true });
  for (const name of ["state", "chess-ray", "component-sources", "machine-pieces", "minsky-machine", "machine-data", "machine-builder", "web-position"]) {
    await copyFile(new URL(`src/${name}.js`, root), new URL(`dist/builder/${name}.js`, root));
  }
  const pieces = {};
  await createPieceLibrary(async (source) => {
    const data = JSON.parse(await readFile(new URL(`data/components/${source}`, root), "utf8"));
    pieces[source] = data;
    return data;
  });
  await writeFile(new URL("dist/data/builder-pieces.json", root), JSON.stringify(pieces));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await prepareBrowserBuilder();
}
