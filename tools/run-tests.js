import {readdirSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";

// Local audit archives may themselves contain old test directories.
const root = new URL("../test/", import.meta.url);
const files = readdirSync(root, {withFileTypes: true})
  .filter(entry => entry.isFile() && entry.name.endsWith(".js"))
  .map(entry => fileURLToPath(new URL(entry.name, root))).sort();
const run = spawnSync(process.execPath, ["--test", "--test-concurrency=2", ...process.argv.slice(2), ...files], {stdio: "inherit"});
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
