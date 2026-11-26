import {readdirSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import path from "node:path";

// Local audit archives may themselves contain old test directories.
const project = fileURLToPath(new URL("../../", import.meta.url));
const support = new Set(["helpers", "fixtures", "reference"]);
function testFiles(directory) {
  return readdirSync(directory, {withFileTypes: true}).flatMap(entry => {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) return support.has(entry.name) ? [] : testFiles(filename);
    return entry.isFile() && entry.name.endsWith(".js") ? [filename] : [];
  });
}
// Relative arguments keep the Windows command line short in deeply nested checkouts.
const files = testFiles(path.join(project, "test")).map(file => path.relative(project, file)).sort();
if (!files.length) throw new Error("No active tests found in test/");
const run = spawnSync(process.execPath, ["--test", "--test-concurrency=2", ...process.argv.slice(2), ...files], {cwd: project, stdio: "inherit"});
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
