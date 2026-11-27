import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {bundledMachineUrl,loadMachine} from "../../tools/construction/node-machine-data.js";
import {COMPONENT_SOURCE_ALIASES,canonicalComponentSource,legacyComponentSource,canonicalComponentReferences,legacyComponentReferences} from "../../src/construction/component-sources.js";
import {geometryFingerprint,CaptureReview} from "../../src/review/components/capture-review.js";
import {whiteGeometryFingerprint} from "../../src/strategy/white/white-strategy.js";
import {MachineStrategy} from "../../src/strategy/black/machine-strategy.js";
import {reviewInventory} from "../../src/review/components/review-navigation.js";
import {reviewFingerprint} from "../../src/review/components/review-configurations.js";
import {gateGuardObligations,gateGuardPawnRules} from "../../src/analysis/components/black-deviation-obligations.js";

const templates=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url),"utf8")).templates;

test("component directories, filenames and browser source IDs use lowercase letters and underscores",async()=>{
  const root=new URL("../../data/components/",import.meta.url),files=[];
  for(const directory of await readdir(root)) {
    assert.match(directory,/^[a-z_]+$/);
    for(const file of await readdir(new URL(directory+"/",root))) {
      assert.match(file,/^[a-z_]+\.txt$/);files.push(`${directory}/${file}`);
    }
  }
  assert.equal(files.length,57);assert.equal(new Set(files).size,57);
  assert.deepEqual(files.sort(),Object.values(COMPONENT_SOURCE_ALIASES).sort());
  for(const template of templates)assert.ok(files.includes(template.source),template.source);
  const builder=JSON.parse(await readFile(new URL("../../src/data/builder-pieces.json",import.meta.url),"utf8"));
  for(const source of Object.keys(builder))assert.ok(files.includes(source),source);
});

test("each machine has a named directory, a readable definition and a linked guide", async () => {
  const root = new URL("../../data/machines/", import.meta.url);
  const catalogue = await readFile(new URL("README.md", root), "utf8");
  const entries = await readdir(root, {withFileTypes: true});
  const directories = entries.filter(entry => entry.isDirectory());
  assert.ok(directories.length > 0);
  assert.deepEqual(entries.filter(entry => entry.name.endsWith(".json")), []);
  for (const {name} of directories) {
    assert.match(name, /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/);
    const definition = bundledMachineUrl(name);
    const machine = await loadMachine(definition);
    assert.ok(machine.states.has(machine.currentState), name);
    const guide = await readFile(new URL("README.md", definition), "utf8");
    assert.match(guide, /^# \S/);
    assert.ok(guide.includes(`](${name}.json)`), name);
    assert.ok(catalogue.includes(`](${name}/README.md)`), name);
  }
});

test("source aliases preserve exact historical geometry fingerprints and adapt saved data without mutation",async()=>{
  assert.equal(canonicalComponentSource("constructor"),"constructor");
  for(const [previous,current] of Object.entries(COMPONENT_SOURCE_ALIASES)) {
    assert.equal(canonicalComponentSource(previous),current);assert.equal(legacyComponentSource(current),previous);
    const template=templates.find(t=>t.source===current);
    if(template)assert.equal(whiteGeometryFingerprint(template),whiteGeometryFingerprint({...template,source:previous}));
  }
  const [previous,current]=Object.entries(COMPONENT_SOURCE_ALIASES)[0];
  const old={source:`Inventory review: ${previous}`,nested:{[previous]:[1,2,"pawnsB"]}};
  const snapshot=JSON.stringify(old),adapted=canonicalComponentReferences(old);
  assert.equal(adapted.source,`Inventory review: ${current}`);assert.equal(JSON.stringify(old),snapshot);
  assert.deepEqual(legacyComponentReferences(adapted),old);
  const raw=[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(snapshot)))].map(byte=>byte.toString(16).padStart(2,"0")).join("");
  assert.equal(await geometryFingerprint(adapted),raw);
});

test("all 141 saved author approvals remain valid after the component filename migration",async()=>{
  const raw=await readFile(new URL("../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
  const strategy=new MachineStrategy({templates},raw);
  const report=await reviewInventory(strategy.entries,id=>strategy.catalogue(strategy.entries.find(e=>e.id===id)),
    async catalogue=>strategy.reviews.get(await reviewFingerprint(catalogue))??new CaptureReview(await reviewFingerprint(catalogue)));
  assert.equal(report.total,141);assert.equal(report.approved,141);assert.equal(report.pending,0);assert.deepEqual(report.blocked,[]);
});

test("every authored gate-guard record still matches its exact component geometry",()=>{
  assert.equal(Object.keys(gateGuardObligations).length,25);
  let guards=0;
  for(const record of Object.values(gateGuardObligations)) {
    const template=templates.find(item=>item.source===record.source);
    assert.ok(template,record.source);assert.equal(whiteGeometryFingerprint(template),record.fingerprint,record.source);
    assert.deepEqual(gateGuardPawnRules(template),record.guards,record.source);guards+=record.guards.length;
  }
  assert.equal(guards,72);
});
