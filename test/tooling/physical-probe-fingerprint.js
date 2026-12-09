import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import test from "node:test";
import {fileURLToPath,pathToFileURL} from "node:url";
import {physicalProbeFingerprint} from "../../tools/march/fixtures/march-physical-fingerprint.js";

test("physical probes fingerprint transitive ES module and CommonJS imports",async t=>{
  const root=new URL("../../",import.meta.url),temp=new URL(".tmp/",root);
  await mkdir(temp,{recursive:true});
  const directory=await mkdtemp(join(fileURLToPath(temp),"physical-probe-"));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const file=name=>pathToFileURL(join(directory,name));
  await writeFile(file("probe.mjs"),'import "./bridge.cjs";');
  await writeFile(file("bridge.cjs"),'module.exports = require("./value");');
  await writeFile(file("probe.js"),'export {value} from "./value.js";');
  await writeFile(file("value.js"),'export const value = 1;');
  const fingerprint=name=>physicalProbeFingerprint(file(name));
  const first=await fingerprint("probe.mjs"),bridge=await fingerprint("bridge.cjs");
  const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
  const original=await Promise.all([file("probe.js"),file("value.js"),new URL("src/data/builder-pieces.json",root)]
    .map(async url=>[url.href.slice(root.href.length),sha(await readFile(url))]));
  assert.equal(await fingerprint("probe.js"),sha(JSON.stringify(original.sort())));
  await writeFile(file("value.js"),'export const value = 2;');
  assert.notEqual(await fingerprint("bridge.cjs"),bridge);
  assert.notEqual(await fingerprint("probe.mjs"),first);
});
